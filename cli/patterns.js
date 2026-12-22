import { readdirSync, readFileSync } from 'node:fs';
import { definition } from './catalog.js';

const directory = new URL('../library/patterns/', import.meta.url);

export function patterns() {
  return readdirSync(directory).filter(name => name.endsWith('.json')).sort().map(name => {
    const pattern = JSON.parse(readFileSync(new URL(name, directory), 'utf8'));
    for (const item of [...pattern.nodes, ...pattern.animations]) definition(item.ref, item.version);
    if (pattern.element) definition(pattern.element, pattern.elementVersion);
    return pattern;
  });
}

function unusedId(graph, key) {
  const used = new Set([...graph.nodes, ...graph.timeline].map(item => item.id));
  let id = key;
  for (let index = 2; used.has(id); index++) id = `${key}-${index}`;
  return id;
}

function candidate(graph, pattern) {
  const options = pattern.nodes.map(entry => graph.nodes.filter(node =>
    node.ref === entry.ref && node.version === entry.version));
  let best = new Map();
  let bestScore = -1;
  let explored = 0;
  function visit(index, mapping, used) {
    if (++explored > 4096) return;
    if (index === pattern.nodes.length) {
      const score = mapping.size * 100 + pattern.links.filter(link => {
        const [fromKey, fromPort] = link.from.split('.');
        const [toKey, toPort] = link.to.split('.');
        return mapping.has(fromKey) && mapping.has(toKey) && graph.links.some(edge =>
          edge.from === `${mapping.get(fromKey).id}.${fromPort}` &&
          edge.to === `${mapping.get(toKey).id}.${toPort}`);
      }).length * 10;
      if (score > bestScore) { best = new Map(mapping); bestScore = score; }
      return;
    }
    visit(index + 1, mapping, used);
    for (const item of options[index]) {
      if (used.has(item.id)) continue;
      mapping.set(pattern.nodes[index].key, item);
      used.add(item.id);
      visit(index + 1, mapping, used);
      used.delete(item.id);
      mapping.delete(pattern.nodes[index].key);
    }
  }
  visit(0, new Map(), new Set());
  return best;
}

function packedMatch(graph, pattern) {
  if (pattern.animations.length) return null;
  for (const instance of graph.nodes) {
    const element = definition(instance.ref, instance.version);
    if (element.kind !== 'element') continue;
    const mapping = candidate({ nodes: element.nodes, links: element.links }, pattern);
    if (mapping.size !== pattern.nodes.length) continue;
    if (!pattern.links.every(link => {
      const [fromKey, fromPort] = link.from.split('.');
      const [toKey, toPort] = link.to.split('.');
      return element.links.some(edge => edge.from === `${mapping.get(fromKey).id}.${fromPort}` &&
        edge.to === `${mapping.get(toKey).id}.${toPort}`);
    })) continue;
    return instance;
  }
  return null;
}

export function suggest(graph) {
  const results = [];
  for (const pattern of patterns()) {
    const packed = packedMatch(graph, pattern);
    if (packed) {
      results.push({ pattern: pattern.id, name: pattern.name, description: pattern.description,
        evidence: [{ key: 'element', id: packed.id, ref: packed.ref }], status: 'complete',
        next: 'Pattern complete', action: null });
      continue;
    }
    const mapping = candidate(graph, pattern);
    if (!mapping.size) continue;
    const evidence = [...mapping].map(([key, item]) => ({ key, id: item.id, ref: item.ref }));
    const missing = pattern.nodes.find(entry => !mapping.has(entry.key));
    if (missing) {
      results.push({ pattern: pattern.id, name: pattern.name, description: pattern.description,
        evidence, status: 'partial', next: `Add ${missing.ref}`,
        action: ['add', unusedId(graph, missing.key), missing.ref] });
      continue;
    }
    const missingLink = pattern.links.find(link => {
      const [fromKey, fromPort] = link.from.split('.');
      const [toKey, toPort] = link.to.split('.');
      const from = `${mapping.get(fromKey).id}.${fromPort}`;
      const to = `${mapping.get(toKey).id}.${toPort}`;
      return !graph.links.some(edge => edge.from === from && edge.to === to);
    });
    if (missingLink) {
      const [fromKey, fromPort] = missingLink.from.split('.');
      const [toKey, toPort] = missingLink.to.split('.');
      const from = `${mapping.get(fromKey).id}.${fromPort}`;
      const to = `${mapping.get(toKey).id}.${toPort}`;
      const occupied = graph.links.find(edge => edge.to === to);
      results.push({ pattern: pattern.id, name: pattern.name, description: pattern.description,
        evidence, status: 'partial', next: occupied ? `${to} already receives ${occupied.from}; review the connection` :
          `Connect ${from} to ${to}`, action: occupied ? null : ['connect', from, to] });
      continue;
    }
    const missingAnimation = pattern.animations.find(entry => !graph.timeline.some(clip =>
      clip.ref === entry.ref && clip.version === entry.version && clip.target === mapping.get(entry.target).id));
    if (missingAnimation) {
      const target = mapping.get(missingAnimation.target).id;
      const tracks = definition(missingAnimation.ref, missingAnimation.version).tracks;
      const occupied = tracks.some(track => graph.links.some(edge => edge.to === `${target}.${track.key}`) ||
        graph.timeline.some(clip => clip.target === target &&
          definition(clip.ref, clip.version).tracks.some(other => other.key === track.key)));
      results.push({ pattern: pattern.id, name: pattern.name, description: pattern.description,
        evidence, status: 'partial', next: occupied ? `Review existing inputs and clips on ${target}` :
          `Animate ${target} with ${missingAnimation.ref}`,
        action: occupied ? null : ['animate', unusedId(graph, missingAnimation.key), missingAnimation.ref, target] });
      continue;
    }
    results.push({ pattern: pattern.id, name: pattern.name, description: pattern.description,
      evidence, status: 'complete', next: pattern.element ? `Reusable as ${pattern.element}` : 'Pattern complete',
      action: null });
  }
  return results;
}
