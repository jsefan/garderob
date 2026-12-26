// Вырезает вещь из фона прямо на устройстве: фото никуда не отправляется.
// Вход:  { id, w, h, rgba: ArrayBuffer }  →  выход: { id, mask: ArrayBuffer (w*h, 0..255), ms } или { id, error }
import * as ort from "./vendor/ort.wasm.min.mjs";

const SIDE = 320; // размер входа модели
ort.env.wasm.numThreads = 1; // GitHub Pages не даёт заголовков для многопоточности
ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;

let session = null;
function getSession() {
  if (!session) {
    session = ort.InferenceSession.create(new URL("./vendor/u2netp.onnx", import.meta.url).href, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    session.catch(() => { session = null; }); // не скачалось: следующая попытка начнёт заново
  }
  return session;
}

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

function upscale(src, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(SIDE - 1, Math.max(0, ((y + 0.5) * SIDE) / h - 0.5)), y0 = fy | 0, y1 = Math.min(SIDE - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(SIDE - 1, Math.max(0, ((x + 0.5) * SIDE) / w - 0.5)), x0 = fx | 0, x1 = Math.min(SIDE - 1, x0 + 1), tx = fx - x0;
      const a = src[y0 * SIDE + x0], b = src[y0 * SIDE + x1], c = src[y1 * SIDE + x0], d = src[y1 * SIDE + x1];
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

// Убирает мелкие пятна в стороне от вещи; пара обуви (два крупных куска) остаётся
function dropSpecks(m, w, h) {
  const label = new Int32Array(w * h), stack = new Int32Array(w * h), area = [0];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || m[i] < 40) continue;
    const id = area.length; let top = 0, n = 0;
    stack[top++] = i; label[i] = id;
    while (top) {
      const p = stack[--top], x = p % w; n++;
      if (x > 0 && !label[p - 1] && m[p - 1] >= 40) { label[p - 1] = id; stack[top++] = p - 1; }
      if (x < w - 1 && !label[p + 1] && m[p + 1] >= 40) { label[p + 1] = id; stack[top++] = p + 1; }
      if (p >= w && !label[p - w] && m[p - w] >= 40) { label[p - w] = id; stack[top++] = p - w; }
      if (p < w * (h - 1) && !label[p + w] && m[p + w] >= 40) { label[p + w] = id; stack[top++] = p + w; }
    }
    area.push(n);
  }
  let big = 0; for (const n of area) if (n > big) big = n;
  for (let i = 0; i < w * h; i++) if (!label[i] || area[label[i]] < big * 0.06) m[i] = 0;
}

async function cut({ w, h, rgba }) {
  const px = new Uint8ClampedArray(rgba), s = await getSession();
  const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", toInput(px, w, h), [1, 3, SIDE, SIDE]) });
  const raw = res[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < SIDE * SIDE; i++) { if (raw[i] < lo) lo = raw[i]; if (raw[i] > hi) hi = raw[i]; }
  const small = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < small.length; i++) small[i] = (raw[i] - lo) / (hi - lo || 1);
  const big = upscale(settle(small), w, h), deep = box(big, w, h, Math.max(3, Math.round(Math.max(w, h) / 130)));
  const soft = refine(big, px, w, h), out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) {
    if (deep[i] > 0.985) { out[i] = 255; continue; } // глубоко внутри вещи узор край не портит
    if (deep[i] < 0.015) continue;
    let t = (soft[i] - 0.3) / 0.45; // чуть «поджимаем» край, чтобы не оставалось каймы фона
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    out[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  dropSpecks(out, w, h);
  return out;
}

let chain = Promise.resolve();
self.onmessage = ({ data }) => {
  chain = chain.then(async () => {
    const t = performance.now();
    try {
      const mask = await cut(data);
      self.postMessage({ id: data.id, mask: mask.buffer, ms: Math.round(performance.now() - t) }, [mask.buffer]);
    } catch (e) {
      self.postMessage({ id: data.id, error: String((e && e.message) || e) });
    }
  });
};
