function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export function rational(numerator, denominator = 1) {
  let n = BigInt(numerator), d = BigInt(denominator);
  if (d === 0n) throw new Error('A time rational needs a nonzero denominator');
  if (d < 0n) { n = -n; d = -d; }
  const divisor = gcd(n, d);
  n /= divisor;
  d /= divisor;
  const result = { numerator: Number(n), denominator: Number(d) };
  if (!Number.isSafeInteger(result.numerator) || !Number.isSafeInteger(result.denominator))
    throw new Error('Time rational is outside the supported integer range');
  return result;
}

export function decimalRational(value) {
  if (!Number.isFinite(value)) throw new Error('Expected a finite time value');
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(value));
  if (!match) throw new Error('Cannot represent time value ' + value + ' as a rational');
  const [, sign, whole, fraction = '', exponentText = '0'] = match;
  const exponent = Number(exponentText);
  let numerator = BigInt((whole + fraction).replace(/^0+(?=\d)/, '')) * (sign ? -1n : 1n);
  let scale = fraction.length - exponent;
  if (scale < 0) {
    numerator *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return rational(numerator, 10n ** BigInt(scale));
}

export function addRationals(left, right) {
  return rational(
    BigInt(left.numerator) * BigInt(right.denominator) + BigInt(right.numerator) * BigInt(left.denominator),
    BigInt(left.denominator) * BigInt(right.denominator)
  );
}

export function sourceTimeAtFrame(sourceInSeconds, startFrame, projectFrame, projectFrameRate) {
  const elapsed = rational(
    BigInt(projectFrame - startFrame) * BigInt(projectFrameRate.denominator),
    projectFrameRate.numerator
  );
  return addRationals(decimalRational(sourceInSeconds), elapsed);
}

export function frameRate(fps) {
  if (typeof fps === 'number') return decimalRational(fps);
  if (typeof fps !== 'string' || !/^\d{1,9}\/\d{1,9}$/.test(fps))
    throw new Error('Expected fps as a number or fraction such as 30000/1001');
  return rational(...fps.split('/'));
}

export function numericRate(fps) {
  if (typeof fps === 'number') return fps;
  const rate = frameRate(fps);
  return rate.numerator / rate.denominator;
}

export function videoSample({ startFrame, durationFrames, sourceInSeconds }, frame, fps) {
  const active = frame >= startFrame && frame < startFrame + durationFrames;
  const projectFrameRate = frameRate(fps);
  return {
    projectFrame: frame, projectFrameRate, active,
    sourceTimeSeconds: active ? sourceTimeAtFrame(sourceInSeconds, startFrame, frame, projectFrameRate) : null
  };
}

// Sample child timelines from the time actually displayed by their parent.
// A preserved clock holds its last whole sample until the next child frame.
export function compositionClocks(plan, frame) {
  const clocks = new Map();
  const root = { settings: plan.settings, frame, seconds: frame / numericRate(plan.settings.fps), active: true };
  clocks.set(undefined, root);
  for (const { id, parentId, settings } of plan.scopes ?? []) {
    const parent = clocks.get(parentId);
    const rate = numericRate(settings.fps);
    const exact = parent.seconds * rate;
    const position = Math.abs(exact - Math.round(exact)) < 1e-8 ? Math.round(exact) : exact;
    const local = settings.preserveFrameRateWhenNested ? Math.floor(position) : position;
    const size = settings.preserveResolutionWhenNested ? settings : { ...settings,
      width: parent.settings.width, height: parent.settings.height, pixelAspectRatio: parent.settings.pixelAspectRatio };
    clocks.set(id, { frame: local, seconds: local / rate, settings: size,
      active: parent.active && position < settings.frames });
  }
  return clocks;
}

export function scopedVideoSample(props, clock) {
  const sample = videoSample(props, Math.floor(clock.frame), clock.settings.fps);
  if (!clock.active) return { ...sample, active: false, sourceTimeSeconds: null };
  if (sample.active && !Number.isInteger(clock.frame)) {
    sample.sourceTimeSeconds = addRationals(decimalRational(props.sourceInSeconds),
      rational(Math.round((clock.frame - props.startFrame) * 1e9 / numericRate(clock.settings.fps)), 1e9));
  }
  return sample;
}
