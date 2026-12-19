import { isAbsolute, relative, resolve } from 'node:path';
import { realpathSync, statSync } from 'node:fs';
import { check, defaults, definition, settings, validateProperties } from './catalog.js';
import { evaluate } from './timeline.js';
import pkg from '../package.json' with { type: 'json' };

export const runtime = { builder: pkg.version, three: pkg.dependencies.three };
export function create() {
  return { schema: 1, runtime, settings: defaults(settings), nodes: [], links: [], timeline: [], output: null };
}

function fields(obj, names, label) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj), 'Invalid ' + label);
  for (const key of names) check(Object.hasOwn(obj, key), label + ' missing ' + key);
  for (const key of Object.keys(obj)) check(names.includes(key), label + ' unexpected ' + key);
}

function asset(dir, file, id) {
  check(!isAbsolute(file) && /\.(png|jpe?g)$/i.test(file), id + '.file needs a relative PNG or JPEG');
  try {
    const full = realpathSync(resolve(dir, file));
    const rel = relative(realpathSync(dir), full);
    check(!isAbsolute(rel) && !rel.startsWith('..') && statSync(full).isFile(), 'Outside graph directory');
    return full;
  } catch (error) {
    throw new Error(id + '.file ' + file + ' unavailable. ' + error.message);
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
      flat.push({ ...child, id: prefix + child.id, props });
    }
    for (const link of d.links) edges.push({ from: prefix + link.from, to: prefix + link.to });
    aliases.set(n.id + '.layer', prefix + d.output);
  }
  for (const { from, to } of links) edges.push({ from: aliases.get(from) ?? from, to: aliases.get(to) ?? to });
  return { flat, edges, output: aliases.get(output) ?? output };
}

export function build(graph, dir, frame = 0, draft = false) {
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
  const publicNodes = new Map(graph.nodes.map(n => [n.id,n]));
  for (const link of graph.links) {
    fields(link, ['from','to'], 'link');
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
  function visit(id) {
    if (built.has(id)) return built.get(id);
    check(!visiting.has(id), 'Cycle at ' + id);
    visiting.add(id);
    const node = nodes.get(id);
    const def = definition(node.ref, node.version);
    const props = { ...node.props };
    const op = { id, ref: node.ref, version: node.version, implementation: def.implementation, props };
    for (const key of [...Object.keys(props), ...Object.keys(def.inputs)]) {
      const source = inputs.get(id + '.' + key);
      check(source || !def.inputs[key]?.required, 'Missing input ' + id + '.' + key);
      if (!source) continue;
      const parent = visit(source);
      if (def.inputs[key]) op[key] = parent.id;
      else props[key] = parent.props.value;
    }
    validateProperties(def.properties, props, id);
    if (op.implementation === 'grain') {
      check(!(graph.settings.width % props.sampleSize || graph.settings.height % props.sampleSize),
        id + '.sampleSize must divide width and height evenly');
    }
    if (op.implementation === 'image') op.asset = asset(dir, props.file, id);
    visiting.delete(id);
    built.set(id, op);
    return op;
  }
  for (const n of flat) visit(n.id);
  return { frame, seconds: frame / graph.settings.fps, settings: graph.settings,
    output: output?.split('.')[0] ?? null, operations: [...built.values()] };
}
