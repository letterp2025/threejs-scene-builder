import { check, definition, validateProperties } from './catalog.js';

import { sample, targetIssue } from './browser/motion.js';

export function evaluate(graph, frame) {
  const nodes = structuredClone(graph.nodes);
  const writers = new Map();
  for (const clip of graph.timeline) {
    const motion = definition(clip.ref, clip.version);
    check(motion.kind === 'animation', clip.id + ' requires an animation');
    const p = clip.props;
    validateProperties(motion.properties, p, clip.id);
    check(p.start < graph.settings.frames, clip.id + '.start must fall inside the scene');
    if (motion.fitScene) check(p.start + p.duration <= graph.settings.frames,
      clip.id + '.start plus duration must fit within ' + graph.settings.frames + ' frames');
    const target = nodes.find(n => n.id === clip.target);
    check(target, clip.id + ' missing target ' + clip.target);
    const def = definition(target.ref);
    const issue = targetIssue(motion, def);
    check(!issue, clip.id + ' cannot animate ' + target.id + '. ' + issue);
    const schema = def.properties;
    const t = frame - p.start;
    motion.tracks.forEach(({ key, mode, amount }, channel) => {
      const path = target.id + '.' + key;
      check(!graph.links.some(edge => edge.to === path), path + ' already connected');
      const previous = writers.get(path) ?? [];
      const writerEnd = mode === 'linear-hold' ? graph.settings.frames : p.start + p.duration;
      check(!previous.some(other => p.start < other.end && other.start < writerEnd), 'Overlapping clips on ' + path);
      previous.push({ start: p.start, end: writerEnd });
      writers.set(path, previous);
      const base = graph.nodes.find(n => n.id === target.id).props[key];
      const strength = p[amount];
      check(['linear','linear-hold','random-offset','random-scale'].includes(mode), 'Unsupported track ' + mode);
      const bound = mode === 'random-scale' ? -base * strength : strength;
      const extremes = mode === 'random-offset' ? [base - strength, base + strength] : [base + bound];
      for (const value of extremes) validateProperties({ [key]: schema[key] }, { [key]: value }, path + ' via ' + clip.id);
      if (t >= 0 && (t < p.duration || mode === 'linear-hold'))
        target.props[key] = sample(base, p, mode, amount, channel, frame);
    });
  }
  return nodes;
}
