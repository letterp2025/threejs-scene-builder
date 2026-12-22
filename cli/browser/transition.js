import * as THREE from './three.js';
import { plate } from './composite.js';
import { sampleLayer } from './filters.js';

const directions = { right: [1,0], left: [-1,0], up: [0,1], down: [0,-1] };

const effects = {
  'cross-dissolve': 'result = mix(sceneAt(outgoing, vUv), sceneAt(incoming, vUv), progress);',
  'dip-to-color': `
    result = progress < .5
      ? mix(sceneAt(outgoing, vUv), dip, 2. * progress)
      : mix(dip, sceneAt(incoming, vUv), 2. * progress - 1.);
  `,
  wipe: 'result = mix(sceneAt(outgoing, vUv), sceneAt(incoming, vUv), coverage);',
  push: `
    result = pos < progress
      ? sceneAt(incoming, vUv + axis * (1. - progress))
      : sceneAt(outgoing, vUv - axis * progress);
  `,
  'slide-over': `
    result = mix(sceneAt(outgoing, vUv), sceneAt(incoming, vUv + axis * (1. - progress)), coverage);
  `
};

export function transition(p, { width, height }) {
  const axis = new THREE.Vector2(...directions[p.direction]);
  return plate({
    outgoing: { value: null }, incoming: { value: null }, progress: { value: p.progress },
    axis: { value: axis }, feather: { value: p.feather / (axis.x ? width : height) },
    dip: { value: new THREE.Color(p.color) }, matte: { value: new THREE.Color(p.matte) }
  }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D outgoing, incoming;
    uniform vec2 axis;
    uniform float progress, feather;
    uniform vec3 dip, matte;
    ${sampleLayer}
    vec3 sceneAt(sampler2D layer, vec2 uv) {
      vec4 pixel = sampleLayer(layer, uv);
      return mix(matte, pixel.rgb, pixel.a);
    }
    void main() {
      vec3 result;
      if (progress <= 0.) result = sceneAt(outgoing, vUv);
      else if (progress >= 1.) result = sceneAt(incoming, vUv);
      else {
        float pos = .5 + dot(vUv - .5, axis);
        float edge = progress - pos;
        float coverage = feather > 0. ? smoothstep(-.5 * feather, .5 * feather, edge) : step(0., edge);
        ${effects[p.effect]}
      }
      gl_FragColor = vec4(result, 1.);
      #include <colorspace_fragment>
    }
  `);
}
