import { $, el, button, items } from './ui.js';
import { propertyForm } from './properties.js';
import { editOffset } from './runtime/motion.js';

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
  const ports = Object.entries(def.inputs ?? {}).map(([key,s]) => [key,s.type]);
  for (const [key,s] of Object.entries(def.properties)) {
    if (!node.target && s.type === 'number') ports.push([key,s.type]);
  }
  const controls = el('details');
  controls.append(el('summary', 'Number inputs'));
  for (const [key,type] of ports) {
    const to = node.id + '.' + key;
    const edge = g.links.find(l => l.to === to);
    const picker = el('select');
    picker.append(new Option(def.inputs?.[key]?.fallback ?? 'Local value',''));
    for (const source of g.nodes.filter(n => n.id !== node.id)) {
      for (const [port,t] of Object.entries(state.defs.get(source.ref).outputs)) {
        const name = source.id + '.' + port;
        if (t === type && (!edge || def.inputs?.[key]?.required || edge.from === name)) picker.append(new Option(name,name));
      }
    }
    if (picker.length === 1) continue;
    picker.value = edge?.from ?? '';
    picker.onchange = () => change(!picker.value ? ['disconnect',to] :
      ['connect',picker.value,to,...(edge ? ['replace'] : [])], node.id);
    const row = el('label', key + ' input');
    row.append(picker);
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
  pane.append(button('Remove ' + node.id, () => {
    if (window.confirm('Remove ' + node.id + ' and its links and attached clips?')) change(['remove',node.id], null);
  }, 'remove'));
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
