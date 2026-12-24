import { createInterface } from 'node:readline';
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { build, upgrade } from '../graph.js';
import { prepareMedia } from './runtime.js';

// One stdin lifetime per editor graph revision. Only frame indices travel upstream.
let media;
const lines = createInterface({ input: process.stdin });
try {
  const file = resolve(process.argv[2]);
  const graph = upgrade(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
  media = await prepareMedia(build(graph, dirname(file), 0, true), graph);
  for await (const line of lines) {
    const pictures = await media.frames(Number(line));
    const audioOmitted = media.diagnostics.sources.filter(s => s.audioOmitted).map(s => s.id);
    console.log(JSON.stringify({ pictures, audioOmitted }));
  }
} catch (error) {
  console.log(JSON.stringify({ error: error.message }));
  lines.close();
  process.stdin.destroy();
} finally {
  await media?.close();
}
