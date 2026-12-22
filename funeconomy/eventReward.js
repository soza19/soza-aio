/*
 * Hadiah event: selama event aktif, hunt (hanya hunt, bukan battle) punya peluang kecil menjatuhkan hadiah langsung ke inventory.
 * Maksimal 10 hadiah per hari per user (reset tengah malam WIB). Jendela event dari zoo/data.js (EVENTS).
 */
const Lootbox = require('../models/funeconomy/lootbox');
const Crate = require('../models/funeconomy/crate');
const Economy = require('../models/funeconomy/economy');
const crateDb = require('./battle/crateDb');
const gems = require('./zoo/gems');
const emojis = require('./customEmoji');
const cfg = require('./config');
const { activeEvent } = require('./eventAnnounce');

const DROP_CHANCE = 0.03; // peluang tiap hunt menjatuhkan hadiah event (3%, rata-rata 1 hadiah per ~33 hunt)
const DAILY_LIMIT = 10; // maksimal hadiah event per hari
const FLOOT_CHANCE = 0.02; // peluang hadiah berupa fabled lootbox (kecil)
const CASH = [1000, 10000];
const BOX = [1, 3];
const SHARDS = [300, 1000];
const DUPLICATE_KEY = 11000;

const between = ([lo, hi], rng) => lo + Math.floor(rng() * (hi - lo + 1));
const fmt = (n) => Math.round(n).toLocaleString('en-US');

async function ensure(userId) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            await Lootbox.updateOne({ userId }, { $setOnInsert: { boxcount: 0, claimcount: 0, claimDay: -1 } }, { upsert: true });
            return;
        } catch (error) {
            if (error?.code !== DUPLICATE_KEY || attempt === 1) throw error;
        }
    }
}

/* Ambil satu jatah hari ini (atomik). Return nomor jatah (1-10) atau 0 kalau sudah habis. */
async function takeSlot(userId, today) {
    await ensure(userId);
    const fresh = await Lootbox.findOneAndUpdate(
        { userId, $or: [{ eventDay: { $exists: false } }, { eventDay: { $lt: today } }] },
        { $set: { eventDay: today, eventCount: 1 } },
        { new: true }
    ).lean();
    if (fresh) return 1;
    const more = await Lootbox.findOneAndUpdate(
        { userId, eventDay: today, eventCount: { $lt: DAILY_LIMIT } },
        { $inc: { eventCount: 1 } },
        { new: true }
    ).lean();
    return more ? more.eventCount : 0;
}

async function grant(userId, kind, rng) {
    if (kind === 'floot') {
        await Lootbox.updateOne({ userId }, { $inc: { fboxcount: 1 } });
        return { text: `${emojis.floot()} **1 Fabled Lootbox**`, amount: 1 };
    }
    if (kind === 'cash') {
        const n = between(CASH, rng);
        await Economy.add(userId, n);
        return { text: `${cfg.CASH_EMOJI} **${fmt(n)} Cash**`, amount: n };
    }
    if (kind === 'lootbox') {
        const n = between(BOX, rng);
        await Lootbox.updateOne({ userId }, { $inc: { boxcount: n } });
        return { text: `${emojis.lootbox()} **${n} Lootbox**`, amount: n };
    }
    if (kind === 'crate') {
        const n = between(BOX, rng);
        await crateDb.addCrates(userId, n);
        return { text: `${emojis.crate()} **${n} Weapon Crate**`, amount: n };
    }
    if (kind === 'gem') {
        const gem = Object.values(gems.GEMS).find((g) => g.type === 'Special' && g.rank === 'fabled');
        await gems.addGems(userId, { [gem.key]: 1 });
        return { text: `${gem.emoji} **1 Fabled Special Gem**`, amount: 1 };
    }
    const n = between(SHARDS, rng);
    await Crate.updateOne({ userId }, { $inc: { shards: n } }, { upsert: true });
    return { text: `${emojis.shard()} **${fmt(n)} Weapon Shards**`, amount: n };
}

const KINDS = ['cash', 'lootbox', 'crate', 'gem', 'shards'];

/* Kalimat bergaya OwO per event: [sebelum hadiah, sesudah hadiah]. Hadiah dipilih acak dari KINDS (floot langka). */
const THEMES = {
    christmas: {
        icon: '🎄',
        lines: {
            cash: ['A little elf slipped something under the tree for you:', 'is yours to keep!'],
            lootbox: ['Santa left a present at your door, and inside is', 'waiting for you!'],
            crate: ['Something heavy was hiding behind the Christmas tree: you got', 'to open!'],
            gem: ['A star on top of the tree is shining for you:', 'is waiting at your place!'],
            shards: ['Snow fell and sparkled in your hands, turning into', 'for you!'],
            floot: ['Santa smiles and gives you a rare gift:', 'just for you!']
        }
    },
    motherday: {
        icon: '💐',
        lines: {
            cash: ['A warm hug from mom came with a little gift:', 'is yours to keep!'],
            lootbox: ['Mom left a gift box at your door, and inside is', 'waiting for you!'],
            crate: ['A heavy parcel arrived with love from mom: you got', 'to open!'],
            gem: ['A bouquet with a shining star tucked inside:', 'is waiting at your place!'],
            shards: ['Flower petals sparkled in your hands, turning into', 'for you!'],
            floot: ['Mom smiles and hands you a rare surprise:', 'just for you!']
        }
    }
};
const themeOf = (name) => THEMES[name] || THEMES.christmas;

/* Coba jatuhkan hadiah event. Return { text, count } atau null (bukan event / tidak beruntung / jatah habis). */
async function tryDrop(userId, { now = Date.now(), rng = Math.random } = {}) {
    const event = activeEvent(now);
    if (!event) return null;
    if (rng() >= DROP_CHANCE) return null;
    const count = await takeSlot(userId, crateDb.dayNumber(now));
    if (!count) return null;
    const kind = rng() < FLOOT_CHANCE ? 'floot' : KINDS[Math.floor(rng() * KINDS.length)];
    const reward = await grant(userId, kind, rng);
    // Catat untuk `sev drop` (tidak ditunggu, tidak pernah error)
    require('./eventDropLog').record(userId, event.name, { kind, amount: reward.amount, count }, now);
    return { text: reward.text, count, kind, event: event.name };
}

/* Panggil setelah hunt berhasil. Kirim satu baris pesan kalau dapat hadiah. Tidak pernah melempar error. */
async function announceDrop(message, name) {
    try {
        const drop = await tryDrop(message.author.id);
        if (!drop) return null;
        const theme = themeOf(drop.event);
        const line = theme.lines[drop.kind] || theme.lines.shards;
        return await message.channel.send({
            content: `${theme.icon} **|** \`[${drop.count}/${DAILY_LIMIT}]\` <@${message.author.id}> ${line[0]} ${drop.text} ${line[1]}`,
            allowedMentions: { parse: [] }
        });
    } catch (error) {
        console.error('[EVENT] reward failed:', error.message);
        return null;
    }
}

module.exports = { tryDrop, announceDrop, DROP_CHANCE, DAILY_LIMIT, FLOOT_CHANCE };
