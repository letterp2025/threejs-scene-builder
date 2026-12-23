import { compositionIndex, instance } from './runtime/compositions.js';

export const CARD_WIDTH = 248;
export const CARD_HEIGHT = 116;
export const BAR_HEIGHT = 30;
const GAP_X = 104;
const GAP_Y = 42;
const PAD = 16;

// Treat each expanded group as one rectangular block in its parent's layout.
// Endpoint strings stay intact for editing and accessibility, even when a wire
// terminates visually on a different card.
export function compositionLayout(graph, expanded, highlight, focusOnly) {
  const { contents, paths, owner } = compositionIndex(graph);
  const visible = new Map();
  const bars = new Map();
  const scopes = new Map();
  const revealed = new Set();
  const items = [...graph.timeline, ...graph.nodes];
  for (const item of items) {
    const path = paths.get(owner.get(item.target ?? item.id)) ?? [];
    scopes.set(item.id, path);
    if (highlight.has(item.id)) for (const group of path) revealed.add(group.id);
  }
  const open = id => expanded.has(id) || revealed.has(id);
  for (const item of items) {
    if (focusOnly && !highlight.has(item.id)) continue;
    const path = scopes.get(item.id);
    const folded = path.find(group => !open(group.id));
    visible.set(item.id, folded ? instance(folded.output) : item.id);
    if (folded && instance(folded.output) !== item.id) continue;
    const controls = [];
    for (const group of path) {
      if (instance(group.output) === item.id) controls.push({
        group, open: open(group.id), count: contents.get(group.id).size,
      });
      if (group === folded) break;
    }
    bars.set(item.id, controls);
  }

  const links = [];
  for (const edge of [...graph.links, ...graph.timeline.map(clip => ({
    from: clip.id, to: clip.target, animation: true,
  }))]) {
    const sourceId = visible.get(instance(edge.from));
    const destinationId = visible.get(instance(edge.to));
    if (sourceId && destinationId && sourceId !== destinationId)
      links.push({ ...edge, sourceId, destinationId });
  }

  const positions = new Map();
  const boundaries = [];
  function layout(ids, depth, group) {
    const blocks = new Map();
    const lookup = new Map();
    for (const id of ids) {
      const child = scopes.get(id)[depth];
      const key = child && open(child.id) ? child : id;
      if (!blocks.has(key)) blocks.set(key, { ids: [], rank: 0 });
      const block = blocks.get(key);
      block.ids.push(id);
      lookup.set(id, block);
    }
    for (const [key, block] of blocks) {
      if (typeof key === 'string') {
        const offset = BAR_HEIGHT * bars.get(key).length;
        block.width = CARD_WIDTH;
        block.height = CARD_HEIGHT + offset;
        block.place = (x, y) => positions.set(key, { x, y: y + offset });
      } else Object.assign(block, layout(block.ids, depth + 1, key));
    }
    const edges = links.map(edge => [lookup.get(edge.sourceId), lookup.get(edge.destinationId)])
      .filter(([a, b]) => a && b && a !== b);
    for (let pass = 0; pass < blocks.size; pass++) {
      let changed = false;
      for (const [a, b] of edges) {
        if (b.rank <= a.rank) {
          b.rank = a.rank + 1;
          changed = true;
        }
      }
      if (!changed) break;
    }
    const columns = new Map();
    for (const block of blocks.values()) {
      if (!columns.has(block.rank)) columns.set(block.rank, { blocks: [], width: 0, height: 0 });
      const column = columns.get(block.rank);
      column.width = Math.max(column.width, block.width);
      column.height += block.height + (column.blocks.length ? GAP_Y : 0);
      column.blocks.push(block);
    }
    const ordered = [...columns].sort(([a], [b]) => a - b).map(([, column]) => column);
    const width = PAD * 2 + ordered.reduce((w, col, i) => w + col.width + (i ? GAP_X : 0), 0);
    const height = PAD * 2 + Math.max(0, ...ordered.map(col => col.height));
    return { width, height, place(left, top) {
      if (group) boundaries.push({ group, left, top, width, height });
      let x = left + PAD;
      for (const column of ordered) {
        let y = top + (height - column.height) / 2;
        for (const block of column.blocks) {
          block.place(x + (column.width - block.width) / 2, y);
          y += block.height + GAP_Y;
        }
        x += column.width + GAP_X;
      }
    } };
  }
  const root = layout([...bars.keys()], 0);
  root.place(0, 0);
  for (const boundary of boundaries) {
    boundary.ports = [];
    for (const edge of links) {
      const sourcePath = scopes.get(instance(edge.from)) ?? [];
      const destinationPath = scopes.get(instance(edge.to)) ?? [];
      const sourceInside = sourcePath.some(candidate => candidate.id === boundary.group.id);
      const destinationInside = destinationPath.some(candidate => candidate.id === boundary.group.id);
      if (sourceInside === destinationInside) continue;
      boundary.ports.push({
        edge,
        side: destinationInside ? 'left' : 'right',
        direction: destinationInside ? 'input' : 'output',
        endpoint: destinationInside ? edge.to : edge.from,
      });
    }
  }
  return { width: root.width, height: root.height, positions, boundaries, bars, visible, links };
}
