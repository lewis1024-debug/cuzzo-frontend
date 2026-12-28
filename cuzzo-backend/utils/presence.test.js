import assert from 'node:assert/strict';
import test from 'node:test';
import { presenceOf } from './presence.js';

const now = Date.now();
const minutesAgo = (minutes) => new Date(now - minutes * 60 * 1000);

test('online needs the online flag and a heartbeat within two minutes', () => {
  assert.equal(presenceOf({ isOnline: true, lastSeenAt: minutesAgo(1) }, now).isOnline, true);
  assert.equal(presenceOf({ isOnline: true, lastSeenAt: minutesAgo(5) }, now).isOnline, false);
  assert.equal(presenceOf({ isOnline: false, lastSeenAt: minutesAgo(1) }, now).isOnline, false);
  assert.equal(presenceOf({ isOnline: true }, now).isOnline, false);
});

test('hidden status reveals neither online nor last seen', () => {
  const user = { isOnline: true, lastSeenAt: minutesAgo(0), preferences: { showOnlineStatus: false } };
  assert.deepEqual(presenceOf(user, now), { isOnline: false, lastSeenAt: null, showOnlineStatus: false });
});
