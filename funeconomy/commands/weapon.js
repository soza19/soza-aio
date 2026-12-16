// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0 (https://github.com/ChristopherBThai/Discord-OwO-Bot)
const emojis = require('../customEmoji');
const cfg = require('../config');
const { track } = require('../inactivity');
const weaponDb = require('../battle/weaponDb');
const teamUtil = require('../battle/teamUtil');
const challengeDb = require('../battle/challengeDb');
const weaponView = require('../battle/weaponView');
const crateDb = require('../battle/crateDb');
const { ANIMALS } = require('../zoo/data');
const Animal = require('../../models/funeconomy/animal');
const { canEmbed, send, onCooldown } = require('../utils');
const cooldown = require('../cooldown');
const { EMBED_COLOR } = require('../battle/battleDisplay');
const { EXPIRED_COLOR } = require('../gameExpiry');
const { fail, reply, userName, animalFromToken, isInt, WEAPON_EMOJI } = require('../battle/commandUtil');

const BUSY = `You cannot change your weapon while you have a pending battle! Use \`${cfg.PREFIX}db\` to decline it!`;
const SORT_ALIASES = {
    id: 'id', rarity: 'rarity', quality: 'rarity', type: 'type', equipped: 'equipped', favorite: 'favorite', fav: 'favorite',
    tt: 'tt', kills: 'tt', wear: 'wear'
};

async function list(message, { sort = 'id', wid } = {}) {
    const msg = await weaponView.listMessage(message.author.id, userName(message.guild, message.author), { sort, wid });
    if (!msg) return fail(message, 'you do not have any weapons, or the page is out of bounds', 3000);
    return track(await message.channel.send({ ...msg, allowedMentions: { parse: [] } }));
}

const pendingAsk = new Map(); // id pesan izin -> timer kedaluwarsa
const ASK_TTL_MS = 2 * 60 * 1000;

/** sw @user: minta izin ke pemilik; kalau diizinkan, daftar weapon-nya muncul (tombol bisa dipakai peminta). */
const askButtons = (ownerId, viewerId, disabled = false) => [{
    type: 1,
    components: [
        { type: 2, style: 3, label: 'Allow', emoji: emojis.button(emojis.get('check')), disabled, custom_id: `fbattle:wa:allow:${ownerId}:${viewerId}` },
        { type: 2, style: 4, label: 'Deny', emoji: emojis.button(emojis.get('cross')), disabled, custom_id: `fbattle:wa:deny:${ownerId}:${viewerId}` }
    ]
}];
const askText = (ownerId, viewerId) => `### <@${ownerId}>, <@${viewerId}> wants to see your weapons!\nDo you give permission for this user to view your weapons?`;

/** Embed izin; gambar di kanan = emoji 'sell' (sell.png), sama seperti ssell dan sws. */
const askEmbed = (color, ownerId, viewerId) => {
    const image = weaponView.emojiImageUrl(emojis.get('sell'), 256);
    return [{ color, description: askText(ownerId, viewerId), ...(image ? { thumbnail: { url: image } } : {}) }];
};

async function askToView(message, target) {
    const requester = message.author;
    const sent = await message.channel.send({
        embeds: askEmbed(EMBED_COLOR, target.id, requester.id, message.client),
        components: askButtons(target.id, requester.id),
        allowedMentions: { users: [target.id] }
    });
    const timer = setTimeout(async () => {
        if (!pendingAsk.delete(sent.id)) return;
        // Tidak dijawab: embed jadi abu-abu, tombol mati (tidak dihapus)
        await sent.edit({
            embeds: askEmbed(EXPIRED_COLOR, target.id, requester.id, message.client),
            components: askButtons(target.id, requester.id, true), allowedMentions: { parse: [] }
        }).catch(() => {});
    }, ASK_TTL_MS);
    timer.unref?.();
    pendingAsk.set(sent.id, timer);
    return sent;
}

async function describe(message, token, client) {
    const uwid = weaponDb.expandUWID(token);
    const doc = await weaponDb.getWeaponDoc(uwid);
    const weapon = weaponDb.parseWeapon(doc);
    if (!weapon) return fail(message, `I could not find a weapon with that unique weapon id! Please use \`${cfg.PREFIX}weapon\` for the weapon ID!`);
    const owner = doc.userId === message.author.id ? message.author : await client.users.fetch(doc.userId).catch(() => null);
    const ownerName = owner ? weaponView.ownerTag(owner) : 'A User';
    if (!canEmbed(message)) return send(message, `**${weapon.fullName}** ${weapon.avgQuality}%`);
    // Tampilan sama dengan detail dari 🔍 crate: ada bintang favorit, abu-abu dan tombol mati setelah 10 menit.
    const noMentions = { parse: [] };
    const first = await weaponView.crateViewMessage(doc.userId, ownerName, [uwid], 0, '0');
    if (!first) return fail(message, `I could not find a weapon with that unique weapon id! Please use \`${cfg.PREFIX}weapon\` for the weapon ID!`);
    const sent = await message.channel.send({ ...first, allowedMentions: noMentions });
    crateDb.rememberOpen(sent.id, doc.userId, [uwid]);
    const live = await weaponView.crateViewMessage(doc.userId, ownerName, [uwid], 0, sent.id);
    if (live) await sent.edit({ components: live.components, flags: live.flags, allowedMentions: noMentions }).catch(() => {});
    const timer = setTimeout(async () => {
        const dead = await weaponView.crateViewMessage(doc.userId, ownerName, [uwid], 0, sent.id, true);
        if (dead) await sent.edit({ components: dead.components, flags: dead.flags }).catch(() => {});
    }, crateDb.OPENED_TTL_MS);
    timer.unref?.();
    return sent;
}

async function equip(message, uwidToken, petToken) {
    const userId = message.author.id;
    const uwid = weaponDb.expandUWID(uwidToken);
    let key;
    if (isInt(petToken)) {
        const pos = parseInt(petToken, 10);
        if (pos < 1 || pos > 3) return fail(message, `Invalid arguments! Use \`${cfg.PREFIX}weapon {uniqueWeaponId} {animalPos|animal}\``);
        const active = await teamUtil.getActiveTeam(userId);
        key = active?.team.slots[pos - 1];
    } else {
        key = animalFromToken(petToken)?.key;
    }
    const usage = `could not find that weapon or animal! The correct command is \`${cfg.PREFIX}weapon {weaponID} {animal}\`\n${cfg.EMOJI.BLANK} **|** The weaponID can be found in the command \`${cfg.PREFIX}weapon\``;
    if (!uwid || !key || !(await teamUtil.ownsAnimal(userId, key))) return fail(message, usage);
    const doc = await weaponDb.equip(userId, uwid, key);
    if (!doc) return fail(message, usage);
    const weapon = weaponDb.parseWeapon(doc);
    const animalDoc = await Animal.findOne({ userId, name: key }).lean();
    return reply(message, WEAPON_EMOJI, `${ANIMALS[key].uni} **${animalDoc?.nickname || ANIMALS[key].name}** is now wielding ${weapon.emoji} **${weapon.name}**!`);
}

async function unequip(message, token) {
    const uwid = weaponDb.expandUWID(token);
    if (!uwid) return fail(message, 'Could not find a weapon with that id!');
    const prev = await weaponDb.unequip(message.author.id, uwid);
    if (!prev) {
        const exists = await weaponDb.getWeaponDoc(uwid, message.author.id);
        return fail(message, exists ? 'this weapon is not equipped on anyone!' : 'Could not find a weapon with that id!');
    }
    const weapon = weaponDb.parseWeapon(prev);
    return reply(message, WEAPON_EMOJI, `Unequipped ${weapon.emoji} **${weapon.name}** from ${ANIMALS[prev.animal]?.uni || ''}`);
}

async function favorite(message, token, value) {
    const uwid = weaponDb.expandUWID(token);
    const doc = uwid && await weaponDb.setFavorite(message.author.id, uwid, value);
    if (!doc) return fail(message, 'Could not find a weapon with that id!');
    return reply(message, '⭐', `${value ? 'favorited' : 'unfavorited'} \`${weaponDb.shortenUWID(uwid)}\`!`);
}

async function reroll(message, args) {
    const isP = (t) => ['passive', 'p'].includes((t || '').toLowerCase());
    const isS = (t) => ['stat', 'stats', 's'].includes((t || '').toLowerCase());
    let type;
    let token;
    if (isP(args[1])) { type = 'p'; token = args[2]; }
    else if (isP(args[2])) { type = 'p'; token = args[1]; }
    else if (isS(args[1])) { type = 's'; token = args[2]; }
    else if (isS(args[2])) { type = 's'; token = args[1]; }
    const uwid = weaponDb.expandUWID(token);
    if (!type || !uwid) return fail(message, `invalid syntax! Please use the format: \`${cfg.PREFIX}w rr {weaponID} [passive|stat]\`!`, 5000);

    const result = await weaponDb.startReroll(message.author.id, uwid, type);
    if (result.error === 'missing') return fail(message, `I could not find a weapon with that unique weapon id! Please use \`${cfg.PREFIX}weapon\` for the weapon ID!`, 4000);
    if (result.error === 'disabled') return fail(message, "you cannot reroll this weapon!", 3000);
    if (result.error === 'shards') return fail(message, `you need ${weaponDb.REROLL_PRICE} ${emojis.shard()} Weapon Shards to reroll a weapon!`, 4000);
    const sent = track(await message.channel.send({
        ...weaponView.rerollMessage(message.author.id, userName(message.guild, message.author), result.weapon, result.next, { shards: result.shards }),
        allowedMentions: { parse: [] }
    }));
    // Perbandingan stat ala Neon (hanya reroll stat, bukan passive): pesan baru yang membalas embed reroll.
    if (type === 's') await weaponView.sendRerollStat(sent, weaponView.rerollStatMessage(result.weapon, result.next, { type })).catch(() => {});
    return sent;
}

// sweapon [sort] [101+ filter] | <id> | <id> <animal|pos> | unequip <id> | rr <id> passive|stat | fav <id>
module.exports = {
    name: 'weapon',
    aliases: ['w', 'weapons', 'wep'],
    async execute(message, args, client) {
        if (onCooldown(message, 'weapon')) return;
        const sub = (args[0] || '').toLowerCase();
        const guardBusy = async () => challengeDb.inBattle(message.author.id);
        cooldown.start('weapon', message.author.id);

        if (!args.length) return list(message);
        // sw @user (mention atau ID): lihat weapon orang lain setelah diizinkan
        if (args.length === 1 && (/^<@!?\d+>$/.test(args[0]) || /^\d{17,20}$/.test(args[0]))) {
            const target = message.mentions.users.first() || await client.users.fetch(args[0].replace(/\D/g, '')).catch(() => null);
            if (!target) return fail(message, 'I could not find that user!', 3000);
            if (target.bot) return fail(message, 'bots do not have weapons!', 3000);
            if (target.id !== message.author.id) return askToView(message, target);
            return list(message);
        }
        if (['rr', 'reroll'].includes(sub)) return reroll(message, args);
        if (['fav', 'favorite', 'unfav', 'unfavorite'].includes(sub) && args[1]) {
            return favorite(message, args[1], !sub.startsWith('un'));
        }
        if (['unequip', 'ue'].includes(sub) && args.length === 2) {
            if (await guardBusy()) return fail(message, BUSY, 3000);
            return unequip(message, args[1]);
        }
        if (args.length === 1) {
            if (SORT_ALIASES[sub]) return list(message, { sort: SORT_ALIASES[sub] });
            if (isInt(args[0]) && weaponDb.rankFromAlias(args[0]) < 0) {
                // Nomor inventory (mis. 113) -> id weapon, sama seperti nomor di OwO
                const wid = require('../battle/invIds').widOfInvId(parseInt(args[0], 10));
                if (wid && require('../battle/WeaponInterface').weapons[wid]) return list(message, { wid });
            }
            return describe(message, args[0], client);
        }
        if (args.length === 2) {
            if (await guardBusy()) return fail(message, BUSY, 3000);
            return equip(message, args[0], args[1]);
        }
        return fail(message, 'Invalid arguments', 3000);
    },
    _internals: { pendingAsk, askButtons, askText, askEmbed }
};
