import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { buildPlan, findLocalServers, getCleanupMongoUri, parseArgs, runCleanup } from './cleanForLaunch.js';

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

const noLocalServer = async () => [];

test('cleanup uses only MONGODB_URI, even when the legacy variable exists', () => {
  assert.equal(getCleanupMongoUri({ MONGODB_URI: 'configured-uri', MONGO_URI: 'other-uri' }), 'configured-uri');
  assert.throws(() => getCleanupMongoUri({ MONGO_URI: 'legacy-uri' }), /MONGODB_URI/);
});

test('dry run lists known and nested user data without writing or deleting', async () => {
  const db = fakeDatabase({
    users: [{ _id: 'u1', email: 'user@example.test' }],
    messages: [{ _id: 'm1' }],
    extras: [{ _id: 'e1', nested: [{ senderId: 'old-user' }] }, { _id: 'e2', title: 'keep' }],
    supportcomplaints: [{ _id: 's1', email: 'USER@example.test' }, { _id: 's2', email: 'other@example.test' }],
    appsettings: [{ _id: 'config', value: true }]
  });
  const output = [];
  const result = await runCleanup(db, { findServers: noLocalServer, log: (line) => output.push(line), saveBackup: () => assert.fail('unexpected backup') });
  assert.equal(result.deleted, false);
  assert.deepEqual(db.deletions, []);
  assert.match(output.join('\n'), /messages: 1 to delete/);
  assert.match(output.join('\n'), /extras: 1 to delete/);
  assert.match(output.join('\n'), /supportcomplaints: 1 to delete/);
  assert.match(output.join('\n'), /appsettings: 0 to delete/);
  assert.doesNotMatch(output.join('\n'), /user@example\.test/i);
});

test('only the exact confirmation enables deletion; ambiguous protected data blocks it', async () => {
  assert.deepEqual(parseArgs([]), { confirm: false, force: false });
  assert.deepEqual(parseArgs(['--force']), { confirm: false, force: true });
  assert.deepEqual(parseArgs(['--confirm', 'DELETE_ALL_USERS', '--force']), { confirm: true, force: true });
  assert.deepEqual(parseArgs(['--force', '--confirm', 'DELETE_ALL_USERS']), { confirm: true, force: true });
  assert.throws(() => parseArgs(['--confirm']));
  assert.throws(() => parseArgs(['--force', '--force']));
  assert.throws(() => parseArgs(['--confirm', 'DELETE_ALL_USERS', '--extra']));
  for (const data of [
    { users: [{ _id: 'u1' }], adminsettings: [{ _id: 'c1', ownerId: 'u1' }] },
    { users: [{ _id: 'u1' }], notifications: [{ _id: 'n1', message: 'ambiguous' }] }
  ]) {
    const db = fakeDatabase(data);
    await assert.rejects(runCleanup(db, { confirm: true, findServers: noLocalServer, log() {}, saveBackup: () => assert.fail('unexpected backup') }), /blocked/i);
    assert.deepEqual(db.deletions, []);
  }
});

test('separate and legacy admin accounts are preserved while ordinary user data is removed', async () => {
  const db = fakeDatabase({
    users: [{ _id: 'u1', email: 'user@example.test' }, { _id: 'a1', email: 'admin@example.test', role: 'Admin' }],
    admins: [{ _id: 'a2' }],
    adminlogs: [{ _id: 'audit', userId: 'u1' }],
    messages: [{ _id: 'm1' }], chats: [{ _id: 'c1' }], matches: [{ _id: 'match1' }]
  });
  let backup;
  await runCleanup(db, { confirm: true, findServers: noLocalServer, log() {}, saveBackup: async (_filename, data) => { backup = data; } });
  assert.deepEqual(db.collections.users.map((user) => user._id), ['a1']);
  assert.deepEqual(db.collections.admins.map((admin) => admin._id), ['a2']);
  assert.deepEqual(db.collections.adminlogs.map((entry) => entry._id), ['audit']);
  for (const collection of ['messages', 'chats', 'matches']) assert.deepEqual(db.collections[collection], []);
  assert.deepEqual(backup.userEmails, ['user@example.test']);
});

test('a running local server blocks deletion unless forced, but never blocks dry runs', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1' }] });
  const findServers = async () => [1234];
  const output = [];
  await runCleanup(db, { findServers, log: (line) => output.push(line) });
  assert.match(output.join('\n'), /Local Cuzzo server running/);
  await assert.rejects(runCleanup(db, { confirm: true, findServers, log() {}, saveBackup: () => assert.fail('unexpected backup') }), /Stop the local server/);
  assert.deepEqual(db.deletions, []);
  await runCleanup(db, { confirm: true, force: true, findServers: () => assert.fail('unexpected server check'), log() {}, saveBackup: async () => {} });
  assert.deepEqual(db.collections.users, []);
});

test('a server starting after backup stops deletion', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1' }] });
  let checks = 0;
  await assert.rejects(runCleanup(db, {
    confirm: true, findServers: async () => ++checks === 1 ? [] : [1234], log() {}, saveBackup: async () => {}
  }), /Stop the local server/);
  assert.deepEqual(db.deletions, []);
});

test('Windows process check identifies a local API and stops identifying it after exit', { skip: process.platform !== 'win32', timeout: 45000 }, async (t) => {
  const source = `const http = require('node:http');
    const server = http.createServer((_req, res) => res.end('Cuzzo API is running 🔥'));
    server.listen(0, '127.0.0.1', () => console.log('ready'));
    process.stdin.resume();
    process.stdin.on('end', () => server.close());
    setTimeout(() => server.close(), 40000).unref();`;
  const child = spawn(process.execPath, ['-e', source, 'server.js'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  t.after(() => { if (!child.stdin.destroyed) child.stdin.end(); });
  await once(child.stdout, 'data');
  assert.ok((await findLocalServers()).includes(child.pid));
  const exited = once(child, 'exit');
  child.stdin.end();
  await exited;
  assert.equal((await findLocalServers()).includes(child.pid), false);
});

test('backup failure stops all deletion', async () => {
  const db = fakeDatabase({ users: [{ _id: 'u1', email: 'user@example.test' }], messages: [{ _id: 'm1' }] });
  await assert.rejects(runCleanup(db, {
    confirm: true, findServers: noLocalServer, log() {}, saveBackup: async () => { throw new Error('disk full'); }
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
    confirm: true, findServers: noLocalServer, log: (line) => output.push(line),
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
    confirm: true, findServers: noLocalServer, log() {},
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
  await assert.rejects(runCleanup(db, { confirm: true, findServers: noLocalServer, log() {}, saveBackup: async () => {} }), /incomplete/i);
  const plan = await buildPlan(db, [{ _id: 'u1' }]);
  assert.equal(plan.entries.find((entry) => entry.name === 'extras').ids.length, 1);
});
