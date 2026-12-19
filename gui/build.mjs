import { copyFileSync, cpSync, writeFileSync } from 'node:fs';
import { objLoaderSource } from '../cli/obj-loader.js';

const here = path => new URL(path, import.meta.url);
cpSync(here('src/'), here('dist/'), { recursive: true });
cpSync(here('../cli/browser/'), here('dist/runtime/'), { recursive: true });
copyFileSync(new URL(import.meta.resolve('three')), here('dist/runtime/three.js'));
writeFileSync(here('dist/runtime/OBJLoader.js'), objLoaderSource());
