'use strict';

/*
 * Ludo di dalam Activity: lobby, room, dan permainan.
 * - Satu lobby per voice channel (kunci = serverId:channelId dari status suara pemain, bukan dari header klien).
 * - Banyak room bisa berjalan sekaligus di satu voice channel.
 * - Semua aturan ada di activity/ludoMath.js; di sini hanya penyimpanan room (di memori) dan route.
 * - Room hilang kalau bot restart (disengaja: game santai, tidak disimpan ke database).
 */

const crypto = require('crypto');
const L = require('./ludoMath');

const MAX_ROOMS_PER_LOBBY = 8;
const MAX_ROOMS_TOTAL = 300;
const WAITING_TTL = 30 * 60 * 1000;
const PLAYING_TTL = 90 * 60 * 1000;
const FINISHED_TTL = 10 * 60 * 1000;

const rooms = new Map(); // id -> room (dengan room.key)
const counters = new Map(); // key -> nomor room terakhir

const clip = (v, max) => String(v ?? '').slice(0, max);

function mount(api, ctx) {
    const { wrap, needGuild, avatarUrl, imgProxy } = ctx;

    const lobbyKey = (req, res) => {
        if (!req.guild && req.instanceId) return `i:${req.instanceId}`; // DM / grup: satu lobi per instance Activity
        if (!needGuild(req, res)) return null;
        const channelId = req.guild.voiceStates.cache.get(req.user.id)?.channelId;
        if (!channelId) { res.status(403).json({ error: 'Join a voice channel first.' }); return null; }
        return `${req.guild.id}:${channelId}`;
    };
    const me = (req) => ({
        id: req.user.id,
        name: clip(req.user.username, 32) || 'Player',
        avatar: imgProxy(avatarUrl(req.user.id, req.user.avatar))
    });
    const fail = (res, message, status = 400) => res.status(status).json({ error: message });

    const roomsOf = (key) => [...rooms.values()].filter((r) => r.key === key);
    const roomOfUser = (key, userId) => roomsOf(key).find((r) => L.playerById(r, userId)) || null;
    const getRoom = (key, id) => {
        const room = rooms.get(String(id || ''));
        return room && room.key === key ? room : null;
    };
    const drop = (room) => rooms.delete(room.id);

    const summary = (room) => ({
        id: room.id, name: room.name, status: room.status, max: L.COLORS.length,
        host: room.players.find((p) => p.id === room.hostId)?.name || '',
        players: room.players.filter((p) => !p.left).map((p) => ({ name: p.name, color: p.color, avatar: p.avatar }))
    });

    function view(room, userId) {
        const now = Date.now();
        const mine = L.playerById(room, userId);
        const turn = L.currentPlayer(room);
        const myTurn = !!(mine && turn && turn.id === userId && room.status === 'playing');
        return {
            id: room.id, name: room.name, status: room.status, hostId: room.hostId, rev: room.rev,
            phase: room.phase, dice: room.dice, diceBy: room.diceBy,
            turnId: room.status === 'playing' && turn ? turn.id : null,
            legal: myTurn && room.phase === 'move' ? room.legal : [],
            ttl: room.deadline ? Math.max(0, room.deadline - now) : 0,
            winner: room.winner, last: room.last,
            players: room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, tokens: p.tokens, left: p.left, host: p.id === room.hostId })),
            you: { id: userId, color: mine?.color || null, host: room.hostId === userId, playing: !!mine },
            max: L.COLORS.length
        };
    }

    // keluar dari room lain sebelum membuat/masuk room baru
    const leaveOthers = (key, userId, exceptId, res) => {
        const other = roomOfUser(key, userId);
        if (!other || other.id === exceptId) return true;
        if (other.status === 'playing') { fail(res, 'Finish or leave your current game first.'); return false; }
        const out = L.leave(other, userId, Date.now());
        if (out.empty) drop(other);
        return true;
    };
    const respond = (res, room, userId, result) => {
        if (result?.error) return fail(res, result.error);
        res.json(view(room, userId));
    };

    api.get('/ludo/lobby', wrap(async (req, res) => {
        const key = lobbyKey(req, res); if (!key) return;
        const list = roomsOf(key).sort((a, b) => b.updatedAt - a.updatedAt);
        const mine = roomOfUser(key, req.user.id);
        res.json({ rooms: list.map(summary), mine: mine ? mine.id : null, you: req.user.id });
    }));

    api.get('/ludo/room', wrap(async (req, res) => {
        const key = lobbyKey(req, res); if (!key) return;
        const room = getRoom(key, req.query.id);
        if (!room) return res.json({ gone: true });
        if (Number(req.query.rev) === room.rev) return res.json({ same: true, rev: room.rev, ttl: room.deadline ? Math.max(0, room.deadline - Date.now()) : 0 });
        res.json(view(room, req.user.id));
    }));

    api.post('/ludo/create', wrap(async (req, res) => {
        const key = lobbyKey(req, res); if (!key) return;
        if (!leaveOthers(key, req.user.id, null, res)) return;
        if (roomsOf(key).length >= MAX_ROOMS_PER_LOBBY || rooms.size >= MAX_ROOMS_TOTAL) return fail(res, 'Too many rooms open. Join one or try again soon.');
        const n = (counters.get(key) || 0) + 1;
        counters.set(key, n);
        const room = L.createRoom({ id: crypto.randomBytes(4).toString('hex'), name: `Ludo #${n}`, user: me(req), now: Date.now() });
        room.key = key;
        rooms.set(room.id, room);
        res.json(view(room, req.user.id));
    }));

    api.post('/ludo/join', wrap(async (req, res) => {
        const key = lobbyKey(req, res); if (!key) return;
        const room = getRoom(key, req.body?.id);
        if (!room) return fail(res, 'That room no longer exists.', 404);
        if (!L.playerById(room, req.user.id) && !leaveOthers(key, req.user.id, room.id, res)) return;
        respond(res, room, req.user.id, L.join(room, me(req), Date.now()));
    }));

    // aksi di dalam room (room = room tempat pemain berada, atau id yang dikirim untuk penonton/host)
    const action = (name, fn) => api.post(`/ludo/${name}`, wrap(async (req, res) => {
        const key = lobbyKey(req, res); if (!key) return;
        const room = getRoom(key, req.body?.id) || roomOfUser(key, req.user.id);
        if (!room) return fail(res, 'That room no longer exists.', 404);
        const result = fn(room, req, Date.now());
        if (result?.empty) { drop(room); return res.json({ left: true }); }
        if (result?.left) return res.json({ left: true });
        respond(res, room, req.user.id, result);
    }));

    action('leave', (room, req, now) => {
        if (!L.playerById(room, req.user.id)) return { left: true };
        const out = L.leave(room, req.user.id, now);
        return out.empty ? { empty: true } : { left: true };
    });
    action('color', (room, req, now) => L.setColor(room, req.user.id, clip(req.body?.color, 2), now));
    action('start', (room, req, now) => L.start(room, req.user.id, now));
    action('roll', (room, req, now) => L.roll(room, req.user.id, now));
    action('move', (room, req, now) => L.move(room, req.user.id, Number(req.body?.token), now));
    action('rematch', (room, req, now) => L.rematch(room, req.user.id, now));

    // Waktu giliran habis -> dimainkan otomatis; bersihkan room lama
    const timer = setInterval(() => {
        const now = Date.now();
        for (const room of [...rooms.values()]) {
            try {
                if (room.status === 'playing') L.tick(room, now);
                const idle = now - room.updatedAt;
                if ((room.status === 'waiting' && idle > WAITING_TTL)
                    || (room.status === 'playing' && idle > PLAYING_TTL)
                    || (room.status === 'finished' && now - (room.finishedAt || room.updatedAt) > FINISHED_TTL)
                    || !room.players.some((p) => !p.left)) drop(room);
            } catch (error) {
                console.error('[LUDO] tick failed:', error.message);
                drop(room);
            }
        }
    }, 1000);
    timer.unref?.();
}

module.exports = { mount, rooms };
