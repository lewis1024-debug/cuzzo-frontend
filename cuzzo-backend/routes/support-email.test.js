import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import SupportComplaint from '../models/SupportComplaint.js';
import supportRoutes from './support.js';

test('human support requests are saved and emailed, with delivery failures reported', async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.FROM_EMAIL;
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FROM_EMAIL = 'sender@example.com';
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.FROM_EMAIL;
    else process.env.FROM_EMAIL = previousFrom;
  });

  const saved = [];
  const emails = [];
  let failMail = false;
  t.mock.method(SupportComplaint, 'create', async (complaint) => {
    saved.push(complaint);
    return complaint;
  });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://api.resend.com/emails') return realFetch(url, options);
    emails.push(JSON.parse(options.body));
    return Promise.resolve(new Response(JSON.stringify(failMail ? { message: 'delivery failed' } : {}), {
      status: failMail ? 500 : 200
    }));
  });

  const app = express();
  app.use(express.json());
  app.use('/support', supportRoutes);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (body) => fetch(`http://127.0.0.1:${server.address().port}/support/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const request = {
    category: 'App issue',
    message: '  Please help me sign in.  ',
    email: ' USER@example.com ',
    requestType: 'human_support'
  };

  assert.equal((await post({ ...request, email: '' })).status, 400);
  assert.equal(saved.length, 0);
  assert.equal((await post(request)).status, 201);
  assert.deepEqual(saved[0], {
    category: 'App issue', requestType: 'human_support',
    message: 'Please help me sign in.', email: 'user@example.com', userId: null
  });
  assert.deepEqual(emails[0].to, ['support@cuzzo.com.ng']);
  assert.equal(emails[0].from, 'sender@example.com');
  assert.equal(emails[0].reply_to, 'user@example.com');
  assert.match(emails[0].text, /Please help me sign in\./);
  assert.match(emails[0].subject, /App issue/);

  failMail = true;
  const failure = await post(request);
  assert.equal(failure.status, 502);
  assert.match((await failure.json()).message, /saved.*could not be emailed/i);
  assert.equal(saved.length, 2);

  assert.equal((await post({ ...request, requestType: 'feedback', email: '' })).status, 201);
  assert.equal(saved.length, 3);
  assert.equal(emails.length, 2);
});
