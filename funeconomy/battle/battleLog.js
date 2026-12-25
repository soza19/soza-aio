/*
 * Catatan battle untuk halaman web (/battle-log?uuid=...), ala OwO.
 * begin() dipanggil SEBELUM simulateBattle, build() sesudahnya. Hasilnya JSON kecil yang disimpan di database.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const WeaponInterface = require('./WeaponInterface');
const { RANKS } = require('../zoo/data');

const MAX_LINES = 60;
const round = (n) => Math.max(0, Math.round(Number(n) || 0));
const newId = () => crypto.randomBytes(8).toString('hex'); // 16 karakter, cukup pendek untuk link di pesan boss

const states = (team) => team.map((a) => [round(a.stats.hp[0]), round(a.stats.wp[0]), (a.buffs || []).map((b) => b.emoji).filter(Boolean)]);
/* Nama hewan lawan yang sama dengan hewan pemain diberi karakter tak terlihat (ZWSP) supaya catatan tidak tertukar. */
const ZW = '\u200b';
const clean = (t) => String(t ?? '').split(ZW).join('');
function begin(event) {
    const mine = new Set(event.player.team.map((a) => a.nickname));
    for (const a of event.enemy.team) if (mine.has(a.nickname)) a.nickname += ZW;
    return { player: states(event.player.team), enemy: states(event.enemy.team) };
}

/* Kartu info senjata, dipakai popup di halaman web. */
/* Ikon senjata tanpa bingkai (sama dengan gambar battle di Discord) */
function rawIcon(w) {
    try { return require('./battleImage').weaponRawIcon(w) || w.emoji || ''; } catch { return w.emoji || ''; }
}

function weaponInfo(w) {
    if (!w) return null;
    const plain = (t) => String(t || '');
    return {
        cls: w.constructor.name, raw: plain(rawIcon(w)), name: plain(w.fullName || w.name), icon: `${w.rank?.emoji || ''}${w.emoji || ''}`, emoji: plain(w.emoji),
        id: plain(w.uwid || ''), rank: plain(w.rank?.name), rankEmoji: plain(w.rank?.emoji), q: w.avgQuality, wear: plain(w.wearName),
        kills: w.hasTakedownTracker ? Number(w.kills) || 0 : null, mana: Math.ceil(w.manaCost || 0), desc: plain(w.desc),
        passives: (w.passives || []).map((p) => ({ cls: p.constructor.name, name: plain(p.name), emoji: plain(p.emoji), desc: plain(p.desc) })),
        buffs: (w.buffs || []).map((b) => ({ cls: b.constructor.name, name: plain(b.name), emoji: plain(b.emoji), desc: plain(b.desc) }))
    };
}

function animalInfo(a) {
    const s = a.stats;
    const an = a.animal || {};
    const rk = RANKS[an.rank] || {};
    const w = a.weapon;
    return {
        name: a.nickname, key: an.name || '', emoji: an.value || '', uni: an.uni || '', rank: an.rank || '', rankEmoji: rk.emoji || '', lvl: s.lvl,
        desc: an.desc || '', points: rk.points ?? null, price: rk.price ?? null, essence: rk.essence ?? null, alias: (an.alias || []).join(', '),
        base: [an.hpr, an.attr, an.prr, an.wpr, an.magr, an.mrr],
        hp: round(s.hp[1] + s.hp[3]), wp: round(s.wp[1] + s.wp[3]),
        str: round(s.att[0] + s.att[1]), mag: round(s.mag[0] + s.mag[1]),
        pr: WeaponInterface.resToPrettyPercent(s.pr), mr: WeaponInterface.resToPrettyPercent(s.mr),
        weapon: weaponInfo(w)
    };
}

/* Daftar tag log ([PDAG], [TETHER], ...) -> senjata / pasif / buff yang memakainya. Dibuat sekali dari folder senjata, passive, dan buff. */
let REGISTRY = null;
function registry() {
    if (REGISTRY) return REGISTRY;
    const reg = { tags: {}, buffs: {} };
    const kinds = [['weapon', 'weapons', (C) => new C(null, null, true)], ['passive', 'passives', (C) => new C(null, true)], ['buff', 'buffs', (C) => new C(null, null, 0, true)]];
    for (const [kind, dir, make] of kinds) {
        const folder = path.join(__dirname, dir);
        for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.js'))) {
            try {
                const C = require(path.join(folder, file));
                const inst = make(C);
                const src = fs.readFileSync(path.join(folder, file), 'utf8');
                const info = { kind, cls: C.name, name: String(inst.name || C.name), emoji: String(inst.emoji || inst.defaultEmoji || (inst.emojis && inst.emojis[0]) || ''), desc: String(inst.statDesc || ''), debuff: !!inst.debuff, gid: inst.id ?? null };
                for (const m of src.matchAll(/[`'"]\s*\[([A-Z][A-Z0-9]*\+*)\]/g)) if (!reg.tags[m[1]]) reg.tags[m[1]] = info;
                if (kind === 'buff') reg.buffs[info.name.toLowerCase()] = info;
            } catch { /* file ini dilewati */ }
        }
    }
    return (REGISTRY = reg);
}

/* Satu baris log -> kejadian { k: dmg|heal|repl|wp, a: pelaku, b: sasaran, n } (nama hewan, belum jadi id) */
const RULES = [
    [/^\[\w+\+*\] (.+?) (?:damaged|executed) (.+?) for (\d+) HP/, 'dmg', 1, 2, 3],
    [/^\[\w+\] (.+?) shot (.+?) with .*? for (\d+) HP/, 'dmg', 1, 2, 3],
    [/^\[\w+\] (.+?) consumed \d+ \w+ and dealt (\d+) (?:physical|magical) damage to (.+)$/, 'dmg', 1, 3, 2],
    [/^\[\w+\] (.+?) revived (.+?) with (\d+) HP/, 'heal', 1, 2, 3],
    [/^\[\w+\] (.+?) .*?healed (.+?) for (\d+) HP/, 'heal', 1, 2, 3],
    [/^\[\w+\] (.+?) heals for (\d+) HP/, 'heal', 1, 1, 2],
    [/^\[\w+\] (.+?) replenished (.+?) for (\d+) WP/, 'repl', 1, 2, 3],
    [/^\[\w+\] (.+?) replenished (\d+) WP/, 'repl', 1, 1, 2]
];

function parseLine(line) {
    for (const [re, k, a, b, n] of RULES) {
        const m = re.exec(line);
        if (m) return { k, a: m[a], b: m[b], n: Number(m[n]) };
    }
    return null;
}

const blank = () => ({ dmg: 0, heal: 0, repl: 0, wp: 0, list: [] });

/* Hanya tag dan nama buff yang benar-benar muncul di log ini yang dikirim ke halaman web. */
/* Emoji statistik (HP, WP, STR, MAG, PR, MR) untuk kartu hewan di website. */
function statEmojis() {
    try {
        const W = WeaponInterface;
        return { hp: W.hpEmoji, wp: W.wpEmoji, str: W.strEmoji, mag: W.magEmoji, pr: W.prEmoji, mr: W.mrEmoji };
    } catch (e) { return {}; }
}

function usedRegistry(turns) {
    const reg = registry();
    const text = turns.flatMap((t) => t.lines).join('\n');
    const out = { tags: {}, buffs: {} };
    /* Emoji kustom dicari saat ini (bukan saat registry dibuat), supaya sama dengan yang dipakai di Discord */
    const live = (info) => {
        let e = null;
        try {
            const ce = require('../customEmoji.js');
            if (info.kind === 'weapon') e = ce.gear('w', info.cls, info.gid);
            else if (info.kind === 'passive') e = ce.gear('p', info.cls, info.gid);
            else if (info.kind === 'buff') e = ce.buff(info.gid);
        } catch { /* pakai emoji bawaan */ }
        return e ? { ...info, emoji: String(e) } : info;
    };
    for (const m of text.matchAll(/\[([A-Z][A-Z0-9]*\+*)\]/g)) if (reg.tags[m[1]]) out.tags[m[1]] = live(reg.tags[m[1]]);
    for (const [key, info] of Object.entries(reg.buffs)) if (new RegExp(`\\b${key.replace(/[+]/g, '\\+')}\\b`, 'i').test(text)) out.buffs[key] = live(info);
    return out;
}

function build(event, initial, meta = {}) {
    const P = event.player.team;
    const E = event.enemy.team;
    const ids = new Map();
    E.forEach((a, i) => ids.set(a.nickname, `e${i}`));
    P.forEach((a, i) => ids.set(a.nickname, `p${i}`)); // nama kembar: pemain menang, boss sudah dibuat unik di bossService
    const order = [...P.map((_, i) => `p${i}`), ...E.map((_, i) => `e${i}`)];

    const turns = [{ player: initial.player, enemy: initial.enemy, lines: [] }];
    for (const log of event.logs) {
        const side = (key) => log[key].map((x) => [round(x.hp[0]), round(x.wp[0]), (x.buffs || []).map((b) => b.emoji).filter(Boolean)]);
        turns.push({ player: side('player'), enemy: side('enemy'), lines: (log.battleLogs || []).slice(0, MAX_LINES) });
    }

    // Ringkasan per hewan: diterima (recv) dan diberikan (given), dengan rincian per lawan/sekutu.
    const ov = {};
    for (const id of order) ov[id] = { recv: blank(), given: blank() };
    const add = (box, otherId, kind, n, line) => {
        box[kind] += n;
        let row = box.list.find((r) => r.id === otherId && r.k === kind);
        if (!row) box.list.push(row = { id: otherId, k: kind, n: 0, lines: [] });
        row.n += n;
        if (row.lines.length < 12) row.lines.push(line);
    };
    const replT = {}; // replenish diterima per hewan per giliran, untuk menghitung WP terpakai
    event.logs.forEach((log, t) => {
        let last = null;
        for (const raw of log.battleLogs || []) {
            if (raw.startsWith('  ')) { if (last) last.lines.push(clean(raw).trim()); continue; }
            const ev = parseLine(raw);
            last = { lines: [] };
            if (!ev) continue;
            const a = ids.get(ev.a);
            const b = ids.get(ev.b);
            if (!a || !b || !(ev.n > 0)) continue;
            add(ov[b].recv, a, ev.k, ev.n, clean(raw).replace(/^\[\w+\+*\] /, ''));
            add(ov[a].given, b, ev.k, ev.n, clean(raw).replace(/^\[\w+\+*\] /, ''));
            if (ev.k === 'repl') replT[`${t}:${b}`] = (replT[`${t}:${b}`] || 0) + ev.n;
        }
    });
    // WP terpakai = turunnya WP + WP yang diisi ulang pada giliran itu.
    for (let t = 1; t < turns.length; t++) {
        for (const id of order) {
            const side = id[0] === 'p' ? 'player' : 'enemy';
            const i = Number(id.slice(1));
            const used = Math.max(0, turns[t - 1][side][i][1] - turns[t][side][i][1] + (replT[`${t - 1}:${id}`] || 0));
            if (used > 0) { add(ov[id].recv, id, 'wp', used, `${used} WP used`); add(ov[id].given, id, 'wp', used, `${used} WP used`); }
        }
    }
    for (const id of order) for (const box of [ov[id].recv, ov[id].given]) {
        box.list.forEach((r) => { r.lines = r.lines.slice(0, 12); });
        box.list.sort((x, y) => y.n - x.n);
    }

    return {
        v: 1,
        title: meta.title || 'Battle',
        player: { name: meta.playerTeam || `${event.playerName}'s Team`, animals: P.map(animalInfo) },
        enemy: { name: meta.enemyTeam || 'Boss Team', animals: E.map(animalInfo) },
        turns, ov, reg: usedRegistry(turns), st: statEmojis(),
        result: { outcome: event.endResult.outcome, text: event.endResult.text, damage: meta.damage ?? null },
        at: Date.now()
    };
}

/* Simpan catatan ke database dan kembalikan link web-nya (atau null kalau domain website belum diketahui / gagal). */
async function saveLink(event, initial, meta = {}) {
    const base = require('../../utils/siteUrl').siteUrl();
    if (!base) return null;
    try {
        const uuid = newId();
        const data = build(event, initial, meta);
        await require('../../models/funeconomy/battleLog').create({ uuid, kind: meta.kind || 'battle', userId: meta.userId || null, guildId: meta.guildId || null, data });
        return `${base}/battle-log?uuid=${uuid}`;
    } catch (error) {
        console.error('[BATTLE] Could not save battle log:', error.message);
        return null;
    }
}

module.exports = { begin, build, newId, parseLine, saveLink };
