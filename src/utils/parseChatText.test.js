import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatText } from './parseChatText.js';

test('links HTTP(S) URLs while keeping surrounding text and punctuation', () => {
  assert.deepEqual(parseChatText('See https://example.com/a_(b)?q=1, then http://example.org!'), [
    { type: 'text', value: 'See ' },
    { type: 'link', value: 'https://example.com/a_(b)?q=1' },
    { type: 'text', value: ', then ' },
    { type: 'link', value: 'http://example.org' },
    { type: 'text', value: '!' }
  ]);
});

test('leaves non-HTTP schemes and markup-looking text as plain text', () => {
  assert.deepEqual(parseChatText('javascript:alert(1) <b>text</b> ftp://example.com'), [
    { type: 'text', value: 'javascript:alert(1) <b>text</b> ftp://example.com' }
  ]);
});
