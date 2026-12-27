import assert from 'node:assert/strict';
import test from 'node:test';
import { getInstallInstructions } from './installInstructions.js';

test('provides device-appropriate installation guidance', () => {
  assert.match(getInstallInstructions({ userAgent: 'iPhone' }), /Share.*Add to Home Screen/);
  assert.match(getInstallInstructions({ platform: 'MacIntel', maxTouchPoints: 5 }), /Share.*Add to Home Screen/);
  assert.match(getInstallInstructions({ userAgent: 'Android' }), /Install app or Add to Home screen/);
  assert.match(getInstallInstructions({ platform: 'MacIntel' }), /File > Add to Dock/);
  assert.match(getInstallInstructions({ platform: 'Win32' }), /address bar.*Install app/);
});
