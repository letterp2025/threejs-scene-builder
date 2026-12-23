import { compositionIndex, instance } from './runtime/compositions.js';

export const CARD_WIDTH = 248;
export const CARD_HEIGHT = 116;
const GAP_X = 104;
const GAP_Y = 42;
const PAD = 24;

// Lay out each expanded scope as a single box in its parent. External edges
// keep their saved endpoints, even when drawn through a plug to an inner card.
export function compositionLayout(graph, openId, highlight = new Set(), focusOnly = false) {
  const { groups, owner, paths } = compositionIndex(graph);
  const expanded = new Set((paths.get(openId) ?? []).map(group => group.id));
  const visible = new Map();
  const members = new Set();
  const items = [...graph.nodes, ...graph.timeline];
  for (const item of items) {
    const path = paths.get(owner.get(item.target ?? item.id)) ?? [];
    const proxy = path.find(group => !expanded.has(group.id))?.id ?? item.id;
    visible.set(item.id, proxy);
    if (highlight.has(item.id)) {
      members.add(proxy);
      for (const group of path) {
        members.add(group.id);
        if (!expanded.has(group.id)) break;
      }
    }
  }
  const shown = id => visible.get(id) === id && (!focusOnly || members.has(id));
  const links = [];
  const boundaries = [];
  const positions = new Map();
  const portMap = new Map();
  function connect(edge, sourceId, destinationId) {
    if (!shown(sourceId) || !shown(destinationId)) return;
    const link = { ...edge, sourceId, destinationId };
    let endpoint = edge.to;
    while (expanded.has(link.destinationId)) {
      const group = groups.get(link.destinationId);
      const input = group.inputs.find(input => group.id + '.' + input.port === endpoint);
      if (!input || !shown(instance(input.to))) break;
      portMap.get(group.id).push({ edge: link, side: 'left', direction: 'input', endpoint: endpoint + ' → ' + input.to });
      endpoint = input.to;
      link.destinationId = instance(endpoint);
      link.innerTo = endpoint;
    }
    if (expanded.has(sourceId))
      portMap.get(sourceId).push({ edge: link, side: 'right', direction: 'output', endpoint: edge.from });
    links.push(link);
  }
  for (const id of expanded) portMap.set(id, []);
  for (const edge of graph.links) connect(edge, instance(edge.from), instance(edge.to));
  for (const clip of graph.timeline)
    connect({ from: clip.id, to: clip.target, animation: true }, clip.id, clip.target);

  function arrange(scope) {
    const boxes = new Map();
    for (const item of items) {
      if (!shown(item.id) || owner.get(item.target ?? item.id) !== scope?.id) continue;
      boxes.set(item.id, expanded.has(item.id) ? arrange(groups.get(item.id)) : { width: CARD_WIDTH, height: CARD_HEIGHT });
    }
    if (scope) {
      boxes.set(scope.id, { width: CARD_WIDTH, height: CARD_HEIGHT });
      if (scope.output) connect({ from: scope.output, to: scope.id + '.published', published: true },
        instance(scope.output), scope.id);
    }
    const ranks = new Map([...boxes.keys()].map(id => [id, 0]));
    const edges = graph.links.map(edge => [instance(edge.from), instance(edge.to)]);
    for (const clip of graph.timeline) edges.push([clip.id, clip.target]);
    for (let pass = 0; pass < boxes.size; pass++) {
      let changed = false;
      for (const [from, to] of edges) {
        if (!boxes.has(from) || !boxes.has(to) || ranks.get(to) > ranks.get(from)) continue;
        ranks.set(to, ranks.get(from) + 1);
        changed = true;
      }
      if (!changed) break;
    }
    if (scope && boxes.size > 1) ranks.set(scope.id, Math.max(...ranks.values()) + 1);
    const columns = new Map();
    for (const [id, rank] of ranks) {
      if (!columns.has(rank)) columns.set(rank, []);
      columns.get(rank).push(id);
    }
    const columnHeight = ids => ids.reduce((sum, id) => sum + boxes.get(id).height + GAP_Y, -GAP_Y);
    const height = Math.max(CARD_HEIGHT, ...[...columns.values()].map(columnHeight)) + 2 * PAD;
    let x = PAD;
    for (const [, ids] of [...columns].sort(([a], [b]) => a - b)) {
      const width = Math.max(...ids.map(id => boxes.get(id).width));
      let y = (height - columnHeight(ids)) / 2;
      for (const id of ids) {
        const box = boxes.get(id);
        box.x = x + (width - box.width) / 2;
        box.y = y;
        y += box.height + GAP_Y;
      }
      x += width + GAP_X;
    }
    return { width: Math.max(CARD_WIDTH + 2 * PAD, x - GAP_X + PAD), height, boxes, scope };
  }
  function place(box, left, top) {
    if (box.scope) boundaries.push({ group: box.scope, left, top, width: box.width,
      height: box.height, ports: portMap.get(box.scope.id) });
    for (const [id, child] of box.boxes) {
      const x = left + child.x, y = top + child.y;
      if (child.boxes) place(child, x, y);
      else positions.set(id, { x, y });
    }
  }
  const root = arrange(null);
  place(root, 0, 0);
  return { width: root.width, height: root.height, positions, boundaries, visible, links, members, expanded };
}
