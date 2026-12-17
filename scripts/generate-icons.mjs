// Generates the PNG app icons with no image-library dependency.
// Run with: node scripts/generate-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('public');
const BG = [15, 15, 16];
const FG = [242, 239, 233];

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function makeIcon(fileName, size, maskable) {
  const ringRadius = (maskable ? 0.24 : 0.3) * size;
  const ringHalf = (maskable ? 0.027 : 0.033) * size;
  const checkHalf = (maskable ? 0.028 : 0.034) * size;
  const points = maskable
    ? [0.38, 0.515, 0.465, 0.6, 0.64, 0.405]
    : [0.335, 0.52, 0.45, 0.635, 0.68, 0.37];
  const [ax, ay, bx, by, cx, cy] = points.map((value) => value * size);

  const pixels = Buffer.alloc(size * size * 4);
  const samples = 3;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let hits = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          const radius = Math.hypot(px - size / 2, py - size / 2);
          const onRing = Math.abs(radius - ringRadius) <= ringHalf;
          const onCheck =
            distanceToSegment(px, py, ax, ay, bx, by) <= checkHalf ||
            distanceToSegment(px, py, bx, by, cx, cy) <= checkHalf;
          if (onRing || onCheck) hits += 1;
        }
      }

      const mix = hits / (samples * samples);
      const index = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[index + channel] = Math.round(BG[channel] * (1 - mix) + FG[channel] * mix);
      }
      pixels[index + 3] = 255;
    }
  }

  const rowLength = size * 4 + 1;
  const raw = Buffer.alloc(rowLength * size);
  for (let y = 0; y < size; y += 1) {
    pixels.copy(raw, y * rowLength + 1, y * size * 4, (y + 1) * size * 4);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);

  fs.writeFileSync(path.join(OUT, fileName), png);
  console.log(`wrote ${fileName}`);
}

fs.mkdirSync(OUT, { recursive: true });
makeIcon('icon-192.png', 192, false);
makeIcon('icon-512.png', 512, false);
makeIcon('icon-maskable-512.png', 512, true);
makeIcon('apple-touch-icon.png', 180, false);
