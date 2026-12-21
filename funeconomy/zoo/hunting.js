// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0
const { RANKS, RANK_ORDER, ANIMALS_BY_RANK, ANIMALS, EVENTS, eventActive } = require('./data');

const HUNT_COST = 5;
const LOOTBOX_CHANCE = 0.05;
const EVENT_ANIMAL_SHARE = 0.9; // saat event, porsi hewan event di dalam rank special
const EVENT_PET_RATE = 0.02; // peluang (persen) tiap hewan event per hewan hasil hunt, tanpa gem Special. Ubah angka ini untuk menyesuaikan tingkat kesulitan (rentang wajar 0.005-0.05).

const activeEvents = (now) => Object.keys(EVENTS).filter((name) => eventActive(name, now));

/**
 * Peluang (persen) tiap rank. Rank conditional (bot) hanya aktif lewat opts; gem muncul dari hunt biasa dan dikali gem Lucky:
 *   opts.gem = true (ada gem aktif), opts.lucky = { amount }, opts.special = { amount }, opts.huntbot = persen rank bot.
 */
function getRarities(opts = {}) {
    const rarity = {};
    for (const id of RANK_ORDER) rarity[id] = RANKS[id].conditional ? 0 : RANKS[id].rarity;
    // Rank gem hanya muncul kalau ada gem aktif (gem apa pun); gem Lucky melipatgandakan peluangnya.
    // Rank special hanya muncul kalau gem Special aktif (gem bintang); gem itu melipatgandakan peluangnya.
    // Autohunt (huntbot) tidak memakai gem: rank gem, rank special, dan bonus event tetap berlaku seperti biasa.
    if (!opts.huntbot) {
        rarity.common += rarity.gem + rarity.special;
        rarity.gem = 0;
        rarity.special = 0;
    }
    if (opts.gem) {
        rarity.common += rarity.gem;
        let gemRarity = RANKS.gem.rarity;
        if (opts.lucky) gemRarity *= opts.lucky.amount;
        rarity.common -= gemRarity;
        rarity.gem = gemRarity;
    }
    if (opts.special) {
        rarity.common += rarity.special;
        const specialRarity = RANKS.special.rarity * opts.special.amount;
        rarity.common -= specialRarity;
        rarity.special = specialRarity;
    }
    // Selama event aktif, peluang rank special naik (hewan event ada di rank special): hunt manual hanya dengan gem Special, huntbot selalu.
    // Bonusnya dihitung supaya tiap hewan event kira-kira EVENT_PET_RATE persen (tanpa gem), berapa pun jumlah hewannya.
    if (opts.special || opts.huntbot) {
        const act = activeEvents(opts.now);
        const pets = Object.values(ANIMALS).filter((a) => a.event && act.includes(a.event)).length;
        const bonus = pets ? Math.max(0, (EVENT_PET_RATE * pets) / EVENT_ANIMAL_SHARE - RANKS.special.rarity) : 0;
        rarity.common -= bonus;
        rarity.special += bonus;
    }
    if (opts.huntbot) {
        rarity.bot = opts.huntbot;
        rarity.common -= opts.huntbot;
    }
    return rarity;
}

/** Pilih rank dari peluang. rand di [0,1). */
function pickRank(rarities, rand = Math.random()) {
    const entries = Object.entries(rarities);
    const totalRarity = entries.reduce((sum, [, v]) => sum + v, 0);
    const target = rand * totalRarity;
    let total = 0;
    let last = 'common';
    for (const [rank, v] of entries) {
        if (v <= 0) continue;
        total += v;
        last = rank;
        if (target < total) return rank;
    }
    return last;
}

function randomAnimal(opts = {}, rng = Math.random) {
    const rank = pickRank(getRarities(opts), rng());
    let list = ANIMALS_BY_RANK[rank];
    if (rank === 'special') {
        // Hewan event hanya keluar selama eventnya aktif.
        const act = activeEvents(opts.now);
        const evList = list.filter((k) => ANIMALS[k].event && act.includes(ANIMALS[k].event));
        const normal = list.filter((k) => !ANIMALS[k].event);
        list = evList.length && rng() < EVENT_ANIMAL_SHARE ? evList : normal;
    }
    return ANIMALS[list[Math.floor(rng() * list.length)]];
}

/** Tangkap `count` hewan. Return { ordered: [{key,uni,rank,count,...}], xp, total }. */
function huntMany(count, opts = {}, rng = Math.random) {
    const total = {};
    let xp = 0;
    for (let i = 0; i < count; i += 1) {
        const animal = randomAnimal(opts, rng);
        const rank = RANKS[animal.rank];
        xp += rank.xp;
        if (total[animal.key]) total[animal.key].count += 1;
        else total[animal.key] = { key: animal.key, uni: animal.uni, rank: rank.id, count: 1, order: rank.order };
    }
    const ordered = Object.values(total).sort((a, b) => a.order - b.order || (a.key < b.key ? -1 : 1));
    return { ordered, xp, total };
}

module.exports = { HUNT_COST, LOOTBOX_CHANCE, getRarities, pickRank, randomAnimal, huntMany };
