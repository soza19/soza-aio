/*
 * Pesan event otomatis (Components V2, gaya OwO "Dec Event FAQ").
 * Muncul saat daily berhasil diambil selama event aktif (tanpa jeda, tidak muncul saat daily masih cooldown).
 * Jendela event diambil dari zoo/data.js (EVENTS), jadi cukup ubah tanggal di sana.
 */
const { EVENTS, ANIMALS, RANKS } = require('./zoo/data');
const { getRarities } = require('./zoo/hunting');
const gems = require('./zoo/gems');
const emojis = require('./customEmoji');
const cfg = require('./config');
const FunEconomy = require('../models/funeconomy/schema');

const V2 = 32768;
const COLOR = 0x7ab8f5;
const EVENT_ITEMS_PER_DAY = 10;

/* Teks per event. Event baru cukup menambah satu entri di sini dan di EVENTS (zoo/data.js). */
const THEMES = {
    christmas: {
        name: 'Christmas',
        header: '🎄❄️ MERRY CHRISTMAS EVERYONE! ❄️🎄',
        title: 'Dec Event FAQ',
        faq: 'Dec FAQ',
        holidays: 'Christmas, New Years and special Winter themed pet',
        rewardsFrom: 'Dec holidays',
        closing: (year, victory) => `Merry Christmas to those who celebrate and Happy New Years!! See you all in ${year + 1}${victory}`
    },
    motherday: {
        name: "Mother's Day",
        header: "💐🌸 HAPPY MOTHER'S DAY EVERYONE! 🌸💐",
        title: "Mother's Day Event FAQ",
        faq: "Mother's Day FAQ",
        holidays: "Mother's Day",
        rewardsFrom: "Mother's Day",
        closing: (year, victory) => `Happy Mother's Day to all the amazing moms out there!! See you all next year${victory}`
    }
};
const themeOf = (name) => THEMES[name] || THEMES.christmas;

const text = (content) => ({ type: 10, content });
const sep = () => ({ type: 14, divider: true, spacing: 1 });
const fmt = (n) => Math.round(n).toLocaleString('en-US');

/* Awal & akhir event (ms epoch). Tanggal di EVENTS memakai zona WIB (UTC+7), akhir = akhir hari terakhir. */
function windowOf(name) {
    const ev = EVENTS[name];
    if (!ev) return null;
    const wib = 7 * 3600 * 1000;
    return {
        start: Date.UTC(ev.start[0], ev.start[1] - 1, ev.start[2]) - wib,
        end: Date.UTC(ev.end[0], ev.end[1] - 1, ev.end[2] + 1) - wib
    };
}

function activeEvent(now = Date.now()) {
    // Kalau dua event berjalan bersamaan, yang paling baru dimulai yang ditampilkan.
    let found = null;
    for (const name of Object.keys(EVENTS)) {
        const w = windowOf(name);
        if (w && now >= w.start && now < w.end && (!found || w.start > found.start)) found = { name, ...w };
    }
    return found;
}

/* Format waktu seperti cooldown ("1 day 3 hours 5 minutes"), tanpa detik karena eventnya berhari-hari. */
function formatLeft(ms) {
    let minutes = Math.max(1, Math.ceil(ms / 60000));
    const days = Math.floor(minutes / 1440);
    minutes %= 1440;
    const hours = Math.floor(minutes / 60);
    minutes %= 60;
    const parts = [];
    if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
    if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
    if (minutes || !parts.length) parts.push(`${minutes} minute${minutes === 1 ? '' : 's'}`);
    return parts.join(' ');
}

function render(event, now = Date.now()) {
    const pets = Object.values(ANIMALS).filter((a) => a.event === event.name);
    // Peluang tiap hewan event = peluang rank special (sudah termasuk bonus event) x porsi hewan event / jumlah hewan
    const rate = pets.length ? (getRarities({ now: new Date(now), special: { amount: 1 } }).special * 0.9) / pets.length : 0;
    const fabledSpecial = Object.values(gems.GEMS).find((g) => g.type === 'Special' && g.rank === 'fabled');
    const gem = fabledSpecial?.emoji || '⭐';
    const special = RANKS.special.emoji;
    const theme = themeOf(event.name);
    const rewards = [
        `${cfg.CASH_EMOJI} ${fmt(1000)}-${fmt(10000)}`,
        `${emojis.lootbox()} 1-3`,
        `${emojis.crate()} 1-3`,
        gem,
        `${emojis.shard()} 300-1,000`
    ].join(', ');
    const body = [
        theme.header,
        `**${theme.title}**`,
        '',
        '__What are the holidays being celebrated?__',
        `||${theme.holidays}||`,
        '__How long is the event?__',
        `Event ending at <t:${Math.floor((event.end - 1000) / 1000)}:F>`,
        `__How many ${special} pets are available?__`,
        `- Pet Amount: ||${pets.length} pet${pets.length === 1 ? '' : 's'}||`,
        // Emoji kustom tidak tampil di dalam spoiler, jadi hanya nama emojinya (mis. 2026dec_rudolph).
        `- Pet Names: ||${pets.map((a) => emojis.emojiName(a.key)).join(', ')}||`,
        `- Catch Rates: ${rate.toFixed(2)}% each`,
        `__Can I use my ${gem} Special Gems for this event?__`,
        'Yes, you can use your special gems during the event!',
        '',
        `**${theme.faq}**`,
        '__How to get event rewards?__',
        `The rewards celebrating ${theme.rewardsFrom} can only be obtained via hunt, and they are rare.`,
        '__How many can I get per day?__',
        `You can get up to ${EVENT_ITEMS_PER_DAY} rewards per day!`,
        '__What does it do?__',
        'The rewards are added straight to your inventory.',
        `- Possible rewards: ||${rewards}, small chance for ${emojis.floot()}||`,
        '',
        theme.closing(EVENTS[event.name].start[0], emojis.bossVictory())
    ].join('\n');
    return {
        components: [{
            type: 17,
            accent_color: COLOR,
            // Garis pemisah lalu waktu event dimulai (tampil seperti "December 27, 2025 12:10 PM" sesuai zona waktu pembaca)
            components: [text(body), sep(), text(`<t:${Math.floor(event.start / 1000)}:f>`)]
        }],
        flags: V2,
        allowedMentions: { parse: [] }
    };
}

/* Dipanggil saat daily berhasil diambil (bukan saat cooldown). Hanya saat event aktif, dan hanya SEKALI per orang per event:
   daily hari berikutnya tidak memunculkannya lagi (FAQ tetap bisa dibuka kapan saja lewat sev). */
async function announce(channel, userId, now = Date.now()) {
    if (!channel) return null;
    const event = activeEvent(now);
    if (!event || themeOf(event.name).onDaily === false) return null;
    if (userId) {
        const key = `${event.name}:${EVENTS[event.name].start[0]}`;
        // Atomik: hanya satu panggilan yang berhasil menambahkan kunci, jadi daily yang dispam tidak mengirim dua kali
        const res = await FunEconomy.updateOne({ userId, eventAnnounced: { $ne: key } }, { $addToSet: { eventAnnounced: key } });
        if (!res.modifiedCount) return null;
    }
    return channel.send(render(event, now));
}

module.exports = { announce, activeEvent, windowOf, formatLeft, render, THEMES, themeOf };
