import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

function crc(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([t, data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = paint(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function house(x, y, size, pad) {
  const bg = [26, 22, 20, 255];
  const clay = [227, 155, 106, 255];
  const door = [26, 22, 20, 255];
  const nx = (x - size / 2) / (size / 2);
  const ny = (y - size / 2) / (size / 2);
  if (nx * nx + ny * ny > 0.92) return bg;
  const left = pad;
  const right = size - pad;
  const roofTop = pad + size * 0.08;
  const roofBase = size * 0.46;
  const floor = size - pad;
  const mid = size / 2;
  if (y >= roofTop && y <= roofBase) {
    const t = (y - roofTop) / (roofBase - roofTop);
    const half = (right - left) * 0.5 * t;
    if (Math.abs(x - mid) <= half) return clay;
  }
  if (y > roofBase && y < floor && x > left + size * 0.08 && x < right - size * 0.08) {
    const doorL = mid - size * 0.07;
    const doorR = mid + size * 0.07;
    const doorT = floor - size * 0.22;
    if (x > doorL && x < doorR && y > doorT) return door;
    return clay;
  }
  return bg;
}

mkdirSync("public/icons", { recursive: true });
mkdirSync("src/app", { recursive: true });
const icon = (size, pad) => png(size, (x, y) => house(x, y, size, pad));
writeFileSync("public/icons/icon-192.png", icon(192, 28));
writeFileSync("public/icons/icon-512.png", icon(512, 72));
writeFileSync("public/icons/icon-maskable-512.png", icon(512, 110));
writeFileSync("src/app/icon.png", icon(192, 28));
writeFileSync("src/app/apple-icon.png", icon(180, 26));
console.log("ícones escritos");
