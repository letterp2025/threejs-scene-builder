import { isAbsolute, relative, resolve } from 'node:path';
import { realpathSync, statSync } from 'node:fs';
import { check, defaults, definition, settings, validateProperties } from './catalog.js';
import { evaluate } from './timeline.js';
import { numericRate, videoSample } from './browser/time.js';
import { validateCompositions } from './browser/compositions.js';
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
  let changed = !Object.hasOwn(graph, 'highlights') || !Object.hasOwn(graph, 'compositions');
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
  if (!changed) return graph;
  const upgraded = { ...graph, nodes };
  if (!Object.hasOwn(graph, 'highlights')) upgraded.highlights = [];
  if (!Object.hasOwn(graph, 'compositions')) upgraded.compositions = [];
  return upgraded;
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

function port(nodes, name, output) {
  check(typeof name === 'string', 'Expected instance.port');
  const [id, key, ...tail] = name.split('.');
  const n = nodes.get(id);
  check(n && key && !tail.length, 'Invalid endpoint ' + name);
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
  return { flat, edges, output: aliases.get(output) ?? output };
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
  validateCompositions(graph, definition);
  for (const link of graph.links) {
    port(publicNodes, link.from, true);
    port(publicNodes, link.to, false);
  }
  if (graph.output !== null) check(port(publicNodes, graph.output, true).type === 'layer', 'Output needs a layer');
  else check(draft, 'Choose an output with output FILE instance.layer');

  const { flat, edges, output } = expand(evaluate(graph, frame), graph.links, graph.output);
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
      check(!(graph.settings.width % props.sampleSize || graph.settings.height % props.sampleSize),
        id + '.sampleSize must divide width and height evenly');
    }
    if (['camera','light'].includes(op.implementation))
      check(Math.hypot(props.x, props.y, props.z) > 0, id + ' position must differ from the origin');
    if (op.implementation === 'videoSource') {
      check(props.startFrame + props.durationFrames <= graph.settings.frames,
        id + '.startFrame + durationFrames must fit within the project frame range');
      op.sample = videoSample(props, frame, graph.settings.fps);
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
    output: outputId, operations: [...built.values()] };
}
