import test from 'node:test';
import assert from 'node:assert/strict';
import { countryOptions, formatProfileLocation, getStateOptions, rankProfilesByLocation, updateLocationFields } from './locationData.js';

test('changing country or an existing state clears dependent location fields', () => {
  const form = { country: 'Canada', state: 'Ontario', location: 'Toronto', name: 'Sam' };
  assert.deepEqual(updateLocationFields(form, 'country', 'Nigeria'), { ...form, country: 'Nigeria', state: '', location: '' });
  assert.deepEqual(updateLocationFields(form, 'state', 'Alberta'), { ...form, state: 'Alberta', location: '' });
  assert.deepEqual(updateLocationFields({ ...form, state: '' }, 'state', 'Ontario'), form);
  assert.deepEqual(updateLocationFields(form, 'name', 'Alex'), { ...form, name: 'Alex' });
});

test('formats city, state and country consistently while respecting local privacy', () => {
  const location = { location: 'Toronto', state: 'Ontario', country: 'Canada' };
  assert.equal(formatProfileLocation(location), 'Toronto, Ontario, Canada');
  assert.equal(formatProfileLocation(location, false), 'Canada');
  assert.equal(formatProfileLocation({ location: 'Lagos', state: 'lagos', country: 'Nigeria' }), 'Lagos, Nigeria');
  assert.equal(formatProfileLocation({ state: 'Lagos', country: 'Nigeria' }), 'Lagos, Nigeria');
});

test('provides country-specific subdivisions for every supported country', () => {
  for (const country of countryOptions) {
    const regions = getStateOptions(country);
    if (country === 'Vatican City') {
      assert.deepEqual(regions, ['Other']);
    } else {
      assert.ok(regions.length > 1, `${country} has no subdivisions`);
    }
  }
  assert.ok(getStateOptions('Nigeria').includes('Lagos'));
  assert.ok(getStateOptions('Nigeria').includes('Zamfara'));
  assert.ok(getStateOptions('United States').includes('Texas'));
  assert.ok(!getStateOptions('Canada').includes('Texas'));
  assert.ok(getStateOptions('Canada').includes('Ontario'));
  assert.equal(getStateOptions('Congo (Democratic Republic)').length, 27);
});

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
