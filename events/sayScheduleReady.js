const sayScheduler = require('../utils/sayScheduler');

// Mengirim pesan /say yang dijadwalkan (opsi `time`). Dimuat otomatis oleh handlers/events.js.
module.exports = {
    name: 'clientReady',
    once: true,
    async execute(client) {
        sayScheduler.start(client);
    }
};
