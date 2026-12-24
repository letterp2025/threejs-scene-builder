import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

function reject(response, status = 404) {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Length': 0 });
  response.end();
}

function loopback(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

export async function createPictureTransport() {
  const token = randomUUID().replaceAll('-', '');
  let origin;
  let currentFrame = null;
  let bytesServed = 0;
  let picturesServed = 0;
  let receivePng;
  const server = createServer((request, response) => {
    if (receivePng && request.method === 'POST') return receivePng(request, response);
    const sourceOrigin = request.headers.origin;
    if (!loopback(request.socket.remoteAddress) ||
        (sourceOrigin ? sourceOrigin !== origin : request.headers['sec-fetch-site'] !== 'same-origin'))
      return reject(response, 403);

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Private-Network': 'true',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Vary: 'Origin'
    };
    if (request.method === 'OPTIONS') {
      if (request.headers['access-control-request-method'] !== 'GET') return reject(response, 405);
      response.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Content-Length': 0 });
      response.end();
      return;
    }
    if (request.method !== 'GET') return reject(response, 405);

    let url;
    try { url = new URL(request.url ?? '', 'http://localhost'); }
    catch { return reject(response); }
    const parts = url.pathname.split('/');
    if (url.search || url.hash || parts.length !== 4 || parts[1] !== token) return reject(response);

    let id;
    try { id = decodeURIComponent(parts[3]); }
    catch { return reject(response); }
    const frame = Number(parts[2]);
    const picture = currentFrame?.frame === frame ? currentFrame.pictures.get(id) : null;
    if (!Number.isSafeInteger(frame) || !picture || !Buffer.isBuffer(picture.data) ||
        picture.data.length !== picture.stride * picture.height) return reject(response);

    response.writeHead(200, {
      ...cors,
      'Content-Type': 'application/octet-stream',
      'Content-Length': picture.data.length,
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(picture.data);
    bytesServed += picture.data.length;
    picturesServed++;
  });

  try {
    await new Promise((resolve, rejectPromise) => {
      server.once('error', rejectPromise);
      server.listen(0, 'localhost', resolve);
    });
  } catch (error) {
    server.close(() => {});
    throw error;
  }
  const address = server.address();
  origin = `http://localhost:${address.port}`;
  const pathPrefix = `/${token}/`;
  let closed = false;

  return {
    origin,
    setPngReceiver(handler) { receivePng = handler; },
    pathPrefix,
    setFrame(frame, pictures) {
      if (closed) throw new Error('Raw picture transport is closed');
      if (!Number.isSafeInteger(frame) || frame < 0) throw new Error('Invalid raw picture frame');
      const entries = Object.entries(pictures).filter(([, picture]) => picture !== null);
      for (const [id, picture] of entries) {
        if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id) || picture.pixelFormat !== 'rgba8' ||
            picture.layout !== 'top-down' || picture.colorSpace !== 'srgb' ||
            picture.stride !== picture.width * 4 || !Buffer.isBuffer(picture.data) ||
            picture.data.length !== picture.stride * picture.height)
          throw new Error('Invalid raw RGBA picture for ' + id + ' at frame ' + frame);
      }
      currentFrame = { frame, pictures: new Map(entries) };
      return entries.map(([id, picture]) => ({
        id, width: picture.width, height: picture.height, stride: picture.stride,
        pixelFormat: picture.pixelFormat, layout: picture.layout, colorSpace: picture.colorSpace,
        byteLength: picture.data.length,
        url: `${origin}${pathPrefix}${frame}/${encodeURIComponent(id)}`
      }));
    },
    clearFrame(frame) {
      if (currentFrame?.frame === frame) currentFrame = null;
    },
    metrics() { return { bytesServed, picturesServed }; },
    close() {
      if (closed) return Promise.resolve();
      closed = true;
      currentFrame = null;
      return new Promise((resolve, rejectPromise) => {
        server.close(error => error ? rejectPromise(error) : resolve());
      });
    }
  };
}
