import assert from 'node:assert/strict';
import test from 'node:test';
import { createMessageNotificationHandler, createMessageSound } from './messageNotifications.js';
import { loadAppSettings, saveAppSettings } from './appSettings.js';

test('incoming messages respect sound settings, active chat, and duplicate notifications', () => {
  let settings = { sound: true, messageNotifications: true };
  let activeConversation = 'open-chat';
  let sounds = 0;
  const unread = [];
  const handle = createMessageNotificationHandler({
    currentUserId: 'me',
    getActiveConversationId: () => activeConversation,
    getSettings: () => settings,
    playSound: () => { sounds += 1; },
    markUnread: (message) => unread.push(message)
  });
  const message = { senderId: 'other', conversationId: 'open-chat', messageId: '1', text: 'Hello' };
  handle(message);
  handle(message);
  handle({ ...message, senderId: 'me', messageId: '2' });
  assert.equal(sounds, 1);
  assert.equal(unread.length, 0);

  activeConversation = null;
  settings = { sound: false, messageNotifications: true };
  handle({ ...message, messageId: '3' });
  assert.equal(sounds, 1);
  assert.equal(unread.length, 1);
  assert.equal(unread[0].lastMessageText, 'Hello');

  settings = { sound: true, messageNotifications: false };
  handle({ ...message, messageId: '4' });
  assert.equal(sounds, 1);
  assert.equal(unread.length, 2);

  settings.messageNotifications = true;
  handle({ ...message, messageId: '5' });
  assert.equal(sounds, 2);
  assert.equal(unread.length, 3);
});

test('message sound uses a short tone after browser audio is unlocked', () => {
  const originalWindow = globalThis.window;
  const calls = [];
  const parameter = {
    setValueAtTime: (...args) => calls.push(['set', ...args]),
    exponentialRampToValueAtTime: (...args) => calls.push(['ramp', ...args])
  };
  class FakeAudioContext {
    state = 'running';
    currentTime = 2;
    destination = {};
    createOscillator() {
      return {
        frequency: parameter,
        connect: () => {},
        start: (time) => calls.push(['start', time]),
        stop: (time) => calls.push(['stop', time])
      };
    }
    createGain() { return { gain: parameter, connect: () => {} }; }
    close() { calls.push(['close']); return Promise.resolve(); }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  try {
    const sound = createMessageSound();
    sound.play();
    assert.equal(calls.length, 0);
    sound.unlock();
    sound.play();
    assert.ok(calls.some(([action]) => action === 'start'));
    assert.ok(calls.some(([action, time]) => action === 'stop' && time === 2.15));
    sound.close();
    assert.ok(calls.some(([action]) => action === 'close'));
  } finally {
    globalThis.window = originalWindow;
  }
});

test('sound preference is stored per user when login returns an id field', () => {
  const originalStorage = globalThis.localStorage;
  const originalDocument = globalThis.document;
  const values = new Map([['user', JSON.stringify({ id: 'login-user' })]]);
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  globalThis.document = { documentElement: { dataset: {} } };
  try {
    saveAppSettings({ ...loadAppSettings(), sound: false });
    assert.equal(loadAppSettings('login-user').sound, false);
    assert.equal(loadAppSettings('another-user').sound, true);
  } finally {
    globalThis.localStorage = originalStorage;
    globalThis.document = originalDocument;
  }
});
