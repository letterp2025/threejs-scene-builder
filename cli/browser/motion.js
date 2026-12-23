import { numericRate, compositionClocks, scopedVideoSample } from './time.js';

// The Library and CLI use the same numeric target requirements.
export function targetIssue(motion, target) {
  const missing = motion.tracks.filter(({ key }) => target.properties[key]?.type !== 'number');
  if (!missing.length) return '';
  return target.id + ' lacks the required numeric controls (' + missing.map(t => t.key).join(', ') + ').' +
    (motion.targetHint ? ' ' + motion.targetHint : '');
}

// Hash the absolute sample index, never the state of the previous render.
function random(seed, step, channel) {
  let x = seed ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function ease(progress, easing) {
  if (easing === 'ease-in') return progress ** 2;
  if (easing === 'ease-out') return 1 - (1 - progress) ** 2;
  if (easing === 'ease-in-out') return progress < .5 ? 2 * progress ** 2 : 1 - 2 * (1 - progress) ** 2;
  return progress;
}

export function absolute(mode) {
  return mode === 'envelope' || mode === 'reveal' || mode === 'transition';
}

export function editOffset(duration, alignment) {
  if (alignment === 'start') return 0;
  if (alignment === 'center') return Math.floor(duration / 2);
  if (alignment === 'end') return duration;
  throw new Error('Alignment must be start, center or end');
}

export function ownership(mode, props, frames) {
  if (absolute(mode)) return { start: 0, end: frames };
  return { start: props.start, end: mode === 'linear-hold' ? frames : props.start + props.duration };
}

export function sample(base, props, mode, amount, channel, frame) {
  const t = frame - props.start;
  if (mode === 'transition') {
    if (t < 0) return 0;
    if (t >= props.duration - 1) return 1;
    return ease(t / (props.duration - 1), props.easing);
  }
  if (absolute(mode)) {
    const peak = mode === 'reveal' ? 1 : base;
    const exitTime = t - props.duration - props.hold;
    if (props.exit && exitTime >= 0)
      return peak * (1 - ease(Math.min(1, exitTime / (props.exit - 1)), props.easing));
    const progress = ease(Math.max(0, Math.min(1, t / (props.duration - 1))), props.easing);
    return peak * (props.phase === 'exit' ? 1 - progress : progress);
  }
  const strength = props[amount];
  // A progress of exactly 1 gives the same endpoint that validation checked.
  if (mode === 'linear' || mode === 'linear-hold') {
    const progress = Math.min(t, props.duration - 1);
    return base + strength * (progress / Math.max(1, props.duration - 1));
  }
  const r = random(props.seed, Math.floor(t / props.interval), channel);
  if (mode === 'random-offset') return base + Math.round((2 * r - 1) * strength);
  if (mode === 'random-scale') return base - base * strength * r;
  throw new Error('Unsupported track ' + mode);
}

// Start from the same static values even when scrubbing backwards or skipping frames.
export function atFrame(plan, frame) {
  const clocks = compositionClocks(plan, frame);
  const operations = plan.operations.map(op => ({ ...op, props: { ...op.props } }));
  for (const { index, key, props, mode, amount, channel } of plan.tracks) {
    const clock = clocks.get(operations[index].scope);
    const { start, end } = ownership(mode, props, clock.settings.frames);
    if (clock.frame < start || clock.frame >= end) continue;
    operations[index].props[key] = sample(plan.operations[index].props[key], props, mode, amount, channel, clock.frame);
    if (mode === 'reveal') operations[index].revealStyle = props;
  }
  for (const op of operations) if (op.implementation === 'videoSource')
    op.sample = scopedVideoSample(op.props, clocks.get(op.scope));
  return { ...plan, operations, frame, seconds: frame / numericRate(plan.settings.fps) };
}
