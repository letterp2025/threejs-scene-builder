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
