import { spawn, spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

const executable = () => process.env.THREEJS_FFMPEG || 'ffmpeg';

function query(flag) {
  const run = spawnSync(executable(), ['-hide_banner', flag], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
  if (run.error || run.status !== 0)
    throw new Error('Cannot run FFmpeg. Install it or set THREEJS_FFMPEG. ' + (run.error?.message || run.stderr));
  return run.stdout;
}

export function capabilities() {
  const names = (flag, pattern) => [...query(flag).matchAll(pattern)].map(m => m[1]);
  return {
    id: 'ffmpeg', version: query('-version').split(/\r?\n/)[0],
    decoders: names('-decoders', /^ V..... (\S+)/gm),
    encoders: names('-encoders', /^ V..... (\S+)/gm),
    muxers: names('-muxers', /^\s*E\s+(\S+)/gm),
    hardwareApis: query('-hwaccels').trim().split(/\r?\n/).slice(1),
    hardwarePolicy: 'Build capabilities only. Software decoding and encoding selected.'
  };
}

function start(stage, args) {
  const child = spawn(executable(), ['-nostdin', '-v', 'error', '-xerror', ...args], { windowsHide: true });
  let detail = '';
  child.stderr.on('data', chunk => { detail = (detail + chunk).slice(-4096); });
  child.stdin.on('error', e => { detail ||= e.message; });
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() :
      reject(new Error(stage + ' failed. ' + (detail || 'exit ' + code))));
  });
  // A child can exit before its consumer awaits completion.
  done.catch(() => {});
  return { child, done };
}

async function writeWithBackpressure(stream, data) {
  let resolveWrite;
  let rejectWrite;
  const writeDone = new Promise((resolve, reject) => {
    resolveWrite = resolve;
    rejectWrite = reject;
  });
  let canContinue;
  try {
    canContinue = stream.write(data, error => error ? rejectWrite(error) : resolveWrite());
  } catch (error) { throw error; }

  let backpressureMilliseconds = 0;
  let backpressureDone = Promise.resolve();
  if (!canContinue) {
    const started = performance.now();
    backpressureDone = new Promise((resolve, reject) => {
      const cleanup = () => {
        stream.off('drain', onDrain);
        stream.off('error', onError);
        stream.off('close', onClose);
      };
      const onDrain = () => { cleanup(); resolve(); };
      const onError = error => { cleanup(); reject(error); };
      const onClose = () => { cleanup(); reject(new Error('FFmpeg input closed before backpressure cleared')); };
      stream.once('drain', onDrain);
      stream.once('error', onError);
      stream.once('close', onClose);
    });
    backpressureDone = backpressureDone.then(() => { backpressureMilliseconds = performance.now() - started; });
  }
  await Promise.all([writeDone, backpressureDone]);
  return { backpressured: !canContinue, backpressureMilliseconds };
}

async function* rawFrames(file, stream, first, bytes) {
  const args = ['-protocol_whitelist', 'file', '-i', file, '-map', '0:' + stream,
    '-vf', 'trim=start_frame=' + first, '-fps_mode', 'passthrough',
    '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1'];
  const { child, done } = start('Video decode', args);
  try {
    let frame = Buffer.allocUnsafe(bytes), offset = 0;
    for await (const chunk of child.stdout) {
      let cursor = 0;
      while (cursor < chunk.length) {
        const count = chunk.copy(frame, offset, cursor, cursor + bytes - offset);
        offset += count;
        cursor += count;
        if (offset === bytes) {
          yield frame;
          frame = Buffer.allocUnsafe(bytes);
          offset = 0;
        }
      }
    }
    await done;
    if (offset) throw new Error('Incomplete decoded picture');
  } finally {
    child.kill();
    await done.catch(() => {});
  }
}

export const decoder = {
  id: 'ffmpeg-rgba',
  open(file, video) {
    const swap = Math.abs(video.rotationDegrees % 180) === 90;
    const width = swap ? video.height : video.width;
    const height = swap ? video.width : video.height;
    let frames, previous, current = -1;
    return {
      async read(index, pts) {
        // Seek by presentation ordinal to avoid rounding timestamps at GOP boundaries.
        if (!frames || index < current) {
          await frames?.return();
          frames = rawFrames(file, video.streamIndex, index, width * height * 4);
          current = index - 1;
        }
        while (current < index) {
          const { value, done } = await frames.next();
          if (done) throw new Error('Missing decoded picture ' + index);
          previous = value;
          current++;
        }
        return { pts, timeBase: video.timeBase, width, height, stride: width * 4,
          layout: 'top-down', pixelFormat: 'rgba8', colorSpace: 'srgb', data: previous };
      },
      async close() {
        await frames?.return();
        frames = previous = null;
      }
    };
  }
};

const ratio = rate => rate.numerator + '/' + rate.denominator;

export const encoder = {
  id: 'ffmpeg-libx264',
  preflight(caps) {
    if (!caps.encoders.includes('libx264') || !caps.decoders.includes('png'))
      throw new Error('H.264 export requires libx264 and PNG support in FFmpeg');
  },
  open(profile) {
    const { child, done } = start('H.264 encode', [
      '-f', 'image2pipe', '-framerate', ratio(profile.rate), '-c:v', 'png', '-i', 'pipe:0',
      '-an', '-c:v', 'libx264', '-threads', '4', '-crf', '18',
      '-pix_fmt', 'yuv420p', '-bf', '0', '-f', 'h264', 'pipe:1'
    ]);
    let next = 0;
    return {
      settings: { crf: 18, pixelFormat: 'yuv420p', threads: 4, bFrames: 0 },
      stream: { codec: 'h264', format: 'annex-b', rate: profile.rate, packets: child.stdout },
      async write({ timestamp, timeBase, data }) {
        // The pipe carries a CFR sequence. Only contiguous timestamps can be represented.
        if (timestamp !== next++ || timeBase.numerator !== profile.rate.denominator ||
            timeBase.denominator !== profile.rate.numerator) throw new Error('Invalid encoder timestamp');
        if (child.stdin.destroyed) {
          await done;
          throw new Error('Encoder closed before frame ' + timestamp);
        }
        try { return await writeWithBackpressure(child.stdin, data); }
        catch (error) { throw new Error('H.264 encode failed. ' + error.message); }
      },
      finish() { child.stdin.end(); return done; },
      abort() { child.kill(); return done.catch(() => {}); }
    };
  }
};

export const muxer = {
  id: 'ffmpeg-mp4',
  preflight(caps) {
    if (!caps.muxers.includes('mp4')) throw new Error('MP4 muxer unavailable in FFmpeg');
  },
  open(stream, file) {
    if (stream.codec !== 'h264' || stream.format !== 'annex-b') throw new Error('MP4 needs an H.264 Annex B stream');
    const { numerator, denominator } = stream.rate;
    // One packet per picture, without B frames. Avoid demuxer clock rounding.
    const timing = 'setts=pts=N*' + denominator + ':dts=N*' + denominator +
      ':duration=' + denominator + ':time_base=1/' + numerator;
    const { child, done } = start('MP4 mux', [
      '-fflags', '+genpts', '-framerate', ratio(stream.rate), '-f', 'h264', '-i', 'pipe:0',
      '-c:v', 'copy', '-video_track_timescale', String(numerator), '-bsf:v', timing,
      '-movflags', '+faststart', '-f', 'mp4', file
    ]);
    const finished = Promise.all([done, pipeline(stream.packets, child.stdin)]);
    finished.catch(() => {});
    return { finished, abort() { child.kill(); return done.catch(() => {}); } };
  }
};
