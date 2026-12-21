'use strict';

/*
 * Aturan Poker Texas Hold'em TANPA taruhan (murni, tanpa Discord/Express).
 * Kartu ditulis string: nilai (2-9, T, J, Q, K, A) + jenis (s h d c), mis. 'As', 'Td'.
 * Satu tangan = satu game. Tiap pemain dapat 2 kartu tertutup. Ada 4 putaran (preflop, flop, turn, river):
 * di tiap putaran pemain bergiliran memilih "stay" (tetap main) atau "fold" (keluar). Setelah semua selesai,
 * kartu bersama dibuka (3, lalu 1, lalu 1). Setelah putaran river: yang masih main beradu (7 kartu, ambil 5 terbaik).
 * Kalau tinggal satu pemain yang belum fold, dia langsung menang. Seri = menang bersama.
 * Waktu habis = otomatis fold; terlalu sering = keluar dari game.
 */

const crypto = require('crypto');

const TURN_MS = 20000;
const AFK_LEAVE = 3;
const RANKS = '23456789TJQKA';
const SUITS = 'shdc';
const STREETS = [0, 3, 4, 5]; // jumlah kartu bersama yang terlihat di tiap putaran
const CATS = ['high', 'pair', 'twopair', 'trips', 'straight', 'flush', 'full', 'quads', 'sflush'];

const meta = { id: 'poker', name: 'Poker', min: 2, max: 6, colors: ['r', 'g', 'y', 'b', 'p', 'o'], turnMs: TURN_MS };

const rankOf = (c) => RANKS.indexOf(c[0]) + 2;

function buildDeck() { const d = []; for (const r of RANKS) for (const s of SUITS) d.push(r + s); return d; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Nilai 5 kartu: [kategori, ...pembanding] (makin besar makin kuat). */
function eval5(cards) {
    const rs = cards.map(rankOf).sort((a, b) => b - a);
    const flush = cards.every((c) => c[1] === cards[0][1]);
    const uniq = [...new Set(rs)];
    let high = 0;
    if (uniq.length === 5) {
        if (rs[0] - rs[4] === 4) high = rs[0];
        else if (rs[0] === 14 && rs[1] === 5) high = 5; // A-2-3-4-5
    }
    const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
    const groups = Object.keys(cnt).map(Number).sort((a, b) => (cnt[b] - cnt[a]) || (b - a));
    const shape = groups.map((r) => cnt[r]).join('');
    if (high && flush) return [8, high];
    if (shape === '41') return [7, ...groups];
    if (shape === '32') return [6, ...groups];
    if (flush) return [5, ...rs];
    if (high) return [4, high];
    if (shape === '311') return [3, ...groups];
    if (shape === '221') return [2, ...groups];
    if (shape === '2111') return [1, ...groups];
    return [0, ...rs];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };

/** Terbaik dari 5-7 kartu. */
function best(cards) {
    let top = null, pick = null;
    const n = cards.length;
    for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) {
        const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
        const sc = eval5(five);
        if (!top || cmp(sc, top) > 0) { top = sc; pick = five; }
    }
    return { score: top, cards: pick, cat: CATS[top[0]] };
}

const alive = (room) => room.players.filter((p) => !p.left && !room.g.folded[p.id]);

function start(room, now, ctx) {
    const deck = shuffle(buildDeck());
    const g = { hole: {}, board: [], street: 0, folded: {}, acted: {}, last: null, eventN: 0, result: null, rest: [] };
    for (const p of room.players) { p.missed = 0; if (p.left) g.folded[p.id] = true; }
    const seated = room.players.filter((p) => !p.left);
    for (let r = 0; r < 2; r++) for (const p of seated) (g.hole[p.id] = g.hole[p.id] || []).push(deck.pop());
    deck.pop(); // kartu buangan
    g.rest = deck;
    room.g = g;
    room.turn = room.players.findIndex((p) => !p.left);
    ctx.setDeadline(room, now, TURN_MS);
}

function endGame(room, now, ctx, winners, byFold) {
    const g = room.g;
    const hands = {}, ranks = {};
    if (!byFold) for (const p of alive(room)) { hands[p.id] = g.hole[p.id]; const b = best([...g.hole[p.id], ...g.board]); ranks[p.id] = { cat: b.cat, cards: b.cards }; }
    g.result = { winners, byFold, hands, ranks };
    ctx.finish(room, winners[0], now);
}

/** Tentukan siapa berikutnya; kalau putaran selesai buka kartu; kalau tinggal satu pemain, dia menang. */
function settle(room, now, ctx) {
    const g = room.g;
    if (room.status === 'finished') return;
    const live = alive(room);
    if (live.length <= 1) { endGame(room, now, ctx, live.length ? [live[0].id] : [], true); return; }
    const need = room.players.findIndex((p) => !p.left && !g.folded[p.id] && !g.acted[p.id]);
    if (need >= 0) {
        // urutan: lanjut dari giliran sekarang searah kursi
        const n = room.players.length;
        for (let i = 1; i <= n; i++) {
            const idx = (room.turn + i) % n, p = room.players[idx];
            if (!p.left && !g.folded[p.id] && !g.acted[p.id]) { room.turn = idx; break; }
        }
        ctx.setDeadline(room, now, TURN_MS);
        return;
    }
    if (g.street >= 3) { // showdown
        const scored = live.map((p) => ({ id: p.id, sc: best([...g.hole[p.id], ...g.board]).score }));
        let topSc = scored[0].sc; for (const s of scored) if (cmp(s.sc, topSc) > 0) topSc = s.sc;
        const winners = scored.filter((s) => cmp(s.sc, topSc) === 0).map((s) => s.id);
        endGame(room, now, ctx, winners, false);
        return;
    }
    g.street++;
    const want = STREETS[g.street] - g.board.length;
    for (let i = 0; i < want; i++) g.board.push(g.rest.pop());
    g.acted = {};
    room.turn = room.players.findIndex((p) => !p.left && !g.folded[p.id]);
    ctx.setDeadline(room, now, TURN_MS);
}

function advance(room, now, ctx) { settle(room, now, ctx); }

function act(room, userId, action, now, ctx, forced) {
    const g = room.g, player = room.players[room.turn];
    if (!player || player.id !== userId) return { error: "It's not your turn." };
    if (!forced) player.missed = 0;
    if (action.type === 'stay') {
        g.acted[userId] = true;
        g.last = { n: ++g.eventN, type: 'stay', id: userId };
    } else if (action.type === 'fold') {
        g.folded[userId] = true;
        g.last = { n: ++g.eventN, type: 'fold', id: userId };
    } else return { error: 'Unknown action.' };
    settle(room, now, ctx);
    return { ok: true };
}

function tick(room, now, ctx) {
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    const player = room.players[room.turn];
    if (!player) return false;
    player.missed = (player.missed || 0) + 1;
    if (player.missed >= AFK_LEAVE) { ctx.leave(room, player.id, now); return true; }
    act(room, player.id, { type: 'fold' }, now, ctx, true);
    return true;
}

function onLeave(room, userId, now) {
    const g = room.g; if (!g) return;
    g.folded[userId] = true;
    const live = alive(room);
    if (live.length <= 1 && room.status === 'playing') {
        g.result = { winners: live.length ? [live[0].id] : [], byFold: true, hands: {}, ranks: {} };
        room.status = 'finished'; room.winner = live[0]?.id || null; room.deadline = 0; room.finishedAt = now;
    }
}

function view(room, userId) {
    const g = room.g;
    if (!g) return {};
    const me = room.players[room.turn];
    const myTurn = room.status === 'playing' && me && me.id === userId;
    const hole = g.hole[userId] || [];
    const folded = {}, acted = {};
    for (const p of room.players) { folded[p.id] = !!g.folded[p.id]; acted[p.id] = !!g.acted[p.id]; }
    const mineCat = hole.length && g.board.length >= 3 && !g.folded[userId] ? best([...hole, ...g.board]) : null;
    return {
        hole, board: g.board, street: g.street, folded, acted, myTurn: !!myTurn, last: g.last,
        mine: mineCat ? { cat: mineCat.cat, cards: mineCat.cards } : null,
        result: room.status === 'finished' ? g.result : null
    };
}

module.exports = { meta, start, act, tick, view, onLeave, advance, best, eval5, cmp, buildDeck, TURN_MS };
