/*
 ██████╗ ██╗      █████╗  ██████╗███████╗██╗   ██╗████████╗
██╔════╝ ██║     ██╔══██╗██╔════╝██╔════╝╚██╗ ██╔╝╚══██╔══╝
██║  ███╗██║     ███████║██║     █████╗   ╚████╔╝    ██║   
██║   ██║██║     ██╔══██║██║     ██╔══╝    ╚██╔╝     ██║   
╚██████╔╝███████╗██║  ██║╚██████╗███████╗   ██║      ██║   
 ╚═════╝ ╚══════╝╚═╝  ╚═╝ ╚═════╝╚══════╝   ╚═╝      ╚═╝   

-------------------------------------
📡 Discord : https://discord.gg/xQF9f9yUEM
🌐 Website : https://glaceyt.com
🎥 YouTube : https://youtube.com/@GlaceYT
✅ Verified | 🧩 Tested | ⚙️ Stable
-------------------------------------
> © 2025 GlaceYT.com | All rights reserved.
*/
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const {
    ContainerBuilder,
    SectionBuilder,
    TextDisplayBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize
} = require('discord.js');

const sayScheduler = require('./sayScheduler');

const userCooldowns = new Map();
const COOLDOWN_TIME = 5000; 

const securityFilters = {
    blockedWords: [
        'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'faggot'
    ],
    

    dangerousPatterns: [
        /@everyone|@here/gi,                         
        /discord\.gg\/[\w-]+/gi,                   
        /https?:\/\/[^\s]+/gi,                      
        /(.)\1{8,}/g,                        
    ]
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('say')
        .setDescription('🗣️ Make the bot say something with basic safety')
        .addStringOption(option =>
            option.setName('message')
                .setDescription('The message you want the bot to say')
                .setRequired(true)
                .setMaxLength(1500))
        .addStringOption(option =>
            option.setName('edit')
                .setDescription('Optional: ID or link of a message sent by the bot to edit instead of posting a new one')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('time')
                .setDescription('Optional: send later (WIB). Examples: 00:00, 24-12-2026 00:00, +30m, +2h')
                .setRequired(false)),

    async execute(interaction) {
        if (!interaction.isChatInputCommand?.()) {
            return await this.sendSlashOnlyMessage(interaction);
        }

       
        const userId = interaction.user.id;
        const now = Date.now();
        const cooldownEnd = userCooldowns.get(userId);

        if (cooldownEnd && now < cooldownEnd) {
            const timeLeft = Math.ceil((cooldownEnd - now) / 1000);
            return await interaction.reply({
                content: `⏱️ Please wait ${timeLeft}s before using say again!`,
                ephemeral: true
            });
        }

        const message = interaction.options.getString('message');

       
        const securityResult = this.checkMessageSafety(message);
        
        if (!securityResult.safe) {
            return await interaction.reply({
                content: `❌ Message blocked: ${securityResult.reason}`,
                ephemeral: true
            });
        }

     
        const editTarget = interaction.options.getString('edit');
        const whenText = interaction.options.getString('time');
        if (editTarget && whenText) {
            return await interaction.reply({ content: '❌ Use either `edit` or `time`, not both.', ephemeral: true });
        }
        if (whenText) {
            const when = sayScheduler.parseWhen(whenText, now);
            if (when.error) return await interaction.reply({ content: `❌ ${when.error}`, ephemeral: true });
            userCooldowns.set(userId, now + COOLDOWN_TIME);
            return await this.scheduleMessage(interaction, message, when.at);
        }

        userCooldowns.set(userId, now + COOLDOWN_TIME);

        if (editTarget) return await this.editMessage(interaction, editTarget, message);

        await interaction.deferReply({ ephemeral: true });

    
        const successContainer = new ContainerBuilder()
            .setAccentColor(0x00ff00)
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(`# ✅ Message Sent!\n## Say Command Success\n\n> Your message has been posted successfully`)
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(`## 📝 **Message Details**\n\n**Content:** "${message.length > 100 ? message.substring(0, 100) + '...' : message}"\n**Length:** ${message.length} characters\n**Author:** ${interaction.user.displayName}\n**Channel:** ${interaction.channel.name}\n\n**Next Usage:** Available in 5 seconds`)
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(`*✅ Posted successfully • ${message.length} chars • All good!*`)
            );

        await interaction.editReply({
            components: [successContainer],
            flags: MessageFlags.IsComponentsV2
        });

    
        await interaction.channel.send({ content: message });
    },

    /** Simpan pesan untuk dikirim nanti ke channel ini (tetap terkirim walau bot restart). */
    async scheduleMessage(interaction, content, at) {
        if (!interaction.guildId || !interaction.channelId) {
            return await interaction.reply({ content: '❌ Scheduled messages can only be used in a server channel.', ephemeral: true });
        }
        const me = interaction.guild?.members?.me;
        const perms = me && interaction.channel?.permissionsFor?.(me);
        if (perms && !perms.has(['ViewChannel', 'SendMessages'])) {
            return await interaction.reply({ content: '❌ I cannot send messages in this channel.', ephemeral: true });
        }
        try {
            await sayScheduler.schedule({ guildId: interaction.guildId, channelId: interaction.channelId, userId: interaction.user.id, content, at });
        } catch (error) {
            console.error('[SAY] Could not save scheduled message:', error.message);
            return await interaction.reply({ content: '❌ Could not save the schedule. Please try again.', ephemeral: true });
        }
        const ts = Math.floor(at / 1000);
        return await interaction.reply({
            content: `⏰ Scheduled for <t:${ts}:F> (<t:${ts}:R>) in <#${interaction.channelId}>.\n> ${content.length > 150 ? content.slice(0, 150) + '...' : content}`,
            ephemeral: true
        });
    },

    /** Ubah pesan bot yang dikirim lewat /say (atau pesan teks biasa milik bot). `target` = ID pesan atau link pesan. */
    async editMessage(interaction, target, content) {
        const fail = (text) => interaction.reply({ content: `❌ ${text}`, ephemeral: true });
        const match = target.trim().match(/^(?:https?:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)|(\d{15,25}))$/);
        if (!match) return await fail('Invalid message. Use the message ID or the "Copy Message Link" link.');

        let channel = interaction.channel;
        const messageId = match[3] || match[4];
        if (match[1]) {
            if (match[1] !== interaction.guildId) return await fail('That message is from another server.');
            channel = interaction.guild.channels.cache.get(match[2]) || await interaction.guild.channels.fetch(match[2]).catch(() => null);
        }
        if (!channel?.isTextBased?.()) return await fail('Channel not found.');

        const target_ = await channel.messages.fetch(messageId).catch(() => null);
        if (!target_) return await fail('Message not found. If you used only the ID, run the command in the same channel as that message.');
        if (target_.author?.id !== interaction.client.user.id) return await fail('I can only edit my own messages.');
        if (target_.flags?.has?.(MessageFlags.IsComponentsV2)) return await fail('That message uses a special layout and cannot be edited with /say.');

        try {
            await target_.edit({ content });
        } catch (error) {
            return await fail(`Could not edit the message: ${error.message}`);
        }
        return await interaction.reply({ content: `✅ Message edited: ${target_.url}`, ephemeral: true });
    },

    checkMessageSafety(message) {
        const lowerMessage = message.toLowerCase();
        
   
        for (const word of securityFilters.blockedWords) {
            if (lowerMessage.includes(word)) {
                return { safe: false, reason: 'Contains inappropriate language' };
            }
        }

   
        for (const pattern of securityFilters.dangerousPatterns) {
            if (pattern.test(message)) {
                return { safe: false, reason: 'Contains mentions, links, or excessive spam' };
            }
        }

   
        if (message.trim().length < 1) {
            return { safe: false, reason: 'Message is empty' };
        }

        if (message.length > 1500) {
            return { safe: false, reason: 'Message too long (max 1500 characters)' };
        }

        return { safe: true };
    },

    async sendSlashOnlyMessage(interaction) {
        const alertContainer = new ContainerBuilder()
            .setAccentColor(0x3498db)
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(`# 🗣️ Say Command\n## Slash Commands Only\n\n> Use /say to make the bot speak!\n> Now with reasonable security filters!`)
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(`## 🛡️ **Simple Safety Features**\n\n**What's Blocked:**\n• Truly inappropriate language\n• @everyone/@here mentions\n• Discord invites and links\n• Excessive caps or spam\n\n**What's Allowed:**\n• Normal conversation (hello, hi, etc.)\n• Friendly messages\n• Questions and comments\n• Emojis and punctuation\n\n**Usage:**\n\`/say message:Hello everyone!\``)
            );

        return await interaction.reply({
            components: [alertContainer],
            flags: MessageFlags.IsComponentsV2
        });
    }
};
/*
 ██████╗ ██╗      █████╗  ██████╗███████╗██╗   ██╗████████╗
██╔════╝ ██║     ██╔══██╗██╔════╝██╔════╝╚██╗ ██╔╝╚══██╔══╝
██║  ███╗██║     ███████║██║     █████╗   ╚████╔╝    ██║   
██║   ██║██║     ██╔══██║██║     ██╔══╝    ╚██╔╝     ██║   
╚██████╔╝███████╗██║  ██║╚██████╗███████╗   ██║      ██║   
 ╚═════╝ ╚══════╝╚═╝  ╚═╝ ╚═════╝╚══════╝   ╚═╝      ╚═╝   

-------------------------------------
📡 Discord : https://discord.gg/xQF9f9yUEM
🌐 Website : https://glaceyt.com
🎥 YouTube : https://youtube.com/@GlaceYT
✅ Verified | 🧩 Tested | ⚙️ Stable
-------------------------------------
> © 2025 GlaceYT.com | All rights reserved.
*/