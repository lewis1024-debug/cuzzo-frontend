import test from 'node:test';
import assert from 'node:assert/strict';
import { getOptionalProfileImage } from './avatar.js';

test('optional third-party placeholders require consent', () => {
  assert.match(getOptionalProfileImage('', 'Ada', 'profile/1', false), /^data:image\/svg\+xml/);
  assert.match(getOptionalProfileImage('', 'Ada', 'profile/1', undefined), /^data:image\/svg\+xml/);
  assert.equal(getOptionalProfileImage('', 'Ada', 'profile/1', true), 'https://i.pravatar.cc/400?u=profile%2F1');
  assert.equal(getOptionalProfileImage('/uploaded.jpg', 'Ada', 'profile/1', false), '/uploaded.jpg');
});
