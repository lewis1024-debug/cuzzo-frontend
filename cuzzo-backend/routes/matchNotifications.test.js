import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Match from '../models/Match.js';
import User from '../models/User.js';
import matchNotifications, { isNewMatchForUser } from './matchNotifications.js';

test('new matches remain unseen independently for each user, without flagging legacy matches', () => {
  const firstUser = new mongoose.Types.ObjectId();
  const secondUser = new mongoose.Types.ObjectId();
  const match = new Match({ users: [firstUser, secondUser] });
  assert.equal(isNewMatchForUser(match, firstUser.toString()), true);
  match.seenBy.push(firstUser);
  assert.equal(isNewMatchForUser(match, firstUser.toString()), false);
  assert.equal(isNewMatchForUser(match, secondUser.toString()), true);
  assert.equal(isNewMatchForUser({}, firstUser.toString()), false);
});

test('marks only the authenticated user’s requested matches as seen', async (t) => {
  t.mock.method(User, 'hasNewerTokenVersion', async () => false);
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const userId = new mongoose.Types.ObjectId().toString();
  t.mock.method(User, 'exists', async () => true);
  const matchId = new mongoose.Types.ObjectId().toString();
  let update;
  t.mock.method(Match, 'updateMany', async (filter, change) => {
    update = { filter, change };
  });

  const app = express();
  app.use(express.json());
  app.use('/api/matches', matchNotifications);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/matches/seen`;
  const token = jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
  const post = (body, authorized = true) => fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authorized ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  });

  assert.equal((await post({ matchIds: [matchId] }, false)).status, 401);
  assert.equal((await post({ matchIds: ['invalid'] })).status, 400);
  assert.equal(update, undefined);
  assert.equal((await post({ matchIds: [matchId] })).status, 200);
  assert.deepEqual(update, {
    filter: { _id: { $in: [matchId] }, users: userId },
    change: { $addToSet: { seenBy: userId } }
  });
});
