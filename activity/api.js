'use strict';

/*
 * Backend Activity musik (mini web app di dalam voice channel Discord).
 * - Login: OAuth2 Discord lewat Embedded App SDK. Token ditukar di sini (DISCORD_CLIENT_SECRET).
 * - Semua perintah musik memakai player Lavalink (Riffy) yang sama dengan command musik bot.
 * - Kontrol hanya untuk orang yang ada di voice channel yang sama dengan bot (aturan musicVoiceGuard).
 */

const path = require('path');
const fs = require('fs');
const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const { startRiffyPlayerIfIdle } = require('../utils/riffyPlayback');
const lyrics = require('../utils/lyrics');
const { setStablePlayerVolume } = require('../utils/musicAudio');

const DIST = path.join(__dirname, 'web', 'dist');
const DISCORD_API = 'https://discord.com/api/v10';
const MAX_HISTORY = 100;
const MAX_LIKED = 500;
const MAX_PLAYLISTS = 20;
const MAX_PLAYLIST_TRACKS = 200;
const FEED_LIMIT = 30;
const API_VERSION = '2026-12-19.5'; // tampil di tab You, untuk memastikan api.js terbaru sudah ter-deploy
const IMG_HOSTS = ['ytimg.com', 'ggpht.com', 'googleusercontent.com', 'scdn.co', 'sndcdn.com', 'mzstatic.com', 'discordapp.com', 'discordapp.net'];
const IMG_MAX_BYTES = 3 * 1024 * 1024;

let ActivityUser;
let ActivityGuildTrack;
const models = () => {
    if (!ActivityUser) {
        ActivityUser = require('../models/activity/ActivityUser');
        ActivityGuildTrack = require('../models/activity/ActivityGuildTrack');
    }
    return { ActivityUser, ActivityGuildTrack };
};

const clip = (value, max) => String(value ?? '').slice(0, max);

/* ---------- gambar (lewat server sendiri, karena Activity tidak boleh memuat gambar dari host luar) ---------- */
function imgProxy(url) {
    if (!url || typeof url !== 'string') return null;
    return `/api/img?u=${encodeURIComponent(url)}`;
}

function allowedImage(url) {
    try {
        const u = new URL(url);
        if (u.protocol !== 'https:') return false;
        return IMG_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
    } catch {
        return false;
    }
}

function trackArtwork(info = {}) {
    let art = info.artworkUrl || info.thumbnail || null;
    if (!art && info.identifier && /youtube/i.test(info.sourceName || '')) {
        art = `https://i.ytimg.com/vi/${info.identifier}/hqdefault.jpg`;
    }
    return art;
}

/* Bentuk ringkas satu lagu untuk dikirim ke halaman dan disimpan di database. */
function plainTrack(track) {
    const info = track?.info || track || {};
    return {
        title: clip(info.title, 200),
        author: clip(info.author, 120),
        uri: clip(info.uri, 500),
        artwork: clip(info.artwork || trackArtwork(info) || '', 500),
        length: Number(info.length) || 0
    };
}

function publicTrack(t, extra = {}) {
    return { title: t.title, author: t.author, uri: t.uri, artwork: imgProxy(t.artwork), length: t.length, ...extra };
}

/* ---------- login ---------- */
const userCache = new Map(); // token -> { user, exp }
async function userFromToken(token) {
    const hit = userCache.get(token);
    if (hit && hit.exp > Date.now()) return hit.user;
    const { data } = await axios.get(`${DISCORD_API}/users/@me`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 8000
    });
    const user = { id: data.id, username: data.global_name || data.username, avatar: data.avatar };
    if (userCache.size > 500) userCache.delete(userCache.keys().next().value);
    userCache.set(token, { user, exp: Date.now() + 5 * 60 * 1000 });
    return user;
}

const avatarUrl = (id, hash) => (hash
    ? `https://cdn.discordapp.com/avatars/${id}/${hash}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`);

/* ---------- aktivitas server (feed) ---------- */
const feeds = new Map(); // guildId -> [{ userId, username, avatar, action, title, at }]
function pushFeed(guildId, entry) {
    if (!feeds.has(guildId)) {
        if (feeds.size > 100) feeds.delete(feeds.keys().next().value);
        feeds.set(guildId, []);
    }
    const list = feeds.get(guildId);
    list.unshift({ ...entry, at: Date.now() });
    if (list.length > FEED_LIMIT) list.length = FEED_LIMIT;
}

/* ---------- database ---------- */
async function userDoc(userId) {
    const { ActivityUser: M } = models();
    return M.findOneAndUpdate({ userId }, { $setOnInsert: { userId } }, { upsert: true, new: true, setDefaultsOnInsert: true });
}

async function recordPlay(guildId, userIds, track) {
    try {
        const t = plainTrack(track);
        if (!t.uri) return;
        const { ActivityUser: U, ActivityGuildTrack: G } = models();
        await G.updateOne(
            { guildId, uri: t.uri },
            { $set: { title: t.title, author: t.author, artwork: t.artwork, length: t.length }, $inc: { plays: 1 } },
            { upsert: true }
        );
        const entry = { ...t, at: Date.now() };
        await Promise.all([...new Set(userIds)].map(async (userId) => {
            await U.updateOne({ userId }, { $setOnInsert: { userId } }, { upsert: true });
            await U.updateOne({ userId }, { $pull: { history: { uri: t.uri } } });
            await U.updateOne({ userId }, { $push: { history: { $each: [entry], $position: 0, $slice: MAX_HISTORY } } });
        }));
    } catch (error) {
        console.error('[ACTIVITY] record play failed:', error.message);
    }
}

/* ---------- posisi lagu ---------- */
// player.position hanya diperbarui Lavalink tiap ~5 detik. Sama seperti lirik live di embed now playing,
// posisi diperkirakan: posisi terakhir + waktu sejak posisi itu berubah. Dicek tiap 0,5 detik di server
// (bukan hanya saat halaman meminta), supaya lirik dan progress tidak telat.
const REPORT_LATENCY_MS = 120; // laporan posisi Lavalink sudah sedikit usang saat sampai
const posTrack = new Map(); // guildId -> { key, pos, at }
function estimatePosition(guildId, player) {
    const reported = Math.max(0, Number(player?.position) || 0);
    const key = player?.current?.info?.uri || null;
    const now = Date.now();
    const moving = Boolean(player?.playing && !player?.paused);
    let t = posTrack.get(guildId);
    if (!t || t.key !== key) {
        if (!t && posTrack.size > 200) posTrack.delete(posTrack.keys().next().value);
        t = { key, base: reported, at: now, moving, rep: reported, hold: 0 };
        posTrack.set(guildId, t);
    }
    // Pause/resume: bekukan posisi saat pause dan lanjut dari situ saat resume (tanpa lompat maju)
    if (t.moving !== moving) {
        t.base = t.base + (t.moving ? now - t.at : 0);
        t.at = now;
        t.moving = moving;
    }
    // Lavalink hanya melapor ~tiap 5 detik; saat laporan baru datang, selaraskan (kecuali sesaat setelah seek)
    if (t.rep !== reported) {
        t.rep = reported;
        if (now >= t.hold) {
            if (!t.moving) { t.base = reported; t.at = now; } else {
                // Geser pelan-pelan ke laporan Lavalink (bukan loncat), supaya lirik tidak kadang cepat kadang telat tiap 5 detik
                const est = t.base + (now - t.at);
                const err = reported + REPORT_LATENCY_MS - est;
                t.base = Math.abs(err) > 1500 ? reported : est + err * 0.25;
                t.at = now;
            }
        }
    }
    return Math.min(player?.current?.info?.length || Infinity, t.base + (t.moving ? now - t.at : 0));
}
// Dipanggil setelah seek: posisi langsung pindah, abaikan laporan lama yang masih di perjalanan
function rebasePosition(guildId, player, value, holdMs = 1500) {
    const now = Date.now();
    posTrack.set(guildId, {
        key: player?.current?.info?.uri || null,
        base: Math.max(0, value),
        at: now,
        moving: Boolean(player?.playing && !player?.paused),
        rep: Math.max(0, Number(player?.position) || 0),
        hold: now + holdMs
    });
}

/* ---------- player ---------- */
const nodeOnline = (client) => [...(client.riffy?.nodeMap?.values() || [])].some((n) => n?.connected);

function listenersOf(guild, channelId) {
    if (!channelId) return [];
    const channel = guild.channels.cache.get(channelId);
    if (!channel?.members) return [];
    return [...channel.members.values()]
        .filter((m) => !m.user.bot)
        .map((m) => ({
            id: m.id,
            name: m.displayName || m.user.username,
            avatar: imgProxy(m.user.displayAvatarURL({ extension: 'png', size: 128 }))
        }));
}

function snapshot(client, guild, user) {
    const userId = user.id;
    const player = client.riffy?.players?.get(guild.id);
    const botChannelId = guild.members.me?.voice?.channelId || player?.voiceChannel || null;
    const userChannelId = guild.voiceStates.cache.get(userId)?.channelId || null;
    const channel = botChannelId ? guild.channels.cache.get(botChannelId) : null;
    const queue = player ? [...player.queue].slice(0, 100).map((t) => ({
        ...publicTrack(plainTrack(t)),
        requester: t.requester?.username || null
    })) : [];
    return {
        nodeOnline: nodeOnline(client),
        connected: Boolean(player?.connected),
        channelName: channel?.name || null,
        canControl: Boolean(userChannelId && (!botChannelId || userChannelId === botChannelId)),
        inVoice: Boolean(userChannelId),
        listeners: listenersOf(guild, botChannelId),
        current: player?.current ? {
            ...publicTrack(plainTrack(player.current)),
            requester: player.current.requester?.username || null
        } : null,
        position: player ? Math.max(0, Math.round(estimatePosition(guild.id, player))) : 0,
        paused: Boolean(player?.paused),
        playing: Boolean(player?.playing),
        volume: Number(player?.volume ?? 100),
        loop: player?.loop || 'none',
        queue,
        queueLength: player ? player.queue.length : 0,
        info: {
            ping: Number.isFinite(player?.ping) && player.ping >= 0 ? player.ping : (Number.isFinite(client.ws?.ping) ? Math.round(client.ws.ping) : null),
            region: channel?.rtcRegion || 'Automatic',
            shard: guild.shardId ?? 0,
            node: player?.node?.name || player?.node?.options?.name || 'Lavalink',
            guildId: guild.id
        },
        me: { id: user.id, name: user.username, avatar: imgProxy(avatarUrl(user.id, user.avatar)) },
        at: Date.now(),
        v: API_VERSION
    };
}

async function ensurePlayer(client, guild, userChannelId, textChannelId) {
    let player = client.riffy.players.get(guild.id);
    if (player && !player.connected) {
        player.__voiceStayRecoveryDestroy = true;
        try { await player.destroy().catch(() => {}); } finally { player.__voiceStayRecoveryDestroy = false; }
        player = null;
    }
    if (!player) {
        if (!nodeOnline(client)) throw Object.assign(new Error('Music server (Lavalink) is offline right now.'), { status: 503 });
        player = await client.riffy.createConnection({
            guildId: guild.id,
            voiceChannel: userChannelId,
            textChannel: textChannelId || null,
            deaf: true
        });
    }
    return player;
}

async function requesterOf(client, user) {
    const full = await client.users.fetch(user.id).catch(() => null);
    return {
        id: user.id,
        username: full?.username || user.username,
        avatarURL: full?.displayAvatarURL?.() || avatarUrl(user.id, user.avatar)
    };
}

/* Hasil pencarian terakhir per orang: lagu yang diklik langsung dipakai, tidak perlu dimuat ulang dari Lavalink. */
const searchCache = new Map(); // userId -> { at, tracks: Map(uri -> track) }
function cacheSearch(userId, tracks) {
    if (searchCache.size > 200) searchCache.delete(searchCache.keys().next().value);
    const map = new Map();
    for (const t of tracks) if (t?.info?.uri) map.set(t.info.uri, t);
    searchCache.set(userId, { at: Date.now(), tracks: map });
}
function cachedTrack(userId, uri) {
    const hit = searchCache.get(userId);
    if (!hit || Date.now() - hit.at > 15 * 60 * 1000) return null;
    const t = hit.tracks.get(uri);
    return t ? Object.assign(Object.create(Object.getPrototypeOf(t)), t) : null;
}

/* Tambahkan lagu (hasil pencarian atau playlist) ke antrean lalu mulai kalau sedang diam. */
async function enqueue(client, guild, user, userChannelId, queries, { playNow = false } = {}) {
    // Panel 'now playing' dikirim ke chat teks voice channel itu sendiri (Activity tidak punya channel teks)
    if (!nodeOnline(client)) throw Object.assign(new Error('Music server (Lavalink) is offline right now.'), { status: 503 });
    const requester = await requesterOf(client, user);
    // Cari lagunya dulu; bot baru masuk voice kalau lagunya memang ketemu
    const tracks = [];
    for (const item of queries) {
        const query = typeof item === 'string' ? item : item.uri;
        const cached = cachedTrack(user.id, query);
        if (cached) { tracks.push(cached); continue; }
        let result = await client.riffy.resolve({ query, requester }).catch(() => null);
        if (!result?.tracks?.length) {
            console.warn(`[ACTIVITY] could not load "${query}": loadType=${result?.loadType} ${result?.exception?.message || ''}`);
            // Link langsung (dari rekomendasi/riwayat/liked) kadang ditolak sumbernya; cari ulang lewat judul + artis seperti pencarian biasa
            const text = typeof item === 'string' ? '' : [item.title, String(item.author || '').replace(/\s*-\s*Topic$/i, '')].filter(Boolean).join(' ').trim();
            if (text) {
                result = await client.riffy.resolve({ query: text, requester }).catch(() => null);
                if (result?.tracks?.length) { tracks.push(result.tracks[0]); continue; }
                console.warn(`[ACTIVITY] fallback search failed for "${text}": loadType=${result?.loadType}`);
            }
            continue;
        }
        if (result.loadType === 'playlist') tracks.push(...result.tracks);
        else tracks.push(result.tracks[0]);
    }
    if (!tracks.length) throw Object.assign(new Error('Could not load that song. Try another one.'), { status: 404 });
    const player = await ensurePlayer(client, guild, userChannelId, userChannelId);
    setStablePlayerVolume(player);
    for (const track of tracks) {
        track.requester = requester;
        player.queue.add(track);
    }
    // Kalau sudah ada lagu yang diputar, lagu baru selalu masuk antrean (tidak langsung mengganti). playNow hanya berarti "mulai" saat idle.
    if (false && playNow && player.current && tracks.length) {
        // Pindahkan lagu baru ke depan antrean lalu lewati lagu sekarang
        const added = player.queue.splice(player.queue.length - tracks.length, tracks.length);
        player.queue.splice(0, 0, ...added);
        player.stop();
    } else {
        await startRiffyPlayerIfIdle(player);
    }
    return tracks;
}

/* ---------- router ---------- */
function mount(app, client) {
    const api = express.Router();
    api.use(express.json({ limit: '50kb' }));

    api.get('/config', (req, res) => {
        res.json({ clientId: client.application?.id || client.user?.id || null });
    });

    // Gambar lewat proxy sendiri (tanpa login, karena <img> tidak bisa mengirim header)
    api.get('/img', async (req, res) => {
        const url = String(req.query.u || '');
        if (!allowedImage(url)) return res.status(400).end();
        try {
            const upstream = await axios.get(url, { responseType: 'stream', timeout: 8000, maxContentLength: IMG_MAX_BYTES, maxRedirects: 2 });
            const type = String(upstream.headers['content-type'] || '');
            if (!type.startsWith('image/')) { upstream.data.destroy(); return res.status(415).end(); }
            res.set('Content-Type', type);
            res.set('Cache-Control', 'public, max-age=86400');
            let size = 0;
            upstream.data.on('data', (chunk) => {
                size += chunk.length;
                if (size > IMG_MAX_BYTES) upstream.data.destroy();
            });
            upstream.data.on('error', () => res.end());
            upstream.data.pipe(res);
        } catch {
            res.status(502).end();
        }
    });

    api.post('/token', async (req, res) => {
        const secret = process.env.DISCORD_CLIENT_SECRET;
        const clientId = client.application?.id || client.user?.id;
        if (!secret || !clientId) return res.status(500).json({ error: 'DISCORD_CLIENT_SECRET is not set on the server.' });
        const code = clip(req.body?.code, 200);
        if (!code) return res.status(400).json({ error: 'Missing code.' });
        try {
            const body = new URLSearchParams({ client_id: clientId, client_secret: secret, grant_type: 'authorization_code', code });
            const { data } = await axios.post(`${DISCORD_API}/oauth2/token`, body.toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: 10000
            });
            res.json({ access_token: data.access_token });
        } catch (error) {
            console.error('[ACTIVITY] token exchange failed:', error.response?.data || error.message);
            res.status(400).json({ error: 'Login failed.' });
        }
    });

    // Semua route di bawah ini butuh login dan server (guild) yang valid
    api.use(async (req, res, next) => {
        try {
            const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
            if (!token) return res.status(401).json({ error: 'Not logged in.' });
            req.user = await userFromToken(token);
            const guildId = String(req.headers['x-guild-id'] || '');
            req.guild = guildId ? client.guilds.cache.get(guildId) : null;
            // Id instance Activity: dipakai Games sebagai kunci lobi saat dibuka di DM/grup (tanpa server).
            req.instanceId = String(req.headers['x-instance-id'] || '').replace(/[^\w.-]/g, '').slice(0, 100);
            next();
        } catch {
            res.status(401).json({ error: 'Login expired.' });
        }
    });

    const needGuild = (req, res) => {
        if (!req.guild) { res.status(400).json({ error: 'Open the activity from a server voice channel.' }); return false; }
        return true;
    };
    const userChannel = (req) => req.guild.voiceStates.cache.get(req.user.id)?.channelId || null;
    // Kontrol: harus di voice channel yang sama dengan bot (atau bot belum masuk)
    const needControl = (req, res) => {
        if (!needGuild(req, res)) return null;
        const mine = userChannel(req);
        if (!mine) { res.status(403).json({ error: 'Join a voice channel first.' }); return null; }
        const player = client.riffy?.players?.get(req.guild.id);
        const botChannel = req.guild.members.me?.voice?.channelId || player?.voiceChannel || null;
        if (botChannel && botChannel !== mine) { res.status(403).json({ error: 'You must be in the same voice channel as the bot.' }); return null; }
        return { mine, player };
    };
    const wrap = (fn) => async (req, res) => {
        try { await fn(req, res); } catch (error) {
            if (!error.status) console.error('[ACTIVITY] request failed:', error.message);
            res.status(error.status || 500).json({ error: error.status ? error.message : 'Something went wrong.' });
        }
    };

    api.get('/state', wrap(async (req, res) => {
        if (!needGuild(req, res)) return;
        res.json(snapshot(client, req.guild, req.user));
    }));

    api.post('/control', wrap(async (req, res) => {
        const ctx = needControl(req, res);
        if (!ctx) return;
        const player = ctx.player;
        const { action, value } = req.body || {};
        if (!player) return res.status(409).json({ error: 'Nothing is playing.' });
        switch (action) {
            case 'pause': {
                const at = Math.round(estimatePosition(req.guild.id, player));
                player.pause(true);
                rebasePosition(req.guild.id, player, at, 5500);
                break;
            }
            case 'resume': {
                const at = Math.round(estimatePosition(req.guild.id, player));
                player.pause(false);
                rebasePosition(req.guild.id, player, at, 5500);
                await startRiffyPlayerIfIdle(player);
                break;
            }
            case 'skip': player.stop(); break;
            case 'stop': await player.destroy(); break;
            case 'volume': player.setVolume(Math.max(0, Math.min(100, Math.round(Number(value) || 0)))); break;
            case 'loop': player.setLoop(['none', 'track', 'queue'].includes(value) ? value : 'none'); break;
            case 'shuffle': if (player.queue.length > 1) player.queue.shuffle(); break;
            case 'seek': if (player.current?.info?.isSeekable !== false) {
                const to = Math.max(0, Math.round(Number(value) || 0));
                player.seek(to);
                rebasePosition(req.guild.id, player, to);
            } break;
            case 'remove': {
                const i = Math.round(Number(value));
                if (i >= 0 && i < player.queue.length) player.queue.remove(i);
                break;
            }
            case 'clear': player.queue.length = 0; break;
            case 'recreate': {
                // Buat ulang player (memperbaiki suara patah-patah): lagu sekarang, antrean, dan posisi dipertahankan
                const current = player.current;
                const rest = [...player.queue];
                const pos = Math.round(estimatePosition(req.guild.id, player));
                const voiceChannel = player.voiceChannel;
                const textChannel = player.textChannel;
                const wasPaused = player.paused;
                player.__voiceStayRecoveryDestroy = true;
                try { await player.destroy().catch(() => {}); } finally { player.__voiceStayRecoveryDestroy = false; }
                const fresh = await client.riffy.createConnection({ guildId: req.guild.id, voiceChannel, textChannel, deaf: true });
                setStablePlayerVolume(fresh);
                if (current) fresh.queue.add(current);
                for (const t of rest) fresh.queue.add(t);
                await startRiffyPlayerIfIdle(fresh);
                if (current && pos > 5000) setTimeout(() => { try { fresh.seek(pos); if (wasPaused) fresh.pause(true); } catch { /* abaikan */ } }, 1500);
                break;
            }
            default: return res.status(400).json({ error: 'Unknown action.' });
        }
        pushFeed(req.guild.id, { userId: req.user.id, username: req.user.username, avatar: imgProxy(avatarUrl(req.user.id, req.user.avatar)), action: String(action), title: null });
        res.json(snapshot(client, req.guild, req.user));
    }));

    api.get('/search', wrap(async (req, res) => {
        if (!needGuild(req, res)) return;
        const q = clip(req.query.q, 150).trim();
        if (!q) return res.json({ tracks: [] });
        const result = await client.riffy.resolve({ query: q, requester: { id: req.user.id, username: req.user.username } });
        const found = (result?.tracks || []).slice(0, 12);
        cacheSearch(req.user.id, found);
        res.json({ tracks: found.map((t) => publicTrack(plainTrack(t))) });
    }));

    // Putar / tambah ke antrean. body: { uri, playNow } atau { uris: [] }
    api.post('/play', wrap(async (req, res) => {
        const ctx = needControl(req, res);
        if (!ctx) return;
        // Utamakan daftar lengkap (uri + judul + artis) supaya ada cadangan pencarian kalau link langsung gagal
        const rich = (Array.isArray(req.body?.tracks) ? req.body.tracks : [])
            .map((t) => ({ uri: clip(t?.uri, 500), title: clip(t?.title, 200), author: clip(t?.author, 120) })).filter((t) => t.uri);
        const uris = rich.length ? rich : (Array.isArray(req.body?.uris) ? req.body.uris : [req.body?.uri]).map((u) => clip(u, 500)).filter(Boolean);
        const list = uris.slice(0, MAX_PLAYLIST_TRACKS);
        if (!list.length) return res.status(400).json({ error: 'Missing track.' });
        const tracks = await enqueue(client, req.guild, req.user, ctx.mine, list, { playNow: Boolean(req.body?.playNow) });
        pushFeed(req.guild.id, {
            userId: req.user.id, username: req.user.username, avatar: imgProxy(avatarUrl(req.user.id, req.user.avatar)),
            action: 'queue', title: tracks.length === 1 ? tracks[0].info.title : `${tracks.length} songs`
        });
        res.json({ added: tracks.length, state: snapshot(client, req.guild, req.user) });
    }));

    api.get('/lyrics', wrap(async (req, res) => {
        if (!needGuild(req, res)) return;
        const player = client.riffy?.players?.get(req.guild.id);
        const info = player?.current?.info;
        if (!info) return res.json({ lines: [], plain: '' });
        const found = await lyrics.fetchSyncedLyrics(info.title, info.author, Math.round((info.length || 0) / 1000)).catch(() => null)
            || await lyrics.fetchLyrics(info.title, info.author, Math.round((info.length || 0) / 1000)).catch(() => null);
        if (!found) return res.json({ lines: [], plain: '' });
        res.json({ lines: lyrics.parseSyncedLyrics(found.syncedLyrics), plain: String(found.plainLyrics || found.lyrics || '').slice(0, 8000) });
    }));

    /* ----- Library pribadi ----- */
    api.get('/me', wrap(async (req, res) => {
        const doc = await userDoc(req.user.id);
        const out = (list) => list.map((t) => publicTrack(t));
        res.json({
            liked: out(doc.liked),
            history: doc.history.map((t) => publicTrack(t, { at: t.at })),
            playlists: doc.playlists.map((p) => ({ id: p.id, name: p.name, count: p.tracks.length, tracks: out(p.tracks), artwork: p.tracks[0] ? imgProxy(p.tracks[0].artwork) : null }))
        });
    }));

    api.get('/recommended', wrap(async (req, res) => {
        if (!needGuild(req, res)) return;
        const { ActivityGuildTrack: G } = models();
        const rows = await G.find({ guildId: req.guild.id }).sort({ plays: -1 }).limit(8).lean();
        res.json({ tracks: rows.map((t) => publicTrack(t, { plays: t.plays })) });
    }));

    api.get('/feed', wrap(async (req, res) => {
        if (!needGuild(req, res)) return;
        res.json({ items: feeds.get(req.guild.id) || [] });
    }));

    api.post('/like', wrap(async (req, res) => {
        const { ActivityUser: U } = models();
        const t = plainTrack(req.body?.track);
        if (!t.uri) return res.status(400).json({ error: 'Missing track.' });
        const doc = await userDoc(req.user.id);
        const has = doc.liked.some((x) => x.uri === t.uri);
        if (has) await U.updateOne({ userId: req.user.id }, { $pull: { liked: { uri: t.uri } } });
        else if (doc.liked.length < MAX_LIKED) await U.updateOne({ userId: req.user.id }, { $push: { liked: { $each: [t], $position: 0 } } });
        res.json({ liked: !has });
    }));

    api.post('/playlists', wrap(async (req, res) => {
        const { ActivityUser: U } = models();
        const name = clip(req.body?.name, 40).trim();
        if (!name) return res.status(400).json({ error: 'Give the playlist a name.' });
        const doc = await userDoc(req.user.id);
        if (doc.playlists.length >= MAX_PLAYLISTS) return res.status(400).json({ error: `You can have up to ${MAX_PLAYLISTS} playlists.` });
        const id = crypto.randomBytes(6).toString('hex');
        await U.updateOne({ userId: req.user.id }, { $push: { playlists: { id, name, tracks: [] } } });
        res.json({ id, name });
    }));

    api.delete('/playlists/:id', wrap(async (req, res) => {
        const { ActivityUser: U } = models();
        await U.updateOne({ userId: req.user.id }, { $pull: { playlists: { id: clip(req.params.id, 30) } } });
        res.json({ ok: true });
    }));

    api.post('/playlists/:id/add', wrap(async (req, res) => {
        const { ActivityUser: U } = models();
        const t = plainTrack(req.body?.track);
        if (!t.uri) return res.status(400).json({ error: 'Missing track.' });
        const doc = await userDoc(req.user.id);
        const pl = doc.playlists.find((p) => p.id === req.params.id);
        if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
        if (pl.tracks.some((x) => x.uri === t.uri)) return res.json({ added: false });
        if (pl.tracks.length >= MAX_PLAYLIST_TRACKS) return res.status(400).json({ error: 'This playlist is full.' });
        await U.updateOne({ userId: req.user.id, 'playlists.id': pl.id }, { $push: { 'playlists.$.tracks': t } });
        res.json({ added: true });
    }));

    api.post('/playlists/:id/remove', wrap(async (req, res) => {
        const { ActivityUser: U } = models();
        await U.updateOne({ userId: req.user.id, 'playlists.id': clip(req.params.id, 30) }, { $pull: { 'playlists.$.tracks': { uri: clip(req.body?.uri, 500) } } });
        res.json({ ok: true });
    }));

    require('./ludo').mount(api, { wrap, needGuild, avatarUrl, imgProxy });
    require('./gameRooms').mount(api, { wrap, needGuild, avatarUrl, imgProxy });

    app.use('/api', api);

    const posTimer = setInterval(() => {
        try { for (const [guildId, player] of client.riffy?.players || []) estimatePosition(guildId, player); } catch { /* abaikan */ }
    }, 100);
    posTimer.unref?.();

    /* ----- halaman Activity ----- */
    const indexFile = path.join(DIST, 'index.html');
    const notBuilt = (res) => res.status(503).type('text').send('Activity is not built yet. Check the Railway build log for "activity".');
    // Selalu cek versi terbaru (ETag), supaya hasil deploy baru langsung terpakai dan tidak tertahan cache 1 jam
    const noCache = (res) => res.setHeader('Cache-Control', 'no-cache');
    app.use('/activity-assets', express.static(DIST, { index: false, etag: true, setHeaders: noCache }));
    const sendIndex = (res) => { noCache(res); return res.sendFile(indexFile); };
    // Discord membuka Activity di "/" dengan parameter frame_id; halaman biasa tetap seperti semula.
    app.use((req, res, next) => {
        if (req.method === 'GET' && req.path === '/' && req.query.frame_id) {
            return fs.existsSync(indexFile) ? sendIndex(res) : notBuilt(res);
        }
        next();
    });
    app.get('/activity', (req, res) => (fs.existsSync(indexFile) ? sendIndex(res) : notBuilt(res)));

    /* ----- catat lagu yang diputar (popular, history, feed) ----- */
    const hook = () => {
        if (!client.riffy?.on) return false;
        client.riffy.on('trackStart', (player, track) => {
            try {
                const guild = client.guilds.cache.get(player.guildId);
                if (!guild) return;
                const ids = listenersOf(guild, player.voiceChannel).map((m) => m.id);
                if (track.requester?.id && !ids.includes(track.requester.id)) ids.push(track.requester.id);
                recordPlay(guild.id, ids, track);
            } catch (error) {
                console.error('[ACTIVITY] trackStart hook failed:', error.message);
            }
        });
        return true;
    };
    if (!hook()) {
        const timer = setInterval(() => { if (hook()) clearInterval(timer); }, 5000);
        timer.unref?.();
    }
}

module.exports = { mount, plainTrack };
