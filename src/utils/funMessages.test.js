import test from 'node:test';
import assert from 'node:assert/strict';
import { getWakeUpMessages, getUploadMessages, getMatchMessages, getChatMessages } from './funMessages.js';

test('message groups return independently shuffled copies without losing messages', () => {
  const random = Math.random;
  try {
    for (const getMessages of [getWakeUpMessages, getUploadMessages, getMatchMessages, getChatMessages]) {
      Math.random = () => 0.999;
      const originalOrder = getMessages();
      Math.random = () => 0;
      const shuffled = getMessages();
      assert.notDeepEqual(shuffled, originalOrder);
      assert.deepEqual([...shuffled].sort(), [...originalOrder].sort());
      shuffled.pop();
      assert.deepEqual([...getMessages()].sort(), [...originalOrder].sort());
    }
  } finally {
    Math.random = random;
  }
});
