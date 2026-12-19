// Hash the absolute sample index, never the state of the previous render.
function random(seed, step, channel) {
  let x = seed ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function sample(base, props, mode, amount, channel, frame) {
  const t = frame - props.start;
  const strength = props[amount];
  if (mode === 'linear') return base + strength * t / Math.max(1, props.duration - 1);
  const r = random(props.seed, Math.floor(t / props.interval), channel);
  if (mode === 'random-offset') return base + Math.round((2 * r - 1) * strength);
  if (mode === 'random-scale') return base - base * strength * r;
  throw new Error('Unsupported track ' + mode);
}

// Start from the same static values even when scrubbing backwards or skipping frames.
export function atFrame(plan, frame) {
  const operations = plan.operations.map(op => ({ ...op, props: { ...op.props } }));
  for (const { index, key, props, mode, amount, channel } of plan.tracks) {
    if (frame < props.start || frame >= props.start + props.duration) continue;
    operations[index].props[key] = sample(plan.operations[index].props[key], props, mode, amount, channel, frame);
  }
  return { ...plan, operations, frame, seconds: frame / plan.settings.fps };
}
