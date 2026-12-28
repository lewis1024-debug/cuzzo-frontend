import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import Chat from '../models/Chat.js';
import ChatDocument from '../models/ChatDocument.js';
import Message from '../models/Message.js';
import Match from '../models/Match.js';
import Swipe from '../models/Swipe.js';
import Report from '../models/Report.js';
import EmailPreference from '../models/EmailPreference.js';
import EmailQueue from '../models/EmailQueue.js';
import EmailLog from '../models/EmailLog.js';
import EmailNotification from '../models/EmailNotification.js';
import SupportComplaint from '../models/SupportComplaint.js';
import Notification from '../models/Notification.js';
import LoginActivity from '../models/LoginActivity.js';
import { deleteUserData } from './adminUsers.js';
import { seedAdmin } from './adminSeed.js';

test('admin passwords are hashed and bootstrap creates only one account', async (t) => {
  const saved = {};
  t.mock.method(Admin.collection, 'insertOne', async (doc) => { saved.password = doc.password; return { acknowledged: true, insertedId: doc._id }; });
  const admin = new Admin({ name: 'Admin', email: 'admin@example.test', password: 'strong-test-password' });
  await admin.save();
  assert.notEqual(saved.password, 'strong-test-password');
  assert.equal(await bcrypt.compare('strong-test-password', saved.password), true);

  const oldEmail = process.env.ADMIN_EMAIL;
  const oldPassword = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_EMAIL = 'admin@example.test';
  process.env.ADMIN_PASSWORD = 'strong-test-password';
  t.after(() => {
    if (oldEmail === undefined) delete process.env.ADMIN_EMAIL; else process.env.ADMIN_EMAIL = oldEmail;
    if (oldPassword === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = oldPassword;
  });
  let created = 0;
  let exists = false;
  t.mock.method(Admin, 'init', async () => {});
  t.mock.method(Admin, 'exists', async () => exists);
  t.mock.method(Admin, 'create', async () => { created += 1; exists = true; });
  await seedAdmin();
  await seedAdmin();
  assert.equal(created, 1);
});

test('manual admin reseed replaces credentials and revokes sessions while startup leaves them alone', async (t) => {
  const previous = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
  process.env.ADMIN_EMAIL = 'NEW@example.test';
  process.env.ADMIN_PASSWORD = 'new-strong-password';
  t.after(() => {
    if (previous.email === undefined) delete process.env.ADMIN_EMAIL; else process.env.ADMIN_EMAIL = previous.email;
    if (previous.password === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = previous.password;
  });
  const admin = new Admin({ _id: new mongoose.Types.ObjectId(), name: 'Admin', email: 'old@example.test', password: 'old-password-hash' });
  admin.$isNew = false;
  let update;
  let revokedFor;
  t.mock.method(Admin, 'init', async () => {});
  t.mock.method(Admin, 'exists', async () => ({ _id: admin._id }));
  t.mock.method(Admin, 'findOne', () => ({ select: async () => admin }));
  t.mock.method(AdminSession, 'deleteMany', async (filter) => { revokedFor = filter.adminId; });
  t.mock.method(Admin.collection, 'updateOne', async (_filter, changes) => { update = changes; return { acknowledged: true, matchedCount: 1 }; });
  assert.equal(await seedAdmin(), 'unchanged');
  assert.equal(update, undefined);
  assert.equal(await seedAdmin({ updateExisting: true }), 'updated');
  assert.equal(String(revokedFor), String(admin._id));
  assert.equal(update.$set.email, 'new@example.test');
  assert.notEqual(update.$set.password, process.env.ADMIN_PASSWORD);
  assert.equal(await bcrypt.compare(process.env.ADMIN_PASSWORD, update.$set.password), true);
});

test('account deletion revokes access and removes related records, retaining unowned media', async (t) => {
  const id = new mongoose.Types.ObjectId().toString();
  const calls = [];
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ email: 'member@example.test' }) }) }));
  t.mock.method(User, 'findByIdAndUpdate', async () => ({ _id: id }));
  t.mock.method(User, 'updateMany', async () => { calls.push('user-links'); });
  t.mock.method(User, 'deleteOne', async () => { calls.push('user'); });
  t.mock.method(ChatDocument, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  t.mock.method(Message, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  for (const [model, label] of [[AuthSession, 'sessions'], [ChatDocument, 'documents'], [Chat, 'chats'], [Message, 'messages'], [Match, 'matches'], [Swipe, 'swipes'], [Report, 'reports'], [EmailPreference, 'preferences'], [EmailQueue, 'queue'], [EmailLog, 'logs'], [EmailNotification, 'notifications'], [Notification, 'in-app-notifications'], [LoginActivity, 'login-activity'], [SupportComplaint, 'complaints']]) {
    t.mock.method(model, 'deleteMany', async () => { calls.push(label); });
  }
  t.mock.method(Message, 'updateMany', async () => { calls.push('message-links'); });
  const originalDb = mongoose.connection.db;
  mongoose.connection.db = {
    listCollections: () => ({ toArray: async () => [{ name: 'profileviews', type: 'collection' }] }),
    collection: () => ({ deleteMany: async () => { calls.push('profileviews'); } })
  };
  t.after(() => { mongoose.connection.db = originalDb; });
  let disconnected = false;
  const io = { in: () => ({ disconnectSockets: () => { disconnected = true; } }) };
  assert.equal(await deleteUserData(id, io), true);
  assert.equal(disconnected, true);
  for (const name of ['sessions', 'documents', 'chats', 'messages', 'matches', 'swipes', 'reports', 'preferences', 'queue', 'logs', 'notifications', 'in-app-notifications', 'login-activity', 'complaints', 'profileviews', 'user-links', 'message-links']) {
    assert.ok(calls.includes(name), `missing ${name}`);
  }
  assert.equal(calls.at(-1), 'user');
});

test('account deletion fails explicitly if an owned view-once asset ID is invalid', async (t) => {
  const id = new mongoose.Types.ObjectId().toString();
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ email: 'member@example.test' }) }) }));
  t.mock.method(User, 'findByIdAndUpdate', async () => ({ _id: id }));
  t.mock.method(AuthSession, 'deleteMany', async () => {});
  t.mock.method(ChatDocument, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  t.mock.method(Message, 'find', () => ({ select: () => ({ lean: async () => [{ viewOnceAssetId: '../invalid' }] }) }));
  let deleted = false;
  t.mock.method(User, 'deleteOne', async () => { deleted = true; });
  await assert.rejects(deleteUserData(id), /Invalid owned view-once asset ID/);
  assert.equal(deleted, false);
});
