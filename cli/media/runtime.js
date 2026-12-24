import { statSync } from 'node:fs';
import { check, definition } from '../catalog.js';
import { videoSample, compositionClocks, scopedVideoSample } from '../browser/time.js';
import { inspectMedia } from './inspect.js';
import { ffprobeAdapter } from './adapters/ffprobe.js';
import * as ffmpeg from './adapters/ffmpeg.js';

export function adapters(config = {}) {
  const select = (name, fallback) => {
    if (config[name]) return config[name];
    const key = 'THREEJS_' + name.toUpperCase();
    check(!process.env[key] || process.env[key] === fallback.id, key + ' supports ' + fallback.id);
    return fallback;
  };
  return {
    probe: select('probe', ffprobeAdapter), decoder: select('decoder', ffmpeg.decoder),
    encoder: select('encoder', ffmpeg.encoder), muxer: select('muxer', ffmpeg.muxer),
    capabilities: config.capabilities ?? ffmpeg.capabilities
  };
}

// Compare seconds to integer presentation ticks without a floating-point boundary.
function reached(time, ticks, base) {
  return BigInt(time.numerator) * BigInt(base.denominator) >=
    BigInt(ticks) * BigInt(base.numerator) * BigInt(time.denominator);
}

async function indexSource(file, tools, caps) {
  const { metadata, adapter } = inspectMedia(file, tools.probe);
  const v = metadata.video;
  check(v.codec === 'h264' && metadata.container?.split(',').includes('mp4') && /\.mp4$/i.test(file),
    'Use H.264 video in an MP4 file. Found ' + v.codec + ' in ' + metadata.container);
  check(caps.decoders.includes(v.codec), 'H.264 decoder unavailable');
  check(v.width > 0 && v.height > 0 && v.width <= 8192 && v.height <= 8192 &&
    v.rotationDegrees % 90 === 0 && v.timeBase?.numerator > 0, 'Unsupported video dimensions, rotation or time base');
  check(!['smpte2084','arib-std-b67'].includes(v.colorTransfer), 'Convert HDR footage to SDR first');
  const entries = await tools.probe.index(file, v.streamIndex);
  check(entries.length, 'No video pictures');
  const origin = entries[0].pts;
  const times = entries.map(({ pts, width, height }, i) => {
    check(width === v.width && height === v.height, 'Variable resolution is unsupported');
    check(Number.isSafeInteger(pts) && (!i || pts > entries[i-1].pts), 'Invalid presentation timestamp at picture ' + i);
    return pts - origin;
  });
  const end = v.durationTicks ?? times.at(-1) + entries.at(-1).duration;
  check(Number.isSafeInteger(end) && end > times.at(-1), 'Unknown final picture duration');
  function locate(time) {
    check(!reached(time, end, v.timeBase), 'Requested source range extends beyond the last video picture');
    let low = 0, high = times.length;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      if (reached(time, times[mid], v.timeBase)) low = mid;
      else high = mid;
    }
    return { index: low, pts: times[low] + origin };
  }
  return { locate, video: v, info: { file, modifiedMs: statSync(file).mtimeMs, adapter, metadata,
    firstPts: origin, endPts: origin + end, pictures: times.length, audioOmitted: metadata.audio.length > 0 } };
}

function videoInputs(plan, graph, singleFrame = undefined) {
  const ops = new Map(plan.operations.map(op => [op.id, op]));
  const sources = new Set();
  const seen = new Set();
  const clocks = singleFrame === undefined ? null : compositionClocks(plan, singleFrame);
  function visit(id) {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const op = ops.get(id);
    if (op.implementation === 'videoSource') {
      if (singleFrame === undefined || op.sample?.active) sources.add(op);
      return;
    }
    if (op.implementation === 'composition') {
      if (!clocks || clocks.get(op.id)?.active) visit(op.source);
      return;
    }
    if (op.implementation === 'transition') {
      if (singleFrame === undefined || op.props.progress < 1) visit(op.from);
      if (singleFrame === undefined || op.props.progress > 0) visit(op.to);
      return;
    }
    for (const key of Object.keys(definition(op.ref).inputs)) visit(op[key]);
  }
  visit(plan.output);
  for (const clip of graph.timeline) {
    if (clip.ref !== 'ANM-transition' || !seen.has(clip.target)) continue;
    if (singleFrame !== undefined) continue;
    const { start, duration } = clip.props;
    const transition = ops.get(clip.target);
    for (const side of ['from', 'to']) {
      let op = ops.get(transition[side]);
      while (op?.source && op.implementation !== 'composition') op = ops.get(op.source);
      if (op?.implementation !== 'videoSource') continue;
      const first = duration === 1 && side === 'from' ? start - 1 : start;
      if (first < 0) continue;
      const last = duration === 1 ? first : start + duration - 1;
      check(op.props.startFrame <= first && op.props.startFrame + op.props.durationFrames > last,
        clip.id + ' requires ' + op.id + ' on frames ' + first + ' through ' + last);
    }
  }
  return [...sources];
}

async function mapConcurrent(items, limit, operation) {
  const results = new Array(items.length);
  let next = 0;
  let failure;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!failure) {
      const index = next++;
      if (index >= items.length) return;
      try { results[index] = await operation(items[index]); }
      catch (error) { failure ??= error; return; }
    }
  }));
  if (failure) throw failure;
  return results;
}

export async function prepareMedia(plan, graph, tools = adapters(), capabilities, options = {}) {
  const pictureFormat = options.pictureFormat ?? 'base64';
  check(pictureFormat === 'base64' || pictureFormat === 'rgba8', 'Unsupported picture format ' + pictureFormat);
  const singleFrame = options.singleFrame;
  const inputs = videoInputs(plan, graph, singleFrame);
  let caps = capabilities;
  if (!caps && inputs.length) {
    try { caps = tools.capabilities(); }
    catch (error) { throw new Error(inputs[0].id + ' (' + inputs[0].props.file + '). ' + error.message); }
  }
  const uniqueInputs = [...new Map(inputs.map(op => [op.asset, op])).values()];
  const indexed = new Map(await mapConcurrent(uniqueInputs, 4, async op => {
    const label = op.id + ' (' + op.props.file + ')';
    try { return [op.asset, await indexSource(op.asset, tools, caps)]; }
    catch (e) { throw new Error(label + '. ' + e.message); }
  }));
  const sources = inputs.map(op => {
    const label = op.id + ' (' + op.props.file + ')';
    try {
      const source = indexed.get(op.asset);
      const fps = plan.scopes?.find(scope => scope.id === op.scope)?.settings.fps ?? plan.settings.fps;
      if (singleFrame === undefined) {
        const last = op.props.startFrame + op.props.durationFrames - 1;
        source.locate(videoSample(op.props, last, fps).sourceTimeSeconds);
      } else {
        const clock = compositionClocks(plan, singleFrame).get(op.scope);
        const sample = scopedVideoSample(op.props, clock);
        if (sample.sourceTimeSeconds) source.locate(sample.sourceTimeSeconds);
      }
      let decoder;
      return {
        id: op.id, info: { id: op.id, ...source.info },
        async read(frame) {
          try {
            const time = scopedVideoSample(op.props, compositionClocks(plan, frame).get(op.scope)).sourceTimeSeconds;
            if (!time) {
              await decoder?.close();
              decoder = null;
              return null;
            }
            const { index, pts } = source.locate(time);
            decoder ??= tools.decoder.open(op.asset, source.video);
            const picture = await decoder.read(index, pts);
            check(picture.pts === pts && picture.data.length === picture.stride * picture.height,
              'Decoder returned the wrong picture or byte count');
            // Keep a private copy until the browser consumes it. Decoder storage can be reused on the next read.
            const bytes = Buffer.from(picture.data);
            return { ...picture, data: pictureFormat === 'rgba8' ? bytes : bytes.toString('base64') };
          } catch (e) { throw new Error(label + ' at project frame ' + frame + '. ' + e.message); }
        },
        close: () => decoder?.close()
      };
    } catch (e) { throw new Error(label + '. ' + e.message); }
  });
  return {
    diagnostics: { decoder: inputs.length ? tools.decoder.id : null, capabilities: caps,
      frame: { pixelFormat: 'rgba8', layout: 'top-down', colorSpace: 'srgb', bytesPerPixel: 4 },
      sampling: definition('NODE-video-source').sampling, sources: sources.map(s => s.info) },
    async frames(frame) {
      check(Number.isInteger(frame) && frame >= 0 && frame < plan.settings.frames, 'Frame outside project');
      const pictures = {};
      for (const source of sources) pictures[source.id] = await source.read(frame);
      return pictures;
    },
    close: () => Promise.all(sources.map(s => s.close()))
  };
}
