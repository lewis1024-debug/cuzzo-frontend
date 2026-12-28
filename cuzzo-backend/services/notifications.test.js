import assert from 'node:assert/strict';
import test from 'node:test';
import cron from 'node-cron';
import User from '../models/User.js';
import Match from '../models/Match.js';
import EmailPreference from '../models/EmailPreference.js';
import EmailQueue from '../models/EmailQueue.js';
import EmailLog from '../models/EmailLog.js';
import EmailWorkerLease from '../models/EmailWorkerLease.js';
import { calculateVibeScore } from '../utils/vibeScore.js';
import { createEmailContent } from './emailService.js';
import { queueNotification, processPendingEmails, queueDailyJoinerDigests, areNearby } from './notificationQueue.js';
import { getEmailPreference } from './emailPreferences.js';
import { startEmailWorker } from '../jobs/emailWorker.js';
import AppSettings from '../models/AppSettings.js';
import { getFrontendUrl } from '../config.js';

const userId = '507f1f77bcf86cd799439011';
const senderId = '507f1f77bcf86cd799439012';
let appSettings;

test.beforeEach((t) => {
  appSettings = null;
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => appSettings }));
});

test('global email notification pause prevents new jobs and leaves pending jobs untouched', async (t) => {
  appSettings = { notificationsEnabled: false };
  t.mock.method(User, 'findById', () => assert.fail('User should not be queried while notifications are paused'));
  t.mock.method(EmailQueue, 'findOneAndUpdate', () => assert.fail('Pending jobs should not be claimed while paused'));
  assert.equal((await queueNotification('NEW_MESSAGE', userId, { senderId })).status, 'disabled');
  await processPendingEmails(['NEW_MESSAGE']);
});

test('scheduled jobs return their running promise so overlap protection can wait', async (t) => {
  const callbacks = [];
  let release;
  let startupFinished;
  const startup = new Promise((resolve) => { startupFinished = resolve; });
  let userQueries = 0;
  t.mock.method(cron, 'schedule', (_expression, callback) => {
    callbacks.push(callback);
    return { stop() {} };
  });
  t.mock.method(User, 'updateMany', () => new Promise((resolve) => { release = resolve; }));
  t.mock.method(User, 'find', () => ({ select: () => ({ lean: () => {
    userQueries += 1;
    return userQueries === 1 ? Promise.resolve([]) : { cursor: () => (async function* () {})() };
  } }) }));
  t.mock.method(EmailQueue, 'findOneAndUpdate', async () => null);
  t.mock.method(EmailWorkerLease, 'findOneAndUpdate', async () => { startupFinished(); return null; });
  const stop = startEmailWorker();
  const running = callbacks[0]();
  assert.ok(running instanceof Promise);
  await Promise.resolve();
  release();
  await running;
  await startup;
  stop();
});

test('vibe score follows weighted interests, location, age and activity, including no-interest scaling', () => {
  const now = new Date('2026-01-02T12:00:00Z');
  const first = { interests: ['Music', 'Sports'], country: 'Nigeria', location: 'Lagos', state: 'Lagos', age: 25, lastSeenAt: now };
  const second = { interests: ['music', 'Art'], country: 'Nigeria', location: 'Lagos', state: 'Lagos', age: 27, lastSeenAt: now };
  assert.equal(calculateVibeScore(first, second, now), 73);
  assert.equal(calculateVibeScore({ ...first, interests: [] }, { ...second, interests: [] }, now), 99);
  assert.equal(calculateVibeScore({ ...first, interests: [] }, { ...second, interests: [], location: 'Ikeja', age: 31, lastSeenAt: null }, now), 42);
  assert.equal(calculateVibeScore({ age: null }, { age: null }, now), 0);
  assert.equal(areNearby(first, second), true);
  assert.equal(areNearby(first, { ...second, country: 'Ghana' }), false);
  assert.equal(areNearby({ locationCoordinates: { latitude: 6.5, longitude: 3.3 } }, { locationCoordinates: { latitude: 6.51, longitude: 3.31 } }), true);
});

test('email templates include correct deep links, unsubscribe and safe preview escaping', (t) => {
  const previous = { FRONTEND_URL: process.env.FRONTEND_URL, JWT_SECRET: process.env.JWT_SECRET };
  process.env.FRONTEND_URL = 'https://cuzzo.example';
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const data = { senderName: '<Alex>', senderId, previewText: '<script>' + 'x'.repeat(100), matchScore: 100 };
  const message = createEmailContent('NEW_MESSAGE', data, userId);
  assert.match(message.subject, /<Alex>/);
  assert.match(message.html, /&lt;script&gt;/);
  assert.doesNotMatch(message.html, /<script>/);
  assert.ok(message.text.includes(data.previewText.slice(0, 60)));
  assert.ok(!message.text.includes(data.previewText));
  assert.match(message.html, new RegExp(`/chat/${senderId}`));
  assert.match(message.html, /settings\/notifications/);
  assert.match(message.text, /Unsubscribe: https:\/\/cuzzo\.example\/settings\/notifications/);
  const match = createEmailContent('VIBE_MATCH', data, userId);
  assert.match(match.subject, /99% vibe match/);
  assert.match(match.html, new RegExp(`/profile/${senderId}`));
  const profile = createEmailContent('PROFILE_VIEW', { viewerCount: 3, viewers: [{ id: senderId, name: '<Alex>' }] }, userId);
  assert.match(profile.subject, /3 people/);
  assert.ok(profile.text.includes(`https://cuzzo.example/login?next=/profile&userId=${senderId}`));
  assert.match(profile.html, /&lt;Alex&gt;/);
  const digest = createEmailContent('NEW_JOINER_DIGEST', { newUserCount: 3 }, userId);
  assert.match(digest.html, /\/discover/);
  for (const email of [message, match, profile, digest]) {
    assert.match(email.html, /<img src="https:\/\/www\.cuzzo\.com\.ng\/cuzzo-logo\.png" alt="Cuzzo" width="32" height="32"/);
    assert.match(email.html, /Find your vibe\. Find your people\./);
    assert.match(email.html, /Found this in Spam\?[\s\S]*<b>Not Spam<\/b>[\s\S]*<b>Move to Inbox<\/b>[\s\S]*© 2026 Cuzzo/);
    assert.match(email.html, /Manage Preferences[\s\S]*Unsubscribe/);
  }
});

test('frontend URL uses configured precedence and rejects invalid schemes', (t) => {
  const previous = { FRONTEND_URL: process.env.FRONTEND_URL, APP_URL: process.env.APP_URL };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  delete process.env.FRONTEND_URL;
  delete process.env.APP_URL;
  assert.equal(getFrontendUrl(), 'https://www.cuzzo.com.ng');
  process.env.APP_URL = 'https://app.example/';
  assert.equal(getFrontendUrl(), 'https://app.example');
  process.env.FRONTEND_URL = 'https://frontend.example/';
  assert.equal(getFrontendUrl(), 'https://frontend.example');
  process.env.FRONTEND_URL = 'ftp://frontend.example';
  assert.throws(() => getFrontendUrl(), /HTTP or HTTPS/);
});

test('queue skips online recipients, respects opt-outs, enforces cooldown and stores only preview', async (t) => {
  const now = new Date('2026-01-02T12:00:00Z');
  let user = { email: 'recipient@example.test', isVerified: true, isOnline: true };
  let preference = { newMessage: true, profileView: true };
  let claimed = true;
  const writes = [];
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => user }) }));
  t.mock.method(EmailPreference, 'findOne', async () => preference);
  t.mock.method(EmailPreference, 'findOneAndUpdate', async () => claimed ? preference : null);
  t.mock.method(EmailQueue, 'exists', async () => false);
  t.mock.method(EmailQueue, 'updateOne', async (filter, update, options) => { writes.push({ filter, update, options }); });
  assert.equal((await queueNotification('NEW_MESSAGE', userId, { senderId, eventId: 'message-1' }, now)).status, 'online');
  assert.equal(writes.length, 0);
  user = { ...user, isOnline: false };
  preference = { ...preference, newMessage: false };
  assert.equal((await queueNotification('NEW_MESSAGE', userId, { senderId, eventId: 'message-2' }, now)).status, 'skipped');
  assert.equal(writes.at(-1).update.$setOnInsert.status, 'skipped');
  preference = { ...preference, newMessage: true };
  claimed = false;
  assert.equal((await queueNotification('NEW_MESSAGE', userId, { senderId, eventId: 'message-3' }, now)).status, 'skipped');
  claimed = true;
  await queueNotification('NEW_MESSAGE', userId, { senderId, eventId: 'message-4', previewText: 'x'.repeat(100) }, now);
  assert.equal(writes.at(-1).update.$setOnInsert.data.previewText.length, 60);
  await queueNotification('PROFILE_VIEW', userId, { senderId }, now);
  const view = writes.at(-1);
  assert.equal(view.update.$addToSet['data.viewerIds'], senderId);
  assert.equal(view.update.$setOnInsert.sendAt.toISOString(), '2026-01-02T17:00:00.000Z');
  user = { ...user, isVerified: false };
  assert.equal((await queueNotification('NEW_MESSAGE', userId, { senderId, eventId: 'message-5' }, now)).status, 'skipped');
});

test('existing global email opt-outs become four disabled preferences', async (t) => {
  t.mock.method(EmailPreference, 'findOne', async () => null);
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ preferences: { emailNotifications: false } }) }) }));
  let inserted;
  t.mock.method(EmailPreference, 'findOneAndUpdate', async (_filter, update) => { inserted = update.$setOnInsert; return inserted; });
  const preference = await getEmailPreference(userId);
  assert.deepEqual([preference.newMessage, preference.vibeMatch, preference.profileView, preference.newJoiner], [false, false, false, false]);
});

test('daily digest counts only visible, unblocked people in the same city or within 50 km', async (t) => {
  const now = new Date('2026-01-02T08:00:00Z');
  const recipient = { _id: userId, country: 'Nigeria', location: 'Lagos', isVerified: true, blockedUsers: [] };
  const newcomers = [
    { _id: senderId, country: 'Nigeria', location: 'Lagos', isVerified: true, blockedUsers: [] },
    { _id: '507f1f77bcf86cd799439013', country: 'Nigeria', location: 'Lagos', isVerified: true, profilePrivacy: { incognito: true }, blockedUsers: [] },
    { _id: '507f1f77bcf86cd799439014', country: 'Ghana', location: 'Lagos', isVerified: true, blockedUsers: [] }
  ];
  let queries = 0;
  t.mock.method(User, 'find', () => ({ select: () => ({ lean: () => {
    queries += 1;
    return queries === 1 ? Promise.resolve(newcomers) : { cursor: () => (async function* () { yield recipient; })() };
  } }) }));
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ ...recipient, email: 'recipient@example.test' }) }) }));
  t.mock.method(EmailPreference, 'findOne', async () => ({ newJoiner: true }));
  let queued;
  t.mock.method(EmailQueue, 'updateOne', async (_filter, update) => { queued = update.$setOnInsert; });
  await queueDailyJoinerDigests(now);
  assert.equal(queued.type, 'NEW_JOINER_DIGEST');
  assert.equal(queued.data.newUserCount, 1);
});

test('worker sends through Resend, logs success, and fails after three attempts', async (t) => {
  const previous = { FRONTEND_URL: process.env.FRONTEND_URL, JWT_SECRET: process.env.JWT_SECRET, RESEND_API_KEY: process.env.RESEND_API_KEY, FROM_EMAIL: process.env.FROM_EMAIL };
  Object.assign(process.env, { FRONTEND_URL: 'https://cuzzo.example', JWT_SECRET: 'test-secret', RESEND_API_KEY: 'test-key', FROM_EMAIL: 'sender@example.test' });
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  let job = { _id: '507f1f77bcf86cd799439013', userId, type: 'NEW_MESSAGE', data: { senderId, previewText: 'Hello!' }, attempts: 0 };
  let shouldFail = false;
  const changes = [];
  const logs = [];
  let request;
  t.mock.method(EmailQueue, 'findOneAndUpdate', async () => { const result = job; job = null; return result; });
  t.mock.method(EmailQueue, 'updateMany', async (_filter, update) => { changes.push(update); });
  t.mock.method(User, 'findById', (id) => ({ select: () => ({ lean: async () => String(id) === userId
    ? { _id: userId, email: 'recipient@example.test', isVerified: true, blockedUsers: [] }
    : { _id: senderId, name: 'Alex', blockedUsers: [] } }) }));
  t.mock.method(EmailPreference, 'findOne', async () => ({ newMessage: true }));
  t.mock.method(EmailPreference, 'findOneAndUpdate', async () => ({ newMessage: true }));
  t.mock.method(Match, 'exists', async () => true);
  t.mock.method(EmailLog, 'findOne', () => ({ sort: () => ({ lean: async () => null }) }));
  t.mock.method(EmailLog, 'create', async (data) => { logs.push(data); });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify(shouldFail ? { message: 'delivery failed', name: 'rate_limit_exceeded' } : { id: 'resend-1' }), { status: shouldFail ? 429 : 200 });
  });
  t.mock.method(console, 'error', () => {});
  await processPendingEmails(['NEW_MESSAGE']);
  assert.equal(changes.at(-1).$set.status, 'sent');
  assert.equal(logs.at(-1).resendId, 'resend-1');
  assert.match(JSON.parse(request.options.body).subject, /Alex/);
  job = { _id: '507f1f77bcf86cd799439014', userId, type: 'NEW_MESSAGE', data: { senderId }, attempts: 2 };
  shouldFail = true;
  await processPendingEmails(['NEW_MESSAGE']);
  assert.equal(changes.at(-1).$set.status, 'failed');
  assert.equal(changes.at(-1).$set.attempts, 3);
  assert.equal(logs.at(-1).status, 'failed');
});

test('overdue profile views are combined in one batch and exclude incognito viewers', async (t) => {
  const previous = { FRONTEND_URL: process.env.FRONTEND_URL, APP_URL: process.env.APP_URL, JWT_SECRET: process.env.JWT_SECRET, RESEND_API_KEY: process.env.RESEND_API_KEY, FROM_EMAIL: process.env.FROM_EMAIL };
  delete process.env.FRONTEND_URL;
  delete process.env.APP_URL;
  Object.assign(process.env, { JWT_SECRET: 'test-secret', RESEND_API_KEY: 'test-key', FROM_EMAIL: 'sender@example.test' });
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const hiddenId = '507f1f77bcf86cd799439015';
  let job = { _id: '507f1f77bcf86cd799439013', userId, type: 'PROFILE_VIEW', data: { viewerIds: [senderId] }, attempts: 0 };
  const writes = [];
  let payload;
  t.mock.method(EmailWorkerLease, 'findOneAndUpdate', async () => ({ owner: 'worker' }));
  t.mock.method(EmailWorkerLease, 'updateOne', async () => ({ matchedCount: 1 }));
  t.mock.method(EmailQueue, 'findOneAndUpdate', async () => { const result = job; job = null; return result; });
  t.mock.method(EmailQueue, 'updateMany', async (filter, update) => { writes.push({ filter, update }); });
  t.mock.method(EmailQueue, 'find', () => ({ sort: () => ({ lean: async () => [
    { data: { viewerIds: [senderId] }, attempts: 0 },
    { data: { viewerIds: [senderId, hiddenId] }, attempts: 0 }
  ] }) }));
  t.mock.method(User, 'findById', (id) => ({ select: () => ({ lean: async () => String(id) === userId
    ? { _id: userId, email: 'recipient@example.test', isVerified: true, blockedUsers: [] }
    : { _id: id, name: String(id) === hiddenId ? 'Hidden' : 'Alex', blockedUsers: [], profilePrivacy: { incognito: String(id) === hiddenId } } }) }));
  t.mock.method(EmailPreference, 'findOne', async () => ({ profileView: true }));
  t.mock.method(Match, 'exists', async () => true);
  t.mock.method(EmailLog, 'create', async () => {});
  t.mock.method(globalThis, 'fetch', async (_url, options) => { payload = JSON.parse(options.body); return new Response('{"id":"sent"}', { status: 200 }); });
  await processPendingEmails(['PROFILE_VIEW']);
  assert.match(payload.subject, /Alex/);
  assert.ok(payload.text.includes(`https://www.cuzzo.com.ng/login?next=/profile&userId=${senderId}`));
  assert.ok(payload.html.includes(`https://www.cuzzo.com.ng/login?next=/profile&amp;userId=${senderId}`));
  assert.ok(payload.text.includes('Unsubscribe: https://www.cuzzo.com.ng/settings/notifications'));
  assert.doesNotMatch(payload.subject + payload.html, /Hidden/);
  assert.equal(writes.at(-1).update.$set.status, 'sent');
  assert.equal(writes.at(-1).filter.userId, userId);
});
