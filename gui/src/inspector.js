import { $, el, button, items } from './ui.js';

export function inspector(state, change, select) {
  const pane = $('inspector');
  const g = state.graph;
  const node = items(state).find(n => n.id === state.selected);
  const def = node && state.defs.get(node.ref);
  pane.replaceChildren(button('Scene settings', () => select(null)));
  pane.append(el('h3', node?.id ?? 'Render settings'));
  if (def) pane.append(el('p', def.description), el('small', def.id + '  v' + node.version));
  const form = el('form');
  const props = node?.props ?? g.settings;
  for (const [key, value] of Object.entries(props)) {
    const spec = def?.properties[key];
    const row = el('label', spec?.label ?? key);
    const input = el('input');
    input.name = key;
    input.type = spec?.type === 'color' ? 'color' : typeof value === 'number' ? 'number' : 'text';
    if (input.type === 'number') {
      input.step = spec?.type === 'integer' ? '1' : 'any';
      if (spec) { input.min = spec.min; input.max = spec.max; }
    }
    input.required = true;
    input.value = value;
    row.title = spec ? spec.help + ' (' + spec.unit + ')' : key;
    row.append(input);
    form.append(row);
  }
  const submit = el('button', 'Save changes', 'primary');
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    const pairs = [...new FormData(form)].map(([key,v]) => key + '=' + v);
    change(node ? ['set',node.id,...pairs] : ['settings',...pairs], state.selected);
  };
  pane.append(form);
  if (!node) return;
  if (def.outputs?.layer && g.output !== node.id + '.layer') {
    pane.append(button('Use as output', () => change(['output',node.id + '.layer'], node.id)));
  }
  const ports = Object.entries(def.inputs ?? {}).map(([key,s]) => [key,s.type]);
  for (const [key,s] of Object.entries(def.properties)) {
    if (!node.target && s.type === 'number') ports.push([key,s.type]);
  }
  for (const [key,type] of ports) {
    const to = node.id + '.' + key;
    const edge = g.links.find(l => l.to === to);
    const picker = el('select');
    picker.append(new Option('Local value',''));
    for (const source of g.nodes.filter(n => n.id !== node.id)) {
      for (const [port,t] of Object.entries(state.defs.get(source.ref).outputs)) {
        const name = source.id + '.' + port;
        if (t === type && (!edge || edge.from === name)) picker.append(new Option(name,name));
      }
    }
    if (picker.length === 1) continue;
    picker.value = edge?.from ?? '';
    picker.onchange = () => change(edge ? ['disconnect',to] : ['connect',picker.value,to], node.id);
    const row = el('label', key + ' input');
    row.append(picker);
    pane.append(row);
  }
  pane.append(button('Remove ' + node.id, () => {
    if (window.confirm('Remove ' + node.id + ' and its links and attached clips?')) change(['remove',node.id], null);
  }, 'remove'));
}
