import assert from 'node:assert/strict';
import test from 'node:test';
import Setting from '../models/Setting.js';
import AppSettings from '../models/AppSettings.js';
import { getPublicAnnouncement, getSignupsEnabled, seedSignupSetting } from './appSettings.js';

test('signup setting seeds from legacy state without overwriting an existing setting', async (t) => {
  let setting = null;
  let legacy = { signupsEnabled: false };
  t.mock.method(Setting, 'init', async () => {});
  t.mock.method(Setting, 'findOne', () => ({ lean: async () => setting }));
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => legacy }));
  t.mock.method(Setting, 'updateOne', async (_filter, update) => {
    setting ||= { value: update.$setOnInsert.value };
  });
  await seedSignupSetting();
  assert.equal(setting.value, false);
  legacy = { signupsEnabled: true };
  await seedSignupSetting();
  assert.equal(await getSignupsEnabled(), false);
  setting = null;
  legacy = null;
  await seedSignupSetting();
  assert.equal(await getSignupsEnabled(), true);
  setting = { value: 'false' };
  await assert.rejects(getSignupsEnabled(), /Invalid signupsEnabled/);
});

test('public announcement withholds the text until the banner is enabled', async (t) => {
  let stored = { announcementText: 'Draft', announcementType: 'warning' };
  t.mock.method(AppSettings, 'findById', () => ({ lean: async () => stored }));
  assert.deepEqual(await getPublicAnnouncement(), { announcementText: '', announcementEnabled: false, announcementType: 'warning' });
  stored = { ...stored, announcementEnabled: true };
  assert.deepEqual(await getPublicAnnouncement(), stored);
});
