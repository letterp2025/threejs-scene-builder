// Draw the stepped grain mark directly into a 32-bit Windows icon.
const fs = require('node:fs');
const bytes = Buffer.alloc(22 + 40 + 4096 + 128);
bytes.set([0,0,1,0,1,0,32,32,0,0,1,0,32,0,168,16,0,0,22,0,0,0]);
bytes.set([40,0,0,0,32,0,0,0,64,0,0,0,1,0,32,0],22);
for (let y=0; y<32; y++) for (let x=0; x<32; x++) {
  const lit = x>=5 && x<28 && y>=5 && y<28 && (x-5)%8<6 && (y-5)%8<6 && x+y<36;
  bytes.set(lit ? [77,137,255,255] : [31,28,26,255],62+(y*32+x)*4);
}
fs.writeFileSync(__dirname+'/icon.ico',bytes);
