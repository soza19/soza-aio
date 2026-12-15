const { AttachmentBuilder } = require('discord.js');
const axios = require('axios');
const { getStats, setBackground, top, formatDuration } = require('../../utils/musicStats');
const { renderMusicProfile, prepareBackground, loadAvatar, THEMES, DEFAULT_THEME } = require('../../utils/musicProfileCard');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const reply = (message, payload) => message.reply({
    ...(typeof payload === 'string' ? { content: payload } : payload),
    allowedMentions: { parse: [], repliedUser: false }
});

const DISCORD_CDN = new Set(['cdn.discordapp.com', 'media.discordapp.net']);

/** Gambar dari: lampiran pesan ini, lampiran pesan yang di-reply, atau link gambar Discord (cdn.discordapp.com). */
async function findImage(message, arg) {
    const own = message.attachments.first();
    if (own) return { url: own.url, type: own.contentType, size: own.size };
    if (message.reference?.messageId) {
        const replied = await message.fetchReference().catch(() => null);
        const att = replied?.attachments?.first();
        if (att) return { url: att.url, type: att.contentType, size: att.size };
    }
    try {
        const url = new URL(arg || '');
        if (url.protocol === 'https:' && DISCORD_CDN.has(url.hostname)) return { url: url.href, type: 'image/*', size: 0 };
    } catch { /* bukan link */ }
    return null;
}

const HELP = 'To use your own picture or GIF: send an image/GIF together with `s!profile background`, or reply to a message that has an image/GIF with `s!profile background`.\n'
    + `Or choose a ready-made theme: \`s!profile background <name>\` (${Object.keys(THEMES).join(', ')}). Use \`default\` to reset.`;

// Buat dan kirim kartu profil musik. Dipakai oleh `s!profile` dan langsung setelah mengganti background.
async function showProfile(message, user, client) {
    try {
        message.channel.sendTyping?.().catch(() => {});
        const avatarUrl = user.displayAvatarURL({ extension: 'png', size: 256 });
        // Avatar diunduh bersamaan dengan pengambilan data
        const avatarPromise = loadAvatar(avatarUrl);
        const stats = await getStats(user.id);

        const servers = top(stats.servers).map((e) => ({
            ms: e.ms, name: client.guilds.cache.get(e.key)?.name || 'Unknown Server'
        }));
        const friends = await Promise.all(top(stats.friends).map(async (e) => {
            const member = message.guild.members.cache.get(e.key);
            const friend = member?.user || await client.users.fetch(e.key).catch(() => null);
            return { ms: e.ms, name: friend?.username || 'Unknown User' };
        }));
        const tracks = top(stats.tracks).map((e) => ({ ms: e.ms, name: e.title || 'Unknown track' }));

        const png = await renderMusicProfile({
            botName: client.user.username,
            username: user.username,
            avatarUrl, avatarPromise,
            theme: stats.background,
            backgroundBuffer: stats.bgImage ? Buffer.from(stats.bgImage.buffer ?? stats.bgImage) : null,
            totalMs: stats.totalMs || 0,
            servers, friends, tracks
        }, formatDuration);

        // GIF kalau background-nya animasi, selain itu PNG
        const animated = png.length > 4 && png.subarray(0, 4).toString('latin1') === 'GIF8';
        return reply(message, { files: [new AttachmentBuilder(png, { name: animated ? 'music-profile.gif' : 'music-profile.png' })] });
    } catch (error) {
        console.error('Music profile error:', error);
        return reply(message, 'Failed to build the music profile. Please try again later.');
    }
}

// s!profile background (+ gambar) | s!profile set background <tema|default>
async function setBackgroundCommand(message, args, client) {
    const rest = args[0]?.toLowerCase() === 'set' ? args.slice(2) : args.slice(1);
    const choice = rest[0]?.toLowerCase();

    if (choice && (choice === 'default' || THEMES[choice])) {
        const theme = choice === 'default' ? DEFAULT_THEME : choice;
        await setBackground(message.author.id, { theme });
        return showProfile(message, message.author, client);
    }

    const found = await findImage(message, rest[0]);
    if (!found) return reply(message, choice ? `I do not know that background!\n${HELP}` : HELP);
    if (found.type && !found.type.startsWith('image/')) return reply(message, 'That file is not an image!');
    if (found.size > MAX_IMAGE_BYTES) return reply(message, 'That image is too big! Please use one under 8 MB.');
    try {
        const { data } = await axios.get(found.url, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: MAX_IMAGE_BYTES });
        const image = await prepareBackground(Buffer.from(data));
        await setBackground(message.author.id, { image });
        return showProfile(message, message.author, client);
    } catch (error) {
        console.error('Music profile background error:', error.message);
        if (error.code === 'NO_FFMPEG') return reply(message, 'GIF backgrounds are not available right now (the server has no ffmpeg). Please use a normal image for now.');
        if (/too big/i.test(error.message)) return reply(message, 'That GIF is too big or too detailed. Please try a shorter or smaller GIF.');
        return reply(message, 'I could not use that image. Please try another one.');
    }
}

// s!profile [@user | id] : kartu profil musik (total waktu dengar, server, teman, dan lagu teratas).
module.exports = {
    name: 'profile',
    description: 'Show a music profile card, or change its background.',
    async execute(message, args, client) {
        const sub = args[0]?.toLowerCase();
        if (sub === 'background' || (sub === 'set' && args[1]?.toLowerCase() === 'background')) {
            try { return await setBackgroundCommand(message, args, client); } catch (error) {
                console.error('Music profile set error:', error);
                return reply(message, 'Failed to change your background. Please try again later.');
            }
        }

        const raw = args[0]?.replace(/[<@!>]/g, '');
        let user = message.author;
        if (raw) {
            const target = message.mentions.users.first() || await client.users.fetch(raw).catch(() => null);
            if (!target) return reply(message, 'I could not find that user!');
            user = target;
        }
        if (user.bot) return reply(message, 'Bots do not have a music profile!');

        return showProfile(message, user, client);
    }
};
