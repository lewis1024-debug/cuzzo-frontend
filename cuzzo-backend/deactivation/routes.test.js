import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AppSettings from '../models/AppSettings.js';
import authRoutes from '../routes/auth.js';
import deactivationRoutes from './routes.js';

test('requires a valid reason, records it once, and reactivates on login', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  const previousTurnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  process.env.JWT_SECRET = 'test-secret';
  process.env.TURNSTILE_SECRET_KEY = 'test-secret';
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => null }));
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousTurnstileSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previousTurnstileSecret;
  });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => (
    url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
      ? Promise.resolve(new Response('{"success":true}', { status: 200 }))
      : realFetch(url, options)
  ));

  const user = new User({
    name: 'Test',
    email: 'test@example.com',
    password: await bcrypt.hash('password', 4),
    isVerified: true
  });
  let updates = 0;
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    updates += 1;
    if (filter._id !== user.id || user.isDeactivated) return null;
    user.set(update.$set);
    user.deactivationAnswers.push(update.$push.deactivationAnswers);
    return user;
  });
  t.mock.method(User, 'exists', async ({ _id }) => _id === user.id);
  t.mock.method(User, 'findOne', async ({ email }) => email === user.email ? user : null);
  t.mock.method(user, 'save', async () => user);
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => { throw new Error('Alerts are not under test'); } }) }));

  const app = express();
  app.use(express.json());
  app.use('/api/users', deactivationRoutes);
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = jwt.sign({ user: { id: user.id } }, process.env.JWT_SECRET);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const postReason = (reason) => fetch(`${base}/users/me/deactivate`, {
    method: 'POST', headers, body: JSON.stringify({ reason })
  });

  assert.equal((await fetch(`${base}/users/me/deactivation-reasons`)).status, 401);
  assert.equal((await fetch(`${base}/users/me/deactivate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  })).status, 401);
  const reasons = await (await fetch(`${base}/users/me/deactivation-reasons`, { headers })).json();
  assert.ok(reasons.some((option) => option.value === 'taking-a-break'));
  assert.equal((await postReason('')).status, 400);
  assert.equal((await postReason('invalid')).status, 400);
  assert.equal(updates, 0);
  assert.equal((await postReason('taking-a-break')).status, 200);
  assert.equal(user.isDeactivated, true);
  assert.equal(user.deactivationAnswers[0].reason, 'taking-a-break');
  assert.ok(user.deactivatedAt instanceof Date);
  assert.equal((await postReason('taking-a-break')).status, 409);
  assert.equal(user.deactivationAnswers.length, 1);

  const badLogin = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'wrong', turnstileToken: 'test-token' })
  });
  assert.equal(badLogin.status, 400);
  assert.equal(user.isDeactivated, true);

  const login = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'password', turnstileToken: 'test-token' })
  });
  assert.equal(login.status, 200);
  assert.equal(user.isDeactivated, false);
  assert.equal(user.deactivatedAt, null);
  assert.equal(user.deactivationAnswers[0].reason, 'taking-a-break');
  assert.equal((await postReason('other')).status, 200);
  assert.deepEqual(user.deactivationAnswers.map((answer) => answer.reason), ['taking-a-break', 'other']);
});
