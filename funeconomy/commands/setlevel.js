const cfg = require('../config');
const Animal = require('../../models/funeconomy/animal');
const animalUtil = require('../battle/animalUtil');
const { isBotOwner } = require('../../utils/botOwnerOnly');
const { isSpecialGuild } = require('../../utils/specialGuild');
const { fail, reply, animalFromToken } = require('../battle/commandUtil');

const MAX_LEVEL = 1000;

// ssetlevel <animal> <level>  -> set level hewan milik sendiri (XP diset ke awal level tersebut).
// Hanya pemilik bot (DISCORD_USER_ID) dan hanya di server DISCORD_GUILD_ID; selain itu diam saja.
module.exports = {
    name: 'setlevel',
    aliases: [],
    async execute(message, args) {
        if (!isBotOwner(message) || !isSpecialGuild(message.guild?.id)) return;
        if (args.length < 2 || !/^\d+$/.test(args[1])) {
            return fail(message, `The correct command is \`${cfg.PREFIX}setlevel [animal] [level]\`!`);
        }
        const animal = animalFromToken(args[0]);
        if (!animal) return fail(message, "I couldn't find that animal! D:");
        const level = parseInt(args[1], 10);
        if (level < 1 || level > MAX_LEVEL) return fail(message, `The level must be between 1 and ${MAX_LEVEL}!`, 4000);

        const xp = animalUtil.xpForLevel(level);
        const result = await Animal.updateOne({ userId: message.author.id, name: animal.key }, { $set: { xp } });
        if (!result.matchedCount) return fail(message, 'you do not own this pet!', 3000);
        return reply(message, '🌱', `**${animal.uni}** is now level **${level}**!`);
    }
};
