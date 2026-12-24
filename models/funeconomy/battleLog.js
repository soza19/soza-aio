const mongoose = require('mongoose');

// Catatan battle untuk halaman web /battle-log. Dihapus otomatis setelah 30 hari.
const schema = new mongoose.Schema({
    uuid: { type: String, required: true, unique: true },
    kind: { type: String, default: 'boss' },
    userId: { type: String, default: null },
    guildId: { type: String, default: null },
    bossId: { type: String, default: null },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }
});

module.exports = mongoose.models.FunBattleLog || mongoose.model('FunBattleLog', schema);
