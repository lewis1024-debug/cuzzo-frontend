import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideAnswer } from './helpGuide.js';

test('returns matching guidance for registered users', () => {
  const answer = getGuideAnswer('How does matching work?', true);
  assert.match(answer, /Swipe/i);
  assert.match(answer, /match/i);
});

test('returns profile guidance', () => {
  const answer = getGuideAnswer('How do I update my photos?', false);
  assert.match(answer, /Profile/i);
  assert.match(answer, /photos/i);
});

test('returns a safe fallback for unknown questions', () => {
  const answer = getGuideAnswer('what is the weather?', false);
  assert.match(answer, /Tell me more/i);
});
