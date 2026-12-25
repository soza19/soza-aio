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

    /* Gambar battle per turn (sama dengan gambar battle di Discord). /battle-log/img/<uuid>/<turn>.png */
    const IMG_CACHE = new Map();
    app.get('/battle-log/img/:uuid/:turn.png', async (req, res) => {
        try {
            const turn = Number(req.params.turn);
            if (!UUID.test(req.params.uuid) || !Number.isInteger(turn) || turn < 0) return res.status(404).end();
            const key = `${req.params.uuid}/${turn}`;
            let png = IMG_CACHE.get(key);
            if (!png) {
                const doc = await require('../models/funeconomy/battleLog').findOne({ uuid: req.params.uuid }).select('data').lean();
                const d = doc?.data;
                if (!d || !d.turns?.[turn]) return res.status(404).end();
                const dec = (animals, states) => animals.map((a, i) => {
                    const st = states[i] || [0, 0, []];
                    const stat = (k, text) => ({ icon: d.st?.[k] || '', text: String(text) });
                    return {
                        icon: a.uni || a.emoji || '❔', name: a.name, lvl: a.lvl,
                        hp: Math.max(0, Math.ceil(st[0])), hpMax: a.hp, wp: Math.max(0, Math.ceil(st[1])), wpMax: a.wp,
                        weaponIcon: a.weapon ? (a.weapon.raw || a.weapon.emoji || null) : null,
                        stats: [stat('str', a.str), stat('mag', a.mag), stat('pr', a.pr), stat('mr', a.mr)],
                        buffIcons: st[2] || []
                    };
                });
                const t = d.turns[turn];
                png = await require('../funeconomy/battle/battleImage').renderDescribed(dec(d.player.animals, t.player), dec(d.enemy.animals, t.enemy));
                if (IMG_CACHE.size >= 60) IMG_CACHE.delete(IMG_CACHE.keys().next().value);
                IMG_CACHE.set(key, png);
            }
            res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
            res.send(png);
        } catch (error) {
            console.error('[SITE] battle image failed:', error.message);
            res.status(500).end();
        }
    });

    // Tombol "Invite": link undangan bot. Bisa diganti lewat variabel INVITE_URL di Railway.
    const INVITE = process.env.INVITE_URL
        || 'https://discord.com/oauth2/authorize?client_id=1044509756649373696&permissions=8&integration_type=0&scope=bot';
    app.get('/invite', (req, res) => res.redirect(INVITE));
}

module.exports = { mount };
