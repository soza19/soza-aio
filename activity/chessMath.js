'use strict';

/*
 * Aturan Catur (murni, tanpa Discord/Express): semua gerakan sah, skak, skakmat, rokade, en passant,
 * promosi, remis (stalemate, bahan kurang, 50 langkah, tiga kali posisi sama, kesepakatan), menyerah, dan jam.
 * Papan: indeks 0..63, baris 0 = rank 8 (sisi hitam), kolom 0 = file a. Bidak = warna+jenis, mis. 'wP', 'bK'.
 * Kursi room: 'w' (putih, jalan duluan) dan 'k' (hitam).
 */

const meta = { id: 'chess', name: 'Chess', min: 2, max: 2, colors: ['w', 'k'], turnMs: 600000 };

const CLOCK_MS = 10 * 60 * 1000;
const INC_MS = 5000;

const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const B_DIR = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const R_DIR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const rc = (sq) => [sq >> 3, sq & 7];
const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = (color) => (color === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';
const sqName = (sq) => FILES[sq & 7] + (8 - (sq >> 3));

function initialBoard() {
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    const b = new Array(64).fill(null);
    for (let c = 0; c < 8; c++) { b[c] = `b${back[c]}`; b[8 + c] = 'bP'; b[48 + c] = 'wP'; b[56 + c] = `w${back[c]}`; }
    return b;
}
function newPosition() {
    return { board: initialBoard(), turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null, half: 0, full: 1 };
}

/** Apakah petak `sq` diserang oleh warna `by`? */
function attacked(board, sq, by) {
    const [r, c] = rc(sq);
    const pr = by === 'w' ? r + 1 : r - 1; // bidak `by` yang menyerang berada satu baris di belakang
    for (const dc of [-1, 1]) if (on(pr, c + dc) && board[pr * 8 + c + dc] === `${by}P`) return true;
    for (const [dr, dc] of N_OFF) if (on(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === `${by}N`) return true;
    for (const [dr, dc] of K_OFF) if (on(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === `${by}K`) return true;
    for (const [dirs, kinds] of [[B_DIR, 'BQ'], [R_DIR, 'RQ']]) {
        for (const [dr, dc] of dirs) {
            let rr = r + dr, cc = c + dc;
            while (on(rr, cc)) {
                const p = board[rr * 8 + cc];
                if (p) { if (p[0] === by && kinds.includes(p[1])) return true; break; }
                rr += dr; cc += dc;
            }
        }
    }
    return false;
}
const kingSq = (board, color) => board.indexOf(`${color}K`);
const inCheck = (pos, color) => { const k = kingSq(pos.board, color); return k >= 0 && attacked(pos.board, k, other(color)); };

function pseudoMoves(pos) {
    const { board, turn, castle, ep } = pos, out = [];
    const push = (from, to, extra = {}) => out.push({ from, to, piece: board[from], ...extra });
    for (let sq = 0; sq < 64; sq++) {
        const p = board[sq];
        if (!p || p[0] !== turn) continue;
        const [r, c] = rc(sq), t = p[1];
        if (t === 'P') {
            const dir = turn === 'w' ? -1 : 1, start = turn === 'w' ? 6 : 1, last = turn === 'w' ? 0 : 7;
            const one = (r + dir) * 8 + c;
            if (on(r + dir, c) && !board[one]) {
                if (r + dir === last) for (const promo of 'QRBN') push(sq, one, { promo });
                else {
                    push(sq, one);
                    const two = (r + 2 * dir) * 8 + c;
                    if (r === start && !board[two]) push(sq, two, { dbl: true });
                }
            }
            for (const dc of [-1, 1]) {
                if (!on(r + dir, c + dc)) continue;
                const to = (r + dir) * 8 + c + dc, target = board[to];
                if (target && target[0] !== turn) {
                    if (r + dir === last) for (const promo of 'QRBN') push(sq, to, { promo, capture: true });
                    else push(sq, to, { capture: true });
                } else if (!target && ep === to) push(sq, to, { capture: true, enPassant: true });
            }
        } else if (t === 'N' || t === 'K') {
            for (const [dr, dc] of (t === 'N' ? N_OFF : K_OFF)) {
                if (!on(r + dr, c + dc)) continue;
                const to = (r + dr) * 8 + c + dc, target = board[to];
                if (!target || target[0] !== turn) push(sq, to, { capture: !!target });
            }
            if (t === 'K') {
                const home = turn === 'w' ? 60 : 4, foe = other(turn);
                if (sq === home && !attacked(board, home, foe)) {
                    if (castle[`${turn}K`] && !board[home + 1] && !board[home + 2] && board[home + 3] === `${turn}R` && !attacked(board, home + 1, foe) && !attacked(board, home + 2, foe)) push(sq, home + 2, { castle: 'K' });
                    if (castle[`${turn}Q`] && !board[home - 1] && !board[home - 2] && !board[home - 3] && board[home - 4] === `${turn}R` && !attacked(board, home - 1, foe) && !attacked(board, home - 2, foe)) push(sq, home - 2, { castle: 'Q' });
                }
            }
        } else {
            const dirs = t === 'B' ? B_DIR : t === 'R' ? R_DIR : [...B_DIR, ...R_DIR];
            for (const [dr, dc] of dirs) {
                let rr = r + dr, cc = c + dc;
                while (on(rr, cc)) {
                    const to = rr * 8 + cc, target = board[to];
                    if (!target) push(sq, to);
                    else { if (target[0] !== turn) push(sq, to, { capture: true }); break; }
                    rr += dr; cc += dc;
                }
            }
        }
    }
    return out;
}

/** Jalankan gerakan, hasilnya posisi baru (tanpa mengubah yang lama). */
function applyMove(pos, m) {
    const board = pos.board.slice(), turn = pos.turn, castle = { ...pos.castle };
    const piece = board[m.from];
    board[m.from] = null;
    if (m.enPassant) board[m.to + (turn === 'w' ? 8 : -8)] = null;
    board[m.to] = m.promo ? `${turn}${m.promo}` : piece;
    if (m.castle) {
        const home = turn === 'w' ? 60 : 4;
        if (m.castle === 'K') { board[home + 3] = null; board[home + 1] = `${turn}R`; } else { board[home - 4] = null; board[home - 1] = `${turn}R`; }
    }
    if (piece[1] === 'K') { castle[`${turn}K`] = false; castle[`${turn}Q`] = false; }
    for (const [sq, key] of [[63, 'wK'], [56, 'wQ'], [7, 'bK'], [0, 'bQ']]) if (m.from === sq || m.to === sq) castle[key] = false;
    return {
        board, turn: other(turn), castle,
        ep: m.dbl ? (m.from + m.to) / 2 : null,
        half: piece[1] === 'P' || m.capture ? 0 : pos.half + 1,
        full: pos.full + (turn === 'b' ? 1 : 0)
    };
}
function legalMoves(pos) {
    const color = pos.turn;
    return pseudoMoves(pos).filter((m) => !inCheck(applyMove(pos, m), color));
}

function insufficient(board) {
    const rest = board.filter((p) => p && p[1] !== 'K');
    if (!rest.length) return true;
    if (rest.length === 1 && 'BN'.includes(rest[0][1])) return true;
    if (rest.every((p) => p[1] === 'B')) {
        const shades = new Set(); board.forEach((p, sq) => { if (p && p[1] === 'B') shades.add(((sq >> 3) + (sq & 7)) % 2); });
        return shades.size === 1;
    }
    return false;
}
const posKey = (pos) => `${pos.board.map((p) => p || '-').join('')}${pos.turn}${Object.keys(pos.castle).filter((k) => pos.castle[k]).join('')}${pos.ep ?? ''}`;

/** Notasi aljabar (SAN) untuk gerakan `m` dari posisi `pos`. */
function toSan(pos, m, legal, after) {
    let s;
    if (m.castle) s = m.castle === 'K' ? 'O-O' : 'O-O-O';
    else {
        const t = m.piece[1];
        if (t === 'P') s = (m.capture ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? `=${m.promo}` : '');
        else {
            const same = legal.filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from);
            let dis = '';
            if (same.length) {
                if (!same.some((x) => (x.from & 7) === (m.from & 7))) dis = FILES[m.from & 7];
                else if (!same.some((x) => (x.from >> 3) === (m.from >> 3))) dis = String(8 - (m.from >> 3));
                else dis = sqName(m.from);
            }
            s = t + dis + (m.capture ? 'x' : '') + sqName(m.to);
        }
    }
    if (inCheck(after, after.turn)) s += legalMoves(after).length ? '+' : '#';
    return s;
}

/* ===== antarmuka engine untuk gameCore ===== */
const sideOf = (room, id) => (room.players[0].id === id ? 'w' : 'b');
const colorOf = (side) => (side === 'w' ? 0 : 1);

function start(room, now) {
    const pos = newPosition();
    room.g = { pos, clock: { w: CLOCK_MS, b: CLOCK_MS }, since: now, moves: [], last: null, eventN: 0, rep: { [posKey(pos)]: 1 }, drawOffer: null, result: null };
    room.turn = 0;
    room.deadline = now + CLOCK_MS;
}

function end(room, ctx, now, winnerSide, type) {
    const g = room.g;
    g.result = { type, winner: winnerSide };
    ctx.finish(room, winnerSide ? room.players[colorOf(winnerSide)].id : null, now);
}

function act(room, userId, action, now, ctx) {
    const g = room.g, side = sideOf(room, userId);
    switch (action.type) {
        case 'resign': end(room, ctx, now, other(side), 'resign'); return { ok: true };
        case 'offerDraw':
            if (g.drawOffer) return { error: 'A draw was already offered.' };
            g.drawOffer = userId; return { ok: true };
        case 'declineDraw':
            if (!g.drawOffer || g.drawOffer === userId) return { error: 'No draw offer to decline.' };
            g.drawOffer = null; return { ok: true };
        case 'acceptDraw':
            if (!g.drawOffer || g.drawOffer === userId) return { error: 'No draw offer to accept.' };
            end(room, ctx, now, null, 'agreement'); return { ok: true };
        case 'move': break;
        default: return { error: 'Unknown action.' };
    }
    if (room.players[room.turn].id !== userId) return { error: "It's not your turn." };
    const pos = g.pos, legal = legalMoves(pos);
    const from = Number(action.from), to = Number(action.to);
    let m = legal.filter((x) => x.from === from && x.to === to);
    if (!m.length) return { error: 'Illegal move.' };
    m = m.length > 1 ? (m.find((x) => x.promo === String(action.promo || 'Q').toUpperCase()) || m.find((x) => x.promo === 'Q')) : m[0];
    const elapsed = now - g.since;
    if (g.clock[side] - elapsed <= 0) { end(room, ctx, now, other(side), 'timeout'); return { ok: true }; }
    g.clock[side] = g.clock[side] - elapsed + INC_MS;
    g.since = now;
    const after = applyMove(pos, m);
    const san = toSan(pos, m, legal, after);
    g.pos = after; g.drawOffer = null;
    g.moves.push(san);
    g.last = { n: ++g.eventN, from: m.from, to: m.to, piece: m.piece, capture: !!m.capture, castle: m.castle || null, promo: m.promo || null, check: /[+#]$/.test(san), san };
    const key = posKey(after); g.rep[key] = (g.rep[key] || 0) + 1;
    const replies = legalMoves(after);
    if (!replies.length) { if (inCheck(after, after.turn)) end(room, ctx, now, side, 'checkmate'); else end(room, ctx, now, null, 'stalemate'); return { ok: true }; }
    if (insufficient(after.board)) { end(room, ctx, now, null, 'insufficient'); return { ok: true }; }
    if (after.half >= 100) { end(room, ctx, now, null, 'fifty'); return { ok: true }; }
    if (g.rep[key] >= 3) { end(room, ctx, now, null, 'repetition'); return { ok: true }; }
    room.turn = 1 - room.turn;
    room.deadline = now + g.clock[other(side)];
    return { ok: true };
}

/** Waktu habis: yang sedang jalan kalah. */
function tick(room, now, ctx) {
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    end(room, ctx, now, other(sideOf(room, room.players[room.turn].id)), 'timeout');
    return true;
}
function onLeave(room) { if (room.g && !room.g.result) room.g.result = { type: 'left', winner: null }; }

function view(room, userId) {
    const g = room.g; if (!g) return {};
    const pos = g.pos, mover = room.players[room.turn];
    const mySide = room.players[0]?.id === userId ? 'w' : (room.players[1]?.id === userId ? 'b' : null);
    const myTurn = room.status === 'playing' && mover && mover.id === userId;
    const legal = {}, promos = [];
    if (myTurn) for (const m of legalMoves(pos)) { (legal[m.from] = legal[m.from] || []); if (!legal[m.from].includes(m.to)) legal[m.from].push(m.to); if (m.promo) promos.push(`${m.from}-${m.to}`); }
    const run = room.status === 'playing' ? Date.now() - g.since : 0, turnSide = pos.turn;
    const clock = { w: Math.max(0, g.clock.w - (turnSide === 'w' ? run : 0)), b: Math.max(0, g.clock.b - (turnSide === 'b' ? run : 0)) };
    return {
        board: pos.board, turn: turnSide, side: mySide, legal, promos: [...new Set(promos)], clock, running: room.status === 'playing',
        check: room.status === 'playing' && inCheck(pos, turnSide) ? kingSq(pos.board, turnSide) : -1,
        last: g.last, moves: g.moves, drawOffer: g.drawOffer, result: g.result
    };
}

module.exports = { meta, start, act, tick, view, onLeave, legalMoves, applyMove, newPosition, inCheck, insufficient, attacked, sqName, CLOCK_MS, INC_MS };
