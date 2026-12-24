/*
 * Website bot: halaman utama, privacy policy, terms of service, dan battle log (/battle-log?uuid=...).
 * File halaman ada di handlers/site/. Dipasang dari main.js setelah Discord client siap dibuat.
 */
const path = require('path');
const express = require('express');

const DIR = path.join(__dirname, 'site');
const UUID = /^[A-Za-z0-9-]{8,64}$/;

function mount(app) {
    const send = (name) => (req, res) => res.sendFile(path.join(DIR, name));
    app.use('/site', express.static(DIR, { index: false, maxAge: '5m' }));
    app.get(['/privacy-policy', '/privacy'], send('privacy.html'));
    app.get(['/terms-of-service', '/terms'], send('terms.html'));
    app.get('/battle-log', send('battle-log.html'));

    app.get('/battle-log/data/:uuid', async (req, res) => {
        try {
            if (!UUID.test(req.params.uuid)) return res.status(404).json({ error: 'not found' });
            const doc = await require('../models/funeconomy/battleLog').findOne({ uuid: req.params.uuid }).select('data').lean();
            if (!doc) return res.status(404).json({ error: 'not found' });
            res.set('Cache-Control', 'public, max-age=300');
            res.json(doc.data);
        } catch (error) {
            console.error('[SITE] battle log failed:', error.message);
            res.status(500).json({ error: 'failed' });
        }
    });

    // Tombol "Invite": link undangan bot. Bisa diganti lewat variabel INVITE_URL di Railway.
    const INVITE = process.env.INVITE_URL
        || 'https://discord.com/oauth2/authorize?client_id=1044509756649373696&permissions=8&integration_type=0&scope=bot';
    app.get('/invite', (req, res) => res.redirect(INVITE));
}

module.exports = { mount };
