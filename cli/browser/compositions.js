// Shared by the CLI and the editor. Only real instance IDs and ports enter the evaluator.
function requireValid(condition, message) {
  if (!condition) throw new Error(message);
}

export const instance = endpoint => endpoint.split('.')[0];

export function compositionIndex(graph) {
  const groups = new Map();
  const owner = new Map();
  const contents = new Map();
  const nodes = new Set(graph.nodes.map(node => node.id));
  const { compositions = [] } = graph;
  requireValid(Array.isArray(compositions), 'compositions must be an array');
  for (const group of compositions) {
    const id = group?.id;
    requireValid(typeof id === 'string' && /^[A-Za-z][\w-]*$/.test(id) && !groups.has(id),
      'Invalid or duplicate composition ID ' + id);
    for (const key of Object.keys(group)) requireValid(['id','name','members','output','parentId'].includes(key),
      id + ' unexpected composition field ' + key);
    requireValid(typeof group.name === 'string' && group.name.trim() && group.name.length <= 120,
      id + ' needs a name of 1 to 120 characters');
    requireValid(Array.isArray(group.members), id + ' needs a members array');
    requireValid(typeof group.output === 'string', id + ' needs a member layer output');
    for (const member of group.members) {
      requireValid(nodes.has(member), id + ' unknown member ' + member);
      requireValid(!owner.has(member), id + ' duplicate member ' + member + ' already in ' + owner.get(member));
      owner.set(member, id);
    }
    groups.set(id, group);
    contents.set(id, new Set(group.members));
  }
  const paths = new Map();
  for (const group of groups.values()) {
    const path = [group];
    let current = group;
    while (current.parentId !== undefined) {
      const parent = groups.get(current.parentId);
      requireValid(parent, current.id + ' unknown parent ' + current.parentId);
      requireValid(!path.includes(parent), 'Composition cycle at ' + parent.id + ' from ' + current.id);
      path.push(parent);
      for (const member of group.members) contents.get(parent.id).add(member);
      current = parent;
    }
    paths.set(group.id, path.reverse());
  }
  return { groups, owner, contents, paths };
}

export function validateCompositions(graph, definition) {
  if (Array.isArray(graph.compositions) && !graph.compositions.length) return;
  const index = compositionIndex(graph);
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  for (const group of index.groups.values()) {
    const inside = index.contents.get(group.id);
    const output = group.output;
    const [id, key, ...extra] = typeof output === 'string' ? output.split('.') : [];
    requireValid(inside.has(id) && key && !extra.length && definition(nodes.get(id).ref).outputs[key] === 'layer',
      group.id + ' needs a member layer output, got ' + output);
    for (const link of graph.links) {
      if (!inside.has(instance(link.from)) || inside.has(instance(link.to))) continue;
      requireValid(link.from === output, group.id + ' only publishes ' + output + '. Keep ' +
        link.from + ' outside the composition or revise its link to ' + link.to);
    }
    // A parent can publish a child's result but cannot bypass its chosen endpoint.
    for (const parent of index.paths.get(group.id).slice(0, -1)) {
      requireValid(!inside.has(instance(parent.output)) || parent.output === output,
        parent.id + ' cannot use ' + parent.output + ' inside ' + group.id + '. Use ' + output);
    }
  }
}

function setParent(group, parentId) {
  if (parentId === undefined) delete group.parentId;
  else group.parentId = parentId;
}

// Mutate a draft only. Callers validate the complete graph before saving.
export function editComposition(graph, command, args) {
  const [id, name, output, ...entries] = args;
  const { groups, contents, paths } = compositionIndex(graph);
  const previous = groups.get(id);
  const create = command === 'composition-create';
  requireValid(create ? !previous : previous, (create ? 'Duplicate' : 'Unknown') + ' composition ' + id);
  const parentId = create && entries[0]?.startsWith('parent=') ? entries.shift().slice(7) : previous?.parentId;
  const parent = groups.get(parentId);
  requireValid(parentId === undefined || parent, id + ' unknown parent ' + parentId);
  if (command === 'composition-ungroup') {
    if (parent) parent.members.push(...previous.members);
    for (const child of groups.values()) if (child.parentId === id) setParent(child, parentId);
    graph.compositions = graph.compositions.filter(group => group !== previous);
    return [];
  }
  const members = entries.filter(entry => !entry.startsWith('@'));
  const children = entries.filter(entry => entry.startsWith('@')).map(entry => entry.slice(1));
  requireValid(new Set(children).size === children.length, id + ' has duplicate child compositions');
  for (const childId of children) {
    const child = groups.get(childId);
    requireValid(child && childId !== id && (child.parentId === parentId || child.parentId === id),
      id + ' cannot include composition ' + childId + ' at this level');
  }
  for (const child of groups.values()) {
    if (children.includes(child.id)) setParent(child, id);
    else if (child.parentId === id) setParent(child, parentId);
  }
  if (parent) {
    parent.members = parent.members.filter(member => !members.includes(member));
    if (previous) parent.members.push(...previous.members.filter(member => !members.includes(member)));
  }
  const group = { id, name, output, members };
  setParent(group, parentId);
  if (create) graph.compositions.push(group);
  else graph.compositions[graph.compositions.indexOf(previous)] = group;

  const affected = [];
  if (previous && previous.output !== output) {
    const inside = compositionIndex(graph).contents.get(id);
    // Preserve the feed into a newly added final effect. Only external consumers follow it.
    for (const link of graph.links) {
      if (link.from !== previous.output || inside.has(instance(link.to)) || contents.get(id).has(instance(link.to))) continue;
      affected.push(link.to);
      link.from = output;
    }
    for (const ancestor of paths.get(id).slice(0, -1)) {
      if (ancestor.output === previous.output) {
        affected.push(ancestor.name + ' output');
        ancestor.output = output;
      }
    }
    if (graph.output === previous.output) {
      affected.push('scene output');
      graph.output = output;
    }
  }
  return affected;
}

// Start with the selected sinks. Keep shared upstream sources outside, including their dependencies.
export function proposeMembers(graph, selection) {
  const targets = new Map(graph.timeline.map(clip => [clip.id, clip.target]));
  const chosen = new Set(selection.map(id => targets.get(id) ?? id));
  const inputs = new Set();
  const external = new Set();
  for (const { from, to } of graph.links) {
    (chosen.has(instance(to)) ? inputs : external).add(instance(from));
  }
  const shared = new Set([...chosen].filter(id => inputs.has(id) && external.has(id)));
  const pending = [...shared];
  while (pending.length) {
    const id = pending.pop();
    for (const { from, to } of graph.links) {
      const source = instance(from);
      if (instance(to) === id && chosen.has(source) && !shared.has(source)) {
        shared.add(source);
        pending.push(source);
      }
    }
  }
  return { members: [...chosen].filter(id => !shared.has(id)), shared: [...shared] };
}
