import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import routes from './notifications.js';

test('notification list and read actions are scoped to the signed-in user', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const userId = '507f1f77bcf86cd799439011';
  const itemId = '507f1f77bcf86cd799439012';
  let readFilter;
  t.mock.method(User, 'exists', async () => true);
  t.mock.method(Notification, 'find', (filter) => {
    assert.equal(filter.userId, userId);
    return { sort: () => ({ limit: () => ({ lean: async () => [{ _id: itemId, isRead: false }] }) }) };
  });
  t.mock.method(Notification, 'countDocuments', async (filter) => { assert.equal(filter.userId, userId); return 1; });
  t.mock.method(Notification, 'findOneAndUpdate', async (filter) => { readFilter = filter; return { _id: itemId }; });
  const app = express();
  app.use('/notifications', routes);
  const server = await new Promise((resolve) => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const url = `http://127.0.0.1:${server.address().port}/notifications`;
  const headers = { Authorization: `Bearer ${token}` };
  const list = await (await fetch(url, { headers })).json();
  assert.equal(list.unreadCount, 1);
  assert.equal(list.notifications[0]._id, itemId);
  assert.equal((await fetch(`${url}/${itemId}/read`, { method: 'PUT', headers })).status, 200);
  assert.deepEqual(readFilter, { _id: itemId, userId });

  let seenFilter;
  t.mock.method(Notification, 'updateMany', async (filter) => { seenFilter = filter; return {}; });
  assert.equal((await fetch(`${url}/seen`, { method: 'POST', headers })).ok, true);
  assert.equal(seenFilter.userId, userId);
});
