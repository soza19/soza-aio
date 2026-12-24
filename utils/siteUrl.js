/* Alamat publik website bot (untuk link battle log, privacy policy, dll). Kosong kalau belum diketahui. */
function siteUrl() {
    const raw = process.env.SITE_URL
        || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '')
        || (process.env.RAILWAY_STATIC_URL ? `https://${process.env.RAILWAY_STATIC_URL}` : '');
    return String(raw).trim().replace(/\/+$/, '');
}

const SUPPORT_SERVER_URL = process.env.SUPPORT_SERVER_URL || 'https://discord.gg/VEWFTu95yM';

module.exports = { siteUrl, SUPPORT_SERVER_URL };
