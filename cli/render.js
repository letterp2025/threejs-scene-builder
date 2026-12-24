import { chromium } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { adapters, prepareMedia } from './media/runtime.js';
import { exportProfile, startExport } from './media/export.js';
import { createPictureTransport } from './media/picture-transport.js';
import { createOutputTransport } from './media/output-transport.js';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './graph.js';
import { check } from './catalog.js';
import { objLoaderSource } from './obj-loader.js';
import { numericRate } from './browser/time.js';

const statusIntervalMs = 1000;
const performanceCheckpointMs = 5000;
const detailedPerformanceSeconds = 10;

function rounded(value, digits = 3) {
  return Number(value.toFixed(digits));
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'unknown';
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}` :
    `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function browserPath() {
  if (process.env.THREEJS_BROWSER) return process.env.THREEJS_BROWSER;
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  return [...roots.flatMap(root => [join(root, 'Microsoft/Edge/Application/msedge.exe'),
    join(root, 'Google/Chrome/Application/chrome.exe')]), '/usr/bin/google-chrome',
    '/usr/bin/chromium', chromium.executablePath()].find(path => existsSync(path));
}

export async function openPage(browser, plan, pictureTransport = null, outputTransport = null) {
  const rendererOrigin = pictureTransport?.origin ?? outputTransport?.origin ?? 'http://localhost';
  const page = await browser.newPage();
  const files = new Map([
    ['/three.js', fileURLToPath(import.meta.resolve('three'))],
    ...['grain','composite','blend','filters','overlays','mesh','render','text','motion','time','transition'].map(name =>
      ['/' + name + '.js', fileURLToPath(new URL('browser/' + name + '.js', import.meta.url))])
  ]);
  for (const op of plan.operations) if (op.asset && op.implementation !== 'videoSource')
    files.set('/assets/' + op.id, op.asset);
  // Fulfill local graph dependencies and the scoped loopback picture session, when enabled.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (pictureTransport && url.origin === pictureTransport.origin &&
        url.pathname.startsWith(pictureTransport.pathPrefix) && ['GET', 'OPTIONS'].includes(method))
      return route.continue();
    if (outputTransport && url.origin === outputTransport.origin &&
        url.pathname.startsWith(outputTransport.pathPrefix) && ['POST', 'OPTIONS'].includes(method))
      return route.continue();
    if (url.origin !== rendererOrigin) return route.abort();
    if (url.pathname === '/OBJLoader.js') return route.fulfill({ contentType: 'text/javascript', body: objLoaderSource() });
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Scene</title>' });
    const path = files.get(url.pathname);
    if (!path) return route.abort();
    const font = path.match(/\.(ttf|otf|woff2?)$/i);
    return route.fulfill({ path, contentType: font ? 'font/' + font[1].toLowerCase() : path.endsWith('.js') ? 'text/javascript' :
      /\.obj$/i.test(path) ? 'text/plain' : /\.png$/i.test(path) ? 'image/png' : 'image/jpeg' });
  });
  await page.goto(rendererOrigin + '/');
  await page.evaluate(async () => { window.draw = (await import('/render.js')).render; });
  return page;
}

export async function render(graph, file, start, end, destination, inline, sequence, movie = false, tools = adapters()) {
  const dir = dirname(file);
  const requestedPictureTransport = process.env.THREEJS_EXPORT_PICTURE_TRANSPORT ??
    (movie ? 'loopback-rgba' : 'base64');
  check(['base64', 'loopback-rgba'].includes(requestedPictureTransport),
    'THREEJS_EXPORT_PICTURE_TRANSPORT must be base64 or loopback-rgba');
  const requestedOutputTransport = process.env.THREEJS_EXPORT_OUTPUT_TRANSPORT ?? 'base64';
  check(['base64', 'loopback-png'].includes(requestedOutputTransport),
    'THREEJS_EXPORT_OUTPUT_TRANSPORT must be base64 or loopback-png');
  const useOutputTransport = !inline && requestedOutputTransport === 'loopback-png';
  const totalStarted = performance.now();
  const initialBuildStarted = performance.now();
  const first = build(graph, dir, start);
  const initialBuildMs = performance.now() - initialBuildStarted;
  check(Number.isInteger(end) && end >= start && end < graph.settings.frames, 'Invalid inclusive end frame');
  const totalFrames = end - start + 1;
  const output = resolve(dir, destination ?? (sequence ? 'renders' : 'preview.png'));
  if (movie) check(/\.mp4$/i.test(output), 'Expected an H.264 .mp4 destination');
  else if (!sequence && !inline) check(/\.png$/i.test(output), 'Expected a .png destination');
  const receipt = sequence ? join(output, 'receipt.json') : output + '.receipt.json';
  const performanceFile = !inline && (sequence || movie) && totalFrames / numericRate(graph.settings.fps) >= detailedPerformanceSeconds ?
    output + '.performance.json' : null;
  const command = movie ? 'export' : sequence ? 'render' : 'preview';
  const reportProgress = !inline && (sequence || movie);
  const actual = path => (existsSync(path) ? realpathSync(path) : path).toLowerCase();
  if (!inline) check(actual(receipt) !== actual(file), 'Receipt would overwrite the graph');
  if (performanceFile) check(actual(performanceFile) !== actual(file) && actual(performanceFile) !== actual(output),
    'Performance report would overwrite the graph or output');
  if (!inline && !sequence) for (const op of first.operations) if (op.asset)
    check(op.asset.toLowerCase() !== actual(output), 'Output would overwrite input ' + op.id);

  const phaseMs = {
    initialGraphBuild: initialBuildMs,
    exportPreflight: 0,
    mediaIndexing: 0,
    pictureTransportSetup: 0,
    outputTransportSetup: 0,
    browserLaunch: 0,
    pageSetup: 0,
    graphEvaluation: 0,
    sourceDecode: 0,
    webglRender: 0,
    outputConversion: 0,
    outputWrite: 0,
    encodeAndVerify: 0
  };
  const browserMs = { renderPreparation: 0, graphDraw: 0, pngCapture: 0, outputTransfer: 0 };
  let completedFrames = 0;
  let frameLoopStarted = null;
  let frameLoopEnded = null;
  let currentFrame = null;
  let cancelRequested = false;
  const prefetch = process.env.THREEJS_EXPORT_PREFETCH === '1' && totalFrames > 1;
  const pruneStill = process.env.THREEJS_EXPORT_PRUNE_STILL === '1' && totalFrames === 1;
  let pendingDecode;
  let abortingWriter;
  let writer;
  let browser;
  let media;
  let pictureTransport;
  let outputTransport;
  let pictureFetchMilliseconds = 0;
  let pictureTransportFallbackReason = null;
  let outputTransportFallbackReason = null;
  let statusTimer;
  let encoderBackpressuredFrames = 0;
  let encoderBackpressureMilliseconds = 0;
  const runStartedAt = new Date().toISOString();
  const report = performanceFile ? {
    schemaVersion: 1,
    runId: randomUUID(),
    command,
    status: 'running',
    stage: 'checking-export-support',
    graph: resolve(file),
    output,
    settings: { width: graph.settings.width, height: graph.settings.height, fps: graph.settings.fps },
    range: { first: start, last: end, totalFrames, completedFrames: 0 },
    startedAt: runStartedAt,
    updatedAt: runStartedAt,
    finishedAt: null,
    metrics: {},
    samples: []
  } : null;
  let lastStatusAt = totalStarted;
  let lastCheckpointAt = totalStarted;

  function snapshot(now = performance.now()) {
    const elapsedMs = now - totalStarted;
    const frameLoopMs = frameLoopStarted === null ? 0 : (frameLoopEnded ?? now) - frameLoopStarted;
    const averageFramesPerSecond = frameLoopMs > 0 ? completedFrames / (frameLoopMs / 1000) : null;
    const { renderPreparation, graphDraw, pngCapture } = browserMs;
    // Subtract durations before rounding. The browser clock can have coarser precision than Node's.
    const outputTransfer = browserMs.outputTransfer;
    const residual = phaseMs.webglRender - renderPreparation - graphDraw - pngCapture - outputTransfer;
    return {
      totalElapsedSeconds: rounded(elapsedMs / 1000),
      frameLoopSeconds: rounded(frameLoopMs / 1000),
      averageFramesPerSecond: averageFramesPerSecond === null ? null : rounded(averageFramesPerSecond),
      averageFrameMilliseconds: completedFrames ? rounded(frameLoopMs / completedFrames) : null,
      completedFrames,
      prefetch, pruneStill,
      phaseMilliseconds: Object.fromEntries(Object.entries(phaseMs).map(([key, value]) => [key, rounded(value)])),
      webglRenderBreakdownMilliseconds: {
        renderPreparation: rounded(renderPreparation),
        graphDraw: rounded(graphDraw),
        pngCapture: rounded(pngCapture),
        outputTransfer: rounded(outputTransfer),
        browserBridgeAndSerialization: rounded(Math.max(0, residual))
      },
      outputWriteBreakdownMilliseconds: {
        encoderBackpressure: rounded(encoderBackpressureMilliseconds),
        backpressuredFrames: encoderBackpressuredFrames
      },
      pictureTransport: {
        requested: requestedPictureTransport,
        selected: pictureTransport ? 'loopback-rgba' : 'base64',
        fallbackReason: pictureTransportFallbackReason,
        setupMilliseconds: rounded(phaseMs.pictureTransportSetup),
        fetchWaitMilliseconds: rounded(pictureFetchMilliseconds),
        browserCallOverlap: pictureTransport ? 'fetch wait is included in webglRender and its bridge/serialization residual' : null,
        ...(pictureTransport?.metrics() ?? {})
      },
      pngOutputTransport: {
        requested: requestedOutputTransport,
        selected: outputTransport ? 'loopback-png' : 'base64',
        fallbackReason: outputTransportFallbackReason,
        setupMilliseconds: rounded(phaseMs.outputTransportSetup),
        browserTransferMilliseconds: rounded(browserMs.outputTransfer),
        browserCallOverlap: outputTransport ? 'PNG transfer and Node buffer assembly are included in webglRender' : null,
        ...(outputTransport?.metrics() ?? {})
      }
    };
  }

  function persistPerformance(status = report?.status, stage = report?.stage, error = undefined) {
    if (!report || !performanceFile) return;
    const now = performance.now();
    report.status = status;
    report.stage = stage;
    report.updatedAt = new Date().toISOString();
    report.range.completedFrames = completedFrames;
    const metrics = snapshot(now);
    report.range.percentComplete = rounded(completedFrames * 100 / totalFrames, 2);
    report.progress = {
      currentFrame: currentFrame === null ? null : currentFrame,
      averageFramesPerSecond: metrics.averageFramesPerSecond,
      estimatedSecondsRemaining: metrics.averageFramesPerSecond > 0 ?
        rounded((totalFrames - completedFrames) / metrics.averageFramesPerSecond) : null
    };
    report.metrics = metrics;
    report.pictureTransport = metrics.pictureTransport;
    report.pngOutputTransport = metrics.pngOutputTransport;
    if (error) report.error = error;
    if (status === 'complete' || status === 'failed' || status === 'cancelled') report.finishedAt = report.updatedAt;
    writeFileSync(performanceFile, JSON.stringify(report, null, 2) + '\n');
  }

  function addPerformanceSample(now = performance.now()) {
    if (!report) return;
    const metrics = snapshot(now);
    const previous = report.samples.at(-1);
    const elapsedDelta = metrics.totalElapsedSeconds - (previous?.elapsedSeconds ?? 0);
    const frameDelta = completedFrames - (previous?.completedFrames ?? 0);
    const windowFramesPerSecond = elapsedDelta > 0 ? frameDelta / elapsedDelta : null;
    const remaining = Math.max(0, totalFrames - completedFrames);
    report.samples.push({
      at: new Date().toISOString(),
      elapsedSeconds: metrics.totalElapsedSeconds,
      completedFrames,
      windowFramesPerSecond: windowFramesPerSecond === null ? null : rounded(windowFramesPerSecond),
      averageFramesPerSecond: metrics.averageFramesPerSecond,
      estimatedSecondsRemaining: metrics.averageFramesPerSecond > 0 ?
        rounded(remaining / metrics.averageFramesPerSecond) : null
    });
  }

  function emitStatus(stage, force = false) {
    if (cancelRequested) return;
    const now = performance.now();
    if (!reportProgress || (!force && now - lastStatusAt < statusIntervalMs)) return;
    lastStatusAt = now;
    const metrics = snapshot(now);
    const percent = totalFrames ? completedFrames * 100 / totalFrames : 100;
    const eta = metrics.averageFramesPerSecond > 0 ?
      formatDuration((totalFrames - completedFrames) / metrics.averageFramesPerSecond) : 'unknown';
    const location = stage === 'rendering' && currentFrame !== null ?
      `frame ${currentFrame - start + 1}/${totalFrames}` : `${completedFrames}/${totalFrames} frames`;
    const speed = metrics.averageFramesPerSecond === null ? '' :
      ` | ${metrics.averageFramesPerSecond.toFixed(2)} fps average`;
    const progress = stage === 'rendering' ?
      ` ${location} (${percent.toFixed(1)}%)${speed} | elapsed ${formatDuration(metrics.totalElapsedSeconds)} | ETA ${eta}` :
      ` ${location} | elapsed ${formatDuration(metrics.totalElapsedSeconds)}`;
    process.stderr.write(`[${command}] ${stage}${progress}\n`);

    if (report && (force || now - lastCheckpointAt >= performanceCheckpointMs)) {
      addPerformanceSample(now);
      const status = ['complete', 'failed', 'cancelled'].includes(report.status) ? report.status : 'running';
      persistPerformance(status, stage);
      lastCheckpointAt = now;
    }
  }

  function throwIfCancelled() {
    if (!cancelRequested) return;
    const error = new Error('Render cancelled by user.');
    error.code = 'RENDER_CANCELLED';
    throw error;
  }

  const onCancellationSignal = signal => {
    if (cancelRequested) return;
    cancelRequested = true;
    if (report) persistPerformance('cancelling', 'cancelling');
    process.stderr.write(`[${command}] ${signal} received; stopping the in-flight browser call before cleanup.\n`);
    browser?.close().catch(() => {});
    abortingWriter = writer?.abort().catch(() => {});
  };
  const onInterrupt = () => onCancellationSignal('SIGINT');
  const onTerminate = () => onCancellationSignal('SIGTERM');
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);

  try {
    if (!inline) mkdirSync(sequence ? output : dirname(output), { recursive: true });
    if (report) {
      addPerformanceSample(totalStarted);
      persistPerformance('running', 'checking-export-support');
    }

    const preflightStarted = performance.now();
    emitStatus('checking export support', true);
    const caps = movie ? tools.capabilities() : undefined;
    const profile = movie && exportProfile(graph.settings, totalFrames, caps, tools);
    phaseMs.exportPreflight = performance.now() - preflightStarted;
    throwIfCancelled();

    if (requestedPictureTransport === 'loopback-rgba') {
      const transportStarted = performance.now();
      emitStatus('starting local picture transport', true);
      try { pictureTransport = await createPictureTransport(); }
      catch (error) { pictureTransportFallbackReason = error.message; }
      phaseMs.pictureTransportSetup = performance.now() - transportStarted;
      throwIfCancelled();
    }

    if (useOutputTransport) {
      const transportStarted = performance.now();
      emitStatus('starting local PNG output transport', true);
      try {
        const maxBytes = graph.settings.width * graph.settings.height * 8 + 65536;
        outputTransport = await createOutputTransport(pictureTransport, maxBytes);
      } catch (error) { outputTransportFallbackReason = error.message; }
      phaseMs.outputTransportSetup = performance.now() - transportStarted;
      throwIfCancelled();
    }

    emitStatus('indexing source media', true);
    const mediaStarted = performance.now();
    media = await prepareMedia(first, graph, tools, caps, {
      pictureFormat: pictureTransport ? 'rgba8' : 'base64',
      ...(pruneStill ? { singleFrame: start } : {})
    });
    phaseMs.mediaIndexing = performance.now() - mediaStarted;
    throwIfCancelled();

    const executablePath = browserPath();
    check(executablePath, 'Install Chrome or Edge, or set THREEJS_BROWSER to a Chromium executable');
    emitStatus('starting headless browser', true);
    const browserStarted = performance.now();
    browser = await chromium.launch({ executablePath, headless: true });
    phaseMs.browserLaunch = performance.now() - browserStarted;

    emitStatus('preparing graph renderer', true);
    const pageSetupStarted = performance.now();
    const page = await openPage(browser, first, pictureTransport, outputTransport);
    phaseMs.pageSetup = performance.now() - pageSetupStarted;
    throwIfCancelled();
    if (movie) writer = startExport(output, profile, tools);
    frameLoopStarted = performance.now();
    emitStatus('rendering', true);
    statusTimer = reportProgress ? setInterval(() => emitStatus('rendering', true), statusIntervalMs) : undefined;

    let prefetchedFrame = null;
    let prefetchedPictures = null;
    for (let frame = start; frame <= end; frame++) {
      throwIfCancelled();
      currentFrame = frame;
      const graphStarted = performance.now();
      const plan = frame === start ? structuredClone(first) : build(graph, dir, frame);
      if (pruneStill) plan.pruneStill = true;
      phaseMs.graphEvaluation += performance.now() - graphStarted;
      const target = sequence ? join(output, String(frame).padStart(6, '0') + '.png') : output;
      for (const op of plan.operations) if (op.asset) {
        if (sequence) check(op.asset.toLowerCase() !== actual(target), 'Output would overwrite an input');
        op.asset = '/assets/' + op.id;
      }
      const decodeStarted = performance.now();
      let pictures;
      if (prefetchedFrame === frame) {
        pictures = prefetchedPictures;
        prefetchedFrame = null;
        prefetchedPictures = null;
      } else pictures = await media.frames(frame);
      const pictureReferences = pictureTransport ? pictureTransport.setFrame(frame, pictures) : [];
      const outputUrl = outputTransport?.beginFrame(frame) ?? null;
      if (!pictureTransport) plan.pictures = pictures;
      phaseMs.sourceDecode += performance.now() - decodeStarted;
      throwIfCancelled();
      const renderStarted = performance.now();
      let result;
      let receivedOutput;
      try {
        const renderPromise = page.evaluate(async ({ plan: p, pictureReferences: references, outputUrl }) => {
          let fetchWaitMilliseconds = 0;
          if (references.length) {
            const fetchStarted = performance.now();
            const entries = await Promise.all(references.map(async reference => {
              const response = await fetch(reference.url, { cache: 'no-store' });
              if (!response.ok) throw new Error('Raw picture request failed for ' + reference.id);
              const data = await response.arrayBuffer();
              if (data.byteLength !== reference.byteLength)
                throw new Error('Raw picture byte count mismatch for ' + reference.id);
              return [reference.id, { ...reference, data }];
            }));
            fetchWaitMilliseconds = performance.now() - fetchStarted;
            p.pictures = Object.fromEntries(entries);
          }
          const timings = {};
          const png = await window.draw(p, timings, outputUrl);
          return { png, timings, fetchWaitMilliseconds };
        }, { plan, pictureReferences, outputUrl });
        if (prefetch && frame < end) {
          pendingDecode = media.frames(frame + 1);
          pendingDecode.catch(() => {});
        }
        result = await renderPromise;
        if (outputTransport) receivedOutput = outputTransport.takeFrame(frame);
      } finally {
        pictureTransport?.clearFrame(frame);
        outputTransport?.clearFrame(frame);
      }
      const { png, timings } = result;
      pictureFetchMilliseconds += result.fetchWaitMilliseconds;
      phaseMs.webglRender += performance.now() - renderStarted;
      browserMs.renderPreparation += timings.renderPreparation;
      browserMs.graphDraw += timings.graphDraw;
      browserMs.pngCapture += timings.pngCapture;
      browserMs.outputTransfer += timings.outputTransfer ?? 0;
      if (inline) return { png, frame };
      const conversionStarted = performance.now();
      const pngBytes = receivedOutput?.data ?? Buffer.from(png, 'base64');
      phaseMs.outputConversion += performance.now() - conversionStarted;
      const outputStarted = performance.now();
      if (writer) {
        const writeResult = await writer.write(pngBytes);
        if (writeResult?.backpressured) encoderBackpressuredFrames++;
        encoderBackpressureMilliseconds += writeResult?.backpressureMilliseconds ?? 0;
      }
      else writeFileSync(target, pngBytes);
      phaseMs.outputWrite += performance.now() - outputStarted;
      completedFrames++;
      currentFrame = null;
      emitStatus('rendering');
      if (pendingDecode) {
        // Only the exposed wait contributes to frame-loop wall time.
        const waitStarted = performance.now();
        prefetchedPictures = await pendingDecode;
        phaseMs.sourceDecode += performance.now() - waitStarted;
        prefetchedFrame = frame + 1;
        pendingDecode = null;
      }
    }

    frameLoopEnded = performance.now();
    clearInterval(statusTimer);
    throwIfCancelled();
    emitStatus(movie ? 'finalizing and verifying MP4' : 'writing render receipt', true);
    const finalizeStarted = performance.now();
    const encoding = await writer?.finish();
    phaseMs.encodeAndVerify = performance.now() - finalizeStarted;
    writer = null;
    throwIfCancelled();
    const performanceSummary = snapshot();
    const outputReport = { output, start, end, browser: browser.version(), plan: first, graph,
      media: media.diagnostics, pictureTransport: performanceSummary.pictureTransport,
      pngOutputTransport: performanceSummary.pngOutputTransport,
      encoding, performance: performanceSummary, performanceFile };
    writeFileSync(receipt, JSON.stringify(outputReport, null, 2) + '\n');
    if (report) {
      addPerformanceSample();
      persistPerformance('complete', 'complete');
    }
    emitStatus('complete', true);
    return { output, receipt, start, end, plan: first, encoding,
      pictureTransport: performanceSummary.pictureTransport,
      pngOutputTransport: performanceSummary.pngOutputTransport,
      performance: performanceSummary, performanceFile,
      audioOmitted: media.diagnostics.sources.filter(s => s.audioOmitted).map(s => s.id) };
  } catch (error) {
    const cancelled = cancelRequested || error.code === 'RENDER_CANCELLED';
    const wrapped = new Error(output + '. ' + error.message, { cause: error });
    if (cancelled) wrapped.code = 'RENDER_CANCELLED';
    if (report) {
      addPerformanceSample();
      persistPerformance(cancelled ? 'cancelled' : 'failed', cancelled ? 'cancelled' : 'failed', wrapped.message);
    }
    throw wrapped;
  } finally {
    clearInterval(statusTimer);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    await pendingDecode?.catch(() => {});
    await Promise.all([abortingWriter ?? writer?.abort(), media?.close(), browser?.close(), pictureTransport?.close(), outputTransport?.close()]);
  }
}
