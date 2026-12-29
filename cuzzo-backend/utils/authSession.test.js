import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { fakeSessions } from '../testUtils/fakeSessions.js';
import { SESSION_IDLE_MS, SESSION_LIFETIME_MS, SESSION_MAX_AGE_MS, authenticateSession, recordSessionActivity, refreshSession } from './authSession.js';

const userId = '507f1f77bcf86cd799439011';
const sid = String(new mongoose.Types.ObjectId());

test('accepts only live, correctly signed, current-version sessions', async (t) => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  const { sessions, versions } = fakeSessions(t);
  const sign = (payload, options = { expiresIn: '1h' }, secret = 'test-secret') => jwt.sign(payload, secret, options);
  const token = sign({ user: { id: userId }, sid, tv: 0 });
  const reset = () => sessions.set(sid, {
    _id: sid, user: userId, lastActivity: new Date(), expiresAt: new Date(Date.now() + 60_000)
  });

  assert.equal(await authenticateSession(token), null);
  reset();
  assert.equal((await authenticateSession(token)).session._id, sid);
  assert.equal(await authenticateSession(sign({ user: { id: userId }, sid }, undefined, 'wrong')), null);
  assert.equal(await authenticateSession(sign({ user: { id: userId }, sid }, { expiresIn: -1 })), null);
  assert.equal(await authenticateSession(sign({ user: { id: '507f1f77bcf86cd799439099' }, sid })), null);
  assert.equal(await authenticateSession(sign({ purpose: 'logout-all', userId })), null);
  // Tokens from before session records are still accepted until they expire.
  assert.equal((await authenticateSession(sign({ user: { id: userId } }))).session._id, null);

  sessions.get(sid).lastActivity = new Date(Date.now() - SESSION_IDLE_MS - 1);
  assert.equal(await authenticateSession(token), null);
  assert.equal(await recordSessionActivity(sid, userId), null);
  reset();
  assert.ok(await recordSessionActivity(sid, userId));
  assert.ok(sessions.get(sid).expiresAt.getTime() > Date.now() + SESSION_LIFETIME_MS - 1000);

  // An expired token can be swapped for a new one only while its session is live.
  const expired = sign({ user: { id: userId }, sid, tv: 0 }, { expiresIn: -1 });
  const refreshed = await refreshSession(expired);
  assert.equal((await authenticateSession(refreshed.token)).session._id, sid);
  assert.equal(await refreshSession(sign({ user: { id: userId }, sid }, { expiresIn: -1 }, 'wrong')), null);
  assert.equal(await refreshSession(sign({ user: { id: userId } }, { expiresIn: -1 })), null);
  sessions.get(sid).lastActivity = new Date(Date.now() - SESSION_IDLE_MS - 1);
  assert.equal(await refreshSession(expired), null);
  sessions.delete(sid);
  assert.equal(await refreshSession(expired), null);
  reset();

  // However active, a session ends 30 days after the login recorded in its id.
  const loginAt = (msAgo) => {
    const id = String(mongoose.Types.ObjectId.createFromTime((Date.now() - msAgo) / 1000));
    sessions.set(id, { _id: id, user: userId, lastActivity: new Date(), expiresAt: new Date(Date.now() + 60_000) });
    return { id, token: sign({ user: { id: userId }, sid: id }, { expiresIn: '7d' }) };
  };
  const nearEnd = loginAt(SESSION_MAX_AGE_MS - 60 * 60 * 1000);
  const last = await refreshSession(nearEnd.token);
  assert.ok(jwt.decode(last.token).exp - jwt.decode(last.token).iat <= 60 * 60);
  assert.ok(sessions.get(nearEnd.id).expiresAt.getTime() <= Date.now() + 60 * 60 * 1000);
  const tooOld = loginAt(SESSION_MAX_AGE_MS + 1000);
  assert.equal(await authenticateSession(tooOld.token), null);
  assert.equal(await recordSessionActivity(tooOld.id, userId), null);
  assert.equal(await refreshSession(tooOld.token), null);

  versions.set(userId, 1);
  assert.equal(await refreshSession(expired), null);
  assert.equal(await authenticateSession(token), null);
  assert.equal(await authenticateSession(sign({ user: { id: userId } })), null);
  assert.ok(await authenticateSession(sign({ user: { id: userId }, sid, tv: 1 })));
});
