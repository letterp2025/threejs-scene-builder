import { numericRate } from './time.js';

function requireValid(condition, message) {
  if (!condition) throw new Error(message);
}

export const instance = endpoint => endpoint?.split('.')[0];

function splitEndpoint(endpoint) {
  const [id, key, ...tail] = typeof endpoint === 'string' ? endpoint.split('.') : [];
  return { id, key, tail };
}

export function compositionIndex(graph) {
  const groups = new Map();
  const owner = new Map();
  const contents = new Map();
  const paths = new Map();
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const compositions = graph.compositions ?? [];
  requireValid(Array.isArray(compositions), 'compositions must be an array');

  for (const group of compositions) {
    const id = group?.id;
    requireValid(typeof id === 'string' && /^[A-Za-z][\w-]*$/.test(id) && !groups.has(id),
      'Invalid or duplicate composition ID ' + id);
    const node = nodes.get(id);
    requireValid(node?.ref === 'NODE-composition', id + ' needs a NODE-composition instance');
    for (const key of Object.keys(group))
      requireValid(['id','members','inputs','output','settings','parentId'].includes(key), id + ' unexpected composition field ' + key);
    requireValid(Array.isArray(group.members), id + ' needs a members array');
    requireValid(Array.isArray(group.inputs), id + ' needs an inputs array');
    requireValid(group.output === null || typeof group.output === 'string', id + ' output must be a layer endpoint or null');
    requireValid(group.parentId === undefined || typeof group.parentId === 'string', id + ' invalid parentId');
    const settings = group.settings;
    requireValid(settings && typeof settings === 'object' && !Array.isArray(settings), id + ' needs composition settings');
    requireValid(Number.isInteger(settings.width) && settings.width >= 1 && settings.width <= 8192,
      id + '.width must be an integer in [1, 8192]');
    requireValid(Number.isInteger(settings.height) && settings.height >= 1 && settings.height <= 8192,
      id + '.height must be an integer in [1, 8192]');
    requireValid(Number.isFinite(settings.pixelAspectRatio) && settings.pixelAspectRatio >= 0.1 && settings.pixelAspectRatio <= 10,
      id + '.pixelAspectRatio must be in [0.1, 10]');
    requireValid(numericRate(settings.fps) >= 1 && numericRate(settings.fps) <= 240,
      id + '.fps must be in [1, 240]');
    requireValid(Number.isInteger(settings.frames) && settings.frames >= 1 && settings.frames <= 1000000,
      id + '.frames must be an integer in [1, 1000000]');
    requireValid(typeof settings.preserveResolutionWhenNested === 'boolean', id + '.preserveResolutionWhenNested must be boolean');
    requireValid(typeof settings.preserveFrameRateWhenNested === 'boolean', id + '.preserveFrameRateWhenNested must be boolean');
    requireValid(Object.keys(settings).every(key => ['width','height','pixelAspectRatio','fps','frames',
      'preserveResolutionWhenNested','preserveFrameRateWhenNested'].includes(key)), id + ' has an unknown composition setting');
    requireValid(new Set(group.members).size === group.members.length, id + ' has duplicate members');
    for (const member of group.members) {
      requireValid(member !== id && nodes.has(member), id + ' unknown or recursive member ' + member);
      requireValid(!owner.has(member), id + ' member ' + member + ' already belongs to ' + owner.get(member));
      owner.set(member, id);
    }
    groups.set(id, group);
    contents.set(id, new Set(group.members));
  }

  for (const group of groups.values()) {
    const parentId = owner.get(group.id);
    requireValid(group.parentId === parentId, group.id + ' parentId must match composition membership');
    const path = [group];
    let current = group;
    while (current.parentId !== undefined) {
      const parent = groups.get(current.parentId);
      requireValid(parent, current.id + ' unknown parent ' + current.parentId);
      requireValid(!path.includes(parent), 'Composition cycle at ' + parent.id + ' from ' + current.id);
      path.push(parent);
      current = parent;
    }
    paths.set(group.id, path.reverse());
  }

  for (const node of nodes.values()) if (node.ref === 'NODE-composition')
    requireValid(groups.has(node.id), node.id + ' needs a composition record');
  for (const [member, id] of owner)
    for (const group of paths.get(id)) contents.get(group.id).add(member);
  return { groups, owner, contents, paths, nodes };
}

function destinationType(endpoint, nodes, groups, definition, active = new Set()) {
  const { id, key, tail } = splitEndpoint(endpoint);
  const node = nodes.get(id);
  requireValid(node && key && !tail.length, 'Invalid composition destination ' + endpoint);
  const group = groups.get(id);
  if (group) {
    const input = group.inputs.find(candidate => candidate.port === key);
    requireValid(input && !active.has(endpoint), 'Unknown or cyclic composition input ' + endpoint);
    return destinationType(input.to, nodes, groups, definition, new Set(active).add(endpoint));
  }
  const def = definition(node.ref, node.version);
  const type = def.inputs[key]?.type ?? def.properties[key]?.type;
  requireValid(typeof type === 'string', 'Composition input needs an input port or property, got ' + endpoint);
  return type;
}

export function compositionPort(graph, endpoint, output, definition) {
  const { id, key, tail } = splitEndpoint(endpoint);
  if (!key || tail.length) return null;
  const group = (graph.compositions ?? []).find(candidate => candidate.id === id);
  if (!group) return null;
  if (output) return key === 'layer' ? 'layer' : null;
  const input = group.inputs.find(candidate => candidate.port === key);
  const groups = new Map(graph.compositions.map(candidate => [candidate.id, candidate]));
  return input ? destinationType(input.to, new Map(graph.nodes.map(node => [node.id, node])), groups, definition) : null;
}

function inputName(group, endpoint) {
  const base = endpoint.replace(/\./g, '-').replace(/[^A-Za-z0-9_-]/g, '-');
  let port = /^[A-Za-z]/.test(base) ? base : 'input-' + base;
  for (let suffix = 2; group.inputs.some(input => input.port === port); suffix++) port = base + '-' + suffix;
  return port;
}

export function exposeCompositionInput(graph, from, to) {
  const index = compositionIndex(graph);
  const sourcePath = index.paths.get(index.owner.get(instance(from))) ?? [];
  const target = instance(to);
  const targetGroup = index.groups.get(target);
  const destinationOwner = targetGroup ? targetGroup.parentId : index.owner.get(target);
  const destinationPath = index.paths.get(destinationOwner) ?? [];
  const crossing = destinationPath.filter(group => !sourcePath.some(candidate => candidate.id === group.id));
  if (!crossing.length) return { from, to };
  let endpoint = to;
  for (const group of [...crossing].reverse()) {
    let input = group.inputs.find(candidate => candidate.to === endpoint);
    if (!input) {
      input = { port: inputName(group, endpoint), to: endpoint };
      group.inputs.push(input);
    }
    endpoint = group.id + '.' + input.port;
  }
  return { from, to: endpoint };
}

export function compositionConnection(graph, target) {
  const groups = new Map((graph.compositions ?? []).map(group => [group.id, group]));
  const seen = new Set();
  const chain = [];
  let endpoint = target;
  while (true) {
    const group = [...groups.values()].find(candidate => candidate.inputs.some(input => input.to === endpoint));
    if (!group) return null;
    const input = group.inputs.find(candidate => candidate.to === endpoint);
    const token = group.id + '.' + input.port;
    if (seen.has(token)) return null;
    seen.add(token);
    chain.push(token);
    const link = graph.links.find(candidate => candidate.to === token);
    if (link) return { from: link.from, to: target, rootTarget: token, chain };
    endpoint = token;
  }
}

export function disconnectCompositionInput(graph, target) {
  const connection = compositionConnection(graph, target);
  if (!connection) return false;
  graph.links = graph.links.filter(link => link.to !== connection.rootTarget);
  for (const token of connection.chain) {
    const { id, key: port } = splitEndpoint(token);
    const group = graph.compositions.find(candidate => candidate.id === id);
    group.inputs = group.inputs.filter(input => input.port !== port);
  }
  return true;
}

export function setCompositionOutput(graph, id, output) {
  const group = (graph.compositions ?? []).find(candidate => candidate.id === id);
  requireValid(group, 'Unknown composition ' + id);
  group.output = output || null;
}

export function ungroupComposition(graph, id) {
  const group = (graph.compositions ?? []).find(candidate => candidate.id === id);
  requireValid(group, 'Unknown composition ' + id);
  const outputPath = id + '.layer';
  const consumers = graph.links.filter(link => link.from === outputPath);
  requireValid(!consumers.length || group.output, id + ' needs an output before it can be ungrouped');
  const inputs = new Map(group.inputs.map(input => [input.port, input.to]));
  for (const link of graph.links) {
    const destination = splitEndpoint(link.to);
    if (destination.id === id && inputs.has(destination.key)) link.to = inputs.get(destination.key);
    if (link.from === outputPath) link.from = group.output;
  }
  if (graph.output === outputPath) graph.output = group.output;
  for (const parent of graph.compositions ?? []) {
    parent.inputs = parent.inputs.map(input => {
      const destination = splitEndpoint(input.to);
      return destination.id === id && inputs.has(destination.key)
        ? { ...input, to: inputs.get(destination.key) } : input;
    });
    if (parent.output === outputPath) parent.output = group.output;
  }
  const parent = group.parentId && graph.compositions.find(candidate => candidate.id === group.parentId);
  if (parent) parent.members = parent.members.flatMap(member => member === id ? group.members : [member]);
  for (const child of graph.compositions) if (child.parentId === id) {
    child.parentId = group.parentId;
    if (parent && !parent.members.includes(child.id)) parent.members.push(child.id);
  }
  graph.compositions = graph.compositions.filter(candidate => candidate !== group);
  graph.nodes = graph.nodes.filter(node => node.id !== id);
  for (const highlight of graph.highlights)
    highlight.members = [...new Set(highlight.members.flatMap(member => member === id ? group.members : [member]))];
  graph.highlights = graph.highlights.filter(highlight => highlight.members.length);
}

export function validateCompositions(graph, definition, draft = false) {
  const index = compositionIndex(graph);
  const nodeMap = index.nodes;
  for (const group of index.groups.values()) {
    const inside = new Set(group.members);
    if (group.output !== null) {
      const { id, key, tail } = splitEndpoint(group.output);
      const node = nodeMap.get(id);
      requireValid(inside.has(id) && node && key && !tail.length &&
        definition(node.ref, node.version).outputs[key] === 'layer',
      group.id + ' needs an inner layer output, got ' + group.output);
    } else requireValid(draft, group.id + ' needs an inner layer output');
    const ports = new Set();
    const destinations = new Set();
    for (const input of group.inputs) {
      requireValid(input && typeof input === 'object' && !Array.isArray(input) &&
        Object.keys(input).every(key => ['port','to'].includes(key)), group.id + ' has an invalid input mapping');
      requireValid(typeof input.port === 'string' && /^[A-Za-z][\w-]*$/.test(input.port) &&
        input.port !== 'layer' && !ports.has(input.port), group.id + ' has an invalid or duplicate input port ' + input.port);
      requireValid(typeof input.to === 'string' && inside.has(instance(input.to)),
        group.id + '.' + input.port + ' must map to an inner input');
      requireValid(!destinations.has(input.to), group.id + ' maps ' + input.to + ' more than once');
      destinationType(input.to, nodeMap, index.groups, definition);
      ports.add(input.port);
      destinations.add(input.to);
    }
    if (group.parentId !== undefined) {
      const parent = index.groups.get(group.parentId);
      requireValid(parent && parent.members.includes(group.id), group.id + ' is missing from its parent composition');
    }
  }

  requireValid(!index.owner.has(instance(graph.output)), 'Choose a top-level composition or node as the scene output');
  for (const link of graph.links) {
    const sourceId = instance(link.from);
    const destinationId = instance(link.to);
    for (const group of index.groups.values()) {
      const inside = index.contents.get(group.id);
      const fromInside = inside.has(sourceId);
      const toInside = inside.has(destinationId);
      if (fromInside && !toInside) throw new Error(group.id + ' publishes its layer through ' + group.id + '.layer');
      if (!fromInside && toInside) {
        throw new Error('Connect outside sources to ' + group.id + ' input ports before they reach ' + link.to);
      }
    }
  }
  return index;
}

// Resolve input aliases while retaining the composition as a renderable layer.
export function resolveInputs(graph) {
  const mappings = new Map();
  for (const group of graph.compositions)
    for (const input of group.inputs) mappings.set(group.id + '.' + input.port, input.to);
  return graph.links.map(({ from, to }) => {
    while (mappings.has(to)) to = mappings.get(to);
    return { from, to };
  });
}
