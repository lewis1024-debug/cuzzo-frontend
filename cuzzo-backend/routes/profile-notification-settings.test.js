import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import profileRoutes from './profile.js';
import BlockedWord from '../models/BlockedWord.js';
import Report from '../models/Report.js';

test('email notification preference is validated and persisted', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const userId = '507f1f77bcf86cd799439011';
  t.mock.method(User, 'exists', async () => true);
  let saved;
  t.mock.method(User, 'findByIdAndUpdate', (_id, update) => ({
    select: async () => {
      saved = update.$set['preferences.emailNotifications'];
      return { preferences: { emailNotifications: saved } };
    }
  }));
  const app = express();
  app.use(express.json());
  app.use('/profile', profileRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });

  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const patch = (value) => fetch(`http://127.0.0.1:${server.address().port}/profile/settings`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailNotifications: value })
  });
  assert.equal((await patch('false')).status, 400);
  assert.equal(saved, undefined);
  const disabled = await patch(false);
  assert.equal(disabled.status, 200);
  assert.equal((await disabled.json()).emailNotifications, false);
  assert.equal(saved, false);
  assert.equal((await patch(true)).status, 200);
  assert.equal(saved, true);
});

test('chat style is validated, saved to the account and returned only once saved', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const userId = '507f1f77bcf86cd799439011';
  t.mock.method(User, 'exists', async () => true);
  let stored = { _id: userId };
  t.mock.method(User, 'findById', () => ({ select: async () => User.hydrate({ ...stored }) }));
  t.mock.method(User, 'findByIdAndUpdate', (_id, update) => ({
    select: async () => User.hydrate(stored = { ...stored, ...update.$set })
  }));
  const app = express();
  app.use(express.json());
  app.use('/profile', profileRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const settings = (body) => fetch(`http://127.0.0.1:${server.address().port}/profile/settings`, {
    method: body ? 'PATCH' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const chatFields = async () => {
    const { chatWallpaper, chatBubbleColor, chatFontSize } = await (await settings()).json();
    return JSON.parse(JSON.stringify({ chatWallpaper, chatBubbleColor, chatFontSize }));
  };
  assert.deepEqual(await chatFields(), {});
  for (const invalid of [{ chatWallpaper: 'Lava' }, { chatBubbleColor: 'pink' }, { chatFontSize: 'Huge' }]) {
    assert.equal((await settings(invalid)).status, 400);
  }
  assert.equal((await settings({ chatWallpaper: 'Galaxy', chatBubbleColor: 'Gold' })).status, 200);
  assert.equal((await settings({ chatFontSize: 'Large' })).status, 200);
  assert.deepEqual(await chatFields(), { chatWallpaper: 'Galaxy', chatBubbleColor: 'Gold', chatFontSize: 'Large' });
});

test('updating a bio saves it and flags matching blocked content', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const userId = '507f1f77bcf86cd799439011';
  let savedBio;
  let report;
  t.mock.method(User, 'exists', async () => true);
  t.mock.method(User, 'findById', () => ({ select: async () => ({ bio: 'Old bio', photos: [] }) }));
  t.mock.method(User, 'findByIdAndUpdate', (_id, update) => ({
    select: async () => { savedBio = update.bio; return { bio: savedBio }; }
  }));
  t.mock.method(BlockedWord, 'find', () => ({ select: () => ({ lean: async () => [{ word: 'unsafe' }] }) }));
  t.mock.method(Report, 'create', async (value) => { report = value; });
  const app = express();
  app.use(express.json());
  app.use('/profile', profileRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const response = await fetch(`http://127.0.0.1:${server.address().port}/profile/update`, {
    method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ bio: 'An UnSaFe bio' })
  });
  assert.equal(response.status, 200);
  assert.equal(savedBio, 'An UnSaFe bio');
  assert.equal(report.reportedUser, userId);
  assert.equal(report.contentType, 'bio');
  assert.equal(report.reason, 'Auto-flagged: blocked content');
});
