'use strict';

/*
 * Aturan Monopoli (murni, tanpa Discord/Express), mengikuti aturan Monopoli klasik:
 *  - 40 petak (data di monopolyBoard.js), modal $1500, lewat/mendarat di Start +$200.
 *  - Dua dadu; angka kembar = lempar lagi; kembar 3x berturut-turut = masuk penjara.
 *  - Petak kosong boleh dibeli; kalau tidak dibeli (atau uang kurang) dilelang ke semua pemain.
 *  - Sewa: biasa, x2 kalau satu grup warna dikuasai (belum ada rumah), tabel sewa rumah/hotel, stasiun 25/50/100/200,
 *    utilitas 4x atau 10x dadu. Properti yang digadaikan tidak menarik sewa.
 *  - Membangun rumah/hotel harus merata dalam satu grup, stok terbatas (32 rumah, 12 hotel). Jual bangunan = setengah harga.
 *  - Gadai = setengah harga; tebus = gadai + 10%. Properti gadai yang berpindah tangan: pemilik baru bayar bunga 10%.
 *  - Penjara: bayar $50 / kartu bebas / lempar kembar, paksa bayar setelah 3 kali gagal. Kartu Kesempatan & Dana Umum.
 *  - Tukar-menukar properti/uang/kartu antar pemain (hanya di giliran pemain yang mengajukan).
 *  - Uang kurang = harus jual/gadai sampai cukup, atau bangkrut. Bangkrut ke pemain: semua aset pindah ke dia (bangunan dijual
 *    ke bank dulu); bangkrut ke bank: properti dilelang satu per satu. Yang tersisa terakhir menang.
 * Penyederhanaan: kartu "terima dari tiap pemain" hanya mengambil sebanyak uang yang dimiliki pemain itu; transaksi
 * tukar-menukar hanya diajukan oleh pemain yang sedang giliran; properti bangkrut-ke-bank dilelang tanpa status gadai.
 */

const crypto = require('crypto');
const B = require('./monopolyBoard');

const bd = (room) => room.g.bd;
const AFK_LEAVE = 3;
const MS = { roll: 45000, buy: 40000, end: 60000, debt: 90000, auction: 20000, bid: 10000, trade: 45000 };

const meta = { id: 'monopoly', name: 'Monopoly', min: 2, max: 8, colors: ['r', 'g', 'y', 'b', 'p', 'o', 'w', 'k'], turnMs: MS.roll };

const rnd = (n) => crypto.randomInt(n);
const die = () => crypto.randomInt(1, 7);
function shuffled(n) { const a = Array.from({ length: n }, (_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const ids = (room) => room.players.filter((p) => !p.left && !room.g.out[p.id]).map((p) => p.id);
const curP = (room) => room.players[room.turn];
const curGone = (room) => { const p = curP(room); return !p || p.left || !!room.g.out[p.id]; };
const freeIdx = (key) => (key === 'c' ? B.CHANCE : B.CHEST).findIndex((c) => c.k === 'free');
const mortVal = (s) => s.p / 2;
const unmortCost = (s) => Math.ceil(mortVal(s) * 1.1);
const interest = (s) => Math.ceil(mortVal(s) * 0.1);

function log(room, e) {
    const g = room.g;
    g.n += 1;
    const ev = { n: g.n, ...e };
    g.log.push(ev);
    if (g.log.length > 40) g.log.shift();
    g.last = ev;
    return ev;
}

function setTurnDeadline(room, now, ms) {
    const p = curP(room);
    room.deadline = now + (p && p.missed >= 2 ? 2500 : ms);
}
function finishGame(room, winnerId, now) {
    room.status = 'finished'; room.winner = winnerId; room.deadline = 0; room.finishedAt = now;
}

/* ---------- start ---------- */
function start(room, now) {
    const k = Math.max(1, Math.round((room.opts?.cash || B.START_CASH) / B.START_CASH));
    const g = {
        bd: B.scaleBoard(k), pos: {}, cash: {}, own: Array(40).fill(null), jail: {}, tries: {}, free: {}, out: {},
        dbl: 0, extra: false, phase: 'roll', buyFor: null, dice: null, rollN: 0, owed: null, auction: null, trade: null, queue: [],
        pendingMove: 0, afk: false, supply: { h: B.HOUSES, k: B.HOTELS },
        decks: { c: shuffled(B.CHANCE.length), h: shuffled(B.CHEST.length) }, log: [], n: 0, last: null
    };
    for (const p of room.players) { g.pos[p.id] = 0; g.cash[p.id] = g.bd.start; g.free[p.id] = []; p.missed = 0; }
    room.g = g;
    room.turn = rnd(room.players.filter((p) => !p.left).length);
    setTurnDeadline(room, now, MS.roll);
}

/* ---------- aturan dasar ---------- */
const owns = (room, id, i) => room.g.own[i] && room.g.own[i].o === id;
const hasGroup = (room, owner, grp) => B.GROUPS[grp].every((j) => room.g.own[j] && room.g.own[j].o === owner);
const groupBuildings = (room, grp) => B.GROUPS[grp].some((j) => room.g.own[j] && room.g.own[j].h > 0);

function rentOf(room, i, diceTotal, railMult = 1) {
    const g = room.g, s = bd(room).sq[i], o = g.own[i];
    if (s.t === 'prop') {
        if (o.h > 0) return s.r[o.h];
        return s.r[0] * (hasGroup(room, o.o, s.g) ? 2 : 1);
    }
    if (s.t === 'rail') { const c = B.RAILS.filter((j) => g.own[j] && g.own[j].o === o.o).length; return 25 * g.bd.k * 2 ** (c - 1) * railMult; }
    const c = B.UTILS.filter((j) => g.own[j] && g.own[j].o === o.o).length;
    return diceTotal * (c >= 2 ? 10 : 4) * g.bd.k;
}

/** Aset yang bisa dicairkan (untuk menentukan bangkrut): uang + setengah harga bangunan + nilai gadai. */
function liquidValue(room, id) {
    const g = room.g;
    let v = g.cash[id];
    g.own.forEach((o, i) => { if (o && o.o === id) { const s = bd(room).sq[i]; if (s.t === 'prop') v += Math.floor((s.h / 2) * o.h); if (!o.m) v += mortVal(s); } });
    return v;
}

function collectGo(room, id) {
    room.g.cash[id] += bd(room).go;
    log(room, { type: 'go', id, amt: bd(room).go });
}

function jailPlayer(room, id) {
    const g = room.g;
    g.pos[id] = B.JAIL_POS; g.jail[id] = true; g.tries[id] = 0; g.extra = false; g.dbl = 0;
    log(room, { type: 'jail', id });
}

/** Tagih uang: bayar langsung kalau cukup, kalau tidak jadi utang (phase debt). */
function charge(room, id, to, amt, why) {
    const g = room.g;
    if (amt <= 0) return;
    if (g.cash[id] >= amt) { payNow(room, id, to, amt, why); return; }
    g.owed = { to, amt, why };
}
function payNow(room, id, to, amt, why) {
    const g = room.g;
    g.cash[id] -= amt;
    if (to === 'each') {
        const others = ids(room).filter((x) => x !== id);
        const per = why?.n || 0;
        for (const o of others) g.cash[o] += per;
        log(room, { type: 'eachpay', id, n: per, amt });
    } else if (to !== 'bank' && !g.out[to]) {
        g.cash[to] += amt;
        log(room, { type: 'rent', id, to, amt, sq: why?.sq ?? null });
    } else log(room, { type: 'tax', id, amt, sq: why?.sq ?? null, why: why?.what || null });
}

function movePlayer(room, id, to, collect) {
    const g = room.g, from = g.pos[id];
    g.pos[id] = to;
    if (collect && to < from) collectGo(room, id);
}

/* ---------- lelang ---------- */
function startAuction(room, i, now, then = 'resolve') {
    const g = room.g;
    g.auction = { sq: i, bid: 0, by: null, passed: [], then };
    g.phase = 'auction'; g.buyFor = null;
    room.deadline = now + MS.auction;
    log(room, { type: 'auction', sq: i });
}
function canOutbid(room) {
    const a = room.g.auction;
    return ids(room).filter((x) => !a.passed.includes(x) && x !== a.by && room.g.cash[x] > a.bid);
}
function auctionDone(room, now) {
    const g = room.g, a = g.auction;
    if (!a) return;
    if (a.by) {
        g.cash[a.by] -= a.bid;
        g.own[a.sq] = { o: a.by, h: 0, m: false };
        log(room, { type: 'won', id: a.by, sq: a.sq, amt: a.bid });
    } else log(room, { type: 'nobid', sq: a.sq });
    const then = a.then;
    g.auction = null;
    if (g.queue.length) { startAuction(room, g.queue.shift(), now, then); return; }
    g.phase = 'end';
    if (then === 'next') advanceTurn(room, now);
    else afterResolve(room, now);
}

/* ---------- alur giliran ---------- */
function advanceTurn(room, now) {
    const g = room.g, n = room.players.length;
    if (ids(room).length <= 1) { finishGame(room, ids(room)[0] || null, now); return; }
    g.extra = false; g.dbl = 0; g.owed = null; g.trade = null; g.buyFor = null; g.pendingMove = 0; g.afk = false; g.phase = 'roll';
    for (let i = 1; i <= n; i++) {
        const idx = (room.turn + i) % n;
        const p = room.players[idx];
        if (!p.left && !g.out[p.id]) { room.turn = idx; break; }
    }
    setTurnDeadline(room, now, MS.roll);
}

/** Dipanggil setelah satu langkah selesai (beli/lelang/bayar/kartu). */
function afterResolve(room, now) {
    const g = room.g;
    if (room.status !== 'playing') return;
    if (curGone(room)) { advanceTurn(room, now); return; }
    g.trade = null;
    if (g.owed) { g.phase = 'debt'; setTurnDeadline(room, now, MS.debt); return; }
    if (g.extra) { g.extra = false; g.phase = 'roll'; setTurnDeadline(room, now, MS.roll); return; }
    g.phase = 'end'; setTurnDeadline(room, now, MS.end);
}

function drawCard(room, id, key, now, ctx) {
    const g = room.g, deck = g.decks[key], defs = key === 'c' ? bd(room).chance : bd(room).chest;
    const idx = deck.shift();
    const card = defs[idx];
    if (card.k === 'free') g.free[id].push(key); else deck.push(idx);
    log(room, { type: 'card', id, deck: key, c: idx });
    switch (card.k) {
        case 'go': movePlayer(room, id, 0, true); return 'done';
        case 'to': movePlayer(room, id, card.s, true); return land(room, id, now, {});
        case 'rail': {
            const p = g.pos[id], to = B.RAILS.find((r) => r > p) ?? B.RAILS[0];
            movePlayer(room, id, to, true); return land(room, id, now, { railMult: 2 });
        }
        case 'util': {
            const p = g.pos[id], to = B.UTILS.find((r) => r > p) ?? B.UTILS[0];
            movePlayer(room, id, to, true);
            const a = die(), b = die();
            g.dice = [a, b]; g.rollN += 1;
            log(room, { type: 'roll', id, d: [a, b], card: true });
            return land(room, id, now, { utilMult: 10, dice: a + b });
        }
        case 'gain': g.cash[id] += card.n; log(room, { type: 'gain', id, amt: card.n }); return 'done';
        case 'pay': charge(room, id, 'bank', card.n, { what: 'card' }); return 'done';
        case 'back': g.pos[id] = (g.pos[id] + 37) % 40; return land(room, id, now, {});
        case 'jail': jailPlayer(room, id); return 'done';
        case 'free': return 'done';
        case 'repair': {
            let hs = 0, ks = 0;
            g.own.forEach((o) => { if (o && o.o === id) { if (o.h === 5) ks++; else hs += o.h; } });
            charge(room, id, 'bank', hs * card.h + ks * card.hot, { what: 'repair' }); return 'done';
        }
        case 'eachpay': {
            const others = ids(room).filter((x) => x !== id);
            charge(room, id, 'each', card.n * others.length, { n: card.n }); return 'done';
        }
        case 'eachget': {
            let got = 0;
            for (const o of ids(room).filter((x) => x !== id)) { const take = Math.min(card.n, g.cash[o]); g.cash[o] -= take; got += take; }
            g.cash[id] += got; log(room, { type: 'gain', id, amt: got, each: true }); return 'done';
        }
        default: return 'done';
    }
}

/** Efek mendarat di petak. Mengembalikan 'wait' kalau menunggu keputusan (beli / lelang). */
function land(room, id, now, o) {
    const g = room.g, i = g.pos[id], s = bd(room).sq[i];
    if (s.t === 'prop' || s.t === 'rail' || s.t === 'util') {
        const own = g.own[i];
        if (!own) {
            if (g.cash[id] >= s.p) { g.phase = 'buy'; g.buyFor = i; setTurnDeadline(room, now, MS.buy); return 'wait'; }
            startAuction(room, i, now, 'resolve'); return 'wait';
        }
        if (own.o === id || own.m) return 'done';
        let amt;
        if (s.t === 'util') {
            const c = B.UTILS.filter((j) => g.own[j] && g.own[j].o === own.o).length;
            amt = (o.dice || (g.dice ? g.dice[0] + g.dice[1] : 7)) * (o.utilMult || (c >= 2 ? 10 : 4)) * g.bd.k;
        } else amt = rentOf(room, i, 0, o.railMult || 1);
        charge(room, id, own.o, amt, { sq: i });
        return 'done';
    }
    if (s.t === 'tax') { charge(room, id, 'bank', s.a, { sq: i, what: s.k }); return 'done'; }
    if (s.t === 'chance') return drawCard(room, id, 'c', now);
    if (s.t === 'cc') return drawCard(room, id, 'h', now);
    if (s.t === 'gotojail') { jailPlayer(room, id); return 'done'; }
    return 'done';
}

function resolveLanding(room, id, now) {
    const res = land(room, id, now, { dice: room.g.dice ? room.g.dice[0] + room.g.dice[1] : 0 });
    if (res === 'done') afterResolve(room, now);
}

function doRoll(room, id, now) {
    const g = room.g;
    const a = die(), b = die(), dbl = a === b, total = a + b;
    g.dice = [a, b]; g.rollN += 1;
    log(room, { type: 'roll', id, d: [a, b] });
    if (g.jail[id]) {
        if (dbl) {
            g.jail[id] = false; g.tries[id] = 0; g.extra = false;
            log(room, { type: 'out', id, how: 'doubles' });
            movePlayer(room, id, (g.pos[id] + total) % 40, true);
            return resolveLanding(room, id, now);
        }
        g.tries[id] += 1;
        if (g.tries[id] < 3) { g.phase = 'end'; setTurnDeadline(room, now, MS.end); return undefined; }
        // gagal 3 kali: wajib bayar denda lalu jalan sesuai angka dadu
        g.jail[id] = false; g.tries[id] = 0; g.extra = false;
        log(room, { type: 'out', id, how: 'forced' });
        if (g.cash[id] >= bd(room).fine) { g.cash[id] -= bd(room).fine; log(room, { type: 'tax', id, amt: bd(room).fine, why: 'jail' }); movePlayer(room, id, (g.pos[id] + total) % 40, true); return resolveLanding(room, id, now); }
        g.owed = { to: 'bank', amt: bd(room).fine, why: { what: 'jail' } }; g.pendingMove = total;
        g.phase = 'debt'; setTurnDeadline(room, now, MS.debt);
        return undefined;
    }
    if (dbl) {
        g.dbl += 1;
        if (g.dbl >= 3) { jailPlayer(room, id); g.phase = 'end'; setTurnDeadline(room, now, MS.end); return undefined; }
        g.extra = true;
    } else { g.dbl = 0; g.extra = false; }
    const from = g.pos[id], to = (from + total) % 40;
    g.pos[id] = to;
    if (from + total >= 40) collectGo(room, id);
    return resolveLanding(room, id, now);
}

/* ---------- bangun / gadai ---------- */
function groupHs(room, grp) { return B.GROUPS[grp].map((j) => room.g.own[j].h); }
function canBuild(room, id, i) {
    const g = room.g, s = bd(room).sq[i], o = g.own[i];
    if (s.t !== 'prop' || !o || o.o !== id || o.m || o.h >= 5) return false;
    if (!hasGroup(room, id, s.g)) return false;
    if (B.GROUPS[s.g].some((j) => g.own[j].m)) return false;
    if (o.h > Math.min(...groupHs(room, s.g))) return false;
    if (g.cash[id] < s.h) return false;
    return o.h < 4 ? g.supply.h > 0 : g.supply.k > 0;
}
function canSell(room, id, i) {
    const g = room.g, s = bd(room).sq[i], o = g.own[i];
    if (s.t !== 'prop' || !o || o.o !== id || o.h <= 0) return false;
    if (o.h < Math.max(...groupHs(room, s.g))) return false;
    if (o.h === 5 && g.supply.h < 4) return false;
    return true;
}
const canMortgage = (room, id, i) => { const o = room.g.own[i]; if (!o || o.o !== id || o.m) return false; const s = bd(room).sq[i]; return s.t !== 'prop' || !groupBuildings(room, s.g); };
const canUnmortgage = (room, id, i) => { const o = room.g.own[i]; return !!(o && o.o === id && o.m && room.g.cash[id] >= unmortCost(bd(room).sq[i])); };

function doBuild(room, id, i) {
    const g = room.g, o = g.own[i], s = bd(room).sq[i];
    g.cash[id] -= s.h;
    if (o.h < 4) g.supply.h -= 1; else { g.supply.k -= 1; g.supply.h += 4; }
    o.h += 1;
    log(room, { type: 'build', id, sq: i, h: o.h });
}
function doSell(room, id, i) {
    const g = room.g, o = g.own[i], s = bd(room).sq[i];
    g.cash[id] += Math.floor(s.h / 2);
    if (o.h === 5) { g.supply.k += 1; g.supply.h -= 4; } else g.supply.h += 1;
    o.h -= 1;
    log(room, { type: 'sellb', id, sq: i, h: o.h });
}

/** Cek utang setelah menjual/menggadai: kalau uang cukup, bayar dan lanjut. */
function trySettle(room, now) {
    const g = room.g;
    if (!g.owed) return;
    const id = curP(room).id;
    if (g.cash[id] < g.owed.amt) return;
    const { to, amt, why } = g.owed;
    g.owed = null;
    payNow(room, id, to, amt, why);
    if (g.pendingMove) {
        const total = g.pendingMove; g.pendingMove = 0;
        movePlayer(room, id, (g.pos[id] + total) % 40, true);
        resolveLanding(room, id, now);
    } else afterResolve(room, now);
}

/* ---------- bangkrut / keluar ---------- */
function stripAssets(room, id, to, now) {
    const g = room.g;
    // bangunan dijual ke bank (setengah harga masuk uang pemain)
    g.own.forEach((o, i) => {
        if (o && o.o === id && o.h > 0) {
            const s = bd(room).sq[i];
            g.cash[id] += Math.floor(s.h / 2) * o.h;
            if (o.h === 5) { g.supply.k += 1; } else g.supply.h += o.h;
            o.h = 0;
        }
    });
    const mine = [];
    g.own.forEach((o, i) => { if (o && o.o === id) mine.push(i); });
    if (to && to !== 'bank' && !g.out[to]) {
        g.cash[to] += g.cash[id];
        for (const i of mine) {
            const o = g.own[i]; o.o = to;
            if (o.m) { const cost = Math.min(g.cash[to], interest(bd(room).sq[i])); g.cash[to] -= cost; }
        }
        g.free[to].push(...g.free[id]);
    } else {
        for (const i of mine) g.own[i] = null;
        g.queue.push(...mine);
        for (const key of g.free[id]) g.decks[key].push(freeIdx(key)); // kartu bebas penjara kembali ke tumpukan
    }
    g.cash[id] = 0; g.free[id] = [];
    g.out[id] = true;
    g.jail[id] = false;
    log(room, { type: 'bankrupt', id, to: to && to !== 'bank' ? to : null });
    void now;
}

function dropFromAuctionTrade(room, id) {
    const g = room.g;
    if (g.trade && (g.trade.from === id || g.trade.to === id)) g.trade = null;
    if (g.auction) {
        if (g.auction.by === id) { g.auction.by = null; g.auction.bid = 0; }
        if (!g.auction.passed.includes(id)) g.auction.passed.push(id);
    }
}

function bankrupt(room, id, now) {
    const g = room.g;
    const to = g.owed && g.owed.to !== 'each' ? g.owed.to : 'bank';
    g.owed = null; g.pendingMove = 0;
    stripAssets(room, id, to, now);
    dropFromAuctionTrade(room, id);
    if (ids(room).length <= 1) { finishGame(room, ids(room)[0] || null, now); return; }
    if (g.queue.length) { startAuction(room, g.queue.shift(), now, 'next'); return; }
    advanceTurn(room, now);
}

function onLeave(room, userId, now) {
    const g = room.g;
    if (!g || g.out[userId]) return;
    const wasOwed = g.owed && curP(room)?.id === userId;
    if (wasOwed) g.owed = null;
    stripAssets(room, userId, 'bank', now);
    g.queue.length = 0; // pemain keluar: properti kembali ke bank tanpa lelang
    dropFromAuctionTrade(room, userId);
    if (ids(room).length <= 1) { finishGame(room, ids(room)[0] || null, now); return; }
    if (g.auction && !canOutbid(room).length) {
        const wasCur = curP(room)?.id === userId;
        auctionDone(room, now);
        if (wasCur) g.skipAdvance = true; // auctionDone sudah memindah giliran; jangan dipindah dua kali oleh core
    }
}

function advance(room, now) {
    if (room.status !== 'playing') return;
    if (room.g.skipAdvance) { room.g.skipAdvance = false; return; }
    if (room.g.auction) return; // setelah lelang selesai giliran otomatis pindah (curGone)
    advanceTurn(room, now);
}

/* ---------- tukar-menukar ---------- */
const intOf = (v) => Math.max(0, Math.floor(Number(v) || 0));
function cleanSide(side) {
    const props = [...new Set((Array.isArray(side?.props) ? side.props : []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < 40))];
    return { cash: intOf(side?.cash), props, free: Math.min(2, intOf(side?.free)) };
}
function checkTrade(room, t) {
    const g = room.g;
    const sides = [[t.from, t.give], [t.to, t.take]];
    for (const [id, s] of sides) {
        if (g.out[id]) return 'That player is out.';
        if (s.cash > g.cash[id]) return 'Not enough cash for that offer.';
        if (s.free > g.free[id].length) return 'Not enough Get Out of Jail Free cards.';
        for (const i of s.props) {
            const o = g.own[i];
            if (!o || o.o !== id) return 'Property not owned.';
            if (bd(room).sq[i].t === 'prop' && groupBuildings(room, bd(room).sq[i].g)) return 'Sell the buildings in that color group first.';
        }
    }
    if (!t.give.cash && !t.give.props.length && !t.give.free && !t.take.cash && !t.take.props.length && !t.take.free) return 'The offer is empty.';
    // bunga properti gadai untuk penerima
    const fee = (props) => props.reduce((a, i) => a + (g.own[i].m ? interest(bd(room).sq[i]) : 0), 0);
    if (g.cash[t.to] + t.give.cash - t.take.cash < fee(t.give.props)) return 'Not enough cash for the mortgage interest.';
    if (g.cash[t.from] + t.take.cash - t.give.cash < fee(t.take.props)) return 'Not enough cash for the mortgage interest.';
    return null;
}
function execTrade(room, t) {
    const g = room.g;
    g.cash[t.from] += t.take.cash - t.give.cash;
    g.cash[t.to] += t.give.cash - t.take.cash;
    const g1 = g.free[t.from].splice(0, t.give.free), g2 = g.free[t.to].splice(0, t.take.free);
    g.free[t.from].push(...g2); g.free[t.to].push(...g1);
    for (const [props, newOwner] of [[t.give.props, t.to], [t.take.props, t.from]]) {
        for (const i of props) {
            const o = g.own[i]; o.o = newOwner;
            if (o.m) g.cash[newOwner] -= interest(bd(room).sq[i]);
        }
    }
    log(room, { type: 'trade', id: t.from, to: t.to, give: t.give, take: t.take });
}

/* ---------- aksi pemain ---------- */
function act(room, userId, action, now, ctx, forced) {
    const g = room.g, type = String(action.type || '');
    if (g.out[userId]) return { error: 'You are out of the game.' };
    const meId = userId;
    const turnId = curP(room)?.id;
    const myTurn = turnId === meId;

    /* --- lelang: semua pemain --- */
    if (g.phase === 'auction' && g.auction) {
        const a = g.auction;
        if (type === 'bid') {
            if (a.passed.includes(meId)) return { error: 'You already passed.' };
            const amt = Math.floor(Number(action.amount));
            if (!Number.isFinite(amt) || amt <= a.bid) return { error: 'Bid must be higher than the current bid.' };
            if (amt > g.cash[meId]) return { error: 'Not enough cash.' };
            a.bid = amt; a.by = meId;
            room.deadline = now + MS.bid;
            log(room, { type: 'bid', id: meId, amt, sq: a.sq });
            if (!canOutbid(room).length) auctionDone(room, now);
            return { ok: true };
        }
        if (type === 'pass') {
            if (a.by === meId) return { error: 'You have the highest bid.' };
            if (!a.passed.includes(meId)) a.passed.push(meId);
            if (!canOutbid(room).length) auctionDone(room, now);
            return { ok: true };
        }
        if (type !== 'leave') return { error: 'An auction is in progress.' };
    }

    /* --- jawaban tukar-menukar --- */
    if (g.trade) {
        const t = g.trade;
        if (type === 'tradeok' || type === 'tradeno') {
            if (meId !== t.to) return { error: 'This offer is not for you.' };
            if (type === 'tradeno') { g.trade = null; log(room, { type: 'tradeno', id: t.from, to: t.to }); setTurnDeadline(room, now, g.phase === 'roll' ? MS.roll : MS.end); return { ok: true }; }
            const err = checkTrade(room, t);
            if (err) { g.trade = null; setTurnDeadline(room, now, g.phase === 'roll' ? MS.roll : MS.end); return { error: err }; }
            execTrade(room, t); g.trade = null;
            setTurnDeadline(room, now, g.phase === 'roll' ? MS.roll : MS.end);
            return { ok: true };
        }
        if (type === 'tradecancel') {
            if (meId !== t.from) return { error: 'Only the proposer can cancel.' };
            g.trade = null; setTurnDeadline(room, now, g.phase === 'roll' ? MS.roll : MS.end); return { ok: true };
        }
        return { error: 'Waiting for a trade answer.' };
    }

    /* --- bangun / jual / gadai / tebus / tukar: boleh kapan saja (kecuali saat lelang), seperti Monopoli asli --- */
    if (['build', 'sell', 'mortgage', 'unmortgage', 'trade'].includes(type)) {
        const debtor = g.phase === 'debt' && myTurn;
        if (type === 'trade') {
            if (g.phase !== 'roll' && g.phase !== 'end') return { error: 'Not now.' };
            const to = String(action.to || '');
            if (to === meId || !ids(room).includes(to)) return { error: 'Choose another player.' };
            const t = { from: meId, to, give: cleanSide(action.give), take: cleanSide(action.take), end: now + MS.trade };
            const err = checkTrade(room, t);
            if (err) return { error: err };
            g.trade = t;
            room.deadline = t.end;
            log(room, { type: 'tradeoffer', id: meId, to });
            return { ok: true };
        }
        const i = Math.floor(Number(action.sq));
        if (!(i >= 0 && i < 40)) return { error: 'Unknown square.' };
        if (type === 'build') {
            if (debtor) return { error: 'Pay your debt first.' };
            if (!canBuild(room, meId, i)) return { error: "You can't build here." };
            doBuild(room, meId, i);
        } else if (type === 'sell') {
            if (!canSell(room, meId, i)) return { error: "You can't sell here." };
            doSell(room, meId, i);
        } else if (type === 'mortgage') {
            if (!canMortgage(room, meId, i)) return { error: "You can't mortgage this." };
            g.own[i].m = true; g.cash[meId] += mortVal(bd(room).sq[i]);
            log(room, { type: 'mortgage', id: meId, sq: i });
        } else {
            if (debtor) return { error: 'Pay your debt first.' };
            if (!canUnmortgage(room, meId, i)) return { error: "You can't redeem this." };
            g.cash[meId] -= unmortCost(bd(room).sq[i]); g.own[i].m = false;
            log(room, { type: 'unmortgage', id: meId, sq: i });
        }
        if (debtor) trySettle(room, now);
        return { ok: true };
    }

    if (!myTurn) return { error: "It's not your turn." };
    if (!forced) { room.players[room.turn].missed = 0; g.afk = false; }

    switch (type) {
        case 'roll': {
            if (g.phase !== 'roll') return { error: "You can't roll now." };
            doRoll(room, meId, now);
            return { ok: true };
        }
        case 'jailpay': {
            if (g.phase !== 'roll' || !g.jail[meId]) return { error: 'You are not in jail.' };
            if (g.cash[meId] < bd(room).fine) return { error: 'Not enough cash.' };
            g.cash[meId] -= bd(room).fine; g.jail[meId] = false; g.tries[meId] = 0;
            log(room, { type: 'out', id: meId, how: 'pay' });
            setTurnDeadline(room, now, MS.roll);
            return { ok: true };
        }
        case 'jailcard': {
            if (g.phase !== 'roll' || !g.jail[meId]) return { error: 'You are not in jail.' };
            if (!g.free[meId].length) return { error: 'You have no card.' };
            const key = g.free[meId].pop(); g.jail[meId] = false; g.tries[meId] = 0;
            g.decks[key].push(freeIdx(key)); // kartu kembali ke bawah tumpukannya
            log(room, { type: 'out', id: meId, how: 'card' });
            setTurnDeadline(room, now, MS.roll);
            return { ok: true };
        }
        case 'buy': {
            if (g.phase !== 'buy' || g.buyFor == null) return { error: 'Nothing to buy.' };
            const i = g.buyFor, s = bd(room).sq[i];
            if (g.cash[meId] < s.p) return { error: 'Not enough cash.' };
            g.cash[meId] -= s.p; g.own[i] = { o: meId, h: 0, m: false }; g.buyFor = null;
            log(room, { type: 'buy', id: meId, sq: i, amt: s.p });
            afterResolve(room, now);
            return { ok: true };
        }
        case 'decline': {
            if (g.phase !== 'buy' || g.buyFor == null) return { error: 'Nothing to decline.' };
            startAuction(room, g.buyFor, now, 'resolve');
            return { ok: true };
        }
        case 'end': {
            if (g.phase !== 'end') return { error: "You can't end the turn now." };
            advanceTurn(room, now);
            return { ok: true };
        }
        case 'bankrupt': {
            if (g.phase !== 'debt' || !g.owed) return { error: 'You are not in debt.' };
            bankrupt(room, meId, now);
            return { ok: true };
        }
        default: return { error: 'Unknown action.' };
    }
}

/** Waktu habis: lelang selesai / tawaran tukar ditolak / aksi otomatis untuk pemain yang diam. */
function tick(room, now, ctx) {
    const g = room.g;
    if (room.status !== 'playing' || !room.deadline || now < room.deadline) return false;
    if (g.phase === 'auction' && g.auction) { auctionDone(room, now); return true; }
    if (g.trade) { const t = g.trade; g.trade = null; log(room, { type: 'tradeno', id: t.from, to: t.to, timeout: true }); setTurnDeadline(room, now, g.phase === 'roll' ? MS.roll : MS.end); return true; }
    const p = curP(room);
    if (!p) return false;
    if (!g.afk) { g.afk = true; p.missed = (p.missed || 0) + 1; }
    if (p.missed >= AFK_LEAVE) { ctx.leave(room, p.id, now); return true; }
    const id = p.id;
    const run = (a) => act(room, id, a, now, ctx, true);
    if (g.phase === 'roll') { run({ type: 'roll' }); return true; }
    if (g.phase === 'buy') { run({ type: 'decline' }); return true; }
    if (g.phase === 'end') { run({ type: 'end' }); return true; }
    if (g.phase === 'debt') { bankrupt(room, id, now); return true; }
    return false;
}

/* ---------- tampilan untuk klien ---------- */
function view(room, userId) {
    const g = room.g;
    if (!g) return {};
    const turn = curP(room)?.id;
    const inPlay = room.status === 'playing' && !g.out[userId] && !!room.players.find((p) => p.id === userId && !p.left);
    const mineTurn = inPlay && turn === userId && !g.trade && g.phase !== 'auction';
    const manage = inPlay && !g.trade && g.phase !== 'auction';
    const can = { build: [], sell: [], mort: [], unmort: [], jailPay: false, jailCard: false };
    if (manage) {
        const debtor = g.phase === 'debt' && turn === userId;
        for (let i = 0; i < 40; i++) {
            if (!g.own[i] || g.own[i].o !== userId) continue;
            if (!debtor && canBuild(room, userId, i)) can.build.push(i);
            if (canSell(room, userId, i)) can.sell.push(i);
            if (canMortgage(room, userId, i)) can.mort.push(i);
            if (!debtor && canUnmortgage(room, userId, i)) can.unmort.push(i);
        }
    }
    if (mineTurn) {
        if (g.phase === 'roll' && g.jail[userId]) { can.jailPay = g.cash[userId] >= bd(room).fine; can.jailCard = g.free[userId].length > 0; }
    }
    const debt = g.owed && mineTurn ? { ...g.owed, liquid: liquidValue(room, userId) } : g.owed ? { to: g.owed.to, amt: g.owed.amt } : null;
    return {
        pos: g.pos, cash: g.cash, free: Object.fromEntries(Object.entries(g.free).map(([k, v]) => [k, v.length])), jail: Object.keys(g.jail).filter((k) => g.jail[k]), tries: g.tries, out: g.out,
        own: g.own.map((o) => (o ? { o: o.o, h: o.h, m: o.m ? 1 : 0 } : 0)),
        phase: g.phase, buyFor: g.buyFor, dice: g.dice, rollN: g.rollN, dbl: g.dbl,
        owed: debt, auction: g.auction ? { sq: g.auction.sq, bid: g.auction.bid, by: g.auction.by, passed: g.auction.passed } : null,
        trade: g.trade ? { from: g.trade.from, to: g.trade.to, give: g.trade.give, take: g.trade.take } : null,
        supply: g.supply, log: g.log.slice(-18), last: g.last, can,
        jailFine: bd(room).fine, k: g.bd.k, canTrade: manage && (g.phase === 'roll' || g.phase === 'end')
    };
}

/** Pengaturan room (hanya host, hanya sebelum mulai): modal awal. */
function setOpts(room, opts) {
    const cash = Math.floor(Number(opts?.cash));
    if (!B.CASH_OPTIONS.includes(cash)) return { error: 'Unknown starting cash.' };
    room.opts = { ...(room.opts || {}), cash };
    return { ok: true };
}

module.exports = {
    setOpts, meta, start, act, tick, view, onLeave, advance, rentOf, canBuild, canSell, canMortgage, canUnmortgage, liquidValue, checkTrade, MS
};
