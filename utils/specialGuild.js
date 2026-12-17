// Server khusus: ID-nya sama dengan variabel DISCORD_GUILD_ID (atau GUILD_ID, sama seperti pendaftaran command).
function isSpecialGuild(guildId) {
    const target = String(process.env.DISCORD_GUILD_ID || process.env.GUILD_ID || '').trim();
    return !!target && String(guildId) === target;
}

module.exports = { isSpecialGuild };
