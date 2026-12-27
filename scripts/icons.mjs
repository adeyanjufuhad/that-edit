// Draws the app icons: three tape spines, fast, normal and slow. No dependencies.

import { deflateSync, crc32 } from 'node:zlib';
import { writeFile } from 'node:fs/promises';

const BACKGROUND = [0x17, 0x12, 0x3f];
const BARS = [
  { y: 0.2, width: 0.42, slant: 0.09, color: [0xff, 0x7a, 0x59] },
  { y: 0.42, width: 0.6, slant: 0, color: [0xf7, 0xcb, 0x4d] },
  { y: 0.64, width: 0.76, slant: 0, color: [0x84, 0xad, 0xff] },
];
const BAR_HEIGHT = 0.16;
const SAMPLES = 3;

function colorAt(x, y) {
  for (const bar of BARS) {
    const down = (y - bar.y) / BAR_HEIGHT;
    if (down < 0 || down > 1) continue;
    const left = 0.12 + bar.slant * (1 - down);
    if (x >= left && x <= left + bar.width) return bar.color;
  }
  return BACKGROUND;
}

function draw(size, scale) {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const sum = [0, 0, 0];
      for (let s = 0; s < SAMPLES * SAMPLES; s += 1) {
        const x = (px + ((s % SAMPLES) + 0.5) / SAMPLES) / size;
        const y = (py + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES) / size;
        colorAt((x - 0.5) / scale + 0.5, (y - 0.5) / scale + 0.5).forEach((c, i) => { sum[i] += c; });
      }
      sum.forEach((c, i) => { rows[py * (size * 3 + 1) + 1 + px * 3 + i] = Math.round(c / SAMPLES ** 2); });
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

const icons = new URL('../public/icons/', import.meta.url);
await Promise.all([
  writeFile(new URL('icon-192.png', icons), draw(192, 1)),
  writeFile(new URL('icon-512.png', icons), draw(512, 1)),
  writeFile(new URL('maskable-512.png', icons), draw(512, 0.72)),
]);
