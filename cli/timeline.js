import { check, definition, validateProperties } from './catalog.js';

// Hash the absolute sample index, never the state of the previous render.
function random(seed, step, channel) {
  let x = seed ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function evaluate(graph, frame) {
  const nodes = structuredClone(graph.nodes);
  const writers = new Map();
  for (const clip of graph.timeline) {
    const motion = definition(clip.ref, clip.version);
    check(motion.kind === 'animation', clip.id + ' requires an animation');
    const p = clip.props;
    validateProperties(motion.properties, p, clip.id);
    check(p.start < graph.settings.frames, clip.id + '.start must fall inside the scene');
    const target = nodes.find(n => n.id === clip.target);
    check(target, clip.id + ' missing target ' + clip.target);
    const schema = definition(target.ref).properties;
    const t = frame - p.start;
    motion.tracks.forEach(({ key, mode, amount }, channel) => {
      const path = target.id + '.' + key;
      check(schema[key]?.type === 'number', clip.id + ' needs numeric target ' + path);
      check(!graph.links.some(edge => edge.to === path), path + ' already connected');
      const previous = writers.get(path) ?? [];
      check(!previous.some(other => p.start < other.start + other.duration &&
        other.start < p.start + p.duration), 'Overlapping clips on ' + path);
      previous.push(p);
      writers.set(path, previous);
      const base = graph.nodes.find(n => n.id === target.id).props[key];
      const strength = p[amount];
      let delta;
      if (mode === 'linear') {
        delta = strength * t / Math.max(1, p.duration - 1);
      } else {
        const r = random(p.seed, Math.floor(t / p.interval), channel);
        check(['random-offset','random-scale'].includes(mode), 'Unsupported track ' + mode);
        delta = mode === 'random-offset' ? Math.round((2 * r - 1) * strength) : -base * strength * r;
      }
      const bound = mode === 'random-scale' ? -base * strength : strength;
      const extremes = mode === 'random-offset' ? [base - strength, base + strength] : [base + bound];
      for (const value of extremes) validateProperties({ [key]: schema[key] }, { [key]: value }, path + ' via ' + clip.id);
      if (t >= 0 && t < p.duration) target.props[key] = base + delta;
    });
  }
  return nodes;
}
