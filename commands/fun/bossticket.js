const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { isSpecialGuild } = require('../../utils/specialGuild');
const bossService = require('../../funeconomy/boss/bossService');

module.exports = {
    category: 'fun',
    registerGuildOnly: true,
    data: new SlashCommandBuilder()
        .setName('bossticket')
        .setDescription('Refill a user\'s boss tickets to full (bot creator only)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addUserOption(option => option
            .setName('user')
            .setDescription('User whose boss tickets are refilled')
            .setRequired(true)),

    async execute(interaction) {
        const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        const ownerId = process.env.DISCORD_USER_ID;
        if (!ownerId || !/^\d{17,20}$/.test(ownerId)) {
            return reply('This command is disabled. Set DISCORD_USER_ID to the bot creator’s Discord user ID.');
        }
        if (interaction.user.id !== ownerId) return reply('Only the configured bot creator can use this command.');
        if (!isSpecialGuild(interaction.guild?.id)) return reply('This command can only be used in the special server.');

        const target = interaction.options.getUser('user');
        const max = bossService.CONFIG.TICKETS_PER_DAY;
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        try {
            const added = await bossService.refillTickets(target.id);
            return interaction.editReply({
                content: added > 0
                    ? `Refilled **${added}** boss ticket${added === 1 ? '' : 's'} for **${target.username}**. They now have **${max}/${max}**.`
                    : `**${target.username}** already has **${max}/${max}** boss tickets.`
            });
        } catch (error) {
            console.error('[FUNECONOMY] bossticket refill failed:', error);
            return interaction.editReply({ content: 'Boss tickets could not be refilled. Please try again later.' });
        }
    }
};
