import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { adapters, prepareMedia } from './media/runtime.js';
import { exportProfile, startExport } from './media/export.js';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './graph.js';
import { check } from './catalog.js';
import { objLoaderSource } from './obj-loader.js';

export function browserPath() {
  if (process.env.THREEJS_BROWSER) return process.env.THREEJS_BROWSER;
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  return [...roots.flatMap(root => [join(root, 'Microsoft/Edge/Application/msedge.exe'),
    join(root, 'Google/Chrome/Application/chrome.exe')]), '/usr/bin/google-chrome',
    '/usr/bin/chromium', chromium.executablePath()].find(path => existsSync(path));
}

export async function openPage(browser, plan) {
  const page = await browser.newPage();
  const files = new Map([
    ['/three.js', fileURLToPath(import.meta.resolve('three'))],
    ...['grain','composite','blend','filters','overlays','mesh','render','text','motion','time','transition'].map(name =>
      ['/' + name + '.js', fileURLToPath(new URL('browser/' + name + '.js', import.meta.url))])
  ]);
  for (const op of plan.operations) if (op.asset && op.implementation !== 'videoSource')
    files.set('/assets/' + op.id, op.asset);
  // Fulfill only local dependencies for this graph. No HTTP listener or network access.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://scene.invalid') return route.abort();
    if (url.pathname === '/OBJLoader.js') return route.fulfill({ contentType: 'text/javascript', body: objLoaderSource() });
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Scene</title>' });
    const path = files.get(url.pathname);
    if (!path) return route.abort();
    const font = path.match(/\.(ttf|otf|woff2?)$/i);
    return route.fulfill({ path, contentType: font ? 'font/' + font[1].toLowerCase() : path.endsWith('.js') ? 'text/javascript' :
      /\.obj$/i.test(path) ? 'text/plain' : /\.png$/i.test(path) ? 'image/png' : 'image/jpeg' });
  });
  await page.goto('https://scene.invalid/');
  await page.evaluate(async () => { window.draw = (await import('/render.js')).render; });
  return page;
}

export async function render(graph, file, start, end, destination, inline, sequence, movie = false, tools = adapters()) {
  const dir = dirname(file);
  const first = build(graph, dir, start);
  check(Number.isInteger(end) && end >= start && end < graph.settings.frames, 'Invalid inclusive end frame');
  const output = resolve(dir, destination ?? (sequence ? 'renders' : 'preview.png'));
  if (movie) check(/\.mp4$/i.test(output), 'Expected an H.264 .mp4 destination');
  else if (!sequence && !inline) check(/\.png$/i.test(output), 'Expected a .png destination');
  const receipt = sequence ? join(output, 'receipt.json') : output + '.receipt.json';
  const actual = path => (existsSync(path) ? realpathSync(path) : path).toLowerCase();
  if (!inline) check(actual(receipt) !== actual(file), 'Receipt would overwrite the graph');
  if (!inline && !sequence) for (const op of first.operations) if (op.asset)
    check(op.asset.toLowerCase() !== actual(output), 'Output would overwrite input ' + op.id);
  const caps = movie ? tools.capabilities() : undefined;
  const profile = movie && exportProfile(graph.settings, end - start + 1, caps, tools);
  const media = prepareMedia(first, graph, tools, caps);
  const executablePath = browserPath();
  check(executablePath, 'Install Chrome or Edge, or set THREEJS_BROWSER to a Chromium executable');
  const browser = await chromium.launch({ executablePath, headless: true });
  let writer;
  try {
    const page = await openPage(browser, first);
    if (!inline) mkdirSync(sequence ? output : dirname(output), { recursive: true });
    if (movie) writer = startExport(output, profile, tools);
    for (let frame = start; frame <= end; frame++) {
      const plan = frame === start ? structuredClone(first) : build(graph, dir, frame);
      const target = sequence ? join(output, String(frame).padStart(6, '0') + '.png') : output;
      for (const op of plan.operations) if (op.asset) {
        if (sequence) check(op.asset.toLowerCase() !== actual(target), 'Output would overwrite an input');
        op.asset = '/assets/' + op.id;
      }
      plan.pictures = await media.frames(frame);
      const png = await page.evaluate(p => window.draw(p), plan);
      if (inline) return { png, frame };
      if (writer) await writer.write(Buffer.from(png, 'base64'));
      else writeFileSync(target, Buffer.from(png, 'base64'));
    }
    const encoding = await writer?.finish();
    writer = null;
    const report = { output, start, end, browser: browser.version(), plan: first, graph,
      media: media.diagnostics, encoding };
    writeFileSync(receipt, JSON.stringify(report, null, 2) + '\n');
    return { output, receipt, start, end, plan: first, encoding,
      audioOmitted: media.diagnostics.sources.filter(s => s.audioOmitted).map(s => s.id) };
  } catch (error) {
    throw new Error(output + '. ' + error.message, { cause: error });
  } finally {
    await Promise.all([writer?.abort(), media.close(), browser.close()]);
  }
}
