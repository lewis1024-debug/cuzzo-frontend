import assert from 'node:assert/strict';
import test from 'node:test';
import { formatLastSeen } from './presence.js';

test('last seen is worded by how long ago the day was', () => {
  const now = new Date(2026, 11, 28, 23, 30);
  assert.match(formatLastSeen(new Date(2026, 11, 28, 23, 15), now), /^Last seen: Today 11:15\sPM$/);
  assert.equal(formatLastSeen(new Date(2026, 11, 27, 23, 59), now), 'Last seen: Yesterday');
  assert.equal(formatLastSeen(new Date(2026, 11, 20, 8, 0), now), 'Last seen: 20/12/2026');
  assert.equal(formatLastSeen(null, now), 'Offline');
});
