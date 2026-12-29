import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import authRoutes from '../routes/auth.js';
import usernameRoutes from './routes.js';
import { nextUsernameChangeAt } from './username.js';
import Setting from '../models/Setting.js';
import EmailLog from '../models/EmailLog.js';
import AppSettings from '../models/AppSettings.js';

const query = (value) => ({ select: async () => value });

test('calendar-month username cooldown clamps month ends', () => {
  assert.equal(nextUsernameChangeAt('2024-11-30T12:15:00Z').toISOString(), '2025-02-28T12:15:00.000Z');
  assert.equal(nextUsernameChangeAt('2023-11-30T12:15:00Z').toISOString(), '2024-02-29T12:15:00.000Z');
  assert.equal(nextUsernameChangeAt('2024-01-31T12:15:00Z').toISOString(), '2024-04-30T12:15:00.000Z');
  assert.throws(() => nextUsernameChangeAt(null));
});

test('username checks, registration, legacy claims, conflicts and cooldowns', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  const previousResendKey = process.env.RESEND_API_KEY;
  const previousTurnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  process.env.JWT_SECRET = 'username-test-secret';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.TURNSTILE_SECRET_KEY = 'test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousResendKey;
    if (previousTurnstileSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previousTurnstileSecret;
  });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => (
    url === 'https://api.resend.com/emails' ? Promise.resolve(new Response('{}', { status: 200 }))
      : url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
        ? Promise.resolve(new Response('{"success":true}', { status: 200 }))
        : realFetch(url, options)
  ));
  const users = new Map([
    ['legacy', { createdAt: new Date('2020-01-01'), usernameChangedAt: null }],
    ['recent', { username: 'taken1', usernameChangedAt: new Date(), createdAt: new Date() }],
    ['mature', { username: 'older1', usernameChangedAt: new Date('2020-01-01'), createdAt: new Date('2020-01-01') }]
  ]);
  let indexCalls = 0;
  t.mock.method(Setting, 'findOne', () => ({ lean: async () => ({ value: true }) }));
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => null }));
  t.mock.method(EmailLog, 'create', async () => ({}));
  let forceRace = false;
  t.mock.method(User.collection, 'createIndex', async (keys, options) => {
    indexCalls += 1;
    assert.deepEqual(keys, { username: 1 });
    assert.equal(options.unique, true);
    assert.deepEqual(options.partialFilterExpression, { username: { $type: 'string' } });
    if (indexCalls === 1) throw new Error('index unavailable');
    return 'unique_username';
  });
  t.mock.method(User, 'exists', async ({ username, _id }) => _id ? users.has(_id) : [...users.values()].some((user) => user.username === username));
  t.mock.method(User, 'findOne', async ({ email }) => [...users.values()].find((user) => user.email === email) || null);
  t.mock.method(User, 'findById', (id) => query(users.has(id) ? { ...users.get(id) } : null));
  t.mock.method(User, 'findOneAndUpdate', (filter, update) => {
    const user = users.get(filter._id);
    if (forceRace) {
      forceRace = false;
      return query(null);
    }
    if (!user || (user.username || null) !== filter.username ||
        String(user.usernameChangedAt || null) !== String(filter.usernameChangedAt)) return query(null);
    if ([...users.values()].some((other) => other.username === update.$set.username)) {
      const error = new Error('duplicate');
      error.code = 11000;
      error.keyPattern = { username: 1 };
      throw error;
    }
    Object.assign(user, update.$set);
    return query(user);
  });
  t.mock.method(User.prototype, 'save', async function () {
    if ([...users.values()].some((user) => user.username === this.username)) {
      const error = new Error('duplicate');
      error.code = 11000;
      error.keyPattern = { username: 1 };
      throw error;
    }
    users.set(String(this._id), { name: this.name, email: this.email, username: this.username, usernameChangedAt: this.usernameChangedAt });
    return this;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/usernames', usernameRoutes);
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, { method = 'GET', body, id } = {}) => fetch(`${base}${path}`, {
    method,
    headers: {
      ...(id ? { Authorization: `Bearer ${jwt.sign({ user: { id } }, process.env.JWT_SECRET)}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(path === '/auth/register' ? { ...body, turnstileToken: 'test-token' } : body) } : {})
  });

  assert.equal((await request('/usernames/availability?username=letters')).status, 400);
  assert.equal((await request('/usernames/availability?username=free1')).status, 503);
  assert.equal((await (await request('/usernames/availability?username=TAKEN1')).json()).available, false);
  assert.equal((await (await request('/usernames/availability?username=Free1')).json()).available, true);
  assert.equal(indexCalls, 2);
  assert.equal((await request('/usernames/me')).status, 401);
  assert.equal((await (await request('/usernames/me', { id: 'legacy' })).json()).nextChangeAt, null);
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'legacy', body: { username: 'TAKEN1' } })).status, 409);
  const claim = await request('/usernames/me', { method: 'PATCH', id: 'legacy', body: { username: 'NewUser1' } });
  assert.equal(claim.status, 200);
  assert.equal((await claim.json()).username, 'newuser1');
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'legacy', body: { username: 'another1' } })).status, 429);
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'recent', body: { username: 'another2' } })).status, 429);
  forceRace = true;
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'mature', body: { username: 'another3' } })).status, 409);
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'mature', body: { username: 'another3' } })).status, 200);
  assert.equal((await request('/usernames/me', { method: 'PATCH', id: 'mature', body: { username: 'another4' } })).status, 429);

  const registration = { name: 'Same Name', email: 'first@example.test', password: 'Strong1!', age: 25, gender: 'male', lookingFor: 'both', country: 'Nigeria', state: 'Lagos' };
  assert.equal((await request('/auth/register', { method: 'POST', body: registration })).status, 400);
  assert.equal((await request('/auth/register', { method: 'POST', body: { ...registration, username: 'TAKEN1' } })).status, 409);
  assert.equal((await request('/auth/register', { method: 'POST', body: { ...registration, username: 'Person1' } })).status, 201);
  assert.equal((await request('/auth/register', { method: 'POST', body: { ...registration, email: 'second@example.test', username: 'Person2' } })).status, 201);
  assert.equal([...users.values()].filter((user) => user.name === 'Same Name').length, 2);
});
