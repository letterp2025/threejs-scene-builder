import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { browserPath } from '../cli/render.js';
import '../gui/build.mjs';

const cli = (...args) => JSON.parse(execFileSync(process.execPath, ['cli/main.js', ...args], { maxBuffer: 16 << 20 }));

async function editor(t) {
  const dir = mkdtempSync(join(tmpdir(), 'scene-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'scene.graph.json');
  const browser = await chromium.launch({ executablePath: browserPath() });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width:1320, height:860 } });
  const errors = [];
  let cancelPngExport = false;
  let pngWriteCount = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  // Substitute only the native dialog and IPC bridge. Use the real CLI and WebGL runtime.
  await page.exposeFunction('invoke', (cmd, { args, graphFile, frame, path, dataUrl } = {}) => {
    if (cmd === 'initial_graph') return null;
    if (cmd === 'choose') return file;
    if (cmd === 'choose_png_export') {
      if (cancelPngExport) return null;
      return join(dirname(graphFile), `frame-${String(frame).padStart(6, '0')}.png`);
    }
    if (cmd === 'write_png') {
      const [mime, encoded] = dataUrl.split(',', 2);
      if (mime !== 'data:image/png;base64' || !encoded) throw new Error('Invalid PNG data URL');
      writeFileSync(path, Buffer.from(encoded, 'base64'));
      pngWriteCount++;
      return path;
    }
    return cli(...args);
  });
  await page.addInitScript(() => { window.__TAURI__ = { core: { invoke: window.invoke } }; });
  const csp = JSON.parse(readFileSync('gui/src-tauri/tauri.conf.json', 'utf8')).app.security.csp;
  await page.route('https://editor.invalid/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    return route.fulfill({ path: join('gui/dist', path), headers:{ 'Content-Security-Policy': csp } });
  });
  await page.goto('https://editor.invalid/');
  const click = selector => page.locator(selector).click();
  const idle = () => page.waitForSelector('body:not([aria-busy])');
  const command = async id => { await click('#file'); await click('#' + id); await idle(); };
  await idle();
  return {
    page, file, click, idle, command, errors,
    cancelPngExport(value) { cancelPngExport = value; },
    pngWriteCount() { return pngWriteCount; },
  };
}

test('editor workspace, playback, settings and PNG export', async t => {
  const { page, file, click, idle, command, errors, cancelPngExport, pngWriteCount } = await editor(t);
  await command('create');
  assert.equal(await page.isVisible('#library'), true);
  await click('.entry.element[title^="ELM-noise-grain "]');
  await idle();
  assert.equal(await page.textContent('#status'), 'Ready', errors.join());
  await click('#libraryTab');
  await click('.entry.animation >> nth=0');
  await idle();
  assert.equal(await page.isVisible('#previewStage canvas'), true, await page.textContent('#status'));
  await click('[data-node-id="noise-grain"]');
  if (process.env.EDITOR_SCREENSHOTS) { mkdirSync('test-output', { recursive:true }); await page.screenshot({ path:'test-output/workspace.png' }); }
  await page.setViewportSize({ width:960, height:660 });
  if (process.env.EDITOR_SCREENSHOTS) await page.screenshot({ path:'test-output/minimum.png' });
  for (const panel of ['graph','preview']) {
    await click('#' + panel + 'Focus');
    assert.equal(await page.isVisible('aside'), false);
    const area = await page.locator(panel === 'graph' ? '#graph' : '#monitor').boundingBox();
    assert.ok(area.height > 480 && area.width > 900);
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('aside'), true);
  }
  await click('#projectTab');
  await page.fill('#project [name=fps]', '24');
  await page.fill('#project [name=frames]', '72');
  await page.fill('#project [name=width]', '640');
  await page.fill('#project [name=height]', '360');
  await click('#project .primary');
  await idle();
  assert.equal(cli('read', file).graph.settings.fps, 24);
  await click('#inspectTab');
  await page.fill('#inspector [name=opacity]', '0.3');
  const initial = await page.locator('#previewStage').screenshot();
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#frame').valueAsNumber > 1);
  await click('#play');
  assert.equal(await page.getAttribute('#play','aria-label'), 'Play');
  await page.focus('#frame');
  await page.keyboard.press('End');
  assert.ok(!initial.equals(await page.locator('#previewStage').screenshot()), 'Grain changes with time');
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#frame').valueAsNumber < 71);
  await page.waitForFunction(() => document.querySelector('#frame').valueAsNumber === 71);
  assert.equal(await page.inputValue('#inspector [name=opacity]'), '0.3');
  await click('#previewZoomIn');
  await command('save');
  const exportedPath = join(dirname(file), 'frame-000071.png');
  const png = readFileSync(exportedPath);
  assert.equal(await page.textContent('#status'), 'Exported ' + exportedPath);
  assert.equal(png.readUInt32BE(16), 640);
  assert.equal(png.readUInt32BE(20), 360);
  assert.ok(png.equals(Buffer.from(cli('snapshot', file, '71').png, 'base64')), 'Export matches CLI snapshot');
  const writesBeforeCancel = pngWriteCount();
  cancelPngExport(true);
  await command('save');
  assert.equal(await page.textContent('#status'), 'Ready');
  assert.equal(pngWriteCount(), writesBeforeCancel, 'Canceling the native dialog writes no file');
  cancelPngExport(false);
  await click('.lane button');
  assert.equal(await page.textContent('#inspector h3'), 'grain-flicker');
  await command('open');
  assert.equal(await page.inputValue('#frame'), '0');
  await click('#file');
  // The popover's asynchronous toggle event moves focus to the first command.
  await page.waitForSelector('#create:focus');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'starter');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#commands'), false);
  assert.deepEqual(errors, []);
});

test('wire the mask in Inspector, export, reopen and compare to the reusable element', async t => {
  const { page, file, click, idle, command, errors } = await editor(t);
  cli('new', file, 'width=640', 'height=360');
  cli('add', file, 'grain', 'NODE-texture-grain', 'threshold=0.79', 'opacity=0.18');
  cli('add', file, 'patches', 'NODE-mask-noise');
  await command('open');
  await click('#libraryTab');
  await click('.entry.node[title^="NODE-composite "]');
  await idle();
  for (const [port, source] of [['foreground','grain.layer'], ['mask','patches.layer']]) {
    await page.getByLabel(port + ' input').selectOption(source);
    await idle();
  }
  await page.getByText('Use as output', { exact:true }).click();
  await idle();
  assert.equal(await page.textContent('#status'), 'Ready');
  assert.equal(await page.locator('.data-edge').count(), 2);
  await command('save');
  const exportedPath = join(dirname(file), 'frame-000000.png');
  const png = readFileSync(exportedPath);
  assert.equal(await page.textContent('#status'), 'Exported ' + exportedPath);
  const preset = join(file, '..', 'preset.json');
  cli('new', preset, 'width=640', 'height=360');
  cli('add', preset, 'dust', 'ELM-grain-patches');
  assert.ok(png.equals(Buffer.from(cli('snapshot', preset).png, 'base64')));
  await command('open');
  await click('[data-node-id="patches"]');
  await page.fill('#inspector [name=coverage]', '0');
  await click('#inspector .primary');
  await idle();
  assert.equal(cli('read', file).graph.nodes[1].props.coverage, 0);
  assert.equal(await page.textContent('#status'), 'Ready');
  assert.deepEqual(errors, []);
});

test('layer blending uses linear luminance, soft boundaries and repeatable seeds', async t => {
  const { page, file } = await editor(t);
  cli('new', file, 'width=256', 'height=128');
  cli('add', file, 'mix', 'NODE-composite');
  cli('add', file, 'white', 'NODE-composite', 'backgroundColor=#ffffff');
  cli('add', file, 'patches', 'NODE-mask-noise', 'scale=36');
  cli('connect', file, 'white.layer', 'mix.foreground');
  cli('connect', file, 'patches.layer', 'mix.mask');
  const plan = cli('build', file).plan;
  const pixels = async () => page.evaluate(async plan => {
    const renderer = await import('./runtime/render.js');
    renderer.resetLayers();
    await renderer.draw(plan);
    const { width, height } = plan.settings;
    const gl = renderer.canvas.getContext('webgl2');
    const bytes = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const red = bytes.filter((_, i) => i % 4 === 0);
    return { min: Math.min(...red), max: Math.max(...red), levels: new Set(red).size,
      image: renderer.canvas.toDataURL() };
  }, plan);
  const mask = plan.operations.find(op => op.id === 'patches').props;
  const blend = plan.operations.find(op => op.id === 'mix');
  const original = await pixels();
  assert.equal(original.min, 0);
  assert.equal(original.max, 255);
  assert.ok(original.levels > 50);
  assert.ok((await pixels()).image === original.image);
  mask.seed++;
  assert.ok((await pixels()).image !== original.image);
  mask.coverage = 0;
  assert.equal((await pixels()).max, 0);
  mask.coverage = 1;
  assert.equal((await pixels()).min, 255);
  blend.props.opacity = 0.5;
  assert.ok(Math.abs((await pixels()).min - 188) <= 1);
  blend.background = 'white';
  assert.equal((await pixels()).min, 255);
});
