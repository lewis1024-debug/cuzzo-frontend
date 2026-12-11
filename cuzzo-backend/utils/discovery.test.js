import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countSharedInterests,
  distanceBetweenCoordinatesKm,
  hasProfilePhoto
} from './discovery.js';

test('counts distinct shared interests without case sensitivity', () => {
  assert.equal(countSharedInterests(['Music', 'music', 'Travel'], ['MUSIC', 'travel', 'Books']), 2);
});

test('calculates distance between coordinates in kilometers', () => {
  const distance = distanceBetweenCoordinatesKm(
    { latitude: 0, longitude: 0 },
    { latitude: 0, longitude: 1 }
  );
  assert.ok(distance > 111 && distance < 112);
});

test('recognizes uploaded photos but not the default placeholder', () => {
  assert.equal(hasProfilePhoto({ profilePic: 'https://via.placeholder.com/profile' }), false);
  assert.equal(hasProfilePhoto({ profilePic: 'https://cdn.example.com/photo.jpg' }), true);
  assert.equal(hasProfilePhoto({ photos: ['', 'https://cdn.example.com/gallery.jpg'] }), true);
});
