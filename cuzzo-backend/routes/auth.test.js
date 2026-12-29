import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import authRoutes from './auth.js';
import EmailLog from '../models/EmailLog.js';
import Setting from '../models/Setting.js';
import AppSettings from '../models/AppSettings.js';
import LoginActivity from '../models/LoginActivity.js';
import { SESSION_LIFETIME_MS } from '../utils/authSession.js';

test('verification and password reset emails support complete, single-use flows', async (t) => {
  const previous = {
    JWT_SECRET: process.env.JWT_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    FRONTEND_URL: process.env.FRONTEND_URL,
    APP_URL: process.env.APP_URL,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY
  };
  process.env.JWT_SECRET = 'test-secret';
  process.env.RESEND_API_KEY = 'test-key';
  delete process.env.FRONTEND_URL;
  delete process.env.APP_URL;
  process.env.TURNSTILE_SECRET_KEY = 'test-secret';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const emails = [];
  const alerts = [];
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => null }));
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({}) }) }));
  let signupsEnabled = true;
  t.mock.method(Setting, 'findOne', () => ({ lean: async () => ({ value: signupsEnabled }) }));
  t.mock.method(EmailLog, 'create', async () => ({}));
  t.mock.method(User, 'exists', async (filter) => (
    filter.tokenVersion ? (user?.tokenVersion || 0) > filter.tokenVersion.$gt : true
  ));
  // The session record is deliberately kept so rejection must come from the token version.
  // Its id is fresh, because an id carries the login time that the maximum age is measured from.
  const sessionId = String(new mongoose.Types.ObjectId());
  t.mock.method(AuthSession, 'findOne', () => ({ lean: async () => ({ _id: sessionId }) }));
  t.mock.method(AuthSession, 'findOneAndUpdate', () => ({ lean: async () => ({}) }));
  const revoked = [];
  t.mock.method(AuthSession, 'deleteMany', async (filter) => revoked.push(filter));
  let failMail = false;
  let user;
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      return Promise.resolve(new Response('{"success":true}', { status: 200 }));
    }
    if (String(url).startsWith('https://ipwho.is/')) return Promise.resolve(new Response('{"success":false}'));
    if (url !== 'https://api.resend.com/emails') return realFetch(url, options);
    const email = JSON.parse(options.body);
    if (email.subject === 'New login to your Cuzzo account') {
      alerts.push(email);
      return Promise.resolve(new Response('{}'));
    }
    emails.push(email);
    return Promise.resolve(new Response(JSON.stringify(failMail ? { message: 'delivery failed' } : {}), {
      status: failMail ? 500 : 200
    }));
  });
  t.mock.method(User.collection, 'createIndex', async () => 'unique_username');
  t.mock.method(User, 'updateOne', async () => ({}));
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
      user.tokenVersion = (user.tokenVersion || 0) + update.$inc.tokenVersion;
    }
    return user;
  });
  t.mock.method(AuthSession, 'create', async () => ({ id: sessionId }));
  t.mock.method(LoginActivity, 'updateOne', async () => ({}));

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(['/login', '/register', '/forgot-password'].includes(path) ? { ...body, turnstileToken: 'test-token' } : body)
  });
  const registration = {
    name: '<Test & Friend>', email: 'Test@example.com', username: 'test123', password: 'Strong1!',
    age: 25, gender: 'male', lookingFor: 'both', country: 'Nigeria', state: 'Lagos'
  };
  assert.equal((await post('/register', registration)).status, 201);
  assert.equal(user.isVerified, false);
  assert.match(emails.at(-1).html, /<img src="https:\/\/www\.cuzzo\.com\.ng\/cuzzo-logo\.png" alt="Cuzzo" width="32" height="32"/);
  assert.match(emails.at(-1).html, /Find your vibe\. Find your people\./);
  assert.match(emails.at(-1).html, /Found this in Spam\?[\s\S]*<b>Not Spam<\/b>[\s\S]*<b>Move to Inbox<\/b>[\s\S]*© 2026 Cuzzo/);
  assert.match(emails.at(-1).html, /Hi &lt;Test &amp; Friend&gt;/);
  assert.match(emails.at(-1).html, /Welcome to Cuzzo![\s\S]*Verify email/);
  assert.match(emails.at(-1).text, /Not spam.*contacts/);
  assert.match(emails.at(-1).html, /Not spam.*contacts/);
  const verificationUrl = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]);
  assert.equal(verificationUrl.origin + verificationUrl.pathname, 'https://www.cuzzo.com.ng/verify-email');
  const firstVerificationToken = verificationUrl.searchParams.get('token');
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
  assert.equal(alerts.length, 0);
  const oldLogin = await post('/login', { email: user.email, password: registration.password });
  assert.equal(oldLogin.status, 200);
  const oldToken = (await oldLogin.json()).token;
  const { iat, exp } = jwt.decode(oldToken);
  assert.equal(exp - iat, SESSION_LIFETIME_MS / 1000);
  // A token without a session record can only be rejected by its version.
  const oldSessionlessToken = jwt.sign({ user: { id: user.id } }, process.env.JWT_SECRET);
  const useToken = async (token) => (await fetch(`${base}/session/activity`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }
  })).status;
  assert.equal(await useToken(oldToken), 204);
  assert.equal(await useToken(oldSessionlessToken), 204);
  while (!alerts.length) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(alerts[0].to[0] ?? alerts[0].to, user.email);
  assert.ok(!JSON.stringify(alerts[0]).includes(registration.password));
  signupsEnabled = false;
  const paused = await post('/register', { ...registration, email: 'new@example.com', username: 'newuser' });
  assert.equal(paused.status, 403);
  assert.equal((await paused.json()).message, 'Signups are paused. Please check back soon.');
  assert.equal((await post('/login', { email: user.email, password: registration.password })).status, 200);
  signupsEnabled = true;

  assert.equal((await post('/forgot-password', { email: ' TEST@example.com ' })).status, 200);
  assert.match(emails.at(-1).html, /<img src="https:\/\/www\.cuzzo\.com\.ng\/cuzzo-logo\.png" alt="Cuzzo" width="32" height="32"/);
  assert.match(emails.at(-1).html, /Find your vibe\. Find your people\./);
  assert.match(emails.at(-1).html, /Found this in Spam\?[\s\S]*<b>Not Spam<\/b>[\s\S]*<b>Move to Inbox<\/b>[\s\S]*© 2026 Cuzzo/);
  assert.match(emails.at(-1).html, /Hi &lt;Test &amp; Friend&gt;/);
  assert.match(emails.at(-1).html, /help you get back to Cuzzo[\s\S]*Reset Password/);
  assert.match(emails.at(-1).html, /If you didn't request this/);
  assert.match(emails.at(-1).text, /Not spam.*contacts/);
  assert.match(emails.at(-1).html, /Not spam.*contacts/);
  const resetUrl = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]);
  assert.equal(resetUrl.origin + resetUrl.pathname, 'https://www.cuzzo.com.ng/reset-password');
  assert.ok(emails.at(-1).html.includes(resetUrl.href));
  const resetToken = resetUrl.searchParams.get('token');
  assert.equal(user.passwordResetToken, createHash('sha256').update(resetToken).digest('hex'));
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'weak' })).status, 400);
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'NewStrong2!' })).status, 200);
  assert.equal(await bcrypt.compare('NewStrong2!', user.password), true);
  assert.equal(user.tokenVersion, 1);
  assert.deepEqual(revoked, [{ user: user.id }]);
  assert.equal(await useToken(oldToken), 401);
  assert.equal(await useToken(oldSessionlessToken), 401);
  const newLogin = await post('/login', { email: user.email, password: 'NewStrong2!' });
  assert.equal(newLogin.status, 200);
  assert.equal(await useToken((await newLogin.json()).token), 204);
  assert.equal((await post(`/reset-password/${resetToken}`, { password: 'NewStrong2!' })).status, 400);

  assert.equal((await post('/forgot-password', { email: user.email })).status, 200);
  const expiredToken = new URL(emails.at(-1).text.match(/https:\/\/\S+/)[0]).searchParams.get('token');
  user.passwordResetExpiresAt = new Date(Date.now() - 1);
  assert.equal((await post(`/reset-password/${expiredToken}`, { password: 'NewStrong2!' })).status, 400);
  const count = emails.length;
  assert.equal((await post('/forgot-password', { email: 'unknown@example.com' })).status, 200);
  assert.equal(emails.length, count);

  user = undefined;
  assert.equal((await post('/register', {
    ...registration, email: 'second@example.com', username: 'second1'
  })).status, 201);
  user = undefined;
  failMail = true;
  const failedRegistration = await post('/register', {
    ...registration, email: 'third@example.com', username: 'third1'
  });
  assert.equal(failedRegistration.status, 503);
  assert.match((await failedRegistration.json()).message, /account created.*could not be sent/i);
  assert.equal(user.isVerified, false);
  user.isBanned = true;
  const suspended = await post('/login', { email: user.email, password: registration.password });
  assert.equal(suspended.status, 403);
  assert.equal((await suspended.json()).message, 'Account suspended');
});
