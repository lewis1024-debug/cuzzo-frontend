import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';
import AdminLog from '../models/AdminLog.js';
import AppSettings from '../models/AppSettings.js';
import Setting from '../models/Setting.js';
import AuthSession from '../models/AuthSession.js';
import User from '../models/User.js';
import Report from '../models/Report.js';
import Message from '../models/Message.js';
import EmailLog from '../models/EmailLog.js';
import adminRoutes from './admin.js';
import authRoutes from './auth.js';
import authMiddleware from '../middleware/auth.js';

test('admin access, session revocation, signup settings, bans and targeted report resolution', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previous = { JWT_SECRET: process.env.JWT_SECRET, RESEND_API_KEY: process.env.RESEND_API_KEY, FRONTEND_URL: process.env.FRONTEND_URL };
  process.env.JWT_SECRET = 'admin-test-secret';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FRONTEND_URL = 'https://frontend.example';
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const adminId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const reportId = new mongoose.Types.ObjectId();
  const hash = await bcrypt.hash('correct-password', 4);
  const admin = { _id: adminId, email: 'admin@example.test', name: 'Admin', role: 'admin', password: hash };
  let sessionActive = true;
  let settings = { signupsEnabled: true, turnstileEnabled: true, notificationsEnabled: true };
  let failSignupUpdate = false;
  let banned = false;
  let disconnected = false;
  let maintenanceDisconnects = 0;
  let revoked = false;
  let user = { _id: userId, email: 'person@example.test', name: 'Person', bio: 'Keep', aboutMe: 'Keep this', photos: ['https://example.test/a.jpg', 'https://example.test/b.jpg'], profilePic: 'https://example.test/a.jpg', save: async () => user };
  let report = { _id: reportId, reportedUser: userId, status: 'pending' };
  const audits = [];
  const emailLogs = [];
  let deliveredEmail;
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://api.resend.com/emails') return realFetch(url, options);
    deliveredEmail = JSON.parse(options.body);
    return Promise.resolve(new Response('{"id":"resend-test"}', { status: 200 }));
  });
  t.mock.method(Admin, 'findOne', () => ({ select: async () => admin }));
  t.mock.method(Admin, 'findById', () => ({ select: () => ({ lean: async () => admin }) }));
  t.mock.method(AdminSession, 'create', async () => ({ _id: sessionId }));
  t.mock.method(AdminSession, 'exists', async () => sessionActive);
  t.mock.method(AdminSession, 'deleteOne', async () => { sessionActive = false; });
  t.mock.method(AdminLog, 'create', async (entry) => { audits.push(entry); });
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => settings }));
  t.mock.method(AppSettings, 'findByIdAndUpdate', async (_id, update) => { settings = { ...settings, ...update.$set }; return settings; });
  t.mock.method(Setting, 'findOne', () => ({ lean: async () => ({ value: settings.signupsEnabled }) }));
  t.mock.method(Setting, 'findOneAndUpdate', async (_filter, update) => {
    if (failSignupUpdate) throw new Error('test signup update failure');
    settings.signupsEnabled = update.$set.value;
  });
  t.mock.method(User, 'exists', async () => !banned);
  t.mock.method(User, 'findByIdAndUpdate', async (_id, update) => { banned = update.$set.isBanned; return user; });
  t.mock.method(User, 'findById', () => ({
    select: async () => user,
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject)
  }));
  t.mock.method(User, 'find', () => ({ select: () => ({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [user] }) }) }) }) }));
  t.mock.method(User, 'countDocuments', async () => 1);
  t.mock.method(AuthSession, 'deleteMany', async () => { revoked = true; });
  t.mock.method(Report, 'findOneAndUpdate', async () => report?.status === 'pending' ? report : null);
  t.mock.method(Report, 'updateOne', async (_filter, update) => {
    if (update.$set.status === 'resolved') report = { ...report, ...update.$set };
    return { matchedCount: 1 };
  });
  t.mock.method(Message, 'deleteMany', async () => ({}));
  t.mock.method(EmailLog, 'findById', () => ({ lean: async () => ({ _id: reportId, userId, type: 'VERIFICATION', status: 'failed' }) }));
  t.mock.method(EmailLog, 'create', async (entry) => { emailLogs.push(entry); });
  const app = express();
  app.use(express.json());
  app.set('io', {
    in: () => ({ disconnectSockets: () => { disconnected = true; } }),
    disconnectSockets: () => { maintenanceDisconnects++; }
  });
  app.use('/api/admin', adminRoutes);
  app.use('/api/auth', authRoutes);
  app.get('/api/protected', authMiddleware, (_req, res) => res.status(204).end());
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, method = 'GET', body, token) => fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  assert.equal((await request('/admin/settings')).status, 401);
  assert.equal((await request('/admin/settings/turnstile', 'PUT', { enabled: false })).status, 401);
  const normalToken = jwt.sign({ user: { id: String(userId) } }, process.env.JWT_SECRET);
  assert.equal((await request('/admin/settings', 'GET', null, normalToken)).status, 403);
  assert.equal((await request('/admin/login', 'POST', { email: admin.email, password: 'bad' })).status, 401);
  const login = await request('/admin/login', 'POST', { email: admin.email, password: 'correct-password' });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  assert.equal(decoded.role, 'admin');
  assert.equal(decoded.exp - decoded.iat, 12 * 60 * 60);
  assert.equal(AdminLog.schema.options.timestamps?.createdAt, true);
  const turnstileOff = await request('/admin/settings/turnstile', 'PUT', { enabled: false }, token);
  assert.deepEqual(await turnstileOff.json(), { turnstileEnabled: false });
  const offAudit = audits.find((entry) => entry.action === 'PUT /settings/turnstile');
  assert.equal(String(offAudit.adminId), String(adminId));
  assert.equal(offAudit.adminEmail, admin.email);
  assert.equal(offAudit.note, 'Cloudflare Turnstile OFF');
  assert.equal(offAudit.reason, 'Cloudflare Turnstile OFF');
  const turnstileOn = await request('/admin/settings/turnstile', 'PUT', { enabled: true }, token);
  assert.deepEqual(await turnstileOn.json(), { turnstileEnabled: true });
  assert.equal((await request('/admin/settings/turnstile', 'PUT', { enabled: 'false' }, token)).status, 400);
  const users = await (await request('/admin/users', 'GET', null, token)).json();
  assert.deepEqual(Object.keys(users.users[0]).sort(), ['city', 'createdAt', 'email', 'id', 'isBanned', 'isShadowBanned', 'lastSeenAt', 'name', 'photo', 'verified'].sort());
  assert.equal(users.users[0].id, String(userId));
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: false, notificationsEnabled: false }, token)).status, 200);
  const signup = await request('/auth/register', 'POST', { email: user.email, password: 'Strong1!' });
  assert.equal(signup.status, 403);
  assert.equal((await signup.json()).message, 'Signups are paused. Please check back soon.');
  assert.deepEqual(await (await request('/admin/settings', 'GET', null, token)).json(), { signupsEnabled: false, turnstileEnabled: true, notificationsEnabled: false, allowLoginAlerts: true, maintenanceMode: false, maintenanceMessage: '', announcementText: '', announcementEnabled: false, announcementType: 'info' });
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true }, token)).status, 200);
  assert.deepEqual(await (await request('/admin/settings', 'GET', null, token)).json(), { signupsEnabled: true, turnstileEnabled: true, notificationsEnabled: true, allowLoginAlerts: true, maintenanceMode: false, maintenanceMessage: '', announcementText: '', announcementEnabled: false, announcementType: 'info' });
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, allowLoginAlerts: false }, token)).status, 200);
  assert.equal((await (await request('/admin/settings', 'GET', null, token)).json()).allowLoginAlerts, false);
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, allowLoginAlerts: 'false' }, token)).status, 400);
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, maintenanceMode: true, maintenanceMessage: 'Back soon' }, token)).status, 200);
  assert.equal(maintenanceDisconnects, 1);
  const maintenanceSettings = await (await request('/admin/settings', 'GET', null, token)).json();
  assert.equal(maintenanceSettings.maintenanceMode, true);
  assert.equal(maintenanceSettings.maintenanceMessage, 'Back soon');
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, maintenanceMode: 'true' }, token)).status, 400);
  assert.equal((await request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, maintenanceMessage: 'x'.repeat(501) }, token)).status, 400);
  const announcement = { announcementText: 'New feature', announcementEnabled: true, announcementType: 'success' };
  const saveAnnouncement = (changes) => request('/admin/settings', 'PUT', { signupsEnabled: true, notificationsEnabled: true, ...announcement, ...changes }, token);
  const saved = await (await saveAnnouncement()).json();
  assert.deepEqual({ announcementText: saved.announcementText, announcementEnabled: saved.announcementEnabled, announcementType: saved.announcementType }, announcement);
  for (const invalid of [{ announcementType: 'danger' }, { announcementEnabled: 'true' }, { announcementText: 'x'.repeat(501) }]) {
    assert.equal((await saveAnnouncement(invalid)).status, 400);
  }
  failSignupUpdate = true;
  const failedSettings = await request('/admin/settings', 'PUT', { signupsEnabled: false, notificationsEnabled: false }, token);
  assert.equal(failedSettings.status, 500);
  assert.match((await failedSettings.json()).message, /other settings may have changed/i);
  failSignupUpdate = false;
  assert.equal((await request(`/admin/users/${userId}/ban`, 'PUT', { reason: 'Safety' }, token)).status, 400);
  assert.equal((await request(`/admin/users/${userId}/ban`, 'PUT', { reason: 'Safety', confirm: true }, token)).status, 200);
  assert.equal(banned, true);
  assert.equal(revoked, true);
  assert.equal(disconnected, true);
  assert.equal((await request('/protected', 'GET', null, normalToken)).status, 403);
  assert.equal((await request(`/admin/users/${userId}/unban`, 'PUT', {}, token)).status, 200);
  assert.equal((await request('/protected', 'GET', null, normalToken)).status, 204);
  assert.equal((await request(`/admin/email-logs/${reportId}/resend`, 'POST', {}, token)).status, 200);
  assert.equal(deliveredEmail.to[0], user.email);
  assert.equal(emailLogs.at(-1).status, 'sent');
  assert.notEqual(user.verificationToken, deliveredEmail.text.match(/token=(\w+)/)?.[1]);
  assert.equal((await request(`/admin/reports/${reportId}/resolve`, 'PUT', {
    action: 'delete_content', contentType: 'photo', photoUrl: 'https://example.test/b.jpg', note: 'Removed', confirm: true
  }, token)).status, 200);
  assert.deepEqual(user.photos, ['https://example.test/a.jpg']);
  assert.equal(user.bio, 'Keep');
  assert.equal(user.profilePic, 'https://example.test/a.jpg');
  assert.equal(report.status, 'resolved');
  assert.ok(audits.some((entry) => entry.action === 'RESOLVE_DELETE_CONTENT' && entry.note === 'Removed'));
  assert.ok(audits.some((entry) => entry.action.includes('/ban') && entry.note === 'Safety'));
  assert.equal((await request('/admin/logout', 'POST', {}, token)).status, 204);
  assert.equal((await request('/admin/settings', 'GET', null, token)).status, 403);
});
