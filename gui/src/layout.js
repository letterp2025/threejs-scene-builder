export const names = { viewer: 'Preview', network: 'Scene graph', sidebar: 'Sidebar' };
export const panels = Object.keys(names);
export const edges = ['left', 'right', 'top', 'bottom'];
const minimum = { viewer: [320, 220], network: [320, 160], sidebar: [268, 180] };
const gap = 6;

function split(axis, a, b, ratio = 0.5) {
  return { axis, a, b, ratio, initial: ratio };
}

export function defaults(width) {
  const side = Math.max(268, Math.min(340, width * 0.23));
  return split('x', split('y', 'viewer', 'network', 0.62), 'sidebar', 1 - side / Math.max(960, width));
}

export function readLayout(raw, width) {
  try {
    const { version, tree, floating, bounds } = JSON.parse(raw);
    const seen = new Set();
    const fraction = n => Number.isFinite(n) && n > 0 && n < 1;
    function valid(node, depth) {
      if (panels.includes(node) && !seen.has(node)) {
        seen.add(node);
        return true;
      }
      return depth < 2 && node && ['x', 'y'].includes(node.axis) &&
        fraction(node.ratio) && fraction(node.initial) && valid(node.a, depth + 1) && valid(node.b, depth + 1);
    }
    if (version === 1 && valid(tree, 0) && seen.size === panels.length &&
        Array.isArray(floating) && floating.length < panels.length &&
        new Set(floating).size === floating.length && floating.every(id => seen.has(id))) {
      return { tree, floating, bounds: bounds && typeof bounds === 'object' ? bounds : {} };
    }
  } catch { /* Use the default workspace for missing or damaged preferences. */ }
  return { tree: defaults(width), floating: [], bounds: {} };
}

// A floating panel retains its leaf. Collapsing its branch keeps the old dock location and ratio.
export function layout(tree, width, height, hidden = []) {
  const rects = {};
  const dividers = [];
  function measure(node) {
    if (typeof node === 'string') return hidden.includes(node) ? null : { node, size: minimum[node], ids: [node] };
    const a = measure(node.a);
    const b = measure(node.b);
    if (!a || !b) return a || b;
    const size = a.size.map((v, i) => i === (node.axis === 'x' ? 0 : 1)
      ? v + gap + b.size[i] : Math.max(v, b.size[i]));
    return { node, a, b, size, ids: [...a.ids, ...b.ids] };
  }
  function place({ node, a, b }, rect) {
    if (!a) {
      rects[node] = rect;
      return;
    }
    const axis = node.axis;
    const index = axis === 'x' ? 0 : 1;
    const dimension = index ? 'height' : 'width';
    const span = rect[dimension] - gap;
    const min = a.size[index];
    const max = span - b.size[index];
    const value = Math.max(min, Math.min(max, Math.round(span * node.ratio)));
    const position = rect[axis] + value;
    dividers.push({ node, min, max, span, value, ids: a.ids,
      rect: { ...rect, [axis]: position, [dimension]: gap } });
    place(a, { ...rect, [dimension]: value });
    place(b, { ...rect, [axis]: position + gap, [dimension]: span - value });
  }
  const root = measure(tree);
  if (!root || root.size[0] > width || root.size[1] > height) return null;
  place(root, { x: 0, y: 0, width, height });
  return { rects, dividers };
}

export function move(tree, id, target, edge) {
  const axis = ['left', 'right'].includes(edge) ? 'x' : 'y';
  const first = ['left', 'top'].includes(edge);
  const ratio = id === 'sidebar' ? 0.27 : target === 'sidebar' ? 0.73 : 0.5;
  function visit(node) {
    if (node === id) return null;
    if (node === target) return first ? split(axis, id, target, ratio) : split(axis, target, id, 1 - ratio);
    if (typeof node === 'string') return node;
    const a = visit(node.a);
    const b = visit(node.b);
    return a && b ? { ...node, a, b } : a || b;
  }
  return visit(tree);
}
