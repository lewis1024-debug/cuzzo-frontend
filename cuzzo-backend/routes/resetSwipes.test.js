import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Swipe from '../models/Swipe.js';
import authMiddleware from '../middleware/auth.js';
import resetPassedSwipes from './resetSwipes.js';

test('resetting passed profiles affects only the authenticated user’s passes', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const userId = '507f1f77bcf86cd799439011';
  const otherId = '507f1f77bcf86cd799439012';
  const users = {
    [userId]: { passes: ['old-pass'], likes: ['liked'], matches: ['matched'] },
    [otherId]: { passes: ['other-pass'], likes: ['other-like'], matches: [] }
  };
  let swipes = [
    { swiper: userId, swiped: 'passed', type: 'pass' },
    { swiper: userId, swiped: 'liked', type: 'like' },
    { swiper: otherId, swiped: 'other-pass', type: 'pass' }
  ];
  const chats = [{ participants: [userId, otherId] }];
  const matches = [{ users: [userId, otherId] }];
  let failDelete = false;
  t.mock.method(User, 'exists', async () => true);
  t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.deepEqual(update, { $set: { passes: [] } });
    if (!users[filter._id]) return { matchedCount: 0 };
    users[filter._id].passes = [];
    return { matchedCount: 1 };
  });
  t.mock.method(Swipe, 'deleteMany', async (filter) => {
    assert.deepEqual(filter, { swiper: userId, type: 'pass' });
    if (failDelete) throw new Error('test database failure');
    swipes = swipes.filter((swipe) => swipe.swiper !== filter.swiper || swipe.type !== filter.type);
    return { acknowledged: true };
  });
  const app = express();
  app.post('/api/users/reset-swipes', authMiddleware, resetPassedSwipes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/users/reset-swipes`;
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const post = (authorization) => fetch(url, { method: 'POST', headers: authorization ? { Authorization: `Bearer ${authorization}` } : {} });

  assert.equal((await post()).status, 401);
  assert.equal((await post(token)).status, 200);
  assert.deepEqual(users[userId], { passes: [], likes: ['liked'], matches: ['matched'] });
  assert.deepEqual(users[otherId], { passes: ['other-pass'], likes: ['other-like'], matches: [] });
  assert.deepEqual(swipes, [
    { swiper: userId, swiped: 'liked', type: 'like' },
    { swiper: otherId, swiped: 'other-pass', type: 'pass' }
  ]);
  assert.deepEqual(chats, [{ participants: [userId, otherId] }]);
  assert.deepEqual(matches, [{ users: [userId, otherId] }]);
  failDelete = true;
  const failed = await post(token);
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).message, /Could not reset all passed profiles/);
});
