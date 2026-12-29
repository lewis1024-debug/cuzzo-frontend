import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import AppSettings from '../models/AppSettings.js';
import authRoutes from './auth.js';
import Setting from '../models/Setting.js';

test('login and registration reject missing or failed Turnstile verification before authentication', async (t) => {
  const previousSecret = process.env.TURNSTILE_SECRET_KEY;
  process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previousSecret;
  });

  let authCalls = 0;
  let turnstileEnabled = true;
  t.mock.method(Setting, 'findOne', () => ({ lean: async () => ({ value: true }) }));
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => ({ turnstileEnabled }) }));
  let passwordChecks = 0;
  let checks = 0;
  let mode = 'invalid';
  let expectedIp;
  let ipSuffix = 0;
  const verificationErrors = [];
  const realFetch = globalThis.fetch;
  t.mock.method(console, 'error', (...args) => verificationErrors.push(args));
  t.mock.method(User.collection, 'createIndex', async () => 'unique_username');
  t.mock.method(User, 'findOne', async ({ email }) => {
    authCalls += 1;
    return email === 'unknown@example.com' ? null : { password: 'stored-hash' };
  });
  t.mock.method(User.prototype, 'save', async () => { authCalls += 1; });
  t.mock.method(AuthSession, 'create', async () => { authCalls += 1; });
  t.mock.method(bcrypt, 'compare', async () => { passwordChecks += 1; return false; });
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return realFetch(url, options);
    checks += 1;
    assert.equal(options.method, 'POST');
    assert.equal(options.body.get('secret'), 'test-turnstile-secret');
    assert.equal(options.body.get('response'), 'test-token');
    assert.equal(options.body.get('remoteip'), expectedIp);
    if (mode === 'network') return Promise.reject(new Error('offline'));
    if (mode === 'http') return Promise.resolve(new Response('{}', { status: 503 }));
    if (mode === 'valid') return Promise.resolve(new Response('{"success":true}', { status: 200 }));
    return Promise.resolve(new Response('{"success":false,"error-codes":["invalid-input-secret"]}', { status: 200 }));
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  const post = (path, tokenFields = {}) => {
    expectedIp = `203.0.113.${++ipSuffix}`;
    return fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': expectedIp },
      body: JSON.stringify({
        email: 'test@example.com', password: 'Strong1!', username: 'test1', age: 25, ...tokenFields
      })
    });
  };
  const expectResponse = async (response, status, message) => {
    assert.equal(response.status, status);
    assert.equal((await response.json()).message, message);
  };

  for (const path of ['/login', '/register']) {
    await expectResponse(await post(path), 400, 'Turnstile token required');
    await expectResponse(await post(path, { turnstileToken: '  ' }), 400, 'Turnstile token required');
    await expectResponse(await post(path, { turnstileToken: 'x'.repeat(2049) }), 403, 'Turnstile verification failed');
    delete process.env.TURNSTILE_SECRET_KEY;
    await expectResponse(await post(path, { turnstileToken: 'test-token' }), 403, 'Turnstile verification failed');
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    mode = 'invalid';
    await expectResponse(await post(path, { turnstileToken: 'test-token' }), 403, 'Turnstile verification failed');
    mode = 'http';
    await expectResponse(await post(path, { turnstileToken: 'test-token' }), 403, 'Turnstile verification failed');
    mode = 'network';
    await expectResponse(await post(path, { turnstileToken: 'test-token' }), 403, 'Turnstile verification failed');
  }
  assert.equal(checks, 6);
  assert.equal(authCalls, 0);
  assert.equal(passwordChecks, 0);
  assert.ok(verificationErrors.some(([message, details]) =>
    message === 'Cloudflare Turnstile verification rejected:' &&
    details?.status === 200 &&
    details?.errorCodes?.includes('invalid-input-secret') &&
    !JSON.stringify(details).includes('test-turnstile-secret')
  ));

  mode = 'valid';
  for (const path of ['/login', '/register']) {
    for (const tokenFields of [{ turnstileToken: 'test-token' }, { 'cf-turnstile-response': 'test-token' }]) {
      const message = path === '/login' ? 'Invalid credentials' : 'User already exists';
      await expectResponse(await post(path, tokenFields), 400, message);
    }
  }
  assert.equal(checks, 10);
  assert.equal(authCalls, 4);
  assert.equal(passwordChecks, 2);

  await expectResponse(
    await post('/forgot-password', { email: 'unknown@example.com' }),
    400,
    'Turnstile token required'
  );
  await expectResponse(
    await post('/forgot-password', { email: 'unknown@example.com', turnstileToken: 'test-token' }),
    200,
    'If an account exists with that email, a reset link has been sent'
  );

  turnstileEnabled = false;
  const checksWithTurnstileOn = checks;
  await expectResponse(await post('/login'), 400, 'Invalid credentials');
  await expectResponse(await post('/register'), 400, 'User already exists');
  await expectResponse(
    await post('/forgot-password', { email: 'unknown@example.com' }),
    200,
    'If an account exists with that email, a reset link has been sent'
  );
  assert.equal(checks, checksWithTurnstileOn);
});
