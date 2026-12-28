import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import EmailPreference from '../models/EmailPreference.js';
import emailPreferences from './emailPreferences.js';
import { createUnsubscribeToken } from '../services/emailService.js';
import User from '../models/User.js';

test('email preferences are authenticated, validated and can be unsubscribed with a signed link', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const userId = '507f1f77bcf86cd799439011';
  t.mock.method(User, 'exists', async () => true);
  let preference = { newMessage: true, vibeMatch: true, profileView: true, newJoiner: true };
  t.mock.method(EmailPreference, 'findOne', async () => preference);
  t.mock.method(EmailPreference, 'findOneAndUpdate', async (_filter, update) => {
    preference = { ...preference, ...update.$set };
    return preference;
  });
  t.mock.method(EmailPreference, 'updateOne', async (_filter, update) => { preference = { ...preference, ...update.$set }; });
  const app = express();
  app.use(express.json());
  app.use('/email-preferences', emailPreferences);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/email-preferences`;
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const request = (path, method, body, auth = true) => fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  assert.equal((await request('', 'GET', null, false)).status, 401);
  assert.equal((await request('', 'PUT', { newMessage: 'false' })).status, 400);
  assert.equal((await request('', 'PUT', { extra: true })).status, 400);
  assert.equal((await request('', 'PUT', { profileView: false })).status, 200);
  assert.equal(preference.profileView, false);
  assert.equal((await request('/unsubscribe', 'POST', { token }, false)).status, 400);
  assert.equal((await request('/unsubscribe', 'POST', { token: createUnsubscribeToken(userId) }, false)).status, 200);
  assert.deepEqual(preference, { newMessage: false, vibeMatch: false, profileView: false, newJoiner: false });
  assert.deepEqual(await (await request('', 'GET')).json(), preference);
});
