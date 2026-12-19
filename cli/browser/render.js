import * as THREE from './three.js';
import { createNoiseGrainPlane } from './grain.js';
import { composite, noiseMask } from './composite.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
  throw new Error(gl.getProgramInfoLog(program) + gl.getShaderInfoLog(vertex) + gl.getShaderInfoLog(fragment));
};
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 1.45, 5);
camera.lookAt(0, 0, 0);
const loader = new THREE.TextureLoader();
const layers = new Map();
const targets = new Map();

async function makeLayer(op, settings) {
  const p = op.props;
  switch (op.implementation) {
    case 'noiseMask':
      return noiseMask(p);
    case 'composite':
      return composite(op);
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
  for (const target of targets.values()) target.dispose();
  targets.clear();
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
  const ops = new Map(plan.operations.map(n => [n.id, n]));
  // Load only reachable layers. Once loaded, draw synchronously through PNG capture.
  const pending = [plan.output];
  while (pending.length) {
    const id = pending.pop();
    if (!id || layers.has(id)) continue;
    const op = ops.get(id);
    layers.set(id, await makeLayer(op, plan.settings));
    pending.push(op.background, op.foreground, op.mask);
  }

  const rendered = new Set();
  function texture(id) {
    if (!id) return null;
    let target = targets.get(id);
    // The mask has no time-dependent tracks. Edits invalidate targets in resetLayers.
    if (target && (rendered.has(id) || ops.get(id).implementation === 'noiseMask')) return target.texture;
    if (!target) {
      target = new THREE.WebGLRenderTarget(width, height, {
        colorSpace: THREE.SRGBColorSpace, depthBuffer: ops.get(id).implementation === 'box'
      });
      targets.set(id, target);
    }
    paint(id, target);
    rendered.add(id);
    return target.texture;
  }

  function paint(id, destination) {
    const scene = new THREE.Scene();
    let op = ops.get(id);
    if (op.implementation === 'box') {
      const key = new THREE.DirectionalLight(0xfff4eb, 3);
      key.position.set(3, 5, 4);
      scene.add(key, new THREE.HemisphereLight(0xf1f6ff, 0x82718a, 1.25));
    }
    // Keep consecutive 3D objects in one depth pass. A composite starts separate passes.
    while (op?.implementation === 'box') {
      const obj = layers.get(op.id);
      const p = op.props;
      obj.scale.setScalar(p.size);
      obj.position.x = p.x;
      obj.rotation.y = THREE.MathUtils.degToRad(p.rotation);
      obj.material.color.set(p.color);
      scene.add(obj);
      op = ops.get(op.background);
    }
    const obj = layers.get(op?.id);
    const p = op?.props;
    if (op?.implementation === 'grain') {
      const u = obj.material.uniforms;
      u.uOpacity.value = p.opacity;
      u.uThreshold.value = p.threshold;
      u.uOffset.value.set(p.offsetX / width, p.offsetY / height);
    } else if (op?.implementation === 'composite') {
      const u = obj.material.uniforms;
      u.uBackground.value = texture(op.background);
      u.uForeground.value = texture(op.foreground);
      u.uMask.value = texture(op.mask);
      u.uOpacity.value = p.opacity;
    }
    if (obj?.isTexture) scene.background = obj;
    else if (obj) scene.add(obj);
    renderer.setRenderTarget(destination);
    renderer.render(scene, camera);
  }
  paint(plan.output, null);
}

export async function render(plan) {
  await draw(plan);
  const png = renderer.domElement.toDataURL('image/png');
  if (!png.startsWith('data:image/png;')) throw new Error('PNG capture failed');
  return png.split(',')[1];
}
