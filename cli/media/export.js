import { randomUUID } from 'node:crypto';
import { renameSync, rmSync } from 'node:fs';
import { check } from '../catalog.js';
import { frameRate, rational } from '../browser/time.js';
import { inspectMedia } from './inspect.js';

export function exportProfile(settings, count, caps, tools) {
  const { width, height, fps } = settings;
  check(!(width % 2 || height % 2), 'H.264 MP4 needs even width and height');
  const rate = frameRate(fps);
  check(rate.numerator <= 2147483647, 'Use an explicit fraction with a smaller numerator for MP4 export');
  const profile = { container: 'mp4', codec: 'h264', width, height, rate, frames: count,
    durationSeconds: rational(BigInt(count) * BigInt(rate.denominator), rate.numerator),
    quality: 'high', audio: 'omit', input: 'png' };
  tools.encoder.preflight(caps, profile);
  tools.muxer.preflight(caps, profile);
  return profile;
}

export function startExport(output, profile, tools) {
  const temp = output + '.' + randomUUID() + '.mp4';
  const encoder = tools.encoder.open(profile);
  let muxer;
  try { muxer = tools.muxer.open(encoder.stream, temp); }
  catch (error) { encoder.abort(); throw error; }
  const timeBase = rational(profile.rate.denominator, profile.rate.numerator);
  let count = 0;
  return {
    write(data) { return encoder.write({ data, timestamp: count++, timeBase }); },
    async finish() {
      await Promise.all([encoder.finish(), muxer.finished]);
      const { adapter, metadata: { video, audio } } = inspectMedia(temp, tools.probe);
      check(count === profile.frames && video.frameCount === count && !audio.length &&
        video.averageFrameRate?.numerator === profile.rate.numerator &&
        video.averageFrameRate?.denominator === profile.rate.denominator &&
        video.width === profile.width && video.height === profile.height && video.codec === profile.codec &&
        Math.abs(video.durationSeconds - count * timeBase.numerator / timeBase.denominator) < 0.0001,
        'Finalized MP4 does not match requested video format or timing');
      renameSync(temp, output);
      return { profile, encoder: tools.encoder.id, encoderSettings: encoder.settings,
        muxer: tools.muxer.id, adapter, video };
    },
    async abort() {
      await Promise.all([encoder.abort(), muxer.abort()]);
      await muxer.finished.catch(() => {});
      rmSync(temp, { force: true });
    }
  };
}
