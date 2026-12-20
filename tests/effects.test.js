import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserPath, openPage } from '../cli/render.js';
import { build, create, unpack } from '../cli/graph.js';
import { definition, defaults } from '../cli/catalog.js';
import { playbackPlan } from '../cli/playback.js';
import { atFrame } from '../cli/browser/motion.js';

function item(id, ref, props = {}, target) {
  const def = definition(ref);
  return { id, ref, version: def.version, props: { ...defaults(def.properties), ...props },
    ...(target ? { target } : {}) };
}

function scene(...nodes) {
  return { ...create(), settings: { width: 160, height: 90, frames: 12, fps: 25 },
    nodes, output: nodes.at(-1).id + '.layer' };
}

let browser, page;
test.before(async () => {
  browser = await chromium.launch({ executablePath: browserPath() });
  page = await openPage(browser, { operations: [] });
});
test.after(() => browser?.close());

async function capture(plan, reset = false, points) {
  return page.evaluate(async ({ plan, reset, points }) => {
    const runtime = await import('/render.js');
    if (reset) runtime.resetLayers();
    const png = await runtime.render(plan);
    if (!points) return png;
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    return points.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data).slice(0, 3));
  }, { plan, reset, points });
}

for (const [ref, opacity] of [['NODE-film-scratches', .38], ['NODE-particles-flakes', 1]]) {
  test(ref + ' cached fade matches fresh frames and a backward seek', async () => {
    const graph = scene(item('fx', ref, { opacity }));
    graph.timeline.push(item('fade', 'ANM-opacity', { start: 2, duration: 5, dOpacity: -opacity }, 'fx'));
    const frames = [1, 2, 4, 6, 7, 11, 4];
    const plan = playbackPlan(graph, '.');
    const sequence = [];
    for (const frame of frames) {
      const sampled = atFrame(plan, frame);
      assert.equal(sampled.operations[0].props.opacity, frame <= 2 ? opacity : frame === 4 ? opacity / 2 : 0);
      sequence.push(await capture(sampled, !sequence.length));
    }
    for (const [i, frame] of frames.entries()) {
      assert.ok(sequence[i] === await capture(build(graph, '.', frame), true), 'frame ' + frame);
    }
    assert.ok(sequence[0] !== sequence[2] && sequence[2] !== sequence[3]);
    assert.ok(sequence[3] === sequence[5]);
  });
}

test('opacity bounds, held ownership, single sample and exposed grain after unpacking', () => {
  const graph = scene(item('fx', 'ELM-aged-film', { opacity: .38 }));
  graph.timeline.push(item('fade', 'ANM-opacity', { start: 2, duration: 1, dOpacity: -.38 }, 'fx'));
  assert.equal(atFrame(playbackPlan(graph, '.'), 11).operations[0].props.opacity, .38);
  graph.timeline.push(item('other', 'ANM-opacity', { start: 9, duration: 2 }, 'fx'));
  assert.throws(() => build(graph, '.'), /fade owns frames 2 through 11/);
  graph.timeline.pop();
  graph.timeline[0].props.dOpacity = -1;
  assert.throws(() => build(graph, '.'), /fx.opacity/);
  graph.timeline[0] = item('arrive', 'ANM-opacity-envelope', { start: 2, duration: 3, hold: 2, exit: 3 }, 'fx');
  for (const packed of [true, false]) {
    if (!packed) unpack(graph, 'fx');
    const plan = playbackPlan(graph, '.');
    for (const [frame, value] of [[0,0],[2,0],[3,.19],[4,.38],[6,.38],[7,.38],[8,.19],[9,0],[11,0],[3,.19]]) {
      const sampled = atFrame(plan, frame);
      assert.deepEqual(sampled.operations, build(graph, '.', frame).operations);
      assert.equal(sampled.operations[0].props.opacity, value);
    }
  }
  graph.nodes.push(item('num', 'NODE-value-number'));
  graph.links.push({ from: 'num.value', to: graph.timeline[0].target + '.opacity' });
  assert.throws(() => build(graph, '.'), /already connected/);
});

test('image alpha, fractional edges, linear mask and opaque JPEG control', async () => {
  const [png, jpg] = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff000080';
    ctx.fillRect(40, 0, 60, 90);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(100, 0, 60, 90);
    return [canvas.toDataURL(), canvas.toDataURL('image/jpeg')];
  });
  const graph = scene(item('source', 'NODE-background'), item('move', 'NODE-transform', { x: .5 }),
    item('grade', 'NODE-color-adjust'), item('mask', 'NODE-background', { color: '#808080' }),
    item('mix', 'NODE-composite', { backgroundColor: '#0000ff', opacity: .5 }));
  graph.links = [{ from: 'source.layer', to: 'move.source' }, { from: 'move.layer', to: 'grade.source' },
    { from: 'grade.layer', to: 'mix.foreground' }, { from: 'mask.layer', to: 'mix.mask' }];
  const plan = build(graph, '.');
  Object.assign(plan.operations[0], { implementation: 'image', asset: png });
  const points = [[20,45],[40,45],[60,45],[130,45]];
  const pixels = await capture(plan, true, points);
  const encode = v => 255 * (1.055 * v ** (1 / 2.4) - .055);
  for (const [i, alpha] of [0,.25,.5,1].entries()) {
    const amount = alpha * .5 * ((128/255 + .055) / 1.055) ** 2.4;
    assert.ok(Math.abs(pixels[i][0] - (amount ? encode(amount) : 0)) < 4, JSON.stringify(pixels));
    assert.ok(Math.abs(pixels[i][2] - encode(1 - amount)) < 4);
  }
  plan.operations[0].asset = jpg;
  const opaque = await capture(plan, true, points);
  assert.ok(opaque[0][2] < 250 && opaque[3][0] > 88);
});
