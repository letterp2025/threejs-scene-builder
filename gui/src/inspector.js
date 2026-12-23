import { $, el, button, items } from './ui.js';
import { propertyForm } from './properties.js';
import { editOffset } from './runtime/motion.js';
import { compositionIndex, instance } from './runtime/compositions.js';

export function inspector(state, change) {
  const pane = $('inspector');
  const g = state.graph;
  const node = items(state).find(n => n.id === state.selected);
  const def = node && state.defs.get(node.ref);
  pane.replaceChildren();
  if (!node) {
    pane.append(el('p', 'Select a node or clip to edit it.'));
    return;
  }
  pane.append(el('h3', node.id), el('p', def.description), el('small', def.id + '  v' + node.version));
  const index = compositionIndex(g);
  const outputs = g.compositions.filter(group => instance(group.output) === node.id);
  for (const group of outputs) compositionInputs(pane, state, change, group, index);
  if (def.properties.text?.multiline) {
    const warning = el('p', 'Title extends outside the frame. Check position, size and effects.', 'overflow-warning');
    warning.hidden = !state.overflow?.includes(node.id);
    pane.append(warning);
  }
  const form = propertyForm(node.props, def.properties, pairs => change(['set',node.id,...pairs], node.id));
  if (def.alignment) alignmentControls(form, g.settings.frames, def.alignment.choices);
  if (node.ref === 'NODE-transition') {
    const writer = g.timeline.find(clip => clip.target === node.id)?.id ??
      g.links.find(link => link.to === node.id + '.progress')?.from;
    if (writer) {
      form.elements.progress.disabled = true;
      form.elements.progress.parentNode.after(el('small', 'Progress controlled by ' + writer));
    }
    const presets = el('div', null, 'dip-presets');
    for (const [name, color] of [['Black','#000000'],['White','#ffffff']])
      presets.append(button(name, () => { form.elements.color.value = color; }));
    form.elements.color.parentNode.append(presets);
  }
  pane.append(form);
  if (def.outputs?.layer && g.output !== node.id + '.layer') {
    pane.append(button('Use as output', () => change(['output',node.id + '.layer'], node.id)));
  }
  const ports = inputPorts(def);
  const controls = el('details');
  controls.append(el('summary', 'Number inputs'));
  for (const [key,type] of ports) {
    const to = node.id + '.' + key;
    const edge = g.links.find(l => l.to === to);
    const row = portControl(state, change, index, node, key, type, edge);
    if (!row) continue;
    if (type === 'number') {
      controls.append(row);
      if (edge) controls.open = true;
    } else pane.append(row);
  }
  if (controls.childElementCount > 1) pane.append(controls);
  if (def.kind === 'element') {
    pane.append(button('Unpack into nodes', () => {
      if (window.confirm('Replace ' + node.id + ' with its editable nodes in this scene? This saves the graph.'))
        change(['unpack', node.id], node.id);
    }));
  }
  if (outputs.length) {
    pane.append(el('p', 'To remove this node, change the finished layer or ungroup ' +
      outputs.map(group => group.name).join(', ') + ' using Edit on the composition card.'));
    return;
  }
  pane.append(button('Remove ' + node.id, () => {
    if (window.confirm('Remove ' + node.id + ' and its links and attached clips?')) change(['remove',node.id], null);
  }, 'remove'));
}

function inputPorts(def) {
  const ports = Object.entries(def.inputs ?? {}).map(([key,s]) => [key,s.type]);
  for (const [key,s] of Object.entries(def.properties)) {
    if (def.kind !== 'animation' && s.type === 'number') ports.push([key,s.type]);
  }
  return ports;
}

function portControl(state, change, index, node, key, type, edge, inside) {
  const to = node.id + '.' + key;
  const picker = el('select');
  picker.append(new Option(state.defs.get(node.ref).inputs?.[key]?.fallback ?? 'Local value',''));
  for (const source of state.graph.nodes) {
    if (source.id === node.id || inside?.has(source.id)) continue;
    const path = index.paths.get(index.owner.get(source.id)) ?? [];
    for (const [port,t] of Object.entries(state.defs.get(source.ref).outputs)) {
      const name = source.id + '.' + port;
      if (t !== type || path.some(group => group.output !== name && !index.contents.get(group.id).has(node.id))) continue;
      picker.append(new Option(name,name));
    }
  }
  if (picker.length === 1) return null;
  picker.value = edge?.from ?? '';
  picker.onchange = () => change(!picker.value ? ['disconnect',to] :
    ['connect',picker.value,to,...(edge ? ['replace'] : [])], state.selected);
  const row = el('label', (inside ? to : key) + ' input');
  row.append(picker);
  return row;
}

function compositionInputs(pane, state, change, group, index) {
  const inside = index.contents.get(group.id);
  const details = el('details');
  details.append(el('summary', group.name + ' · member inputs'));
  for (const member of state.graph.nodes) {
    if (!inside.has(member.id) || member.id === state.selected) continue;
    for (const [key, type] of inputPorts(state.defs.get(member.ref))) {
      const edge = state.graph.links.find(link => link.to === member.id + '.' + key);
      if (edge && inside.has(instance(edge.from))) continue;
      const row = portControl(state, change, index, member, key, type, edge, inside);
      if (row) details.append(row);
    }
  }
  if (details.childElementCount > 1) pane.append(details);
}

function alignmentControls(form, frames, choices) {
  const { start, duration } = form.elements;
  const mode = el('select');
  for (const value of choices) mode.append(new Option(value, value));
  const edit = el('input');
  edit.type = 'number';
  edit.step = 1;
  edit.required = true;
  const offset = () => editOffset(duration.valueAsNumber, mode.value);
  const sync = () => {
    if (!duration.validity.valid) return;
    start.max = Math.max(0, frames - duration.valueAsNumber);
    edit.min = offset();
    edit.max = Number(start.max) + offset();
    edit.value = start.valueAsNumber + offset();
  };
  duration.max = frames;
  edit.oninput = () => { start.value = edit.valueAsNumber - offset(); };
  mode.onchange = duration.oninput = () => {
    if (!duration.validity.valid) return;
    start.value = edit.valueAsNumber - offset();
    sync();
  };
  start.oninput = sync;
  const label = el('label', 'Edit frame');
  label.append(edit);
  const align = el('label', 'Align to edit');
  align.append(mode);
  duration.parentNode.after(label, align);
  sync();
}
