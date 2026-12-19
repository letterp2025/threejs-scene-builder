// Compile only the selected pixel formula. Keys are the manifest's stable enum values.
const formulas = {
  normal: 'f',
  screen: 'b + f - b*f',
  dissolve: 'f',
  darken: 'min(b,f)',
  multiply: 'b*f',
  'color-burn': 'burn(b,f)',
  'linear-burn': 'b + f - 1.0',
  'darker-color': 'lum(b) <= lum(f) ? b : f',
  lighten: 'max(b,f)',
  'color-dodge': 'dodge(b,f)',
  'linear-dodge': 'b + f',
  'lighter-color': 'lum(b) >= lum(f) ? b : f',
  overlay: 'hardLight(f,b)',
  'soft-light': 'softLight(b,f)',
  'hard-light': 'hardLight(b,f)',
  'vivid-light': 'mix(burn(b,2.0*f), dodge(b,2.0*f-1.0), step(vec3(0.5),f))',
  'linear-light': 'b + 2.0*f - 1.0',
  'pin-light': 'mix(min(b,2.0*f),max(b,2.0*f-1.0),step(vec3(0.5),f))',
  difference: 'abs(b-f)',
  exclusion: 'b + f - 2.0*b*f',
  hue: 'setLum(setSat(f,sat(b)),lum(b))',
  saturation: 'setLum(setSat(b,sat(f)),lum(b))',
  color: 'setLum(f,lum(b))',
  luminosity: 'setLum(b,lum(f))',
  hypotenuse: 'sqrt(b*b + f*f)',
  geometric: 'sqrt(b*f)'
};

export function blendShader(mode, space) {
  if (!Object.hasOwn(formulas, mode)) throw new Error('Missing blend formula ' + mode);
  return /* glsl */ `
    vec3 dodge(vec3 b, vec3 f) {
      return min(vec3(1.), b / max(1. - f, vec3(1e-7)));
    }
    vec3 burn(vec3 b, vec3 f) { return 1. - dodge(1.-b,1.-f); }
    vec3 hardLight(vec3 b, vec3 f) {
      return mix(2.*b*f, 1.-2.*(1.-b)*(1.-f), step(vec3(.5),f));
    }
    vec3 softLight(vec3 b, vec3 f) {
      vec3 d = mix(((16.*b-12.)*b+4.)*b, sqrt(b), step(vec3(.25), b));
      return b + (2.*f-1.) * mix(b*(1.-b), d-b, step(vec3(.5), f));
    }

    float lum(vec3 c) { return dot(c, vec3(.3,.59,.11)); }
    float lo(vec3 c) { return min(min(c.r,c.g),c.b); }
    float hi(vec3 c) { return max(max(c.r,c.g),c.b); }
    float sat(vec3 c) { return hi(c)-lo(c); }
    vec3 setSat(vec3 c, float s) { return (c-lo(c)) * (s/max(sat(c),1e-7)); }
    vec3 setLum(vec3 c, float l) {
      c += l-lum(c);
      if (lo(c)<0.) c = l+(c-l)*(l/max(l-lo(c),1e-7));
      if (hi(c)>1.) c = l+(c-l)*((1.-l)/max(hi(c)-l,1e-7));
      return c;
    }
    float dissolveAtPixel() {
      uvec2 p = uvec2(gl_FragCoord.xy);
      uint h = p.x * 0x9e3779b1u + p.y * 0x85ebca6bu;
      h = (h ^ (h >> 16u)) * 0x7feb352du;
      h = (h ^ (h >> 15u)) * 0x846ca68bu;
      return float(h >> 8u) / 16777216.;
    }
    vec3 blend(vec3 b, vec3 f, float amount) {
      if (amount <= 0.) return b;
      ${mode === 'dissolve' ? 'return dissolveAtPixel() < amount ? f : b;' : ''}
      ${space === 'srgb' ? 'b = sRGBTransferOETF(vec4(b,1.)).rgb; f = sRGBTransferOETF(vec4(f,1.)).rgb;' : ''}
      vec3 applied = ${formulas[mode]};
      vec3 result = mix(b, clamp(applied, 0., 1.), amount);
      return ${space === 'srgb' ? 'sRGBTransferEOTF(vec4(result,1.)).rgb' : 'result'};
    }
  `;
}
