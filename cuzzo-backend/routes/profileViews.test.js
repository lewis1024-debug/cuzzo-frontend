import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import Match from '../models/Match.js';
import User from '../models/User.js';
import EmailQueue from '../models/EmailQueue.js';
import EmailPreference from '../models/EmailPreference.js';
import AppSettings from '../models/AppSettings.js';
import profileViews from './profileViews.js';

test('only explicit, authorized non-incognito profile views queue notifications', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret; });
  const viewerId = '507f1f77bcf86cd799439011';
  const targetId = '507f1f77bcf86cd799439012';
  let match = true;
  let viewer = { _id: viewerId, blockedUsers: [] };
  let target = { _id: targetId, blockedUsers: [] };
  let queued = 0;
  t.mock.method(User, 'exists', async () => true);
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => null }));
  t.mock.method(Match, 'exists', async () => match);
  t.mock.method(User, 'find', () => ({ select: () => ({ lean: async () => [viewer, target] }) }));
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ email: 'recipient@example.test', isVerified: true }) }) }));
  t.mock.method(EmailPreference, 'findOne', async () => ({ profileView: true }));
  t.mock.method(EmailQueue, 'updateOne', async (_filter, update) => {
    assert.equal(update.$setOnInsert.type, 'PROFILE_VIEW');
    assert.equal(update.$setOnInsert.userId, targetId);
    assert.equal(update.$addToSet['data.viewerIds'], viewerId);
    queued += 1;
  });
  const app = express();
  app.use('/profile-views', profileViews);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = jwt.sign({ user: { id: viewerId } }, process.env.JWT_SECRET);
  const post = (id, auth = true) => fetch(`http://127.0.0.1:${server.address().port}/profile-views/${id}`, {
    method: 'POST', headers: auth ? { Authorization: `Bearer ${token}` } : {}
  });
  assert.equal((await post(targetId, false)).status, 401);
  assert.equal((await post(viewerId)).status, 400);
  match = false;
  assert.equal((await post(targetId)).status, 404);
  match = true;
  target = { ...target, blockedUsers: [viewerId] };
  assert.equal((await post(targetId)).status, 404);
  target = { ...target, blockedUsers: [] };
  viewer = { ...viewer, profilePrivacy: { incognito: true } };
  assert.equal((await post(targetId)).status, 204);
  assert.equal(queued, 0);
  viewer = { ...viewer, profilePrivacy: {} };
  assert.equal((await post(targetId)).status, 204);
  assert.equal(queued, 1);
});
