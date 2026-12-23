const mongoose = require('mongoose');

// Pesan /say yang dijadwalkan. Disimpan di database supaya tetap terkirim walau bot restart (mis. saat redeploy).
const scheduledSaySchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    userId: { type: String, required: true },
    content: { type: String, required: true },
    sendAt: { type: Date, required: true, index: true },
    status: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'missed'], default: 'pending', index: true },
    error: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.models.ScheduledSay || mongoose.model('ScheduledSay', scheduledSaySchema);
