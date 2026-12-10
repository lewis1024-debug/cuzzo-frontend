import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getConversationMeta,
  getUnreadMessagesCount,
  clearConversation,
  incrementUnreadConversation,
  saveChatState,
  syncUnreadStateFromChats
} from './chatState.js';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key)
};
globalThis.window = { dispatchEvent: () => {} };

test('counts each received message and ignores messages sent by the current user', () => {
  saveChatState({});

  incrementUnreadConversation({
    conversationId: 'other-user',
    senderId: 'current-user',
    currentUserId: 'current-user',
    lastMessageText: 'Sent by me'
  });
  incrementUnreadConversation({
    conversationId: 'other-user',
    senderId: 'other-user',
    currentUserId: 'current-user',
    lastMessageText: 'First received'
  });
  incrementUnreadConversation({
    conversationId: 'other-user',
    senderId: 'other-user',
    currentUserId: 'current-user',
    lastMessageText: 'Second received'
  });

  assert.equal(getConversationMeta('other-user').unreadCount, 2);
  assert.equal(getUnreadMessagesCount(), 2);
});

test('server chat sync replaces stale counts with unread message totals', () => {
  saveChatState({
    'sender-conversation': { unreadCount: 4, lastMessageText: 'Old sender count' },
    'receiver-conversation': { unreadCount: 1, lastMessageText: 'Old receiver count' }
  });

  syncUnreadStateFromChats([
    {
      _id: 'receiver-conversation',
      lastMessage: { text: 'Latest received', sender: 'other-user' },
      lastMessageTime: '2026-12-10T09:00:00.000Z',
      unreadCount: 3
    }
  ]);

  assert.equal(getConversationMeta('receiver-conversation').unreadCount, 3);
  assert.equal(getConversationMeta('receiver-conversation').lastMessageText, 'Latest received');
  assert.equal(getConversationMeta('sender-conversation').unreadCount, 0);
  assert.equal(getUnreadMessagesCount(), 3);
});

test('clears local state for a deleted conversation', () => {
  saveChatState({
    'deleted-conversation': { unreadCount: 2, lastMessageText: 'Old message' },
    'other-conversation': { unreadCount: 1, lastMessageText: 'Keep this' }
  });

  clearConversation('deleted-conversation');

  assert.equal(getConversationMeta('deleted-conversation').unreadCount, 0);
  assert.equal(getConversationMeta('deleted-conversation').lastMessageText, '');
  assert.equal(getConversationMeta('other-conversation').lastMessageText, 'Keep this');
  assert.equal(getUnreadMessagesCount(), 1);
});
