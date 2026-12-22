import { spawnSync } from 'node:child_process';

export const ffprobeAdapter = {
  id: 'ffprobe',
  inspect(file) {
    const executable = process.env.THREEJS_FFPROBE || 'ffprobe';
    const result = spawnSync(executable, [
      '-v', 'error', '-show_program_version', '-show_format', '-show_streams', '-of', 'json', file
    ], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
    if (result.error) {
      const detail = result.error.code === 'ENOENT'
        ? 'ffprobe was not found. Install FFmpeg or set THREEJS_FFPROBE to its executable path.'
        : result.error.message;
      throw new Error('Cannot inspect media: ' + detail);
    }
    if (result.status !== 0)
      throw new Error('ffprobe could not inspect the media: ' + (result.stderr.trim() || 'exit ' + result.status));
    let data;
    try { data = JSON.parse(result.stdout); }
    catch (error) { throw new Error('ffprobe returned invalid JSON: ' + error.message); }
    return {
      version: data.program_version?.version ?? 'unknown',
      data
    };
  }
};
