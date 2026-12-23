import { check, definition, validateProperties } from './catalog.js';

import { absolute, ownership, sample, targetIssue } from './browser/motion.js';

export function evaluate(graph, projectFrame, clockFor) {
  const nodes = structuredClone(graph.nodes);
  const writers = new Map();
  for (const clip of graph.timeline) {
    const { frame, settings } = clockFor?.(clip.target) ?? { frame: projectFrame, settings: graph.settings };
    const motion = definition(clip.ref, clip.version);
    check(motion.kind === 'animation', clip.id + ' requires an animation');
    const p = clip.props;
    validateProperties(motion.properties, p, clip.id);
    check(p.start < settings.frames, clip.id + '.start must fall inside the scene');
    if (motion.fitScene) check(p.start + p.duration + (p.hold ?? 0) + (p.exit ?? 0) <= settings.frames,
      clip.id + '.start plus duration must fit within ' + settings.frames + ' frames');
    check(p.exit !== 1, clip.id + '.exit needs at least two frames or zero');
    check(p.phase !== 'exit' || !p.exit, clip.id + ' cannot add a second exit to an exit clip');
    check(!p.hold || p.exit, clip.id + '.hold needs an exit, otherwise the result holds through scene end');
    const target = nodes.find(n => n.id === clip.target);
    check(target, clip.id + ' missing target ' + clip.target);
    const def = definition(target.ref);
    const issue = targetIssue(motion, def);
    check(!issue, clip.id + ' cannot animate ' + target.id + '. ' + issue);
    const schema = def.properties;
    motion.tracks.forEach(({ key, mode, amount }, channel) => {
      const path = target.id + '.' + key;
      check(!graph.links.some(edge => edge.to === path), path + ' already connected');
      const previous = writers.get(path) ?? [];
      const { start, end } = ownership(mode, p, settings.frames);
      const conflict = previous.find(other => start < other.end && other.start < end);
      check(!conflict, 'Overlapping clips on ' + path + '. ' + conflict?.id + ' owns frames ' +
        conflict?.start + ' through ' + (conflict?.end - 1) + ', conflicting with ' + clip.id);
      previous.push({ start, end, id: clip.id });
      writers.set(path, previous);
      const base = graph.nodes.find(n => n.id === target.id).props[key];
      const strength = p[amount];
      check(absolute(mode) || ['linear','linear-hold','random-offset','random-scale'].includes(mode), 'Unsupported track ' + mode);
      const bound = mode === 'random-scale' ? -base * strength : strength;
      const extremes = absolute(mode) ? [0, mode === 'envelope' ? base : 1] :
        mode === 'random-offset' ? [base - strength, base + strength] : [base + bound];
      for (const value of extremes) validateProperties({ [key]: schema[key] }, { [key]: value }, clip.id + ' writing ' + target.id);
      if (frame >= start && frame < end)
        target.props[key] = sample(base, p, mode, amount, channel, frame);
      if (mode === 'reveal') target.revealStyle = p;
    });
  }
  return nodes;
}
