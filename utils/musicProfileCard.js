// Kartu gambar untuk s!profile: avatar, nama, total waktu dengar, Top Servers / Top Friends / Top Tracks.
// drawCard hanya memakai API canvas 2D biasa (tanpa require), jadi bisa diuji di browser.
const { isGif, prepareGifBackground, composeGif } = require('./musicProfileGif');

const W = 900;
const H = 600;

// Tema bawaan untuk `s!profile set background <nama>`. from/to = gradasi latar, accent = warna aksen, light = warna angka total.
const THEMES = {
    crimson: { from: '#2b1a2d', to: '#100d17', accent: '#e0476b', light: '#ff8fa8' },
    ocean: { from: '#12304f', to: '#07121f', accent: '#3a9bff', light: '#8cc7ff' },
    forest: { from: '#173524', to: '#08130d', accent: '#2fbf71', light: '#8fe6b4' },
    sunset: { from: '#4a1f3d', to: '#14101f', accent: '#ff7a3d', light: '#ffb68a' },
    violet: { from: '#2e1f52', to: '#100b1d', accent: '#9b6bff', light: '#c9b0ff' },
    sakura: { from: '#4a2236', to: '#170d14', accent: '#ff7fb0', light: '#ffc0d8' },
    gold: { from: '#3b3014', to: '#14110a', accent: '#e6b422', light: '#f5dc82' },
    mono: { from: '#2c2c32', to: '#0e0e11', accent: '#9aa0b4', light: '#d4d8e6' },
};
const DEFAULT_THEME = 'crimson';
const FONT = '"InterBold", "AfacadFlux", "Segoe UI", Arial, sans-serif';
const FONT_REG = '"AfacadFlux", "InterBold", "Segoe UI", Arial, sans-serif';

// Buang emoji/simbol yang sering tampil sebagai kotak di canvas.
// Judul lagu dibersihkan seperti status voice: tanda kurung/siku/kurawal dan isinya dibuang, juga teks setelah "|".
const BRACKETS = '\\([^()]*\\)|\\[[^\\[\\]]*\\]|\\{[^{}]*\\}|<[^<>]*>|（[^（）]*）|［[^［］]*］|【[^【】]*】|「[^「」]*」|『[^『』]*』|〈[^〈〉]*〉|《[^《》]*》|〔[^〔〕]*〕';
function cleanTrackTitle(title) {
    const original = String(title || '').replace(/\s+/g, ' ').trim();
    let text = original;
    let previous;
    const brackets = new RegExp(BRACKETS, 'g');
    do {
        previous = text;
        text = text.replace(brackets, ' ');
    } while (text !== previous);
    text = text.replace(/\s*[|｜].*$/, '').replace(/\s+/g, ' ').trim();
    return text || original;
}

const plain = (text) => String(text || '')
    .replace(/[\p{Extended_Pictographic}️‍]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function fit(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(`${out}...`).width > maxWidth) out = out.slice(0, -1);
    return `${out.trimEnd()}...`;
}

function panel(ctx, { x, y, w, h, title, rows, formatDuration, accent }) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();

    ctx.fillStyle = '#f1e9ee';
    ctx.font = `bold 16px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 20, y + 32);

    if (!rows.length) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.font = `20px ${FONT_REG}`;
        ctx.fillText('No data yet', x + 20, y + 72);
        return;
    }
    rows.slice(0, 3).forEach((row, i) => {
        const cy = y + 54 + i * 34;
        // Juara 1 pakai warna aksen, juara 2 dan 3 abu-abu (seperti Jockie Music)
        ctx.fillStyle = i === 0 ? accent : '#6f7380';
        roundRect(ctx, x + 20, cy, 24, 24, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 14px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), x + 32, cy + 17);

        ctx.textAlign = 'left';
        const duration = formatDuration(row.ms);
        ctx.font = `bold 18px ${FONT}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(duration, x + 56, cy + 19);
        const after = x + 56 + ctx.measureText(duration).width;
        ctx.font = `20px ${FONT_REG}`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillText(fit(ctx, ` · ${plain(row.name) || 'Unknown'}`, x + w - 20 - after), after, cy + 19);
    });
}

/**
 * data: { botName, username, avatar (Image atau null), totalMs, servers, friends, tracks (masing-masing [{ name, ms }]) }
 */
function drawCard(ctx, data, formatDuration) {
    const theme = THEMES[data.theme] || THEMES[DEFAULT_THEME];
    const ACCENT = theme.accent;
    // latar
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 32);
    ctx.clip();
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, theme.from);
    bg.addColorStop(1, theme.to);
    if (data.overlayOnly) {
        // background GIF ditaruh ffmpeg di bawah gambar ini: hanya gelapkan sedikit supaya tulisan terbaca
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(0, 0, W, H);
    } else {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
    }
    if (data.backgroundImage && !data.overlayOnly) {
        // gambar sendiri: isi penuh (sudah berukuran W x H), digelapkan supaya tulisan tetap terbaca
        ctx.drawImage(data.backgroundImage, 0, 0, W, H);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(0, 0, W, H);
    }

    // hiasan: lingkaran dan garis paranada samar
    ctx.strokeStyle = `${ACCENT}1a`;
    ctx.lineWidth = 3;
    [90, 150, 210].forEach((r) => { ctx.beginPath(); ctx.arc(W - 80, 60, r, 0, Math.PI * 2); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.moveTo(0, 200 + i * 12); ctx.lineTo(W, 170 + i * 12); ctx.stroke(); }

    // label bot di kanan atas
    // label kecil menempel di atas, sudut bawah membulat, ada jarak dari tepi kanan
    const lx = W - 30 - 204;
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx + 204, 0);
    ctx.lineTo(lx + 204, 34);
    ctx.arcTo(lx + 204, 42, lx + 196, 42, 8);
    ctx.lineTo(lx + 8, 42);
    ctx.arcTo(lx, 42, lx, 34, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, 'SOZA MUSIC', 190), lx + 102, 22);
    ctx.restore();

    // avatar
    const cx = 110;
    const cy = 120;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fillStyle = ACCENT;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.clip();
    if (data.avatar) ctx.drawImage(data.avatar, cx - 68, cy - 68, 136, 136);
    else { ctx.fillStyle = '#3a3347'; ctx.fillRect(cx - 68, cy - 68, 136, 136); }
    ctx.restore();

    // nama + total
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 38px ${FONT}`;
    ctx.fillText(fit(ctx, plain(data.username) || 'Unknown', 520), 210, 108);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText('TOTAL LISTENING', 210, 146);
    ctx.fillStyle = theme.light;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(data.totalMs > 0 ? formatDuration(data.totalMs) : 'No data yet', 210, 178);

    panel(ctx, { x: 30, y: 224, w: 410, h: 162, title: 'TOP SERVERS', rows: data.servers, formatDuration, accent: ACCENT });
    panel(ctx, { x: 460, y: 224, w: 410, h: 162, title: 'TOP FRIENDS', rows: data.friends, formatDuration, accent: ACCENT });
    panel(ctx, { x: 30, y: 402, w: 840, h: 162, title: 'TOP TRACKS', rows: (data.tracks || []).map((row) => ({ ...row, name: cleanTrackTitle(row.name) })), formatDuration, accent: ACCENT });
}

/** Avatar disimpan sebentar di memori (5 menit) supaya perintah berikutnya tidak mengunduh ulang. */
const avatarCache = new Map();
function loadAvatar(url) {
    if (!url) return Promise.resolve(null);
    const hit = avatarCache.get(url);
    if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.promise;
    if (avatarCache.size >= 100) avatarCache.delete(avatarCache.keys().next().value);
    const { loadImage } = require('@napi-rs/canvas');
    const promise = loadImage(url).catch(() => { avatarCache.delete(url); return null; });
    avatarCache.set(url, { at: Date.now(), promise });
    return promise;
}

/** Buat gambar PNG (Buffer). Font opsional dipasang sekali. */
let fontsReady = false;
async function renderMusicProfile(data, formatDuration) {
    const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
    const path = require('path');
    if (!fontsReady) {
        try {
            GlobalFonts.registerFromPath(path.join(__dirname, '..', 'UI', 'fonts', 'inter-bold.ttf'), 'InterBold');
            GlobalFonts.registerFromPath(path.join(__dirname, '..', 'UI', 'fonts', 'AfacadFlux-Regular.ttf'), 'AfacadFlux');
        } catch (error) {
            console.error('[MUSIC PROFILE] Font register failed:', error.message);
        }
        fontsReady = true;
    }
    const gifBackground = isGif(data.backgroundBuffer) ? data.backgroundBuffer : null;
    const [backgroundImage, avatar] = await Promise.all([
        data.backgroundBuffer && !gifBackground ? loadImage(data.backgroundBuffer).catch(() => null) : null,
        data.avatarPromise ?? loadAvatar(data.avatarUrl)
    ]);

    if (gifBackground) {
        // Background GIF: gambar kartu depan (transparan) lalu ffmpeg menempelkannya di atas setiap frame GIF.
        try {
            const front = createCanvas(W, H);
            drawCard(front.getContext('2d'), { ...data, avatar, backgroundImage: null, overlayOnly: true }, formatDuration);
            const maskCanvas = createCanvas(W, H);
            const mctx = maskCanvas.getContext('2d');
            mctx.fillStyle = '#000000';
            mctx.fillRect(0, 0, W, H);
            mctx.fillStyle = '#ffffff';
            roundRect(mctx, 0, 0, W, H, 32);
            mctx.fill();
            return await composeGif({
                background: gifBackground,
                foreground: front.toBuffer('image/png'),
                mask: maskCanvas.toBuffer('image/png')
            });
        } catch (error) {
            console.error('[MUSIC PROFILE] GIF compose failed, using still image:', error.message);
            // cadangan: frame pertama GIF sebagai gambar diam
            // ukuran di header GIF dicek dulu: data rusak bisa membuat library gambar berhenti total
            const gifW = gifBackground.readUInt16LE(6);
            const gifH = gifBackground.readUInt16LE(8);
            const still = gifBackground.length > 10 && gifW > 0 && gifH > 0 && gifW <= 2000 && gifH <= 2000
                ? await loadImage(gifBackground).catch(() => null)
                : null;
            const fallback = createCanvas(W, H);
            drawCard(fallback.getContext('2d'), { ...data, avatar, backgroundImage: still }, formatDuration);
            return fallback.toBuffer('image/png');
        }
    }
    const canvas = createCanvas(W, H);
    drawCard(canvas.getContext('2d'), { ...data, avatar, backgroundImage }, formatDuration);
    // encode() jalan di thread lain, jadi bot tidak tersendat
    return typeof canvas.encode === 'function' ? canvas.encode('png') : canvas.toBuffer('image/png');
}

/** Gambar yang dikirim user -> JPEG W x H (potong tengah, isi penuh), maksimal ~350 KB supaya aman disimpan di database. */
async function prepareBackground(buffer) {
    if (isGif(buffer)) return prepareGifBackground(buffer); // GIF tetap animasi (ffmpeg)
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const image = await loadImage(buffer);
    const scale = Math.max(W / image.width, H / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    const canvas = createCanvas(W, H);
    canvas.getContext('2d').drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
    for (const quality of [85, 70, 55, 40]) {
        const out = canvas.toBuffer('image/jpeg', quality);
        if (out.length <= 350 * 1024) return out;
    }
    return canvas.toBuffer('image/jpeg', 30);
}

module.exports = { W, H, THEMES, DEFAULT_THEME, drawCard, renderMusicProfile, prepareBackground, loadAvatar, plain, cleanTrackTitle };
