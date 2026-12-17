const cfg = require('../config');
const eventDropLog = require('../eventDropLog');
const { activeEvent, themeOf } = require('../eventAnnounce');
const { DAILY_LIMIT } = require('../eventReward');
const { EVENTS } = require('../zoo/data');
const { send } = require('../utils');

const EMBED_COLOR = 0x7ab8f5;

// sev drop -> daftar hadiah event yang sudah didapat (hari ini dan selama event). Hanya saat event aktif.
module.exports = {
    name: 'ev',
    aliases: ['event'],
    async execute(message, args) {
        if (args[0]?.toLowerCase() !== 'drop') {
            return send(message, `⚠️ | Use \`${cfg.PREFIX}ev drop\` to see your event drops!`);
        }
        const now = Date.now();
        const active = activeEvent(now);
        // Hanya berlaku selama event aktif
        if (!active) return send(message, '🎉 | There is no event right now!');
        const doc = await eventDropLog.get(message.author.id, active.name);

        const name = active.name;
        const year = EVENTS[name]?.start?.[0] ?? new Date(now).getFullYear();
        return message.channel.send({
            embeds: [{
                author: {
                    name: `${message.author.username}'s event drops for ${themeOf(name).name} ${year}`,
                    icon_url: message.author.displayAvatarURL?.({ extension: 'png', size: 64 })
                },
                description: eventDropLog.describe(doc, { limit: DAILY_LIMIT, now }),
                color: EMBED_COLOR
            }],
            allowedMentions: { parse: [] }
        });
    }
};
