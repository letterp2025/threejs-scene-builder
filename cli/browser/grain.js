function createGrainTexture(THREE, width, height, sampleSize, seed) {
  const textureWidth = width / sampleSize;
  const textureHeight = height / sampleSize;
  const pixels = new Uint8Array(textureWidth * textureHeight * 4);
  let state = seed;

  for (let pixel = 0; pixel < textureWidth * textureHeight; pixel++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;

    const offset = pixel * 4;
    pixels[offset] = (state >>> 24) & 0xff;
    pixels[offset + 1] = 0;
    pixels[offset + 2] = 0;
    pixels[offset + 3] = 255;
  }

  const texture = new THREE.DataTexture(
    pixels,
    textureWidth,
    textureHeight,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.name = 'NoiseGrainTexture';
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Clip-space plane keeps the plate independent of the scene camera.
export function createNoiseGrainPlane(THREE, { width, height, sampleSize, seed,
  backgroundColor, grainColor, opacity, threshold, softness, offsetX, offsetY }) {
  const texture = createGrainTexture(THREE, width, height, sampleSize, seed);
  const geometry = new THREE.PlaneGeometry(2, 2);
  geometry.name = 'NoiseGrainGeometry';

  const material = new THREE.ShaderMaterial({
    name: 'NoiseGrainMaterial',
    uniforms: {
      uOffset: { value: new THREE.Vector2(offsetX / width, offsetY / height) },
      uNoiseTexture: { value: texture },
      uBackgroundColor: { value: new THREE.Color(backgroundColor) },
      uGrainColor: { value: new THREE.Color(grainColor) },
      uOpacity: { value: opacity },
      uThreshold: { value: threshold },
      uSoftness: { value: softness },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform vec2 uOffset;
      uniform sampler2D uNoiseTexture;
      uniform vec3 uBackgroundColor;
      uniform vec3 uGrainColor;
      uniform float uOpacity;
      uniform float uThreshold;
      uniform float uSoftness;
      varying vec2 vUv;

      void main() {
        float sampleValue = texture2D(uNoiseTexture, fract(vUv - uOffset)).r;
        float speckle = smoothstep(uThreshold, max(uThreshold + 0.0000001, mix(uThreshold, 1.0, uSoftness)), sampleValue);
        vec3 color = mix(uBackgroundColor, uGrainColor, speckle * uOpacity);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const plane = new THREE.Mesh(geometry, material);
  plane.name = 'NoiseGrainPlane';
  plane.renderOrder = -1000;
  plane.frustumCulled = false;
  plane.userData.elementId = 'ELM-noise-grain';
  plane.userData.styleId = 'STY-01';
  return plane;
}
