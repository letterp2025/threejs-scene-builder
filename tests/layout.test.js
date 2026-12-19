import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, layout, move, panels, readLayout, edges } from '../gui/src/layout.js';

test('all panel splits fit the minimum window, including extreme divider positions', () => {
  const tree = defaults(1320);
  for (const id of panels) for (const target of panels) {
    if (id === target) continue;
    for (const edge of edges) {
      const candidate = move(tree, id, target, edge);
      for (const ratio of [0.001, 0.999]) {
        for (const d of layout(candidate, 960, 630).dividers) d.node.ratio = ratio;
        const { rects, dividers } = layout(candidate, 960, 630);
        assert.equal(dividers.length, 2);
        const all = [...Object.values(rects), ...dividers.map(d => d.rect)];
        assert.equal(all.reduce((n, r) => n + r.width * r.height, 0), 960 * 630);
        for (const [i, a] of all.entries()) {
          assert.ok(a.width > 0 && a.height > 0 && a.x >= 0 && a.y >= 0);
          for (const b of all.slice(i + 1)) {
            assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x ||
              a.y + a.height <= b.y || b.y + b.height <= a.y);
          }
        }
      }
    }
  }
  assert.equal(layout(tree, 400, 400), null);
});

test('detached branches collapse without losing placement and invalid preferences reset', () => {
  const tree = move(defaults(960), 'viewer', 'network', 'right');
  const before = layout(tree, 960, 630);
  const floating = ['sidebar', 'network'];
  const bounds = { network: [-1200, 100, 700, 500] };
  const saved = { version: 1, tree, floating, bounds };
  const restore = value => readLayout(JSON.stringify(value), 960);
  assert.deepEqual(restore(saved), { tree, floating, bounds });
  assert.deepEqual(layout(tree, 960, 630, floating).rects,
    { viewer: { x: 0, y: 0, width: 960, height: 630 } });
  assert.deepEqual(layout(tree, 960, 630), before);
  for (const bad of [{ version: 2 }, { floating: panels }, { floating: ['network','network'] },
    { tree: { ...tree, ratio: 0 } }, { tree: { ...tree, a: 'sidebar' } }, { tree: null }]) {
    assert.deepEqual(restore({ ...saved, ...bad }), readLayout('{', 960));
  }
});
