import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlan, parseArgs, runCleanup } from './cleanForLaunch.js';

function fakeDatabase(data) {
  const collections = structuredClone(data);
  const deletions = [];
  return {
    databaseName: 'test',
    collections,
    deletions,
    listCollections: () => ({ toArray: async () => Object.keys(collections).map((name) => ({ name, type: 'collection' })) }),
    collection(name) {
      return {
        find() {
          const documents = collections[name] || [];
          return {
            toArray: async () => structuredClone(documents),
            async *[Symbol.asyncIterator]() {
              for (const document of documents) yield structuredClone(document);
            }
          };
        },
        async deleteMany(filter) {
          deletions.push(name);
          const ids = new Set(filter._id.$in);
          const before = collections[name].length;
          collections[name] = collections[name].filter((doc) =>
            !ids.has(doc._id) || (name === 'users' && /^\s*admin\s*$/i.test(doc.role || ''))
          );
          return { deletedCount: before - collections[name].length };
        }
      };
    }
  };
}

test('dry run lists known and nested user data without writing or deleting', async () => {
  const db = fakeDatabase({
    users: [{ _id: 'u1', email: 'user@example.test' }],
    messages: [{ _id: 'm1' }],
    extras: [{ _id: 'e1', nested: [{ senderId: 'old-user' }] }, { _id: 'e2', title: 'keep' }],
    supportcomplaints: [{ _id: 's1', email: 'USER@example.test' }, { _id: 's2', email: 'other@example.test' }],
    appsettings: [{ _id: 'config', value: true }]
  });
  const output = [];
  const result = await runCleanup(db, { log: (line) => output.push(line), saveBackup: () => assert.fail('unexpected backup') });
  assert.equal(result.deleted, false);
  assert.deepEqual(db.deletions, []);
  assert.match(output.join('\n'), /messages: 1 to delete/);
  assert.match(output.join('\n'), /extras: 1 to delete/);
  assert.match(output.join('\n'), /supportcomplaints: 1 to delete/);
  assert.match(output.join('\n'), /appsettings: 0 to delete/);
  assert.doesNotMatch(output.join('\n'), /user@example\.test/i);
});

test('only the exact confirmation enables deletion; admins and ambiguous protected data block it', async () => {
  assert.equal(parseArgs([]), false);
  assert.equal(parseArgs(['--confirm', 'DELETE_ALL_USERS']), true);
  assert.throws(() => parseArgs(['--confirm']));
  assert.throws(() => parseArgs(['--confirm', 'DELETE_ALL_USERS', '--extra']));
  for (const data of [
    { users: [{ _id: 'u1', role: 'Admin' }] },
    { users: [{ _id: 'u1' }], adminsettings: [{ _id: 'c1', ownerId: 'u1' }] },
    { users: [{ _id: 'u1' }], notifications: [{ _id: 'n1', message: 'ambiguous' }] }
  ]) {
    const db = fakeDatabase(data);
    await assert.rejects(runCleanup(db, { confirm: true, log() {}, saveBackup: () => assert.fail('unexpected backup') }), /blocked/i);
    assert.deepEqual(db.deletions, []);
  }
});

test('backup failure stops all deletion', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1', email: 'user@example.test' }], messages: [{ _id: 'm1' }] });
  await assert.rejects(runCleanup(db, {
    confirm: true, log() {}, saveBackup: async () => { throw new Error('disk full'); }
  }), /disk full/);
  assert.deepEqual(db.deletions, []);
});

test('confirmed cleanup backs up emails and counts, removes selected records, and preserves unrelated data', async () => {
  const db = fakeDatabase({
    users: [{ _id: 'u1', email: 'user@example.test' }],
    chats: [{ _id: 'c1' }],
    extras: [{ _id: 'e1', senderId: 'u1' }, { _id: 'e2', title: 'keep' }],
    supportcomplaints: [{ _id: 's1', email: 'user@example.test' }, { _id: 's2', email: 'other@example.test' }],
    adminsettings: [{ _id: 'setting', value: 'keep' }]
  });
  let backup;
  const output = [];
  const result = await runCleanup(db, {
    confirm: true, log: (line) => output.push(line),
    saveBackup: async (filename, contents) => {
      assert.match(filename, /backup-before-cleanup-.*\.json$/);
      assert.deepEqual(db.deletions, []);
      backup = contents;
    }
  });
  assert.equal(result.deleted, true);
  assert.deepEqual(backup.userEmails, ['user@example.test']);
  assert.equal(backup.collections.find((entry) => entry.name === 'chats').toDelete, 1);
  assert.deepEqual(db.collections.users, []);
  assert.deepEqual(db.collections.chats, []);
  assert.deepEqual(db.collections.extras.map((doc) => doc._id), ['e2']);
  assert.deepEqual(db.collections.supportcomplaints.map((doc) => doc._id), ['s2']);
  assert.equal(db.collections.adminsettings.length, 1);
  assert.equal(db.deletions.at(-1), 'users');
  assert.match(output.join('\n'), /Database is empty and ready for launch/);
});

test('a change after backup blocks deletion', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1', email: 'user@example.test' }] });
  await assert.rejects(runCleanup(db, {
    confirm: true, log() {},
    saveBackup: async () => { db.collections.users.push({ _id: 'u2', email: 'new@example.test' }); }
  }), /changed after backup/);
  assert.deepEqual(db.deletions, []);
});

test('verification detects remaining references using the backed-up users', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1' }], extras: [] });
  const originalCollection = db.collection;
  db.collection = (name) => {
    const collection = originalCollection(name);
    if (name === 'users') {
      const deleteUsers = collection.deleteMany;
      collection.deleteMany = async (filter) => {
        const result = await deleteUsers(filter);
        db.collections.extras.push({ _id: 'late', owner: 'u1' });
        return result;
      };
    }
    return collection;
  };
  await assert.rejects(runCleanup(db, { confirm: true, log() {}, saveBackup: async () => {} }), /incomplete/i);
  const plan = await buildPlan(db, [{ _id: 'u1' }]);
  assert.equal(plan.entries.find((entry) => entry.name === 'extras').ids.length, 1);
});
