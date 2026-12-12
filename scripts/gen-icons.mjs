// Generates the PWA icons as PNGs with no dependencies: run `node scripts/gen-icons.mjs`.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [180, 71, 31]; // terracotta accent
const FG = [243, 240, 232]; // paper
const ACCENT = [232, 166, 132]; // light terracotta for the dimension line

const crcTable = Array.from({ length: 256 }, (_, n) => {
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

/** A small floor plan with a dimension line above it, in a 0..1 coordinate space; `pad` shrinks it for maskable icons. */
function pixel(x, y, pad) {
  const u = (x - pad) / (1 - 2 * pad);
  const v = (y - pad) / (1 - 2 * pad);
  const inRect = (x0, y0, x1, y1) => u >= x0 && u < x1 && v >= y0 && v < y1;
  const t = 0.055; // wall thickness
  const [L, T, R, B] = [0.16, 0.3, 0.84, 0.84];

  // dimension line spanning the plan, with end ticks
  if (inRect(L, 0.165, R, 0.185) || inRect(L, 0.13, L + 0.02, 0.22) || inRect(R - 0.02, 0.13, R, 0.22)) return ACCENT;

  const doors = [
    [0.58, B - t, 0.74, B], // entrance in the bottom wall
    [0.44, 0.4, 0.44 + t, 0.52], // into the top-left room
    [0.44, 0.68, 0.44 + t, 0.78], // into the bottom-left room
    [0.62, 0.56, 0.74, 0.56 + t], // into the top-right room
  ];
  if (doors.some((d) => inRect(...d))) return BG;
  const walls = [
    [L, T, R, T + t], // top
    [L, B - t, R, B], // bottom
    [L, T, L + t, B], // left
    [R - t, T, R, B], // right
    [0.44, T, 0.44 + t, B], // vertical partition
    [L, 0.6, 0.44, 0.6 + t], // left rooms split
    [0.44, 0.56, R, 0.56 + t], // right rooms split
  ];
  if (walls.some((w) => inRect(...w))) return FG;
  return BG;
}

function png(size, pad) {
  const rows = [];
  const ss = 3; // supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const [pr, pg, pb] = pixel((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size, pad);
          r += pr; g += pg; b += pb;
        }
      const n = ss * ss;
      row.set([Math.round(r / n), Math.round(g / n), Math.round(b / n), 255], 1 + x * 4);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/icons/', import.meta.url);
writeFileSync(new URL('icon-192.png', out), png(192, 0.06));
writeFileSync(new URL('icon-512.png', out), png(512, 0.06));
writeFileSync(new URL('maskable-512.png', out), png(512, 0.16));
writeFileSync(new URL('apple-touch-icon.png', out), png(180, 0.1));
console.log('icons written');
