import assert from 'node:assert/strict';
import test from 'node:test';
import { startVerification, checkVerification } from './twilio.js';

test('Twilio Verify requests use the service and bind checks to a verification SID', async (t) => {
  const keys = ['TWILIO_API_KEY_SID', 'TWILIO_API_KEY_SECRET', 'TWILIO_VERIFY_SERVICE_SID'];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  t.after(() => keys.forEach((key) => {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }));
  process.env.TWILIO_API_KEY_SID = `SK${'a'.repeat(32)}`;
  process.env.TWILIO_API_KEY_SECRET = 'test-secret';
  process.env.TWILIO_VERIFY_SERVICE_SID = `VA${'b'.repeat(32)}`;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ status: 'pending' }) };
  });

  await startVerification('+2348012345678');
  await checkVerification(`VE${'c'.repeat(32)}`, '123456');
  assert.equal(requests[0].url, `https://verify.twilio.com/v2/Services/VA${'b'.repeat(32)}/Verifications`);
  assert.equal(requests[0].options.body.get('To'), '+2348012345678');
  assert.equal(requests[0].options.body.get('Channel'), 'sms');
  assert.equal(requests[1].options.body.get('VerificationSid'), `VE${'c'.repeat(32)}`);
  assert.equal(requests[1].options.body.get('Code'), '123456');
  assert.ok(requests[0].options.headers.Authorization.startsWith('Basic '));
});
