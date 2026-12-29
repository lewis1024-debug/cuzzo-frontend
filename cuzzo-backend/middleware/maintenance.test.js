import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';
import AppSettings from '../models/AppSettings.js';
import requireAdmin from './requireAdmin.js';
import { maintenanceGuard, publicMaintenanceSettings, socketAllowedDuringMaintenance } from './maintenance.js';

test('maintenance blocks non-admin API traffic while public settings and valid admin access remain available', async (t) => {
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

  const token = jwt.sign({ role: 'admin', purpose: 'admin', sid: String(sessionId) }, process.env.JWT_SECRET, {
    subject: String(adminId), expiresIn: '1h', algorithm: 'HS256'
  });
  const app = express();
  app.get('/api/settings/public', publicMaintenanceSettings);
  app.use('/api', maintenanceGuard);
  app.post('/api/admin/login', (_req, res) => res.sendStatus(204));
  app.get('/api/admin/secure', requireAdmin, (_req, res) => res.sendStatus(204));
  app.get('/api/resource', (_req, res) => res.sendStatus(204));
  app.get('/api/health', (_req, res) => res.sendStatus(200));
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, options) => fetch(`${base}${path}`, options);

  assert.deepEqual(await (await request('/settings/public')).json(), { maintenanceMode: false, maintenanceMessage: '' });
  assert.equal((await request('/resource')).status, 204);
  assert.equal((await request('/health')).status, 200);
  settings = { maintenanceMode: true, maintenanceMessage: 'Back soon' };
  const publicResponse = await request('/settings/public');
  assert.equal(publicResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await publicResponse.json(), settings);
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
  assert.equal((await request('/resource', { headers: { Authorization: `Bearer ${token}` } })).status, 204);
  assert.equal((await request('/resource', { headers: { Authorization: 'Bearer user-token', 'X-Admin-Token': token } })).status, 204);
  assert.equal((await request('/resource', { headers: { 'X-Admin-Token': 'forged' } })).status, 503);
  assert.equal(await socketAllowedDuringMaintenance({ handshake: { auth: {} } }), false);
  assert.equal(await socketAllowedDuringMaintenance({ handshake: { auth: { adminToken: token } } }), true);
  sessionActive = false;
  assert.equal((await request('/resource', { headers: { 'X-Admin-Token': token } })).status, 503);
  assert.equal(await socketAllowedDuringMaintenance({ handshake: { auth: { adminToken: token } } }), false);
  settings = { maintenanceMode: false, maintenanceMessage: 'Back soon' };
  assert.equal((await request('/resource')).status, 204);
  assert.equal(await socketAllowedDuringMaintenance({ handshake: { auth: {} } }), true);
  databaseError = true;
  assert.equal((await request('/health')).status, 200);
  assert.equal((await request('/admin/secure')).status, 401);
  assert.equal((await request('/settings/public')).status, 503);
  assert.equal((await request('/resource')).status, 503);
});
