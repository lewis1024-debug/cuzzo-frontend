import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';
import AppSettings from '../models/AppSettings.js';
import AuthSession from '../models/AuthSession.js';
import User from '../models/User.js';
import requireAdmin from './requireAdmin.js';
import { maintenanceGuard, publicMaintenanceSettings, socketAllowedDuringMaintenance } from './maintenance.js';

test('maintenance lets only users with role admin through; public settings and the Admin Panel stay available', async (t) => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'maintenance-test-secret';
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  const adminId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  let settings = null;
  let sessionActive = true;
  let databaseError = false;
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => {
    if (databaseError) throw new Error('test database failure');
    return settings;
  } }));
  t.mock.method(Admin, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: adminId, role: 'admin' }) }) }));
  t.mock.method(AdminSession, 'exists', async () => sessionActive);
  t.mock.method(console, 'error', () => {});
  const appAdminId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const noRoleId = new mongoose.Types.ObjectId();
  const users = { [appAdminId]: { role: 'admin' }, [memberId]: { role: 'user' }, [noRoleId]: {} };
  t.mock.method(User, 'exists', async () => null);
  t.mock.method(User, 'findOne', ({ _id }) => ({ select: () => ({ lean: async () => users[_id] ?? null }) }));
  const userToken = (id) => jwt.sign({ user: { id: String(id) } }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const bearer = (value) => ({ headers: { Authorization: `Bearer ${value}` } });

  const token = jwt.sign({ role: 'admin', purpose: 'admin', sid: String(sessionId) }, process.env.JWT_SECRET, {
    subject: String(adminId), expiresIn: '1h', algorithm: 'HS256'
  });
  const app = express();
  app.get('/api/settings/public', publicMaintenanceSettings);
  app.use('/api', maintenanceGuard);
  app.post('/api/admin/login', (_req, res) => res.sendStatus(204));
  app.get('/api/admin/secure', requireAdmin, (_req, res) => res.sendStatus(204));
  app.post('/api/auth/login', (_req, res) => res.sendStatus(204));
  app.get('/api/auth/me', (_req, res) => res.sendStatus(204));
  app.post('/api/auth/register', (_req, res) => res.sendStatus(204));
  app.post('/api/auth/session/refresh', (_req, res) => res.sendStatus(204));
  app.get('/api/resource', (_req, res) => res.sendStatus(204));
  app.get('/api/health', (_req, res) => res.sendStatus(200));
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, options) => fetch(`${base}${path}`, options);

  assert.deepEqual(await (await request('/settings/public')).json(), { maintenanceMode: false, maintenanceMessage: '', turnstileEnabled: true });
  assert.equal((await request('/resource')).status, 204);
  assert.equal((await request('/health')).status, 200);
  settings = { maintenanceMode: true, maintenanceMessage: 'Back soon' };
  const publicResponse = await request('/settings/public');
  assert.equal(publicResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await publicResponse.json(), { ...settings, turnstileEnabled: true });
  settings = { maintenanceMode: false, maintenanceMessage: '', turnstileEnabled: false };
  assert.deepEqual(await (await request('/settings/public')).json(), settings);
  settings = { maintenanceMode: true, maintenanceMessage: 'Back soon' };
  const blocked = await request('/resource');
  assert.equal(blocked.status, 503);
  assert.deepEqual(await blocked.json(), { message: 'Back soon', maintenanceMode: true });
  assert.equal((await request('/health')).status, 200);
  assert.equal((await request('/health', { method: 'HEAD' })).status, 200);
  assert.equal((await request('/admin/login', { method: 'POST' })).status, 204);
  assert.equal((await request('/admin/secure')).status, 401);
  assert.equal((await request('/admin/secure', { headers: { Authorization: `Bearer ${token}` } })).status, 204);
  assert.equal((await request('/administer')).status, 503);
  assert.equal((await request('/healthier')).status, 503);
  assert.equal((await request('/settings/publicity')).status, 503);
  // An admin user gets through; a normal user gets the response that sends the app to /maintenance.
  assert.equal((await request('/resource', bearer(userToken(appAdminId)))).status, 204);
  const member = await request('/resource', bearer(userToken(memberId)));
  assert.equal(member.status, 503);
  assert.deepEqual(await member.json(), { message: 'Back soon', maintenanceMode: true });
  assert.equal((await request('/resource', bearer(userToken(noRoleId)))).status, 503);
  // The Admin Panel token is no longer a way into the user app.
  assert.equal((await request('/resource', bearer(token))).status, 503);
  assert.equal((await request('/resource', { headers: { 'X-Admin-Token': token } })).status, 503);
  assert.equal((await request('/resource', { headers: { Authorization: `Bearer ${userToken(memberId)}`, 'X-Admin-Token': token } })).status, 503);
  assert.equal((await request('/auth/login', { method: 'POST' })).status, 204);
  assert.equal((await request('/auth/me', bearer(userToken(memberId)))).status, 204);
  assert.equal((await request('/auth/register', { method: 'POST' })).status, 503);
  const socket = (auth) => socketAllowedDuringMaintenance({ handshake: { auth } });
  assert.equal(await socket({}), false);
  assert.equal(await socket({ adminToken: token }), false);
  assert.equal(await socket({ token: userToken(memberId) }), false);
  assert.equal(await socket({ token: userToken(appAdminId) }), true);
  // Only the refresh route accepts an expired token, and only from an admin with a live session.
  t.mock.method(AuthSession, 'findOne', () => ({ lean: async () => ({}) }));
  const expired = (id) => ({ method: 'POST', ...bearer(jwt.sign(
    { user: { id: String(id) }, sid: String(new mongoose.Types.ObjectId()), exp: Math.floor(Date.now() / 1000) - 60 },
    process.env.JWT_SECRET
  )) });
  assert.equal((await request('/auth/session/refresh', expired(appAdminId))).status, 204);
  assert.equal((await request('/auth/session/refresh', expired(memberId))).status, 503);
  assert.equal((await request('/resource', expired(appAdminId))).status, 503);
  settings = { maintenanceMode: false, maintenanceMessage: 'Back soon' };
  assert.equal((await request('/resource', bearer(userToken(memberId)))).status, 204);
  assert.equal(await socket({}), true);
  sessionActive = false;
  databaseError = true;
  assert.equal((await request('/health')).status, 200);
  assert.equal((await request('/admin/secure')).status, 401);
  assert.equal((await request('/settings/public')).status, 503);
  assert.equal((await request('/resource')).status, 503);
});
