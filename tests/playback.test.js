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
