const ScheduledSay = require('../models/scheduledSay');

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Jakarta (UTC+7, tanpa DST)
const MIN_AHEAD_MS = 5 * 1000;
const MAX_AHEAD_MS = 30 * 24 * 60 * 60 * 1000;
const LATE_LIMIT_MS = 12 * 60 * 60 * 1000; // terlambat lebih dari ini = dibatalkan (tandai missed)
const SWEEP_MS = 10 * 1000;

const wibToUtc = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h, mi) - WIB_OFFSET_MS;
const validParts = (y, mo, d, h, mi) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h >= 0 && h <= 23 && mi >= 0 && mi <= 59;

/**
 * Baca waktu kirim. Semua jam dibaca sebagai WIB.
 *  "+30m", "+2h", "+1h30m", "+1d"     = sekian lama dari sekarang
 *  "00:00" atau "0.00"                = jam itu berikutnya (hari ini, atau besok kalau sudah lewat)
 *  "24-12-2026 00:00", "24/12 00:00"  = tanggal DD-MM(-YYYY) dan jam
 *  "2026-12-24 00:00"                 = tanggal YYYY-MM-DD dan jam
 * Mengembalikan { at: ms } atau { error }.
 */
function parseWhen(input, now = Date.now()) {
    const text = String(input || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!text) return { error: 'Time is empty.' };
    let at = null;

    const rel = text.match(/^\+\s*(?:(\d+)d)?\s*(?:(\d+)h)?\s*(?:(\d+)m)?$/);
    if (rel && (rel[1] || rel[2] || rel[3])) {
        at = now + ((+rel[1] || 0) * 86400 + (+rel[2] || 0) * 3600 + (+rel[3] || 0) * 60) * 1000;
    } else {
        const clock = text.match(/^(\d{1,2})[:.](\d{2})$/);
        const full = text.match(/^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[-/](\d{1,2})(?:[-/](\d{4}))?) (\d{1,2})[:.](\d{2})$/);
        const nowWib = new Date(now + WIB_OFFSET_MS);
        const y0 = nowWib.getUTCFullYear(), mo0 = nowWib.getUTCMonth() + 1, d0 = nowWib.getUTCDate();
        if (clock) {
            const h = +clock[1], mi = +clock[2];
            if (!validParts(y0, mo0, d0, h, mi)) return { error: 'Invalid time.' };
            at = wibToUtc(y0, mo0, d0, h, mi);
            if (at <= now + MIN_AHEAD_MS) at += 86400000;
        } else if (full) {
            const y = full[1] ? +full[1] : (full[6] ? +full[6] : y0);
            const mo = full[1] ? +full[2] : +full[5];
            const d = full[1] ? +full[3] : +full[4];
            const h = +full[7], mi = +full[8];
            if (!validParts(y, mo, d, h, mi)) return { error: 'Invalid date or time.' };
            at = wibToUtc(y, mo, d, h, mi);
            const check = new Date(at + WIB_OFFSET_MS);
            if (check.getUTCDate() !== d || check.getUTCMonth() + 1 !== mo) return { error: 'That date does not exist.' };
        } else {
            return { error: 'Time format not recognised. Examples: `+30m`, `+2h`, `00:00`, `24-12-2026 00:00`.' };
        }
    }
    if (at < now + MIN_AHEAD_MS) return { error: 'That time has already passed.' };
    if (at > now + MAX_AHEAD_MS) return { error: 'The time is too far away (maximum 30 days).' };
    return { at };
}

async function schedule({ guildId, channelId, userId, content, at }) {
    return ScheduledSay.create({ guildId, channelId, userId, content, sendAt: new Date(at) });
}

async function notifyCreator(client, job, text) {
    try { const user = await client.users.fetch(job.userId); await user.send(text); } catch { /* DM ditutup, abaikan */ }
}

async function deliver(client, job) {
    const channel = client.channels.cache.get(job.channelId) || await client.channels.fetch(job.channelId).catch(() => null);
    if (!channel?.isTextBased?.()) throw new Error('Channel not found or not accessible.');
    await channel.send({ content: job.content });
}

let sweeping = false;
/** Kirim semua pesan terjadwal yang sudah waktunya. Aman dipanggil berulang. */
async function sweep(client, now = Date.now()) {
    if (sweeping) return 0;
    sweeping = true;
    let sent = 0;
    try {
        for (let i = 0; i < 25; i++) {
            const job = await ScheduledSay.findOneAndUpdate(
                { status: 'pending', sendAt: { $lte: new Date(now) } },
                { $set: { status: 'sending' } },
                { sort: { sendAt: 1 }, new: true }
            );
            if (!job) break;
            if (now - job.sendAt.getTime() > LATE_LIMIT_MS) {
                await ScheduledSay.updateOne({ _id: job._id }, { $set: { status: 'missed' } });
                await notifyCreator(client, job, `⚠️ Your scheduled /say message was not sent because the bot was offline for too long:\n${job.content.slice(0, 200)}`);
                continue;
            }
            try {
                await deliver(client, job);
                await ScheduledSay.updateOne({ _id: job._id }, { $set: { status: 'sent' } });
                sent++;
            } catch (error) {
                await ScheduledSay.updateOne({ _id: job._id }, { $set: { status: 'failed', error: String(error.message).slice(0, 300) } });
                console.error('[SAY] Scheduled message failed:', error.message);
                await notifyCreator(client, job, `⚠️ Your scheduled /say message could not be sent (${error.message}):\n${job.content.slice(0, 200)}`);
            }
        }
    } finally {
        sweeping = false;
    }
    return sent;
}

function start(client) {
    const run = () => sweep(client).catch((error) => console.error('[SAY] Scheduler sweep failed:', error.message));
    run();
    const timer = setInterval(run, SWEEP_MS);
    timer.unref?.();
    return timer;
}

module.exports = { parseWhen, schedule, sweep, start, WIB_OFFSET_MS, SWEEP_MS };
