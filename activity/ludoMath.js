'use strict';

/*
 * Aturan Ludo (murni, tanpa Discord/Express) supaya mudah diuji.
 *
 * Papan: jalur bersama 52 petak (indeks 0..51, searah jarum jam).
 * Tiap warna mulai di petak START[warna]. Posisi bidak (p):
 *   -1       = di kandang
 *   0..50    = jalur bersama (51 petak; petak global = (START + p) % 52)
 *   51..55   = lorong akhir milik warna itu (5 petak)
 *   56       = sudah sampai tengah (selesai)
 * Aturan: 6 untuk keluar kandang, 6 / makan bidak / sampai tengah = lempar lagi,
 * tiga kali 6 beruntun = giliran hangus, masuk tengah harus pas, petak aman tidak bisa dimakan.
 */

const crypto = require('crypto');

const COLORS = ['r', 'g', 'y', 'b']; // urutan giliran (searah jarum jam): merah, hijau, kuning, biru
const START = { r: 0, g: 13, y: 26, b: 39 };
const TRACK = 52;
const LAST_TRACK = 50;
const FINISH = 56;
const TURN_MS = 30000;
const IDLE_TURN_MS = 2000; // pemain yang sudah beberapa kali tidak bergerak dimainkan otomatis
const AFK_AFTER = 2; // setelah sekian kali habis waktu, dimainkan otomatis
const AFK_LEAVE = 6; // setelah sekian kali habis waktu, dianggap keluar

const rollDie = () => crypto.randomInt(1, 7);

const globalCell = (color, p) => (START[color] + p) % TRACK;
// petak aman: petak awal tiap warna dan petak bintang (awal + 8)
const isSafeCell = (g) => g % 13 === 0 || g % 13 === 8;

const newTokens = () => [-1, -1, -1, -1];
const active = (room) => room.players.filter((p) => !p.left);
const playerById = (room, id) => room.players.find((p) => p.id === id && !p.left) || null;
const currentPlayer = (room) => room.players[room.turn] || null;

/** Gerakan sah untuk satu pemain dengan angka dadu `roll` (bidak kembar di posisi sama dihitung sekali). */
function legalMoves(player, roll) {
    const seen = new Set();
    const out = [];
    player.tokens.forEach((p, i) => {
        if (p === FINISH || seen.has(p)) return;
        const ok = p === -1 ? roll === 6 : p + roll <= FINISH;
        if (!ok) return;
        seen.add(p);
        out.push(i);
    });
    return out;
}

const stamp = (room, now) => { room.rev = (room.rev || 0) + 1; room.updatedAt = now; };
const setDeadline = (room, now) => {
    const p = currentPlayer(room);
    room.deadline = now + (p && p.missed >= AFK_AFTER ? IDLE_TURN_MS : TURN_MS);
};
const event = (room, e) => { room.eventN = (room.eventN || 0) + 1; room.last = { n: room.eventN, ...e }; };

/** Pindah ke pemain berikutnya yang masih ada. */
function nextTurn(room, now) {
    const n = room.players.length;
    for (let k = 1; k <= n; k++) {
        const idx = (room.turn + k) % n;
        if (!room.players[idx].left) { room.turn = idx; break; }
    }
    room.phase = 'roll';
    room.dice = null;
    room.legal = [];
    room.sixes = 0;
    setDeadline(room, now);
}

function checkWinner(room, now) {
    const done = room.players.find((p) => !p.left && p.tokens.every((t) => t === FINISH));
    const alive = active(room);
    const winner = done || (room.status === 'playing' && alive.length === 1 ? alive[0] : null);
    if (!winner) return false;
    room.status = 'finished';
    room.winner = winner.id;
    room.phase = 'over';
    room.legal = [];
    room.deadline = 0;
    room.finishedAt = now;
    return true;
}

/** Jalankan satu gerakan. Mengembalikan ringkasan untuk animasi. */
function applyMove(room, player, tokenIdx, now) {
    const from = player.tokens[tokenIdx];
    const to = from === -1 ? 0 : from + room.dice;
    player.tokens[tokenIdx] = to;
    const captured = [];
    if (to >= 0 && to <= LAST_TRACK) {
        const g = globalCell(player.color, to);
        if (!isSafeCell(g)) {
            for (const other of active(room)) {
                if (other.id === player.id) continue;
                other.tokens.forEach((p, i) => {
                    if (p >= 0 && p <= LAST_TRACK && globalCell(other.color, p) === g) {
                        other.tokens[i] = -1;
                        captured.push({ id: other.id, token: i });
                    }
                });
            }
        }
    }
    const reached = to === FINISH;
    event(room, { type: 'move', id: player.id, token: tokenIdx, from, to, dice: room.dice, captured, reached });
    if (checkWinner(room, now)) return;
    if (room.dice === 6 || captured.length || reached) {
        room.phase = 'roll';
        room.legal = [];
        room.dice = room.dice === 6 ? room.dice : null;
        setDeadline(room, now);
    } else {
        nextTurn(room, now);
    }
}

/** Lempar dadu oleh pemain yang sedang giliran. */
function roll(room, userId, now, rng = rollDie) {
    const player = currentPlayer(room);
    if (room.status !== 'playing' || !player || player.id !== userId) return { error: 'Not your turn.' };
    if (room.phase !== 'roll') return { error: 'Pick a token to move.' };
    player.missed = 0;
    return doRoll(room, player, now, rng);
}

function doRoll(room, player, now, rng) {
    const d = rng();
    room.dice = d;
    room.sixes = d === 6 ? (room.sixes || 0) + 1 : 0;
    stamp(room, now);
    if (room.sixes >= 3) {
        event(room, { type: 'triple6', id: player.id, dice: d });
        nextTurn(room, now);
        return { ok: true };
    }
    const legal = legalMoves(player, d);
    if (!legal.length) {
        event(room, { type: 'nomove', id: player.id, dice: d });
        nextTurn(room, now);
        room.dice = d; // tetap tampilkan angka yang keluar
        room.diceBy = player.id;
        return { ok: true };
    }
    room.diceBy = player.id;
    if (legal.length === 1) {
        applyMove(room, player, legal[0], now);
        stamp(room, now);
        return { ok: true };
    }
    room.phase = 'move';
    room.legal = legal;
    setDeadline(room, now);
    event(room, { type: 'roll', id: player.id, dice: d });
    return { ok: true };
}

/** Pilih bidak untuk digerakkan. */
function move(room, userId, tokenIdx, now) {
    const player = currentPlayer(room);
    if (room.status !== 'playing' || !player || player.id !== userId) return { error: 'Not your turn.' };
    if (room.phase !== 'move') return { error: 'Roll the dice first.' };
    if (!room.legal.includes(tokenIdx)) return { error: 'That token cannot move.' };
    player.missed = 0;
    applyMove(room, player, tokenIdx, now);
    stamp(room, now);
    return { ok: true };
}

/** Pilihan otomatis (waktu habis): makan > masuk tengah > keluar kandang > paling maju. */
function autoPick(room, player) {
    let best = room.legal[0];
    let bestScore = -1;
    for (const i of room.legal) {
        const from = player.tokens[i];
        const to = from === -1 ? 0 : from + room.dice;
        let score = from === -1 ? 30 : from;
        if (to === FINISH) score += 50;
        if (to <= LAST_TRACK) {
            const g = globalCell(player.color, to);
            if (!isSafeCell(g) && active(room).some((o) => o.id !== player.id && o.tokens.some((p) => p >= 0 && p <= LAST_TRACK && globalCell(o.color, p) === g))) score += 100;
        }
        if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
}

/** Dipanggil berkala: mainkan otomatis kalau waktu giliran habis. Mengembalikan true kalau ada yang berubah. */
function tick(room, now, rng = rollDie) {
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    const player = currentPlayer(room);
    if (!player) return false;
    player.missed = (player.missed || 0) + 1;
    if (player.missed >= AFK_LEAVE) {
        leave(room, player.id, now);
        return true;
    }
    if (room.phase === 'roll') doRoll(room, player, now, rng);
    else if (room.phase === 'move') { applyMove(room, player, autoPick(room, player), now); stamp(room, now); }
    else return false;
    return true;
}

function createRoom({ id, name, user, now }) {
    return {
        id, name, hostId: user.id, status: 'waiting',
        players: [{ id: user.id, name: user.name, avatar: user.avatar, color: COLORS[0], tokens: newTokens(), left: false, missed: 0 }],
        turn: 0, phase: 'wait', dice: null, diceBy: null, legal: [], sixes: 0, deadline: 0, winner: null, last: null, eventN: 0,
        rev: 1, createdAt: now, updatedAt: now, finishedAt: 0
    };
}

function join(room, user, now) {
    if (room.status !== 'waiting') return { error: 'This game already started.' };
    if (playerById(room, user.id)) return { ok: true };
    if (room.players.length >= COLORS.length) return { error: 'This room is full.' };
    const color = COLORS.find((c) => !room.players.some((p) => p.color === c));
    room.players.push({ id: user.id, name: user.name, avatar: user.avatar, color, tokens: newTokens(), left: false, missed: 0 });
    stamp(room, now);
    return { ok: true };
}

function setColor(room, userId, color, now) {
    if (room.status !== 'waiting') return { error: 'The game already started.' };
    const me = playerById(room, userId);
    if (!me) return { error: 'You are not in this room.' };
    if (!COLORS.includes(color)) return { error: 'Unknown color.' };
    if (room.players.some((p) => p.color === color && p.id !== userId)) return { error: 'That color is taken.' };
    me.color = color;
    stamp(room, now);
    return { ok: true };
}

function start(room, userId, now) {
    if (room.status !== 'waiting') return { error: 'The game already started.' };
    if (room.hostId !== userId) return { error: 'Only the host can start.' };
    if (room.players.length < 2) return { error: 'You need at least 2 players.' };
    room.players.sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color));
    for (const p of room.players) { p.tokens = newTokens(); p.missed = 0; p.left = false; }
    room.status = 'playing';
    room.winner = null;
    room.turn = 0;
    room.phase = 'roll';
    room.dice = null;
    room.diceBy = null;
    room.legal = [];
    room.sixes = 0;
    room.last = null;
    setDeadline(room, now);
    stamp(room, now);
    return { ok: true };
}

/** Keluar dari room. Mengembalikan { empty: true } kalau room kosong dan boleh dihapus. */
function leave(room, userId, now) {
    const idx = room.players.findIndex((p) => p.id === userId && !p.left);
    if (idx < 0) return { ok: true };
    if (room.status === 'waiting' || room.status === 'finished') {
        room.players.splice(idx, 1);
        if (room.status === 'finished' && room.winner === userId) room.winner = null;
    } else {
        const wasTurn = room.turn === idx;
        room.players[idx].left = true;
        room.players[idx].tokens = newTokens();
        event(room, { type: 'left', id: userId });
        if (!checkWinner(room, now) && wasTurn) nextTurn(room, now);
    }
    if (!room.players.some((p) => !p.left)) { stamp(room, now); return { empty: true }; }
    if (room.hostId === userId) room.hostId = room.players.find((p) => !p.left).id;
    stamp(room, now);
    return { ok: true };
}

/** Main lagi dengan pemain yang sama. */
function rematch(room, userId, now) {
    if (room.status !== 'finished') return { error: 'The game is not over.' };
    if (room.hostId !== userId) return { error: 'Only the host can start a new game.' };
    room.players = room.players.filter((p) => !p.left);
    room.status = 'waiting';
    room.phase = 'wait';
    room.winner = null;
    room.dice = null;
    room.legal = [];
    room.last = null;
    room.deadline = 0;
    for (const p of room.players) { p.tokens = newTokens(); p.missed = 0; }
    stamp(room, now);
    return { ok: true };
}

module.exports = {
    COLORS, START, TRACK, LAST_TRACK, FINISH, TURN_MS,
    rollDie, globalCell, isSafeCell, legalMoves, nextTurn,
    createRoom, join, setColor, start, roll, move, tick, leave, rematch, playerById, currentPlayer, active
};
