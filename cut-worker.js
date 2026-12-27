// Вырезает вещь из фона прямо на устройстве: фото никуда не отправляется.
// { id, w, h, rgba }                  →  { id, mask }  убрать фон (mask: ArrayBuffer w*h, 0..255)
// { id, op: "look", key, w, h, rgba } →  { id }        рассмотреть фото перед касаниями
// { id, op: "tap", key, x, y, level, from, off } →  { id, mask, level }  вещь под точкой. level: 0 меньше, 1 обычно, 2 больше,
//     без него выбирается сам. from: уже выбранное, к нему добавляем или (off) из него убираем. Пустая маска: убрали всё.
//     bare: убрать кожу; без x и y — просто убрать её из from. В ответе skin: 1 похоже, есть кожа, 2 похоже, это и есть кожа
// { id, op: "forget" }                →  { id }        касания закончились, память можно освободить
// при сбое { id, error }
import * as ort from "./vendor/ort.wasm.min.mjs";

const SIDE = 320; // размер входа модели
ort.env.wasm.numThreads = 1; // GitHub Pages не даёт заголовков для многопоточности
ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;

const models = {};
function model(name) {
  if (!models[name]) {
    models[name] = ort.InferenceSession.create(new URL(`./vendor/${name}.onnx`, import.meta.url).href, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    models[name].catch(() => { delete models[name]; }); // не скачалось: следующая попытка начнёт заново
  }
  return models[name];
}
// Две модели сразу телефону тяжелы: лишнюю выгружаем, вернуть её из кэша недолго
async function unload(...names) {
  for (const n of names) { const p = models[n]; delete models[n]; try { await (await p)?.release(); } catch (e) { /* не загрузилась */ } }
}
const EYES = ["mobilesam-encoder", "mobilesam-decoder"];

// Уменьшение усреднением по площади: без «лесенки», в отличие от простого bilinear
function toInput(px, w, h) {
  const out = new Float32Array(3 * SIDE * SIDE);
  let max = 1;
  for (let y = 0; y < SIDE; y++) {
    const y0 = Math.floor((y * h) / SIDE), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / SIDE));
    for (let x = 0; x < SIDE; x++) {
      const x0 = Math.floor((x * w) / SIDE), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / SIDE));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1 && yy < h; yy++)
        for (let xx = x0; xx < x1 && xx < w; xx++) {
          const i = (yy * w + xx) * 4;
          r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
        }
      const o = y * SIDE + x;
      r /= n; g /= n; b /= n;
      out[o] = r; out[o + SIDE * SIDE] = g; out[o + 2 * SIDE * SIDE] = b;
      if (r > max) max = r; if (g > max) max = g; if (b > max) max = b;
    }
  }
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++)
    for (let i = 0, o = c * SIDE * SIDE; i < SIDE * SIDE; i++, o++) out[o] = (out[o] / max - mean[c]) / std[c];
  return out;
}

// Растягивает маску на всё фото. В src строки длиной row, из них фото занимает sw × sh (может быть дробным)
function upscale(src, w, h, sw = SIDE, sh = SIDE, row = SIDE) {
  const out = new Float32Array(w * h), mx = Math.ceil(sw) - 1, my = Math.ceil(sh) - 1;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(my, Math.max(0, ((y + 0.5) * sh) / h - 0.5)), y0 = fy | 0, y1 = Math.min(my, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(mx, Math.max(0, ((x + 0.5) * sw) / w - 0.5)), x0 = fx | 0, x1 = Math.min(mx, x0 + 1), tx = fx - x0;
      const a = src[y0 * row + x0], b = src[y0 * row + x1], c = src[y1 * row + x0], d = src[y1 * row + x1];
      out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

// Среднее в окне (2r+1)², за один проход по строкам и один по столбцам
function box(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0; const o = y * w;
    for (let x = 0; x < Math.min(r, w); x++) { s += src[o + x]; n++; }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { s += src[o + x + r]; n++; }
      if (x - r - 1 >= 0) { s -= src[o + x - r - 1]; n--; }
      tmp[o + x] = s / n;
    }
  }
  const s = new Float64Array(w); let n = 0;
  for (let y = 0; y < Math.min(r, h); y++) { for (let x = 0; x < w; x++) s[x] += tmp[y * w + x]; n++; }
  for (let y = 0; y < h; y++) {
    if (y + r < h) { for (let x = 0, o = (y + r) * w; x < w; x++) s[x] += tmp[o + x]; n++; }
    if (y - r - 1 >= 0) { for (let x = 0, o = (y - r - 1) * w; x < w; x++) s[x] -= tmp[o + x]; n--; }
    for (let x = 0, o = y * w; x < w; x++) out[o + x] = s[x] / n;
  }
  return out;
}

// Максимум (или минимум) в квадратном окне: расширение и сжатие маски
function morph(src, r, pick) {
  const a = new Float32Array(src.length), b = new Float32Array(src.length);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    let v = src[y * SIDE + x];
    for (let k = Math.max(0, x - r); k <= Math.min(SIDE - 1, x + r); k++) v = pick(v, src[y * SIDE + k]);
    a[y * SIDE + x] = v;
  }
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    let v = a[y * SIDE + x];
    for (let k = Math.max(0, y - r); k <= Math.min(SIDE - 1, y + r); k++) v = pick(v, a[k * SIDE + x]);
    b[y * SIDE + x] = v;
  }
  return b;
}
// На полосках и принтах модель местами сомневается. Щели внутри вещи закрываем, но только там, где она
// не уверена, что это фон: просвет между штанинами или под ремешком остаётся просветом
function settle(m) {
  const sure = m.map((v) => { const t = Math.min(1, Math.max(0, (v - 0.35) / 0.4)); return t * t * (3 - 2 * t); });
  const closed = morph(morph(sure, 9, Math.max), 9, Math.min);
  return sure.map((v, i) => { const k = Math.min(1, Math.max(0, (m[i] - 0.02) / 0.06)); return Math.max(v, closed[i] * k); });
}

// Связные области точек, для которых inside(i) истинно: номер области каждой точки и размеры
function regions(w, h, inside) {
  const label = new Int32Array(w * h), stack = new Int32Array(w * h), area = [0], edge = [false];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || !inside(i)) continue;
    const id = area.length; let top = 0, n = 0, rim = false;
    const go = (p) => { if (!label[p] && inside(p)) { label[p] = id; stack[top++] = p; } };
    go(i);
    while (top) {
      const p = stack[--top], x = p % w; n++;
      if (x > 0) go(p - 1); else rim = true;
      if (x < w - 1) go(p + 1); else rim = true;
      if (p >= w) go(p - w); else rim = true;
      if (p < w * (h - 1)) go(p + w); else rim = true;
    }
    area.push(n); edge.push(rim);
  }
  return { label, area, edge };
}
// Убирает мелкие пятна в стороне от вещи; пара обуви (два крупных куска) остаётся
function dropSpecks(m, w, h, min = 0.06, faint = 0) {
  const { label, area } = regions(w, h, (i) => m[i] >= 40), sum = new Float64Array(area.length);
  for (let i = 0; i < w * h; i++) sum[label[i]] += m[i];
  let big = 0; for (const n of area) if (n > big) big = n;
  // полупрозрачное пятно в стороне — это сомнение модели, а не вещь
  for (let i = 0; i < w * h; i++) { const n = area[label[i]]; if (!label[i] || n < big * min || (n < big && sum[label[i]] < n * faint)) m[i] = 0; }
  return big;
}
// Закрывает мелкие дырки внутри вещи: блики, буквы на принте
function fillHoles(m, w, h, max) {
  const { label, area, edge } = regions(w, h, (i) => m[i] < 200);
  for (let i = 0; i < w * h; i++) if (label[i] && !edge[label[i]] && area[label[i]] < max) m[i] = 255;
}
const tidy = (m, w, h, min) => { fillHoles(m, w, h, dropSpecks(m, w, h, min, 150) * 0.004); return m; };
/* ---------- Точный край ----------
   Модель знает только примерно, где вещь: её сетка в несколько раз крупнее точек фото. Поэтому она размечает
   «точно вещь», «точно фон» и полосу сомнений между ними, а в полосе решает цвет самого фото:
   1) точку сравниваем с цветами вещи и фона поблизости; если цвета похожи, слово остаётся за моделью;
   2) соседи одного цвета решают вместе, граница встаёт там, где цвет меняется;
   3) линию сглаживаем и сдвигаем чуть внутрь. Полупрозрачной бывает только сама кромка, вещь — никогда. */
const BLOCK = 4, WAYS = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
// p — уверенность модели 0..1, cell — насколько она может ошибаться краем, в точках фото
function matte(p, px, w, h, cell) {
  const c = crop(w, h, Math.ceil(cell * 14) + 8, (i) => p[i] > 0.02); // пустые места вокруг вещи не считаем: на скриншоте их больше половины
  return c ? c.put(solve(c.take(p), c.take(px, 4), c.w, c.h, cell), new Uint8Array(w * h)) : new Uint8Array(w * h);
}
// Прямоугольник вокруг точек, где inside(i), с запасом: вырезать из него массив и вернуть на место
function crop(w, h, gap, inside) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (inside(i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  if (x1 < 0) return null;
  const snap = (v) => Math.floor(Math.max(0, v - gap) / BLOCK) * BLOCK; x0 = snap(x0); y0 = snap(y0); const W = Math.min(w, x1 + gap + 1) - x0, H = Math.min(h, y1 + gap + 1) - y0;
  return {
    w: W, h: H,
    take(a, n = 1) { const out = new a.constructor(W * H * n); for (let y = 0; y < H; y++) out.set(a.subarray(((y0 + y) * w + x0) * n, ((y0 + y) * w + x0 + W) * n), y * W * n); return out; },
    put(a, out) { for (let y = 0; y < H; y++) out.set(a.subarray(y * W, (y + 1) * W), (y0 + y) * w + x0); return out; },
  };
}
function solve(p, px, w, h, cell) {
  const N = w * h, near = box(p, w, h, Math.max(2, Math.round(cell))), kind = new Uint8Array(N), band = [];
  for (let i = 0; i < N; i++) { if (near[i] > 0.97) kind[i] = 1; else if (near[i] > 0.03) { kind[i] = 2; band.push(i); } }
  const n = band.length, said = Float32Array.from(band, (i) => p[i]), want = new Float32Array(n), pull = new Float32Array(n), reach = cell * 14;
  // цвета вокруг: ищем лучами из середины блока 4×4, в самих точках блока только сравниваем
  const lists = new Map(), at = (X, Y, d) => { let r = 0, g = 0, b = 0, k = 0; for (let y = Math.max(0, Y - 1); y <= Math.min(h - 1, Y + 1); y++) for (let x = Math.max(0, X - 1); x <= Math.min(w - 1, X + 1); x++) { const j = (y * w + x) * 4; r += px[j]; g += px[j + 1]; b += px[j + 2]; k++; } return [r / k, g / k, b / k, d]; };
  const around = (bx, by) => {
    const cx = bx * BLOCK + 2, cy = by * BLOCK + 2, item = [], back = [], spare = [];
    for (const [dx, dy] of WAYS) {
      let a = 0, b = 0, c = 0;
      for (let d = 1, go = 2; d < reach && (a < 5 || b < 3); d += go) {
        const X = Math.round(cx + dx * d), Y = Math.round(cy + dy * d); if (X < 0 || Y < 0 || X >= w || Y >= h) break;
        const i = Y * w + X; go = d > 24 ? 4 : 2;
        if (kind[i] === 1) { if (a < 5) { item.push(at(X, Y, d)); a++; go = 6; } }
        else if (!kind[i]) { if (b < 3) { back.push(at(X, Y, d)); b++; go = 6; } }
        else if (p[i] > 0.93 && !c) { spare.push(at(X, Y, d)); c = 1; } // тонкий ремешок: серединки у него нет
      }
    }
    return { item: item.length < 6 ? item.concat(spare) : item, back };
  };
  for (let q = 0; q < n; q++) {
    const i = band[q], x = i % w, y = (i / w) | 0, key = ((y / BLOCK) | 0) * 65536 + ((x / BLOCK) | 0); let l = lists.get(key); if (!l) lists.set(key, (l = around((x / BLOCK) | 0, (y / BLOCK) | 0)));
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; let f = null, k = null, df = 1e9, dk = 1e9;
    for (const c of l.item) { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2 + c[3] * 2; if (d < df) { df = d; f = c; } }
    for (const c of l.back) { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2 + c[3] * 2; if (d < dk) { dk = d; k = c; } }
    let tone = p[i], sure = 0;
    if (f && k) {
      const u = f[0] - k[0], v = f[1] - k[1], z = f[2] - k[2], span = u * u + v * v + z * z;
      df = Math.sqrt(df); dk = Math.sqrt(dk);
      tone = Math.min(1, Math.max(0, ((r - k[0]) * u + (g - k[1]) * v + (b - k[2]) * z) / (span + 1))); // доля вещи в цвете точки
      const side = dk / (df + dk + 1e-3); tone = (tone + side) / 2;
      sure = Math.min(1, Math.max(0, (Math.sqrt(span) - 12) / 50)) * Math.min(1, Math.abs(dk - df) / 30);
    }
    const own = 0.06 + 1.2 * Math.abs(2 * p[i] - 1) ** 4;
    pull[q] = sure + own; want[q] = (tone * sure + p[i] * own) / pull[q];
  }
  // сговор соседей: чем ближе цвета двух точек, тем сильнее они тянут друг друга
  const x = p; for (let i = 0; i < N; i++) if (kind[i] !== 2) x[i] = kind[i];
  const link = new Float32Array(n * 4), side = [-1, 1, -w, w];
  for (let q = 0; q < n; q++) { const i = band[q], X = i % w; for (let k = 0; k < 4; k++) { const j = i + side[k]; if (j < 0 || j >= N || (k === 0 && !X) || (k === 1 && X === w - 1)) continue; const d = (px[i * 4] - px[j * 4]) ** 2 + (px[i * 4 + 1] - px[j * 4 + 1]) ** 2 + (px[i * 4 + 2] - px[j * 4 + 2]) ** 2; link[q * 4 + k] = 2.5 * Math.exp(-d / 250) + 0.02; } }
  for (let q = 0; q < n; q++) x[band[q]] = want[q];
  for (let turn = 0; turn < 24; turn++) for (let s = 0; s < n; s++) {
    const q = turn & 1 ? n - 1 - s : s, i = band[q]; let a = want[q] * pull[q], b = pull[q];
    for (let k = 0; k < 4; k++) { const c = link[q * 4 + k]; if (c) { a += c * x[i + side[k]]; b += c; } }
    x[i] += 1.6 * (a / b - x[i]); if (x[i] < 0) x[i] = 0; else if (x[i] > 1) x[i] = 1;
  }
  // цвет поправляет модель только в мелочах: ремешок, кончик каблука. Про большой кусок, например вторую туфлю, решает она
  let whole = 0; for (let i = 0; i < N; i++) if (x[i] > 0.5) whole++;
  for (const yes of [1, 0]) {
    const odd = new Uint8Array(N); for (let q = 0; q < n; q++) if (yes ? x[band[q]] > 0.5 && said[q] < 0.5 : x[band[q]] <= 0.5 && said[q] >= 0.5) odd[band[q]] = 1;
    const { label, area } = regions(w, h, (i) => odd[i]); for (let i = 0; i < N; i++) if (odd[i] && area[label[i]] > whole * 0.05) x[i] = 1 - yes;
  }
  // кусок в стороне, про который модель скорее думает, что это фон: другая туфля, тень того же цвета
  const { label, area } = regions(w, h, (i) => x[i] > 0.4), sum = new Float64Array(area.length);
  for (let i = 0; i < N; i++) if (kind[i] === 1) sum[label[i]] += 1e9;
  for (let q = 0; q < n; q++) sum[label[band[q]]] += said[q];
  for (let i = 0; i < N; i++) if (label[i] && sum[label[i]] < area[label[i]] * 0.5) x[i] = 0;
  const sure = new Float32Array(N); for (let q = 0; q < n; q++) sure[band[q]] = said[q];
  comb(x, w, h, Math.round(cell * 0.4), (cell * 2.6) ** 2, (i) => (kind[i] === 1 ? 1 : sure[i]));
  return edge(x, w, h);
}
// Убирает тонкие короткие заусенцы: волоски, полоску пола, тени между пальцами. Длинные ремешки остаются, а короткая
// перемычка между двумя частями вещи — только если модель считает её вещью (said — уверенность модели)
function comb(x, w, h, r, most, said, where) {
  if (r < 1) return;
  const N = x.length, on = new Float32Array(N); for (let i = 0; i < N; i++) on[i] = x[i] > 0.5 ? 1 : 0;
  const core = box(on, w, h, r); for (let i = 0; i < N; i++) core[i] = core[i] > 0.999 ? 1 : 0;
  const thick = box(core, w, h, r), slim = new Uint8Array(N); let any = 0; for (let i = 0; i < N; i++) if (on[i] && thick[i] < 1e-4) { slim[i] = 1; any = 1; }
  if (!any) return;
  const { label, area } = regions(w, h, (i) => slim[i]), n = area.length, sum = new Float64Array(n), rim = Array.from({ length: n }, () => null);
  for (let i = 0; i < x.length; i++) {
    const l = label[i]; if (!l || area[l] >= most) continue; sum[l] += said(i);
    for (const j of [i - 1, i + 1, i - w, i + w]) if (thick[j] >= 1e-4 && x[j] > 0.5) { const X = i % w, Y = (i / w) | 0, b = (rim[l] ||= [X, X, Y, Y]); if (X < b[0]) b[0] = X; if (X > b[1]) b[1] = X; if (Y < b[2]) b[2] = Y; if (Y > b[3]) b[3] = Y; }
  }
  const drop = area.map((a, l) => { if (!l || a >= most) return false; const b = rim[l], wide = b ? Math.hypot(b[1] - b[0], b[3] - b[2]) : 0; return wide < (2 * r + 1) * 2 || sum[l] < a * 0.5; });
  for (let i = 0; i < x.length; i++) if (drop[label[i]] && (!where || where[i] > 0)) x[i] = 0;
}
// Из плавной доли 0..1 делает маску с чистой кромкой в пару точек
function edge(x, w, h) {
  for (let i = 0; i < x.length; i++) { const t = (x[i] - 0.42) / 0.16; x[i] = t < 0 ? 0 : t > 1 ? 1 : t; }
  const v = box(box(x, w, h, 1), w, h, 1), out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) { let t = (v[i] - 0.46) / 0.44; t = t < 0 ? 0 : t > 1 ? 1 : t; out[i] = Math.round(t * t * (3 - 2 * t) * 255); }
  return out;
}

// Фото из магазина на ровном фоне: просветы между каблуками или под ремешком такого же цвета, как фон. Модель в них
// сомневается, а в настоящей белой вещи уверена, по этому и отличаем (raw — её ответ до закрытия щелей)
function gaps(p, raw, px, w, h) {
  const seen = [[], [], []]; let n = 0, same = 0;
  for (let i = 0; i < p.length; i += 7) if (p[i] < 0.02) for (let c = 0; c < 3; c++) seen[c].push(px[i * 4 + c]);
  if (seen[0].length < 500) return;
  const tone = seen.map((v) => v.slice().sort((a, b) => a - b)[v.length >> 1]), like = (r, g, b) => Math.hypot(r - tone[0], g - tone[1], b - tone[2]);
  for (let i = 0; i < seen[0].length; i++) { n++; if (like(seen[0][i], seen[1][i], seen[2][i]) < 12) same++; }
  if (same < n * 0.85) return; // фон неровный, цвету верить нельзя
  const { label, area } = regions(w, h, (i) => p[i] > 0.02 && like(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < 10), sum = new Float64Array(area.length), full = upscale(raw, w, h);
  for (let i = 0; i < p.length; i++) sum[label[i]] += full[i];
  for (let i = 0; i < p.length; i++) { const l = label[i]; if (l && area[l] > w * h * 1e-4 && sum[l] < area[l] * 0.75) p[i] = 0; }
}

async function cut({ w, h, rgba }) {
  const px = new Uint8ClampedArray(rgba), s = await model("u2netp");
  const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", toInput(px, w, h), [1, 3, SIDE, SIDE]) });
  const raw = res[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < SIDE * SIDE; i++) { if (raw[i] < lo) lo = raw[i]; if (raw[i] > hi) hi = raw[i]; }
  const small = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < small.length; i++) small[i] = (raw[i] - lo) / (hi - lo || 1);
  const big = upscale(settle(small), w, h); gaps(big, small, px, w, h);
  const out = matte(big, px, w, h, (Math.max(w, h) / SIDE) * 2);
  dropSpecks(out, w, h);
  return { mask: out };
}

/* ---------- Вещь под касанием (MobileSAM) ---------- */
const EYE = 1024, GRID = 256; // вход модели и сетка маски
let eye = null; // рассмотренное фото: пока касаются его, тяжёлая часть считается один раз
async function look({ key, w, h, rgba }) {
  eye = null;
  await unload("u2netp");
  const [enc] = await Promise.all(EYES.map(model));
  const px = new Uint8ClampedArray(rgba), k = EYE / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k), f = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / k - 0.5)), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / k - 0.5)), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, o = (y * W + x) * 3;
      for (let q = 0; q < 3; q++) f[o + q] = (px[a + q] * (1 - tx) + px[b + q] * tx) * (1 - ty) + (px[c + q] * (1 - tx) + px[d + q] * tx) * ty;
    }
  }
  const r = await enc.run({ input_image: new ort.Tensor("float32", f, [H, W, 3]) });
  eye = { key, px, w, h, k, emb: r.image_embeddings, at: null };
}
async function forget() { eye = null; await unload(...EYES); }
// Три варианта вещи под точкой, от меньшего к большему: деталь, вещь целиком, вещь вместе с человеком
async function ask(e, x, y) {
  const T = (a, d) => new ort.Tensor("float32", Float32Array.from(a), d), N = GRID * GRID;
  const r = await (await model("mobilesam-decoder")).run({
    image_embeddings: e.emb, point_coords: T([x * e.k, y * e.k, 0, 0], [1, 2, 2]), point_labels: T([1, -1], [1, 2]),
    mask_input: T(new Float32Array(N), [1, 1, GRID, GRID]), has_mask_input: T([0], [1]), orig_im_size: T([64, 64], [2]),
  });
  const all = r.low_res_masks.data, n = all.length / N;
  return [n - 3, n - 2, n - 1].map((i) => { const m = all.slice(i * N, (i + 1) * N); let s = 0, a = 0, b = 0; for (const v of m) { if (v > 0) s++; if (v > 1) a++; if (v > -1) b++; } return { m, s, firm: a / (b || 1) }; }).sort((a, b) => a.s - b.s);
}
function full(e, logits) {
  const { w, h, k } = e, big = upscale(logits, w, h, (w * k * GRID) / EYE, (h * k * GRID) / EYE, GRID);
  for (let i = 0; i < big.length; i++) big[i] = 1 / (1 + Math.exp(-1.4 * big[i]));
  return matte(big, e.px, w, h, EYE / GRID / k);
}
// Убираем с запасом в точку, иначе по шву остаётся полупрозрачная кайма
function minus(from, part, w, h) {
  const wide = box(Float32Array.from(part, (v) => v / 255), w, h, 2);
  return from.map((v, i) => v * (1 - Math.min(1, Math.max(0, (wide[i] - 0.2) / 0.15))));
}

/* ---------- Кожа: чтобы туфли снимались без ног, а блузка без рук ---------- */
// Цвет клеток сетки в виде [яркость, Cb, Cr] и признак «похоже на кожу»
function tones(e) {
  if (e.tone) return e.tone;
  const { px, w, h, k } = e, c = EYE / GRID / k, col = new Float32Array(GRID * GRID * 3), skin = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy * c < h; gy++) for (let gx = 0; gx * c < w; gx++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.floor(gy * c); y < Math.min(h, (gy + 1) * c); y++) for (let x = Math.floor(gx * c); x < Math.min(w, (gx + 1) * c); x++) { const i = (y * w + x) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    if (!n) continue; r /= n; g /= n; b /= n;
    const i = gy * GRID + gx, Y = 0.299 * r + 0.587 * g + 0.114 * b, cb = 128 + (b - Y) * 0.564, cr = 128 + (r - Y) * 0.713;
    col[i * 3] = Y; col[i * 3 + 1] = cb; col[i * 3 + 2] = cr;
    skin[i] = Y > 45 && cb > 80 && cb < 127 && cr > 135 && cr < 178 && cr - cb > 14 ? 1 : 0;
  }
  return (e.tone = { col, skin });
}
const mean = (col, inside) => { const t = [0, 0, 0]; let n = 0; for (let i = 0; i < GRID * GRID; i++) if (inside(i)) { t[0] += col[i * 3]; t[1] += col[i * 3 + 1]; t[2] += col[i * 3 + 2]; n++; } return n ? t.map((v) => v / n) : null; };
const apart = (a, b) => Math.hypot((a[0] - b[0]) / 3, a[1] - b[1], a[2] - b[2]);
const SAME = 9; // ближе этого цвета считаем одним и тем же
// Маска кожи внутри выделенного (sel — клетки сетки, логиты) или null. at — клетка самой вещи, -1 если неизвестна
async function skinIn(e, sel, at) {
  const { col, skin } = tones(e), N = GRID * GRID, seen = new Uint8Array(N), depth = new Uint8Array(N), c = EYE / GRID / e.k, found = [];
  for (let tries = 0; tries < 10; tries++) {
    // самое «глубокое» место ещё не проверенной кожи: про него и спрашиваем модель
    let best = 0, p = -1;
    for (let i = 0; i < N; i++) { const y = (i / GRID) | 0, x = i % GRID; depth[i] = sel[i] > 0 && skin[i] && !seen[i] ? 1 + Math.min(x ? depth[i - 1] : 0, y ? depth[i - GRID] : 0, x && y ? depth[i - GRID - 1] : 0, 60) : 0; if (depth[i] > best) { best = depth[i]; p = i; } }
    if (best < 3) break;
    const half = (best - 1) / 2, gx = (p % GRID) - half + 0.5, gy = ((p / GRID) | 0) - half + 0.5, opts = await ask(e, gx * c, gy * c);
    let hit = null, top = 0;
    for (const o of opts) {
      if (!o.s || (at >= 0 && o.m[at] > 0)) continue;
      let n = 0; for (let i = 0; i < N; i++) if (o.m[i] > 0 && skin[i]) n++;
      const score = n - 4 * (o.s - n); // чужое в маске кожи дорого: это кусок самой вещи
      if (n / o.s > 0.8 && score > top) { hit = o.m; top = score; }
    }
    if (hit) {
      const own = mean(col, (i) => sel[i] > 0 && !(hit[i] > 0) && !found.some((f) => f[i] > 0)), tone = mean(col, (i) => hit[i] > 0);
      if (!own || apart(own, tone) > SAME) found.push(hit); // одного цвета с вещью: значит, это она и есть
    }
    const done = hit || opts[1].m;
    for (let i = 0; i < N; i++) { const y = (i / GRID) | 0, x = i % GRID; if (done[i] > 0 || Math.max(Math.abs(x - gx), Math.abs(y - gy)) <= half + 1) seen[i] = 1; }
  }
  if (!found.length) return null;
  const out = found[0].slice(); for (const f of found) for (let i = 0; i < N; i++) if (f[i] > out[i]) out[i] = f[i];
  return out;
}
const toGrid = (e, m) => { const g = new Float32Array(GRID * GRID).fill(-1), c = EYE / GRID / e.k; for (let y = 0; (y + 0.5) * c < e.h; y++) for (let x = 0; (x + 0.5) * c < e.w; x++) if (m[Math.floor((y + 0.5) * c) * e.w + Math.floor((x + 0.5) * c)] > 127) g[y * GRID + x] = 1; return g; };
const skinShare = (e, g) => { const { skin } = tones(e); let n = 0, k = 0; for (let i = 0; i < g.length; i++) if (g[i] > 0) { n++; k += skin[i]; } return k / (n || 1); };
// Убирает кожу из выделенного. whole — вещь вместе с человеком, если выделение получено одним касанием
async function strip(e, mask, at, whole) {
  const { w, h, px } = e, { col, skin } = tones(e); let g = toGrid(e, mask), u = await skinIn(e, g, at);
  if (!u && whole && skinShare(e, g) > 0.75) {
    // коснулись самой кожи: берём человека целиком и убираем её. Но если рядом есть кожа другого тона, то выбрана бежевая вещь
    const man = whole(), all = toGrid(e, man), own = mean(col, (i) => g[i] > 0), n = g.reduce((s, v) => s + (v > 0), 0); let other = 0;
    for (let i = 0; i < g.length; i++) if (all[i] > 0 && !(g[i] > 0) && skin[i] && apart([col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], own) > SAME) other++;
    if (other < n * 0.1) { const v = await skinIn(e, all, -1); if (v) { mask = man; g = all; u = v; } }
  }
  if (!u) return mask;
  const part = full(e, u), cell = EYE / GRID / e.k, off = Float32Array.from(part, (v) => v / 255), seam = box(off, w, h, Math.round(cell * 3)), q = off.map((v, i) => (mask[i] / 255) * (1 - v));
  // остатки того же тона вплотную к убранному: край стопы, пальцы между ремешками
  const tone = mean(col, (i) => u[i] > 0), own = mean(col, (i) => g[i] > 0 && !(u[i] > 0)) || [0, 128, 128];
  for (let i = 0; i < q.length; i++) if (q[i] && seam[i] > 0.01) {
    const r = px[i * 4], G = px[i * 4 + 1], b = px[i * 4 + 2], Y = 0.299 * r + 0.587 * G + 0.114 * b, c = [Y, 128 + (b - Y) * 0.564, 128 + (r - Y) * 0.713];
    if (c[2] - c[1] > 12 && apart(c, tone) < apart(c, own)) q[i] = 0;
  }
  // край по шву ищем заново, теперь кожа — это фон; остальной край и стёртое пальцем не трогаем
  const fresh = matte(q, px, w, h, cell * 0.6), x = Float32Array.from(mask, (v, i) => (seam[i] > 0.001 ? Math.min(v, fresh[i]) : v) / 255);
  const c = crop(w, h, 16, (i) => x[i] > 0), out = mask.slice(); if (!c) return out.fill(0);
  const y = c.take(x), sure = c.take(q); comb(y, c.w, c.h, Math.round(cell * 0.9), (cell * 3) ** 2, (i) => sure[i], c.take(seam));
  const smooth = c.put(edge(y, c.w, c.h), new Uint8Array(w * h)); for (let i = 0; i < out.length; i++) if (seam[i] > 0.001) out[i] = Math.min(out[i], smooth[i]);
  return tidy(out, w, h, 0.015);
}
async function tap({ key, x, y, level, from, off, bare }) {
  if (!eye || eye.key !== key) throw new Error("no-look");
  const e = eye, { w, h, k } = e, cell = (v) => Math.min(GRID - 1, Math.floor((v * k * GRID) / EYE));
  if (x == null) return { mask: await strip(e, from, -1) }; // без касания: убрать кожу из того, что уже вырезано
  if (e.at !== x + "," + y) { e.opts = await ask(e, x, y); e.at = x + "," + y; }
  const part = (l) => (e.opts[l].out ||= tidy(full(e, e.opts[l].m), w, h, 0.06));
  if (!off) {
    // обычно вещь целиком — средний вариант. Но если модель в нём плавает («полторы туфли»), берём соседний, в котором она уверена
    if (level == null) { const f = e.opts.map((o) => o.firm); level = f[1] > 0.6 || Math.max(f[0], f[2]) < 0.9 ? 1 : f[2] >= f[0] ? 2 : 0; }
    const add = part(level); let mask = from ? from.map((v, i) => Math.max(v, add[i])) : add.slice();
    if (bare) mask = await strip(e, mask, cell(y) * GRID + cell(x), from ? null : () => part(2).slice());
    const share = skinShare(e, toGrid(e, mask));
    return { mask, level, skin: bare ? 0 : share > 0.75 ? 2 : share > 0.05 ? 1 : 0 };
  }
  if (level == null) { // «джинсы» вместе с блузкой: если уходит почти всё выбранное, берём кусок поменьше
    const eats = (l) => { const q = part(l); let a = 0, n = 0; for (let i = 0; i < q.length; i++) if (from[i] > 127) { n++; if (q[i] > 127) a++; } return a / (n || 1); };
    level = eats(1) > 0.75 && eats(0) < 0.75 ? 0 : 1;
  }
  const mask = minus(from, part(level), w, h);
  dropSpecks(mask, w, h, 0.015);
  let left = 0; for (const v of mask) if (v > 127) left++;
  if (left < w * h * 0.004) mask.fill(0);
  return { mask, level };
}

let chain = Promise.resolve();
self.onmessage = ({ data }) => {
  chain = chain.then(async () => {
    const t = performance.now();
    try {
      const r = await ({ look, tap, forget }[data.op] || cut)(data), ms = () => Math.round(performance.now() - t);
      if (r) self.postMessage({ id: data.id, mask: r.mask.buffer, level: r.level, skin: r.skin, ms: ms() }, [r.mask.buffer]); else self.postMessage({ id: data.id, ms: ms() });
    } catch (e) {
      self.postMessage({ id: data.id, error: String((e && e.message) || e) });
    }
  });
};
