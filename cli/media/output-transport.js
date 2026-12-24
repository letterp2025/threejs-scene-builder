import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

function reject(response, status = 404) {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Length': 0 });
  response.end();
}

function loopback(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function createOutputTransport(pictureTransport, maxBytes) {
  const token = randomUUID().replaceAll('-', '');
  let origin;
  let activeFrame = null;
  let bytesReceived = 0;
  let framesReceived = 0;
  let receiveMilliseconds = 0;
  let bufferAssemblyMilliseconds = 0;
  function receive(request, response) {
    if (!loopback(request.socket.remoteAddress) || request.headers.origin !== origin)
      return reject(response, 403);

    let url;
    try { url = new URL(request.url ?? '', 'http://localhost'); }
    catch { return reject(response); }
    const parts = url.pathname.split('/');
    const frame = Number(parts[2]);
    if (url.search || url.hash || parts.length !== 3 || parts[1] !== token ||
        !Number.isSafeInteger(frame) || activeFrame?.frame !== frame) return reject(response);

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Vary: 'Origin'
    };
    if (request.method === 'OPTIONS') {
      if (request.headers['access-control-request-method'] !== 'POST') return reject(response, 405);
      response.writeHead(204, { ...cors, 'Content-Length': 0 });
      response.end();
      return;
    }
    if (request.method !== 'POST' || request.headers['content-type'] !== 'image/png' ||
        activeFrame.data || activeFrame.receiving) return reject(response, 405);

    const frameState = activeFrame;
    frameState.receiving = true;
    const started = performance.now();
    const chunks = [];
    let received = 0;
    let rejected = false;
    request.on('data', chunk => {
      if (rejected) return;
      received += chunk.length;
      if (received > maxBytes) {
        rejected = true;
        frameState.receiving = false;
        reject(response, 413);
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (rejected) return;
      if (activeFrame !== frameState) return reject(response, 409);
      const assemblyStarted = performance.now();
      const data = Buffer.concat(chunks, received);
      const assemblyDuration = performance.now() - assemblyStarted;
      const receiveDuration = performance.now() - started;
      if (data.length < pngSignature.length || !data.subarray(0, pngSignature.length).equals(pngSignature)) {
        frameState.receiving = false;
        return reject(response, 415);
      }
      frameState.data = data;
      frameState.receiving = false;
      frameState.receiveMilliseconds = receiveDuration;
      frameState.bufferAssemblyMilliseconds = assemblyDuration;
      bytesReceived += data.length;
      framesReceived++;
      receiveMilliseconds += receiveDuration;
      bufferAssemblyMilliseconds += assemblyDuration;
      response.writeHead(204, { ...cors, 'Content-Length': 0 });
      response.end();
    });
    request.on('aborted', () => {
      if (activeFrame === frameState) frameState.receiving = false;
    });
    request.on('error', () => {
      if (activeFrame === frameState) frameState.receiving = false;
    });
  }

  // Keep Chromium's requests same-origin even when both transports are active.
  const server = pictureTransport ? null : createServer(receive);
  if (pictureTransport) {
    origin = pictureTransport.origin;
    pictureTransport.setPngReceiver(receive);
  } else try {
    await new Promise((resolve, rejectPromise) => {
      server.once('error', rejectPromise);
      server.listen(0, 'localhost', resolve);
    });
  } catch (error) {
    server.close(() => {});
    throw error;
  }
  if (server) origin = `http://localhost:${server.address().port}`;
  const pathPrefix = `/${token}/`;
  let closed = false;

  return {
    origin,
    pathPrefix,
    beginFrame(frame) {
      if (closed) throw new Error('PNG output transport is closed');
      if (!Number.isSafeInteger(frame) || frame < 0 || activeFrame)
        throw new Error('PNG output transport already has an active frame');
      activeFrame = { frame, data: null, receiving: false, receiveMilliseconds: 0, bufferAssemblyMilliseconds: 0 };
      return `${origin}${pathPrefix}${frame}`;
    },
    takeFrame(frame) {
      if (activeFrame?.frame !== frame || !activeFrame.data || activeFrame.receiving)
        throw new Error('PNG output transport did not receive frame ' + frame);
      const result = {
        data: activeFrame.data,
        receiveMilliseconds: activeFrame.receiveMilliseconds,
        bufferAssemblyMilliseconds: activeFrame.bufferAssemblyMilliseconds
      };
      activeFrame = null;
      return result;
    },
    clearFrame(frame) {
      if (activeFrame?.frame === frame) activeFrame = null;
    },
    metrics() {
      return { bytesReceived, framesReceived, receiveMilliseconds, bufferAssemblyMilliseconds };
    },
    close() {
      if (closed) return Promise.resolve();
      closed = true;
      activeFrame = null;
      if (pictureTransport) {
        pictureTransport.setPngReceiver(null);
        return Promise.resolve();
      }
      server.closeIdleConnections?.();
      return new Promise((resolve, rejectPromise) => {
        server.close(error => error ? rejectPromise(error) : resolve());
      });
    }
  };
}
