import { readdirSync, readFileSync } from 'node:fs';
import { matches } from './browser/search.js';
import { numericRate } from './browser/time.js';

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

const catalog = new Map();
export function definition(id, version) {
  const entry = catalog.get(id);
  check(entry, 'Unknown definition ' + id + '. Use list or search.');
  check(version === undefined || entry.version === version,
    id + ' requires ' + version + ', installed ' + entry.version);
  return entry;
}

export const settings = {
  width: { type: 'integer', min: 1, max: 8192, default: 1920 },
  height: { type: 'integer', min: 1, max: 8192, default: 1080 },
  pixelAspectRatio: { type: 'number', min: 0.1, max: 10, default: 1 },
  fps: { type: 'number', min: 1, max: 240, default: 30 },
  frames: { type: 'integer', min: 1, max: 1000000, default: 120 }
};

for (const kind of ['node', 'element', 'animation']) {
  const dir = new URL('../library/' + kind + 's/', import.meta.url);
  for (const folder of readdirSync(dir, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    const url = new URL(folder.name + '/' + kind + '.json', dir);
    const entry = JSON.parse(readFileSync(url, 'utf8'));
    check(entry.kind === kind && entry.id === folder.name && !catalog.has(entry.id),
      'Invalid or duplicate entry ' + folder.name);
    if (kind === 'node') {
      check(['number','grain','box','image','noiseMask','composite','background','pattern','shape',
        'text','scratches','flakes','transform','adjust','blur','glow','primitive','obj','camera',
        'light','material','transition','videoSource','composition'].includes(entry.implementation),
        'Unsupported implementation for ' + entry.id);
    }
    if (kind === 'element') {
      // Publish only explicitly exposed controls. Resolve metadata from the pinned nodes.
      const port = path => {
        const [id, key] = path.split('.');
        const n = entry.nodes.find(node => node.id === id);
        check(n?.version, 'Missing node for ' + path);
        const def = definition(n.ref, n.version);
        check(def.kind === 'node', 'Expected atomic node in ' + entry.id);
        return { n, def, key };
      };
      entry.properties = {};
      for (const [name, path] of Object.entries(entry.expose)) {
        const { n, def, key } = port(path);
        const spec = def.properties[key];
        check(spec, 'Bad property ' + path);
        entry.properties[name] = { ...spec, default: n.props[key] ?? spec.default };
        if (entry.labels?.[name]) entry.properties[name].label = entry.labels[name];
      }
      const out = port(entry.output);
      check(out.def.outputs[out.key] === 'layer', 'Expected layer output on ' + entry.id);
      entry.inputs = {};
      entry.outputs = { layer: 'layer' };
    }
    for (const [key, spec] of Object.entries(entry.properties)) {
      spec.group ??= 'Core';
      check(['Core','Advanced','Expert'].includes(spec.group), entry.id + '.' + key + ' invalid group');
    }
    validateProperties(entry.properties, defaults(entry.properties), entry.id);
    catalog.set(entry.id, entry);
  }
}

export function search(term = '') {
  return [...catalog.values()].filter(d => matches(d, term));
}

export function defaults(schema) {
  return Object.fromEntries(Object.entries(schema).map(([key, spec]) => [key, spec.default]));
}

export function validateProperties(schema, props, id) {
  check(props && typeof props === 'object' && !Array.isArray(props), id + ' requires properties');
  for (const key of Object.keys(props)) {
    check(Object.hasOwn(schema, key), id + '.' + key + ' is unknown');
  }
  for (const [key, spec] of Object.entries(schema)) {
    const value = spec === settings.fps ? numericRate(props[key]) : props[key];
    const name = id + '.' + key;
    if (spec.type === 'color') {
      check(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value), name + ' needs #rrggbb');
    } else if (spec.type === 'enum') {
      check(spec.choices.includes(value), name + ' must be one of ' + spec.choices.join(', '));
    } else if (spec.type === 'string') {
      check(typeof value === 'string' && value.trim() && !value.includes('\0') &&
        (spec.multiline || !/[\r\n]/.test(value)) && value.length <= spec.maxLength,
        name + ' needs ' + (spec.multiline ? 'text' : 'one line') + ' of 1 to ' + spec.maxLength + ' characters');
    } else if (spec.type === 'asset') {
      check(typeof value === 'string' && (value.trim() || (spec.optional && value === '')), name + ' needs a file path');
    } else {
      check(['number','integer'].includes(spec.type), name + ' unsupported type ' + spec.type);
      check(Number.isFinite(value) && (spec.type !== 'integer' || Number.isInteger(value))
        && value >= spec.min && value <= spec.max,
        name + ' must be ' + spec.type + ' in [' + spec.min + ', ' + spec.max + ']');
    }
  }
}
