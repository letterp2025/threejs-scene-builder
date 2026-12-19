import { $, el, button, items } from './ui.js';

export function graphView(state, select) {
  const pane = $('graph');
  const g = state.graph;
  pane.replaceChildren();
  $('output').textContent = g.output ? 'Output  /  ' + g.output : 'No output';
  for (const n of items(state)) {
    const kind = state.defs.get(n.ref).kind;
    const b = button(n.id, () => select(n.id), 'block ' + kind);
    b.ariaPressed = String(n.id === state.selected);
    b.append(el('small', n.ref));
    if (n.target) b.append(el('small', '→ ' + n.target));
    for (const edge of g.links.filter(l => l.to.startsWith(n.id + '.'))) {
      b.append(el('small', edge.from + ' → ' + edge.to.split('.')[1]));
    }
    if (g.output === n.id + '.layer') b.append(el('em', 'Output'));
    pane.append(b);
  }
  if (!g.nodes.length) pane.append(el('p','Choose an element or node from the library.'));
}
