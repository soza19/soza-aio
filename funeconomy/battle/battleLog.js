/*
 * Catatan battle untuk halaman web (/battle-log?uuid=...), ala OwO.
 * begin() dipanggil SEBELUM simulateBattle, build() sesudahnya. Hasilnya JSON kecil yang disimpan di database.
 */
const crypto = require('node:crypto');
const WeaponInterface = require('./WeaponInterface');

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

function animalInfo(a) {
    const s = a.stats;
    const w = a.weapon;
    return {
        name: clean(a.nickname), emoji: a.animal?.value || '', rank: a.animal?.rank || '', lvl: s.lvl,
        hp: round(s.hp[1] + s.hp[3]), wp: round(s.wp[1] + s.wp[3]),
        str: round(s.att[0] + s.att[1]), mag: round(s.mag[0] + s.mag[1]),
        pr: WeaponInterface.resToPrettyPercent(s.pr), mr: WeaponInterface.resToPrettyPercent(s.mr),
        weapon: w ? { icon: `${w.rank?.emoji || ''}${w.emoji || ''}`, passives: (w.passives || []).map((p) => p.emoji).join(''), q: w.avgQuality, name: w.fullName || w.name || '' } : null
    };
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
        turns.push({ player: side('player'), enemy: side('enemy'), lines: (log.battleLogs || []).slice(0, MAX_LINES).map(clean) });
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
        turns, ov,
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
