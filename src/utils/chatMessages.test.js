import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDeletion,
  applyEdit,
  dayLabel,
  insertAtCursor,
  isEmojiOnly,
  normalizeMessage
} from './chatMessages.js';

test('old cached messages load with safe defaults', () => {
  const message = normalizeMessage({ _id: '1', sender: 'a', receiver: 'b', message: 'hey', reactions: [{ user: 'b', emoji: '👍' }] });
  assert.equal(message.senderId, 'a');
  assert.equal(message.text, 'hey');
  assert.equal(message.replyTo, null);
  assert.equal(message.isEdited, false);
  assert.equal(message.reactions[0].userId, 'b');
});

test('edits and deletions update the message and anything quoting it', () => {
  const messages = [
    normalizeMessage({ _id: '1', text: 'helo', isRead: true }),
    normalizeMessage({ _id: '2', text: 'hi', replyTo: { messageId: '1', text: 'helo' } })
  ];
  const edited = applyEdit(messages, { _id: '1', text: 'hello', isRead: false });
  assert.equal(edited[0].isRead, true);
  assert.equal(edited[1].replyTo.text, 'hello');
  const deleted = applyDeletion(edited, '1', 'everyone');
  assert.equal(deleted[0].text, '');
  assert.equal(deleted[1].replyTo.text, 'This message was deleted');
  assert.equal(applyDeletion(messages, '1', 'me').length, 1);
});

test('date pills, big emoji and cursor insertion', () => {
  const now = new Date(2026, 11, 29, 0, 5);
  assert.equal(dayLabel(new Date(2026, 11, 29, 0, 1), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 11, 28, 23, 59), now), 'Yesterday');
  assert.equal(dayLabel(new Date(2026, 11, 20), now), '20 Dec 2026');
  assert.equal(isEmojiOnly('😂 ❤️'), true);
  assert.equal(isEmojiOnly('ok 👍'), false);
  assert.deepEqual(insertAtCursor('ac', '😀', 1), { value: 'a😀c', cursor: 3 });
});
