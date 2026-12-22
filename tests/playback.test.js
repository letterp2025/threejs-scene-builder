import test from 'node:test';
import assert from 'node:assert/strict';
import { build, create } from '../cli/graph.js';
import { definition, defaults } from '../cli/catalog.js';
import { playbackPlan } from '../cli/playback.js';
import { atFrame } from '../cli/browser/motion.js';

function item(id, ref, props = {}) {
  const def = definition(ref);
  return { id, ref, version: def.version, props: { ...defaults(def.properties), ...props } };
}

test('playback matches CLI plans across clip boundaries and backward seeks', () => {
  const graph = create();
  graph.nodes.push(item('bg', 'ELM-noise-grain'), item('cube', 'NODE-mesh-box'),
    item('level', 'NODE-value-number', { value: 0.6 }));
  graph.links.push({ from:'bg.layer', to:'cube.background' }, { from:'level.value', to:'bg.threshold' });
  graph.output = 'cube.layer';
  graph.timeline.push(
    { ...item('noise', 'ANM-grain-flicker', { duration: 40 }), target:'bg' },
    { ...item('other', 'ANM-grain-flicker', { start: 45, duration: 60, seed: 42 }), target:'bg' },
    { ...item('spin', 'ANM-rotate', { start: 10, duration: 65 }), target:'cube' },
  );
  const plan = playbackPlan(graph, '.');
  for (const frame of [0, 20, 39, 40, 45, 74, 75, 104, 119, 50, 0]) {
    const { tracks, ...actual } = atFrame(plan, frame);
    assert.deepEqual(actual, build(graph, '.', frame));
  }
  graph.timeline[1].props.start = 39;
  assert.throws(() => playbackPlan(graph, '.'), /Overlapping clips/);
});

test('highlighting a transition and its clip preserves playback and validates members', () => {
  const graph = create();
  graph.nodes.push(item('a', 'NODE-background'), item('b', 'NODE-background'), item('edit', 'NODE-transition'));
  graph.links.push({ from:'a.layer', to:'edit.from' }, { from:'b.layer', to:'edit.to' });
  graph.output = 'edit.layer';
  graph.timeline.push({ ...item('showB', 'ANM-transition'), target:'edit' });
  const original = playbackPlan(graph, '.');
  graph.highlights.push({ id:'transition', name:'A to B', members:['a', 'b', 'edit', 'showB'] });
  assert.deepEqual(playbackPlan(graph, '.'), original);
  assert.deepEqual(graph.highlights[0].members, ['a', 'b', 'edit', 'showB']);
  graph.highlights[0].members.push('missing');
  assert.throws(() => playbackPlan(graph, '.'), /duplicate or missing members/);
});

test('grain flicker moves the speckles independently of the mask', () => {
  const graph = create();
  graph.nodes.push(item('dust', 'ELM-grain-patches', { maskSeed:79, maskX:10 }));
  graph.output = 'dust.layer';
  graph.timeline.push({ ...item('pulse', 'ANM-grain-flicker'), target:'dust' });
  const plan = playbackPlan(graph, '.');
  const frame = atFrame(plan, 25);
  const mask = frame.operations.find(op => op.id === 'dust/patches');
  assert.equal(mask.props.seed, 79);
  assert.equal(mask.props.offsetX, 10);
  assert.deepEqual(frame.operations, build(graph, '.', 25).operations);
  assert.notDeepEqual(frame.operations, plan.operations);
  assert.equal(frame.output, 'dust/blend');
});

test('2D clips sample relative to the saved pose, including adjacent and single-frame clips', () => {
  const graph = create();
  graph.nodes.push(item('crop', 'NODE-transform', { x: 5, y: -10, scale: 1.5, angle: 15 }));
  graph.output = 'crop.layer';
  graph.timeline.push(
    { ...item('move', 'ANM-transform-2d', {
      start: 3, duration: 5, dx: -8, dy: 20, dScale: -0.5, dAngle: 60
    }), target: 'crop' },
    { ...item('single', 'ANM-transform-2d', { start: 8, duration: 1, dx: 10 }), target: 'crop' }
  );
  const plan = playbackPlan(graph, '.');
  const base = graph.nodes[0].props;
  for (const frame of [2, 3, 5, 7, 8, 9, 5, 0]) {
    const { tracks, ...actual } = atFrame(plan, frame);
    assert.deepEqual(actual, build(graph, '.', frame));
    assert.deepEqual(actual.operations[0].props,
      frame === 5 ? { ...base, x: 1, y: 0, scale: 1.25, angle: 45 } :
      frame === 7 ? { ...base, x: -3, y: 10, scale: 1, angle: 75 } : base);
  }
});

test('the last scale sample stays within the validated lower bound', () => {
  const graph = create();
  graph.nodes.push(item('crop', 'NODE-transform'));
  graph.output = 'crop.layer';
  graph.timeline.push({ ...item('shrink', 'ANM-transform-2d', { duration: 12, dScale: -0.999 }), target: 'crop' });
  const end = build(graph, '.', 11);
  assert.equal(end.operations[0].props.scale, 1 - 0.999);
  assert.deepEqual(atFrame(playbackPlan(graph, '.'), 11).operations, end.operations);
});
