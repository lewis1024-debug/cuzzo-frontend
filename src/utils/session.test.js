import test from 'node:test';
import assert from 'node:assert/strict';
import { isInvalidSessionResponse } from './session.js';

test('only expires the session for an unauthorized request using the current token', () => {
  const error = {
    config: { headers: { Authorization: 'Bearer current' } },
    response: { status: 401 }
  };
  assert.equal(isInvalidSessionResponse(error, 'current'), true);
  assert.equal(isInvalidSessionResponse(error, 'new-token'), false);
  assert.equal(isInvalidSessionResponse({ ...error, response: { status: 403 } }, 'current'), false);
  assert.equal(isInvalidSessionResponse({ ...error, response: undefined }, 'current'), false);
  assert.equal(isInvalidSessionResponse({ response: { status: 401 } }, 'current'), false);
});
