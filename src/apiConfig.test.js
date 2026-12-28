import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveApiOrigin } from './apiConfig.js';

test('production always uses the shared backend regardless of build environment', () => {
  assert.equal(resolveApiOrigin({ PROD: true, VITE_API_URL: 'https://preview.example/api' }), 'https://cuzzo-backend.onrender.com');
});

test('development uses the configured backend origin or localhost', () => {
  assert.equal(resolveApiOrigin({}), 'http://localhost:5000');
  assert.equal(resolveApiOrigin({ VITE_API_URL: 'http://127.0.0.1:5001/api/' }), 'http://127.0.0.1:5001');
});
