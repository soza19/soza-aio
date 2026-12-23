const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

// Model palsu supaya tes tidak butuh MongoDB.
const jobs = [];
const fakeModel = {
    async findOneAndUpdate(filter) {
        const job = jobs.find((j) => j.status === filter.status && j.sendAt <= filter.sendAt.$lte);
        if (!job) return null;
        job.status = 'sending';
        return job;
    },
    async updateOne(filter, update) {
        const job = jobs.find((j) => j._id === filter._id);
        Object.assign(job, update.$set);
    },
    async create(doc) { const job = { _id: jobs.length + 1, status: 'pending', ...doc }; jobs.push(job); return job; }
};
const modelPath = require.resolve('../models/scheduledSay');
require.cache[modelPath] = { id: modelPath, filename: modelPath, loaded: true, exports: fakeModel };
const { parseWhen, schedule, sweep } = require('../utils/sayScheduler');

const NOW = Date.UTC(2026, 11, 23, 0, 33); // 23 Des 2026 07:33 WIB
const MIDNIGHT = Date.UTC(2026, 11, 23, 17, 0); // 24 Des 2026 00:00 WIB

test('parseWhen reads WIB times and relative times', () => {
    assert.equal(parseWhen('00:00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('0.00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('24-12-2026 00:00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('24/12/2026 00:00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('24/12 00:00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('2026-12-24 00:00', NOW).at, MIDNIGHT);
    assert.equal(parseWhen('+30m', NOW).at, NOW + 30 * 60000);
    assert.equal(parseWhen('+1h30m', NOW).at, NOW + 90 * 60000);
    assert.equal(parseWhen('+1d', NOW).at, NOW + 86400000);
    // 07:00 WIB sudah lewat hari ini -> besok
    assert.equal(parseWhen('07:00', NOW).at, Date.UTC(2026, 11, 24, 0, 0));
});

test('parseWhen rejects bad input', () => {
    for (const bad of ['', 'abc', '25:00', '31-02-2026 10:00', '22-12-2026 10:00', '+0m', '+', '10-13-2026 10:00', '01-02-2027 10:00']) {
        assert.ok(parseWhen(bad, NOW).error, `should reject "${bad}"`);
    }
});

test('sweep sends due messages once, fails and misses are recorded', async () => {
    const sent = [], dms = [];
    const channel = { isTextBased: () => true, send: async (m) => { sent.push(m.content); } };
    const client = {
        channels: { cache: new Map([['c1', channel]]), fetch: async () => null },
        users: { fetch: async () => ({ send: async (t) => { dms.push(t); } }) }
    };
    await schedule({ guildId: 'g', channelId: 'c1', userId: 'u', content: 'due now', at: NOW - 1000 });
    await schedule({ guildId: 'g', channelId: 'c1', userId: 'u', content: 'later', at: NOW + 60000 });
    await schedule({ guildId: 'g', channelId: 'nope', userId: 'u', content: 'bad channel', at: NOW - 500 });
    await schedule({ guildId: 'g', channelId: 'c1', userId: 'u', content: 'too late', at: NOW - 13 * 3600 * 1000 });

    assert.equal(await sweep(client, NOW), 1);
    assert.deepEqual(sent, ['due now']);
    assert.equal(jobs.find((j) => j.content === 'due now').status, 'sent');
    assert.equal(jobs.find((j) => j.content === 'later').status, 'pending');
    assert.equal(jobs.find((j) => j.content === 'bad channel').status, 'failed');
    assert.equal(jobs.find((j) => j.content === 'too late').status, 'missed');
    assert.equal(dms.length, 2);
    assert.equal(await sweep(client, NOW), 0); // tidak terkirim dua kali
    assert.equal(await sweep(client, NOW + 61000), 1);
    assert.deepEqual(sent, ['due now', 'later']);
});
