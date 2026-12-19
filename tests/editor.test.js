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
  const context = await browser.newContext({ viewport: { width:1320, height:860 } });
  const page = await context.newPage();
  const errors = [];
  const children = new Map();
  let rejectDetach = false;
  let cancelPngExport = false;
  let pngWriteCount = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  // Substitute only the native dialog and IPC bridge. Use the real CLI and WebGL runtime.
  await page.exposeFunction('invoke', async (cmd, { args, graphFile, frame, path, dataUrl, action, panel, token } = {}) => {
    if (cmd === 'panel_window') {
      if (action === 'open') {
        if (rejectDetach) throw new Error('Window unavailable');
        const child = await page.context().newPage();
        child.setDefaultTimeout(5000);
        child.on('pageerror', e => errors.push(e.message));
        await child.addInitScript(config => { window.__SCENE_PANEL__ = config; }, { id: panel, token });
        children.set(panel, child);
        await child.goto('https://editor.invalid/');
      } else if (action === 'close') {
        await children.get(panel)?.close();
        children.delete(panel);
      }
      return;
    }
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
  await page.context().route('https://editor.invalid/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    return route.fulfill({ path: join('gui/dist', path), headers:{ 'Content-Security-Policy': csp } });
  });
  await page.goto('https://editor.invalid/');
  const click = selector => page.locator(selector).click();
  const idle = () => page.waitForSelector('body:not([aria-busy])');
  const command = async id => { await click('#file'); await click('#' + id); await idle(); };
  await idle();
  return {
    page, file, click, idle, command, errors, children,
    rejectDetach() { rejectDetach = true; },
    cancelPngExport(value) { cancelPngExport = value; },
    pngWriteCount() { return pngWriteCount; },
  };
}

test('move and resize panels, preserve drafts, cancel a drag, restore and reset', async t => {
  const { page, file, click, command, errors } = await editor(t);
  writeFileSync(file, readFileSync('sample-project/orange-grain/scene.graph.json'));
  await command('open');
  await click('[data-node-id="grain"]');
  assert.equal(await page.locator('.data-edge').count(), 5);
  const original = readFileSync(file);
  await page.setViewportSize({ width: 960, height: 660 });
  const box = selector => page.locator(selector).boundingBox();
  const preview = await box('#viewer');
  await page.fill('#inspector [name=opacity]', '0.23');
  await page.locator('.splitter.y').press('ArrowUp');
  assert.equal((await box('#viewer')).height, preview.height - 10);
  const bar = await box('.splitter.x');
  await page.mouse.move(bar.x + 3, bar.y + 100);
  await page.mouse.down();
  await page.mouse.move(bar.x - 40, bar.y + 100);
  await page.mouse.up();
  assert.ok((await box('#viewer')).width < preview.width);
  await page.locator('.splitter.x').dblclick();
  assert.equal((await box('#viewer')).width, preview.width);
  const drag = async () => {
    await page.locator('#network .grip').hover();
    await page.mouse.down();
    await page.mouse.move(preview.width - 20, 200, { steps: 5 });
    await page.waitForSelector('.drop-hint:visible');
  };
  await drag();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal((await box('#viewer')).width, preview.width);
  await drag();
  await page.mouse.up();
  const side = await box('#network');
  assert.equal(side.y, preview.y);
  assert.ok(side.x > 300);
  assert.equal(await page.locator(':popover-open').count(), 0);
  await click('#graphZoomIn');
  const zoom = await page.textContent('#graphZoomValue');
  await click('#previewFocus');
  await page.keyboard.press('Escape');
  assert.deepEqual(await box('#network'), side);
  assert.equal(await page.textContent('#graphZoomValue'), zoom);
  await click('#graphFit');
  assert.equal(await page.inputValue('#inspector [name=opacity]'), '0.23');
  await page.reload();
  await page.waitForSelector('.grip');
  assert.deepEqual(await box('#network'), side);
  await click('#view');
  await page.getByText('Reset layout', { exact: true }).click();
  assert.deepEqual(await box('#viewer'), preview);
  assert.deepEqual(readFileSync(file), original);
  assert.deepEqual(errors, []);
});

test('failed window creation leaves all panels docked and usable', async t => {
  const { page, click, idle, errors, rejectDetach } = await editor(t);
  rejectDetach();
  await click('#viewer .grip');
  await page.getByRole('menuitem', { name: 'Detach Preview' }).click();
  await idle();
  assert.match(await page.textContent('#status'), /Window unavailable/);
  for (const selector of ['#viewer', '#network', '#sidebar']) assert.ok(await page.isVisible(selector));
  await click('#graphFocus');
  await click('#graphFocus');
  assert.ok(await page.isVisible('#viewer'));
  assert.deepEqual(errors, []);
});

test('detached panels share selection, drafts, edits, playback and PNG capture', async t => {
  const { page, file, click, idle, command, errors, children } = await editor(t);
  writeFileSync(file, readFileSync('sample-project/film-wear/scene.graph.json'));
  await command('open');
  const menu = async name => {
    await click('#view');
    await page.getByRole('menuitem', { name, exact: true }).click();
    await idle();
    assert.equal(await page.textContent('#status'), 'Ready');
  };
  await click('#previewZoomIn');
  await click('#play');
  await menu('Detach Preview');
  const viewer = children.get('viewer');
  assert.equal(await viewer.textContent('#previewZoomValue'), '125%');
  assert.equal(await viewer.getAttribute('#play', 'aria-label'), 'Play');
  await viewer.click('.lane button');
  await page.waitForFunction(() => document.querySelector('#inspector h3').textContent === 'jitter');
  await menu('Detach Scene graph');
  await children.get('network').click('[data-node-id="dust"]');
  await page.waitForSelector('#inspector [name=opacity]');
  await menu('Dock Scene graph');
  await page.fill('#inspector [name=opacity]', '0.27');
  await menu('Detach Sidebar');
  const sidebar = children.get('sidebar');
  assert.equal(await sidebar.inputValue('#inspector [name=opacity]'), '0.27');
  await sidebar.click('#inspector .primary');
  await page.waitForSelector('body[aria-busy]');
  await idle();
  assert.equal(cli('read', file).graph.nodes.find(n => n.id === 'dust').props.opacity, 0.27);
  await sidebar.fill('#inspector [name=opacity]', '0.14');
  await menu('Dock Sidebar');
  assert.equal(await page.inputValue('#inspector [name=opacity]'), '0.14');
  await viewer.locator('#frame').press('Home');
  await viewer.click('#play');
  await viewer.waitForFunction(() => document.querySelector('#frame').valueAsNumber > 1);
  await viewer.click('#play');
  await viewer.locator('#frame').evaluate(input => {
    input.value = '12';
    input.dispatchEvent(new Event('input'));
  });
  const frame = await viewer.inputValue('#frame');
  await page.waitForSelector('#save:enabled', { state:'attached' });
  await command('save');
  const output = join(dirname(file), 'frame-' + frame.padStart(6, '0') + '.png');
  const detached = readFileSync(output);
  assert.equal(detached.readUInt32BE(16), 1920);
  assert.equal(detached.readUInt32BE(20), 1080);
  await viewer.click('.dock-back');
  await page.waitForSelector('#viewer:visible');
  await idle();
  assert.equal(await page.inputValue('#frame'), frame);
  assert.equal(await page.textContent('#previewZoomValue'), '125%');
  await command('save');
  const docked = readFileSync(output);
  const cliFrame = Buffer.from(cli('snapshot', file, frame).png, 'base64');
  // Across separate WebGL contexts the film scene occasionally differs by
  // one 8-bit step. Compare all RGBA samples, with a tight cap on differences.
  const differences = await page.evaluate(async images => {
    const pixels = await Promise.all(images.map(async base64 => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }));
    return pixels.slice(1).map(other => {
      let count = 0, max = 0;
      pixels[0].forEach((v, i) => {
        if (v !== other[i]) count++;
        max = Math.max(max, Math.abs(v - other[i]));
      });
      return { count, max };
    });
  }, [detached, docked, cliFrame].map(png => png.toString('base64')));
  for (const diff of differences) assert.ok(diff.max <= 1 && diff.count <= 16, JSON.stringify(diff));
  await menu('Detach Preview');
  writeFileSync(file, readFileSync('sample-project/orange-grain/scene.graph.json'));
  await command('open');
  assert.equal(await children.get('viewer').inputValue('#frame'), '0');
  assert.equal(await children.get('viewer').textContent('#fps'), '24 fps');
  assert.equal(await children.get('viewer').locator('.lane button').count(), 0);
  await menu('Reset layout');
  assert.equal(children.size, 0);
  assert.deepEqual(errors, []);
});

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
  await click('#view');
  await page.getByRole('menuitem', { name: 'Detach Preview' }).click();
  await idle();
  assert.equal(await page.isVisible('#viewer'), false);
  await command('save');
  assert.ok(png.equals(readFileSync(exportedPath)), 'Detached grain export matches docked bytes');
  await click('#view');
  await page.getByRole('menuitem', { name: 'Dock Preview' }).click();
  await idle();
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
