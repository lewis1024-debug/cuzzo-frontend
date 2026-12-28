import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import profileRoutes from '../routes/profile.js';
import { createPhoneVerificationRouter } from './routes.js';

const query = (value) => ({
  select: async () => value,
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject)
});

test('phone verification is account-bound, limited, and required to change a saved number', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const firstId = new mongoose.Types.ObjectId().toString();
  const secondId = new mongoose.Types.ObjectId().toString();
  const thirdId = new mongoose.Types.ObjectId().toString();
  const users = new Map([
    [firstId, { phone: '', phoneVerified: false, photos: [] }],
    [secondId, { phone: '+2348012345670', phoneVerified: false, photos: [] }],
    [thirdId, { phone: '', phoneVerified: false, photos: [] }]
  ]);
  const sid = `VE${'a'.repeat(32)}`;
  let pendingPhone;
  let sends = 0;
  const provider = {
    startVerification: async (phone) => {
      sends += 1;
      if (phone === '+2348012345671') throw new Error('Provider unavailable');
      pendingPhone = phone;
      return { status: 'pending', sid, to: phone };
    },
    checkVerification: async (_sid, code) => ({
      status: code === '123456' ? 'approved' : 'pending',
      sid,
      to: pendingPhone
    })
  };

  t.mock.method(User, 'exists', async ({ _id }) => users.has(_id));
  t.mock.method(User, 'findById', (id) => query(users.get(id) || null));
  t.mock.method(User, 'findByIdAndUpdate', (id, changes) => {
    Object.assign(users.get(id), changes);
    return query(users.get(id));
  });
  t.mock.method(User, 'updateOne', async (filter, update) => {
    const pending = users.get(filter._id)?.phoneVerification;
    if (!pending || pending.requestId !== filter['phoneVerification.requestId']) return { matchedCount: 0 };
    pending.verificationSid = update.$set['phoneVerification.verificationSid'];
    pending.attempts = update.$set['phoneVerification.attempts'];
    return { matchedCount: 1 };
  });
  t.mock.method(User, 'findOneAndUpdate', (filter, update) => {
    const user = users.get(filter._id);
    if (!user) return query(null);
    if (filter.$or) {
      if (user.phoneVerificationLastSentAt && user.phoneVerificationLastSentAt > filter.$or[1].phoneVerificationLastSentAt.$lte) {
        return query(null);
      }
      const previous = { ...user, phoneVerification: user.phoneVerification };
      user.phoneVerification = { ...update.$set.phoneVerification };
      user.phoneVerificationLastSentAt = update.$set.phoneVerificationLastSentAt;
      return query(previous);
    }
    const pending = user.phoneVerification;
    if (!pending || pending.expiresAt <= filter['phoneVerification.expiresAt'].$gt || !pending.verificationSid) return query(null);
    if (update.$inc) {
      if (pending.attempts >= filter['phoneVerification.attempts'].$lt) return query(null);
      pending.attempts += 1;
      return query(user);
    }
    if (pending.requestId !== filter['phoneVerification.requestId'] ||
        pending.verificationSid !== filter['phoneVerification.verificationSid']) return query(null);
    Object.assign(user, update.$set);
    delete user.phoneVerification;
    return query(user);
  });

  const app = express();
  app.use(express.json());
  app.use('/api/phone-verification', createPhoneVerificationRouter(provider));
  app.use('/api/profile', profileRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = (id) => jwt.sign({ user: { id } }, process.env.JWT_SECRET);
  const request = (path, body, id = firstId, method = 'POST') => fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token(id)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  assert.equal((await fetch(`${base}/phone-verification/send`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '+2348012345678' })
  })).status, 401);
  assert.equal((await request('/phone-verification/send', { phone: '08012345678' })).status, 400);
  assert.equal(sends, 0);
  assert.equal((await request('/profile/update', { phone: '+2348012345678' }, firstId, 'PUT')).status, 403);
  assert.equal((await request('/profile/update', { bio: 'Hello' }, firstId, 'PUT')).status, 200);
  assert.equal((await request('/profile/update', { phoneVerified: true }, firstId, 'PUT')).status, 200);
  assert.equal(users.get(firstId).phoneVerified, false);
  assert.equal((await request('/phone-verification/send', { phone: '+2348012345678' })).status, 200);
  assert.equal((await request('/phone-verification/send', { phone: '+2348012345679' })).status, 429);
  assert.equal((await request('/phone-verification/check', { code: '123456' }, secondId)).status, 400);
  assert.equal((await request('/phone-verification/check', { code: '000000' })).status, 400);
  assert.equal(users.get(firstId).phoneVerified, false);
  const result = await request('/phone-verification/check', { code: '123456' });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { phone: '+2348012345678', phoneVerified: true });
  assert.equal((await request('/phone-verification/check', { code: '123456' })).status, 400);
  assert.equal((await request('/phone-verification/send', { phone: '+2348012345678' })).status, 429);
  assert.equal((await request('/profile/update', { phone: '+2348012345679' }, firstId, 'PUT')).status, 403);
  assert.equal(users.get(firstId).phone, '+2348012345678');

  assert.equal((await request('/phone-verification/send', { phone: '+2348012345670' }, secondId)).status, 200);
  users.get(secondId).phoneVerification.expiresAt = new Date(Date.now() - 1000);
  assert.equal((await request('/phone-verification/check', { code: '123456' }, secondId)).status, 400);
  users.get(secondId).phoneVerification.expiresAt = new Date(Date.now() + 600000);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.equal((await request('/phone-verification/check', { code: '000000' }, secondId)).status, 400);
  }
  users.get(secondId).phoneVerificationLastSentAt = new Date(Date.now() - 61000);
  assert.equal((await request('/phone-verification/send', { phone: '+2348012345670' }, secondId)).status, 200);
  assert.equal(users.get(secondId).phoneVerification.attempts, 2);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal((await request('/phone-verification/check', { code: '000000' }, secondId)).status, 400);
  }
  assert.equal((await request('/phone-verification/check', { code: '123456' }, secondId)).status, 400);
  assert.equal(users.get(secondId).phoneVerified, false);
  assert.equal((await request('/phone-verification/send', { phone: '+2348012345671' }, thirdId)).status, 503);
  assert.equal((await request('/phone-verification/check', { code: '123456' }, thirdId)).status, 400);
  assert.equal(users.get(thirdId).phoneVerified, false);
});
