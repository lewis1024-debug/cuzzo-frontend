import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import User from '../models/User.js';
import AppSettings from '../models/AppSettings.js';
import EmailLog from '../models/EmailLog.js';
import AuthSession from '../models/AuthSession.js';
import authRoutes from '../routes/auth.js';
import { LOGIN_ALERT_INTERVAL_MS, createLogoutAllToken, sendLoginAlert } from './loginAlert.js';

const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36';
const android = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36';
const userId = '507f1f77bcf86cd799439012';

const setEnv = (t) => {
  const previous = { JWT_SECRET: process.env.JWT_SECRET, RESEND_API_KEY: process.env.RESEND_API_KEY };
  Object.assign(process.env, { JWT_SECRET: 'test-secret', RESEND_API_KEY: 'test-key' });
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
};

test('alerts only for a new device, a new network, or after 30 days', async (t) => {
  setEnv(t);
  let state;
  let failMail = false;
  const emails = [];
  const logs = [];
  let allowLoginAlerts = true;
  t.mock.method(console, 'log', () => {});
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => ({ allowLoginAlerts }) }));
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ loginAlert: state }) }) }));
  t.mock.method(User, 'updateOne', async (_filter, update) => {
    state ||= { devices: [], ips: [] };
    state.lastAlertAt = update.$set['loginAlert.lastAlertAt'];
    state.devices.push(...(update.$push?.['loginAlert.devices']?.$each || []));
    state.ips.push(...(update.$push?.['loginAlert.ips']?.$each || []));
  });
  t.mock.method(EmailLog, 'create', async (log) => logs.push(log));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://ipwho.is/')) return new Response('{"success":true,"city":"Ikeja","country":"Nigeria"}');
    if (failMail) return new Response('{"message":"down"}', { status: 500 });
    emails.push(JSON.parse(options.body));
    return new Response('{"id":"re_1"}');
  });

  const user = { _id: userId, name: '<b>Ada</b>', email: 'ada@example.com' };
  const at = new Date('2026-03-01T23:30:00Z');
  const login = (options = {}) => sendLoginAlert(user, { ip: '102.89.1.1', userAgent: windows, at, ...options });

  allowLoginAlerts = false;
  assert.equal(await login(), false);
  assert.equal(emails.length, 0);
  assert.equal(state, undefined);
  allowLoginAlerts = true;

  failMail = true;
  await assert.rejects(login(), /down/);
  assert.equal(state, undefined);
  assert.equal(logs.at(-1).status, 'failed');
  failMail = false;

  assert.equal(await login(), true);
  const [email] = emails;
  assert.equal(email.subject, 'New login to your Cuzzo account');
  assert.match(email.html, /Monday, 2 Mar 2026 at 12:30 AM \(WAT\)/);
  assert.match(email.html, /Windows - Chrome[\s\S]*Ikeja, Nigeria \(approximate\)[\s\S]*102\.89\.1\.1/);
  assert.match(email.html, /Was this you\?[\s\S]*forgot-password[\s\S]*security\/logout-all#token=[\s\S]*mailto:support@cuzzo\.com\.ng/);
  assert.ok(email.html.includes('Hi &lt;b&gt;Ada&lt;/b&gt;,'));
  assert.doesNotMatch(email.html, /\{\{/);
  assert.deepEqual(logs.at(-1), { userId, type: 'LOGIN_ALERT', subject: email.subject, status: 'sent', resendId: 're_1' });
  assert.doesNotMatch(JSON.stringify(state), /102\.89|Ikeja|Nigeria|Windows/);

  assert.equal(await login(), false);
  assert.equal(await login({ userAgent: android }), true);
  assert.equal(await login({ ip: '102.89.9.9' }), true);
  assert.equal(await login({ at: new Date(+at + LOGIN_ALERT_INTERVAL_MS - 1) }), false);
  assert.equal(await login({ at: new Date(+at + LOGIN_ALERT_INTERVAL_MS) }), true);
  assert.equal(await login({ ip: '2c0f:2a80:1:2::1', at: new Date(+at + LOGIN_ALERT_INTERVAL_MS) }), true);
  assert.equal(await login({ ip: '2c0f:2a80:1:2:aaaa:bbbb:cccc:dddd', at: new Date(+at + LOGIN_ALERT_INTERVAL_MS) }), false);
  assert.equal(emails.length, 5);
});

test('logout-all revokes every session only with a valid emailed token', async (t) => {
  setEnv(t);
  const deleted = [];
  t.mock.method(User, 'updateOne', async () => ({}));
  t.mock.method(AuthSession, 'deleteMany', async (filter) => deleted.push(filter));
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (token) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/logout-all`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token })
  });

  assert.equal((await post('forged')).status, 400);
  assert.equal(deleted.length, 0);
  assert.equal((await post(createLogoutAllToken(userId))).status, 200);
  assert.deepEqual(deleted, [{ user: userId }]);
});
