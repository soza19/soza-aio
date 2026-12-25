/*
 * Gambar 3 kartu boss ("A Guild Boss Appeared!") dengan @napi-rs/canvas, terinspirasi tampilan OwO Bot.
 * Tiap kartu: level + nama, gambar hewan, bar HP merah, stat, dan senjata + passive.
 */
const { RANKS } = require('../zoo/data');
const emojis = require('../customEmoji');
const WeaponInterface = require('../battle/WeaponInterface');
const { ensureFont, font, loadEmoji, drawEmoji, canvasLib } = require('../battle/battleImage');

const SCALE = 2;
const CARD_W = 226;
const CARD_H = 292;
const GAP = 12;
const PAD = 14;
// Warna bingkai sama dengan emoji weapon per rarity
/* Abu-abu yang sama dengan gambar battle (battleImage.js) */
const BG = '#252429';
const RANK_COLOR = { common: '#c85857', uncommon: '#3eb2c7', rare: '#f2bc47', epic: '#5372ff', mythical: '#ac68ff', legendary: '#ffec47', fabled: '#88deff' };

const fmt = (n) => Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-US');
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

/* Bingkai kartu: gambar per rarity di assets/boss/frame_<rarity>.png (ukuran kartu x2, sama dengan SCALE). */
const path = require('path');
const frameCache = new Map();
async function loadFrame(rank) {
    if (frameCache.has(rank)) return frameCache.get(rank);
    let img = null;
    try { img = await canvasLib().loadImage(path.join(__dirname, '..', '..', 'assets', 'boss', `frame_${rank}.png`)); } catch { img = null; }
    frameCache.set(rank, img);
    return img;
}
function drawFrame(ctx, x, y, w, h, color, img) {
    if (img) {
        const smooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, x, y, w, h);
        ctx.imageSmoothingEnabled = smooth;
        return;
    }
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
}

/* animals = hewan battle boss (dari bossService.buildAnimals, HP sudah sesuai database). Return Buffer PNG. */
async function renderBossCards(animals) {
    ensureFont();
    const { createCanvas } = canvasLib();
    const W = PAD * 2 + animals.length * CARD_W + (animals.length - 1) * GAP;
    const H = CARD_H + PAD * 2;

    const wanted = new Set();
    for (const a of animals) {
        wanted.add(a.animal.uni || a.animal.value);
        if (a.weapon) [a.weapon.emoji, ...a.weapon.passives.map((p) => p.emoji)].filter(Boolean).forEach((e) => wanted.add(e));
    }
    const STAT_ICON = { hp: emojis.get('stat_hp'), wp: emojis.get('stat_wp'), str: emojis.get('stat_str'), mag: emojis.get('stat_mag'), pr: emojis.get('stat_pr'), mr: emojis.get('stat_mr') };
    Object.values(STAT_ICON).forEach((e) => wanted.add(e));
    const images = new Map(await Promise.all([...wanted].map(async (e) => [e, await loadEmoji(e)])));
    const frames = new Map(await Promise.all([...new Set(animals.map((a) => a.animal.rank))].map(async (r) => [r, await loadFrame(r)])));

    const canvas = createCanvas(W * SCALE, H * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    animals.forEach((a, i) => {
        const x = PAD + i * (CARD_W + GAP);
        const y = PAD;
        const s = a.stats;
        const hp = Math.max(0, Math.ceil(s.hp[0]));
        const hpMax = Math.ceil(s.hp[1] + s.hp[3]);
        const dead = hp <= 0;
        const color = RANK_COLOR[a.animal.rank] || '#60a5fa';

        // kartu
        ctx.fillStyle = BG;
        ctx.fillRect(x, y, CARD_W, CARD_H);
        drawFrame(ctx, x, y, CARD_W, CARD_H, color, frames.get(a.animal.rank));

        // judul
        ctx.textAlign = 'center';
        ctx.fillStyle = '#cfe8f7';
        ctx.font = font(13, 'bold');
        ctx.fillText(`Lvl ${s.lvl}`, x + CARD_W / 2, y + 22);
        ctx.fillStyle = '#ffffff';
        ctx.font = font(16, 'bold');
        let title = `${cap(a.animal.rank)} ${a.animal.name}`;
        while (ctx.measureText(title).width > CARD_W - 20 && title.length > 4) title = title.slice(0, -2) + '…';
        ctx.fillText(title, x + CARD_W / 2, y + 44);

        // hewan
        const iconKey = a.animal.uni || a.animal.value;
        drawEmoji(ctx, iconKey, images.get(iconKey), x + CARD_W / 2 - 40, y + 56, 80);

        // bar HP
        const bx = x + 14, bw = CARD_W - 28, by = y + 150, bh = 22;
        ctx.fillStyle = '#3a1418';
        roundRect(ctx, bx, by, bw, bh, 6);
        ctx.fill();
        if (hp > 0) {
            ctx.fillStyle = '#d63a3a';
            roundRect(ctx, bx, by, Math.max(8, bw * Math.min(1, hp / hpMax)), bh, 6);
            ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = font(13, 'bold');
        ctx.fillText(`${fmt(hp)} / ${fmt(hpMax)}`, x + CARD_W / 2, by + 16);

        // stat (tiga baris, dua kolom) - letak dan ukuran disamakan dengan OwO (diukur dari screenshot, dihitung dari bawah kartu)
        const stat = (key, value, sx, sy) => {
            drawEmoji(ctx, STAT_ICON[key], images.get(STAT_ICON[key]), sx, sy - 10, 20);
            ctx.textAlign = 'left';
            ctx.fillStyle = '#e8f3fb';
            ctx.font = font(12, 'bold');
            ctx.fillText(value, sx + 24, sy + 5);
        };
        const sx1 = x + 23, sx2 = x + 89;
        const r1 = y + CARD_H - 85, r2 = y + CARD_H - 55, r3 = y + CARD_H - 23;
        stat('hp', fmt(a.baseHp ?? hpMax), sx1, r1);
        stat('wp', fmt(s.wp[1] + s.wp[3]), sx2, r1);
        stat('str', fmt(s.att[0] + s.att[1]), sx1, r2);
        stat('mag', fmt(s.mag[0] + s.mag[1]), sx2, r2);
        stat('pr', WeaponInterface.resToPrettyPercent(s.pr), sx1, r3);
        stat('mr', WeaponInterface.resToPrettyPercent(s.mr), sx2, r3);

        // senjata (besar, kanan) dengan passive kecil di bawahnya, tanpa emoji rarity
        if (a.weapon) {
            const wx = x + 151;
            if (a.weapon.emoji) drawEmoji(ctx, a.weapon.emoji, images.get(a.weapon.emoji), wx, y + CARD_H - 100, 48);
            a.weapon.passives.map((p) => p.emoji).filter(Boolean).forEach((e, k) => drawEmoji(ctx, e, images.get(e), wx + k * 28, y + CARD_H - 41, 22));
        }

        if (dead) {
            ctx.fillStyle = 'rgba(0,0,0,0.62)';
            ctx.fillRect(x, y, CARD_W, CARD_H);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ff6b6b';
            ctx.font = font(22, 'bold');
            ctx.fillText('DEFEATED', x + CARD_W / 2, y + CARD_H / 2 + 6);
        }
    });

    return canvas.toBuffer('image/png');
}

/* Gambar satu hewan boss + bar HP (halaman detail tombol 🔍). Return Buffer PNG. */
async function renderBossAnimal(a) {
    ensureFont();
    const { createCanvas } = canvasLib();
    const W = 300, H = 120;
    const key = a.animal.uni || a.animal.value;
    const img = await loadEmoji(key);
    const canvas = createCanvas(W * SCALE, H * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    drawEmoji(ctx, key, img, W / 2 - 34, 6, 68);
    const hp = Math.max(0, Math.ceil(a.stats.hp[0]));
    const hpMax = Math.ceil(a.stats.hp[1] + a.stats.hp[3]);
    const bx = 8, bw = W - 16, by = 84, bh = 22;
    ctx.fillStyle = '#3a1418';
    roundRect(ctx, bx, by, bw, bh, 5);
    ctx.fill();
    if (hp > 0) {
        ctx.fillStyle = '#d63a3a';
        roundRect(ctx, bx, by, Math.max(8, bw * Math.min(1, hp / hpMax)), bh, 5);
        ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = font(13, 'bold');
    ctx.fillText(`${fmt(hp)} / ${fmt(hpMax)}`, W / 2, by + 16);
    return canvas.toBuffer('image/png');
}

/* Bintang emas digambar langsung (tepat di tengah lingkaran, tanpa unduhan emoji). */
function drawStar(ctx, cx, cy) {
    const outer = 12, inner = 5;
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
        const angle = -Math.PI / 2 + (k * Math.PI) / 5;
        const radius = k % 2 === 0 ? outer : inner;
        const px = cx + Math.cos(angle) * radius;
        const py = cy + 1 + Math.sin(angle) * radius; // +1: titik berat bintang sedikit di bawah pusat
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffcc4d';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#ffcc4d';
    ctx.stroke();
    ctx.restore();
}

/* Gambar baris reward (4 kotak: ikon bulat, angka tebal, label kecil) seperti OwO. Return Buffer PNG. */
const rewardCache = new Map();
async function renderBossRewards(r) {
    const items = [
        { icon: emojis.shard(), file: 'shard.png', value: fmt(r.shards), label: 'Weapon Shards' },
        { icon: emojis.crate(), file: 'cr1.png', value: fmt(r.crates), label: 'Weapon Crate' },
        { icon: emojis.bossCrate(), file: 'boss_crate.png', value: fmt(r.bossCrates), label: 'Boss Weapon Crate' },
        { star: true, value: fmt(r.xp), label: 'Experience' }
    ];
    const key = items.map((i) => `${i.value}`).join('|');
    if (rewardCache.has(key)) return rewardCache.get(key);

    ensureFont();
    const { createCanvas } = canvasLib();
    const W = 620, H = 60, GAPX = 8, PILL_H = 54, PILL_Y = 3;
    const pillW = (W - GAPX * (items.length - 1)) / items.length;
    // Ikon dibaca dari file lokal (assets/emoji) supaya selalu benar; emoji hanya cadangan.
    const images = await Promise.all(items.map(async (i) => {
        if (i.file) {
            try { return await canvasLib().loadImage(path.join(__dirname, '..', '..', 'assets', 'emoji', i.file)); } catch { /* pakai emoji */ }
        }
        return i.star ? null : loadEmoji(i.icon);
    }));
    const canvas = createCanvas(W * SCALE, H * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);

    items.forEach((item, i) => {
        const x = i * (pillW + GAPX);
        const grad = ctx.createLinearGradient(0, PILL_Y, 0, PILL_Y + PILL_H);
        grad.addColorStop(0, '#41444b');
        grad.addColorStop(1, '#2f3237');
        ctx.fillStyle = grad;
        roundRect(ctx, x, PILL_Y, pillW, PILL_H, 12);
        ctx.fill();

        const cx = x + 29, cy = PILL_Y + PILL_H / 2;
        ctx.fillStyle = '#3a3d44';
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        if (item.star) drawStar(ctx, cx, cy);
        else drawEmoji(ctx, item.icon, images[i], cx - 12, cy - 12, 24);

        const tx = x + 56;
        const room = pillW - 56 - 8;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        let size = 18;
        ctx.font = font(size, 'bold');
        while (ctx.measureText(item.value).width > room && size > 10) ctx.font = font(--size, 'bold');
        ctx.fillText(item.value, tx, PILL_Y + 25);
        ctx.fillStyle = '#b5bac1';
        size = 12;
        ctx.font = font(size, 'bold');
        while (ctx.measureText(item.label).width > room && size > 8) ctx.font = font(--size, 'bold');
        ctx.fillText(item.label, tx, PILL_Y + 42);
    });

    const png = canvas.toBuffer('image/png');
    if (rewardCache.size >= 50) rewardCache.clear();
    rewardCache.set(key, png);
    return png;
}

module.exports = { renderBossCards, renderBossAnimal, renderBossRewards };
