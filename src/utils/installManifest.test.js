import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('manifest provides valid install icons and a scoped start URL', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../public/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.id, 'https://www.cuzzo.com.ng/');
  assert.equal(manifest.start_url, 'https://www.cuzzo.com.ng/');
  assert.equal(manifest.scope, 'https://www.cuzzo.com.ng/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.start_url.startsWith(manifest.scope));
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((item) => item.sizes === `${size}x${size}` && item.purpose === 'any');
    assert.ok(icon);
    assert.ok(icon.src.startsWith('/icons/'));
    const png = await readFile(new URL(`../../public${icon.src}`, import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  const maskable = manifest.icons.find((item) => item.purpose === 'maskable');
  assert.ok(maskable);
  assert.ok(maskable.src.startsWith('/icons/'));
  const png = await readFile(new URL(`../../public${maskable.src}`, import.meta.url));
  assert.equal(png.readUInt32BE(16), 512);
  assert.equal(png.readUInt32BE(20), 512);
  const appleIcon = await readFile(new URL('../../public/apple-touch-icon.png', import.meta.url));
  assert.equal(appleIcon.readUInt32BE(16), 180);
  assert.equal(appleIcon.readUInt32BE(20), 180);
});
