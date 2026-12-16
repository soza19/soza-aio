/*
 * Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0
 * (https://github.com/ChristopherBThai/Discord-OwO-Bot), adapted for this bot.
 *
 * Tampilan senjata: daftar (paging tombol), detail, dan perbandingan reroll.
 */
const emojis = require('../customEmoji');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const cfg = require('../config');
const weaponDb = require('./weaponDb.js');
const WeaponInterface = require('./WeaponInterface.js');
const { ANIMALS } = require('../zoo/data');
const { EMBED_COLOR } = require('./battleDisplay.js');
const { EXPIRED_COLOR } = require('../gameExpiry');
const path = require('path');
const fs = require('fs');


const PREFIX = 'fbattle';
const PER_PAGE = 15;

const weaponIcons = (weapon) => `${weapon.rank.emoji}${weapon.emoji}${weapon.passives.map((p) => p.emoji).join('')}`;

const SORT_LABELS = {
	id: 'Weapon ID', rarity: 'Rarity', type: 'Type', equipped: 'Equipped', favorite: 'Favorite', tt: 'Kills', wear: 'Wear'
};
const RANK_NAMES = WeaponInterface.ranks.map((r) => r[1]);
const V2 = 32768; // MessageFlags.IsComponentsV2

const text = (content) => ({ type: 10, content });
const separator = () => ({ type: 14, divider: true, spacing: 1 });
const button = (customId, { label, emoji, style = 2, disabled = false } = {}) => ({
	type: 2, custom_id: customId, style, disabled, ...(label ? { label } : {}), ...(emoji ? { emoji: emojis.button(emoji) } : {})
});

/* Bagian customId yang menyimpan keadaan daftar: <owner>:<sort>:<wid>:<rank|x> */
const stateId = (userId, sort, wid, rank) => `${userId}:${sort}:${wid || 0}:${rank === undefined ? 'x' : rank}`;

/*
 * Daftar senjata seperti OwO: judul + tombol "?", filter rarity, pilihan sort, daftar, lalu tombol halaman.
 * Pesan memakai Components V2 (container). Return null kalau kosong.
 * customId: fbattle:wp:<state>:<page>:<first|prev|next|last|now>, fbattle:wpf:<state> (filter), fbattle:wps:<owner>:<wid>:<rank> (sort),
 * fbattle:wph:<owner> (bantuan).
 */
async function listMessage(userId, ownerName, { page = 0, sort = 'id', wid, rank, expired = false, viewerId } = {}) {
	if (!weaponDb.SORTS[sort]) sort = 'id';
	const first = await weaponDb.listWeapons(userId, { page: 0, perPage: 1, sort, wid, rank });
	const maxPage = Math.max(1, Math.ceil(first.total / PER_PAGE));
	if (!first.total && rank === undefined) return null;
	if (page < 0) page = maxPage - 1;
	if (page >= maxPage) page = 0;
	const { docs, total } = await weaponDb.listWeapons(userId, { page, perPage: PER_PAGE, sort, wid, rank });

	const lines = [];
	for (const doc of docs) {
		const weapon = weaponDb.parseWeapon(doc);
		if (!weapon) continue;
		let row = `\`${weapon.uwid}\` ${weaponIcons(weapon)} ${weapon.favorite ? '⭐ ' : ''}**${weapon.fullName}** ${weapon.avgQuality}%`;
		if (doc.animal && ANIMALS[doc.animal]) row += ` ➤ ${ANIMALS[doc.animal].uni}`;
		lines.push(row);
	}
	const id = stateId(userId, sort, wid, rank);
	const vs = viewerId && viewerId !== userId ? `:${viewerId}` : ''; // yang melihat daftar milik orang lain (setelah diizinkan)
	const filterName = rank === undefined ? 'None' : RANK_NAMES[rank];
	const title = `### 🗡️ **${ownerName}**'s ${wid ? WeaponInterface.weapons[wid].getName : 'Weapons'}`;
	const nav = (act, emoji, target) => button(`fbattle:wp:${id}:${target}:${act}${vs}`, { emoji, disabled: expired || maxPage <= 1 });
	const components = [
		{ type: 9, components: [text(title)], accessory: button(`fbattle:wph:${userId}${vs}`, { label: '?', disabled: expired }) },
		{
			type: 9,
			components: [text(`**Weapon Filters:** \`${filterName}\``)],
			accessory: button(`fbattle:wpf:${id}${vs}`, { label: 'Filter', emoji: '🔻', disabled: expired })
		},
		{
			type: 1,
			components: [{
				type: 3, custom_id: `fbattle:wps:${userId}:${wid || 0}:${rank === undefined ? 'x' : rank}${vs}`, disabled: expired,
				placeholder: `Sort by ${SORT_LABELS[sort]}`,
				options: Object.keys(SORT_LABELS).map((key) => ({ label: `Sort by ${SORT_LABELS[key]}`, value: key, default: key === sort }))
			}]
		},
		separator(),
		text(lines.length ? lines.join('\n') : '*No weapons found with this filter.*'),
		separator(),
		{
			type: 1,
			components: [
				nav('first', emojis.get('nav_first'), 0),
				nav('prev', emojis.get('nav_prev'), page),
				button(`fbattle:wp:${id}:${page}:now${vs}`, { label: `${page + 1}/${maxPage}`, disabled: true }),
				nav('next', emojis.get('nav_next'), page),
				nav('last', emojis.get('nav_last'), page)
			]
		}
	];
	return {
		components: [{ type: 17, accent_color: expired ? EXPIRED_COLOR : EMBED_COLOR, components }],
		flags: V2
	};
}

/* Teks bantuan (tombol "?") */
function helpText() {
	const p = cfg.PREFIX;
	return [
		`Description: \`${p}weapon {weaponID}\``,
		`Equip: \`${p}weapon {weaponID} {animal}\``,
		`Unequip: \`${p}weapon unequip {weaponID}\``,
		`Reroll: \`${p}w rr {weaponID} [passive|stat]\``,
		`Favorite: \`${p}w fav {weaponID}\``,
		`Dismantle: \`${p}dismantle {weaponID|cw,rw,uw...}\``
	].join('\n');
}

/* Deskripsi lengkap satu senjata */
function describeWeapon(weapon, { footer } = {}) {
	let desc = `**Name:** ${weapon.name}\n`;
	desc += `**ID:** \`${weapon.uwid}\`\n`;
	const num = (n) => Number(n).toLocaleString('en-US');
	desc += `**Sell Value:** ${weapon.unsellable ? 'UNSELLABLE' : `${cfg.CASH_EMOJI} ${num(weaponDb.SELL_PRICES[weapon.rank.name])} / ${emojis.shard()} ${num(weaponDb.SHARD_PRICES[weapon.rank.name])}`}\n`;
	desc += `**Quality:** ${weapon.rank.emoji} ${weapon.avgQuality}%\n`;
	desc += `**Wear:** \`${weapon.wearName?.toUpperCase()}\`\n`;
	if (weapon.bossKey) desc += '**Type:** `BOSS`\n';
	if (weapon.hasTakedownTracker) desc += `**Kills:** \`${Number(weapon.kills).toLocaleString('en-US')}\`\n`;
	desc += `**Weapon Cost:** ${Math.ceil(weapon.manaCost)} ${WeaponInterface.wpEmoji}\n\n`;
	desc += descriptionLines(weapon).join('\n');
	return { description: desc, footer };
}

function detailEmbed(weapon, ownerName, animalKey) {
	const base = describeWeapon(weapon, { footer: { text: `Reroll Changes: ${weapon.rrCount} | Reroll Attempts: ${weapon.rrAttempt}` } });
	let description = base.description;
	if (animalKey && ANIMALS[animalKey]) description = `**Wielded by:** ${ANIMALS[animalKey].uni} ${ANIMALS[animalKey].name}\n${description}`;
	if (weapon.favorite) description = `⭐ **Favorite**\n${description}`;
	return {
		author: { name: `${ownerName}'s ${weapon.fullName}` },
		color: EMBED_COLOR, description, footer: base.footer
	};
}

/* Tambah titik di akhir kalimat deskripsi (gaya OwO) */
const sentence = (t) => { const x = String(t || '').trim(); return /[.!?]$/.test(x) ? x : `${x}.`; };

/* Teks deskripsi senjata dan passive disesuaikan dengan tampilan reroll OwO. */
const polish = (t) => String(t || '')
	.replace(`${WeaponInterface.hpEmoji}HP`, `${WeaponInterface.hpEmoji} HP`)
	.replace(`${WeaponInterface.magEmoji}MAG dmg`, 'magical damage');

/* Catatan di bawah buff tertentu (id buff -> teks), tampil sebagai baris kecil dengan ikon shield. */
const DEFENSE_NOTE = 'Cannot be applied if the animal already has a defense buff.';
const BUFF_NOTES = { 1: DEFENSE_NOTE, 4: DEFENSE_NOTE, 20: DEFENSE_NOTE }; // Taunt, Defense Up, Thorn Tether
/* Deskripsi senjata yang berbeda dari statDesc bawaan (id senjata -> fungsi) */
const WEAPON_DESC = {
	5: (weapon) => `At the start of the turn, apply ${weapon.getBuffs()[0]?.emoji || ''} **Taunt** to your animal for 2 turns.`
};

/* Bagian Description (deskripsi, buff, passive) gaya OwO; dipakai detail senjata dan perbandingan reroll. */
function descriptionLines(weapon) {
	const lines = [
		'__**Description**__',
		WEAPON_DESC[weapon.id] ? WEAPON_DESC[weapon.id](weapon) : sentence(weapon.desc)
	];
	for (const buff of weapon.getBuffs()) {
		let desc = String(buff.desc).split('\n')[0]; // baris catatan Defense Buff bawaan (Thorn Tether) diganti catatan di bawah
		if (buff.id === 1) desc = desc.replace(/\*\*([\d.]+)\*\*%/, '**-$1%**');
		lines.push(`> ${buff.emoji} __**${buff.name}**__ - ${sentence(desc)}`);
		if (BUFF_NOTES[buff.id]) lines.push('> \u200b', `> -# • ${emojis.get('shield')} **Defense Buff** - ${BUFF_NOTES[buff.id]}`);
	}
	if (weapon.passives.length) lines.push('');
	else lines.push('', '**Passives:** None');
	for (const passive of weapon.passives) {
		lines.push(`${passive.emoji} __**${passive.name}**__ - ${sentence(polish(passive.desc))}`);
		if (passive.extraDesc) lines.push(passive.extraDesc.split('\n').map((l) => `> ${l}`).join('\n'));
	}
	return lines;
}

/* Satu blok senjata untuk perbandingan reroll, format seperti OwO. */
function rerollBlock(title, weapon) {
	const lines = [
		`### ${weapon.emoji} \`[${title}]\` ${weapon.fullName}`,
		`**ID:** \`${weapon.uwid}\``,
		`**Quality:** ${weapon.rank.emoji} ${weapon.avgQuality}%`,
		`**Wear:** \`${weapon.wearName?.toUpperCase()}\``,
		`**Weapon Cost:** ${Math.ceil(weapon.manaCost)} ${WeaponInterface.wpEmoji}`,
		'',
		...descriptionLines(weapon)
	];
	return lines.join('\n');
}

/*
 * Perbandingan reroll (CURRENT vs NEW) seperti OwO: satu container (Components V2) berisi teks,
 * pemisah, dan tombol di dalamnya. customId: fbattle:rr:<confirm|cancel|shards|again>:<owner>:<uwid>
 */
function rerollMessage(ownerId, ownerName, oldWeapon, newWeapon, { disabled = false, color = EMBED_COLOR, note, shards } = {}) {
	let head = `### ${ownerName} spent ${weaponDb.REROLL_PRICE} ${emojis.shard()} Weapon Shards to reroll!`;
	if (oldWeapon.wear.id !== newWeapon.wear.id) {
		head += `\n⚠️ Your wear will change from \`${oldWeapon.wearName}\` to \`${newWeapon.wearName}\`!`;
	}
	if (note) head += `\n${note}`;

	const id = (action) => `${PREFIX}:rr:${action}:${ownerId}:${oldWeapon.ruwid}`;
	const buttons = [
		button(id('confirm'), { label: 'Confirm', emoji: emojis.get('check'), style: 3, disabled }),
		button(id('cancel'), { label: 'Cancel', emoji: emojis.get('cross'), style: 4, disabled })
	];
	// Tombol abu-abu (tidak bisa diklik) berisi sisa Weapon Shards, seperti OwO.
	if (shards !== undefined && shards !== null) {
		buttons.push(button(id('shards'), { label: Number(shards).toLocaleString('en-US'), emoji: emojis.shard(), style: 2, disabled: true }));
	}
	buttons.push(button(id('again'), { label: 'Reroll', emoji: emojis.get('reroll'), style: 1, disabled }));

	const components = [
		text(head),
		separator(),
		text(rerollBlock('CURRENT', oldWeapon)),
		separator(),
		text(rerollBlock('NEW', newWeapon)),
		separator(),
		text(`-# Reroll Changes: ${newWeapon.rrCount} | Reroll Attempts: ${newWeapon.rrAttempt}`),
		{ type: 1, components: buttons }
	];
	return { content: '', embeds: [], components: [{ type: 17, accent_color: color, components }], flags: V2 };
}

/* ---- Perbandingan reroll gaya Neon: ringkas, panah hijau/merah per stat, blueprint di bawah ---- */
const STAT_EMOJIS = () => [WeaponInterface.wpEmoji, WeaponInterface.magEmoji, WeaponInterface.strEmoji, WeaponInterface.hpEmoji, WeaponInterface.prEmoji, WeaponInterface.mrEmoji].filter(Boolean);

/* Ikon stat ke-i senjata: emoji stat terdekat setelah tanda "?" di statDesc. */
function weaponStatIcon(weapon, i) {
	const parts = String(weapon.statDesc || '').split('?');
	const seg = parts[i + 1] ?? '';
	const cut = seg.indexOf('**');
	const near = cut > 0 ? seg.slice(0, cut) : seg;
	const list = STAT_EMOJIS();
	return list.find((e) => near.includes(e)) || list.find((e) => String(weapon.statDesc || '').includes(e)) || WeaponInterface.strEmoji;
}

const trimNum = (n) => String(Math.round(n * 100) / 100);
const rankIcon = (q) => WeaponInterface.getRank(Math.max(0, Math.min(100, q))).emoji;

/* Baris stat: WP dulu, lalu stat senjata; stat passive dipisah titik-titik. */
function statRows(weapon) {
	const main = [];
	const hasMana = !!weapon.manaRange;
	const n = weapon.qualities.length - (hasMana ? 1 : 0);
	if (hasMana) {
		main.push({ q: weapon.qualities[weapon.qualities.length - 1], icon: WeaponInterface.wpEmoji, value: weapon.stats[weapon.stats.length - 1], range: weapon.manaRange });
	}
	for (let i = 0; i < n; i++) {
		main.push({ q: weapon.qualities[i], icon: weaponStatIcon(weapon, i), value: weapon.stats[i], range: weapon.qualityList[i] });
	}
	const pass = [];
	for (const passive of weapon.passives) {
		passive.qualities.forEach((q, i) => pass.push({ q, icon: passive.emoji, value: passive.stats[i], range: passive.qualityList[i] }));
	}
	return { main, pass };
}

/* Panah hijau = lebih bagus dari senjata sekarang, merah = lebih jelek, kosong = sama. */
const arrowFor = (newQ, oldQ) => (oldQ === undefined || newQ === oldQ ? '' : newQ > oldQ ? emojis.get('arrow_up') : emojis.get('arrow_down'));

function rowLine(row, ref) {
	const arrow = ref ? arrowFor(row.q, ref.q) : '';
	return `${arrow ? `${arrow} ` : ''}${row.icon} **${trimNum(row.value)}** (${row.range[0]}-${row.range[1]}: ${rankIcon(row.q)} ${row.q}%)`;
}

const DOTS = '………………………………';

/* Blok "Current" / "New"; ref = senjata pembanding (untuk panah di blok New). */
function neonBlock(title, weapon, ref) {
	const cur = statRows(weapon);
	const old = ref ? statRows(ref) : null;
	const body = cur.main.map((r, i) => `> ${rowLine(r, old?.main[i])}`);
	if (cur.pass.length) {
		body.push(`> ${DOTS}`);
		cur.pass.forEach((r, i) => body.push(`> ${rowLine(r, old?.pass[i])}`));
	}
	return [`**${title}:** ${weapon.rank.emoji} **${weapon.avgQuality}% max**`, '', ...body].join('\n');
}

/* Ejaan singkat untuk blueprint: "Resurrection Staff" -> rstaff, "Health Generation" -> hgen */
const words = (name) => String(name).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
const shortWeapon = (name) => { const w = words(name); return w.length > 1 ? w[0][0] + w.slice(1).join('') : (w[0] || ''); };
const shortPassive = (name) => { const w = words(name); return w.length > 1 ? w[0][0] + w[w.length - 1].slice(0, 3) : (w[0] || '').slice(0, 4); };
const blueprint = (weapon) => `${shortWeapon(weapon.name)} ${weapon.qualities.join(',')}${weapon.passives.map((p) => ` ${shortPassive(p.name)} ${p.qualities.join(',')}`).join('')}`;

// Warna embed perbandingan = warna rarity senjata NEW (sama dengan warna bingkai ikon rank).
const RARITY_COLOR = { common: 0xc85857, uncommon: 0x3eb2c7, rare: 0xf2bc47, epic: 0x5372ff, mythical: 0xac68ff, legendary: 0xffec47, fabled: 0x88deff };

/*
 * Pesan perbandingan stat gaya Neon: dikirim sebagai BALASAN ke embed sw rr setiap kali reroll.
 * Embed sw rr sendiri tidak berubah. Tanpa tombol.
 */
function rerollStatMessage(oldWeapon, newWeapon, { type } = {}) {
	let recStats = null;
	try { recStats = require('../commands/dex')._internals.weaponRecStats(newWeapon.id); } catch { recStats = null; }
	const kind = type === 'p' ? 'Passive reroll' : 'Stat reroll';
	let head = `### ${kind} | ${newWeapon.emoji} ${newWeapon.name} ( \`${newWeapon.uwid}\` )\n**Shards spent:** ${weaponDb.REROLL_PRICE} ${emojis.shard()}`;
	if (recStats) head += `\n**Recommended stats:** ${recStats}`;
	const components = [
		text(head),
		text(neonBlock('Current', oldWeapon)),
		text(neonBlock('New', newWeapon, oldWeapon)),
		text(`**New blueprint:** ${blueprint(newWeapon)}`)
	];
	return { content: '', embeds: [], components: [{ type: 17, accent_color: RARITY_COLOR[String(newWeapon.rank.name).toLowerCase()] ?? EMBED_COLOR, components }], flags: V2 };
}

/* Pesan perbandingan stat per embed reroll: kirim sebagai balasan sekali, reroll berikutnya mengedit pesan yang sama. */
const statMessages = new Map(); // id embed reroll -> pesan perbandingan
async function sendRerollStat(embedMessage, payload) {
	const known = statMessages.get(embedMessage.id);
	if (known) {
		try { return await known.edit(payload); } catch { statMessages.delete(embedMessage.id); }
	}
	// Bot sempat restart: cari balasan lama ke embed yang sama sebelum membuat yang baru.
	try {
		const recent = await embedMessage.channel.messages.fetch({ after: embedMessage.id, limit: 30 });
		const found = recent.find((m) => m.reference?.messageId === embedMessage.id && m.author.id === embedMessage.client.user.id);
		if (found) {
			await found.edit(payload);
			statMessages.set(embedMessage.id, found);
			return found;
		}
	} catch { /* lanjut kirim baru */ }
	const sent = await embedMessage.reply({ ...payload, allowedMentions: { parse: [], repliedUser: false } });
	statMessages.set(embedMessage.id, sent);
	if (statMessages.size > 500) statMessages.delete(statMessages.keys().next().value);
	return sent;
}


/* Pesan reroll yang sudah tidak berlaku (senjata sudah berubah / reroll dibatalkan) */
function rerollGone() {
	return {
		content: '', embeds: [],
		components: [{ type: 17, accent_color: EXPIRED_COLOR, components: [text('This reroll is no longer available!')] }],
		flags: V2
	};
}

/*
 * Konfirmasi jual semua senjata satu rank (`ssell uw`). Gambar kanan atas = emoji aplikasi 'sell' (assets/emoji/sell.png).
 * customId: fbattle:sw:<sell|cancel>:<owner>:<rankIndex>
 */
function sellMessage(ownerId, rankIndex, weapons, { disabled = false, color = EMBED_COLOR || 0x7ab8f5, result, withFile = true, mode = 'sell' } = {}) {
	const dismantle = mode === 'dismantle';
	const rankName = RANK_NAMES[rankIndex];
	const rankEmoji = weapons[0]?.rank?.emoji || WeaponInterface.ranks[rankIndex][2] || '';
	const price = weapons.length * (dismantle ? weaponDb.SHARD_PRICES : weaponDb.SELL_PRICES)[rankName];
	const currency = dismantle ? `${emojis.shard()} Weapon Shards` : `${cfg.CASH_EMOJI} Cash`;
	const shown = weapons.slice(0, 5).map((w) => `-# ${w.emoji} \`${w.uwid}\` \`${w.avgQuality}%\` **${w.name}**`);
	let description;
	if (result) description = result;
	else {
		description = `**Are you sure you want to ${dismantle ? 'dismantle' : 'sell'} ${weapons.length} ${rankEmoji} ${rankName} weapons for ${price.toLocaleString('en-US')} ${currency}?**\n\n${shown.join('\n')}`;
		if (weapons.length > shown.length) description += `\n-# ...and **${weapons.length - shown.length}** more weapons`;
		if (weapons.some((w) => w.bossKey)) description += '\n\n⚠️ **Warning:** Some of these weapons are Boss Weapons.';
	}
	const embed = { color, description };
	// Gambar lewat URL emoji aplikasi (bukan lampiran), jadi tidak muncul dobel dan tetap ada setelah tombol dimatikan.
	const thumbnail = emojiImageUrl(emojis.get('sell'), 256);
	if (thumbnail) embed.thumbnail = { url: thumbnail };
	const id = (action) => `${PREFIX}:${dismantle ? 'dw' : 'sw'}:${action}:${ownerId}:${rankIndex}`;
	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder().setCustomId(id('sell')).setLabel(dismantle ? 'Dismantle' : 'Sell').setEmoji(emojis.button(emojis.get('check'))).setStyle(ButtonStyle.Success).setDisabled(disabled),
		new ButtonBuilder().setCustomId(id('cancel')).setLabel('Cancel').setEmoji(emojis.button(emojis.get('cross'))).setStyle(ButtonStyle.Danger).setDisabled(disabled)
	);
	return { embeds: [embed], components: [row] };
}

/*
 * Konfirmasi jual satu senjata (`ssell <id>`), seperti OwO. Senjata boss dapat peringatan.
 * customId: fbattle:sw1:<sell|cancel>:<owner>:<uwid>
 */
function sellOneMessage(ownerId, weapon, { disabled = false, color = EMBED_COLOR || 0x7ab8f5, withFile = true, mode = 'sell' } = {}) {
	const dismantle = mode === 'dismantle';
	const price = (dismantle ? weaponDb.SHARD_PRICES : weaponDb.SELL_PRICES)[weapon.rank.name];
	const currency = dismantle ? `${emojis.shard()} Weapon Shards` : `${cfg.CASH_EMOJI} Cash`;
	let description = `**Are you sure you want to ${dismantle ? 'dismantle' : 'sell'} 1 ${weapon.rank.emoji} weapon for ${price.toLocaleString('en-US')} ${currency}?**\n\n-# ${weapon.emoji} \`${weapon.uwid}\` \`${weapon.avgQuality}%\` **${weapon.name}**`;
	if (weapon.bossKey) description += '\n\n⚠️ **Warning:** This weapon is a Boss Weapon.';
	const embed = { color, description };
	// Gambar lewat URL emoji aplikasi (bukan lampiran), jadi tidak muncul dobel dan tetap ada setelah tombol dimatikan.
	const thumbnail = emojiImageUrl(emojis.get('sell'), 256);
	if (thumbnail) embed.thumbnail = { url: thumbnail };
	const id = (action) => `${PREFIX}:${dismantle ? 'dw1' : 'sw1'}:${action}:${ownerId}:${weapon.ruwid || weapon.uwid}`;
	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder().setCustomId(id('sell')).setLabel(dismantle ? 'Dismantle' : 'Sell').setEmoji(emojis.button(emojis.get('check'))).setStyle(ButtonStyle.Success).setDisabled(disabled),
		new ButtonBuilder().setCustomId(id('cancel')).setLabel('Cancel').setEmoji(emojis.button(emojis.get('cross'))).setStyle(ButtonStyle.Danger).setDisabled(disabled)
	);
	return { embeds: [embed], components: [row] };
}

/* URL gambar dari emoji kustom (untuk gambar kecil di kanan atas) */
function emojiImageUrl(emoji, size = 128) {
	const match = /^<(a?):\w+:(\d+)>$/.exec(emoji || '');
	return match ? `https://cdn.discordapp.com/emojis/${match[2]}.${match[1] ? 'gif' : 'png'}?size=${size}` : null;
}

/*
 * Detail senjata hasil buka crate seperti OwO: satu senjata per halaman + tombol halaman dan bintang favorit (ephemeral).
 * customId: fbattle:cv:<owner>:<crateMessageId>:<index>:<first|prev|next|last|star>
 */
async function crateViewMessage(ownerId, ownerName, uwids, index, crateMessageId, expired = false) {
	if (!uwids.length) return null;
	const total = uwids.length;
	index = ((index % total) + total) % total;
	const doc = await weaponDb.getWeaponDoc(uwids[index], ownerId);
	const weapon = weaponDb.parseWeapon(doc);
	if (!weapon) return null;
	weapon.favorite = !!doc.favorite;
	let body = `**Name:** ${weapon.name}\n**Owner:** ${ownerName}\n`;
	body += describeWeapon(weapon).description.replace(/^\*\*Name:\*\*.*\n/, '');
	const footer = `${emojis.get('rerollchanges')} Reroll Changes: ${weapon.rrCount} | ${emojis.get('rerollattempts')} Reroll Attempts: ${weapon.rrAttempt}`;
	const image = emojiImageUrl(weapon.emoji);
	const head = text(`### ${weapon.rank.emoji} ${weapon.fullName}`);
	const id = (act, target) => `${PREFIX}:cv:${ownerId}:${crateMessageId}:${target}:${act}`;
	const nav = (act, emoji, target) => button(id(act, target), { emoji, disabled: expired || total <= 1 });
	const components = [
		image ? { type: 9, components: [head], accessory: { type: 11, media: { url: image } } } : head,
		separator(),
		text(body.slice(0, 3800)),
		separator(),
		{ type: 9, components: [text(`-# ${footer}`)], accessory: button(id('star', index), { emoji: emojis.get(weapon.favorite ? 'star_on' : 'star_off'), style: 2, disabled: expired }) },
		// Tombol halaman hanya muncul kalau ada lebih dari 1 senjata (seperti OwO)
		...(total > 1 ? [{
			type: 1,
			components: [
				nav('first', emojis.get('nav_first'), 0), nav('prev', emojis.get('nav_prev'), index),
				button(id('now', index), { label: `${index + 1}/${total}`, disabled: true }),
				nav('next', emojis.get('nav_next'), index), nav('last', emojis.get('nav_last'), index)
			]
		}] : [])
	];
	return { components: [{ type: 17, accent_color: expired ? EXPIRED_COLOR : EMBED_COLOR, components }], flags: V2 };
}

/* Nama pemilik ala OwO: "@username" (teks biasa, bukan mention dan bukan display name) */
const ownerTag = (user) => `@${String(user?.username ?? 'unknown').replace(/([\\_*~`|>])/g, '\\$1')}`;

module.exports = { emojiImageUrl, ownerTag, crateViewMessage, sellMessage, sellOneMessage, PREFIX, PER_PAGE, listMessage, helpText, RANK_NAMES, SORT_LABELS, detailEmbed, describeWeapon, rerollMessage, rerollStatMessage, sendRerollStat, rerollGone, weaponIcons };
