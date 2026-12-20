import * as THREE from './three.js';
import { blendShader } from './blend.js';

export function plate(uniforms, fragmentShader) {
  const material = new THREE.ShaderMaterial({
    uniforms, fragmentShader,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    depthTest: false, depthWrite: false, toneMapped: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return mesh;
}

// Coordinates are in output pixels so aspect ratio and preview zoom never stretch the field.
export function noiseMask(p) {
  return plate({
    uScale: { value: new THREE.Vector2(p.scale * p.stretch, p.scale) }, uCoverage: { value: p.coverage },
    uOctaves: { value: p.octaves },
    uSoftness: { value: p.softness }, uDetail: { value: p.detail },
    uOffset: { value: new THREE.Vector2(p.offsetX, p.offsetY) }, uSeed: { value: p.seed }
  }, /* glsl */ `
    uniform float uCoverage, uSoftness, uDetail;
    uniform vec2 uScale;
    uniform int uOctaves;
    uniform vec2 uOffset;
    uniform highp uint uSeed;

    float randomAt(ivec2 cell) {
      uvec2 c = uvec2(cell);
      uint h = (c.x * 0x9e3779b1u + c.y * 0x85ebca6bu) ^ uSeed;
      h = (h ^ (h >> 16u)) * 0x7feb352du;
      h = (h ^ (h >> 15u)) * 0x846ca68bu;
      return float(h ^ (h >> 16u)) / 4294967296.0;
    }

    float noiseAt(vec2 pos) {
      ivec2 cell = ivec2(floor(pos));
      vec2 f = fract(pos);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(randomAt(cell), randomAt(cell + ivec2(1,0)), f.x),
                 mix(randomAt(cell + ivec2(0,1)), randomAt(cell + ivec2(1,1)), f.x), f.y);
    }

    void main() {
      vec2 pos = (gl_FragCoord.xy - uOffset) / uScale;
      float sum = 0.0, total = 0.0, weight = 1.0;
      // Rotate successive octaves to avoid aligned edges.
      for (int i = 0; i < uOctaves; i++) {
        sum += noiseAt(pos) * weight;
        total += weight;
        pos = mat2(1.6, 1.2, -1.2, 1.6) * pos + vec2(13.3, 7.4);
        weight *= uDetail;
      }
      float low = 1.0 - uCoverage * (1.0 + uSoftness);
      float mask = smoothstep(low, low + uSoftness, sum / total);
      gl_FragColor = vec4(vec3(mask), 1.0);
      #include <colorspace_fragment>
    }
  `);
}

export function composite(op) {
  return plate({
    uBackground: { value: null }, uForeground: { value: null }, uMask: { value: null },
    uColor: { value: new THREE.Color(op.props.backgroundColor) },
    uOpacity: { value: op.props.opacity },
    hasBackground: { value: !!op.background }, hasForeground: { value: !!op.foreground },
    hasMask: { value: !!op.mask }
  }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uBackground, uForeground, uMask;
    uniform bool hasBackground, hasForeground, hasMask;
    uniform vec3 uColor;
    uniform float uOpacity;
    ${blendShader(op.props.blendMode, op.props.blendSpace)}

    void main() {
      vec3 bg = hasBackground ? texture2D(uBackground, vUv).rgb : uColor;
      vec4 foreground = hasForeground ? texture2D(uForeground, vUv) : vec4(bg,1.);
      float mask = hasMask ? dot(texture2D(uMask, vUv).rgb, vec3(0.2126, 0.7152, 0.0722)) : 1.0;
      float amount = mask * uOpacity * foreground.a;
      gl_FragColor = vec4(hasForeground ? blend(bg, foreground.rgb, amount) : bg, 1.0);
      #include <colorspace_fragment>
    }
  `);
}
