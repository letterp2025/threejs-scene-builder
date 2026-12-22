import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserPath, openPage } from '../cli/render.js';
import { build, create, unpack } from '../cli/graph.js';
import { definition, defaults } from '../cli/catalog.js';
import { playbackPlan } from '../cli/playback.js';
import { atFrame, editOffset } from '../cli/browser/motion.js';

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

test('legacy text upgrades without changing the centered black plate', async () => {
  const title = item('title', 'NODE-text', { size: 22, text: 'Old title', font: 'serif' });
  title.version = '1.0.0';
  for (const key of definition(title.ref).addedInMinor) delete title.props[key];
  const plan = build(scene(title), '.');
  assert.equal(plan.operations[0].props.background, 'black');
  const legacy = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.font = 'bold 22px serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Old title', 80, 45);
    return canvas.toDataURL();
  });
  const original = structuredClone(plan);
  Object.assign(original.operations[0], { implementation: 'image', asset: legacy });
  assert.ok(await capture(plan, true) === await capture(original, true));
});

test('title layout keeps blank lines, wraps words and preserves graphemes', async () => {
  const emoji = '\u{1f469}\u200d\u{1f680}';
  const props = item('title', 'NODE-text', { text: 'a\u0301\n\n' + emoji, size: 15, tracking: 1 }).props;
  const [glyphs, lines, wrapped] = await page.evaluate(async props => {
    const { layout } = await import('/text.js');
    const ctx = document.createElement('canvas').getContext('2d');
    const measure = p => layout(ctx, p, p.font, { width: 160, height: 90 }, 'grapheme');
    const title = measure(props);
    const other = measure({ ...props, text: 'One two', wrapWidth: ctx.measureText('One ').width });
    return [title.runs.map(run => run.text), title.lines.length, other.lines.map(line => line.text)];
  }, props);
  assert.deepEqual(glyphs, ['a\u0301', emoji]);
  assert.equal(lines, 3);
  assert.deepEqual(wrapped, ['One', 'two']);
});

test('transparent title treatments reveal, hold, exit, seek and unpack', async () => {
  for (const [ref, unit, effect] of [['ELM-chapter-title','word','rise'], ['ELM-quotation','line','fade'],
    ['ELM-lower-third','block','wipe'], ['ELM-highlighted-phrase','grapheme','type-on']]) {
    const graph = scene(item('title', ref, { text: 'First line\r\nNext one', size: 16, x: 0, y: 0,
      color: '#171717', anchor: 'center', outline: 1, fill: 'gradient', padding: 2 }),
      item('move', 'NODE-transform', { x: 5, edges: 'transparent' }),
      item('mix', 'NODE-composite', { backgroundColor: '#ffffff' }));
    graph.links = [{ from:'title.layer', to:'move.source' }, { from:'move.layer', to:'mix.foreground' }];
    graph.timeline.push(item('show', 'ANM-text-reveal', { start: 1, duration: 5, hold: 1, exit: 4, unit, effect }, 'title'));
    const plan = playbackPlan(graph, '.');
    const clips = [];
    for (const frame of [0,1,3,5,6,7,10,11,3]) {
      const sample = atFrame(plan, frame);
      assert.deepEqual(sample.operations, build(graph, '.', frame).operations);
      clips.push(await capture(sample, frame === 0));
    }
    assert.ok(clips[0] === clips[1] && clips[1] === clips[6] && clips[6] === clips[7]);
    assert.ok(clips[3] === clips[4] && clips[4] === clips[5]);
    assert.ok(clips[2] !== clips[0] && clips[2] !== clips[3] && clips[2] === clips[8], ref);
    assert.deepEqual(await capture(atFrame(plan, 5), true, [[0,0],[159,89]]), [[255,255,255],[255,255,255]]);
    unpack(graph, 'title');
    assert.ok(clips[2] === await capture(build(graph, '.', 3), true));
    graph.timeline[0].props.exit = 1;
    assert.throws(() => build(graph, '.'), /two frames/);
    Object.assign(graph.timeline[0].props, { hold: 0, exit: 0, phase: 'exit' });
    assert.ok(clips[3] === await capture(build(graph, '.', 1), true));
    assert.ok(clips[0] === await capture(build(graph, '.', 5)));
    graph.nodes[0].props.fontFile = 'absent.woff2';
    assert.throws(() => build(graph, '.'), /fontFile.*unavailable/);
  }
});

function transitionScene(effect = 'cross-dissolve', duration = 5) {
  const graph = scene(item('a', 'NODE-background', { color: '#ff0000' }),
    item('b', 'NODE-background', { color: '#0000ff' }), item('edit', 'NODE-transition', { effect }));
  graph.settings.frames = 40;
  graph.links = [{ from: 'a.layer', to: 'edit.from' }, { from: 'b.layer', to: 'edit.to' }];
  graph.timeline.push(item('cut', 'ANM-transition', { start: 10, duration }, 'edit'));
  return graph;
}

test('transition ownership, exact cuts, alignment, validation and manual progress', () => {
  const graph = transitionScene();
  const plan = playbackPlan(graph, '.');
  for (const [frame, value] of [[9,0],[10,0],[12,.5],[14,1],[15,1],[12,.5]]) {
    const sample = atFrame(plan, frame);
    assert.equal(sample.operations.at(-1).props.progress, value);
    assert.deepEqual(sample.operations, build(graph, '.', frame).operations);
  }
  for (const duration of [5,6]) {
    assert.deepEqual(['start','center','end'].map(mode => editOffset(duration, mode)), [0,Math.floor(duration / 2),duration]);
  }
  const clip = graph.timeline[0];
  clip.props.duration = 1;
  for (const frame of [9,10,11])
    assert.equal(build(graph, '.', frame).operations.at(-1).props.progress, Number(frame >= 10));
  graph.timeline.push(item('other','ANM-transition',{ start: 20, duration: 2 },'edit'));
  assert.throws(() => build(graph, '.'), /Overlapping clips/);
  graph.timeline.pop();
  clip.props.duration = 31;
  assert.throws(() => build(graph, '.'), /fit within/);
  clip.props.duration = 5;
  graph.nodes.push(item('num','NODE-value-number'));
  graph.links.push({ from: 'num.value', to: 'edit.progress' });
  assert.throws(() => build(graph, '.'), /already connected/);
  graph.links.pop();
  graph.nodes.pop();
  graph.timeline.pop();
  const props = graph.nodes.at(-1).props;
  props.progress = .42;
  assert.equal(build(graph, '.', 15).operations.at(-1).props.progress, .42);
  for (const [key, value] of [['direction','around'],['progress',2],['feather',-1]]) {
    const old = props[key];
    props[key] = value;
    assert.throws(() => build(graph, '.'), new RegExp('edit.' + key));
    props[key] = old;
  }
  graph.links.pop();
  assert.throws(() => build(graph, '.'), /Missing input edit.to/);
  graph.links.push({ from: 'edit.layer', to: 'edit.to' });
  assert.throws(() => build(graph, '.'), /Cycle/);
});

test('linear dissolve agrees with animated Normal at 25 fps', async () => {
  for (const duration of [6,12,25]) {
    const graph = transitionScene('cross-dissolve', duration);
    const normal = structuredClone(graph);
    normal.nodes[2] = item('edit','NODE-composite',{ opacity: 0 });
    normal.links[0].to = 'edit.background';
    normal.links[1].to = 'edit.foreground';
    normal.timeline[0] = item('fade','ANM-opacity',{ start: 10, duration, dOpacity: 1 },'edit');
    const frames = [9,10,10 + Math.floor(duration/2),9 + duration,10 + duration];
    const images = [];
    for (const f of frames) images.push(await capture(build(graph, '.', f), f === 9));
    for (const [i, f] of frames.entries())
      assert.ok(images[i] === await capture(build(normal, '.', f), f === 9), 'frame ' + f);
  }
});

test('transition endpoints, directions, feather, midpoint, seeks and frame cost', async t => {
  const red = [255,0,0], blue = [0,0,255];
  for (const effect of definition('NODE-transition').properties.effect.choices) {
    const graph = transitionScene(effect);
    const p = graph.nodes[2].props;
    p.color = '#00ff00';
    p.feather = 8;
    const probes = [[0,0],[159,89],[79,45],[80,45]];
    const plan = playbackPlan(graph, '.');
    const pixels = (frame, reset = false) => capture(atFrame(plan, frame), reset, probes);
    assert.deepEqual(await pixels(10,true), probes.map(() => red));
    const start = performance.now();
    const mid = await pixels(12);
    assert.deepEqual(await pixels(14), probes.map(() => blue));
    assert.deepEqual(await pixels(12), mid);
    t.diagnostic(effect + ' at 160x90, average ms including PNG encode, decode and IPC ' +
      ((performance.now() - start) / 3).toFixed(1));
    if (effect === 'dip-to-color') assert.deepEqual(mid[0], [0,255,0]);
    else if (effect === 'cross-dissolve') assert.ok(Math.abs(mid[0][0] - 188) <= 1 && mid[0][0] === mid[0][2]);
    else {
      assert.deepEqual(mid.slice(0,2), [blue,red]);
      if (effect === 'push') assert.deepEqual(mid.slice(2), [blue,red]);
      else assert.ok(mid[2][0] && mid[2][2]);
      for (const direction of ['left','right','up','down']) {
        p.direction = direction;
        const first = ['right','down'].includes(direction) ? blue : red;
        const last = first === red ? blue : red;
        const result = await capture(build(graph, '.', 12), true, probes);
        assert.deepEqual(result.slice(0,2), [first,last]);
      }
    }
  }
});

test('push displaces both shots and slide leaves the outgoing shot fixed', async () => {
  const graph = transitionScene('slide-over');
  graph.nodes[0].props.style = 'gradient';
  graph.nodes[0].props.endColor = '#00ff00';
  const probes = [[40,45],[120,45]];
  const original = await capture(build(graph, '.', 9), true, probes);
  const slide = await capture(build(graph, '.', 12), false, probes);
  graph.nodes[2].props.effect = 'push';
  const push = await capture(build(graph, '.', 12), true, probes);
  assert.deepEqual(slide[1], original[1]);
  assert.deepEqual(push[1], original[0]);
  assert.notDeepEqual(push[1], slide[1]);
});
