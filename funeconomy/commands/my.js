const cfg = require('../config');
const cooldown = require('../cooldown');
const { send, errorLine, displayName, onCooldown } = require('../utils');
const leaderboard = require('../leaderboardView');
const top = require('../topCategories');

// Sama seperti srank, bedanya setelah memilih kategori langsung dibuka halaman posisi kita (seperti tombol My Rank).
// Contoh: smy | smy global | smy cash | smy level global
module.exports = {
    name: 'my',
    aliases: ['me'],
    async execute(message, args, client) {
        const name = displayName(message);
        const scope = 'global'; // seperti OwO: selalu global, tidak ada per server
        let category = null;
        for (const raw of args) {
            const token = raw.toLowerCase();
            if (token === 'global' || token === 'g') continue;
            if (top.resolveCategory(token)) category = top.resolveCategory(token);
            else return send(message, errorLine(name, `wrong arguments! Usage: \`${cfg.PREFIX}my [category]\``));
        }
        if (onCooldown(message, 'my')) return;

        cooldown.start('my', message.author.id);
        return leaderboard.send(message, client, scope, category, true);
    }
};
