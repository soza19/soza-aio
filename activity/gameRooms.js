'use strict';

/*
 * Route + penyimpanan room (di memori) untuk game giliran selain Ludo, di bawah /api/g/<game>/.
 * Aturan umum ada di gameCore.js, aturan tiap game di engine-nya. Lobby = satu per voice channel (sama seperti Ludo).
 */

const crypto = require('crypto');
const core = require('./gameCore');

const ENGINES = { snakes: require('./snakesMath'), uno: require('./unoMath'), chess: require('./chessMath'), poker: require('./pokerMath'), monopoly: require('./monopolyMath') };

const MAX_ROOMS_PER_LOBBY = 8;
const MAX_ROOMS_TOTAL = 300;
const WAITING_TTL = 30 * 60 * 1000;
const PLAYING_TTL = 90 * 60 * 1000;
const FINISHED_TTL = 10 * 60 * 1000;

const rooms = new Map();
const counters = new Map();
const clip = (v, max) => String(v ?? '').slice(0, max);

function mount(api, ctx, engines = ENGINES) {
    const { wrap, needGuild, avatarUrl, imgProxy } = ctx;
    const fail = (res, message, status = 400) => res.status(status).json({ error: message });
    const lobbyKey = (req, res, game) => {
        if (!req.guild && req.instanceId) return `i:${req.instanceId}:${game}`; // DM / grup: satu lobi per instance Activity
        if (!needGuild(req, res)) return null;
        const channelId = req.guild.voiceStates.cache.get(req.user.id)?.channelId;
        if (!channelId) { res.status(403).json({ error: 'Join a voice channel first.' }); return null; }
        return `${req.guild.id}:${channelId}:${game}`;
    };
    const me = (req) => ({ id: req.user.id, name: clip(req.user.username, 32) || 'Player', avatar: imgProxy(avatarUrl(req.user.id, req.user.avatar)) });
    const roomsOf = (key) => [...rooms.values()].filter((r) => r.key === key);
    const roomOfUser = (key, userId) => roomsOf(key).find((r) => core.playerById(r, userId)) || null;
    const getRoom = (key, id) => { const r = rooms.get(String(id || '')); return r && r.key === key ? r : null; };
    const drop = (room) => rooms.delete(room.id);
    const summary = (room, engine) => ({
        id: room.id, name: room.name, status: room.status, max: engine.meta.max,
        host: room.players.find((p) => p.id === room.hostId)?.name || '',
        players: core.active(room).map((p) => ({ name: p.name, color: p.color, avatar: p.avatar }))
    });

    for (const [game, engine] of Object.entries(engines)) {
        const base = `/g/${game}`;
        const leaveOthers = (key, userId, exceptId, res) => {
            const other = roomOfUser(key, userId);
            if (!other || other.id === exceptId) return true;
            if (other.status === 'playing') { fail(res, 'Finish or leave your current game first.'); return false; }
            if (core.leave(engine, other, userId, Date.now()).empty) drop(other);
            return true;
        };
        const respond = (res, room, userId, result) => (result?.error ? fail(res, result.error) : res.json(core.view(engine, room, userId, Date.now())));

        api.get(`${base}/lobby`, wrap(async (req, res) => {
            const key = lobbyKey(req, res, game); if (!key) return;
            const list = roomsOf(key).sort((a, b) => b.updatedAt - a.updatedAt);
            const mine = roomOfUser(key, req.user.id);
            res.json({ rooms: list.map((r) => summary(r, engine)), mine: mine ? mine.id : null, you: req.user.id });
        }));
        api.get(`${base}/room`, wrap(async (req, res) => {
            const key = lobbyKey(req, res, game); if (!key) return;
            const room = getRoom(key, req.query.id);
            if (!room) return res.json({ gone: true });
            if (Number(req.query.rev) === room.rev) return res.json({ same: true, rev: room.rev });
            res.json(core.view(engine, room, req.user.id, Date.now()));
        }));
        api.post(`${base}/create`, wrap(async (req, res) => {
            const key = lobbyKey(req, res, game); if (!key) return;
            if (!leaveOthers(key, req.user.id, null, res)) return;
            if (roomsOf(key).length >= MAX_ROOMS_PER_LOBBY || rooms.size >= MAX_ROOMS_TOTAL) return fail(res, 'Too many rooms open. Join one or try again soon.');
            const n = (counters.get(key) || 0) + 1;
            counters.set(key, n);
            const room = core.createRoom(engine, { id: crypto.randomBytes(4).toString('hex'), name: `${engine.meta.name} #${n}`, user: me(req), now: Date.now() });
            room.key = key;
            rooms.set(room.id, room);
            res.json(core.view(engine, room, req.user.id, Date.now()));
        }));
        api.post(`${base}/join`, wrap(async (req, res) => {
            const key = lobbyKey(req, res, game); if (!key) return;
            const room = getRoom(key, req.body?.id);
            if (!room) return fail(res, 'That room no longer exists.', 404);
            if (!core.playerById(room, req.user.id) && !leaveOthers(key, req.user.id, room.id, res)) return;
            respond(res, room, req.user.id, core.join(engine, room, me(req), Date.now()));
        }));
        const action = (name, fn) => api.post(`${base}/${name}`, wrap(async (req, res) => {
            const key = lobbyKey(req, res, game); if (!key) return;
            const room = getRoom(key, req.body?.id) || roomOfUser(key, req.user.id);
            if (!room) return fail(res, 'That room no longer exists.', 404);
            const result = fn(room, req, Date.now());
            if (result?.empty) { drop(room); return res.json({ left: true }); }
            if (result?.left) return res.json({ left: true });
            respond(res, room, req.user.id, result);
        }));
        action('leave', (room, req, now) => {
            if (!core.playerById(room, req.user.id)) return { left: true };
            return core.leave(engine, room, req.user.id, now).empty ? { empty: true } : { left: true };
        });
        action('color', (room, req, now) => core.setColor(engine, room, req.user.id, clip(req.body?.color, 4), now));
        action('opts', (room, req, now) => core.setOpts(engine, room, req.user.id, req.body?.opts, now));
        action('start', (room, req, now) => core.start(engine, room, req.user.id, now));
        action('act', (room, req, now) => core.act(engine, room, req.user.id, { ...(req.body?.action || {}) }, now));
        action('rematch', (room, req, now) => core.rematch(engine, room, req.user.id, now));
    }

    const timer = setInterval(() => {
        const now = Date.now();
        for (const room of [...rooms.values()]) {
            const engine = engines[room.game];
            try {
                if (room.status === 'playing') core.tick(engine, room, now);
                const idle = now - room.updatedAt;
                if ((room.status === 'waiting' && idle > WAITING_TTL) || (room.status === 'playing' && idle > PLAYING_TTL)
                    || (room.status === 'finished' && now - (room.finishedAt || room.updatedAt) > FINISHED_TTL) || !core.active(room).length) drop(room);
            } catch (error) {
                console.error('[GAMES] tick failed:', error.message);
                drop(room);
            }
        }
    }, 1000);
    timer.unref?.();
}

module.exports = { mount, ENGINES };
