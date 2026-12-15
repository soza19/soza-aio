// Password HuntBot ala OwO: 5 huruf pixel biru yang diputar acak + garis gelombang.
// Password disimpan di memori per user, berlaku 10 menit, dan dipakai ulang selama belum habis.
const TTL_MS = 10 * 60 * 1000;
const LENGTH = 5;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const COLOR = '#3b8cf0';

// Font piksel 5x7 (huruf kapital; user mengetik huruf kecil, tidak peka huruf besar/kecil).
const GLYPHS = {
    a: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    b: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    c: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
    d: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    e: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    f: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
    g: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
    h: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
    i: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
    j: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
    k: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    l: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    m: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    n: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    o: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    p: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
    r: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    s: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    t: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    u: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    v: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
    w: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
    x: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
    y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111']
};

const sessions = new Map(); // userId -> { password, expires }

const rand = (min, max) => min + Math.random() * (max - min);

function sweep(now) {
    for (const [id, s] of sessions) if (s.expires <= now) sessions.delete(id);
}

/** Password aktif milik user (buat baru kalau belum ada / sudah habis). */
function issue(userId, now = Date.now()) {
    const current = sessions.get(userId);
    if (current && current.expires > now) return { ...current, fresh: false };
    if (sessions.size > 500) sweep(now);
    let password = '';
    for (let i = 0; i < LENGTH; i++) password += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    const session = { password, expires: now + TTL_MS };
    sessions.set(userId, session);
    return { ...session, fresh: true };
}

/** true kalau password benar dan masih berlaku (belum dihapus; panggil clear() setelah hunt mulai). */
function verify(userId, input, now = Date.now()) {
    const s = sessions.get(userId);
    return !!s && s.expires > now && String(input || '').toLowerCase() === s.password;
}

const clear = (userId) => sessions.delete(userId);

/** Sisa menit sebelum password di-reset (minimal 1). */
function minutesLeft(userId, now = Date.now()) {
    const s = sessions.get(userId);
    return s && s.expires > now ? Math.max(1, Math.ceil((s.expires - now) / 60000)) : 10;
}

/** Gambar password jadi PNG (latar transparan). */
function render(password) {
    const { createCanvas } = require('@napi-rs/canvas');
    const W = 300;
    const H = 84;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = COLOR;
    ctx.strokeStyle = COLOR;

    const letters = String(password).toLowerCase().split('');
    const slot = W / letters.length;
    letters.forEach((ch, i) => {
        const glyph = GLYPHS[ch];
        if (!glyph) return;
        const cell = rand(3.4, 4.6);
        const gw = 5 * cell;
        const gh = 7 * cell;
        ctx.save();
        ctx.translate(slot * i + slot / 2 + rand(-4, 4), H / 2 + rand(-6, 6));
        ctx.rotate(rand(-0.4, 0.4));
        glyph.forEach((row, y) => {
            for (let x = 0; x < 5; x++) {
                if (row[x] === '1') ctx.fillRect(-gw / 2 + x * cell, -gh / 2 + y * cell, cell + 0.4, cell + 0.4);
            }
        });
        ctx.restore();
    });

    // Garis gelombang yang melintang di atas huruf.
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let x = 6;
    let y = rand(H * 0.3, H * 0.7);
    ctx.moveTo(x, y);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
        const nx = x + (W - 12) / steps;
        const ny = rand(H * 0.15, H * 0.85);
        ctx.quadraticCurveTo(x + (nx - x) / 2, rand(0, H), nx, ny);
        x = nx;
        y = ny;
    }
    ctx.stroke();
    return canvas.toBuffer('image/png');
}

module.exports = { issue, verify, clear, minutesLeft, render, TTL_MS, LENGTH, _internals: { sessions, GLYPHS } };
