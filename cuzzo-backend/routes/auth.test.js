import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import authRoutes from './auth.js';

test('verification and password reset emails support complete, single-use flows', async (t) => {
  const previous = {
    JWT_SECRET: process.env.JWT_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    FRONTEND_URL: process.env.FRONTEND_URL
  };
  process.env.JWT_SECRET = 'test-secret';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FRONTEND_URL = 'https://frontend.example';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const emails = [];
  let failMail = false;
  let user;
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://api.resend.com/emails') return realFetch(url, options);
    emails.push(JSON.parse(options.body));
    return Promise.resolve(new Response(JSON.stringify(failMail ? { message: 'delivery failed' } : {}), {
      status: failMail ? 500 : 200
    }));
  });
  t.mock.method(User.collection, 'createIndex', async () => 'unique_username');
  t.mock.method(User, 'findOne', async (filter) => (
    user && filter.email === user.email && (filter.isVerified === undefined || filter.isVerified === user.isVerified)
      ? user : null
  ));
  t.mock.method(User.prototype, 'save', async function () {
    if (!user) this.password = await bcrypt.hash(this.password, 4);
    user = this;
    return this;
  });
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (!user) return null;
    if (filter.verificationToken) {
      if (user.isVerified || user.verificationToken !== filter.verificationToken) return null;
      user.isVerified = true;
      user.verificationToken = undefined;
    } else {
      if (user.passwordResetToken !== filter.passwordResetToken ||
          user.passwordResetExpiresAt <= filter.passwordResetExpiresAt.$gt) return null;
      user.password = update.$set.password;
      user.passwordResetToken = undefined;
      user.passwordResetExpiresAt = undefined;
    }
    return user;
  });
  t.mock.method(AuthSession, 'create', async () => ({ id: '507f1f77bcf86cd799439011' }));

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const registration = {
    name: 'Test', email: 'Test@example.com', username: 'test123', password: 'Strong1!',
    age: 25, gender: 'male', lookingFor: 'both', country: 'Nigeria', state: 'Lagos'
  };
  assert.equal((await post('/register', registration)).status, 201);
  assert.equal(user.isVerified, false);
  const firstVerificationToken = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  assert.notEqual(user.verificationToken, firstVerificationToken);
  const blocked = await post('/login', { email: user.email, password: registration.password });
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).canResendVerification, true);

  failMail = true;
  assert.equal((await post('/resend-verification', { email: user.email })).status, 500);
  failMail = false;
  assert.equal((await post('/resend-verification', { email: ' TEST@example.com ' })).status, 200);
  const verificationToken = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  assert.equal((await fetch(`${base}/verify-email?token=${firstVerificationToken}`)).status, 400);
  assert.equal((await fetch(`${base}/verify-email?token=${verificationToken}`)).status, 200);
  assert.equal((await fetch(`${base}/verify-email?token=${verificationToken}`)).status, 400);
  assert.equal((await post('/login', { email: user.email, password: registration.password })).status, 200);

  assert.equal((await post('/forgot-password', { email: ' TEST@example.com ' })).status, 200);
  const resetToken = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).pathname.split('/').at(-1);
  assert.equal(user.passwordResetToken, createHash('sha256').update(resetToken).digest('hex'));
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'weak' })).status, 400);
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'NewStrong2!' })).status, 200);
  assert.equal(await bcrypt.compare('NewStrong2!', user.password), true);
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'NewStrong2!' })).status, 400);

  assert.equal((await post('/forgot-password', { email: user.email })).status, 200);
  const expiredToken = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).pathname.split('/').at(-1);
  user.passwordResetExpiresAt = new Date(Date.now() - 1);
  assert.equal((await post(`/reset-password/${expiredToken}`, { password: 'NewStrong2!' })).status, 400);
  const count = emails.length;
  assert.equal((await post('/forgot-password', { email: 'unknown@example.com' })).status, 200);
  assert.equal(emails.length, count);

  user = undefined;
  failMail = true;
  const failedRegistration = await post('/register', {
    ...registration, email: 'second@example.com', username: 'second1'
  });
  assert.equal(failedRegistration.status, 503);
  assert.match((await failedRegistration.json()).message, /account created.*could not be sent/i);
  assert.equal(user.isVerified, false);
  assert.equal((await post('/login', { email: user.email, password: registration.password })).status, 403);
});
