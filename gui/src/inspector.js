import { $, el, button, items } from './ui.js';
import { propertyForm } from './properties.js';
import { editOffset } from './runtime/motion.js';
import { numericRate } from './runtime/time.js';
import { compositionConnection, compositionIndex, instance } from './runtime/compositions.js';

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
  const composition = node.ref === 'NODE-composition' && g.compositions.find(group => group.id === node.id);
  const parent = index.groups.get(index.owner.get(node.target ?? node.id));
  if (def.properties.text?.multiline) {
    const warning = el('p', 'Title extends outside the frame. Check position, size and effects.', 'overflow-warning');
    warning.hidden = !state.overflow?.includes(node.id);
    pane.append(warning);
  }
  const form = propertyForm(node.props, def.properties, pairs => change(['set',node.id,...pairs], node.id));
  if (def.alignment) alignmentControls(form, parent?.settings.frames ?? g.settings.frames, def.alignment.choices);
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
  if (composition) {
    compositionSettings(pane, state, change, composition);
    compositionInputs(pane, state, change, composition, index);
  }
  if (parent && def.outputs?.layer && parent.output !== node.id + '.layer') {
    pane.append(button('Use as composition output', () => change(['composition-output', parent.id, node.id + '.layer'], node.id)));
  }
  if (!parent && def.outputs?.layer && g.output !== node.id + '.layer' && (!composition || composition.output)) {
    pane.append(button('Use as output', () => change(['output',node.id + '.layer'], node.id)));
  }
  const ports = inputPorts(def);
  const controls = el('details');
  controls.append(el('summary', 'Number inputs'));
  for (const [key,type] of ports) {
    const to = node.id + '.' + key;
    const edge = g.links.find(l => l.to === to) ?? compositionConnection(g, to);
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
  if (composition) {
    pane.append(button('Ungroup composition', () => {
      if (window.confirm('Remove the composition and keep its contents in the parent graph?'))
        change(['composition-ungroup', node.id], instance(composition.output) ?? null);
    }, 'remove'));
    return;
  }
  if (outputs.length) {
    pane.append(el('p', 'To remove this node, change the finished layer or ungroup ' +
      outputs.map(group => index.nodes.get(group.id).props.name).join(', ') + '.'));
    return;
  }
  pane.append(button('Remove ' + node.id, () => {
    if (window.confirm('Remove ' + node.id + ' and its links and attached clips?')) change(['remove',node.id], null);
  }, 'remove'));
}

function compositionSettings(pane, state, change, group) {
  const { settings } = group;
  const form = el('form', null, 'composition-settings');
  form.append(el('h4', 'Composition settings'));
  const number = (label, key, value, min, max, step = 1) => {
    const input = el('input');
    input.type = 'number';
    input.name = key;
    input.value = String(value);
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.required = true;
    const row = el('label', label);
    row.append(input);
    form.append(row);
  };
  number('Width', 'width', settings.width, 1, 8192);
  number('Height', 'height', settings.height, 1, 8192);
  number('Pixel aspect ratio', 'pixelAspectRatio', settings.pixelAspectRatio, 0.1, 10, 0.01);
  const rate = numericRate(settings.fps);
  number('Frame rate', 'fps', rate, 1, 240, 'any');
  number('Duration (seconds)', 'duration', settings.frames / rate, 1 / 240, 1000000, 'any');
  const length = el('small');
  const updateLength = () => {
    const frames = Math.round(form.elements.duration.valueAsNumber * form.elements.fps.valueAsNumber);
    length.textContent = Number.isFinite(frames) ? Math.max(1, frames) + ' frames' : '';
  };
  form.oninput = updateLength;
  updateLength();
  form.append(length);

  const advanced = el('details');
  advanced.append(el('summary', 'Nested composition behavior'));
  for (const [key, label] of [
    ['preserveResolutionWhenNested', 'Preserve resolution when nested'],
    ['preserveFrameRateWhenNested', 'Preserve frame rate when nested'],
  ]) {
    const input = el('input');
    input.type = 'checkbox';
    input.name = key;
    input.checked = settings[key];
    const row = el('label', label);
    row.append(input);
    advanced.append(row);
  }
  form.append(advanced);
  form.append(el('button', 'Save composition settings'));
  form.onsubmit = event => {
    event.preventDefault();
    const pairs = [...form.elements].filter(input => input.name && (input.name !== 'fps' || input.valueAsNumber !== rate))
      .map(input => input.name + '=' + (input.type === 'checkbox' ? input.checked : input.value));
    change(['composition-settings', group.id, ...pairs], group.id);
  };

  const output = el('label', 'Published layer');
  const picker = el('select');
  picker.append(new Option('Choose an inner layer', ''));
  const included = new Set(group.members);
  for (const item of state.graph.nodes) {
    if (!included.has(item.id)) continue;
    const def = state.defs.get(item.ref);
    for (const [port, type] of Object.entries(def.outputs ?? {}))
      if (type === 'layer' && item.id !== group.id) picker.append(new Option(item.id + '.' + port, item.id + '.' + port));
  }
  picker.value = group.output ?? '';
  picker.onchange = () => change(['composition-output', group.id, picker.value], state.selected);
  output.append(picker);
  pane.append(form, output);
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
    if (source.id === node.id || inside?.has(source.id) || index.contents.get(source.id)?.has(node.id)) continue;
    const path = index.paths.get(index.owner.get(source.id)) ?? [];
    for (const [port,t] of Object.entries(state.defs.get(source.ref).outputs)) {
      const name = source.id + '.' + port;
      if (t !== type || path.some(group => !index.contents.get(group.id).has(node.id))) continue;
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
  details.append(el('summary', 'Composition inputs'));
  for (const member of state.graph.nodes) {
    if (!inside.has(member.id) || member.id === state.selected) continue;
    for (const [key, type] of inputPorts(state.defs.get(member.ref))) {
      const to = member.id + '.' + key;
      const edge = state.graph.links.find(link => link.to === to) ?? compositionConnection(state.graph, to);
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
