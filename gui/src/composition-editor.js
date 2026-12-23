import { $, el } from './ui.js';
import { compositionIndex, editComposition, instance, proposeMembers, validateCompositions } from './runtime/compositions.js';

function nextId(groups, name) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-$/g, '');
  const base = slug || 'composition';
  let id = base;
  for (let i = 2; groups.has(id); i++) id = base + '-' + i;
  return id;
}

export function editGroup(state, group, highlight, selection, save) {
  const { graph, defs } = state;
  const { groups, owner, contents } = compositionIndex(graph);
  const dialog = $('compositionDialog');
  const form = $('compositionForm');
  const name = $('compositionName');
  const parent = $('compositionParent');
  const members = $('compositionMembers');
  const output = $('compositionOutput');
  const error = $('compositionError');
  const submit = $('compositionSave');
  const suggested = proposeMembers(graph, highlight?.members ?? selection);
  const selected = new Set(group?.members ?? suggested.members);
  const owners = new Set([...selected].map(id => owner.get(id)));
  const container = group ? group.parentId : owners.size === 1 ? owner.get([...selected][0]) : undefined;
  let chosenOutput = group?.output;
  $('compositionTitle').textContent = group ? 'Edit composition' :
    highlight ? 'Create composition from highlight' : 'New composition';
  name.value = group?.name ?? highlight?.name ?? '';
  submit.textContent = group ? 'Save composition' : 'Create composition';
  parent.replaceChildren(new Option('Scene', ''));
  for (const child of groups.values()) parent.append(new Option(child.name, child.id));
  parent.value = container ?? '';
  parent.disabled = !!group;
  $('compositionUngroup').hidden = !group;
  $('compositionUngroup').onclick = () => {
    dialog.close();
    save(['composition-ungroup', group.id], instance(group.output));
  };
  $('compositionCancel').onclick = () => dialog.close();

  function choices() {
    const level = parent.value || undefined;
    members.replaceChildren();
    function add(token, label, checked) {
      const row = el('label');
      const input = el('input');
      input.type = 'checkbox';
      input.value = token;
      input.checked = checked;
      row.append(input, el('span', label));
      members.append(row);
    }
    for (const item of graph.nodes) {
      const current = owner.get(item.id);
      if (current !== level && !(group && current === group.id) && current !== undefined) continue;
      const shared = !group && suggested.shared.includes(item.id);
      add(item.id, item.id + ' · ' + item.ref + (shared ? ' · shared input' : ''), selected.has(item.id));
    }
    for (const child of groups.values()) {
      if (child === group) continue;
      const included = !!group && child.parentId === group.id;
      if (included || child.parentId === level) {
        add('@' + child.id, child.name + ' · Composition', included ||
          (!group && [...contents.get(child.id)].some(id => selected.has(id))));
      }
    }
    output.replaceChildren();
    refresh();
  }

  function entries() {
    return [...members.querySelectorAll('input:checked')].map(input => input.value);
  }

  function command() {
    const title = name.value.trim();
    const nesting = !group && parent.value ? ['parent=' + parent.value] : [];
    return [group ? 'composition-update' : 'composition-create',
      group?.id ?? nextId(groups, title), title, output.value, ...nesting, ...entries()];
  }

  function refresh() {
    const ids = new Set();
    const layers = [];
    for (const key of entries()) {
      if (key.startsWith('@')) {
        const child = groups.get(key.slice(1));
        for (const id of contents.get(child.id)) ids.add(id);
        layers.push(child.output);
      } else {
        ids.add(key);
        const item = graph.nodes.find(node => node.id === key);
        for (const [port, type] of Object.entries(defs.get(item.ref).outputs))
          if (type === 'layer') layers.push(key + '.' + port);
      }
    }
    const sinks = layers.filter(layer => !graph.links.some(edge => edge.from === layer && ids.has(instance(edge.to))));
    if (!layers.includes(chosenOutput)) chosenOutput = undefined;
    output.replaceChildren(new Option('Choose a layer', ''), ...layers.map(layer => new Option(layer, layer)));
    output.value = chosenOutput ?? (sinks.length === 1 ? sinks[0] : '');
    const incoming = graph.links.filter(edge => ids.has(instance(edge.to)) && !ids.has(instance(edge.from)));
    $('compositionInputs').textContent = incoming.length ?
      'Inputs from ' + incoming.map(edge => edge.from + ' → ' + edge.to).join(', ') : 'No external inputs';
    const changes = $('compositionChanges');
    changes.textContent = '';
    error.textContent = '';
    submit.disabled = true;
    if (!output.value) {
      error.textContent = layers.length ? 'Choose which layer finishes this composition.' : 'Select a member with a layer output.';
      return;
    }
    if (!name.value.trim()) return;
    try {
      const draft = structuredClone(graph);
      const [op, ...args] = command();
      const affected = editComposition(draft, op, args);
      validateCompositions(draft, ref => defs.get(ref));
      if (affected.length) changes.textContent = 'Saving will connect ' + output.value + ' to ' + affected.join(', ');
      submit.disabled = false;
    } catch (e) {
      error.textContent = e.message;
    }
  }
  parent.onchange = choices;
  members.onchange = name.oninput = () => refresh();
  output.onchange = () => {
    chosenOutput = output.value;
    refresh();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    dialog.close();
    save(command(), instance(output.value));
  };
  choices();
  dialog.showModal();
  name.focus();
}
