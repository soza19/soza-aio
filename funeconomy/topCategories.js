/*
 * Kategori leaderboard ala "owo top" (srank / sleaderboard).
 * Setiap kategori = satu pipeline dasar yang menghasilkan { uid, v, ...ekstra } per user.
 * Menambah kategori baru cukup menambah satu entri di CATEGORIES.
 */
const cfg = require('./config');
const emojis = require('./customEmoji');
const FunEconomy = require('../models/funeconomy/schema');
const FunCrate = require('../models/funeconomy/crate');
const FunAutohunt = require('../models/funeconomy/autohunt');
const FunTeam = require('../models/funeconomy/team');
const { dayNumber } = require('./commands/daily')._internals;

const globe = () => emojis.get('globe');

// Filter "hanya user di server ini". Akun FunEconomy punya guildIds; model lain memakai daftar userId server.
const guildUsersCache = new Map(); // guildId -> { at, ids }
async function guildUserIds(guildId) {
    const hit = guildUsersCache.get(guildId);
    if (hit && Date.now() - hit.at < 60000) return hit.ids;
    const ids = await FunEconomy.distinct('userId', { guildIds: guildId });
    guildUsersCache.set(guildId, { at: Date.now(), ids });
    return ids;
}

const FunAnimal = require('../models/funeconomy/animal');
const FunGuildBoss = require('../models/funeconomy/guildBoss');
const { RANKS, ANIMALS, ANIMALS_BY_RANK } = require('./zoo/data');
const HuntBot = require('./zoo/huntbot');
const { toLvl } = require('./battle/animalUtil');

const zooRankBranches = Object.entries(ANIMALS_BY_RANK)
    .filter(([, names]) => names.length)
    .map(([rank, names]) => ({ case: { $in: ['$name', names] }, then: rank }));
const zooPointBranches = Object.keys(RANKS).map((rank) => ({ case: { $eq: ['$$x.r', rank] }, then: RANKS[rank].points }));
const SCORE_LABEL = { hidden: 'H', special: 'S', fabled: 'F', bot: 'B', gem: 'G', legendary: 'L', mythical: 'M', epic: 'E', rare: 'R', uncommon: 'U', common: 'C' };
const SCORE_ORDER = ['hidden', 'special', 'fabled', 'bot', 'gem', 'legendary', 'mythical', 'epic', 'rare', 'uncommon', 'common'];
// Rincian per rank, sama dengan baris di bawah "Zoo Points" pada sz, mis. "H-3, G-254, L-352, ... C-62658".
function zooScore(ranks) {
    const by = {};
    for (const x of ranks || []) by[x.r] = (by[x.r] || 0) + x.n;
    return SCORE_ORDER.filter((id) => by[id] > 0 || ['mythical', 'epic', 'rare', 'uncommon', 'common'].includes(id))
        .map((id) => `${SCORE_LABEL[id]}-${by[id] || 0}`).join(', ');
}

// Urutan & judul sama seperti menu "owo top". "Cowoncy" -> Cash, "OwO" -> Soza.
const CATEGORIES = {
    huntbot: {
        name: 'Huntbot', desc: 'Leaderboard for the total animal essence within your huntbot.', emoji: '🤖',
        statLabel: 'Total Essence', rowLabel: 'total essence', model: FunAutohunt,
        stat: (r, f) => [`**Total Essence:** ${f(r.v)}`, `**Huntbot Rank:** ${emojis.robot(HuntBot.robotRank(r))}`],
        stages: () => [
            { $project: { uid: '$userId', efficiency: 1, duration: 1, cost: 1, gain: 1, exp: 1, radar: 1, v: { $max: ['$total', { $add: ['$essence', '$efficiency', '$duration', '$cost', '$gain', '$exp', '$radar'] }] } } },
            { $match: { v: { $gt: 0 } } }
        ]
    },
    battlestreak: {
        name: 'Battle Streak', desc: 'Leaderboard for the current highest battle streak achieved.', emoji: '⚔️',
        statLabel: 'Streak', rowLabel: 'streak', model: FunTeam,
        stages: () => [
            { $project: { uid: '$userId', v: { $max: '$teams.streak' } } },
            { $match: { v: { $gt: 0 } } }
        ]
    },
    cash: {
        name: 'Cash', desc: 'Leaderboard for the amount of cash you have.', emoji: cfg.CASH_EMOJI,
        statLabel: 'Cash', rowLabel: 'cash', model: FunEconomy, fe: true,
        stages: () => [{ $match: { cash: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$cash' } }]
    },
    daily: {
        name: 'Daily Streak', desc: 'Leaderboard for the current highest daily streak.', emoji: '📅',
        statLabel: 'Streak', rowLabel: 'streak', model: FunEconomy, fe: true,
        stages: () => [
            { $match: { dailyStreak: { $gt: 0 }, lastDailyDay: { $gte: dayNumber() - 1 } } },
            { $project: { uid: '$userId', v: '$dailyStreak' } }
        ]
    },
    bossdamage: {
        name: 'Boss Damage', desc: 'Leaderboard for the total damage dealt to guild bosses.', get emoji() { return emojis.get('boss_ticket'); },
        statLabel: 'Damage', rowLabel: 'damage', model: FunGuildBoss, guildMatch: (guildId) => ({ guildId }),
        stages: () => [
            { $project: { d: { $objectToArray: '$damage' } } },
            { $unwind: '$d' },
            { $group: { _id: '$d.k', v: { $sum: '$d.v' } } },
            { $match: { v: { $gt: 0 } } },
            { $project: { uid: '$_id', v: 1 } }
        ]
    },
    bossdefeated: {
        name: 'Boss Defeated', desc: 'Leaderboard for the number of guild bosses defeated.', get emoji() { return emojis.get('boss_ticket'); },
        statLabel: 'Bosses Defeated', rowLabel: 'bosses defeated', model: FunGuildBoss, guildMatch: (guildId) => ({ guildId }),
        stages: () => [
            { $match: { status: 'defeated' } },
            { $unwind: '$fighters' },
            { $group: { _id: '$fighters', v: { $sum: 1 } } },
            { $project: { uid: '$_id', v: 1 } }
        ]
    },
    level: {
        name: 'Level', desc: 'Leaderboard for user levels.', emoji: '📊',
        statLabel: 'XP', model: FunEconomy, fe: true,
        stages: () => [{ $match: { xp: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$xp', lvl: '$level' } }],
        row: (r, f) => `Lvl \`${r.lvl ?? 1}\` ${f(r.v)} xp`
    },
    pet: {
        name: 'Pet', desc: 'Leaderboard for your pet levels.', emoji: '🐶',
        statLabel: 'Level', totalLabel: 'pets', model: FunAnimal, pets: true,
        stages: () => [
            { $match: { xp: { $gt: 0 } } },
            { $project: { uid: '$userId', v: '$xp', animal: '$name', nick: '$nickname' } }
        ],
        stat: (r, f) => [`**Level:** Lvl: ${toLvl(r.v).lvl} ${f(r.v)} xp`, `**Pet:** ${ANIMALS[r.animal]?.uni ?? ''}`],
        row: (r, f) => `${ANIMALS[r.animal]?.uni ?? ''} ${r.nick || r.animal} - Lvl: ${toLvl(r.v).lvl} ${f(r.v)} xp`,
        plain: true
    },
    shard: {
        name: 'Weapon Shard', desc: 'Leaderboard for the amount of weapon shards you currently have.', get emoji() { return emojis.shard(); },
        statLabel: 'Shards', rowLabel: 'shards', model: FunCrate,
        stages: () => [{ $match: { shards: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$shards' } }]
    },
    zoo: {
        name: 'Zoo', desc: 'Leaderboard for the number of animals points in your zoo.', emoji: '🌿',
        statLabel: 'Zoo Points', model: FunAnimal,
        // Sama seperti sz: poin dihitung dari totalcount (semua yang pernah ditangkap).
        stages: () => [
            { $match: { totalcount: { $gt: 0 } } },
            { $addFields: { rk: { $switch: { branches: zooRankBranches, default: 'none' } } } },
            { $group: { _id: { u: '$userId', r: '$rk' }, n: { $sum: '$totalcount' } } },
            { $group: { _id: '$_id.u', ranks: { $push: { r: '$_id.r', n: '$n' } } } },
            { $project: { uid: '$_id', ranks: 1, v: { $sum: { $map: { input: '$ranks', as: 'x', in: { $multiply: ['$$x.n', { $switch: { branches: zooPointBranches, default: 0 } }] } } } } } },
            { $match: { v: { $gt: 0 } } }
        ],
        row: (r, f) => `${f(r.v)} zoo points\n${zooScore(r.ranks)}`,
        stat: (r, f) => [`**Zoo Points:** ${f(r.v)}`, `**Animals:** ${zooScore(r.ranks)}`]
    }
};

const ORDER = Object.keys(CATEGORIES);
const ALIASES = {
    money: 'cash', cowoncy: 'cash', lvl: 'level', xp: 'level', streak: 'daily', battle: 'battlestreak', bs: 'battlestreak',
    shards: 'shard', hunt: 'huntbot', animals: 'zoo', pets: 'pet', boss: 'bossdamage', bosses: 'bossdefeated'
};
const resolveCategory = (key) => (CATEGORIES[key] ? key : ALIASES[key] || null);

/** Pipeline lengkap (sudah difilter server bila scope = guild). */
async function pipeline(cat, scope, guildId) {
    const base = cat.stages();
    if (scope !== 'guild') return base;
    if (cat.guildMatch) return [{ $match: cat.guildMatch(guildId) }, ...base];
    if (cat.fe) return [{ $match: { guildIds: guildId } }, ...base];
    return [{ $match: { userId: { $in: await guildUserIds(guildId) } } }, ...base];
}

async function fetchPage(key, { scope, guildId, page, perPage }) {
    const cat = CATEGORIES[key];
    const pipe = await pipeline(cat, scope, guildId);
    const counted = await cat.model.aggregate([...pipe, { $count: 'n' }]);
    const total = counted[0]?.n ?? 0;
    const pages = Math.max(1, Math.ceil(total / perPage));
    const current = Math.min(Math.max(page, 1), pages);
    const rows = await cat.model.aggregate([
        ...pipe, { $sort: { v: -1, uid: 1 } }, { $skip: (current - 1) * perPage }, { $limit: perPage }
    ]);
    return { rows, total, pages, page: current };
}

async function rankOf(key, userId, { scope, guildId }) {
    const cat = CATEGORIES[key];
    const pipe = await pipeline(cat, scope, guildId);
    const mineRows = await cat.model.aggregate([...pipe, { $match: { uid: userId } }, { $sort: { v: -1 } }, { $limit: 1 }]);
    const me = mineRows[0];
    if (!me) return { rank: null, value: 0, row: null };
    const ahead = await cat.model.aggregate([...pipe, { $match: { v: { $gt: me.v } } }, { $count: 'n' }]);
    return { rank: (ahead[0]?.n ?? 0) + 1, value: me.v, row: me };
}

/** Ubah string emoji ("<:a:123>", "<a:a:123>", atau unicode) jadi objek emoji untuk select menu / tombol. */
function parseEmoji(text) {
    const match = /^<(a?):(\w+):(\d+)>$/.exec(String(text || ''));
    if (match) return { id: match[3], name: match[2], animated: !!match[1] };
    return text ? { name: String(text) } : undefined;
}

module.exports = { CATEGORIES, ORDER, globe, resolveCategory, fetchPage, rankOf, parseEmoji };
