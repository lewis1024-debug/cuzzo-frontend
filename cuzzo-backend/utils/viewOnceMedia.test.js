import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import {
  getViewOnceAssetPath,
  isValidViewOnceAssetId,
  VIEW_ONCE_DIRECTORY
} from './viewOnceMedia.js';

test('accepts only generated and message-bound image asset identifiers', () => {
  assert.equal(isValidViewOnceAssetId('550e8400-e29b-41d4-a716-446655440000.jpg'), true);
  assert.equal(isValidViewOnceAssetId('507f1f77bcf86cd799439011.webp'), true);
  assert.equal(isValidViewOnceAssetId('../private.jpg'), false);
  assert.equal(isValidViewOnceAssetId('550e8400-e29b-11d4-a716-446655440000.jpg'), false);
});

test('keeps view-once assets in private storage and rejects unsafe owner ids', () => {
  const assetPath = getViewOnceAssetPath(
    '507f1f77bcf86cd799439011',
    '550e8400-e29b-41d4-a716-446655440000.png'
  );
  assert.equal(path.dirname(assetPath), VIEW_ONCE_DIRECTORY);
  assert.equal(getViewOnceAssetPath('../user', '550e8400-e29b-41d4-a716-446655440000.png'), null);
});
