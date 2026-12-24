#!/usr/bin/env node
import { mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { check, defaults, definition, search, settings } from './catalog.js';
import { build, create, upgrade, unpack, runtime } from './graph.js';
import { numericRate } from './browser/time.js';
import { editOffset } from './browser/motion.js';
import { compositionIndex, disconnectCompositionInput, exposeCompositionInput,
  instance, setCompositionOutput, ungroupComposition } from './browser/compositions.js';
import { inspectMedia } from './media/inspect.js';

const commands = {
  list: '', search: 'TERM', inspect: 'DEFINITION', 'inspect-media': 'SOURCE',
  new: 'FILE [width=1920 height=1080 fps=30 frames=120]', read: 'FILE',
  add: 'FILE ID DEFINITION [key=value ...]', animate: 'FILE ID ANIMATION TARGET [key=value ...]',
  set: 'FILE ID key=value ...', settings: 'FILE key=value ...', remove: 'FILE ID', unpack: 'FILE ID',
  connect: 'FILE FROM.port TO.port [replace]', disconnect: 'FILE TO.port', output: 'FILE ID.layer',
  validate: 'FILE', build: 'FILE [FRAME]', preview: 'FILE [FRAME] [OUTPUT.png]',
  render: 'FILE FIRST LAST DIRECTORY', snapshot: 'FILE [FRAME]', playback: 'FILE',
  export: 'FILE FIRST LAST OUTPUT.mp4', 'media-capabilities': '',
  'highlight-list': 'FILE', 'highlight-add': 'FILE ID NAME MEMBER...',
  'highlight-create': 'FILE ID NAME DESCRIPTION MEMBER...',
  'highlight-set': 'FILE ID key=value ...', 'highlight-update': 'FILE ID NAME DESCRIPTION MEMBER...',
  'highlight-member': 'FILE ID add|remove MEMBER...',
  'highlight-members': 'FILE ID MEMBER...', 'highlight-remove': 'FILE ID',
  'composition-list': 'FILE', 'composition-settings': 'FILE ID key=value ...',
  'composition-output': 'FILE ID ENDPOINT', 'composition-ungroup': 'FILE ID',
  patterns: '', suggest: 'FILE'
};

function assign(props, schema, pairs, id = 'settings') {
  for (const pair of pairs) {
    const index = pair.indexOf('=');
    const key = pair.slice(0, index);
    const value = pair.slice(index + 1);
    check(index > 0 && (value.trim() || schema[key]?.optional), id + ' expected key=value, got ' + pair);
    check(Object.hasOwn(schema, key), id + '.' + key + ' is unknown');
    props[key] = schema === settings && key === 'fps' && value.includes('/') ? value :
      ['number','integer'].includes(schema[key].type) ? Number(value) :
      schema[key].multiline ? value.replace(/\r\n?/g, '\n') : value;
  }
}

function assignClipOrNode(props, def, pairs, id, frames) {
  if (def.id !== 'ANM-transition' || !pairs.some(pair => /^(editFrame|alignment)=/.test(pair)))
    return assign(props, def.properties, pairs, id);
  check(!pairs.some(pair => pair.startsWith('start=')), 'Choose start or editFrame');
  const options = { alignment: def.alignment.default };
  assign(options, { ...def.properties, editFrame: { type: 'integer' }, alignment: { type: 'enum' } }, pairs, id);
  const { editFrame, alignment, ...changes } = options;
  check(editFrame !== undefined, id + '.alignment requires editFrame');
  Object.assign(props, changes);
  check(Number.isInteger(props.duration) && props.duration >= 1 && props.duration <= frames,
    id + '.duration must be an integer in [1, ' + frames + ']');
  const offset = editOffset(props.duration, alignment);
  const last = frames - props.duration + offset;
  check(Number.isInteger(editFrame) && editFrame >= offset && editFrame <= last,
    id + '.editFrame must be in [' + offset + ', ' + last + '] for ' + alignment + ' alignment');
  props.start = editFrame - offset;
}

function edit(graph, cmd, args) {
  const [id, ref, target] = args;
  const items = [...graph.nodes, ...graph.timeline];
  const item = items.find(n => n.id === id);
  switch (cmd) {
    case 'new':
    case 'settings':
      assign(graph.settings, settings, args);
      break;
    case 'add':
    case 'animate': {
      const d = definition(ref);
      const clip = cmd === 'animate';
      check(clip === (d.kind === 'animation'), 'Use animate for animations and add for nodes or elements');
      const props = defaults(d.properties);
      const options = args.slice(clip ? 3 : 2);
      const insideOption = clip ? undefined : options.find(pair => pair.startsWith('inside='));
      const inside = insideOption?.slice(7);
      check(inside !== '', 'Expected a composition ID after inside=');
      const propertyPairs = insideOption ? options.filter(pair => pair !== insideOption) : options;
      const container = graph.compositions.find(group => clip ? group.members.includes(target) : group.id === inside);
      const frames = (container?.settings ?? graph.settings).frames;
      const aligned = clip && d.alignment && options.some(pair => pair.startsWith('editFrame='));
      if (aligned) props.duration = Math.min(props.duration, frames);
      assignClipOrNode(props, d, propertyPairs, id, frames);
      if (!clip && ref === 'NODE-video-source' && !propertyPairs.some(pair => pair.startsWith('durationFrames=')))
        props.durationFrames = frames - props.startFrame;
      if (clip && !aligned && !args.slice(3).some(pair => pair.startsWith('duration='))) {
        const available = frames - props.start - (props.hold ?? 0) - (props.exit ?? 0);
        props.duration = d.alignment ? Math.min(available, props.duration) : available;
      }
      if (ref === 'ANM-opacity' && !args.slice(3).some(pair => pair.startsWith('dOpacity='))) {
        const base = graph.nodes.find(n => n.id === target)?.props.opacity;
        props.dOpacity = base ? -base : 1;
      }
      const node = { id, ref, version: d.version, props };
      if (clip) graph.timeline.push({ ...node, target });
      else {
        if (inside) check(container, 'Unknown composition ' + inside);
        if (ref === 'NODE-composition') {
          const inherited = container?.settings ?? graph.settings;
          graph.compositions.push({ id, members: [], inputs: [], output: null,
            settings: { ...inherited, preserveResolutionWhenNested: true, preserveFrameRateWhenNested: true },
            ...(inside ? { parentId: inside } : {}) });
        }
        container?.members.push(id);
        graph.nodes.push(node);
        if (!inside && !graph.output && d.outputs.layer && d.implementation !== 'composition' &&
          !Object.values(d.inputs).some(port => port.required))
          graph.output = id + '.layer';
      }
      break;
    }
    case 'set':
      check(item, 'Unknown instance ' + id);
      assignClipOrNode(item.props, definition(item.ref), args.slice(1), id,
        graph.compositions.find(group => group.members.includes(item.target ?? id))?.settings.frames ?? graph.settings.frames);
      break;
    case 'unpack':
      unpack(graph, id);
      break;
    case 'remove':
      check(item, 'Unknown instance ' + id);
      if (item.ref === 'NODE-composition') {
        check(!graph.links.some(edge => edge.from === id + '.layer') && graph.output !== id + '.layer' &&
          !graph.compositions.some(group => group.output === id + '.layer'), 'Disconnect or ungroup ' + id + ' first');
        ungroupComposition(graph, id);
        break;
      }
      for (const group of graph.compositions) {
        for (const input of [...group.inputs]) if (instance(input.to) === id) disconnectCompositionInput(graph, input.to);
        check(instance(group.output) !== id, id + ' finishes ' + group.id + '. Change its output or ungroup first.');
        group.members = group.members.filter(member => member !== id);
      }
      graph.nodes = graph.nodes.filter(n => n.id !== id);
      graph.timeline = graph.timeline.filter(n => n.id !== id && n.target !== id);
      graph.links = graph.links.filter(e => ![e.from,e.to].some(p => p.startsWith(id + '.')));
      if (graph.output?.startsWith(id + '.')) graph.output = null;
      const remaining = new Set([...graph.nodes, ...graph.timeline].map(item => item.id));
      for (const group of graph.highlights) group.members = group.members.filter(member => remaining.has(member));
      graph.highlights = graph.highlights.filter(group => group.members.length);
      break;
    case 'composition-output':
      setCompositionOutput(graph, id, ref);
      break;
    case 'composition-settings': {
      const group = graph.compositions.find(candidate => candidate.id === id);
      check(group, 'Unknown composition ' + id);
      const pairs = args.slice(1);
      const durationPair = pairs.find(pair => pair.startsWith('duration='));
      const numericPairs = pairs.filter(pair => !pair.startsWith('duration=') &&
        !pair.startsWith('preserveResolutionWhenNested=') && !pair.startsWith('preserveFrameRateWhenNested='));
      assign(group.settings, settings, numericPairs, id + '.settings');
      for (const key of ['preserveResolutionWhenNested','preserveFrameRateWhenNested']) {
        const pair = pairs.find(value => value.startsWith(key + '='));
        if (pair) {
          const value = pair.slice(key.length + 1);
          check(value === 'true' || value === 'false', id + '.' + key + ' must be true or false');
          group.settings[key] = value === 'true';
        }
      }
      if (durationPair) {
        const duration = Number(durationPair.slice(9));
        check(Number.isFinite(duration) && duration > 0, id + '.duration must be positive seconds');
        group.settings.frames = Math.max(1, Math.round(duration * numericRate(group.settings.fps)));
      }
      check(pairs.every(pair => /^(width|height|pixelAspectRatio|fps|frames|duration|preserveResolutionWhenNested|preserveFrameRateWhenNested)=/.test(pair)),
        id + '.settings contains an unknown field');
      break;
    }
    case 'composition-ungroup':
      ungroupComposition(graph, id);
      break;
    case 'highlight-add':
      graph.highlights.push({ id, name: ref, members: args.slice(2) });
      break;
    case 'highlight-create':
      graph.highlights.push({ id, name: ref, description: target, members: args.slice(3) });
      break;
    case 'highlight-set': {
      const group = graph.highlights.find(group => group.id === id);
      check(group, 'Unknown highlight ' + id);
      for (const pair of args.slice(1)) {
        const index = pair.indexOf('=');
        const key = pair.slice(0, index);
        check(index > 0 && ['name','description'].includes(key), 'Expected name= or description=');
        group[key] = pair.slice(index + 1);
      }
      break;
    }
    case 'highlight-update': {
      const group = graph.highlights.find(group => group.id === id);
      check(group, 'Unknown highlight ' + id);
      group.name = ref;
      group.description = target;
      group.members = args.slice(3);
      break;
    }
    case 'highlight-member': {
      const group = graph.highlights.find(group => group.id === id);
      check(group, 'Unknown highlight ' + id);
      check(['add','remove'].includes(ref), 'Expected add or remove');
      const members = args.slice(2);
      check(members.length > 0, 'Expected at least one member');
      group.members = ref === 'add' ? [...group.members, ...members] :
        group.members.filter(member => !members.includes(member));
      break;
    }
    case 'highlight-members': {
      const group = graph.highlights.find(group => group.id === id);
      check(group, 'Unknown highlight ' + id);
      group.members = args.slice(1);
      break;
    }
    case 'highlight-remove':
      check(graph.highlights.some(group => group.id === id), 'Unknown highlight ' + id);
      graph.highlights = graph.highlights.filter(group => group.id !== id);
      break;
    case 'connect':
      check(!target || target === 'replace', 'Expected replace to change an existing connection');
      {
        let from = id;
        const destination = ref;
        const index = compositionIndex(graph);
        const sourcePath = index.paths.get(index.owner.get(instance(from))) ?? [];
        const destinationPath = index.paths.get(index.owner.get(instance(destination))) ?? [];
        const leaving = sourcePath.filter(group => !destinationPath.some(candidate => candidate.id === group.id));
        if (leaving.length) {
          let result = leaving[0].output;
          const seen = new Set();
          while (result && index.groups.has(instance(result)) && !seen.has(instance(result))) {
            seen.add(instance(result));
            result = index.groups.get(instance(result)).output;
          }
          check(result === from, 'Connect ' + leaving[0].id + '.layer to nodes outside its composition');
          from = leaving[0].id + '.layer';
        }
        if (target === 'replace') {
          disconnectCompositionInput(graph, destination);
          graph.links = graph.links.filter(link => link.to !== destination);
        }
        graph.links.push(exposeCompositionInput(graph, from, destination));
      }
      break;
    case 'disconnect': {
      let endpoint = id;
      const index = compositionIndex(graph);
      while (index.groups.has(instance(endpoint))) {
        const group = index.groups.get(instance(endpoint));
        const input = group.inputs.find(input => group.id + '.' + input.port === endpoint);
        check(input, 'Unknown input ' + endpoint);
        endpoint = input.to;
      }
      if (graph.links.some(edge => edge.to === endpoint)) graph.links = graph.links.filter(edge => edge.to !== endpoint);
      else check(disconnectCompositionInput(graph, endpoint), 'No connection to ' + id);
      break;
    }
    case 'output':
      graph.output = id;
      break;
    default: throw new Error('Unknown operation ' + cmd);
  }
}

function save(file, graph, fresh) {
  mkdirSync(dirname(file), { recursive: true });
  const contents = JSON.stringify(graph, null, 2) + '\n';
  if (fresh) return writeFileSync(file, contents, { flag: 'wx' });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, contents, { flag: 'wx' });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

async function run(cmd, ...params) {
  if (!cmd || ['help','--help','-h'].includes(cmd)) return { commands };
  check(Object.hasOwn(commands, cmd), 'Unknown command. Run threejs-cli help');
  const usage = commands[cmd];
  const required = usage.split('[')[0].trim().split(' ').filter(s => s && s !== '...').length;
  check(params.length >= required && (usage.includes('...') || cmd === 'new' ||
    params.length <= (usage ? usage.split(' ').length : 0)), 'Usage: ' + cmd + ' ' + usage);
  const [path, ...args] = params;
  if (cmd === 'inspect') return { entry: definition(path) };
  if (cmd === 'list' || cmd === 'search') return { runtime, entries: search(path) };
  if (cmd === 'inspect-media') return { inspection: inspectMedia(resolve(path)) };
  if (cmd === 'patterns') {
    const { patterns } = await import('./patterns.js');
    return { patterns: patterns() };
  }
  if (cmd === 'media-capabilities') {
    const { adapters } = await import('./media/runtime.js');
    const tools = adapters();
    return { capabilities: tools.capabilities(), selected: {
      probe: tools.probe.id, decoder: tools.decoder.id, encoder: tools.encoder.id, muxer: tools.muxer.id
    } };
  }
  check(/\.json$/i.test(path), 'Expected a .json graph file');
  const file = resolve(path);
  const dir = dirname(file);
  const graph = cmd === 'new' ? create() : upgrade(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
  const result = { file, graph };
  if (cmd === 'playback') {
    const { playbackPlan } = await import('./playback.js');
    return { plan: playbackPlan(graph, dir) };
  }
  if (cmd === 'read') {
    build(graph, dir, 0, true);
    return result;
  }
  if (cmd === 'composition-list') {
    build(graph, dir, 0, true);
    return { file, compositions: graph.compositions };
  }
  if (cmd === 'highlight-list') {
    build(graph, dir, 0, true);
    return { file, highlights: graph.highlights };
  }
  if (cmd === 'suggest') {
    build(graph, dir, 0, true);
    const { suggest } = await import('./patterns.js');
    return { file, suggestions: suggest(graph) };
  }
  if (cmd === 'validate' || cmd === 'build') {
    const plan = build(graph, dir, Number(args[0] ?? 0));
    if (cmd === 'validate' && plan.operations.some(op => op.implementation === 'videoSource')) {
      const { prepareMedia } = await import('./media/runtime.js');
      result.media = (await prepareMedia(plan, graph)).diagnostics;
    }
    return { ...result, valid: true, plan };
  }
  if (['render','preview','snapshot','export'].includes(cmd)) {
    const first = Number(args[0] ?? 0);
    const range = cmd === 'render' || cmd === 'export';
    build(graph, dir, first);
    const { render } = await import('./render.js');
    return { ...result, ...await render(graph, file, first, range ? Number(args[1]) : first,
      range ? args[2] : args[1], cmd === 'snapshot', cmd === 'render', cmd === 'export') };
  }
  // Permit replacing a missing asset or removing a broken link before validation.
  edit(graph, cmd, args);
  build(graph, dir, 0, true);
  save(file, graph, cmd === 'new');
  return result;
}

try {
  const result = await run(...process.argv.slice(2));
  console.log(JSON.stringify({ ok: true, ...result }));
} catch (error) {
  const cancelled = error.code === 'RENDER_CANCELLED';
  console.error(JSON.stringify({ ok: false, command: process.argv[2], error: error.message, cancelled }));
  process.exitCode = cancelled ? 130 : 1;
}
