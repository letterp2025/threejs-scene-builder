import * as THREE from './three.js';
import { createNoiseGrainPlane } from './grain.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
  throw new Error(gl.getProgramInfoLog(program) + gl.getShaderInfoLog(vertex) + gl.getShaderInfoLog(fragment));
};
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 1.45, 5);
camera.lookAt(0, 0, 0);
const loader = new THREE.TextureLoader();
const layers = new Map();

async function makeLayer(op, settings) {
  const p = op.props;
  switch (op.implementation) {
    case 'grain':
      return createNoiseGrainPlane(THREE, { ...settings, ...p });
    case 'image': {
      const texture = await loader.loadAsync(op.asset).catch(() => { throw new Error('Cannot decode ' + p.file); });
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }
    case 'box':
      return new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    default:
      throw new Error('Missing layer ' + op.implementation);
  }
}

export const canvas = renderer.domElement;

// Reuse GPU resources across frames, but never across graph revisions.
export function resetLayers() {
  for (const obj of layers.values()) {
    if (obj.isTexture) obj.dispose();
    else {
      obj.geometry.dispose();
      obj.material.uniforms?.uNoiseTexture?.value.dispose();
      obj.material.dispose();
    }
  }
  layers.clear();
}

export async function draw(plan) {
  const { width, height } = plan.settings;
  if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
    renderer.setSize(width, height, false);
  }
  const gl = renderer.getContext();
  if (gl.isContextLost() || gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height)
    throw new Error('WebGL could not allocate the requested frame');
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xfff4eb, 3);
  key.position.set(3, 5, 4);
  scene.add(key, new THREE.HemisphereLight(0xf1f6ff, 0x82718a, 1.25));
  const ops = new Map(plan.operations.map(n => [n.id, n]));
  for (let op = ops.get(plan.output); op; op = ops.get(op.background)) {
    if (!layers.has(op.id)) layers.set(op.id, await makeLayer(op, plan.settings));
    const obj = layers.get(op.id);
    const p = op.props;
    if (obj.isTexture) {
      scene.background = obj;
      continue;
    }
    if (op.implementation === 'grain') {
      const u = obj.material.uniforms;
      u.uOpacity.value = p.opacity;
      u.uThreshold.value = p.threshold;
      u.uOffset.value.set(p.offsetX / width, p.offsetY / height);
    } else {
      obj.scale.setScalar(p.size);
      obj.position.x = p.x;
      obj.rotation.y = THREE.MathUtils.degToRad(p.rotation);
      obj.material.color.set(p.color);
    }
    scene.add(obj);
  }
  renderer.render(scene, camera);
}

export async function render(plan) {
  await draw(plan);
  const png = renderer.domElement.toDataURL('image/png');
  if (!png.startsWith('data:image/png;')) throw new Error('PNG capture failed');
  return png.split(',')[1];
}
