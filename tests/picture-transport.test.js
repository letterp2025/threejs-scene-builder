import test from 'node:test';
import assert from 'node:assert/strict';
import { createPictureTransport } from '../cli/media/picture-transport.js';

test('loopback picture transport serves only the current RGBA frame to its renderer origin', async t => {
  const transport = await createPictureTransport();
  t.after(() => transport.close());
  const data = Buffer.from([1,2,3,255,4,5,6,255]);
  const picture = { pixelFormat: 'rgba8', width: 2, height: 1, stride: 8,
    layout: 'top-down', colorSpace: 'srgb', data };
  const frame = 7;
  const [reference] = transport.setFrame(frame, { sample: picture });
  const read = (url, origin = transport.origin) => fetch(url, { headers: { Origin: origin } });

  const response = await read(reference.url);
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), data);
  assert.equal(transport.metrics().bytesServed, data.length);

  assert.equal((await read(reference.url.replace('/7/sample', '/6/sample'))).status, 404);
  assert.equal((await read(reference.url.replace('/sample', '/unknown'))).status, 404);
  assert.equal((await read(reference.url, 'null')).status, 403);
  transport.clearFrame(frame);
  assert.equal((await read(reference.url)).status, 404);
});

test('loopback picture transport rejects malformed frame buffers', async t => {
  const transport = await createPictureTransport();
  t.after(() => transport.close());
  assert.throws(() => transport.setFrame(3, { sample: {
    pixelFormat: 'rgba8', width: 2, height: 1, stride: 8,
    layout: 'top-down', colorSpace: 'srgb', data: Buffer.alloc(7)
  } }), /Invalid raw RGBA picture/);
});
