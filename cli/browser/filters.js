import * as THREE from './three.js';
import { plate } from './composite.js';

const bodies = {
  background: `
    float span = dot(abs(axis), resolution);
    result = mix(base, ink, gradientFill ? clamp(.5 + point.x / span, 0., 1.) : 0.);
  `,
  pattern: `
    vec2 cell = floor(point / spacing);
    result = mix(base, ink, mod(cell.x + (checker ? cell.y : 0.), 2.));
  `,
  shape: `
    vec2 q = abs(point) - extent;
    float dist = rectangle ? length(max(q,0.)) + min(max(q.x,q.y),0.)
                           : (length(point / extent)-1.) * min(extent.x,extent.y);
    float edge = max(.5, feather * .5);
    result = ink * (1. - smoothstep(-edge,edge,dist));
  `,
  transform: `
    vec2 uv = .5 + point / (resolution * zoom);
    bool outside = any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)));
    if (outside && !wrapEdges) {
      result = vec3(0.);
      if (transparentEdges) alpha = 0.;
    }
    else {
      vec4 pixel = sampleLayer(source, wrapEdges ? fract(uv) : uv);
      result = pixel.rgb;
      alpha = pixel.a;
    }
  `,
  adjust: `
    vec4 pixel = texture2D(source,vUv);
    vec3 c = (pixel.rgb - .5) * contrast + .5 + brightness;
    result = mix(vec3(dot(c,vec3(.2126,.7152,.0722))), c, saturation);
    alpha = pixel.a;
  `
};

// Interpolate coverage and covered color together, then return straight alpha for Normal.
export const sampleLayer = /* glsl */ `
  vec4 covered(sampler2D layer, ivec2 pos, ivec2 size) {
    vec4 c = texelFetch(layer, clamp(pos, ivec2(0), size - 1), 0);
    return vec4(c.rgb * c.a, c.a);
  }
  vec4 sampleLayer(sampler2D layer, vec2 uv) {
    ivec2 size = textureSize(layer, 0);
    vec2 pos = uv * vec2(size) - .5;
    ivec2 i = ivec2(floor(pos));
    vec2 f = fract(pos);
    vec4 top = mix(covered(layer,i,size), covered(layer,i+ivec2(1,0),size), f.x);
    vec4 bottom = mix(covered(layer,i+ivec2(0,1),size), covered(layer,i+ivec2(1),size), f.x);
    vec4 c = mix(top, bottom, f.y);
    return vec4(c.rgb / max(c.a, 1e-7), c.a);
  }
`;

export function updateTransform(uniforms, p) {
  const a = THREE.MathUtils.degToRad(p.angle ?? 0);
  uniforms.center.value.set(p.x ?? 0, p.y ?? 0);
  uniforms.axis.value.set(Math.cos(a), Math.sin(a));
  uniforms.zoom.value = p.scale ?? 1;
}

export function graphic({ implementation, props: p }, { width, height }) {
  const uniforms = {
    source: { value: null },
    resolution: { value: new THREE.Vector2(width,height) },
    center: { value: new THREE.Vector2() },
    axis: { value: new THREE.Vector2() },
    extent: { value: new THREE.Vector2((p.width ?? 1)/2,(p.height ?? 1)/2) },
    base: { value: new THREE.Color(p.backgroundColor ?? p.color) },
    ink: { value: new THREE.Color(p.endColor ?? p.color) },
    gradientFill: { value: p.style === 'gradient' },
    checker: { value: p.style === 'checker' },
    rectangle: { value: p.shape === 'rectangle' },
    wrapEdges: { value: p.edges === 'wrap' },
    transparentEdges: { value: p.edges === 'transparent' },
    spacing: { value: p.spacing }, feather: { value: p.feather }, zoom: { value: 1 },
    brightness: { value: p.brightness }, contrast: { value: p.contrast }, saturation: { value: p.saturation }
  };
  updateTransform(uniforms, p);
  return plate(uniforms, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D source;
    uniform vec2 resolution, center, axis, extent;
    uniform vec3 base, ink;
    uniform bool gradientFill, checker, rectangle, wrapEdges, transparentEdges;
    uniform float spacing, feather, zoom, brightness, contrast, saturation;
    ${implementation === 'transform' ? sampleLayer : ''}
    void main() {
      vec2 point = mat2(axis.x,-axis.y,axis.y,axis.x) * (gl_FragCoord.xy - resolution*.5 - center);
      vec3 result;
      float alpha = 1.;
      ${bodies[implementation]}
      gl_FragColor = vec4(result,alpha);
      #include <colorspace_fragment>
    }
  `);
}

// Render imported images through a full-frame shader so PNG alpha survives the image pass.
export function imageLayer(texture) {
  return plate({ imageTexture: { value: texture } }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D imageTexture;
    ${sampleLayer}
    void main() {
      gl_FragColor = sampleLayer(imageTexture,vUv);
      #include <colorspace_fragment>
    }
  `);
}

// Horizontal pass extracts highlights for glow. The vertical pass adds them to the original.
export function gaussian({ implementation, props: p }) {
  return plate({
    source: { value: null }, original: { value: null },
    horizontal: { value: true }, glow: { value: implementation === 'glow' },
    radius: { value: p.radius }, threshold: { value: p.threshold ?? 0 },
    intensity: { value: p.intensity ?? 1 }
  }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D source, original;
    uniform bool horizontal, glow;
    uniform float radius, threshold, intensity;
    void main() {
      vec2 delta = (horizontal ? vec2(1.,0.) : vec2(0.,1.)) / max(vec2(1.),vec2(textureSize(source,0)));
      float sigma = max(.01,radius/3.);
      vec3 sum = vec3(0.);
      float total = 0.;
      int taps = int(ceil(radius));
      for (int i = -taps; i <= taps; ++i) {
        float weight = exp(-.5 * float(i*i)/(sigma*sigma));
        vec3 c = texture2D(source,vUv + delta*float(i)).rgb;
        if (glow && horizontal) c = max(c-threshold,0.);
        sum += c*weight;
        total += weight;
      }
      vec3 result = sum/total;
      if (glow && !horizontal) result = texture2D(original,vUv).rgb + result*intensity;
      gl_FragColor = vec4(result,1.);
      #include <colorspace_fragment>
    }
  `);
}
