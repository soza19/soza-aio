const mongoose = require('mongoose');

// Lagu populer per server (untuk "Recommended for you" di Activity). Kunci = guildId + uri.
const schema = new mongoose.Schema(
    {
        guildId: { type: String, required: true, index: true },
        uri: { type: String, required: true },
        title: String,
        author: String,
        artwork: String,
        length: Number,
        plays: { type: Number, default: 0 }
    },
    { timestamps: true }
);
schema.index({ guildId: 1, uri: 1 }, { unique: true });
schema.index({ guildId: 1, plays: -1 });

module.exports = mongoose.models.ActivityGuildTrack || mongoose.model('ActivityGuildTrack', schema);
