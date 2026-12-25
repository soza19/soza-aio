'use strict';

/*
 * Logika room umum untuk game giliran (Ular Tangga, Uno, Catur, Poker): pemain, warna/kursi, mulai,
 * giliran, keluar, main lagi. Aturan tiap game ada di engine-nya (mis. snakesMath.js) dengan bentuk:
 *   meta { id, name, min, max, colors, turnMs }, start(room, now, ctx), act(room, userId, action, now, ctx),
 *   tick(room, now, ctx) -> boolean, view(room, userId), (opsional) onLeave(room, userId, now, ctx)
 */

const stamp = (room, now) => { room.rev = (room.rev || 0) + 1; room.updatedAt = now; };
const active = (room) => room.players.filter((p) => !p.left);
const playerById = (room, id) => room.players.find((p) => p.id === id && !p.left) || null;

function createRoom(engine, { id, name, user, now }) {
    const room = { id, game: engine.meta.id, name, hostId: user.id, status: 'waiting', players: [], turn: 0, deadline: 0, winner: null, rev: 1, createdAt: now, updatedAt: now, finishedAt: 0, g: null };
    room.players.push({ id: user.id, name: user.name, avatar: user.avatar, color: engine.meta.colors[0], left: false, missed: 0 });
    return room;
}

function join(engine, room, user, now) {
    if (playerById(room, user.id)) return { ok: true };
    if (room.status !== 'waiting') return { error: 'The game already started. You can watch it.' };
    if (active(room).length >= engine.meta.max) return { error: 'This room is full.' };
    const free = engine.meta.colors.find((c) => !active(room).some((p) => p.color === c));
    room.players.push({ id: user.id, name: user.name, avatar: user.avatar, color: free, left: false, missed: 0 });
    stamp(room, now);
    return { ok: true };
}

function setColor(engine, room, userId, color, now) {
    const p = playerById(room, userId);
    if (!p) return { error: 'You are not in this room.' };
    if (room.status !== 'waiting') return { error: 'The game already started.' };
    if (!engine.meta.colors.includes(color)) return { error: 'Unknown color.' };
    if (active(room).some((x) => x.color === color && x.id !== userId)) return { error: 'That seat is taken.' };
    p.color = color;
    stamp(room, now);
    return { ok: true };
}

/** Giliran berikutnya (urutan kursi = urutan warna di engine). */
function nextTurn(room, now, turnMs) {
    const n = room.players.length;
    for (let i = 1; i <= n; i++) {
        const idx = (room.turn + i) % n;
        if (!room.players[idx].left) { room.turn = idx; break; }
    }
    setDeadline(room, now, turnMs);
}
function setDeadline(room, now, turnMs, player) {
    const p = player || room.players[room.turn];
    room.deadline = now + (p && p.missed >= 2 ? 2000 : turnMs);
}
function finish(room, winnerId, now) {
    room.status = 'finished'; room.winner = winnerId; room.deadline = 0; room.finishedAt = now;
}

function makeCtx(engine) {
    const ctx = { setDeadline, nextTurn, finish, leave: (room, id, now) => leave(engine, room, id, now) };
    return ctx;
}

function setOpts(engine, room, userId, opts, now) {
    if (!engine.setOpts) return { error: 'This game has no options.' };
    if (room.hostId !== userId) return { error: 'Only the host can change the settings.' };
    if (room.status !== 'waiting') return { error: 'The game already started.' };
    const out = engine.setOpts(room, opts || {});
    if (out?.error) return out;
    stamp(room, now);
    return { ok: true };
}

function start(engine, room, userId, now) {
    if (room.hostId !== userId) return { error: 'Only the host can start the game.' };
    if (room.status !== 'waiting') return { error: 'The game already started.' };
    if (active(room).length < engine.meta.min) return { error: `Need at least ${engine.meta.min} players.` };
    room.players = room.players.filter((p) => !p.left);
    // urutan giliran mengikuti urutan warna
    room.players.sort((a, b) => engine.meta.colors.indexOf(a.color) - engine.meta.colors.indexOf(b.color));
    room.status = 'playing'; room.winner = null;
    engine.start(room, now, makeCtx(engine));
    stamp(room, now);
    return { ok: true };
}

function act(engine, room, userId, action, now) {
    if (room.status !== 'playing') return { error: 'The game is not running.' };
    if (!playerById(room, userId)) return { error: 'You are not in this game.' };
    const out = engine.act(room, userId, action || {}, now, makeCtx(engine));
    if (out?.error) return out;
    stamp(room, now);
    return { ok: true };
}

function tick(engine, room, now) {
    if (room.status !== 'playing') return false;
    const changed = engine.tick(room, now, makeCtx(engine));
    if (changed) stamp(room, now);
    return !!changed;
}

function leave(engine, room, userId, now) {
    const idx = room.players.findIndex((p) => p.id === userId && !p.left);
    if (idx < 0) return { ok: true };
    if (room.status === 'waiting' || room.status === 'finished') {
        room.players.splice(idx, 1);
        if (room.winner === userId) room.winner = null;
    } else {
        const wasTurn = room.turn === idx;
        room.players[idx].left = true;
        engine.onLeave?.(room, userId, now);
        const left = active(room);
        if (left.length <= 1) { if (left[0]) finish(room, left[0].id, now); else finish(room, null, now); }
        else if (wasTurn) { if (engine.advance) engine.advance(room, now, makeCtx(engine)); else nextTurn(room, now, engine.meta.turnMs); }
    }
    if (!active(room).length) { stamp(room, now); return { empty: true }; }
    if (room.hostId === userId) room.hostId = active(room)[0].id;
    stamp(room, now);
    return { ok: true };
}

function rematch(engine, room, userId, now) {
    if (room.status !== 'finished') return { error: 'The game is not over.' };
    if (room.hostId !== userId) return { error: 'Only the host can start a new game.' };
    room.players = room.players.filter((p) => !p.left);
    room.status = 'waiting'; room.winner = null; room.g = null; room.deadline = 0;
    for (const p of room.players) p.missed = 0;
    stamp(room, now);
    return { ok: true };
}

function view(engine, room, userId, now) {
    const mine = playerById(room, userId);
    const turn = room.status === 'playing' ? room.players[room.turn] : null;
    return {
        id: room.id, game: room.game, name: room.name, status: room.status, hostId: room.hostId, rev: room.rev,
        turnId: turn && !turn.left ? turn.id : null,
        ttl: room.deadline ? Math.max(0, room.deadline - now) : 0, winner: room.winner,
        players: room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, left: p.left, host: p.id === room.hostId })),
        you: { id: userId, color: mine?.color || null, host: room.hostId === userId, playing: !!mine },
        min: engine.meta.min, max: engine.meta.max, colors: engine.meta.colors, opts: room.opts || null,
        state: engine.view(room, userId)
    };
}

module.exports = { createRoom, join, setColor, setOpts, start, act, tick, leave, rematch, view, playerById, active };
