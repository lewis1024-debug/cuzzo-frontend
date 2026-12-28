import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminLog from '../models/AdminLog.js';
import AdminSession from '../models/AdminSession.js';
import Report from '../models/Report.js';
import SupportComplaint from '../models/SupportComplaint.js';
import User from '../models/User.js';
import adminRoutes from './admin.js';

function matches(document, filter) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$and') return condition.every((part) => matches(document, part));
    if (key === '$or') return condition.some((part) => matches(document, part));
    const value = document[key];
    if (condition instanceof RegExp) return condition.test(value);
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([operator, expected]) => {
        if (operator === '$ne') return value !== expected;
        if (operator === '$in') return expected.includes(value);
        if (operator === '$exists') return (value !== undefined) === expected;
        if (operator === '$gte') return value !== undefined && value >= expected;
        if (operator === '$lte') return value !== undefined && value <= expected;
        throw new Error(`Unexpected filter operator ${operator}`);
      });
    }
    return value === condition;
  });
}

test('admin notification totals and unseen badges stay separate when pages are opened', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'admin-notification-test-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const adminId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const now = new Date();
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86400000);
  const users = [{ createdAt: now, adminSeen: false }, { createdAt: yesterday }];
  const reports = [{ createdAt: now, status: 'pending', reason: 'Auto-flagged: blocked content' }, { createdAt: now, status: 'resolved', reason: 'Spam' }];
  const tickets = [{ createdAt: now, status: 'Open' }, { createdAt: now, status: 'Resolved' }];
  let auditCount = 0;
  let failCounts = false;
  for (const [model, documents] of [[User, users], [Report, reports], [SupportComplaint, tickets]]) {
    t.mock.method(model, 'countDocuments', async (filter) => {
      if (failCounts) throw new Error('test database failure');
      return documents.filter((document) => matches(document, filter)).length;
    });
    t.mock.method(model, 'updateMany', async (filter, update, options) => {
      assert.deepEqual(options, { timestamps: false });
      assert.deepEqual(update, { $set: { adminSeen: true } });
      const selected = documents.filter((document) => matches(document, filter));
      selected.forEach((document) => { document.adminSeen = true; });
      return { modifiedCount: selected.length };
    });
  }
  t.mock.method(Admin, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: adminId, role: 'admin', email: 'admin@example.test' }) }) }));
  t.mock.method(AdminSession, 'exists', async () => true);
  t.mock.method(AdminLog, 'create', async () => { auditCount++; });
  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/admin/notifications`;
  const token = jwt.sign({ role: 'admin', purpose: 'admin', sid: String(sessionId) }, process.env.JWT_SECRET, { subject: String(adminId) });
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const get = () => fetch(`${base}/counts`, { headers });
  const mark = (type) => fetch(`${base}/mark-seen`, { method: 'POST', headers, body: JSON.stringify({ type }) });

  assert.equal((await fetch(`${base}/counts`)).status, 401);
  assert.equal((await fetch(`${base}/mark-seen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"reports"}' })).status, 401);
  const memberToken = jwt.sign({ user: { id: String(new mongoose.Types.ObjectId()) } }, process.env.JWT_SECRET);
  assert.equal((await fetch(`${base}/counts`, { headers: { Authorization: `Bearer ${memberToken}` } })).status, 403);
  assert.deepEqual(await (await get()).json(), {
    pendingReports: 1, openSupport: 1, newUsersToday: 1, newUsersUnread: 2,
    autoFlagged: 1, unreadReports: 1, unreadSupport: 1, unreadUsersToday: 1
  });
  assert.equal(auditCount, 0);
  assert.equal((await mark('invalid')).status, 400);
  assert.equal((await mark('reports')).status, 200);
  let counts = await (await get()).json();
  assert.equal(counts.unreadReports, 0);
  assert.equal(counts.pendingReports, 1);
  assert.equal(counts.autoFlagged, 1);
  assert.equal(reports[0].status, 'pending');
  assert.equal((await mark('support')).status, 200);
  counts = await (await get()).json();
  assert.equal(counts.unreadSupport, 0);
  assert.equal(counts.openSupport, 1);
  assert.equal(tickets[0].status, 'Open');
  assert.equal((await mark('users')).status, 200);
  counts = await (await get()).json();
  assert.equal(counts.unreadUsersToday, 0);
  assert.equal(counts.newUsersUnread, 0);
  assert.equal(counts.newUsersToday, 1);
  reports.push({ createdAt: new Date(), status: 'Pending', reason: 'Spam', adminSeen: false });
  tickets.push({ createdAt: new Date(), status: 'In Progress', adminSeen: false });
  counts = await (await get()).json();
  assert.equal(counts.unreadReports, 1);
  assert.equal(counts.unreadSupport, 1);
  assert.equal(counts.pendingReports, 2);
  assert.equal(counts.openSupport, 2);
  reports.push({ reason: 'Spam' });
  tickets.push({});
  counts = await (await get()).json();
  assert.equal(counts.unreadReports, 2);
  assert.equal(counts.unreadSupport, 2);
  assert.equal((await mark('reports')).status, 200);
  assert.equal((await mark('support')).status, 200);
  counts = await (await get()).json();
  assert.equal(counts.unreadReports, 0);
  assert.equal(counts.unreadSupport, 0);
  failCounts = true;
  assert.equal((await get()).status, 500);
});
