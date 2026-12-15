// Background GIF untuk s!profile (kartu profil musik): memakai ffmpeg.
//  - prepareGifBackground: GIF kiriman user -> GIF 900x600 (potong tengah, maksimal 5 detik, ringan) untuk disimpan di database.
//  - composeGif: GIF background + kartu (PNG transparan berisi teks dan panel) -> GIF animasi bersudut bulat.
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const W = 900;
const H = 600;
const MAX_SECONDS = 5;
const MAX_STORED_BYTES = 3 * 1024 * 1024; // batas GIF yang disimpan di database
const MAX_OUTPUT_BYTES = 7.5 * 1024 * 1024; // batas GIF yang dikirim ke Discord
const TIMEOUT_MS = 45000;

const isGif = (buffer) => !!buffer && buffer.length > 6 && buffer.subarray(0, 4).toString('latin1') === 'GIF8';

// Program ffmpeg: dari paket ffmpeg-static kalau file-nya benar-benar ada, kalau tidak pakai `ffmpeg` dari PATH server.
// (pnpm 10 tidak menjalankan skrip unduhan ffmpeg-static kecuali diizinkan di package.json.)
let ffmpegPath;
function ffmpegBin() {
    if (ffmpegPath) return ffmpegPath;
    ffmpegPath = 'ffmpeg';
    try {
        const bundled = require('ffmpeg-static');
        if (bundled && require('fs').existsSync(bundled)) ffmpegPath = bundled;
    } catch { /* pakai ffmpeg dari PATH */ }
    return ffmpegPath;
}

// Paling banyak 2 ffmpeg berjalan bersamaan supaya bot tidak tersendat.
const MAX_JOBS = 2;
let running = 0;
const waiting = [];
function limited(job) {
    return new Promise((resolve, reject) => {
        const start = () => {
            running += 1;
            job().then(resolve, reject).finally(() => {
                running -= 1;
                const next = waiting.shift();
                if (next) next();
            });
        };
        if (running < MAX_JOBS) start(); else waiting.push(start);
    });
}

const runFfmpeg = (args) => new Promise((resolve, reject) => {
    execFile(ffmpegBin(), ['-hide_banner', '-loglevel', 'error', '-y', ...args], { timeout: TIMEOUT_MS, maxBuffer: 1 << 20 }, (error, _out, stderr) => {
        if (error?.code === 'ENOENT') reject(Object.assign(new Error('ffmpeg is not installed on this server'), { code: 'NO_FFMPEG' }));
        else if (error) reject(new Error(`ffmpeg: ${String(stderr || error.message).trim().slice(0, 300)}`));
        else resolve();
    });
});

async function withTempDir(work) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mprof-'));
    try { return await work(dir); } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/** GIF user -> GIF 900x600 ringan untuk disimpan. Lempar error kalau gagal atau terlalu besar. */
function prepareGifBackground(buffer) {
    return limited(() => withTempDir(async (dir) => {
        const input = path.join(dir, 'in.gif');
        await fs.writeFile(input, buffer);
        // Makin kecil makin ringan: dicoba berurutan sampai muat di MAX_STORED_BYTES.
        const attempts = [
            { fps: 12, colors: 96, w: 720, h: 480 },
            { fps: 10, colors: 64, w: 600, h: 400 },
            { fps: 8, colors: 48, w: 480, h: 320 },
            { fps: 6, colors: 32, w: 450, h: 300 }
        ];
        for (const [i, a] of attempts.entries()) {
            const output = path.join(dir, `out${i}.gif`);
            const filter = `fps=${a.fps},scale=${a.w}:${a.h}:force_original_aspect_ratio=increase:flags=bicubic,crop=${a.w}:${a.h},`
                + `split[a][b];[a]palettegen=max_colors=${a.colors}[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`;
            await runFfmpeg(['-t', String(MAX_SECONDS), '-i', input, '-vf', filter, '-loop', '0', output]);
            const out = await fs.readFile(output);
            if (out.length <= MAX_STORED_BYTES) return out;
        }
        throw new Error('GIF is too big');
    }));
}

/** GIF background + kartu depan (PNG transparan) + topeng sudut bulat (PNG abu-abu) -> GIF animasi. */
function composeGif({ background, foreground, mask }) {
    return limited(() => withTempDir(async (dir) => {
        const files = { bg: path.join(dir, 'bg.gif'), fg: path.join(dir, 'fg.png'), mask: path.join(dir, 'mask.png') };
        await Promise.all([fs.writeFile(files.bg, background), fs.writeFile(files.fg, foreground), fs.writeFile(files.mask, mask)]);
        // Kartu dikecilkan kalau hasilnya terlalu besar untuk Discord (maksimal ~8 MB).
        const attempts = [
            { fps: 10, colors: 128, w: 750, h: 500 },
            { fps: 8, colors: 64, w: 600, h: 400 },
            { fps: 6, colors: 48, w: 450, h: 300 }
        ];
        for (const [i, a] of attempts.entries()) {
            const output = path.join(dir, `out${i}.gif`);
            const filter = `[0:v]fps=${a.fps},scale=${a.w}:${a.h}:flags=bicubic,format=rgba[bg];`
                + `[1:v]scale=${a.w}:${a.h}:flags=bicubic[fg];[2:v]scale=${a.w}:${a.h}:flags=bicubic,format=gray[m];`
                + '[bg][fg]overlay=shortest=1:format=auto[card];'
                + '[card][m]alphamerge=shortest=1[shaped];'
                + `[shaped]split[x][y];[x]palettegen=max_colors=${a.colors}:reserve_transparent=1[p];[y][p]paletteuse=alpha_threshold=128:dither=bayer:bayer_scale=5`;
            await runFfmpeg([
                '-t', String(MAX_SECONDS + 1), '-i', files.bg,
                '-loop', '1', '-t', String(MAX_SECONDS + 1), '-i', files.fg,
                '-loop', '1', '-t', String(MAX_SECONDS + 1), '-i', files.mask,
                '-filter_complex', filter, '-loop', '0', output
            ]);
            const out = await fs.readFile(output);
            if (out.length <= MAX_OUTPUT_BYTES) return out;
        }
        throw new Error('Composed GIF is too big');
    }));
}

module.exports = { isGif, prepareGifBackground, composeGif, MAX_STORED_BYTES };
