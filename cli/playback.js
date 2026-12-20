import { readFileSync } from 'node:fs';
import { definition } from './catalog.js';
import { build } from './graph.js';

// Validate the entire timeline once. Send one base plan plus bindings, independent of duration.
export function playbackPlan(graph, dir) {
  build(graph, dir, 0);
  const plan = build({ ...graph, timeline: [] }, dir, 0);
  for (const op of plan.operations) {
    if (!op.asset) continue;
    if (op.implementation === 'obj') {
      op.modelText = readFileSync(op.asset, 'utf8');
      delete op.asset;
      continue;
    }
    const type = op.implementation === 'text' ? 'font/' + op.asset.split('.').pop().toLowerCase() :
      /\.png$/i.test(op.asset) ? 'image/png' : 'image/jpeg';
    op.asset = 'data:' + type + ';base64,' + readFileSync(op.asset, 'base64');
  }
  plan.tracks = graph.timeline.flatMap(clip => {
    const node = graph.nodes.find(n => n.id === clip.target);
    const { expose } = definition(node.ref);
    return definition(clip.ref).tracks.map((track, channel) => {
      const [child, key] = expose ? expose[track.key].split('.') : [null, track.key];
      const id = child ? node.id + '/' + child : node.id;
      const index = plan.operations.findIndex(op => op.id === id);
      return { ...track, index, key, channel, props: clip.props };
    });
  });
  return plan;
}
