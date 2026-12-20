import * as THREE from './three.js';

function scatter({ count, seed }) {
  let state = seed;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  return Array.from({ length: count }, () => ({
    x: random(), y: random(), size: .25 + random() * .75, phase: random() * Math.PI * 2
  }));
}

export function overlay({ implementation, props: p }, { width, height }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  ctx.fillStyle = p.color;
  if (implementation === 'text') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = p.weight + ' ' + p.size + 'px ' + p.font;
    ctx.fillText(p.text,width/2 + p.x,height/2 - p.y);
    return texture;
  }
  const points = scatter(p);
  if (implementation === 'scratches') {
    let previous;
    texture.updateFrame = (_, { opacity }) => {
      if (previous === opacity) return;
      previous = opacity;
      ctx.clearRect(0, 0, width, height);
      const a = THREE.MathUtils.degToRad(p.angle);
      for (const point of points) {
        ctx.save();
        ctx.translate(point.x*width,point.y*height);
        ctx.rotate(-a);
        const half = point.size*p.length/2;
        const fade = ctx.createLinearGradient(0,-half,0,half);
        fade.addColorStop(0,p.color+'00');
        fade.addColorStop(.5,p.color);
        fade.addColorStop(1,p.color+'00');
        ctx.strokeStyle = fade;
        ctx.lineWidth = p.width*point.size;
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        for (let i=0; i<=32; i++) ctx.lineTo(.45*Math.sin(i*2.3+point.phase),half*(i/16-1));
        ctx.stroke();
        ctx.restore();
      }
      texture.needsUpdate = true;
    };
    return texture;
  }
  const wrap = (v, span) => v - Math.floor(v/span)*span;
  texture.updateFrame = (seconds, { opacity }) => {
    ctx.clearRect(0,0,width,height);
    for (const point of points) {
      const r = point.size*p.radius;
      const t = seconds * point.size;
      const drift = p.wind*t + 3*r*Math.sin(t+point.phase);
      const x = wrap(point.x*width+drift,width+2*r)-r;
      const y = wrap(point.y*height+p.speed*t,height+2*r)-r;
      ctx.globalAlpha = point.size*opacity;
      ctx.beginPath();
      ctx.arc(x,y,r,0,2*Math.PI);
      ctx.fill();
    }
    texture.needsUpdate = true;
  };
  return texture;
}
