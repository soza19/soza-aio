'use strict';

/*
 * Aturan Ular Tangga (murni, tanpa Discord/Express).
 * Papan 10x10 (petak 1..100). Lempar dadu, jalan; mendarat di kaki tangga naik, di kepala ular turun.
 * Harus pas 100 untuk menang (kelebihan = diam). Angka 6 = lempar lagi; tiga kali 6 beruntun = giliran hangus.
 */

const crypto = require('crypto');

const LADDERS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
const SNAKES = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
const GOAL = 100;
const TURN_MS = 25000;
const IDLE_TURN_MS = 2000;
const AFK_AFTER = 2;
const AFK_LEAVE = 5;

const rollDie = () => crypto.randomInt(1, 7);

/** Hitung hasil satu lemparan dari petak `from` (tanpa efek samping). */
function resolve(from, dice) {
    let landed = from + dice;
    if (landed > GOAL) landed = from; // kelebihan: diam
    let to = landed, kind = null;
    if (LADDERS[landed]) { to = LADDERS[landed]; kind = 'ladder'; }
    else if (SNAKES[landed]) { to = SNAKES[landed]; kind = 'snake'; }
    return { landed, to, kind };
}

const meta = { id: 'snakes', name: 'Snakes & Ladders', min: 2, max: 4, colors: ['r', 'g', 'y', 'b'], turnMs: TURN_MS };

function start(room, now, ctx) {
    const g = { pos: {}, dice: 0, diceBy: null, sixes: 0, last: null, eventN: 0 };
    for (const p of room.players) { g.pos[p.id] = 0; p.missed = 0; }
    room.g = g;
    room.turn = room.players.findIndex((p) => !p.left);
    ctx.setDeadline(room, now, TURN_MS);
}

/** Aksi pemain: hanya 'roll'. */
function act(room, userId, action, now, ctx, forced) {
    if (action?.type !== 'roll') return { error: 'Unknown action.' };
    const player = room.players[room.turn];
    if (!player || player.id !== userId) return { error: "It's not your turn." };
    const g = room.g;
    const dice = rollDie();
    const from = g.pos[userId];
    g.dice = dice; g.diceBy = userId;
    if (!forced) player.missed = 0;
    let ev;
    if (dice === 6 && g.sixes >= 2) {
        ev = { type: 'triple6', id: userId, dice, from, landed: from, to: from, kind: null };
        g.sixes = 0;
        g.last = { n: ++g.eventN, ...ev };
        ctx.nextTurn(room, now, TURN_MS);
        return { ok: true };
    }
    const r = resolve(from, dice);
    g.pos[userId] = r.to;
    ev = { type: 'move', id: userId, dice, from, landed: r.landed, to: r.to, kind: r.kind };
    g.last = { n: ++g.eventN, ...ev };
    if (r.to === GOAL) { ctx.finish(room, userId, now); return { ok: true }; }
    if (dice === 6) { g.sixes += 1; ctx.setDeadline(room, now, TURN_MS, player); }
    else { g.sixes = 0; ctx.nextTurn(room, now, TURN_MS); }
    return { ok: true };
}

/** Waktu habis -> lempar otomatis; terlalu sering -> keluar. */
function tick(room, now, ctx) {
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    const player = room.players[room.turn];
    if (!player) return false;
    player.missed = (player.missed || 0) + 1;
    if (player.missed >= AFK_LEAVE) { ctx.leave(room, player.id, now); return true; }
    act(room, player.id, { type: 'roll' }, now, ctx, true);
    return true;
}

function view(room) {
    const g = room.g || {};
    return { pos: g.pos || {}, dice: g.dice || 0, diceBy: g.diceBy || null, last: g.last || null, goal: GOAL, snakes: SNAKES, ladders: LADDERS };
}

module.exports = { meta, start, act, tick, view, resolve, LADDERS, SNAKES, GOAL, IDLE_TURN_MS, AFK_AFTER, TURN_MS };
