import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { browserPath } from '../cli/render.js';
import '../gui/build.mjs';

const cli = (...args) => JSON.parse(execFileSync(process.execPath, ['cli/main.js', ...args], { maxBuffer: 16 << 20 }));

async function editor(t, { initialGraph, rejectSuggestions = false } = {}) {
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
    if (cmd === 'initial_graph') {
      if (!initialGraph) return null;
      initialGraph(file);
      return file;
    }
    if (cmd === 'scene' && args[0] === 'suggest' && rejectSuggestions) {
      rejectSuggestions = false;
      throw new Error('Unsupported graph operation');
    }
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
  await page.waitForSelector('#catalog .entry', { state: 'attached' });
  await idle();
  return {
    page, file, click, idle, command, errors, children,
    rejectDetach() { rejectDetach = true; },
    cancelPngExport(value) { cancelPngExport = value; },
    pngWriteCount() { return pngWriteCount; },
  };
}

test('a rejected suggestion request still opens the initial graph and preview', async t => {
  const { page, command, errors } = await editor(t, {
    initialGraph(file) {
      cli('new', file, 'width=160', 'height=90');
      cli('add', file, 'base', 'NODE-background');
      cli('output', file, 'base.layer');
      cli('highlight-create', file, 'intro', 'Intro', 'Start here', 'base');
    },
    rejectSuggestions: true,
  });
  assert.equal(await page.textContent('#status'), 'Ready');
  assert.equal(await page.isVisible('.graph-card[data-node-id="base"]'), true);
  assert.equal(await page.isVisible('#previewStage canvas'), true);
  assert.equal(await page.isEnabled('#play'), true);
  assert.match(await page.textContent('#catalog'), /Suggestions unavailable/);
  await page.selectOption('#highlightPicker', 'intro');
  assert.equal(await page.textContent('#highlightGuideDescription'), 'Start here');
  await command('reload');
  assert.doesNotMatch(await page.textContent('#catalog'), /Suggestions unavailable/);
  assert.deepEqual(errors, []);
});

test('named graph highlights explain one focused teaching step', async t => {
  const { page, file, click, idle, command, errors } = await editor(t);
  await command('create');
  cli('add', file, 'other', 'NODE-background');
  cli('add', file, 'third', 'NODE-background');
  await command('reload');
  await click('.entry.element[title^="ELM-noise-grain "]');
  await idle();
  await click('#highlightNew');
  await page.fill('#highlightName', 'Grain focus');
  assert.equal(await page.locator('#highlightMembers input:checked').count(), 1);
  await click('#highlightForm button[type=submit]');
  await idle();
  assert.deepEqual(cli('read', file).graph.highlights[0].members, ['noise-grain']);
  await click('#highlightEdit');
  await page.fill('#highlightName', 'Grain texture');
  await page.fill('#highlightDescription', 'This element supplies the grain layer.');
  await click('#highlightForm button[type=submit]');
  await idle();
  assert.equal(cli('read', file).graph.highlights[0].description, 'This element supplies the grain layer.');
  assert.equal(await page.locator('#highlightShow').count(), 0);
  assert.equal(await page.locator('#highlightPicker.has-highlights').count(), 1);
  assert.equal(await page.locator('#highlightStep').textContent(), 'Step 1 of 1');
  assert.equal(await page.locator('#highlightGuideDescription').textContent(), 'This element supplies the grain layer.');
  assert.equal(await page.locator('.graph-card.is-highlighted').count(), 1);
  assert.equal(await page.locator('.graph-card:visible').count(), 1);
  assert.ok(Number.parseInt(await page.textContent('#graphZoomValue'), 10) > 100);
  assert.equal(await page.getAttribute('#highlightView', 'aria-label'), 'Show full graph');
  await click('#highlightView');
  assert.equal(await page.locator('.graph-card:visible').count(), 3);
  assert.equal(await page.textContent('#highlightGuideDescription'), 'This element supplies the grain layer.');
  assert.equal(await page.getAttribute('#highlightView', 'aria-label'), 'Focus highlight');
  await click('#highlightView');
  assert.equal(await page.locator('.graph-card:visible').count(), 1);
  await click('#highlightEdit');
  await page.locator('#highlightMembers input[value="other"]').check();
  await click('#highlightForm button[type=submit]');
  await idle();
  assert.equal(await page.locator('.graph-card:visible').count(), 2);
  assert.equal(await page.locator('.graph-card.is-highlighted:visible').count(), 2);
  await click('#highlightRemove');
  await idle();
  assert.equal(cli('read', file).graph.highlights.length, 0);
  assert.equal(await page.locator('.graph-card:visible').count(), 3);
  assert.equal(await page.locator('#highlightPicker.has-highlights').count(), 0);
  cli('add', file, 'grain', 'NODE-texture-grain');
  await command('reload');
  await click('#libraryTab');
  const suggestion = page.locator('.entry.pattern').filter({ hasText: 'Add NODE-mask-noise' });
  assert.equal(await suggestion.count(), 1);
  assert.match(await suggestion.textContent(), /grain \(NODE-texture-grain\)/);
  await suggestion.click();
  await idle();
  assert.ok(cli('read', file).graph.nodes.some(node => node.id === 'mask' && node.ref === 'NODE-mask-noise'));
  assert.deepEqual(errors, []);
});

test('switching connected highlights refits cards and keeps the Inspector and links in sync', async t => {
  const { page, file, click, command, errors } = await editor(t);
  copyFileSync('sample-project/orange-grain/scene.graph.json', file);
  cli('animate', file, 'reveal', 'ANM-opacity', 'merge', 'dOpacity=0.5');
  cli('highlight-create', file, 'texture', 'Texture', '', 'grain', 'soften');
  cli('highlight-create', file, 'finish', 'Finish', '', 'orange', 'fade', 'merge', 'reveal');
  const original = readFileSync(file);
  await command('open');
  const zoom = () => page.textContent('#graphZoomValue');
  const choose = id => page.selectOption('#highlightPicker', id);
  await choose('texture');
  const textureZoom = await zoom();
  assert.equal(await page.locator('.data-edge.is-highlighted').count(), 1);
  await click('[data-node-id="soften"]');
  assert.equal(await page.textContent('#inspector h3'), 'soften');
  await click('#graphZoomOut');
  await choose('finish');
  assert.equal(await page.locator('.data-edge.is-highlighted').count(), 2);
  assert.equal(await page.locator('.animation-edge.is-highlighted').count(), 1);
  assert.equal(await page.locator('.graph-edge').count(), 3);
  await click('[data-node-id="reveal"]');
  assert.equal(await page.textContent('#inspector h3'), 'reveal');
  await click('#graphZoomIn');
  await choose('texture');
  assert.equal(await zoom(), textureZoom);
  await click('#highlightView');
  assert.equal(await page.locator('.graph-edge').count(), 6);
  await click('#highlightNext');
  assert.equal(await page.locator('.graph-card:visible').count(), 4);
  await choose('');
  assert.equal(await page.locator('.graph-edge').count(), 6);
  assert.deepEqual(readFileSync(file), original);
  assert.deepEqual(errors, []);
});

test('graph canvas pans across all world edges and cards stay fixed', async t => {
  const { page, file, click, command, errors } = await editor(t);
  const original = readFileSync('sample-project/orange-grain/scene.graph.json');
  writeFileSync(file, original);
  await command('open');
  const graph = page.locator('#graph');
  const card = page.locator('[data-node-id="orange"]');
  const camera = () => graph.locator('#graphCanvas').evaluate(el => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { x: -matrix.e / matrix.a, y: -matrix.f / matrix.a,
      tx: matrix.e, ty: matrix.f, zoom: matrix.a,
      width: Number.parseFloat(el.style.width), height: Number.parseFloat(el.style.height) };
  });
  const emptyPoint = async (dx = 0, dy = 0) => graph.evaluate((el, delta) => {
    const bounds = el.getBoundingClientRect();
    const minX = bounds.left + (delta.dx < 0 ? -delta.dx + 8 : 8);
    const maxX = bounds.right - (delta.dx > 0 ? delta.dx + 8 : 8);
    const minY = bounds.top + (delta.dy < 0 ? -delta.dy + 8 : 8);
    const maxY = bounds.bottom - (delta.dy > 0 ? delta.dy + 8 : 8);
    for (let y = minY + 12; y < maxY - 12; y += 28) {
      for (let x = minX + 12; x < maxX - 12; x += 32) {
        const hit = document.elementFromPoint(x, y);
        if (hit && el.contains(hit) && !hit.closest('button, input, select, textarea, .graph-card, .graph-edge')) {
          return { x, y };
        }
      }
    }
    throw new Error('No empty graph canvas point is available for panning');
  }, { dx, dy });
  const drag = async (dx, dy) => {
    const { x, y } = await emptyPoint(dx, dy);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  assert.equal(await page.isVisible('#highlightGuide'), false);
  const box = await graph.boundingBox();
  assert.ok(box.height > 0, 'the canvas must still have room when the guide is hidden');
  for (const [dx, dy] of [[32, 0], [-32, 0], [0, 28], [0, -28]]) {
    const before = await camera();
    await drag(dx, dy);
    const after = await camera();
    assert.ok(Math.abs(after.tx - before.tx - dx) < 1, `horizontal canvas movement should follow pointer delta ${dx}`);
    assert.ok(Math.abs(after.ty - before.ty - dy) < 1, `vertical canvas movement should follow pointer delta ${dy}`);
  }

  for (let index = 0; index < 7; index++) await drag(-220, -160);
  const afterRightBottom = await camera();
  assert.ok(afterRightBottom.x > afterRightBottom.width, 'the camera should travel beyond the graph on the right');
  assert.ok(afterRightBottom.y > afterRightBottom.height, 'the camera should travel beyond the graph at the bottom');
  for (let index = 0; index < 14; index++) await drag(220, 160);
  const beforeLeftTop = await camera();
  assert.ok(beforeLeftTop.x < 0, 'the camera should travel through negative X');
  assert.ok(beforeLeftTop.y < 0, 'the camera should travel through negative Y');

  await click('#graphFit');
  const beforeCardDrag = await camera();
  const beforeCard = await card.boundingBox();
  await page.mouse.move(beforeCard.x + beforeCard.width / 2, beforeCard.y + beforeCard.height / 2);
  await page.mouse.down();
  await page.mouse.move(beforeCard.x + beforeCard.width / 2 + 30, beforeCard.y + beforeCard.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual(await camera(), beforeCardDrag);
  assert.deepEqual(await card.boundingBox(), beforeCard);
  assert.deepEqual(readFileSync(file), original);
  assert.deepEqual(errors, []);
});

test('graph wheel zoom keeps the world point under the pointer and resize preserves camera center', async t => {
  const { page, file, click, command, errors } = await editor(t);
  writeFileSync(file, readFileSync('sample-project/orange-grain/scene.graph.json'));
  await command('open');
  const graph = page.locator('#graph');
  const readCamera = () => graph.locator('#graphCanvas').evaluate(el => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { x: -matrix.e / matrix.a, y: -matrix.f / matrix.a,
      tx: matrix.e, ty: matrix.f, zoom: matrix.a };
  });
  const bounds = await graph.boundingBox();
  const pointer = { x: bounds.x + bounds.width * 0.67, y: bounds.y + bounds.height * 0.36 };
  const beforeZoom = await readCamera();
  const worldUnderPointer = {
    x: (pointer.x - bounds.x - beforeZoom.tx) / beforeZoom.zoom,
    y: (pointer.y - bounds.y - beforeZoom.ty) / beforeZoom.zoom,
  };
  await page.mouse.move(pointer.x, pointer.y);
  await page.mouse.wheel(0, -180);
  const afterZoom = await readCamera();
  assert.ok(afterZoom.zoom > beforeZoom.zoom);
  assert.ok(Math.abs((pointer.x - bounds.x - afterZoom.tx) / afterZoom.zoom - worldUnderPointer.x) < 0.5);
  assert.ok(Math.abs((pointer.y - bounds.y - afterZoom.ty) / afterZoom.zoom - worldUnderPointer.y) < 0.5);

  const panStart = await graph.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    for (let y = bounds.top + 16; y < bounds.bottom - 16; y += 24) {
      for (let x = bounds.left + 16; x < bounds.right - 16; x += 28) {
        const hit = document.elementFromPoint(x, y);
        if (hit && el.contains(hit) && !hit.closest('button, input, select, textarea, .graph-card, .graph-edge')) return { x, y };
      }
    }
    throw new Error('No empty graph canvas point is available for panning');
  });
  const beforePan = await readCamera();
  await page.mouse.move(panStart.x, panStart.y);
  await page.mouse.down();
  await page.mouse.move(panStart.x + 36, panStart.y - 20, { steps: 4 });
  await page.mouse.up();
  const afterPan = await readCamera();
  assert.ok(Math.abs(afterPan.tx - beforePan.tx - 36) < 1);
  assert.ok(Math.abs(afterPan.ty - beforePan.ty + 20) < 1);

  const cameraCenter = () => graph.evaluate(el => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#graphCanvas')).transform);
    return { x: (el.clientWidth / 2 - matrix.e) / matrix.a,
      y: (el.clientHeight / 2 - matrix.f) / matrix.a };
  });
  const beforeResize = await cameraCenter();
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.waitForFunction((center) => {
    const graph = document.querySelector('#graph');
    const matrix = new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#graphCanvas')).transform);
    const current = { x: (graph.clientWidth / 2 - matrix.e) / matrix.a,
      y: (graph.clientHeight / 2 - matrix.f) / matrix.a };
    return Math.abs(current.x - center.x) < 0.5 && Math.abs(current.y - center.y) < 0.5;
  }, beforeResize);
  const afterResize = await cameraCenter();
  assert.ok(Math.abs(afterResize.x - beforeResize.x) < 0.5);
  assert.ok(Math.abs(afterResize.y - beforeResize.y) < 0.5);
  await click('#graphFit');
  const fitCenter = await cameraCenter();
  const worldCenter = await graph.locator('#graphCanvas').evaluate(el => ({
    x: Number.parseFloat(el.style.width) / 2,
    y: Number.parseFloat(el.style.height) / 2,
  }));
  assert.ok(Math.abs(fitCenter.x - worldCenter.x) < 0.5);
  assert.ok(Math.abs(fitCenter.y - worldCenter.y) < 0.5);
  assert.deepEqual(readFileSync(file), readFileSync('sample-project/orange-grain/scene.graph.json'));
  assert.deepEqual(errors, []);
});

test('move and resize panels, preserve drafts, cancel a drag, restore and reset', async t => {
  const { page, file, click, command, errors } = await editor(t);
  writeFileSync(file, readFileSync('sample-project/orange-grain/scene.graph.json'));
  await command('open');
  await click('[data-node-id="grain"]');
  assert.equal(await page.locator('.data-edge').count(), 5);
  const original = readFileSync(file);
  await page.setViewportSize({ width: 960, height: 660 });
  // The workspace ResizeObserver places the panels after the viewport changes.
  await page.waitForFunction(() =>
    document.querySelector('#sidebar').getBoundingClientRect().bottom === window.innerHeight);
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

test('2D motion survives Inspector edits, playback, reverse seeks and detached export', async t => {
  const { page, file, click, idle, command, errors, children } = await editor(t);
  cli('new', file, 'width=96', 'height=64', 'frames=8');
  cli('add', file, 'grid', 'NODE-pattern', 'style=checker', 'spacing=12');
  cli('preview', file, '0', 'grid.png');
  cli('add', file, 'photo', 'NODE-image-file', 'file=grid.png');
  cli('add', file, 'crop', 'NODE-transform');
  cli('connect', file, 'photo.layer', 'crop.source');
  cli('output', file, 'crop.layer');
  await command('open');
  await click('[data-node-id="photo"]');
  await click('#libraryTab');
  await page.fill('#search', 'transform 2d');
  const entry = page.locator('.entry.animation');
  assert.ok(await entry.isDisabled());
  assert.match(await entry.textContent(), /NODE-image-file.*NODE-transform/);
  await click('[data-node-id="crop"]');
  await click('#libraryTab');
  await entry.click();
  await idle();
  const props = { start: 2, duration: 5, dx: 8, dy: -6, dScale: 0.25, dAngle: 30 };
  for (const [key, value] of Object.entries(props)) {
    await page.fill('#inspector [name=' + key + ']', String(value));
  }
  await click('#inspector .primary');
  await idle();
  await command('open');
  const bar = page.locator('.lane button');
  assert.deepEqual(await bar.evaluate(b => [b.style.left, b.style.width]), ['25%', '62.5%']);
  assert.match(await bar.getAttribute('title'), /crop.x, crop.y, crop.scale, crop.angle/);
  await bar.click();
  for (const [key, value] of Object.entries(props)) {
    assert.equal(await page.inputValue('#inspector [name=' + key + ']'), String(value));
  }

  cli('render', file, '0', '7', 'sequence');
  const png = frame => readFileSync(join(dirname(file), 'sequence', '00000' + frame + '.png'));
  assert.ok(png(0).equals(png(2)) && png(0).equals(png(7)));
  assert.ok(!png(2).equals(png(4)) && !png(4).equals(png(6)));
  async function compare(viewer, frame) {
    await viewer.locator('#frame').evaluate((input, frame) => {
      input.value = frame;
      input.dispatchEvent(new Event('input'));
    }, frame);
    await command('save');
    const exported = readFileSync(join(dirname(file), 'frame-00000' + frame + '.png'));
    assert.ok(exported.equals(png(frame)), 'CLI and editor differ at ' + frame);
  }
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#frame').value === '7');
  for (const frame of [0, 2, 4, 6, 7, 4, 4]) await compare(page, frame);
  await click('#view');
  await page.getByRole('menuitem', { name: 'Detach Preview' }).click();
  await idle();
  const viewer = children.get('viewer');
  for (const frame of [6, 4, 2]) await compare(viewer, frame);
  page.once('dialog', dialog => dialog.accept());
  await click('#inspector .remove');
  await idle();
  await command('open');
  assert.equal(await viewer.locator('.lane button').count(), 0);
  assert.deepEqual(cli('read', file).graph.timeline, []);
  assert.deepEqual(errors, []);
});

test('each 2D track updates cached pixels and edge mode controls exposed areas', async t => {
  const { page, file } = await editor(t);
  cli('new', file, 'width=64', 'height=48', 'frames=8');
  cli('add', file, 'grid', 'NODE-pattern', 'style=checker', 'spacing=8', 'backgroundColor=#ff0000');
  cli('add', file, 'crop', 'NODE-transform');
  cli('connect', file, 'grid.layer', 'crop.source');
  cli('output', file, 'crop.layer');
  for (const [i, delta] of ['dx=8', 'dy=4', 'dScale=0.5', 'dAngle=30'].entries()) {
    cli('animate', file, 'move' + i, 'ANM-transform-2d', 'crop', 'start=' + 2*i, 'duration=2', delta);
  }
  for (const mode of ['black', 'wrap']) {
    cli('set', file, 'crop', 'edges=' + mode);
    const frames = await page.evaluate(async plan => {
      const renderer = await import('./runtime/render.js');
      const { atFrame } = await import('./runtime/motion.js');
      renderer.resetLayers();
      const gl = renderer.canvas.getContext('webgl2');
      const results = [];
      for (const frame of [0, 1, 3, 5, 7, 0]) {
        await renderer.draw(atFrame(plan, frame));
        const rgba = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        results.push({ image: renderer.canvas.toDataURL(), corner: [...rgba] });
      }
      return results;
    }, cli('playback', file).plan);
    assert.deepEqual(frames[0], frames.at(-1));
    assert.equal(new Set(frames.map(f => f.image)).size, 5);
    assert.deepEqual(frames[1].corner, mode === 'black' ? [0, 0, 0, 255] : [255, 0, 0, 255]);
  }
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

test('Library offers valid fades and shows the held interval', async t => {
  const { page, file, click, idle, command, errors } = await editor(t);
  cli('new', file, 'frames=12', 'width=160', 'height=90');
  for (const [id, value] of [['none', 0], ['some', .38], ['full', 1]]) {
    cli('add', file, id, 'NODE-composite', 'opacity=' + value);
  }
  await command('open');
  for (const [id, value] of [['none', 0], ['some', .38], ['full', 1]]) {
    await click('[data-node-id="' + id + '"]');
    await click('#libraryTab');
    const options = page.locator('.entry[title^="ANM-opacity "]');
    assert.equal(await options.count(), value === .38 ? 2 : 1);
    await options.last().click();
    await idle();
    assert.equal(await page.inputValue('#inspector [name=dOpacity]'), String(value ? -value : 1));
    await page.fill('#inspector [name=duration]', '5');
    await click('#inspector .primary');
    await idle();
    assert.ok(await page.locator('.lane .held').last().isVisible());
  }
  const before = readFileSync(file);
  await page.fill('#inspector [name=dOpacity]', '0.5');
  await click('#inspector .primary');
  await idle();
  assert.match(await page.textContent('#status'), /full.opacity/);
  assert.deepEqual(readFileSync(file), before);
  assert.deepEqual(errors, []);
});

test('edit multiline text, load a project font and compare CLI with editor playback', async t => {
  const font = ['C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf'].find(path => existsSync(path));
  if (!font) return t.skip('No local test font available');
  t.diagnostic('Local font ' + font);
  const { page, file, click, idle, command, errors } = await editor(t);
  copyFileSync(font, join(dirname(file), 'face.ttf'));
  cli('new', file, 'width=320', 'height=180', 'frames=10');
  cli('add', file, 'title', 'NODE-text', 'fontFile=face.ttf', 'color=#141414');
  cli('add', file, 'merge', 'NODE-composite', 'backgroundColor=#ffffff');
  cli('connect', file, 'title.layer', 'merge.foreground');
  cli('output', file, 'merge.layer');
  await command('open');
  await click('[data-node-id="title"]');
  assert.ok(await page.isVisible('.overflow-warning'));
  await page.fill('#inspector textarea', 'An opening\nTwo words');
  await page.fill('#inspector [name=size]', '24');
  await page.fill('#inspector [name=tracking]', '1.5');
  await page.fill('#inspector [name=wrapWidth]', '230');
  await page.selectOption('#inspector [name=style]', 'italic');
  await click('#inspector .primary');
  await idle();
  assert.equal(await page.textContent('#status'), 'Ready');
  assert.ok(!await page.isVisible('.overflow-warning'));
  await click('#libraryTab');
  await click('.entry[title^="ANM-text-reveal "]');
  await idle();
  await command('open');
  await click('[data-node-id="title"]');
  assert.equal(await page.inputValue('#inspector textarea'), 'An opening\nTwo words');
  cli('render', file, '0', '9', 'sequence');
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#frame').value === '9');
  for (const frame of [9,0,5,5]) {
    await page.locator('#frame').evaluate((input, n) => {
      input.value = n;
      input.dispatchEvent(new Event('input'));
    }, frame);
    await command('save');
    const png = '00000' + frame + '.png';
    const actual = readFileSync(join(dirname(file), 'frame-' + png));
    assert.ok(actual.equals(readFileSync(join(dirname(file), 'sequence', png))), 'frame ' + frame);
  }
  await page.fill('#inspector [name=fontFile]', '');
  await page.fill('#inspector textarea', 'Another title');
  await click('#inspector .primary');
  await idle();
  assert.equal(cli('read', file).graph.nodes[0].props.fontFile, '');
  assert.deepEqual(errors, []);
});

test('transition edits retain inputs and title across timeline trimming and two aspect ratios', async t => {
  const { page, file, click, idle, command, errors } = await editor(t);
  cli('new', file, 'width=160', 'height=90', 'frames=9', 'fps=25');
  cli('add', file, 'a', 'NODE-background', 'color=#ff0000');
  cli('add', file, 'b', 'NODE-background', 'color=#0000ff');
  cli('add', file, 'edit', 'NODE-transition', 'progress=0.25');
  cli('connect', file, 'a.layer', 'edit.from');
  cli('connect', file, 'b.layer', 'edit.to');
  cli('add', file, 'title', 'NODE-text', 'text=Title', 'size=18');
  cli('add', file, 'mix', 'NODE-composite');
  cli('connect', file, 'title.layer', 'mix.foreground');
  cli('connect', file, 'edit.layer', 'mix.background');
  cli('output', file, 'mix.layer');
  cli('animate', file, 'cut', 'ANM-transition', 'edit', 'alignment=end', 'editFrame=8', 'duration=4');
  assert.equal(cli('read', file).graph.timeline[0].props.start, 4);
  const before = cli('set', file, 'cut', 'alignment=center', 'editFrame=4', 'duration=5').graph;
  assert.equal(before.timeline[0].props.start, 2);
  await command('open');
  await click('[data-node-id="edit"]');
  assert.ok(await page.isDisabled('#inspector [name=progress]'));
  assert.ok(!await page.isVisible('#inspector [name=direction]'));
  await page.selectOption('#inspector [name=effect]', 'wipe');
  await page.selectOption('#inspector [name=direction]', 'up');
  await page.fill('#inspector [name=feather]', '12');
  await click('#inspector .primary');
  await idle();
  assert.equal(await page.textContent('#status'), 'Ready');
  const after = cli('read', file).graph;
  assert.deepEqual(after.timeline, before.timeline);
  assert.deepEqual(after.links, before.links);
  const handle = await page.locator('.trim.end').boundingBox();
  const lane = await page.locator('.lane').boundingBox();
  await page.mouse.move(handle.x + 3, handle.y + 6);
  await page.mouse.down();
  await page.mouse.move(handle.x + 3 + lane.width / 9, handle.y + 6);
  await page.mouse.up();
  await idle();
  assert.equal(await page.inputValue('#inspector [name=duration]'), '6');
  await page.getByLabel('Edit frame', { exact: true }).fill('4');
  await page.getByLabel('Align to edit').selectOption('center');
  await page.fill('#inspector [name=duration]', '5');
  assert.equal(await page.inputValue('#inspector [name=start]'), '2');
  assert.equal(await page.getByLabel('Edit frame', { exact: true }).inputValue(), '4');
  await page.fill('#inspector [name=duration]', '6');
  await click('#inspector .primary');
  await idle();
  assert.equal(cli('read', file).graph.timeline[0].props.start, 1);
  for (const [w,h] of [[160,90],[90,160]]) {
    cli('settings', file, 'width=' + w, 'height=' + h);
    await command('open');
    cli('render', file, '0', '8', 'sequence');
    await click('#play');
    await page.waitForFunction(() => document.querySelector('#frame').value === '8');
    for (const frame of [8,4,0,4]) {
      await page.locator('#frame').evaluate((input, n) => {
        input.value = n;
        input.dispatchEvent(new Event('input'));
      }, frame);
      await command('save');
      const png = '00000' + frame + '.png';
      const actual = readFileSync(join(dirname(file), 'frame-' + png));
      assert.ok(actual.equals(readFileSync(join(dirname(file), 'sequence', png))), 'frame ' + frame);
      if (frame === 4) assert.ok(actual.equals(Buffer.from(cli('snapshot',file,'4').png, 'base64')));
    }
  }
  assert.deepEqual(errors, []);
});
