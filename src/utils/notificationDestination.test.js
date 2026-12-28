import assert from 'node:assert/strict';
import test from 'node:test';
import { getNotificationDestination } from './notificationDestination.js';

test('notification login destinations are limited to supported in-app pages', () => {
  assert.equal(getNotificationDestination('?next=chats'), '/chats');
  assert.equal(getNotificationDestination('?next=matches'), '/matches');
  assert.equal(getNotificationDestination('?next=swipe'), '/swipe');
  assert.equal(getNotificationDestination('?next=settings'), '/settings');
  assert.equal(getNotificationDestination('?next=notifications'), '/settings/notifications');
  assert.equal(getNotificationDestination('?next=chat&userId=507f1f77bcf86cd799439011'), '/chat/507f1f77bcf86cd799439011');
  assert.equal(getNotificationDestination('?next=/profile&userId=507f1f77bcf86cd799439011'), '/profile/507f1f77bcf86cd799439011');
  assert.equal(getNotificationDestination('?next=profile&userId=not-an-id'), null);
  assert.equal(getNotificationDestination('?next=https%3A%2F%2Fevil.example'), null);
  assert.equal(getNotificationDestination('?next=__proto__'), null);
  assert.equal(getNotificationDestination(''), null);
});
