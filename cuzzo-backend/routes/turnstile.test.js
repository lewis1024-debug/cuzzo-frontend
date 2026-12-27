import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import authRoutes from './auth.js';

test('login and registration reject missing or failed Turnstile verification before authentication', async (t) => {
  const previousSecret = process.env.TURNSTILE_SECRET_KEY;
  process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previousSecret;
  });

  let authCalls = 0;
  let checks = 0;
  let mode = 'invalid';
  const realFetch = globalThis.fetch;
  t.mock.method(User, 'findOne', async () => { authCalls += 1; return null; });
  t.mock.method(User.prototype, 'save', async () => { authCalls += 1; });
  t.mock.method(AuthSession, 'create', async () => { authCalls += 1; });
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return realFetch(url, options);
    checks += 1;
    assert.equal(options.method, 'POST');
    assert.equal(options.body.get('secret'), 'test-turnstile-secret');
    assert.equal(options.body.get('response'), 'test-token');
    if (mode === 'network') return Promise.reject(new Error('offline'));
    if (mode === 'http') return Promise.resolve(new Response('{}', { status: 503 }));
    return Promise.resolve(new Response('{"success":false}', { status: 200 }));
  });

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  const post = (path, turnstileToken) => fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@example.com', password: 'Strong1!', username: 'test1', turnstileToken })
  });

  for (const path of ['/login', '/register']) {
    assert.equal((await post(path)).status, 403);
    delete process.env.TURNSTILE_SECRET_KEY;
    assert.equal((await post(path, 'test-token')).status, 403);
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    mode = 'invalid';
    assert.equal((await post(path, 'test-token')).status, 403);
    mode = 'http';
    assert.equal((await post(path, 'test-token')).status, 403);
    mode = 'network';
    assert.equal((await post(path, 'test-token')).status, 403);
  }
  assert.equal(checks, 6);
  assert.equal(authCalls, 0);
});
