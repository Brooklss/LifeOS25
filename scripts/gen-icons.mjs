// Generates the PWA PNG icons without any image dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));

function render(size, maskable) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const c = size / 2;
  const radius = maskable ? 0 : size * 0.22;
  const from = [139, 92, 246];
  const to = [6, 182, 212];
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      // rounded square coverage
      const dx = Math.max(Math.abs(x + 0.5 - c) - (c - radius), 0);
      const dy = Math.max(Math.abs(y + 0.5 - c) - (c - radius), 0);
      const outside = Math.hypot(dx, dy) - radius;
      const cover = radius ? 1 - smooth(-1, 1, outside) : 1;
      const t = (x + y) / (2 * size);
      let r = mix(from[0], to[0], t), g = mix(from[1], to[1], t), b = mix(from[2], to[2], t);
      // ring + dot + arc in white
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / size;
      const ring = 1 - smooth(0.006, 0.014, Math.abs(d - 0.24));
      const dot = 1 - smooth(0.085, 0.095, d);
      const w = Math.min(1, ring + dot);
      r = mix(r, 255, w); g = mix(g, 255, w); b = mix(b, 255, w);
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = Math.round(255 * cover);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync('public/icon-192.png', render(192, false));
writeFileSync('public/icon-512.png', render(512, true));
writeFileSync('public/apple-touch-icon.png', render(180, true));
writeFileSync(
  'public/icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><circle cx="32" cy="32" r="15.4" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="32" cy="32" r="5.8" fill="#fff"/></svg>`,
);
console.log('icons written');
