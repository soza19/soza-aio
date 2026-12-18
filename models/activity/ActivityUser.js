const mongoose = require('mongoose');

// Data pribadi untuk Activity musik: Liked, History, dan Playlist. Lagu disimpan ringkas (judul, artis, uri, gambar, durasi).
const trackShape = { title: String, author: String, uri: String, artwork: String, length: Number };

const activityUserSchema = new mongoose.Schema(
    {
        userId: { type: String, required: true, unique: true, index: true },
        liked: { type: [trackShape], default: [] },
        history: { type: [{ ...trackShape, at: Number }], default: [] },
        playlists: {
            type: [{ id: String, name: String, tracks: { type: [trackShape], default: [] } }],
            default: []
        }
    },
    { timestamps: true, minimize: false }
);

module.exports = mongoose.models.ActivityUser || mongoose.model('ActivityUser', activityUserSchema);
