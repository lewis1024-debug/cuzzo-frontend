import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { createChatSender } from '../services/chatSend.js';
import { isEmojiOnly, serializeMessage } from '../services/chatMessages.js';
import { fakeSessions } from '../testUtils/fakeSessions.js';

Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' });
const { default: chatMessageRoutes } = await import('./chatMessages.js');

const me = '507f1f77bcf86cd799439011';
const them = '507f1f77bcf86cd799439012';
const third = '507f1f77bcf86cd799439013';
const chatId = '507f1f77bcf86cd799439020';
const room = [me, them].sort().join('_');

const read = (doc, key) => key.split('.').reduce((value, part) => value?.[part], doc);
const matches = (doc, filter) => Object.entries(filter).every(([key, expected]) => {
  if (key === '$or') return expected.some((option) => matches(doc, option));
  const actual = read(doc, key);
  if (expected instanceof RegExp) return expected.test(actual || '');
  if (expected && typeof expected === 'object' && '$ne' in expected) {
    return Array.isArray(actual)
      ? !actual.map(String).includes(String(expected.$ne))
      : actual !== expected.$ne;
  }
  return String(actual) === String(expected);
});
const apply = (doc, update) => {
  Object.entries(update.$set || {}).forEach(([key, value]) => {
    const parts = key.split('.');
    const last = parts.pop();
    parts.reduce((target, part) => target[part], doc)[last] = value;
  });
  Object.entries(update.$push || {}).forEach(([key, value]) => { (doc[key] ||= []).push(value); });
  Object.entries(update.$addToSet || {}).forEach(([key, value]) => {
    if (!(doc[key] ||= []).includes(value)) doc[key].push(value);
  });
  Object.entries(update.$pull || {}).forEach(([key, condition]) => {
    doc[key] = (doc[key] || []).filter((item) => !matches(item, condition));
  });
};
const query = (value) => ({ select() { return this; }, sort() { return this; }, lean: async () => structuredClone(value) });

test('chat emoji detection only enlarges one to three emoji', () => {
  for (const text of ['❤️', '😂🔥 👍🏽', '👨‍👩‍👧', '🇳🇬']) assert.equal(isEmojiOnly(text), true, text);
  for (const text of ['', 'hi 😂', '123', '😂😂😂😂']) assert.equal(isEmojiOnly(text), false, text);
});

test('messages saved before this change still serialize with safe defaults', () => {
  const legacy = serializeMessage({
    _id: 'a', room, sender: me, receiver: them, text: 'old', isRead: true,
    reactions: [{ user: them, emoji: '🔥' }]
  });
  assert.equal(legacy.type, 'text');
  assert.equal(legacy.status, 'read');
  assert.equal(legacy.replyTo, null);
  assert.equal(legacy.isEdited, false);
  assert.equal(legacy.deletedForEveryone, false);
  assert.deepEqual(legacy.reactions, [{ userId: them, emoji: '🔥' }]);
  assert.deepEqual(serializeMessage({ _id: 'b', room, sender: me, receiver: them, text: 'x' }).reactions, []);
});

test('chat message actions enforce ownership and keep quotes in step', async (t) => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  mongoose.set('bufferCommands', false);
  t.after(() => {
    mongoose.set('bufferCommands', true);
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  t.mock.method(console, 'error', () => {});

  const store = [{
    _id: '507f1f77bcf86cd799439031', room, sender: me, receiver: them,
    text: 'helo', isRead: true, createdAt: new Date('2026-01-01')
  }];
  fakeSessions(t);
  t.mock.method(User, 'exists', async () => true);
  t.mock.method(User, 'findById', (id) => query({ name: id === me ? 'Ada' : 'Tom' }));
  t.mock.method(Chat, 'findOne', (filter) => query(
    filter._id === chatId && [me, them].includes(filter.participants) ? { participants: [me, them] } : null
  ));
  t.mock.method(Chat, 'updateOne', async () => ({}));
  t.mock.method(Message, 'find', (filter) => query(store.filter((doc) => matches(doc, filter))));
  t.mock.method(Message, 'findOne', (filter) => query(store.filter((doc) => matches(doc, filter)).at(-1) || null));
  t.mock.method(Message, 'findById', (id) => query(store.find((doc) => doc._id === String(id)) || null));
  t.mock.method(Message, 'updateOne', async (filter, update) => {
    const doc = store.find((item) => matches(item, filter));
    if (doc) apply(doc, update);
  });
  t.mock.method(Message, 'updateMany', async (filter, update) => {
    store.filter((item) => matches(item, filter)).forEach((doc) => apply(doc, update));
  });
  t.mock.method(Message, 'create', async (values) => {
    const doc = { ...values, _id: String(values._id), createdAt: new Date() };
    store.push(doc);
    return doc;
  });

  const events = [];
  const channel = { to: () => channel, emit: (name, payload) => events.push([name, payload]) };
  const io = { to: () => channel, in: () => ({ fetchSockets: async () => [] }) };
  const access = {
    hasConversationAccess: async (user, other) => other !== third,
    isChatDeletedForUser: async () => false,
    getRoomId: () => room
  };
  const sender = createChatSender({
    ...access, getIo: () => io, ensureConversation: async () => ({ _id: chatId }), viewOnceMimeTypes: {}
  });

  const app = express();
  app.set('io', io);
  app.use(express.json());
  app.use('/api/chats', chatMessageRoutes({ ...access, sender }));
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const call = async (user, method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/chats/${chatId}/messages${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${jwt.sign({ user: { id: user } }, process.env.JWT_SECRET)}`,
        'Content-Type': 'application/json'
      },
      body: body && JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  };
  const first = store[0]._id;

  assert.equal((await call(third, 'GET', '')).status, 403);

  const reply = await call(them, 'POST', `/${first}/reply`, { text: 'hi', replyTo: { text: 'forged' } });
  assert.equal(reply.status, 201);
  assert.deepEqual(
    { name: reply.body.replyTo.senderName, text: reply.body.replyTo.text, type: reply.body.replyTo.type },
    { name: 'Ada', text: 'helo', type: 'text' }
  );

  assert.equal((await call(them, 'PATCH', `/${first}`, { text: 'hijack' })).status, 403);
  const edited = await call(me, 'PATCH', `/${first}`, { text: 'hello' });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.isEdited, true);
  assert.equal(edited.body.status, undefined);
  assert.equal(store[0].editHistory[0].text, 'helo');
  assert.equal(store[1].replyTo.text, 'hello');
  assert.equal(events.at(-1)[0], 'message:edited');

  const react = () => call(them, 'POST', `/${first}/react`, { emoji: '❤️' });
  assert.equal((await react()).body.reactions.length, 1);
  assert.equal((await react()).body.reactions.length, 0);
  assert.equal((await call(them, 'POST', `/${first}/react`, { emoji: 'x' })).status, 400);

  assert.equal((await call(me, 'GET', '?search=HELL')).body.length, 1);
  assert.equal((await call(me, 'GET', '?search=.*')).body.length, 0);

  const forwarded = await call(me, 'POST', `/${first}/forward`, { toUserId: them });
  assert.equal(forwarded.body.isForwarded, true);
  assert.equal(forwarded.body.text, 'hello');
  assert.equal((await call(me, 'POST', `/${first}/forward`, { toUserId: third })).status, 403);

  assert.equal((await call(them, 'DELETE', `/${first}?scope=everyone`)).status, 403);
  assert.equal((await call(me, 'DELETE', `/${first}?scope=everyone`)).status, 200);
  const afterDelete = (await call(them, 'GET', '')).body;
  assert.equal(afterDelete[0].deletedForEveryone, true);
  assert.equal(afterDelete[0].text, '');
  assert.equal(afterDelete[1].replyTo.text, 'This message was deleted');
  assert.equal((await call(me, 'PATCH', `/${first}`, { text: 'again' })).status, 410);

  const mine = forwarded.body._id;
  assert.equal((await call(me, 'DELETE', `/${mine}?scope=me`)).status, 200);
  assert.equal((await call(me, 'GET', '')).body.some((message) => message._id === mine), false);
  assert.equal((await call(them, 'GET', '')).body.some((message) => message._id === mine), true);
});
