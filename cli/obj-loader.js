import { readFileSync } from 'node:fs';

// Both local browser hosts serve the same pinned Three.js module under ./three.js.
export function objLoaderSource() {
  return readFileSync(new URL(import.meta.resolve('three/addons/loaders/OBJLoader.js')), 'utf8')
    .replace("from 'three'", "from './three.js'");
}
