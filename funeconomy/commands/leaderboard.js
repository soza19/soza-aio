const cfg = require('../config');
const cooldown = require('../cooldown');
const { send, errorLine, displayName, onCooldown } = require('../utils');
const leaderboard = require('../leaderboardView');
const top = require('../topCategories');

// Leaderboard ala OwO (menu kategori). Contoh: srank | srank global | srank cash | srank level global
module.exports = {
    name: 'leaderboard',
    aliases: ['rank', 'ranking'],
    async execute(message, args, client) {
        const name = displayName(message);
        const scope = 'global'; // seperti OwO: selalu global, tidak ada per server
        let category = null;
        for (const raw of args) {
            const token = raw.toLowerCase();
            if (token === 'global' || token === 'g') continue;
            if (top.resolveCategory(token)) category = top.resolveCategory(token);
            else return send(message, errorLine(name, `wrong arguments! Usage: \`${cfg.PREFIX}rank [category]\``));
        }
        if (onCooldown(message, 'lb')) return;

        cooldown.start('lb', message.author.id);
        return leaderboard.send(message, client, scope, category);
    }
};
