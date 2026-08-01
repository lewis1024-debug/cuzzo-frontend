import test from 'node:test';
import assert from 'node:assert/strict';
import { rankProfilesByLocation } from './locationData.js';

test('ranks same country and state matches before other profiles', () => {
  const profiles = [
    { _id: '1', country: 'Ghana', state: 'Accra' },
    { _id: '2', country: 'Nigeria', state: 'Lagos' },
    { _id: '3', country: 'Nigeria', state: 'Abuja' },
    { _id: '4', country: 'Nigeria' }
  ];

  const ranked = rankProfilesByLocation(profiles, { country: 'Nigeria', state: 'Lagos' });

  assert.equal(ranked[0]._id, '2');
  assert.equal(ranked[1]._id, '3');
  assert.equal(ranked[2]._id, '4');
  assert.equal(ranked[3]._id, '1');
});
