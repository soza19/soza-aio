// Catatan memori berkala di log Railway: dari sini kelihatan apa yang membesar
// (heap JS, memori native seperti gambar canvas, atau cache discord.js).
const MB = (bytes) => `${(bytes / 1048576).toFixed(0)}MB`;
const INTERVAL_MS = 10 * 60 * 1000;
const { monitorEventLoopDelay } = require('perf_hooks');
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();

// Jumlah timer/koneksi/pekerjaan yang masih hidup per jenis. Kalau "Timeout" terus naik, ada timer yang menumpuk.
function resources() {
    try {
        const count = {};
        for (const name of process.getActiveResourcesInfo()) count[name] = (count[name] || 0) + 1;
        return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}=${v}`).join(' ');
    } catch { return 'n/a'; }
}

function snapshot(client) {
    const m = process.memoryUsage();
    let members = 0;
    let presences = 0;
    for (const guild of client.guilds.cache.values()) {
        members += guild.members.cache.size;
        presences += guild.presences.cache.size;
    }
    let messages = 0;
    for (const channel of client.channels.cache.values()) messages += channel.messages?.cache?.size || 0;
    return `[ MEMORY ] rss=${MB(m.rss)} heapUsed=${MB(m.heapUsed)} heapTotal=${MB(m.heapTotal)} external=${MB(m.external)} `
        + `arrayBuffers=${MB(m.arrayBuffers)} | guilds=${client.guilds.cache.size} users=${client.users.cache.size} `
        + `members=${members} presences=${presences} channels=${client.channels.cache.size} messages=${messages}`
        + ` | loopLagMax=${(loop.max / 1e6).toFixed(0)}ms loopLagP99=${(loop.percentile(99) / 1e6).toFixed(0)}ms | active: ${resources()}`;
}

function start(client) {
    const log = () => { try { console.log(snapshot(client)); loop.reset(); } catch (error) { console.error('[ MEMORY ] log failed:', error.message); } };
    log();
    setInterval(log, INTERVAL_MS).unref();
}

module.exports = { start, snapshot };
