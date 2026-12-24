import { spawn, spawnSync } from 'node:child_process';

function probe(file, args, maxBuffer = 16 << 20) {
  const executable = process.env.THREEJS_FFPROBE || 'ffprobe';
  const result = spawnSync(executable, [
    '-v', 'error', '-protocol_whitelist', 'file', ...args, '-of', 'json', file
  ], { encoding: 'utf8', windowsHide: true, maxBuffer, timeout: 120000 });
  if (result.error) {
    const detail = result.error.code === 'ENOENT'
      ? 'ffprobe was not found. Install FFmpeg or set THREEJS_FFPROBE to its executable path.'
      : result.error.message;
    throw new Error('Cannot inspect media: ' + detail);
  }
  if (result.status !== 0 || result.stderr.trim())
    throw new Error('ffprobe could not inspect the media: ' + (result.stderr.trim() || 'exit ' + result.status));
  let data;
  try { data = JSON.parse(result.stdout); }
  catch (error) { throw new Error('ffprobe returned invalid JSON: ' + error.message); }
  return data;
}

function probeAsync(file, args, maxBuffer = 16 << 20) {
  const executable = process.env.THREEJS_FFPROBE || 'ffprobe';
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['-v', 'error', '-protocol_whitelist', 'file', ...args, '-of', 'json', file],
      { windowsHide: true });
    const chunks = [];
    let length = 0;
    let detail = '';
    let settled = false;
    const timer = setTimeout(() => finish(new Error('Cannot inspect media: ffprobe timed out')), 120000);
    function finish(error, data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        child.kill();
        reject(error);
      } else resolve(data);
    }
    child.stdout.on('data', chunk => {
      length += chunk.length;
      if (length > maxBuffer) return finish(new Error('Cannot inspect media: ffprobe output exceeded limit'));
      chunks.push(chunk);
    });
    child.stderr.on('data', chunk => { detail = (detail + chunk).slice(-4096); });
    child.once('error', error => finish(new Error('Cannot inspect media: ' +
      (error.code === 'ENOENT' ? 'ffprobe was not found. Install FFmpeg or set THREEJS_FFPROBE to its executable path.' : error.message))));
    child.once('close', code => {
      if (settled) return;
      if (code !== 0 || detail.trim()) return finish(new Error('Cannot inspect media: ffprobe could not inspect the media: ' +
        (detail.trim() || 'exit ' + code)));
      try { finish(null, JSON.parse(Buffer.concat(chunks, length).toString('utf8'))); }
      catch (error) { finish(new Error('Cannot inspect media: ffprobe returned invalid JSON: ' + error.message)); }
    });
  });
}

export const ffprobeAdapter = {
  id: 'ffprobe',
  async index(file, stream) {
    const { frames } = await probeAsync(file, ['-select_streams', String(stream), '-show_frames',
      '-show_entries', 'frame=best_effort_timestamp,duration,pkt_duration,width,height'], 128 << 20);
    return frames?.map(f => ({
      pts: f.best_effort_timestamp, duration: f.duration ?? f.pkt_duration,
      width: f.width, height: f.height
    })) ?? [];
  },
  inspect(file) {
    const data = probe(file, ['-show_program_version', '-show_format', '-show_streams']);
    return {
      version: data.program_version?.version ?? 'unknown',
      metadata: normalize(data)
    };
  }
};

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

export function normalize(data) {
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
      durationTicks: integer(video.duration_ts),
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
