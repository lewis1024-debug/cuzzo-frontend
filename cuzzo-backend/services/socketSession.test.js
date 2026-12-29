import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import AuthSession from '../models/AuthSession.js';
import { fakeSessions } from '../testUtils/fakeSessions.js';
import { SESSION_MAX_AGE_MS } from '../utils/authSession.js';
import { SOCKET_RECHECK_MS, watchSocketSession } from './socketSession.js';

const userId = '507f1f77bcf86cd799439011';

test('open sockets are disconnected only once their session is no longer valid', async (t) => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.now() });
  t.mock.method(console, 'error', () => {});
  const { sessions, versions } = fakeSessions(t);

  const open = ({ loginAgeMs = 0, withSession = true, expiresIn = '7d' } = {}) => {
    // createFromTime repeats ids within a second, so it is only used to backdate a login.
    const sid = String(loginAgeMs
      ? mongoose.Types.ObjectId.createFromTime((Date.now() - loginAgeMs) / 1000)
      : new mongoose.Types.ObjectId());
    sessions.set(sid, { _id: sid, user: userId, lastActivity: new Date(), expiresAt: new Date(Date.now() + 86_400_000) });
    const socket = new EventEmitter();
    socket.handshake = { auth: { token: jwt.sign({ user: { id: userId }, ...(withSession ? { sid } : {}) }, process.env.JWT_SECRET, { expiresIn }) } };
    socket.data = { sessionId: withSession ? sid : null };
    socket.connected = true;
    socket.disconnect = () => { socket.connected = false; socket.emit('disconnect'); };
    watchSocketSession(socket);
    return { socket, session: sessions.get(sid), sid };
  };
  const recheck = async () => {
    t.mock.timers.tick(SOCKET_RECHECK_MS);
    await new Promise((resolve) => setImmediate(resolve));
  };
  const heartbeat = (...connections) => connections.forEach(({ session }) => { session.lastActivity = new Date(); });

  // The token expires before the first recheck, but the session is still live.
  const active = open({ expiresIn: '1m' });
  const idle = open();
  const loggedOut = open();
  const tooOld = open({ loginAgeMs: SESSION_MAX_AGE_MS - 60_000 });
  const withoutRecord = open({ withSession: false, expiresIn: '1m' });

  sessions.delete(loggedOut.sid);
  heartbeat(active, tooOld);
  await recheck();
  assert.deepEqual(
    [active, idle, loggedOut, tooOld, withoutRecord].map(({ socket }) => socket.connected),
    [true, true, false, false, false]
  );

  heartbeat(active);
  await recheck();
  heartbeat(active);
  await recheck();
  assert.equal(idle.socket.connected, false);
  assert.equal(active.socket.connected, true);

  // A database error is not evidence that the session ended.
  const lookup = t.mock.method(AuthSession, 'findOne', () => ({ lean: async () => { throw new Error('database down'); } }));
  await recheck();
  assert.equal(active.socket.connected, true);
  lookup.mock.restore();

  versions.set(userId, 1);
  heartbeat(active);
  await recheck();
  assert.equal(active.socket.connected, false);
});
