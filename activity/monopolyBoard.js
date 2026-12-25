'use strict';

/*
 * Data papan Monopoli (statis, tanpa require supaya bisa dipakai server DAN dibundel ke tampilan).
 * 40 petak seperti Monopoli klasik, dengan nama kota Indonesia (bukan nama Hasbro).
 * Petak: { t: tipe, n: nama?, g: grup warna?, p: harga?, r: [sewa 0..5 rumah/hotel]?, h: harga rumah? }
 * Tipe: go, prop, rail, util, cc (Dana Umum), chance (Kesempatan), tax, jail, park, gotojail.
 */

const G = {
    brown: { color: '#8b5a3c', house: 50 }, lblue: { color: '#8fd3f4', house: 50 }, pink: { color: '#e0509b', house: 100 }, orange: { color: '#f59a23', house: 100 },
    red: { color: '#e03a3e', house: 150 }, yellow: { color: '#f7d417', house: 150 }, green: { color: '#2eaa5a', house: 200 }, blue: { color: '#2a5bd7', house: 200 }
};

const prop = (n, g, p, r) => ({ t: 'prop', n, g, p, r, h: G[g].house });
const rail = (n) => ({ t: 'rail', n, p: 200 });
const util = (k) => ({ t: 'util', n: k, p: 150 });

const SQUARES = [
    { t: 'go' },
    prop('Kupang', 'brown', 60, [2, 10, 30, 90, 160, 250]), { t: 'cc' }, prop('Ambon', 'brown', 60, [4, 20, 60, 180, 320, 450]),
    { t: 'tax', k: 'income', a: 200 }, rail('Stasiun Gambir'),
    prop('Jayapura', 'lblue', 100, [6, 30, 90, 270, 400, 550]), { t: 'chance' }, prop('Mataram', 'lblue', 100, [6, 30, 90, 270, 400, 550]), prop('Palu', 'lblue', 120, [8, 40, 100, 300, 450, 600]),
    { t: 'jail' },
    prop('Pontianak', 'pink', 140, [10, 50, 150, 450, 625, 750]), util('power'), prop('Banjarmasin', 'pink', 140, [10, 50, 150, 450, 625, 750]), prop('Manado', 'pink', 160, [12, 60, 180, 500, 700, 900]),
    rail('Stasiun Senen'),
    prop('Padang', 'orange', 180, [14, 70, 200, 550, 750, 950]), { t: 'cc' }, prop('Pekanbaru', 'orange', 180, [14, 70, 200, 550, 750, 950]), prop('Palembang', 'orange', 200, [16, 80, 220, 600, 800, 1000]),
    { t: 'park' },
    prop('Makassar', 'red', 220, [18, 90, 250, 700, 875, 1050]), { t: 'chance' }, prop('Medan', 'red', 220, [18, 90, 250, 700, 875, 1050]), prop('Semarang', 'red', 240, [20, 100, 300, 750, 925, 1100]),
    rail('Stasiun Tugu'),
    prop('Bandung', 'yellow', 260, [22, 110, 330, 800, 975, 1150]), prop('Surabaya', 'yellow', 260, [22, 110, 330, 800, 975, 1150]), util('water'), prop('Denpasar', 'yellow', 280, [24, 120, 360, 850, 1025, 1200]),
    { t: 'gotojail' },
    prop('Yogyakarta', 'green', 300, [26, 130, 390, 900, 1100, 1275]), prop('Batam', 'green', 300, [26, 130, 390, 900, 1100, 1275]), { t: 'cc' }, prop('Balikpapan', 'green', 320, [28, 150, 450, 1000, 1200, 1400]),
    rail('Stasiun Gubeng'), { t: 'chance' }, prop('Nusantara', 'blue', 350, [35, 175, 500, 1100, 1300, 1500]), { t: 'tax', k: 'luxury', a: 100 }, prop('Jakarta', 'blue', 400, [50, 200, 600, 1400, 1700, 2000])
];
SQUARES.forEach((s, i) => { s.i = i; });

const GROUPS = {};
for (const s of SQUARES) if (s.t === 'prop') (GROUPS[s.g] = GROUPS[s.g] || []).push(s.i);
const RAILS = SQUARES.filter((s) => s.t === 'rail').map((s) => s.i);
const UTILS = SQUARES.filter((s) => s.t === 'util').map((s) => s.i);

/*
 * Kartu: tiap kartu { k: jenis, ... }. Teks ditampilkan dari terjemahan berdasarkan jenis (mc_<k>).
 *  go: maju ke Start (+200) | to {s}: maju ke petak s (lewat Start = +200) | rail: ke stasiun terdekat, bayar sewa 2x | util: ke utilitas terdekat, bayar 10x dadu
 *  gain {n} / pay {n}: terima / bayar bank | back: mundur 3 | jail: masuk penjara | free: kartu bebas penjara
 *  repair {h,k}: bayar per rumah / hotel | eachpay {n}: bayar tiap pemain | eachget {n}: terima dari tiap pemain
 */
const CHANCE = [
    { k: 'go' }, { k: 'to', s: 39 }, { k: 'to', s: 24 }, { k: 'to', s: 11 }, { k: 'to', s: 5 }, { k: 'util' }, { k: 'rail' }, { k: 'rail' },
    { k: 'gain', n: 50 }, { k: 'free' }, { k: 'back' }, { k: 'jail' }, { k: 'repair', h: 25, hot: 100 }, { k: 'pay', n: 15 }, { k: 'eachpay', n: 50 }, { k: 'gain', n: 150 }
];
const CHEST = [
    { k: 'go' }, { k: 'gain', n: 200 }, { k: 'pay', n: 50 }, { k: 'gain', n: 50 }, { k: 'free' }, { k: 'jail' }, { k: 'gain', n: 100 }, { k: 'gain', n: 20 },
    { k: 'eachget', n: 10 }, { k: 'gain', n: 100 }, { k: 'pay', n: 100 }, { k: 'pay', n: 50 }, { k: 'gain', n: 25 }, { k: 'repair', h: 40, hot: 115 }, { k: 'gain', n: 10 }, { k: 'gain', n: 100 }
];

/** Papan dengan semua nilai uang dikali k (modal awal dipilih saat bikin lobi: $1500 x k). */
function scaleBoard(k = 1) {
    const m = (n) => n * k;
    const sq = SQUARES.map((s) => {
        const o = { ...s };
        if (o.p != null) o.p = m(o.p);
        if (o.h != null) o.h = m(o.h);
        if (o.a != null) o.a = m(o.a);
        if (o.r) o.r = o.r.map(m);
        return o;
    });
    const card = (c) => ({ ...c, ...(c.n != null ? { n: m(c.n) } : {}), ...(c.h != null ? { h: m(c.h) } : {}), ...(c.hot != null ? { hot: m(c.hot) } : {}) });
    return { k, sq, chance: CHANCE.map(card), chest: CHEST.map(card), go: m(200), fine: m(50), start: m(1500) };
}
const CASH_OPTIONS = [1500, 3000, 7500, 15000, 30000, 150000];

module.exports = { SQUARES, GROUPS, GROUP_INFO: G, RAILS, UTILS, CHANCE, CHEST, START_CASH: 1500, scaleBoard, CASH_OPTIONS, GO_BONUS: 200, JAIL_FINE: 50, JAIL_POS: 10, HOUSES: 32, HOTELS: 12 };
