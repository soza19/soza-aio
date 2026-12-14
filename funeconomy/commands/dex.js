// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0
const { fmt, displayName, send, sendEmbed, canEmbed, sendTemporaryError, onCooldown } = require('../utils');
const emojis = require('../customEmoji');
const { EMBED_COLOR } = require('../battle/battleDisplay');
const cooldown = require('../cooldown');
const { RANKS, ANIMALS } = require('../zoo/data');
const { findAnimal } = require('../zoo/data');
const { getAnimalDoc } = require('../zoo/zooDb');
const WeaponInterface = require('../battle/WeaponInterface');
const { classOf, weaponIdsFor, CLASSES } = require('../battle/animalClass');

const err = (message, name, text) => sendTemporaryError(message, `**🚫 | ${name}**, ${text}`);

async function totalCaught(key) {
    try {
        const Animal = require('../../models/funeconomy/animal');
        const rows = await Animal.aggregate([{ $match: { name: key } }, { $group: { _id: null, total: { $sum: '$totalcount' } } }]);
        return rows[0]?.total || 0;
    } catch { return null; }
}

/** Emoji weapon kustom (yang berbingkai) kalau sudah ada; kalau belum, emoji bawaan. */
const weaponEmoji = (id) => {
    const W = WeaponInterface.weapons[id];
    return emojis.gear('w', W.name, id) || W.getEmoji;
};

/** Tiga emoji weapon pertama untuk class hewan ini, lalu "+ N more". */
function weaponLine(animal) {
    const ids = weaponIdsFor(animal);
    const shown = ids.slice(0, 3).map(weaponEmoji).join('');
    return ids.length > 3 ? `${shown} + ${ids.length - 3} more` : shown;
}


/* ---------- sdex untuk weapon ---------- */

const GENERIC_WORDS = new Set(['staff', 'rune', 'the', 'of', 'orb', 'wand']);
/* Alias tambahan per id weapon (selain nama lengkap dan kata dalam namanya) */
const EXTRA_ALIASES = { 5: ['shield'], 1: ['sword', 'gs'], 8: ['dagger', 'pd'], 3: ['bow'], 24: ['xbow'], 29: ['arbiter'] };
/* Pasif yang cocok per class hewan/weapon (id pasif, urut dari yang paling cocok) */
const PASSIVE_PICKS = {
    Tank: [5, 6, 3, 8, 15, 11, 24, 25, 4, 29],
    Warrior: [1, 12, 22, 18, 26, 23, 7, 27, 28, 3],
    Mage: [2, 27, 12, 9, 4, 16, 13, 10, 30, 29],
    Support: [2, 4, 16, 9, 19, 15, 3, 17, 12, 10]
};
/* Rekomendasi stat & pasif per weapon (disalin dari NeonUtil `neon w <weapon>`).
   {wp} {str} {mag} {hp} {pr} {mr} = emoji stat, {b:nama|Label} = emoji buff (atau teks Label), {12} = ikon pasif id 12 */
const WEAPON_REC = {
    1: { stats: '{wp} arguable, {str} > 53', pass: '{1}, {9}, {12}{8}{18} for Double-gem AoE variants' },
    2: { stats: '{wp} < 160, {mag} > 155', pass: '{11}, {16}, {4} as a fallback' },
    3: { stats: '{wp} < 135, {str} > 157', pass: '{28}, {20}, {1}, {12}, {9}, {11} conditionally' },
    4: { stats: 'Cannot be changed', pass: 'None' },
    5: { stats: '{wp} < 160, {b:taunt|Taunt} > 48', pass: '{19}, {15}, {14}, {8}, {17}, {25}' },
    6: { stats: 'None', pass: '{1}{1}, {12}{12}, {15}{15}, {14}{14}' },
    7: { stats: '{wp} < 100, {mag} > 43', pass: '{9}, {16} as a fallback' },
    8: { stats: '{wp} < 115, {str} who cares, {mag} > 48', pass: '{19}, {28}{18}{2}{12}, {9}, {7}' },
    9: { stats: '{wp} < 130, {mag} > 92', pass: '{13}, {15}, {16}, {4} as a fallback' },
    10: { stats: '{wp} < 120, {mag} > 92, {b:flame|Flame} > 35, Explosion > 96', pass: '{9}, {16} as a fallback, {2} on crune teams' },
    11: { stats: '{wp} < 120, {mag} > 63', pass: '{9}, {2}, {14}, {8}, {28} against bosses' },
    12: { stats: '{wp} < 160, {mag} > 47, {b:defenseup|Defense Up} > 28', pass: '{16}, {19}{14}{8}{2} conditionally, {4} as a fallback' },
    13: { stats: '{wp} < 170, Buff Reduction < 54, {str} > 112', pass: '{1}, {9}, {22}' },
    14: { stats: '{wp} < 305, {mag} depends', pass: '{19}, {15}, {8}/{13} for offense' },
    15: { stats: '{wp} < 170, {str} > 50', pass: '{30}, {4}, {9}, {12}, {1}, {16}' },
    16: { stats: '{wp} < 246, {b:attackup|Attack Up} > 24, {b:attackupplus|Attack Up+} > 33, {b:attackupplusplus|Attack Up++} > 46', pass: '{15}, {16}, {4}, {1}, {12}, {9} on spider' },
    17: { stats: '{wp} < 110, {str} > 90, {b:mortality|Mortality} > 73', pass: '{12}, {1}, {9}' },
    18: { stats: '{wp} < 110, {pr} > 43, {mr} > 29', pass: '{16}, {5}, {8}, {6}, {15}, {13}, {25}' },
    19: { stats: '{wp} < 155, {mag} who cares, Sacred Ward who cares', pass: '{19}, {8}{15}{13}{25}{11} conditionally, {16}, {9}, {22}' },
    20: { stats: '{wp} < 140, {str} > 70, {b:leech|Leech} > 57, {b:leech|Leech} > 40', pass: '{12}, {1}, {9}' },
    21: { stats: '{wp} < 200, {str} > 75 or {b:stinky|Stinky} > 47', pass: '{30}, {1}, {13}, {11}, sometimes {22}' },
    22: { stats: '{wp} < 120, sum of all punches > 150', pass: '{12}, {19}, {9}, {18}, {20}, {1}, {2}' },
    23: { stats: '{wp} < 110, Debuff Reduction who cares, {mag} > 165', pass: '{2}, {12}, {11} conditionally, {9} as a fallback' },
    24: { stats: '{wp} < 300, {str} > 288, Exposed > 20', pass: '{28}, {20}, {1}, {12}, {9}, {11} conditionally' },
    25: { stats: '{wp} < 160, {mag} > 155', pass: '{11}, {16}, {4} as a fallback' },
    27: { stats: '{wp} < 160, {mag} > 109, {e:mana_transfer|Mana Transfer} > 38', pass: '{2}, {19}, {9}' },
    26: { stats: '{hp} < 15, Weapon Effectiveness who cares, {wp} who cares, {mag} > 198', pass: '{28}{2}{12}' },
    28: { stats: '{wp} < 150, Thorn Tether > 46, {hp} any', pass: '{15}, {8}, maybe {24}' },
    29: { stats: '{wp} < 135, Sin > 12, Virtue > 29', pass: '{9}, {7}, {29}, {20}, {12} (speculative)' }
};

/** Ikon pasif polos (tanpa bingkai rarity) untuk id pasif. */
function passiveIcon(pid) {
    const P = WeaponInterface.allPassives[pid];
    if (!P) return '';
    const pi = new P(null, true);
    return emojis.gear('p', P.name, pid) || pi.emojis?.[0] || P.name;
}

/** Ubah template WEAPON_REC jadi teks dengan emoji. */
function renderRec(tpl) {
    const stat = { wp: WeaponInterface.wpEmoji, str: WeaponInterface.strEmoji, mag: WeaponInterface.magEmoji, hp: WeaponInterface.hpEmoji, pr: WeaponInterface.prEmoji, mr: WeaponInterface.mrEmoji };
    return String(tpl)
        .replace(/\{b:(\w+)\|([^}]+)\}/g, (_, n, label) => emojis.get(`b_${n}`) || label)
        .replace(/\{e:(\w+)\|([^}]+)\}/g, (_, n, label) => emojis.get(n) || label)
        .replace(/\{(wp|str|mag|hp|pr|mr)\}/g, (_, k) => stat[k] || k.toUpperCase())
        .replace(/\{(\d+)\}/g, (_, id) => passiveIcon(Number(id)));
}
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Daftar [id, class instance kosong, alias[]] semua weapon biasa (bukan versi boss). */
function weaponIndex() {
    const out = [];
    for (const [id, W] of Object.entries(WeaponInterface.weapons)) {
        if (Number(id) >= WeaponInterface.BOSS_OFFSET) continue;
        const w = new W(null, null, true);
        const words = String(w.name).toLowerCase().replace(/'s\b/g, '').split(/[^a-z0-9]+/).filter((x) => x.length >= 4 && !GENERIC_WORDS.has(x));
        out.push({ id: Number(id), w, aliases: [norm(w.name), ...words, ...(EXTRA_ALIASES[id] || [])] });
    }
    return out;
}

/** Cari weapon dari teks (nama, kata dalam nama, alias). Return { weapon } | { ambiguous: [nama] } | null */
function findWeapon(text) {
    const q = norm(text);
    if (!q) return null;
    const index = weaponIndex();
    const exact = index.filter((e) => e.aliases.includes(q) || norm(e.w.name) === q);
    if (exact.length === 1) return { weapon: exact[0] };
    if (exact.length > 1) return { ambiguous: exact.map((e) => e.w.name) };
    return null;
}

const ellipsisList = (items, max) => (items.length > max ? `${items.slice(0, max).join('/')} + ${items.length - max} more` : items.join('/'));

function buffLine(buffId) {
    const B = WeaponInterface.allBuffs[buffId];
    if (!B) return null;
    const b = new B(null, null, null, true);
    // Taunt: tampilkan rentang nilai, mis. "-30-50%"
    const range = (b.qualityList?.[0] || []).join('-');
    let desc = String(b.statDesc || '').replace('**?**%', range ? `**${buffId === 1 ? '-' : ''}${range}%**` : '**?**%');
    if (!/[.!?]$/.test(desc)) desc += '.';
    const lines = [`> ${b.emoji} __**${b.name}**__ - ${desc}`];
    if ([1, 4, 20].includes(Number(buffId))) {
        lines.push('> ​', `> -# • ${emojis.get('shield')} **Defense Buff** - Cannot be applied if the animal already has a defense buff.`);
    }
    return lines.join('\n');
}

/* ---------- sdex untuk pasif ---------- */

const PASSIVE_EXTRA = { 19: ['sac'], 3: ['hp'], 4: ['wp'], 1: ['str'], 2: ['mag'], 5: ['pr', 'physres'], 6: ['mr', 'magres'], 22: ['ds', 'double'], 28: ['slayer'], 9: ['tap'], 30: ['hive'], 12: ['crit'], 24: ['adapt'], 25: ['frost'], 26: ['feroc'], 21: ['know'] };

function passiveIndex() {
    const out = [];
    for (const [id, P] of Object.entries(WeaponInterface.allPassives)) {
        let p;
        try { p = new P(null, true); } catch { continue; }
        if (p.disabled || Number(p.id) !== Number(id)) continue;
        const words = String(p.name).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 4);
        out.push({ id: Number(id), p, aliases: [...new Set([norm(p.name), ...words, ...(PASSIVE_EXTRA[id] || [])])] });
    }
    return out;
}

function findPassive(text) {
    const q = norm(text);
    if (!q) return null;
    const hits = passiveIndex().filter((e) => e.aliases.includes(q));
    if (hits.length === 1) return { passive: hits[0] };
    if (hits.length > 1) return { ambiguous: hits.map((e) => e.p.name) };
    return null;
}

async function passiveDex(message, found) {
    const { id, p, aliases } = found.passive;
    const ranges = (p.qualityList || []).map((q) => q.join('-'));
    let qi = 0;
    let desc = String(p.statDesc || '').replace(/\?/g, () => ranges[qi++] ?? '?').trim();
    if (!/[.!?]$/.test(desc)) desc += '.';
    const icon = emojis.gear('p', p.constructor.name, id) || p.emojis?.[0] || '';
    const bigId = /^<a?:\w+:(\d+)>$/.exec(String(icon))?.[1];
    const lines = [desc, `-# Aliases: ${aliases.join(', ')}`];
    const title = `${icon} ${p.name}`.trim();
    if (!canEmbed(message)) return send(message, `**${title}**\n${lines.join('\n')}`);
    return sendEmbed(message, {
        title,
        description: lines.join('\n\n'),
        color: EMBED_COLOR,
        ...(bigId ? { thumbnail: { url: `https://cdn.discordapp.com/emojis/${bigId}.png?size=128` } } : {})
    });
}

async function weaponList(message) {
    const lines = weaponIndex().map((e) => {
        const al = [...new Set(e.aliases.filter((a) => a !== norm(e.w.name)))];
        return `${weaponEmoji(e.id)} **${e.w.name}** - ${al.join(', ') || norm(e.w.name)}`;
    });
    lines.push('', '-# Use `sdex {weapon}` to see the details of a weapon.');
    const title = '📋 List of weapons';
    if (!canEmbed(message)) return send(message, `**${title}**\n${lines.join('\n')}`);
    return sendEmbed(message, { title, description: lines.join('\n'), color: EMBED_COLOR });
}

async function weaponDex(message, found) {
    const { id, w, aliases } = found.weapon;
    const [hi, lo] = w.manaRange || [];
    const classes = Object.keys(CLASSES).filter((c) => CLASSES[c].includes(id));
    const animals = Object.values(ANIMALS).filter((a) => classes.includes(classOf(a)));
    // Stats & pasif rekomendasi (data NeonUtil); weapon yang belum ada datanya pakai tebakan per class
    const rec = WEAPON_REC[id];
    let passText;
    if (rec) passText = renderRec(rec.pass);
    else {
        const available = new Set((w.availablePassives || []).map(Number));
        const picks = [...new Set(classes.flatMap((c) => PASSIVE_PICKS[c] || []))].filter((pid) => available.has(pid));
        passText = ellipsisList(picks.map(passiveIcon).filter(Boolean), 24);
    }
    // Isi "?" dengan rentang bawaan weapon (mis. 35-55), bukan tanda tanya
    const ranges = (w.qualityList || []).map((q) => q.join('-'));
    let qi = 0;
    const desc = String(w.statDesc || w.basicDesc || '').replace(/\?/g, () => ranges[qi++] ?? '?').trim();
    // Gambar besar di kanan: ikon inventory (tanpa bingkai rarity), cadangan ikon w_
    const bigEmoji = emojis.gear('wi', w.constructor.name, id) || emojis.gear('w', w.constructor.name, id);
    const bigId = /^<a?:\w+:(\d+)>$/.exec(String(bigEmoji || ''))?.[1];
    const thumbnail = bigId ? { url: `https://cdn.discordapp.com/emojis/${bigId}.png?size=128` } : undefined;
    const lines = [
        hi !== undefined ? `**Weapon Cost:** ${hi}-${lo} ${WeaponInterface.wpEmoji}` : null,
        `**Description:** ${desc}${/[.!?]$/.test(desc) ? '' : '.'}`,
        ...(w.buffList || []).map(buffLine).filter(Boolean),
        '',
        '**Recommendations**',
        rec ? `**Stats:** ${renderRec(rec.stats)}` : null,
        animals.length ? `**Animals:** ${ellipsisList(animals.map((a) => a.uni), 24)}` : null,
        passText ? `**Passives:** ${passText}` : null,
        '',
        `-# Aliases: ${[...new Set(aliases.filter((a) => a !== norm(w.name)))].join(', ') || 'None'}`
    ].filter((l) => l !== null);
    const title = `${weaponEmoji(id)} ${w.name} (${id})`;
    if (!canEmbed(message)) return send(message, `**${title}**\n${lines.join('\n')}`);
    return sendEmbed(message, { title, description: lines.join('\n'), color: EMBED_COLOR, ...(thumbnail ? { thumbnail } : {}) });
}

module.exports = {
    _internals: { weaponRecStats: (id) => (WEAPON_REC[id] ? renderRec(WEAPON_REC[id].stats) : null) },
    name: 'dex',
    aliases: ['od', 'owodex'],
    async execute(message, args) {
        const name = displayName(message);
        if (!args.length) return err(message, name, 'the correct command is `sdex {animal|weapon}`!');
        if (args.length === 1 && ['w', 'weapon', 'weapons'].includes(args[0].toLowerCase())) {
            if (onCooldown(message, 'owodex')) return;
            cooldown.start('owodex', message.author.id);
            return weaponList(message);
        }
        const animal = args.length === 1 ? findAnimal(args[0]) : null;
        if (!animal) {
            // Bukan hewan: coba cari weapon (boleh lebih dari satu kata, mis. "defender's aegis")
            const found = findWeapon(args.join(' '));
            if (found?.weapon) {
                if (onCooldown(message, 'owodex')) return;
                cooldown.start('owodex', message.author.id);
                return weaponDex(message, found);
            }
            const pf = args.length === 1 && !found?.ambiguous ? findPassive(args[0]) : null;
            if (pf?.passive) {
                if (onCooldown(message, 'owodex')) return;
                cooldown.start('owodex', message.author.id);
                return passiveDex(message, pf);
            }
            if (pf?.ambiguous) return err(message, name, `that matches several passives: ${pf.ambiguous.join(', ')}. Please be more specific!`);
            if (found?.ambiguous) return err(message, name, `that matches several weapons: ${found.ambiguous.join(', ')}. Please be more specific!`);
            return err(message, name, args.length === 1 ? 'I could not find that animal, weapon, or passive!' : 'the correct command is `sdex {animal|weapon}`!');
        }
        const doc = await getAnimalDoc(message.author.id, animal.key);
        if (!doc) return err(message, name, 'I could not find that animal in your zoo!');

        if (onCooldown(message, 'owodex')) return;
        cooldown.start('owodex', message.author.id);

        const rank = RANKS[animal.rank];
        const total = await totalCaught(animal.key);
        const sell = doc.sellcount > 0 ? `${fmt(rank.price)} Cash | ${fmt(doc.sellcount)} sold` : '???';
        const sac = doc.saccount > 0 ? `${fmt(rank.essence)} Essence | ${fmt(doc.saccount)} killed` : '???';
        const alias = animal.alias.filter((a) => a !== animal.key).join(', ') || 'None';
        const lines = [
            `**${animal.uni} ${animal.name}**`,
            `*${animal.desc}*`,
            '',
            doc.nickname ? `**Nickname:** ${doc.nickname}` : null,
            `**Count:** ${doc.count}/${doc.totalcount}`,
            `**Rank:** ${rank.emoji} ${rank.id}`,
            total === null ? null : `**Rarity:** ${fmt(total)} total caught`,
            `**Alias:** ${alias}`,
            `**Points:** ${fmt(rank.points)}`,
            `**Sell:** ${sell}`,
            `**Sacrifice:** ${sac}`,
            '',
            `**Base stats (${animal.hpr + animal.attr + animal.prr + animal.wpr + animal.magr + animal.mrr} total)**`,
            `${WeaponInterface.hpEmoji} \`${animal.hpr}\` ${WeaponInterface.strEmoji} \`${animal.attr}\` ${WeaponInterface.prEmoji} \`${animal.prr}\``,
            `${WeaponInterface.wpEmoji} \`${animal.wpr}\` ${WeaponInterface.magEmoji} \`${animal.magr}\` ${WeaponInterface.mrEmoji} \`${animal.mrr}\``,
            '',
            `**Class:** ${classOf(animal)}: ${weaponLine(animal)}`
        ].filter((l) => l !== null);
        const text = lines.slice(2).join('\n');
        if (!canEmbed(message)) return send(message, lines.join('\n'));
        // Gambar besar di kanan: emoji hewan (kustom/animasi) kalau sudah diunggah
        const em = /^<(a?):\w+:(\d+)>$/.exec(String(animal.uni || ''));
        const thumbnail = em ? { url: `https://cdn.discordapp.com/emojis/${em[2]}.${em[1] ? 'gif' : 'png'}?size=128` } : undefined;
        return sendEmbed(message, { title: `${animal.uni} ${animal.name}`, description: `*${animal.desc}*\n${text}`, color: EMBED_COLOR, ...(thumbnail ? { thumbnail } : {}) });
    }
};
