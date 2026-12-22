import { realpathSync, statSync } from 'node:fs';
import { ffprobeAdapter } from './adapters/ffprobe.js';

function seconds(value) {
  const number = Number(value);
  return value != null && Number.isFinite(number) ? number : null;
}

function integer(value) {
  const number = Number(value);
  return value != null && Number.isSafeInteger(number) ? number : null;
}

function fraction(value) {
  const match = /^(\d+)\/(\d+)$/.exec(String(value ?? ''));
  if (!match) return null;
  const numerator = Number(match[1]), denominator = Number(match[2]);
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) return null;
  return { numerator, denominator };
}

function rotation(stream) {
  const sideData = stream.side_data_list?.find(item => Number.isFinite(Number(item.rotation)));
  const value = sideData?.rotation ?? stream.tags?.rotate;
  return value == null || !Number.isFinite(Number(value)) ? 0 : Number(value);
}

function normalize(raw) {
  const data = raw.data ?? raw;
  const video = data.streams?.find(stream => stream.codec_type === 'video');
  if (!video) throw new Error('The selected media has no video stream');
  const format = data.format ?? {};
  return {
    container: format.format_name ?? null,
    durationSeconds: seconds(format.duration),
    sizeBytes: integer(format.size),
    bitRate: integer(format.bit_rate),
    video: {
      streamIndex: integer(video.index),
      codec: video.codec_name ?? null,
      profile: video.profile ?? null,
      width: integer(video.width),
      height: integer(video.height),
      pixelFormat: video.pix_fmt ?? null,
      averageFrameRate: fraction(video.avg_frame_rate),
      nominalFrameRate: fraction(video.r_frame_rate),
      timeBase: fraction(video.time_base),
      startSeconds: seconds(video.start_time),
      durationSeconds: seconds(video.duration),
      frameCount: integer(video.nb_frames),
      rotationDegrees: rotation(video),
      colorRange: video.color_range ?? null,
      colorSpace: video.color_space ?? null,
      colorPrimaries: video.color_primaries ?? null,
      colorTransfer: video.color_transfer ?? null
    },
    audio: (data.streams ?? []).filter(stream => stream.codec_type === 'audio').map(stream => ({
      streamIndex: integer(stream.index),
      codec: stream.codec_name ?? null,
      sampleRate: integer(stream.sample_rate),
      channels: integer(stream.channels),
      channelLayout: stream.channel_layout ?? null,
      startSeconds: seconds(stream.start_time),
      durationSeconds: seconds(stream.duration)
    }))
  };
}

export function inspectMedia(file, adapter = ffprobeAdapter) {
  let path;
  try {
    path = realpathSync(file);
    if (!statSync(path).isFile()) throw new Error('Not a regular file');
  } catch (error) {
    throw new Error('Media file ' + file + ' unavailable. ' + error.message);
  }
  const result = adapter.inspect(path);
  return {
    file: path,
    adapter: { id: adapter.id, version: result.version ?? 'unknown' },
    metadata: normalize(result)
  };
}
