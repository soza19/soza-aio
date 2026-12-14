const {
    ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
    ActionRowBuilder, SectionBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, escapeMarkdown
} = require('discord.js');
const cfg = require('./config');
const { fmt } = require('./utils');
const top = require('./topCategories');

// Leaderboard ala "owo top" (Components V2): pilih kategori -> Current Stats -> Rankings -> halaman.
const BUTTON_PREFIX = 'flb';
const PER_PAGE = 10;
const ACCENT = 0x7ab8f5;
const ACCENT_EXPIRED = 0x4f545c; // abu-abu saat kadaluarsa
const EXPIRE_MS = 10 * 60 * 1000; // 10 menit sejak last updated
const timers = new Map(); // messageId -> { timeout, ctx }
const MEDALS = ['<:top1_gold:1565277029161631754>', '<:top2_silver:1565277044386963546>', '<:top3_bronze:1565277040163422219>'];

async function resolveName(client, guild, scope, id) {
    const user = client.users.cache.get(id) ?? await client.users.fetch(id).catch(() => null);
    if (user) return `@${escapeMarkdown(user.username)}`;
    const member = scope === 'guild' ? guild?.members.cache.get(id) : null;
    return member ? `@${escapeMarkdown(member.user.username)}` : 'Unknown User';
}

function topPercent(rank, total) {
    if (!rank || !total) return null;
    const pct = (rank / total) * 100;
    return pct < 0.1 ? '0.1' : pct.toFixed(1);
}

const btn = (id, opts) => {
    const b = new ButtonBuilder().setCustomId(id).setStyle(opts.style ?? ButtonStyle.Secondary);
    if (opts.label) b.setLabel(opts.label);
    if (opts.emoji) b.setEmoji(opts.emoji);
    if (opts.disabled || opts.expired) b.setDisabled(true);
    return b;
};

const divider = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);

const categoryTitle = (cat, scope, guild) => (scope === 'guild'
    ? `${cat.name} Leaderboard`
    : `Global ${cat.name} Leaderboard`);

/** Menu pilih kategori. current = kategori yang sedang ditampilkan (atau null di halaman pilihan). */
function categoryMenu({ ownerId, scope, current, expired, guild, my, one }) {
    const menu = new StringSelectMenuBuilder()
        .setCustomId(`${BUTTON_PREFIX}:cat:${ownerId}:${scope}${my ? ':my' : ''}${one ? ':one' : ''}`)
        .setPlaceholder(one ? 'Select a Leaderboard' : 'Select a Category')
        .setDisabled(!!expired);
    // Dibuka langsung lewat `srank <kategori>`: menu hanya berisi kategori itu (seperti OwO).
    for (const key of (one && current ? [current] : top.ORDER)) {
        const cat = top.CATEGORIES[key];
        const option = { label: categoryTitle(cat, scope, guild).slice(0, 100), description: cat.desc.slice(0, 100), value: key, default: key === current };
        const emoji = top.parseEmoji(cat.emoji);
        if (emoji) option.emoji = emoji;
        menu.addOptions(option);
    }
    return new ActionRowBuilder().addComponents(menu);
}

/** Halaman pilihan kategori ("Please select a global leaderboard category:"). */
function buildPicker(guild, state) {
    const { scope, ownerId, expired } = state;
    const title = scope === 'guild'
        ? `### ${top.globe()} Please select a server leaderboard category:`
        : `### ${top.globe()} Please select a global leaderboard category:`;
    const container = new ContainerBuilder()
        .setAccentColor(expired ? ACCENT_EXPIRED : ACCENT)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(title))
        .addActionRowComponents(categoryMenu({ ownerId, scope, current: null, expired, guild, my: state.my }));
    return { components: [container], allowedMentions: { parse: [] } };
}

/** Bangun pesan leaderboard. state: { ownerId, scope, cat, page } (cat kosong = halaman pilihan). */
async function build(client, guild, viewer, state) {
    if (!state.cat || !top.CATEGORIES[state.cat]) return buildPicker(guild, state);
    const { scope } = state;
    const key = state.cat;
    const cat = top.CATEGORIES[key];
    const guildId = guild.id;
    const mine = await top.rankOf(key, viewer.id, { scope, guildId });
    const myPage = mine.rank ? Math.ceil(mine.rank / PER_PAGE) : null;
    // Mode "smy": begitu kategori dipilih, langsung buka halaman yang berisi posisi kita (seperti tombol My Rank).
    const wantPage = state.jumpToMe && myPage ? myPage : state.page;
    const data = await top.fetchPage(key, { scope, guildId, page: wantPage, perPage: PER_PAGE });
    const expired = !!state.expired;
    const id = (action, page) => `${BUTTON_PREFIX}:${action}:${state.ownerId}:${scope}:${key}:${page}${state.my ? ':my' : ''}${state.one ? ':one' : ''}`;

    const header = cat.desc;

    const pct = topPercent(mine.rank, data.total);
    const statsTitle = '### <:trackstats:1563476992853278830> Your Current Stats';
    const stats = [
        `-# **User:** @${escapeMarkdown(viewer.username)}`,
        `-# **Rank:** ${mine.rank ? `#${fmt(mine.rank)} *(Top ${pct}%)*` : 'Unranked'}`,
        ...(cat.stat && mine.row ? cat.stat(mine.row, fmt).map((l) => `-# ${l}`) : [`-# **${cat.statLabel}:** ${fmt(mine.value)}`])
    ].join('\n');

    const start = (data.page - 1) * PER_PAGE;
    const lines = await Promise.all(data.rows.map(async (row, i) => {
        const pos = start + i + 1;
        const name = await resolveName(client, guild, scope, row.uid);
        const prefix = pos <= 3 ? MEDALS[pos - 1] : `**${pos}.**`;
        const you = row.uid === viewer.id ? ' <:you:1565566050836152350>' : '';
        const detail = cat.row ? cat.row(row, fmt) : `${cat.rowLabel}: \`${fmt(row.v)}\``;
        return `${prefix} ${name}${you}\n${String(detail).split('\n').map((l) => `-# ${l}`).join('\n')}`;
    }));
    const rankingsTitle = '### <:trophy_gold:1565277035880910848> Rankings';
    const rankings = lines.length ? lines.join('\n') : 'Nobody is on this leaderboard yet!';

    const nowSec = Math.floor((state.updatedAt ?? Date.now()) / 1000);
    const footer = `-# Last updated: <t:${nowSec}:R> • Total ${cat.totalLabel || 'players'}: ${fmt(data.total)}`;

    const container = new ContainerBuilder()
        .setAccentColor(expired ? ACCENT_EXPIRED : ACCENT)
        .addActionRowComponents(categoryMenu({ ownerId: state.ownerId, scope, current: key, expired, guild, my: state.my, one: state.one }))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(header))
        .addSeparatorComponents(divider())
        // Seperti OwO: tombol My Rank di kanan judul "Your Current Stats", Top di kanan judul "Rankings".
        .addSectionComponents(new SectionBuilder()
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(statsTitle))
            .setButtonAccessory(btn(id('me', myPage ?? 1), { expired, label: 'My Rank', emoji: '<:myrank:1565277033804603512>', disabled: !myPage || myPage === data.page })))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(stats))
        .addSeparatorComponents(divider())
        .addSectionComponents(new SectionBuilder()
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(rankingsTitle))
            .setButtonAccessory(btn(id('top', 1), { expired, label: 'Top', emoji: '<:trackstats:1563476992853278830>', disabled: data.page === 1 })))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(rankings))
        .addSeparatorComponents(divider())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(footer))
        .addActionRowComponents(new ActionRowBuilder().addComponents(
            btn(id('first', 1), { expired, emoji: '<:rewind:1565277037743181914>', disabled: data.page === 1 }),
            btn(id('prev', data.page - 1), { expired, emoji: '<:previous:1565277042201591848>', disabled: data.page === 1 }),
            btn(id('page', data.page), { expired, label: `${fmt(data.page)}/${fmt(data.pages)}`, disabled: true }),
            btn(id('next', data.page + 1), { expired, emoji: '<:next:1565277026783592568>', disabled: data.page >= data.pages }),
            btn(id('last', data.pages), { expired, emoji: '<:fastforward:1565277031451861042>', disabled: data.page >= data.pages })
        ));

    return { components: [container], allowedMentions: { parse: [] } };
}

/** category (opsional): langsung buka kategori itu; kosong = tampilkan menu pilihan seperti OwO. */
async function send(message, client, scope, category = null, my = false) {
    const state = { ownerId: message.author.id, scope, cat: category, page: 1, my, jumpToMe: my, one: !!category };
    const payload = await build(client, message.guild, message.author, state);
    const sent = await message.channel.send({ ...payload, flags: MessageFlags.IsComponentsV2 });
    schedule(sent, { client, guild: message.guild, viewer: message.author, state: { ...state, updatedAt: Date.now() } });
    return sent;
}

/** Jadwalkan kadaluarsa 10 menit; di-reset setiap kali leaderboard di-update. */
function schedule(msg, ctx) {
    const old = timers.get(msg.id);
    if (old) clearTimeout(old.timeout);
    const timeout = setTimeout(() => expire(msg, ctx).catch(() => {}), EXPIRE_MS);
    timers.set(msg.id, { timeout, ctx });
}

async function expire(msg, ctx) {
    timers.delete(msg.id);
    const payload = await build(ctx.client, ctx.guild, ctx.viewer, { ...ctx.state, expired: true });
    await msg.edit(payload);
}

/** Tombol (flb:<aksi>:<owner>:<scope>:<kategori>:<halaman>) dan menu kategori (flb:cat:<owner>:<scope>). */
async function handleButton(interaction) {
    const parts = interaction.customId.split(':');
    const ownerId = parts[2];
    const scope = parts[3];
    const isMenu = typeof interaction.isStringSelectMenu === 'function' && interaction.isStringSelectMenu();
    let cat = isMenu ? interaction.values?.[0] : (parts[4] && top.CATEGORIES[parts[4]] ? parts[4] : 'cash');
    if (isMenu && !top.CATEGORIES[cat]) cat = null;
    const pageRaw = isMenu ? 1 : (parts[5] ?? parts[4]);
    const flags = parts.slice(isMenu ? 4 : 6);
    const my = flags.includes('my');
    const one = flags.includes('one');
    if (interaction.user.id !== ownerId) {
        return interaction.reply({
            content: `${cfg.EMOJI.ERROR} | This leaderboard isn't yours! Use \`${cfg.PREFIX}rank\` to open your own.`,
            flags: MessageFlags.Ephemeral
        });
    }
    const msg = interaction.message;
    const lastUpdated = msg.editedTimestamp ?? msg.createdTimestamp;
    const realScope = scope === 'guild' ? 'guild' : 'global';
    // Fallback (mis. bot sempat restart & timer hilang): tolak & kunci kalau sudah > 10 menit.
    if (!timers.has(msg.id) && Date.now() - lastUpdated >= EXPIRE_MS) {
        await interaction.deferUpdate();
        const payload = await build(interaction.client, interaction.guild, interaction.user, {
            ownerId, scope: realScope, cat, my, one, page: Number(pageRaw) || 1, updatedAt: lastUpdated, expired: true
        });
        return interaction.editReply(payload);
    }
    await interaction.deferUpdate();
    const state = { ownerId, scope: realScope, cat, my, one, jumpToMe: my && isMenu, page: Number(pageRaw) || 1, updatedAt: Date.now() };
    const payload = await build(interaction.client, interaction.guild, interaction.user, state);
    await interaction.editReply(payload);
    schedule(msg, { client: interaction.client, guild: interaction.guild, viewer: interaction.user, state });
}

module.exports = { BUTTON_PREFIX, PER_PAGE, build, send, handleButton };
