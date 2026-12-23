import { isAbsolute, relative, resolve } from 'node:path';
import { realpathSync, statSync } from 'node:fs';
import { check, defaults, definition, settings, validateProperties } from './catalog.js';
import { evaluate } from './timeline.js';
import { numericRate, compositionClocks, scopedVideoSample } from './browser/time.js';
import { compositionIndex, compositionPort, resolveInputs, instance, validateCompositions } from './browser/compositions.js';
import pkg from '../package.json' with { type: 'json' };

export const runtime = { builder: pkg.version, three: pkg.dependencies.three };
export function create() {
  return { schema: 1, runtime, settings: defaults(settings), nodes: [], links: [], timeline: [], highlights: [], compositions: [], output: null };
}

function fields(obj, names, label) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj), 'Invalid ' + label);
  for (const key of names) check(Object.hasOwn(obj, key), label + ' missing ' + key);
  for (const key of Object.keys(obj)) check(names.includes(key), label + ' unexpected ' + key);
}

// Only fill newly introduced controls. Missing original fields still fail validation.
export function upgrade(graph) {
  if (!Array.isArray(graph?.nodes)) return graph;
  let changed = !Object.hasOwn(graph, 'highlights') || !Object.hasOwn(graph, 'compositions') ||
    !Object.hasOwn(graph.settings ?? {}, 'pixelAspectRatio');
  const nodes = graph.nodes.map(node => {
    if (!node?.props || Array.isArray(node.props) || typeof node.props !== 'object') return node;
    const def = definition(node.ref);
    if (def.properties.text?.multiline && typeof node.props.text === 'string' && node.props.text.includes('\r')) {
      changed = true;
      node = { ...node, props: { ...node.props, text: node.props.text.replace(/\r\n?/g, '\n') } };
    }
    if (node.version !== '1.0.0') return node;
    if (!def.addedInMinor) return node;
    changed = true;
    const props = { ...node.props };
    for (const key of def.addedInMinor) {
      check(!Object.hasOwn(props, key), node.id + '.' + key + ' requires ' + def.version);
      props[key] = def.legacyDefaults?.[key] ?? def.properties[key].default;
    }
    return { ...node, version: def.version, props };
  });
  if (!changed) return migrateCompositions(graph);
  const upgraded = { ...graph, nodes,
    settings: Object.hasOwn(graph.settings ?? {}, 'pixelAspectRatio') ? graph.settings :
      { ...graph.settings, pixelAspectRatio: 1 } };
  if (!Object.hasOwn(graph, 'highlights')) upgraded.highlights = [];
  if (!Object.hasOwn(graph, 'compositions')) upgraded.compositions = [];
  return migrateCompositions(upgraded);
}

function migrateCompositions(graph) {
  if (!graph.compositions.length || graph.compositions.every(group =>
    graph.nodes.some(node => node.id === group.id && node.ref === 'NODE-composition'))) return graph;

  const records = graph.compositions;
  check(records.every(group => typeof group?.name === 'string' && Array.isArray(group.members) && group.output),
    'Invalid legacy composition');
  check(new Set(records.map(group => group.id)).size === records.length, 'Duplicate composition ID');
  const used = new Set([...graph.nodes, ...graph.timeline].map(item => item.id));
  const ids = new Map();
  for (const group of records) {
    let id = group.id;
    for (let index = 2; used.has(id); index++) id = 'composition-' + group.id + (index === 2 ? '' : '-' + index);
    used.add(id);
    ids.set(group.id, id);
  }
  const oldGroups = new Map(records.map(group => [group.id, group]));
  const oldContents = new Map(records.map(group => [group.id, new Set(group.members)]));
  for (const group of records) {
    let parent = group.parentId;
    const seen = new Set([group.id]);
    while (parent) {
      check(oldGroups.has(parent) && !seen.has(parent), 'Invalid composition parent ' + parent);
      seen.add(parent);
      for (const member of group.members) oldContents.get(parent).add(member);
      parent = oldGroups.get(parent).parentId;
    }
  }
  const nodes = [...graph.nodes];
  for (const group of records) {
    const id = ids.get(group.id);
    nodes.push({ id, ref: 'NODE-composition', version: '1.0.0', props: { name: group.name || 'Composition' } });
  }
  const compositions = records.map(group => ({
    id: ids.get(group.id),
    members: [...group.members],
    inputs: [],
    output: group.output,
    settings: { ...graph.settings, preserveResolutionWhenNested: true, preserveFrameRateWhenNested: true },
    ...(group.parentId ? { parentId: ids.get(group.parentId) } : {}),
  }));
  for (const group of compositions) if (group.parentId) {
    const parent = compositions.find(candidate => candidate.id === group.parentId);
    if (!parent.members.includes(group.id)) parent.members.push(group.id);
  }
  const owner = new Map();
  for (const group of records) for (const member of group.members) owner.set(member, group.id);
  const migratedLinks = [];
  for (const oldLink of graph.links) {
    let link = { ...oldLink };
    const source = instance(link.from);
    const destination = instance(link.to);
    const sourceAncestors = [];
    let sourceGroup = owner.get(source);
    while (sourceGroup) {
      sourceAncestors.unshift(sourceGroup);
      sourceGroup = oldGroups.get(sourceGroup)?.parentId;
    }
    const destinationAncestors = [];
    let destinationGroup = owner.get(destination);
    while (destinationGroup) {
      destinationAncestors.unshift(destinationGroup);
      destinationGroup = oldGroups.get(destinationGroup)?.parentId;
    }
    const entering = destinationAncestors.filter(id => !sourceAncestors.includes(id));
    if (entering.length) {
      let target = link.to;
      let outerPort;
      for (const oldId of entering.reverse()) {
        const group = compositions.find(candidate => candidate.id === ids.get(oldId));
        let port = group.inputs.find(input => input.to === target)?.port;
        if (!port) {
          let index = group.inputs.length + 1;
          port = 'input' + index;
          while (group.inputs.some(input => input.port === port)) port = 'input' + (++index);
          group.inputs.push({ port, to: target });
        }
        target = group.id + '.' + port;
        outerPort = target;
      }
      link.to = outerPort;
    }
    const leaving = sourceAncestors.filter(id => !destinationAncestors.includes(id));
    if (leaving.length) {
      const groupId = leaving[0];
      const oldGroup = oldGroups.get(groupId);
      const oldInside = oldContents.get(groupId);
      if (link.from === oldGroup.output && !oldInside.has(destination)) link.from = ids.get(groupId) + '.layer';
    }
    migratedLinks.push(link);
  }
  for (const oldParent of records) for (const oldChild of records) {
    if (oldChild.parentId === oldParent.id && oldParent.output === oldChild.output) {
      compositions.find(candidate => candidate.id === ids.get(oldParent.id)).output = ids.get(oldChild.id) + '.layer';
    }
  }
  let output = graph.output;
  const outputGroup = records.filter(group => group.output === output)
    .sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)))[0];
  if (outputGroup) output = ids.get(outputGroup.id) + '.layer';
  return { ...graph, nodes, links: migratedLinks, output, compositions };
}

const formats = {
  obj: [/\.obj$/i, 'OBJ'],
  image: [/\.(png|jpe?g)$/i, 'PNG or JPEG'],
  video: [/\.mp4$/i, 'H.264 MP4 video'],
  text: [/\.(ttf|otf|woff2?)$/i, 'TTF, OTF, WOFF or WOFF2 font']
};

function asset(dir, file, id, kind) {
  const [extension, label] = formats[kind];
  const field = id + (kind === 'text' ? '.fontFile' : '.file');
  check(!isAbsolute(file) && extension.test(file), field + ' needs a relative ' + label);
  try {
    const full = realpathSync(resolve(dir, file));
    const rel = relative(realpathSync(dir), full);
    check(!isAbsolute(rel) && !rel.startsWith('..') && statSync(full).isFile(), 'Outside graph directory');
    return full;
  } catch (error) {
    throw new Error(field + ' ' + file + ' unavailable. ' + error.message);
  }
}

function port(nodes, name, output, graph) {
  check(typeof name === 'string', 'Expected instance.port');
  const [id, key, ...tail] = name.split('.');
  const n = nodes.get(id);
  check(n && key && !tail.length, 'Invalid endpoint ' + name);
  const compositionType = graph && compositionPort(graph, name, output, definition);
  if (compositionType) return { id, key, type: compositionType };
  const def = definition(n.ref);
  const type = output ? def.outputs[key] : def.inputs[key]?.type ?? def.properties[key]?.type;
  check(typeof type === 'string', 'Unknown port ' + name);
  return { id, key, type };
}

function expand(nodes, links, output) {
  const flat = [], edges = [], aliases = new Map();
  for (const n of nodes) {
    const d = definition(n.ref);
    if (d.kind === 'node') {
      flat.push(n);
      continue;
    }
    const prefix = n.id + '/';
    for (const child of d.nodes) {
      const props = { ...defaults(definition(child.ref, child.version).properties), ...child.props };
      for (const [key, path] of Object.entries(d.expose)) {
        if (path.startsWith(child.id + '.')) props[path.split('.')[1]] = n.props[key];
        aliases.set(n.id + '.' + key, prefix + path);
      }
      const expanded = { ...child, id: prefix + child.id, props };
      if (n.revealStyle && d.expose.reveal === child.id + '.reveal') expanded.revealStyle = n.revealStyle;
      flat.push(expanded);
    }
    for (const link of d.links) edges.push({ from: prefix + link.from, to: prefix + link.to });
    aliases.set(n.id + '.layer', prefix + d.output);
  }
  for (const { from, to } of links) edges.push({ from: aliases.get(from) ?? from, to: aliases.get(to) ?? to });
  return { flat, edges, aliases, output: aliases.get(output) ?? output };
}

// Replace an instance with its resolved children while preserving its public output ID.
export function unpack(graph, id) {
  const element = graph.nodes.find(n => n.id === id);
  check(element, 'Unknown instance ' + id);
  const def = definition(element.ref, element.version);
  check(def.kind === 'element', id + ' is not an element');
  validateProperties(def.properties, element.props, id);
  const { flat, edges, output } = expand([element], graph.links, graph.output);
  const used = new Set([...graph.nodes, ...graph.timeline].map(n => n.id));
  const names = new Map();
  for (const child of flat) {
    const base = child.id.replace('/', '-');
    let name = id + '/' + def.output === child.id + '.layer' ? id : base;
    for (let i = 2; name !== id && used.has(name); i++) name = base + '-' + i;
    names.set(child.id, name);
    used.add(name);
    child.id = name;
  }
  function endpoint(path) {
    if (!path) return path;
    const [node, key] = path.split('.');
    return names.has(node) ? names.get(node) + '.' + key : path;
  }
  for (const clip of graph.timeline.filter(n => n.target === id)) {
    const targets = definition(clip.ref, clip.version).tracks.map(({ key }) => {
      const [child, prop] = def.expose[key]?.split('.') ?? [];
      check(prop === key, 'Cannot remap ' + clip.id + '.' + key);
      return names.get(id + '/' + child);
    });
    check(new Set(targets).size === 1, clip.id + ' spans multiple nodes');
    clip.target = targets[0];
  }
  graph.nodes.splice(graph.nodes.indexOf(element), 1, ...flat);
  graph.links = edges.map(e => ({ from: endpoint(e.from), to: endpoint(e.to) }));
  graph.output = endpoint(output);
  for (const group of graph.compositions) for (const input of group.inputs) {
    if (instance(input.to) !== id) continue;
    const target = def.expose[input.to.split('.')[1]];
    check(target, 'Cannot remap ' + input.to);
    input.to = endpoint(id + '/' + target);
  }
  for (const group of [...graph.highlights, ...(graph.compositions ?? [])]) {
    if (group.members.includes(id)) group.members = [...new Set(group.members.flatMap(member =>
      member === id ? [...names.values()] : [member]))];
  }
}

export function build(graph, dir, frame = 0, draft = false) {
  graph = upgrade(graph);
  fields(graph, Object.keys(create()), 'graph');
  check(graph.schema === 1 && graph.runtime?.builder === runtime.builder &&
    graph.runtime.three === runtime.three, 'Unsupported schema or runtime. Expected schema 1 and ' + JSON.stringify(runtime));
  validateProperties(settings, graph.settings, 'settings');
  check(Number.isInteger(frame) && frame >= 0 && frame < graph.settings.frames, 'Frame outside scene');
  const ids = new Map();
  for (const group of ['nodes','timeline','links']) check(Array.isArray(graph[group]), group + ' must be an array');
  for (const group of ['nodes','timeline']) {
    const clip = group === 'timeline';
    for (const n of graph[group]) {
      fields(n, clip ? ['id','ref','version','props','target'] : ['id','ref','version','props'], group);
      check(typeof n.id === 'string' && /^[A-Za-z][\w-]*$/.test(n.id) && !ids.has(n.id), 'Invalid or duplicate ID ' + n.id);
      const def = definition(n.ref, n.version);
      check(clip === (def.kind === 'animation'), n.id + ' in wrong group');
      validateProperties(def.properties, n.props, n.id);
      ids.set(n.id, n);
    }
  }
  check(Array.isArray(graph.highlights), 'highlights must be an array');
  const highlightIds = new Set();
  for (const group of graph.highlights) {
    check(group && typeof group === 'object' && !Array.isArray(group), 'Invalid highlight');
    for (const key of ['id','name','members']) check(Object.hasOwn(group, key), 'highlight missing ' + key);
    for (const key of Object.keys(group)) check(['id','name','description','members'].includes(key), 'highlight unexpected ' + key);
    check(typeof group.id === 'string' && /^[A-Za-z][\w-]*$/.test(group.id) && !highlightIds.has(group.id),
      'Invalid or duplicate highlight ID ' + group.id);
    highlightIds.add(group.id);
    check(typeof group.name === 'string' && group.name.trim() && group.name.length <= 120,
      group.id + ' needs a name of 1 to 120 characters');
    check(group.description === undefined || (typeof group.description === 'string' && group.description.length <= 1000),
      group.id + ' description exceeds 1000 characters');
    check(Array.isArray(group.members) && group.members.length > 0, group.id + ' needs members');
    check(new Set(group.members).size === group.members.length && group.members.every(id => ids.has(id)),
      group.id + ' has duplicate or missing members');
  }
  const publicNodes = new Map(graph.nodes.map(n => [n.id,n]));
  for (const link of graph.links) {
    fields(link, ['from','to'], 'link');
    check(typeof link.from === 'string' && typeof link.to === 'string', 'Expected instance.port');
  }
  const { owner, groups, paths } = validateCompositions(graph, definition, draft);
  for (const link of graph.links) {
    port(publicNodes, link.from, true, graph);
    port(publicNodes, link.to, false, graph);
  }
  if (graph.output !== null) check(port(publicNodes, graph.output, true, graph).type === 'layer', 'Output needs a layer');
  else check(draft, 'Choose an output with output FILE instance.layer');

  const scopes = [...groups.values()].sort((a,b) => paths.get(a.id).length - paths.get(b.id).length)
    .map(({ id, parentId, settings }) => ({ id, parentId, settings }));
  const clocks = compositionClocks({ settings: graph.settings, scopes }, frame);
  const links = resolveInputs(graph);
  const evaluated = evaluate({ ...graph, links }, frame, id => clocks.get(owner.get(id)));
  const { flat, edges, output, aliases } = expand(evaluated, links, graph.output);
  const nodes = new Map(flat.map(n => [n.id,n]));
  const inputs = new Map();
  for (const edge of edges) {
    const from = port(nodes, edge.from, true), to = port(nodes, edge.to, false);
    check(from.type === to.type, edge.from + ' incompatible with ' + edge.to);
    check(!inputs.has(edge.to), edge.to + ' already connected');
    inputs.set(edge.to, from.id);
  }
  const visiting = new Set(), built = new Map();
  // A draft can contain a transition while its inputs are being wired, outside the output path.
  const incomplete = new Map();
  function visit(id) {
    if (built.has(id)) return built.get(id);
    check(!visiting.has(id), 'Cycle at ' + id);
    visiting.add(id);
    const node = nodes.get(id);
    const def = definition(node.ref, node.version);
    const props = { ...node.props };
    const op = { id, ref: node.ref, version: node.version, implementation: def.implementation, props };
    const scope = owner.get(id.split('/')[0]);
    const clock = clocks.get(scope);
    if (scope) op.scope = scope;
    if (groups.has(id)) {
      const layer = groups.get(id).output;
      if (layer) {
        op.source = visit(instance(aliases.get(layer) ?? layer)).id;
        if (incomplete.has(op.source)) incomplete.set(id, incomplete.get(op.source));
      } else incomplete.set(id, id + '.published');
    }
    if (node.revealStyle) op.revealStyle = node.revealStyle;
    for (const key of [...Object.keys(props), ...Object.keys(def.inputs)]) {
      const source = inputs.get(id + '.' + key);
      if (!source && def.inputs[key]?.required) {
        check(draft, 'Missing input ' + id + '.' + key);
        if (!incomplete.has(id)) incomplete.set(id, id + '.' + key);
      }
      if (!source) continue;
      const parent = visit(source);
      if (incomplete.has(source)) incomplete.set(id, incomplete.get(source));
      if (def.inputs[key]) op[key] = parent.id;
      else props[key] = parent.props.value;
    }
    validateProperties(def.properties, props, id);
    if (op.implementation === 'grain') {
      check(!(clock.settings.width % props.sampleSize || clock.settings.height % props.sampleSize),
        id + '.sampleSize must divide width and height evenly');
    }
    if (['camera','light'].includes(op.implementation))
      check(Math.hypot(props.x, props.y, props.z) > 0, id + ' position must differ from the origin');
    if (op.implementation === 'videoSource') {
      check(props.startFrame + props.durationFrames <= clock.settings.frames,
        id + '.startFrame + durationFrames must fit within the project frame range');
      op.sample = scopedVideoSample(props, clock);
    }
    if (['image','obj'].includes(op.implementation) || props.fontFile)
      op.asset = asset(dir, props.fontFile || props.file, id, op.implementation);
    if (op.implementation === 'videoSource') op.asset = asset(dir, props.file, id, 'video');
    visiting.delete(id);
    built.set(id, op);
    return op;
  }
  for (const n of flat) visit(n.id);
  const outputId = output?.split('.')[0] ?? null;
  check(!incomplete.has(outputId), 'Missing input ' + incomplete.get(outputId));
  return { frame, seconds: frame / numericRate(graph.settings.fps), settings: graph.settings,
    ...(scopes.length ? { scopes } : {}), output: outputId, operations: [...built.values()] };
}
