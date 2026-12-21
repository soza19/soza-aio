'use strict';

/*
 * Aturan Uno (murni, tanpa Discord/Express).
 * Kartu ditulis string: warna (r y g b) + nilai: '0'..'9', 'S' skip, 'R' balik arah, 'D' tambah 2 (mis. 'g5', 'rD');
 * wild = 'w', wild tambah 4 = 'w4'. Total 108 kartu.
 * Aturan yang dipakai: cocokkan warna atau nilai/simbol; kartu pertama selalu angka; skip melewati pemain berikutnya;
 * balik arah (dengan 2 pemain = skip); +2 / +4 membuat pemain berikutnya mengambil kartu dan dilewati (tidak ditumpuk);
 * tidak ada tantangan untuk +4; "UNO" otomatis (tanpa hukuman); tidak bisa main = ambil 1 kartu, boleh langsung dimainkan kalau cocok.
 * Pemenang = yang pertama menghabiskan kartu.
 */

const crypto = require('crypto');

const COLORS = ['r', 'y', 'g', 'b'];
const HAND = 7;
const TURN_MS = 30000;
const AFK_LEAVE = 4;

const meta = { id: 'uno', name: 'Uno', min: 2, max: 6, colors: ['r', 'g', 'y', 'b', 'p', 'o'], turnMs: TURN_MS };

const isWild = (c) => c[0] === 'w';
const val = (c) => c.slice(1);
const isNumber = (c) => !isWild(c) && /^\d$/.test(val(c));

function buildDeck() {
    const d = [];
    for (const c of COLORS) {
        d.push(`${c}0`);
        for (let n = 1; n <= 9; n++) d.push(`${c}${n}`, `${c}${n}`);
        for (const s of ['S', 'R', 'D']) d.push(`${c}${s}`, `${c}${s}`);
    }
    for (let i = 0; i < 4; i++) d.push('w', 'w4');
    return d;
}
function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

/** Boleh dimainkan di atas kartu `top` dengan warna aktif `color`? */
function canPlay(card, top, color) {
    if (isWild(card)) return true;
    if (card[0] === color) return true;
    return !isWild(top) && val(card) === val(top);
}

function take(g, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
        if (!g.deck.length) {
            if (g.discard.length <= 1) break;
            const top = g.discard.pop();
            g.deck = shuffle(g.discard);
            g.discard = [top];
        }
        out.push(g.deck.pop());
    }
    return out;
}

const activeIdx = (room) => room.players.map((p, i) => (p.left ? -1 : i)).filter((i) => i >= 0);
function stepTurn(room, k) {
    const n = room.players.length;
    let idx = room.turn;
    for (let s = 0; s < k; s++) {
        for (let i = 1; i <= n; i++) {
            const j = (((idx + room.g.dir * i) % n) + n) % n;
            if (!room.players[j].left) { idx = j; break; }
        }
    }
    room.turn = idx;
}
function nextIdx(room) {
    const save = room.turn; stepTurn(room, 1); const j = room.turn; room.turn = save; return j;
}

function start(room, now, ctx) {
    const g = { deck: shuffle(buildDeck()), discard: [], hands: {}, color: 'r', dir: 1, drawn: null, last: null, eventN: 0 };
    for (const p of room.players) { g.hands[p.id] = []; p.missed = 0; }
    for (let r = 0; r < HAND; r++) for (const p of room.players) g.hands[p.id].push(...take(g, 1));
    let first = g.deck.pop();
    while (!isNumber(first)) { g.deck.unshift(first); first = g.deck.pop(); }
    g.discard.push(first); g.color = first[0];
    room.g = g;
    room.turn = room.players.findIndex((p) => !p.left);
    ctx.setDeadline(room, now, TURN_MS);
}

function advance(room, now, ctx, k = 1) {
    room.g.drawn = null;
    stepTurn(room, k);
    ctx.setDeadline(room, now, TURN_MS);
}

function bestColor(hand) {
    const cnt = { r: 0, y: 0, g: 0, b: 0 };
    for (const c of hand) if (!isWild(c)) cnt[c[0]]++;
    return COLORS.reduce((a, c) => (cnt[c] > cnt[a] ? c : a), 'r');
}

function act(room, userId, action, now, ctx, forced) {
    const g = room.g, player = room.players[room.turn];
    if (!player || player.id !== userId) return { error: "It's not your turn." };
    const hand = g.hands[userId];
    const top = g.discard[g.discard.length - 1];
    if (!forced) player.missed = 0;
    const ev = (e) => { g.last = { n: ++g.eventN, id: userId, ...e }; };

    if (action.type === 'play') {
        const card = String(action.card || '');
        const at = hand.indexOf(card);
        if (at < 0) return { error: 'You do not have that card.' };
        if (g.drawn && card !== g.drawn) return { error: 'You can only play the card you just drew.' };
        if (!canPlay(card, top, g.color)) return { error: "That card can't be played now." };
        let color = card[0];
        if (isWild(card)) {
            color = String(action.color || '');
            if (!COLORS.includes(color)) return { error: 'Choose a color.' };
        }
        hand.splice(at, 1);
        g.discard.push(card);
        g.color = color;
        g.drawn = null;
        if (!hand.length) {
            ev({ type: 'play', card, color, effect: null });
            ctx.finish(room, userId, now);
            return { ok: true };
        }
        const n = activeIdx(room).length;
        const v = val(card);
        let effect = null, target = null, count = 0, steps = 1;
        if (v === 'R') {
            if (n === 2) { effect = 'skip'; steps = 2; } else { effect = 'reverse'; g.dir *= -1; }
        } else if (v === 'S') { effect = 'skip'; steps = 2; }
        else if (v === 'D' || card === 'w4') {
            effect = v === 'D' ? 'draw2' : 'draw4'; count = v === 'D' ? 2 : 4; steps = 2;
        }
        if (effect === 'skip' || effect === 'draw2' || effect === 'draw4') {
            const t = room.players[nextIdx(room)];
            target = t.id;
            if (count) { const got = take(g, count); g.hands[t.id].push(...got); count = got.length; }
        }
        ev({ type: 'play', card, color, effect, target, count });
        advance(room, now, ctx, steps);
        return { ok: true };
    }

    if (action.type === 'draw') {
        if (g.drawn) return { error: 'You already drew a card.' };
        const [card] = take(g, 1);
        if (!card) { ev({ type: 'pass' }); advance(room, now, ctx); return { ok: true }; }
        hand.push(card);
        ev({ type: 'draw', count: 1 });
        if (canPlay(card, top, g.color)) { g.drawn = card; ctx.setDeadline(room, now, TURN_MS, player); }
        else advance(room, now, ctx);
        return { ok: true };
    }

    if (action.type === 'pass') {
        if (!g.drawn) return { error: 'Draw a card first.' };
        ev({ type: 'pass' });
        advance(room, now, ctx);
        return { ok: true };
    }
    return { error: 'Unknown action.' };
}

/** Waktu habis: mainkan kartu pertama yang cocok, kalau tidak ada ambil kartu; terlalu sering = keluar. */
function tick(room, now, ctx) {
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    const player = room.players[room.turn];
    if (!player) return false;
    player.missed = (player.missed || 0) + 1;
    if (player.missed >= AFK_LEAVE) { ctx.leave(room, player.id, now); return true; }
    const g = room.g, id = player.id;
    const playIt = () => {
        const hand = g.hands[id], top = g.discard[g.discard.length - 1];
        const card = g.drawn || hand.find((c) => canPlay(c, top, g.color));
        if (!card) return false;
        return !act(room, id, { type: 'play', card, color: bestColor(hand) }, now, ctx, true).error;
    };
    if (playIt()) return true;
    if (!g.drawn) { act(room, id, { type: 'draw' }, now, ctx, true); if (room.status === 'playing' && g.drawn && room.players[room.turn]?.id === id) playIt(); return true; }
    act(room, id, { type: 'pass' }, now, ctx, true);
    return true;
}

function onLeave(room, userId) {
    const g = room.g; if (!g) return;
    const hand = g.hands[userId] || [];
    g.deck.unshift(...hand);
    delete g.hands[userId];
    if (room.players[room.turn]?.id === userId) g.drawn = null;
}

const ORDER = { r: 0, y: 1, g: 2, b: 3, w: 4 };
function view(room, userId) {
    const g = room.g;
    if (!g) return {};
    const me = room.players[room.turn];
    const myTurn = room.status === 'playing' && me && me.id === userId;
    const hand = [...(g.hands[userId] || [])].sort((a, b) => (ORDER[a[0]] - ORDER[b[0]]) || val(a).localeCompare(val(b)));
    const top = g.discard[g.discard.length - 1];
    const playable = myTurn ? hand.map((c, i) => (g.drawn ? (c === g.drawn ? i : -1) : (canPlay(c, top, g.color) ? i : -1))).filter((i) => i >= 0) : [];
    const counts = {};
    for (const p of room.players) if (!p.left) counts[p.id] = (g.hands[p.id] || []).length;
    return { hand, playable, top, color: g.color, dir: g.dir, deck: g.deck.length, counts, canPass: !!(myTurn && g.drawn), last: g.last };
}

module.exports = { meta, start, act, tick, view, onLeave, advance, canPlay, buildDeck, TURN_MS };
