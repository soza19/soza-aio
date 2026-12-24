// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0 (https://github.com/ChristopherBThai/Discord-OwO-Bot)
const emojis = require('../customEmoji');
const cfg = require('../config');
const cooldown = require('../cooldown');
const teamUtil = require('../battle/teamUtil');
const settingsDb = require('../battle/settingsDb');
const BattleEvent = require('../battle/battleEvent');
const friend = require('../battle/battleFriend');
const { displayBattle } = require('../battle/battleDisplay');
const battleLog = require('../battle/battleLog');
const { displayName, send, onCooldown } = require('../utils');
const { fail, userName, resolveUser, isUserToken } = require('../battle/commandUtil');
const { trackFor } = require('../quests/questTrack');

// Satu battle per user pada satu waktu
const running = new Set();

// Peluang lawan sb adalah tim milik pemain lain (bukan tim acak dari bot)
const REAL_OPPONENT_CHANCE = 0.25;

module.exports = {
    name: 'battle',
    aliases: ['b', 'fight'],
    async execute(message, args, client) {
        const userId = message.author.id;
        const name = displayName(message);

        // Battle teman: sbattle @user [flags]
        if (args[0] && isUserToken(args[0])) {
            const opponent = await resolveUser(message, args[0], client);
            if (!opponent) return fail(message, 'That is not a valid id!', 3000);
            if (onCooldown(message, 'battle')) return;
            const error = await friend.challenge(message, opponent, args.slice(1).filter((a, i, all) => !/^\d+$/.test(a) || /^(lvl|level)[=:]?$/i.test(all[i - 1] ?? '')));
            if (error) return fail(message, error, 4000);
            cooldown.start('battle', userId);
            return;
        }

        if (running.has(userId)) return;
        running.add(userId);
        try {
            // Tim pemain, pengaturan, dan (25% kali) lawan pemain lain dibaca bersamaan, bukan satu per satu.
            const wantReal = Math.random() < REAL_OPPONENT_CHANCE;
            const realPromise = wantReal
                ? teamUtil.pickRealOpponent(userId).then(async (real) => {
                    if (!real) return null;
                    const opponent = client.users.cache.get(real.userId) || await client.users.fetch(real.userId).catch(() => null);
                    return opponent ? { real, opponent } : null;
                }).catch(() => null)
                : Promise.resolve(null);
            const [player, setting, realPick] = await Promise.all([
                teamUtil.getBattleTeam(userId),
                settingsDb.getBattleSetting(userId),
                realPromise
            ]);
            if (!player) return fail(message, `Create a team with the command \`${cfg.PREFIX}team add {animal}\``, 5000);
            if (onCooldown(message, 'battle')) return;

            let enemy = null;
            let enemyName = 'Enemy';
            if (realPick) {
                enemy = realPick.real.team;
                enemyName = userName(message.guild, realPick.opponent);
                if (!enemy.name) enemy.name = `${enemyName}'s team`;
            }
            if (!enemy) enemy = teamUtil.generateEnemyTeam(player);
            const event = new BattleEvent({ playerName: name, enemyName });
            event.init(player, enemy);
            const initial = battleLog.begin(event);
            event.simulateBattle();
            if (setting.showLogs) event.logUrl = await battleLog.saveLink(event, initial, { userId, guildId: message.guild?.id, playerTeam: `${name}'s Team`, enemyTeam: enemy.name || 'Enemy Team', title: 'Battle' });
            cooldown.start('battle', userId);
            // Hadiah (XP/streak/crate) ditulis ke database sambil pesan battle dikirim.
            // pXP dihitung sinkron di awal distributeRewards, jadi tampilan sudah lengkap.
            const rewards = event.distributeRewards({ userId });
            rewards.catch(() => {});
            trackFor(message, 'battle');

            await displayBattle(event, setting, (embed, files) => message.channel.send({ embeds: [embed], files, allowedMentions: { parse: [] } }),
                { title: `${userName(message.guild, message.author)} goes into battle!`, iconURL: message.author.displayAvatarURL?.({ extension: 'png', size: 64 }) });

            // Boss muncul sendiri kalau sering battle (peluang kecil tiap battle)
            if (message.guild) require('../boss/bossView').announce(message.channel, message.guild.id).catch((error) => console.error('[BOSS] announce failed:', error.message));

            const { crate } = await rewards;
            if (crate?.found) trackFor(message, 'crate');
            if (crate?.found) {
                const h = Math.floor(crate.resetsIn / 3600000);
                const m = Math.floor((crate.resetsIn % 3600000) / 60000);
                const s = Math.floor((crate.resetsIn % 60000) / 1000);
                await send(message, `${emojis.crate()} | **${name}**, You found a **weapon crate**! \`[${crate.count}/3] RESETS IN: ${h}H ${m}M ${s}S\``);
            }
        } finally {
            running.delete(userId);
        }
    }
};
