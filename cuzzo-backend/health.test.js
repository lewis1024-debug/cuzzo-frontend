import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

test('health endpoint responds without authentication or a database', { timeout: 30000 }, async (t) => {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));

  const child = spawn(process.execPath, [
    '--input-type=module',
    '-e',
    `process.on('message', async (message) => {
      if (message !== 'maintenance') return process.exit(0);
      const { default: AppSettings } = await import('./models/AppSettings.js');
      AppSettings.findById = () => ({ lean: async () => ({ maintenanceMode: true, maintenanceMessage: 'Back soon' }) });
      process.send('maintenance-enabled');
    });
    await import('./server.js');`
  ], {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: 'mongodb://127.0.0.1:1/cuzzo?serverSelectionTimeoutMS=500',
      MONGO_URI: ''
    },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  });
  t.after(async () => {
    if (child.exitCode === null && child.connected) {
      const exited = once(child, 'exit');
      child.send('stop');
      await exited;
    }
  });

  const deadline = Date.now() + 20000;
  let response;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('Backend exited before health check was available');
    try {
      response = await fetch(`http://127.0.0.1:${port}/health`, {
        headers: { Origin: 'http://localhost:5173' },
        signal: AbortSignal.timeout(2000)
      });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.ok(response, 'Backend did not start in time');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ['ok', 'status', 'time']);
  assert.equal(data.ok, true);
  assert.equal(data.status, 'awake');
  assert.equal(new Date(data.time).toISOString(), data.time);

  for (const path of ['/health', '/api/health']) {
    for (const method of ['GET', 'HEAD']) {
      const result = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { Origin: 'http://localhost:5173', 'User-Agent': 'UptimeRobot/2.0' },
        redirect: 'manual'
      });
      assert.equal(result.status, 200, `${method} ${path}`);
      assert.equal(result.headers.get('cache-control'), 'no-store');
      assert.equal(result.headers.get('access-control-allow-origin'), '*');
      assert.match(result.headers.get('content-type'), /^application\/json/);
      if (method === 'HEAD') {
        assert.equal(await result.text(), '');
      } else {
        const body = await result.json();
        assert.equal(body.ok, true);
        assert.equal(body.status, 'awake');
        assert.equal(new Date(body.time).toISOString(), body.time);
      }

      const ready = once(child, 'message');
      child.send('maintenance');
      assert.equal((await ready)[0], 'maintenance-enabled');
      const publicSettings = await fetch(`http://127.0.0.1:${port}/api/settings/public`);
      assert.deepEqual(await publicSettings.json(), { maintenanceMode: true, maintenanceMessage: 'Back soon', turnstileEnabled: true });
      for (const method of ['GET', 'HEAD']) {
        assert.equal((await fetch(`http://127.0.0.1:${port}/api/health`, { method })).status, 200);
      }
      assert.equal((await fetch(`http://127.0.0.1:${port}/api/admin/settings`)).status, 401);
      assert.equal((await fetch(`http://127.0.0.1:${port}/api/users`)).status, 503);
    }
  }
});
