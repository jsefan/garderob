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

// Guided filter: подтягивает грубый край маски к настоящему краю на фото
function refine(mask, px, w, h) {
  const N = w * h, r = Math.max(3, Math.round(Math.max(w, h) / 160)), eps = 4e-4;
  const g = new Float32Array(N), gg = new Float32Array(N), gp = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const v = (px[j] * 0.299 + px[j + 1] * 0.587 + px[j + 2] * 0.114) / 255;
    g[i] = v; gg[i] = v * v; gp[i] = v * mask[i];
  }
  const mg = box(g, w, h, r), mp = box(mask, w, h, r), a = box(gg, w, h, r), b = box(gp, w, h, r);
  for (let i = 0; i < N; i++) {
    const k = (b[i] - mg[i] * mp[i]) / (a[i] - mg[i] * mg[i] + eps);
    a[i] = k; b[i] = mp[i] - k * mg[i];
  }
  const ma = box(a, w, h, r), mb = box(b, w, h, r);
  for (let i = 0; i < N; i++) mask[i] = ma[i] * g[i] + mb[i];
  return mask;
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
// Из грубой маски 0..1 делает точную: край ложится на настоящий край вещи
function sharpen(big, px, w, h) {
  const deep = box(big, w, h, Math.max(3, Math.round(Math.max(w, h) / 130)));
  const soft = refine(big, px, w, h), out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) {
    if (deep[i] > 0.985) { out[i] = 255; continue; } // глубоко внутри вещи узор край не портит
    if (deep[i] < 0.015) continue;
    let t = (soft[i] - 0.3) / 0.45; // чуть «поджимаем» край, чтобы не оставалось каймы фона
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    out[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  return out;
}

async function cut({ w, h, rgba }) {
  const px = new Uint8ClampedArray(rgba), s = await model("u2netp");
  const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", toInput(px, w, h), [1, 3, SIDE, SIDE]) });
  const raw = res[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < SIDE * SIDE; i++) { if (raw[i] < lo) lo = raw[i]; if (raw[i] > hi) hi = raw[i]; }
  const small = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < small.length; i++) small[i] = (raw[i] - lo) / (hi - lo || 1);
  const out = sharpen(upscale(settle(small), w, h), px, w, h);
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
  return [n - 3, n - 2, n - 1].map((i) => { const m = all.slice(i * N, (i + 1) * N); let s = 0; for (const v of m) if (v > 0) s++; return { m, s }; }).sort((a, b) => a.s - b.s);
}
function full(e, logits) {
  const { w, h, k } = e, big = upscale(logits, w, h, (w * k * GRID) / EYE, (h * k * GRID) / EYE, GRID);
  for (let i = 0; i < big.length; i++) big[i] = 1 / (1 + Math.exp(-big[i]));
  return sharpen(big, e.px, w, h);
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
  for (let tries = 0; tries < 8; tries++) {
    // самое «глубокое» место ещё не проверенной кожи: про него и спрашиваем модель
    let best = 0, p = -1;
    for (let i = 0; i < N; i++) { const y = (i / GRID) | 0, x = i % GRID; depth[i] = sel[i] > 0 && skin[i] && !seen[i] ? 1 + Math.min(x ? depth[i - 1] : 0, y ? depth[i - GRID] : 0, x && y ? depth[i - GRID - 1] : 0, 60) : 0; if (depth[i] > best) { best = depth[i]; p = i; } }
    if (best < 4) break;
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
    const all = toGrid(e, whole), own = mean(col, (i) => g[i] > 0), n = g.reduce((s, v) => s + (v > 0), 0); let other = 0;
    for (let i = 0; i < g.length; i++) if (all[i] > 0 && !(g[i] > 0) && skin[i] && apart([col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], own) > SAME) other++;
    if (other < n * 0.1) { const v = await skinIn(e, all, -1); if (v) { mask = whole; g = all; u = v; } }
  }
  if (!u) return mask;
  const part = full(e, u), out = minus(mask, part, w, h);
  // узкие остатки того же тона вплотную к убранному: край стопы, пальцы между ремешками
  const tone = mean(col, (i) => u[i] > 0), own = mean(col, (i) => g[i] > 0 && !(u[i] > 0)) || [0, 128, 128], near = box(Float32Array.from(part, (v) => v / 255), w, h, Math.round(Math.max(w, h) / 90));
  for (let i = 0; i < out.length; i++) if (out[i] && near[i] > 0.02) {
    const r = px[i * 4], G = px[i * 4 + 1], b = px[i * 4 + 2], Y = 0.299 * r + 0.587 * G + 0.114 * b, q = [Y, 128 + (b - Y) * 0.564, 128 + (r - Y) * 0.713];
    if (q[2] - q[1] > 12 && apart(q, tone) < apart(q, own)) out[i] = 0;
  }
  return tidy(out, w, h, 0.015);
}
async function tap({ key, x, y, level, from, off, bare }) {
  if (!eye || eye.key !== key) throw new Error("no-look");
  const e = eye, { w, h, k } = e, cell = (v) => Math.min(GRID - 1, Math.floor((v * k * GRID) / EYE));
  if (x == null) return { mask: await strip(e, from, -1) }; // без касания: убрать кожу из того, что уже вырезано
  if (e.at !== x + "," + y) { e.opts = await ask(e, x, y); e.at = x + "," + y; }
  const part = (l) => (e.opts[l].out ||= tidy(full(e, e.opts[l].m), w, h, 0.06));
  if (!off) {
    level ??= 1; const add = part(level); let mask = from ? from.map((v, i) => Math.max(v, add[i])) : add.slice();
    if (bare) mask = await strip(e, mask, cell(y) * GRID + cell(x), from ? null : part(2).slice());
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
