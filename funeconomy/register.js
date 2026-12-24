const {
    ContainerBuilder, TextDisplayBuilder, SectionBuilder, ThumbnailBuilder, SeparatorBuilder,
    SeparatorSpacingSize, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags
} = require('discord.js');
const cfg = require('./config');
const Registration = require('../models/funeconomy/registration');
const { fmt } = require('./utils');
const { siteUrl, SUPPORT_SERVER_URL } = require('../utils/siteUrl');

const BUTTON_PREFIX = 'fer';
const COLORS = { prompt: 0x5865f2, done: 0x2ecc71 };
const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';

const text = (content) => new TextDisplayBuilder().setContent(content);
const divider = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);

function buildGetStarted() {
    const p = cfg.PREFIX;
    return [
        '### 🚀 Get Started',
        `\`${p}daily\` · claim your daily ${cfg.CASH_NAME}`,
        `\`${p}cash\` · check your balance`,
        `\`${p}s <bet>\` · \`${p}cf <bet>\` · \`${p}bj <bet>\` · \`${p}hl <bet>\` · \`${p}rl <bet> <red/black>\` · \`${p}mines <bet> [1-8, default 3]\``,
        'Slots, coinflip, blackjack, HighLow, roulette, and Mines',
        `\`${p}h\` · hunt animals · \`${p}b\` · battle with your team`,
        `\`${p}rank\` · see the rankings`
    ].join('\n');
}

function rulesText(botName) {
    const site = siteUrl();
    const legal = site ? `[Privacy Policy](${site}/privacy-policy) - [Terms of Service](${site}/terms-of-service)` : '';
    return {
        head: 'Failure to follow these rules will result in a ban and/or account reset!',
        body: [
            '• Any actions performed to gain an unfair advantage over other users are explicitly against the rules. This includes but not limited to:',
            ' ├> Using macros/scripts for any commands',
            ' └> Using multiple accounts for any reason',
            '',
            '• Do **not** use any exploits and report any found in the bot',
            '',
            `• You can **not** sell/trade ${cfg.CASH_NAME} or any bot goods for anything outside of the bot`,
            '',
            `• If you have any questions come ask us in our [server](${SUPPORT_SERVER_URL})!`,
            ...(legal ? ['', legal] : [])
        ].join('\n')
    };
}

const acceptLine = (done) => (done ? "Soza what's this? You agreed to these rules! <3" : 'Press the button below to agree to these rules! <3');

function buildButton(user, botName, done) {
    return new ButtonBuilder()
        .setCustomId(`${BUTTON_PREFIX}:register:${user.id}`)
        .setLabel(`I accept the ${botName} Rules`)
        .setEmoji('👍')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(done);
}

const botIcon = (client) => client?.user?.displayAvatarURL?.({ extension: 'png', size: 64 }) || DEFAULT_AVATAR;

/* Pesan biasa (teks + embed + tombol), seperti OwO. */
async function buildRulesMessage({ user, botName, client, state, result }) {
    const done = state === 'done';
    const r = rulesText(botName);
    const agreed = await Registration.totalRegistered();
    const embed = {
        color: COLORS.done,
        author: { name: `${botName} Rules`, icon_url: botIcon(client) },
        description: `## ${r.head}\n${r.body}\n\n${acceptLine(done).replace('Soza', botName)}\n**${fmt(agreed)} Users agreed**`
    };
    if (!done) embed.footer = { text: `Accept to receive ${fmt(cfg.REGISTRATION.BONUS)} ${cfg.CASH_NAME}` };
    else if (result?.accountNumber) embed.footer = { text: `Account #${fmt(result.accountNumber)}` };
    return {
        content: done ? `✅ <@${user.id}> accepted the rules!` : '## ⚠️ You must accept these rules to use the bot!',
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(buildButton(user, botName, done))],
        allowedMentions: { parse: [] }
    };
}

/* Versi Components V2 untuk slash command (registerGate); satu kotak berisi aturan dan tombol. */
function buildWelcome({ user, botName, state, result, client }) {
    const done = state === 'done';
    const r = rulesText(botName);
    const container = new ContainerBuilder()
        .setAccentColor(done ? COLORS.done : COLORS.prompt)
        .addTextDisplayComponents(text(done ? `## ✅ <@${user.id}> accepted the rules!` : '## ⚠️ You must accept these rules to use the bot!'))
        .addSeparatorComponents(divider())
        .addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(text(`**${botName} Rules**\n## ${r.head}`))
                .setThumbnailAccessory(new ThumbnailBuilder().setURL(botIcon(client || user.client)))
        )
        .addTextDisplayComponents(text(`${r.body}\n\n${acceptLine(done).replace('Soza', botName)}`));
    if (done && result?.accountNumber) container.addTextDisplayComponents(text(`-# Account #${fmt(result.accountNumber)}`));
    else if (!done) container.addTextDisplayComponents(text(`-# Accept to receive ${fmt(cfg.REGISTRATION.BONUS)} ${cfg.CASH_NAME}`));
    container.addActionRowComponents(new ActionRowBuilder().addComponents(buildButton(user, botName, done)));
    return container;
}

const lastPrompt = new Map();
const PRUNE_AT = 5000;

async function ensureRegistered(message, client) {
    const userId = message.author.id;
    if (await Registration.isRegistered(userId)) return true;

    const now = Date.now();
    if (now - (lastPrompt.get(userId) ?? 0) < cfg.REGISTRATION.PROMPT_COOLDOWN_MS) return false;
    if (lastPrompt.size >= PRUNE_AT) {
        for (const [id, at] of lastPrompt) {
            if (now - at >= cfg.REGISTRATION.PROMPT_COOLDOWN_MS) lastPrompt.delete(id);
        }
    }
    lastPrompt.set(userId, now);

    try {
        await message.channel.send(await buildRulesMessage({ user: message.author, botName: client.user.username, client, state: 'prompt' }));
    } catch (error) {
        lastPrompt.delete(userId);
        throw error;
    }
    return false;
}

async function registerGate(interaction) {
    if (await Registration.isRegistered(interaction.user.id)) return null;
    return buildWelcome({
        user: interaction.user,
        botName: interaction.client.user.username,
        client: interaction.client,
        state: 'prompt'
    });
}

const busy = new Set();

async function handleButton(interaction) {
    const [, action, ownerId] = interaction.customId.split(':');
    if (action !== 'register' || !ownerId) return;

    if (interaction.user.id !== ownerId) {
        return interaction.reply({
            content: `This isn't your registration! Type \`${cfg.PREFIX}cash\` to get your own.`,
            flags: MessageFlags.Ephemeral
        });
    }
    if (busy.has(ownerId)) return interaction.deferUpdate().catch(() => {});
    busy.add(ownerId);

    try {
        await interaction.deferUpdate();

        const result = await Registration.register(ownerId, interaction.guildId);
        if (!result.created) {
            return interaction.followUp({
                content: `You're already registered! Type \`${cfg.PREFIX}cash\` to check your balance.`,
                flags: MessageFlags.Ephemeral
            });
        }

        const info = { user: interaction.user, botName: interaction.client.user.username, client: interaction.client, state: 'done', result };
        const isV2 = interaction.message?.flags?.has?.(MessageFlags.IsComponentsV2);
        const edited = await (isV2
            ? interaction.editReply({ components: [buildWelcome(info)], flags: MessageFlags.IsComponentsV2 })
            : interaction.editReply(await buildRulesMessage(info)));
        // Info bonus dan petunjuk awal hanya terlihat oleh pemain itu sendiri
        interaction.followUp({
            content: `🎉 Your account is now active! You received ${cfg.CASH_EMOJI} **${fmt(result.bonus ?? cfg.REGISTRATION.BONUS)}** ${cfg.CASH_NAME}.\n\n${buildGetStarted()}`,
            flags: MessageFlags.Ephemeral
        }).catch(() => {});
        return edited;
    } catch (error) {
        console.error('[FUNECONOMY] Register button error:', error);
        interaction.followUp({
            content: 'Something went wrong, please try again.',
            flags: MessageFlags.Ephemeral
        }).catch(() => {});
    } finally {
        busy.delete(ownerId);
    }
}

module.exports = { BUTTON_PREFIX, buildWelcome, buildRulesMessage, ensureRegistered, registerGate, handleButton };
