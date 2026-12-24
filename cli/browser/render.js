import * as THREE from './three.js';
import { createNoiseGrainPlane } from './grain.js';
import { compositionClocks } from './time.js';
import { composite, noiseMask, plate } from './composite.js';
import { graphic, gaussian, imageLayer, sampleLayer, updateTransform } from './filters.js';
import { overlay } from './overlays.js';
import { meshLayer } from './mesh.js';
import { transition } from './transition.js';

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

function updateVideo(layer, op, picture) {
  if (op.sample.active && !picture) throw new Error('Missing video frame for ' + op.id);
  if (picture && (picture.pixelFormat !== 'rgba8' || picture.stride !== picture.width * 4 ||
      picture.layout !== 'top-down' || picture.colorSpace !== 'srgb'))
    throw new Error('Unsupported frame layout for ' + op.id);
  const slot = layer.material.uniforms.imageTexture;
  const width = picture?.width ?? 1, height = picture?.height ?? 1;
  if (slot.value.image.width !== width || slot.value.image.height !== height) {
    slot.value.dispose();
    slot.value = new THREE.DataTexture(null, width, height);
  }
  const texture = slot.value;
  texture.flipY = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (!picture) texture.image.data = new Uint8Array(4);
  else if (picture.data instanceof ArrayBuffer) {
    if (picture.data.byteLength !== picture.stride * picture.height)
      throw new Error('Invalid raw frame byte count for ' + op.id);
    texture.image.data = new Uint8Array(picture.data);
  } else if (picture.data instanceof Uint8Array) {
    if (picture.data.byteLength !== picture.stride * picture.height)
      throw new Error('Invalid raw frame byte count for ' + op.id);
    texture.image.data = picture.data;
  } else texture.image.data = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(picture.data) : Uint8Array.from(atob(picture.data), c => c.charCodeAt(0));
  texture.needsUpdate = true;
}

async function makeLayer(op, settings, ops) {
  const p = op.props;
  switch (op.implementation) {
    case 'composition':
      return plate({ source: { value: null }, scaleUV: { value: new THREE.Vector2() }, uActive: { value: false } }, /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D source;
        uniform vec2 scaleUV;
        uniform bool uActive;
        ${sampleLayer}
        void main() {
          vec2 uv = (vUv - .5) * scaleUV + .5;
          gl_FragColor = vec4(0.);
          if (uActive && all(greaterThanEqual(uv, vec2(0.))) && all(lessThanEqual(uv, vec2(1.))))
            gl_FragColor = sampleLayer(source, uv);
          #include <colorspace_fragment>
        }
      `);
    case 'primitive': case 'obj':
      return meshLayer(op, ops, settings);
    case 'text': case 'scratches': case 'flakes':
      return overlay(op, settings);
    case 'shape': case 'pattern': case 'background': case 'transform': case 'adjust':
      return graphic(op, settings);
    case 'blur': case 'glow':
      return gaussian(op);
    case 'noiseMask':
      return noiseMask(p);
    case 'composite':
      return composite(op);
    case 'transition':
      return transition(p, settings);
    case 'grain':
      return createNoiseGrainPlane(THREE, { ...settings, ...p });
    case 'videoSource':
      return imageLayer(new THREE.DataTexture());
    case 'image': {
      const texture = await loader.loadAsync(op.asset).catch(() => { throw new Error('Cannot decode ' + p.file); });
      texture.colorSpace = THREE.SRGBColorSpace;
      return imageLayer(texture);
    }
    case 'box':
      return new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    default:
      throw new Error('Missing layer ' + op.implementation);
  }
}

export const canvas = renderer.domElement;

export function overflowingTitles() {
  return [...layers].filter(([, layer]) => layer.overflow).map(([id]) => id.split('/')[0]);
}

// Reuse GPU resources across frames, but never across graph revisions.
export function resetLayers() {
  for (const obj of layers.values()) {
    if (obj.dispose) obj.dispose();
    else {
      obj.geometry.dispose();
      obj.material.uniforms?.uNoiseTexture?.value.dispose();
      obj.material.uniforms?.imageTexture?.value.dispose();
      obj.material.dispose();
    }
  }
  layers.clear();
  for (const target of targets.values()) target.dispose();
  targets.clear();
}

export async function draw(plan, timings) {
  const preparationStarted = timings && performance.now();
  const { width, height } = plan.settings;
  if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
    renderer.setSize(width, height, false);
  }
  const gl = renderer.getContext();
  if (gl.isContextLost() || gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height)
    throw new Error('WebGL could not allocate the requested frame');
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const clocks = compositionClocks(plan, plan.frame);
  const ops = new Map(plan.operations.map(n => [n.id, n]));
  // Load only reachable layers. Once loaded, draw synchronously through PNG capture.
  const pending = [plan.output];
  while (pending.length) {
    const id = pending.pop();
    if (!id || layers.has(id)) continue;
    const op = ops.get(id);
    layers.set(id, await makeLayer(op, clocks.get(op.scope).settings, ops));
    if (plan.pruneStill && op.implementation === 'transition') {
      if (op.props.progress < 1) pending.push(op.from);
      if (op.props.progress > 0) pending.push(op.to);
    } else if (!(plan.pruneStill && op.implementation === 'composition' && !clocks.get(id).active)) {
      pending.push(op.background, op.foreground, op.mask, op.source, op.from, op.to, ops.get(op.material)?.texture);
    }
  }

  for (const op of plan.operations) if (op.implementation === 'videoSource' && layers.has(op.id))
    updateVideo(layers.get(op.id), op, plan.pictures?.[op.id]);

  const rendered = new Set();
  function texture(id) {
    if (!id) return null;
    const op = ops.get(id);
    if (op.implementation === 'composition') {
      const child = clocks.get(id);
      const parent = clocks.get(op.scope).settings;
      // Reuse the published texture at native size to avoid another resampling pass.
      if (child.active && child.settings.width === parent.width && child.settings.height === parent.height &&
          child.settings.pixelAspectRatio === parent.pixelAspectRatio) return texture(op.source);
    }
    let target = targets.get(id);
    // The mask has no time-dependent tracks. Edits invalidate targets in resetLayers.
    if (target && (rendered.has(id) || ops.get(id).implementation === 'noiseMask')) return target.texture;
    if (!target) {
      const { width, height } = clocks.get(ops.get(id).scope).settings;
      target = new THREE.WebGLRenderTarget(width, height, {
        colorSpace: THREE.SRGBColorSpace, depthBuffer: ['box','primitive','obj'].includes(ops.get(id).implementation)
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
    const clock = clocks.get(op.scope);
    const { width, height, pixelAspectRatio = 1 } = clock.settings;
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
    let obj = layers.get(op?.id);
    const p = op?.props;
    // A legacy box chain shares a depth pass. New mesh nodes own their own camera.
    if (obj?.scene) {
      if (op.id !== id) {
        scene.background = texture(op.id);
        obj = null;
      } else {
        obj.update(p, texture);
        renderer.setRenderTarget(destination);
        renderer.render(obj.scene, obj.view);
        return;
      }
    }
    if (op?.implementation === 'composition') {
      const child = clocks.get(op.id);
      const u = obj.material.uniforms;
      u.uActive.value = child.active;
      u.source.value = child.active ? texture(op.source) : null;
      u.scaleUV.value.set(width * pixelAspectRatio / (child.settings.width * child.settings.pixelAspectRatio),
        height / child.settings.height);
    } else if (op?.implementation === 'grain') {
      const u = obj.material.uniforms;
      u.uOpacity.value = p.opacity;
      u.uThreshold.value = p.threshold;
      u.uOffset.value.set(p.offsetX / width, p.offsetY / height);
    } else if (op?.implementation === 'transition') {
      const u = obj.material.uniforms;
      u.progress.value = p.progress;
      u.outgoing.value = p.progress < 1 ? texture(op.from) : null;
      u.incoming.value = p.progress > 0 ? texture(op.to) : null;
    } else if (op?.implementation === 'composite') {
      const u = obj.material.uniforms;
      u.uBackground.value = texture(op.background);
      u.uForeground.value = texture(op.foreground);
      u.uMask.value = texture(op.mask);
      u.uOpacity.value = p.opacity;
    } else if (obj?.material?.uniforms?.source) {
      const u = obj.material.uniforms;
      if (op.implementation === 'transform') updateTransform(u, p);
      u.source.value = texture(op.source);
      if (u.horizontal) {
        const key = op.id + ':horizontal';
        if (!targets.has(key)) targets.set(key, new THREE.WebGLRenderTarget(width, height, {
          depthBuffer: false, colorSpace: THREE.SRGBColorSpace
        }));
        const pass = targets.get(key);
        u.horizontal.value = true;
        u.original.value = u.source.value;
        renderer.setRenderTarget(pass);
        renderer.render(new THREE.Scene().add(obj), camera);
        u.horizontal.value = false;
        u.source.value = pass.texture;
      }
    }
    obj?.updateFrame?.(clock.seconds, p);
    if (obj?.isTexture) scene.background = obj;
    else if (obj) scene.add(obj);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(destination);
    renderer.render(scene, camera);
  }
  const drawStarted = timings && performance.now();
  paint(plan.output, null);
  if (timings) {
    timings.graphDraw = performance.now() - drawStarted;
    timings.renderPreparation = drawStarted - preparationStarted;
  }
}

export async function render(plan, timings, outputUrl = null) {
  await draw(plan, timings);
  const captureStarted = timings && performance.now();
  if (outputUrl) {
    const blob = await new Promise((resolve, reject) => {
      renderer.domElement.toBlob(value => value ? resolve(value) : reject(new Error('PNG capture failed')), 'image/png');
    });
    if (timings) timings.pngCapture = performance.now() - captureStarted;
    const transferStarted = timings && performance.now();
    const response = await fetch(outputUrl, { method: 'POST', body: blob, cache: 'no-store' });
    if (!response.ok) throw new Error('PNG output transfer failed with status ' + response.status);
    if (timings) timings.outputTransfer = performance.now() - transferStarted;
    return null;
  }
  const png = renderer.domElement.toDataURL('image/png');
  if (!png.startsWith('data:image/png;')) throw new Error('PNG capture failed');
  if (timings) timings.pngCapture = performance.now() - captureStarted;
  return png.split(',')[1];
}
