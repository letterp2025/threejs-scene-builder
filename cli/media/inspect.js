import { realpathSync, statSync } from 'node:fs';
import { ffprobeAdapter } from './adapters/ffprobe.js';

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
    metadata: result.metadata
  };
}
