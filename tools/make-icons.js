// Рисует иконки приложения без внешних библиотек: node tools/make-icons.js
// Светлая вешалка на вишнёвом фоне: штрихи считаются как расстояние до отрезков и дуги крючка.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const BG = [0xa5, 0x12, 0x3e], FG = [0xf3, 0xf6, 0xf9], T = 0.026;

const seg = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const arc = (x, y, cx, cy, r, from, to) => { // углы по часовой стрелке от «вправо», в радианах
  let a = Math.atan2(y - cy, x - cx); while (a < from) a += 2 * Math.PI;
  if (a <= to) return Math.abs(Math.hypot(x - cx, y - cy) - r);
  return Math.min(Math.hypot(x - cx - r * Math.cos(from), y - cy - r * Math.sin(from)), Math.hypot(x - cx - r * Math.cos(to), y - cy - r * Math.sin(to)));
};
const dist = (x, y) => Math.min(
  arc(x, y, 0.5, 0.315, 0.075, -Math.PI * 0.95, Math.PI * 0.5),
  seg(x, y, 0.5, 0.39, 0.5, 0.455),
  seg(x, y, 0.5, 0.455, 0.2, 0.69), seg(x, y, 0.5, 0.455, 0.8, 0.69), seg(x, y, 0.2, 0.69, 0.8, 0.69));

const crc = (b) => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function icon(file, size, scale) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = 0.5 + ((x + 0.5) / size - 0.5) / scale, v = 0.5 + ((y + 0.5) / size - 0.5) / scale;
    const a = Math.max(0, Math.min(1, (T - dist(u, v)) * size * scale + 0.5)), o = y * (size * 3 + 1) + 1 + x * 3;
    for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - a) + FG[c] * a);
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(size, 0); h.writeUInt32BE(size, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(path.join(__dirname, "../icons", file), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", h), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
icon("icon-192.png", 192, 1.15); icon("icon-512.png", 512, 1.15); icon("apple-touch-icon.png", 180, 1.1); icon("icon-maskable-512.png", 512, 0.92);
