// Гардероб: шкаф и образы. Всё хранится в IndexedDB на этом устройстве, фото никуда не отправляются.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const any = (a) => a[Math.floor(Math.random() * a.length)];
const pl = (n, one, few, many) => {
  const d = n % 10, h = n % 100;
  return n + " " + (d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many);
};

/* ================= Справочники ================= */
const svg = (d, box = "0 0 24 24", cls = "") => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${d}</svg>`;
const p = (...ds) => ds.map((d) => `<path d="${d}"/>`).join("");
const I = {
  closet: svg(p("M12 9.2V8.4c1.6-.4 2.4-1.4 2.4-2.6A2.4 2.4 0 0 0 9.7 5", "M12 9.2 3.4 15.6c-1 .8-.5 2.4.8 2.4h15.6c1.3 0 1.8-1.6.8-2.4z")),
  stand: svg(p("M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3", "M9.8 7.5c.5 1 1.3 1.5 2.2 1.5s1.700-.5 2.200-1.500l3 1.600-1 2.400-1.200-.4V16.500H9v-5.400l-1.200.4-1-2.400z")),
  looks: svg(p("M4 4h7v9H4zM13 4h7v6h-7zM13 12h7v8h-7zM4 15h7v5H4z")),
  plus: svg(p("M12 5v14M5 12h14")),
  dots: svg('<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>'),
  x: svg(p("M6 6l12 12M18 6 6 18")),
  undo: svg(p("M8 5 4 9l4 4", "M4 9h10a5.500 5.500 0 0 1 0 11h-3")),
  mix: svg(p("M3 7h3.500c5 0 6 10 11 10H21M18.500 14.500 21 17l-2.500 2.500", "M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.600 9.700c1-1.500 2.200-2.700 3.900-2.700H21M18.500 4.500 21 7l-2.500 2.500")),
  pin: svg(p("M9 4h6l-.8 6 3.300 3.500H6.500L9.800 10zM12 13.500V20")),
  flip: svg(p("M12 4v16M9 8 4 17h5zM15 8l5 9h-5z")),
  up: svg(p("M12 4 4 8.500l8 4.500 8-4.500z", "M4 13l8 4.500 8-4.500"), "0 0 24 24"),
  hanger: svg(p("M33 24v-4c4.500-1.200 6.500-4 6.500-7.500a6.500 6.500 0 0 0-12.600-2.200", "M33 24 7 36.500c-2 1-1.500 3.500.8 3.500h50.400c2.300 0 2.800-2.500.8-3.500z"), "0 0 66 42", "hook"),
  clip: svg(p("M33 27v-7c4.500-1.200 6.500-4 6.500-7.500a6.500 6.500 0 0 0-12.600-2.200", "M9 27h48", "M12 25h6v11h-6zM48 25h6v11h-6z"), "0 0 66 42", "hook"),
};
const CATS = [
  { k: "outer", n: "Верхняя одежда", s: "Верхняя", z: 0, box: [480, 680], rod: I.hanger, d: p("m9 3 3 3.500L15 3l4 2.500 1.800 8.500-3 .5V21H6.200v-6.500l-3-.5L5 5.500z", "M12 6.500V21") },
  { k: "top", n: "Верх", s: "Верх", z: 3, box: [480, 470], rod: I.hanger, d: p("M8.500 4c.7 1.600 2 2.400 3.500 2.400s2.800-.8 3.500-2.400L21 7l-2 4.500-2.500-1V20h-9v-9.500L5 11.500 3 7z") },
  { k: "dress", n: "Платья и комбинезоны", s: "Платья", z: 2, box: [540, 1040], rod: I.hanger, d: p("M9 3v3.500L7.500 10 9 12.200 5 21h14l-4-8.800 1.500-2.200L15 6.500V3", "M9 6.500c1 1 2 1.500 3 1.500s2-.5 3-1.500M9 12.200h6") },
  { k: "bottom", n: "Низ", s: "Низ", z: 1, box: [400, 750], rod: I.clip, d: p("M7 3h10l1.500 18h-4.800L12 9l-1.700 12H5.500z", "M6.800 6.500h10.400") },
  { k: "shoes", n: "Обувь", s: "Обувь", z: 4, box: [310, 260], d: p("M3 8v9.500h18V15c0-1.600-1.400-2.300-3-2.700-2.600-.7-4.600-2.200-6-4.300l-2.500 1C7.500 10 5 9.500 3 8z", "M3 14.800h18") },
  { k: "bag", n: "Сумки", s: "Сумки", z: 5, box: [290, 340], d: p("M5 9h14l1.500 11h-17z", "M8.500 9V7.500a3.500 3.500 0 0 1 7 0V9") },
  { k: "acc", n: "Аксессуары", s: "Аксессуары", z: 6, box: [210, 210], d: p("M3 14a4 4 0 1 0 8 0 4 4 0 1 0-8 0M13 14a4 4 0 1 0 8 0 4 4 0 1 0-8 0", "M11 13.500c.6-.6 1.400-.6 2 0M3.200 12.500 6 7M20.800 12.500 18 7") },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.k, c]));
const SINGLE = new Set(["dress", "bottom", "shoes", "bag"]); // в образе по одной
const W = 1000, H = 1250; // координаты образа

/* ================= Хранилище ================= */
let dbp;
const db = () => (dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open("garderob", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("items", { keyPath: "id" });
    r.result.createObjectStore("looks", { keyPath: "id" });
    r.result.createObjectStore("blobs");
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; no(r.error); };
}));
async function tx(store, mode, fn) {
  const t = (await db()).transaction(store, mode), out = fn(t.objectStore(store));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(out && "result" in out ? out.result : undefined);
    t.onerror = t.onabort = () => no(t.error || new Error("Не удалось записать"));
  });
}
const all = (s) => tx(s, "readonly", (o) => o.getAll());
const getB = (k) => tx("blobs", "readonly", (o) => o.get(k));
const saveItem = (it) => tx("items", "readwrite", (o) => o.put(it));
const saveLook = (l) => tx("looks", "readwrite", (o) => o.put(l));

// Ссылки на картинки: «ид:o» фото, «ид:m» маска, «ид:c» вырез, «ид:t» миниатюра, «ид:p»/«ид:q» превью образа
const urls = new Map();
async function urlOf(k) {
  if (!urls.has(k)) { const b = await getB(k); if (!b) return ""; if (!urls.has(k)) urls.set(k, URL.createObjectURL(b)); }
  return urls.get(k);
}
function dropUrl(k) { const u = urls.get(k); if (u) { urls.delete(k); setTimeout(() => URL.revokeObjectURL(u), 4000); } }
async function putB(k, blob) { await tx("blobs", "readwrite", (o) => (blob ? o.put(blob, k) : o.delete(k))); dropUrl(k); }
const img = (k, alt = "", cls = "") => `<img alt="${esc(alt)}" class="${cls}" ${urls.has(k) ? `src="${urls.get(k)}"` : ""} data-k="${k}" draggable="false">`;
const seen = new IntersectionObserver((es) => es.forEach(async (e) => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target);
  const u = await urlOf(e.target.dataset.k); if (u) e.target.src = u;
}), { rootMargin: "400px" });
const hydrate = (root) => $$("img[data-k]:not([src])", root).forEach((i) => seen.observe(i));
function paint(el, html) { el.innerHTML = html; hydrate(el); }

/* ================= Состояние ================= */
const S = { items: [], looks: [], view: "closet", open: null, trayCat: null, cutErr: null, stage: { pieces: [], lid: null, name: "" }, sel: -1, undo: [] };
const live = () => S.items.filter((i) => !i.del);
const inCat = (k) => live().filter((i) => i.cat === k).sort((a, b) => b.at - a.at);
const fresh = () => live().filter((i) => !i.cat).sort((a, b) => a.at - b.at);
const looks = () => S.looks.filter((l) => !l.del).sort((a, b) => b.at - a.at);
const itemOf = (id) => S.items.find((i) => i.id === id && !i.del);
const label = (it) => it.name || (CAT[it.cat] || { s: "Вещь" }).s;

/* ================= Сообщения ================= */
let toastT, toastEnd;
function toast(text, act, fn, ms = act ? 6000 : 2800) {
  const t = $("#toast"), prev = toastEnd; toastEnd = null; clearTimeout(toastT);
  if (prev) prev();
  t.innerHTML = `<span>${esc(text)}</span>${act ? `<button>${esc(act)}</button>` : ""}`;
  const hide = () => { clearTimeout(toastT); try { t.hidePopover(); } catch (e) { t.hidden = true; } };
  try { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } catch (e) { t.hidden = false; }
  if (act) $("button", t).onclick = () => { toastEnd = null; hide(); fn(); };
  toastT = setTimeout(() => { hide(); const f = toastEnd; toastEnd = null; if (f) f(); }, ms);
}
const oops = (what) => (e) => { console.error(e); toast(/quota/i.test(e?.name + e?.message) ? "На телефоне не хватает места" : what); };

/* ================= Картинки ================= */
const cv = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Не удалось сохранить картинку"))), type, q));
async function decode(blob) {
  const u = URL.createObjectURL(blob), im = new Image();
  try { im.src = u; await im.decode(); return im; } finally { URL.revokeObjectURL(u); }
}
function fit(src, sw, sh, max) {
  const k = Math.min(1, max / Math.max(sw, sh)), c = cv(sw * k, sh * k), x = c.getContext("2d");
  x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c;
}
function maskBlob(m, w, h) {
  const c = cv(w, h), d = new ImageData(w, h);
  for (let i = 0; i < m.length; i++) d.data[i * 4 + 3] = m[i];
  c.getContext("2d").putImageData(d, 0, 0); return toBlob(c, "image/png");
}
// Полупрозрачный край хранит цвет фона: подменяем его цветом соседних точек самой вещи
function defringe(px, w, h) {
  let edge = []; const solid = new Uint8Array(w * h);
  const firm = (i) => px[i * 4 + 3] > 246;
  for (let i = 0; i < w * h; i++) { // крайняя плотная точка тоже бывает подкрашена фоном, поэтому образец берём на шаг глубже
    if (!px[i * 4 + 3]) continue; const x = i % w;
    if (firm(i) && (!x || firm(i - 1)) && (x === w - 1 || firm(i + 1)) && (i < w || firm(i - w)) && (i >= w * (h - 1) || firm(i + w))) solid[i] = 1; else edge.push(i);
  }
  for (let pass = 0; pass < 5 && edge.length; pass++) {
    const rest = [], done = [];
    for (const i of edge) {
      const x = i % w; let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy + dx, xx = x + dx;
        if (j < 0 || j >= solid.length || xx < 0 || xx >= w || !solid[j]) continue;
        r += px[j * 4]; g += px[j * 4 + 1]; b += px[j * 4 + 2]; n++;
      }
      if (n) { px[i * 4] = r / n; px[i * 4 + 1] = g / n; px[i * 4 + 2] = b / n; done.push(i); } else rest.push(i);
    }
    done.forEach((i) => (solid[i] = 1)); edge = rest;
  }
}
// Собирает вырез и миниатюру из фото и маски. false, если в маске пусто
async function renderCut(it) {
  const o = await decode(await getB(it.id + ":o")), w = o.naturalWidth, h = o.naturalHeight, mb = await getB(it.id + ":m");
  let c = cv(w, h); const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(o, 0, 0);
  if (mb) {
    const mc = cv(w, h), mx = mc.getContext("2d", { willReadFrequently: true }); mx.drawImage(await decode(mb), 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), m = mx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
    for (let i = 0; i < w * h; i++) {
      const a = (d.data[i * 4 + 3] = m[i * 4 + 3]);
      if (a > 24) { const X = i % w, Y = (i / w) | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; n++; }
    }
    if (n < w * h * 0.004) return false;
    defringe(d.data, w, h); x.putImageData(d, 0, 0);
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
    const t = cv(x1 - x0 + 1, y1 - y0 + 1); t.getContext("2d").drawImage(c, -x0, -y0); c = t;
  }
  const type = mb ? "image/webp" : "image/jpeg";
  it.w = c.width; it.h = c.height; hits.delete(it.id);
  await putB(it.id + ":c", await toBlob(c, type, 0.9));
  await putB(it.id + ":t", await toBlob(fit(c, c.width, c.height, 340), type, 0.88));
  return true;
}

/* ================= Загрузка и вырезание ================= */
async function addFiles(files) {
  files = [...files].filter((f) => !f.type || f.type.startsWith("image/"));
  if (!files.length) return;
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  let bad = 0; const base = Date.now();
  if (files.length > 3) toast("Загружаю " + pl(files.length, "фото", "фото", "фото"));
  for (const [n, f] of files.entries()) {
    try {
      const im = await decode(f), W0 = im.naturalWidth, H0 = im.naturalHeight, long = Math.max(W0, H0) > Math.min(W0, H0) * 1.9; // на скриншоте вещь занимает только часть
      const c = fit(im, W0, H0, long ? 1700 : 1000), w = c.width, h = c.height;
      const it = { id: uid(), cat: null, name: "", at: base + n, st: "new", w, h, rev: 0 };
      if (long && h > w) { it.st = "raw"; it.shot = 1; } // скриншот: сам он верно не вырежется, вещь покажут касанием
      const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) clear++;
      if (clear > w * h * 0.02) { // уже вырезано, например из приложения «Фото»
        const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
        await putB(it.id + ":m", await maskBlob(m, w, h)); it.st = "ok";
      }
      const flat = cv(w, h), fx = flat.getContext("2d"); fx.fillStyle = "#fff"; fx.fillRect(0, 0, w, h); fx.drawImage(c, 0, 0);
      await putB(it.id + ":o", await toBlob(flat, "image/jpeg", 0.9));
      await renderCut(it); await saveItem(it); S.items.push(it);
      if (!$("#dSort").open && !$("dialog[open]")) openSort(); else if ($("#dSort").open) sortCount();
      render(); pump();
    } catch (e) { bad++; console.error(e); if (/quota/i.test(e?.name)) { oops("")(e); return; } }
  }
  if (bad) toast(bad === files.length ? "Не получилось открыть фото" : "Не открылось: " + pl(bad, "фото", "фото", "фото"));
}

let worker, waiting = new Map(), idleT;
function cutAsk(msg, buf) {
  clearTimeout(idleT);
  if (!worker) {
    worker = new Worker(new URL("cut-worker.js" + new URL(import.meta.url).search, import.meta.url), { type: "module" });
    const fail = (m) => { waiting.forEach((q) => q.no(new Error(m))); waiting.clear(); worker?.terminate(); worker = null; };
    worker.onmessage = ({ data }) => { const q = waiting.get(data.id); waiting.delete(data.id); if (q) data.error ? q.no(new Error(data.error)) : q.ok(data.mask && Object.assign(new Uint8Array(data.mask), { level: data.level, skin: data.skin })); cutRest(); };
    worker.onerror = (e) => fail(e.message || "worker");
  }
  const id = uid();
  return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker.postMessage({ ...msg, id, rgba: buf }, buf ? [buf] : []); });
}
// Без дела 25 секунд: освобождаем память телефона. Пока открыт выбор касанием, фото держим наготове
function cutRest() {
  clearTimeout(idleT);
  idleT = setTimeout(() => { if (waiting.size || C.eye) cutRest(); else { worker?.terminate(); worker = null; } }, 25000);
}
function pixels(o) { const w = o.naturalWidth, h = o.naturalHeight, x = cv(w, h).getContext("2d", { willReadFrequently: true }); x.drawImage(o, 0, 0); return x.getImageData(0, 0, w, h).data.buffer; }
async function autoMask(it) {
  const o = await decode(await getB(it.id + ":o")), w = o.naturalWidth, h = o.naturalHeight;
  return { w, h, m: await cutAsk({ w, h }, pixels(o)) };
}
let pumping = false;
async function pump() {
  if (pumping || S.cutErr) return;
  pumping = true;
  try {
    for (;;) {
      const q = live().filter((i) => i.st === "new").sort((a, b) => a.at - b.at), it = q.find((i) => i.id === sortId) || q[0];
      if (!it) break;
      const rev = it.rev, { w, h, m } = await autoMask(it);
      if (it.rev !== rev || it.del) continue; // вещь успели повернуть или удалить
      await putB(it.id + ":m", await maskBlob(m, w, h));
      it.st = "ok";
      if (!(await renderCut(it))) { await putB(it.id + ":m", null); it.st = "raw"; await renderCut(it); }
      await saveItem(it); changed(it.id);
    }
  } catch (e) { console.error(e); S.cutErr = String(e?.message || e); if ($("#dSort").open) renderSort(); }
  pumping = false;
}
function retryCut() { S.cutErr = null; if ($("#dSort").open) renderSort(); pump(); }

// Вещь изменилась: обновить всё, где она видна
async function changed(id) {
  if ($("#dSort").open && sortId === id) renderSort();
  if ($("#dItem").open && itemId === id) renderItem();
  render();
  for (const l of S.looks) if (!l.del && l.pieces.some((q) => q.id === id)) await previewLook(l);
  if (S.view === "looks") renderLooks();
}
async function rotate(it) {
  it.rev++;
  for (const k of [":o", ":m"]) {
    const b = await getB(it.id + k); if (!b) continue;
    const im = await decode(b), c = cv(im.naturalHeight, im.naturalWidth), x = c.getContext("2d");
    x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(im, 0, 0);
    await putB(it.id + k, await toBlob(c, k === ":o" ? "image/jpeg" : "image/png", 0.92));
  }
  await renderCut(it); await saveItem(it); await changed(it.id);
}
function removeItem(it) {
  const n = looks().filter((l) => l.pieces.some((q) => q.id === it.id)).length;
  it.del = Date.now(); saveItem(it).catch(oops("Не удалось удалить")); changed(it.id);
  toast(n ? "Вещь удалена, из " + pl(n, "образа", "образов", "образов") + " тоже" : "Вещь удалена", "Вернуть", () => { delete it.del; saveItem(it); changed(it.id); pump(); });
  toastEnd = () => purge(it);
}
async function purge(it) {
  for (const k of ["o", "m", "c", "t"]) await putB(it.id + ":" + k, null);
  await tx("items", "readwrite", (o) => o.delete(it.id));
  S.items = S.items.filter((i) => i !== it);
  for (const l of S.looks) if (l.pieces.some((q) => q.id === it.id)) { l.pieces = l.pieces.filter((q) => q.id !== it.id); await saveLook(l); }
}

/* ================= Листы ================= */
function openD(d) { if (!d.open) d.showModal(); d.scrollTop = 0; }
$$("dialog.sheet").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => { render(); if (reloadLater) maybeReload(); });
});
const closeX = `<button class="round" data-close aria-label="Закрыть">${I.x}</button>`;
document.addEventListener("click", (e) => { const b = e.target.closest("[data-close]"); if (b) b.closest("dialog").close(); });
const catButtons = (cur) => `<div class="cats">${CATS.map((c) => `<button class="cat" data-cat="${c.k}" ${cur !== undefined ? `aria-pressed="${c.k === cur}"` : ""}>${svg(c.d)}${c.s}</button>`).join("")}</div>`;

/* ---------- Разбор новых вещей ---------- */
let sortId = null, sorted = 0;
function openSort() { sorted = 0; sortId = null; openD($("#dSort")); renderSort(); }
function sortCount() { const h = $("#dSort h2"), n = fresh().length; if (h) h.textContent = n > 1 ? "Осталось разобрать: " + n : "Новая вещь"; }
function renderSort() {
  const d = $("#dSort"), q = fresh(), it = q.find((i) => i.id === sortId) || q[0];
  if (!it) { d.close(); d.innerHTML = ""; sortId = null; if (sorted) toast("В шкафу " + pl(sorted, "новая вещь", "новые вещи", "новых вещей")); return; }
  sortId = it.id;
  const wait = it.st === "new";
  paint(d, `<div class="sh" tabindex="-1" autofocus><h2></h2>${closeX}</div>
    <div class="big">${img(it.id + ":c", "Новая вещь", wait && !S.cutErr ? "busy" : "")}
      ${wait ? (S.cutErr
        ? `<div class="note" role="alert"><span>Фон не убрался. В первый раз для этого нужен интернет.</span><button class="link" data-a="retry">Повторить</button></div>`
        : `<div class="note"><span>Убираю фон…</span></div>`) : ""}
      ${it.st === "raw" ? `<div class="note"><span>${it.shot ? "Это скриншот. Выберите на нём вещь." : "Вещь на фото не нашлась. Покажите её касанием."}</span></div>` : ""}</div>
    <button class="btn soft wide" data-a="only">Убрать человека и лишнее</button>
    <div class="acts"><button class="link" data-a="cut" ${wait && !S.cutErr ? "disabled hidden" : ""}>Подправить вырез</button><button class="link" data-a="rot">Повернуть</button><button class="link quiet" data-a="del">Удалить</button></div>
    <p class="lbl">Куда повесить?</p>${catButtons()}`);
  sortCount(); pickShot(it);
}
// Скриншот сразу открываем на выборе вещи, один раз
const shown = new Set();
function pickShot(it) { if (it.shot && it.st === "raw" && !shown.has(it.id)) { shown.add(it.id); openCut(it, "pick"); } }
$("#dSort").addEventListener("click", async (e) => {
  const b = e.target.closest("button"), it = itemOf(sortId); if (!b || !it) return;
  if (b.dataset.cat) { it.cat = b.dataset.cat; sorted++; sortId = null; saveItem(it).catch(oops("Не удалось сохранить")); renderSort(); render(); }
  else if (b.dataset.a === "retry") retryCut();
  else if (b.dataset.a === "only") openCut(it, "pick");
  else if (b.dataset.a === "cut") openCut(it);
  else if (b.dataset.a === "rot") { b.disabled = true; await rotate(it).catch(oops("Не удалось повернуть")); }
  else if (b.dataset.a === "del") { removeItem(it); sortId = null; renderSort(); }
});

/* ---------- Карточка вещи ---------- */
let itemId = null;
function openItem(id) { itemId = id; renderItem(); openD($("#dItem")); }
function renderItem() {
  const d = $("#dItem"), it = itemOf(itemId); if (!it) { d.close(); return; }
  const used = looks().filter((l) => l.pieces.some((q) => q.id === it.id));
  const cur = document.activeElement?.dataset?.f === "name" ? document.activeElement.value : it.name;
  paint(d, `<div class="sh" tabindex="-1" autofocus><input class="title-in" data-f="name" value="${esc(cur)}" placeholder="Без названия" aria-label="Название вещи" autocomplete="off" enterkeyhint="done" maxlength="60">${closeX}</div>
    <div class="big">${img(it.id + ":c", label(it), it.st === "new" ? "busy" : "")}</div>
    <div class="acts"><button class="link" data-a="cut">Подправить вырез</button><button class="link" data-a="rot">Повернуть</button><button class="link quiet" data-a="del">Удалить</button></div>
    <button class="btn wide" data-a="wear">Собрать образ с этой вещью</button>
    ${used.length ? `<p class="lbl">Уже в образах</p><div class="strip">${used.map((l) => `<button class="look" data-look="${l.id}" aria-label="${esc(l.name || "Образ")}">${img(l.id + ":q")}</button>`).join("")}</div>` : ""}
    <p class="lbl">Где висит</p>${catButtons(it.cat)}`);
}
$("#dItem").addEventListener("change", (e) => { const it = itemOf(itemId); if (it && e.target.dataset.f === "name") { it.name = e.target.value.trim(); saveItem(it).catch(oops("Не удалось сохранить")); } });
$("#dItem").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.f) e.target.blur(); });
$("#dItem").addEventListener("click", async (e) => {
  const b = e.target.closest("button"), it = itemOf(itemId); if (!b || !it) return;
  if (b.dataset.cat) { it.cat = b.dataset.cat; saveItem(it).catch(oops("Не удалось сохранить")); $$("[data-cat]", $("#dItem")).forEach((q) => q.setAttribute("aria-pressed", q === b)); }
  else if (b.dataset.look) { $("#dItem").close(); openLook(b.dataset.look); }
  else if (b.dataset.a === "cut") openCut(it);
  else if (b.dataset.a === "rot") { b.disabled = true; await rotate(it).catch(oops("Не удалось повернуть")); b.disabled = false; }
  else if (b.dataset.a === "del") { $("#dItem").close(); removeItem(it); }
  else if (b.dataset.a === "wear") { $("#dItem").close(); snap(); S.stage = { pieces: [], lid: null, name: "" }; S.sel = -1; go("try"); putOn(it, true); }
});

/* ================= Шкаф ================= */
function renderCloset() {
  const v = $("#vCloset"), n = live().length, news = fresh().length, keep = new Map($$(".line", v).map((l) => [l.dataset.k, l.scrollLeft]));
  const head = `<header class="top"><h1>Гардероб</h1><button class="round" data-a="menu" aria-label="Меню">${I.dots}</button>${n ? `<button class="btn" data-a="add">${I.plus}Добавить</button>` : ""}</header>`;
  if (!n) {
    paint(v, head + `<div class="empty"><div class="rod"><div class="line">${I.hanger.repeat(3)}</div></div>
      <h2>Шкаф пока пустой</h2><p>Снимайте вещи по одной при дневном свете: на кровати, на полу или на вешалке. Фон уберётся сам.</p>
      <button class="btn" data-a="add">${I.plus}Добавить фото</button></div>`);
    return;
  }
  paint(v, head
    + (news ? `<button class="news" data-a="sort"><span>Не разобрано: <b>${news}</b></span><span class="btn">Разобрать</span></button>` : "")
    + CATS.map((c) => {
      const l = inCat(c.k); if (!l.length) return "";
      const open = S.open === c.k, h = `<button class="rail-h" data-open="${c.k}" aria-expanded="${open}"><h2>${c.n}</h2><span>${l.length}</span><i>${open ? "Свернуть" : l.length > 3 ? "Все" : ""}</i></button>`;
      const one = (it, cls, pre = "") => `<button class="${cls}" data-item="${it.id}" aria-label="${esc(label(it))}">${pre}${img(it.id + ":t", "", it.st === "new" ? "busy" : "")}</button>`;
      return `<section class="rail">${h}${open ? `<div class="grid">${l.map((it) => one(it, "tile")).join("")}</div>`
        : c.rod ? `<div class="rod"><div class="line" data-k="${c.k}">${l.map((it) => one(it, "hung" + (c.k === "bottom" ? " b" : ""), c.rod)).join("")}</div></div>`
        : `<div class="shelf"><div class="line" data-k="${c.k}">${l.map((it) => one(it, "stood")).join("")}</div></div>`}</section>`;
    }).join(""));
  $$(".line", v).forEach((l) => { if (keep.has(l.dataset.k)) l.scrollLeft = keep.get(l.dataset.k); });
}
$("#vCloset").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.item) openItem(b.dataset.item);
  else if (b.dataset.open) { S.open = S.open === b.dataset.open ? null : b.dataset.open; renderCloset(); $(`[data-open="${b.dataset.open}"]`)?.focus({ preventScroll: true }); }
  else if (b.dataset.a === "add") openAdd();
  else if (b.dataset.a === "sort") openSort();
  else if (b.dataset.a === "menu") openMenu();
});
function openAdd() {
  $("#dAdd").innerHTML = `<div class="sh" tabindex="-1" autofocus><h2>Добавить вещи</h2>${closeX}</div>
    <button class="mrow" data-a="pick"><b>Фото с телефона</b><span>Из галереи или сразу с камеры. Можно выбрать несколько.</span></button>
    <button class="mrow" data-a="paste"><b>Скопированная картинка</b><span>В магазине подержите палец на фото вещи, нажмите «Скопировать», потом сюда.</span></button>
    <p class="tip">Если картинка в магазине не копируется, сделайте скриншот и возьмите его из галереи. Модель и всё лишнее уберёте на следующем шаге.</p>`;
  openD($("#dAdd"));
}
$("#dAdd").addEventListener("click", (e) => {
  const a = e.target.closest("button[data-a]")?.dataset.a;
  if (a === "pick") { $("#dAdd").close(); $("#pick").click(); }
  if (a === "paste") pasteImage();
});
async function pasteImage() {
  try {
    const got = []; let link = false;
    for (const c of await navigator.clipboard.read()) {
      const t = c.types.find((q) => q.startsWith("image/"));
      if (t) got.push(new File([await c.getType(t)], "paste", { type: t }));
      else if (c.types.includes("text/uri-list") || (c.types.includes("text/plain") && /^\s*https?:\/\/\S+\s*$/.test(await (await c.getType("text/plain")).text()))) link = true;
    }
    if (!got.length) { toast(link ? "Скопирована ссылка, а нужна сама картинка: подержите палец на фото" : "Картинка не скопирована", "", null, 4500); return; }
    $("#dAdd").close(); addFiles(got);
  } catch (err) { console.warn(err); toast("Не получилось вставить. Попробуйте скопировать картинку ещё раз"); }
}
$("#pick").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; addFiles(f); });

/* ================= Примерка ================= */
const stage = $("#stage"), frame = $("#frame"), nodes = new Map();
const catOf = (q) => itemOf(q.id)?.cat || "acc";
const sizeOf = (q) => {
  const it = itemOf(q.id), [bw, bh] = CAT[catOf(q)].box, a = it.w / it.h, w = Math.min(bw, bh * a);
  return { w: w * q.k, h: (w * q.k) / a };
};
const state = () => JSON.stringify({ st: S.stage, sel: S.sel });
function snap(s = state()) { S.undo.push(s); if (S.undo.length > 60) S.undo.shift(); }
function keepDraft() { try { localStorage.setItem("g.stage", JSON.stringify(S.stage)); } catch (e) { /* черновик не критичен */ } }

// Раскладка по местам: верх над низом, обувь внизу, сумка и мелочи сбоку. То, что сдвинули руками, не трогаем
function arrange(P) {
  const has = (c) => P.some((q) => catOf(q) === c), first = (c) => P.find((q) => catOf(q) === c), n = {};
  const outer = has("outer"), body = has("top") || has("bottom") || has("dress"), side = has("shoes") || has("bag") || has("acc");
  const cx = outer ? 600 : side ? 380 : 500, topH = has("top") ? sizeOf(first("top")).h : 0;
  for (const q of P) {
    const c = catOf(q), i = (n[c] = (n[c] ?? -1) + 1), { h } = sizeOf(q); if (q.m) continue;
    let x = cx, y = 625;
    if (c === "outer") { x = (body ? 270 : 420) + i * 50; y = 50 + h / 2; }
    else if (c === "top") { x += i * 60; y = has("bottom") || has("dress") ? 60 + h / 2 + i * 40 : 520; }
    else if (c === "bottom") y = topH ? Math.min(1230 - h / 2, 60 + topH * 0.8 + h / 2) : 625;
    else if (c === "shoes") { x = outer ? 235 : body ? 800 : 500; y = 1205 - h / 2; }
    else if (c === "bag") { x = outer ? 835 : 805; y = 690; }
    else if (c === "acc") { const [dx, yy] = [[0, 160], [0, 390], [-10, 940], [-200, 130]][i % 4]; x = (outer ? 870 : 810) + dx; y = yy; }
    q.x = x; q.y = y;
  }
}
function place(P, q) { const z = CAT[catOf(q)].z; let i = P.length; while (i > 0 && CAT[catOf(P[i - 1])].z > z) i--; P.splice(i, 0, q); return i; }
const piece = (it) => ({ id: it.id, x: 500, y: 625, k: 1, r: 0, f: 0 });

function putOn(it, noSnap) {
  const P = S.stage.pieces, at = P.findIndex((q) => q.id === it.id);
  if (!noSnap) snap();
  let gone = "";
  if (at >= 0) { P.splice(at, 1); S.sel = -1; }
  else {
    const cur = P[S.sel], old = cur && catOf(cur) === it.cat ? cur : SINGLE.has(it.cat) ? P.find((q) => catOf(q) === it.cat) : null, q = piece(it);
    if (old) {
      if (old.m) Object.assign(q, { x: old.x, y: old.y, k: old.k, r: old.r, m: 1 });
      if (old.pin) q.pin = 1;
      P[P.indexOf(old)] = q; S.sel = P.indexOf(q);
    } else {
      const drop = it.cat === "dress" ? ["top", "bottom"] : it.cat === "bottom" ? ["dress"] : [];
      const out = P.filter((o) => drop.includes(catOf(o)) && !o.pin);
      if (out.length) { gone = it.cat === "dress" ? "Верх и низ сняты" : "Платье снято"; out.forEach((o) => P.splice(P.indexOf(o), 1)); }
      S.sel = place(P, q);
    }
  }
  arrange(P); drawStage(); renderTray(); keepDraft();
  if (gone) toast(gone, "Вернуть", undo);
}
function mix() {
  const P = S.stage.pieces, pins = P.filter((q) => q.pin && itemOf(q.id)), was = new Set(P.map((q) => q.id)), kept = (c) => pins.some((q) => catOf(q) === c);
  const pool = (c) => { const l = inCat(c), n = l.filter((i) => !was.has(i.id)); return n.length ? n : l; };
  const add = (c) => { if (!kept(c) && pool(c).length) out.push(piece(any(pool(c)))); }, out = [];
  const D = inCat("dress").length, T = inCat("top").length, B = inCat("bottom").length;
  const dress = kept("dress") || (!kept("top") && !kept("bottom") && D && (!T || !B || Math.random() < D / (D + Math.min(T, B))));
  if (dress) add("dress"); else { add("bottom"); add("top"); }
  add("shoes"); if (Math.random() < 0.75) add("bag"); if (Math.random() < 0.5) add("acc");
  if (P.some((q) => catOf(q) === "outer")) add("outer");
  if (!out.length) { toast(live().length ? "Всё закреплено, менять нечего" : "Сначала добавьте вещи в шкаф"); return; }
  snap(); S.stage.pieces = []; S.sel = -1;
  [...pins, ...out].forEach((q) => place(S.stage.pieces, q));
  arrange(S.stage.pieces); drawStage(); renderTray(); keepDraft();
}
function undo() {
  const s = S.undo.pop(); if (!s) return;
  const o = JSON.parse(s); S.stage = o.st; S.stage.pieces = S.stage.pieces.filter((q) => itemOf(q.id)); S.sel = Math.min(o.sel, S.stage.pieces.length - 1);
  $("#lookName").value = S.stage.name; drawStage(); renderTray(); keepDraft();
}

const matrix = (q, s, u) => `translate(${q.x * u}px,${q.y * u}px) rotate(${q.r}rad) translate(${(-s.w * u) / 2}px,${(-s.h * u) / 2}px)`;
function drawStage() {
  const u = stage.clientWidth / W; if (!u) return;
  const P = (S.stage.pieces = S.stage.pieces.filter((q) => itemOf(q.id))), ids = new Set(P.map((q) => q.id));
  if (S.sel >= P.length) S.sel = -1;
  nodes.forEach((n, id) => { if (!ids.has(id)) { n.remove(); nodes.delete(id); } });
  P.forEach((q, i) => {
    const k = q.id + ":c"; let n = nodes.get(q.id);
    if (!n) {
      n = document.createElement("div"); n.className = "piece in"; n.innerHTML = '<img alt="" draggable="false">';
      nodes.set(q.id, n); stage.insertBefore(n, frame);
    }
    if (!urls.has(k) || n.dataset.u !== urls.get(k)) urlOf(k).then((src) => { if (src && n.dataset.u !== src) { n.dataset.u = src; n.firstChild.src = src; loadHit(q.id); } });
    const s = sizeOf(q); n.style.width = s.w * u + "px"; n.style.height = s.h * u + "px"; n.style.zIndex = 0;
    n.style.transform = matrix(q, s, u); n.firstChild.style.transform = q.f ? "scaleX(-1)" : ""; n.classList.toggle("flip", !!q.f);
    n.style.order = i;
  });
  // порядок слоёв = порядок в DOM
  P.forEach((q) => { const n = nodes.get(q.id); if (n.nextSibling !== frame) stage.insertBefore(n, frame); });
  const cur = P[S.sel], mb = $("#bMix"); frame.hidden = !cur; $("#selBar").hidden = !cur;
  if (mb.dataset.on !== String(!!cur)) { mb.dataset.on = !!cur; mb.classList.toggle("small", !!cur); mb.innerHTML = I.mix + (cur ? "" : "Перемешать"); }
  if (cur) {
    const s = sizeOf(cur); frame.style.width = s.w * u + "px"; frame.style.height = s.h * u + "px"; frame.style.transform = matrix(cur, s, u);
    const bar = (a, t, ic, on) => `<button class="round" data-a="${a}" aria-label="${t}" title="${t}" ${on === undefined ? "" : `aria-pressed="${on}"`}>${ic}</button>`;
    $("#selBar").innerHTML = bar("pin", "Закрепить, чтобы не менялась при перемешивании", I.pin, !!cur.pin) + bar("flip", "Отразить", I.flip) + bar("up", "На слой выше", I.up) + bar("off", "Снять с образа", I.x);
  }
  const hint = $("#stageHint"); hint.hidden = !!P.length;
  hint.textContent = live().some((i) => i.cat) ? "Выберите вещи внизу или нажмите «Перемешать»" : "Здесь собираются образы. Сначала добавьте вещи в шкаф.";
  $("#bUndo").disabled = !S.undo.length; $("#bSave").disabled = !P.length; $("#bNew").hidden = !P.length && !S.stage.lid;
}
$("#selBar").addEventListener("click", (e) => {
  const a = e.target.closest("button")?.dataset.a, P = S.stage.pieces, q = P[S.sel]; if (!a || !q) return;
  snap();
  if (a === "pin") { q.pin ? delete q.pin : (q.pin = 1); if (q.pin) toast("Закреплено: при перемешивании вещь останется"); }
  if (a === "flip") q.f = q.f ? 0 : 1;
  if (a === "up") { P.splice(S.sel, 1); S.sel = S.sel >= P.length ? 0 : S.sel + 1; P.splice(S.sel, 0, q); } // с самого верха уходит вниз
  if (a === "off") { P.splice(S.sel, 1); S.sel = -1; arrange(P); }
  drawStage(); renderTray(); keepDraft();
});

// Попадание считаем по непрозрачным точкам вещи, а не по прямоугольнику
const hits = new Map();
async function loadHit(id) {
  if (hits.has(id)) return; const b = await getB(id + ":t"); if (!b) return;
  const im = await decode(b), c = fit(im, im.naturalWidth, im.naturalHeight, 72);
  hits.set(id, { w: c.width, h: c.height, d: c.getContext("2d").getImageData(0, 0, c.width, c.height).data });
}
function local(q, pt) { const c = Math.cos(-q.r), s = Math.sin(-q.r), dx = pt.x - q.x, dy = pt.y - q.y; return { x: dx * c - dy * s, y: dx * s + dy * c }; }
function touches(q, pt, pad, boxOnly) {
  const s = sizeOf(q), l = local(q, pt), b = l.y / s.h + 0.5; let a = l.x / s.w + 0.5;
  if (q.f) a = 1 - a;
  const m = hits.get(q.id), px = pad / s.w, py = pad / s.h;
  if (a < -px || a > 1 + px || b < -py || b > 1 + py) return false;
  if (!m || boxOnly) return true;
  const X = Math.round(a * m.w), Y = Math.round(b * m.h), R = Math.ceil(px * m.w);
  for (let y = Math.max(0, Y - R); y <= Math.min(m.h - 1, Y + R); y++) for (let x = Math.max(0, X - R); x <= Math.min(m.w - 1, X + R); x++) if (m.d[(y * m.w + x) * 4 + 3] > 60) return true;
  return false;
}
function hitAt(pt, pad) { const P = S.stage.pieces; for (let i = P.length - 1; i >= 0; i--) if (touches(P[i], pt, pad)) return i; return -1; }
function choose(i) { S.sel = i; S.trayCat = catOf(S.stage.pieces[i]); drawStage(); renderTray(); }
const ptrs = new Map(); let g = null;
const at = (e) => { const r = stage.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.width) * W }; };
const snapR = (r) => { r = Math.atan2(Math.sin(r), Math.cos(r)); return Math.abs(r) < 0.06 ? 0 : r; };
stage.addEventListener("pointerdown", (e) => {
  if (ptrs.size > 1) return;
  if (document.activeElement === $("#lookName")) $("#lookName").blur();
  try { stage.setPointerCapture(e.pointerId); } catch (err) { /* указатель уже отпущен */ }
  const pt = at(e); ptrs.set(e.pointerId, pt);
  const P = S.stage.pieces, before = state();
  if (ptrs.size === 1) {
    if (e.target.closest(".hnd") && P[S.sel]) { const q = P[S.sel]; g = { t: "turn", q, o: { ...q }, d: Math.hypot(pt.x - q.x, pt.y - q.y), a: Math.atan2(pt.y - q.y, pt.x - q.x), before }; return; }
    let i = hitAt(pt, 0); if (i < 0) i = hitAt(pt, 16);
    // выбранную вещь можно двигать, даже если она лежит под другой; короткий тап выбирает верхнюю
    const prev = S.sel, to = i; if (P[prev] && touches(P[prev], pt, 0)) i = prev;
    if (i < 0) { g = { t: "none", start: pt }; return; }
    if (prev !== i) choose(i);
    g = { t: "drag", q: P[i], o: { ...P[i] }, start: pt, before, prev, to };
  } else if (P[S.sel]) {
    const [a, b] = [...ptrs.values()];
    // первый палец мог лечь на соседнюю вещь: щипок относится к той, что была выбрана
    if (g?.t === "drag" && !g.moved && P[g.prev] && g.prev !== S.sel && touches(P[g.prev], { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 0, true)) choose(g.prev);
    const q = P[S.sel];
    g = { t: "pinch", q, o: { ...q }, d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, before: g?.moved ? null : before, moved: g?.moved };
  }
});
stage.addEventListener("pointermove", (e) => {
  if (!ptrs.has(e.pointerId) || !g) return;
  const pt = at(e); ptrs.set(e.pointerId, pt); const { q, o } = g;
  if (g.t === "none") { if (Math.hypot(pt.x - g.start.x, pt.y - g.start.y) > 14) g.moved = true; return; }
  if (g.t === "drag" && !g.moved && Math.hypot(pt.x - g.start.x, pt.y - g.start.y) < 9) return;
  if (!g.moved) { g.moved = true; if (g.before) snap(g.before); }
  else if (g.before) g.before = null;
  if (g.t === "drag") { q.x = clamp(o.x + pt.x - g.start.x, 0, W); q.y = clamp(o.y + pt.y - g.start.y, 0, H); }
  if (g.t === "turn") { q.k = clamp((o.k * Math.hypot(pt.x - o.x, pt.y - o.y)) / (g.d || 1), 0.25, 3); q.r = snapR(o.r + Math.atan2(pt.y - o.y, pt.x - o.x) - g.a); }
  if (g.t === "pinch" && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    q.k = clamp((o.k * Math.hypot(b.x - a.x, b.y - a.y)) / (g.d || 1), 0.25, 3); q.r = snapR(o.r + Math.atan2(b.y - a.y, b.x - a.x) - g.a);
    q.x = clamp(o.x + (a.x + b.x) / 2 - g.c.x, 0, W); q.y = clamp(o.y + (a.y + b.y) / 2 - g.c.y, 0, H);
  }
  q.m = 1; drawStage();
});
const lift = (e) => {
  if (!ptrs.delete(e.pointerId) || !g) return;
  if (ptrs.size === 1 && g.t === "pinch") { const [pt] = ptrs.values(); g = { t: "drag", q: g.q, o: { ...g.q }, start: pt, moved: true }; return; }
  if (ptrs.size) return;
  if (g.t === "none" && !g.moved && e.type === "pointerup" && S.sel >= 0) { S.sel = -1; drawStage(); }
  if (g.t === "drag" && !g.moved && e.type === "pointerup" && g.to >= 0 && g.to !== S.sel) choose(g.to);
  if (g.moved && g.t !== "none") keepDraft();
  g = null;
};
stage.addEventListener("pointerup", lift); stage.addEventListener("pointercancel", lift);
stage.addEventListener("wheel", (e) => {
  const q = S.stage.pieces[S.sel]; if (!q) return; e.preventDefault();
  if (!stage._w) snap(); clearTimeout(stage._w); stage._w = setTimeout(() => { stage._w = 0; keepDraft(); }, 400);
  q.k = clamp(q.k * Math.exp(-e.deltaY / 600), 0.25, 3); q.m = 1; drawStage();
}, { passive: false });
new ResizeObserver(() => drawStage()).observe(stage);

function renderTray() {
  const cats = CATS.filter((c) => inCat(c.k).length), on = new Set(S.stage.pieces.map((q) => q.id)), box = $("#trayItems"), same = box.dataset.k === S.trayCat, sl = box.scrollLeft;
  if (!cats.some((c) => c.k === S.trayCat)) S.trayCat = (cats.find((c) => c.k === "top") || cats[0])?.k || null;
  $("#trayCats").innerHTML = cats.map((c) => `<button class="chip" role="tab" data-cat="${c.k}" aria-selected="${c.k === S.trayCat}">${c.s}</button>`).join("");
  paint(box, S.trayCat ? inCat(S.trayCat).map((it) => `<button class="pick" data-item="${it.id}" aria-pressed="${on.has(it.id)}" aria-label="${esc(label(it))}">${img(it.id + ":t")}</button>`).join("") : `<button class="btn soft" data-add>${I.plus}Добавить вещи</button>`);
  box.dataset.k = S.trayCat || ""; if (same) box.scrollLeft = sl; else box.scrollLeft = 0;
  $('#trayCats [aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
$("#trayCats").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (b) { S.trayCat = b.dataset.cat; renderTray(); } });
$("#trayItems").addEventListener("click", (e) => {
  if (e.target.closest("[data-add]")) { openAdd(); return; }
  const it = itemOf(e.target.closest("[data-item]")?.dataset.item); if (it) putOn(it);
});
$("#bUndo").innerHTML = I.undo; $("#bUndo").onclick = undo;
$("#bMix").onclick = mix;
$("#bNew").onclick = () => { snap(); S.stage = { pieces: [], lid: null, name: "" }; S.sel = -1; $("#lookName").value = ""; drawStage(); renderTray(); keepDraft(); };
$("#lookName").addEventListener("input", (e) => { S.stage.name = e.target.value; keepDraft(); });
$("#lookName").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
$("#bSave").onclick = async () => {
  const st = S.stage; if (!st.pieces.length) return;
  $("#bSave").disabled = true;
  try {
    let l = S.looks.find((q) => q.id === st.lid && !q.del); const isNew = !l;
    if (isNew) l = { id: uid(), at: Date.now() };
    l.name = st.name.trim(); l.pieces = JSON.parse(JSON.stringify(st.pieces));
    await previewLook(l); await saveLook(l);
    if (isNew) S.looks.push(l);
    st.lid = l.id; S.sel = -1; keepDraft(); drawStage();
    toast(isNew ? "Образ сохранён" : "Изменения сохранены", "Открыть", () => { go("looks"); openLook(l.id); }, 4000);
  } catch (e) { oops("Не удалось сохранить образ")(e); }
  $("#bSave").disabled = false;
};

/* ================= Образы ================= */
async function previewLook(l) {
  const c = cv(W, H), x = c.getContext("2d"); x.fillStyle = "#DFE7EE"; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high";
  for (const q of l.pieces) {
    if (!itemOf(q.id)) continue; const b = await getB(q.id + ":c"); if (!b) continue;
    const im = await decode(b), s = sizeOf(q); x.save(); x.translate(q.x, q.y); x.rotate(q.r); if (q.f) x.scale(-1, 1);
    x.shadowColor = "rgba(28,34,48,.2)"; x.shadowBlur = 10; x.shadowOffsetY = 5; x.drawImage(im, -s.w / 2, -s.h / 2, s.w, s.h); x.restore();
  }
  await putB(l.id + ":p", await toBlob(c, "image/jpeg", 0.9)); await putB(l.id + ":q", await toBlob(fit(c, W, H, 520), "image/jpeg", 0.86));
}
function renderLooks() {
  const l = looks();
  paint($("#vLooks"), `<header class="top"><h1>Образы</h1></header>` + (l.length
    ? `<div class="looks">${l.map((o) => `<button class="look" data-look="${o.id}" aria-label="${esc(o.name || "Образ без названия")}">${img(o.id + ":q")}${o.name ? `<span>${esc(o.name)}</span>` : ""}</button>`).join("")}</div>`
    : `<div class="empty"><h2>Образов пока нет</h2><p>Соберите первый в «Примерке» и сохраните: он появится здесь.</p><button class="btn" data-try>Собрать образ</button></div>`));
}
$("#vLooks").addEventListener("click", (e) => { if (e.target.closest("[data-try]")) go("try"); const b = e.target.closest("[data-look]"); if (b) openLook(b.dataset.look); });
let lookId = null, lookFile = null;
async function openLook(id) {
  const l = S.looks.find((q) => q.id === id && !q.del); if (!l) return;
  lookId = id; lookFile = null; const d = $("#dLook"), its = l.pieces.map((q) => itemOf(q.id)).filter(Boolean);
  paint(d, `<div class="sh" tabindex="-1" autofocus><input class="title-in" data-f="name" value="${esc(l.name)}" placeholder="Без названия" aria-label="Название образа" autocomplete="off" enterkeyhint="done" maxlength="60">${closeX}</div>
    <div class="big look-big">${img(l.id + ":p", l.name || "Образ")}</div>
    <div class="strip">${its.map((it) => `<button class="pick" data-item="${it.id}" aria-label="${esc(label(it))}">${img(it.id + ":t")}</button>`).join("")}</div>
    <div class="stack"><div class="two"><button class="btn" data-a="edit">Изменить</button><button class="btn soft" data-a="share">Поделиться</button></div>
    <div class="acts" style="margin:0"><button class="link" data-a="copy">Сделать копию</button><button class="link quiet" data-a="del">Удалить</button></div></div>`);
  openD(d);
  const b = await getB(l.id + ":p"); if (b && lookId === id) lookFile = new File([b], "obraz.jpg", { type: "image/jpeg" });
}
$("#dLook").addEventListener("change", (e) => { const l = S.looks.find((q) => q.id === lookId); if (l && e.target.dataset.f) { l.name = e.target.value.trim(); if (S.stage.lid === l.id) { S.stage.name = l.name; $("#lookName").value = l.name; keepDraft(); } saveLook(l).catch(oops("Не удалось сохранить")); renderLooks(); } });
$("#dLook").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.f) e.target.blur(); });
$("#dLook").addEventListener("click", async (e) => {
  const b = e.target.closest("button"), l = S.looks.find((q) => q.id === lookId); if (!b || !l) return; const d = $("#dLook"), a = b.dataset.a;
  if (b.dataset.item) { d.close(); openItem(b.dataset.item); }
  if (a === "edit" || a === "copy") {
    d.close(); snap(); S.stage = { pieces: JSON.parse(JSON.stringify(l.pieces)), lid: a === "edit" ? l.id : null, name: a === "edit" ? l.name : "" }; S.sel = -1; go("try"); keepDraft();
    if (a === "copy") toast("Это копия: исходный образ не изменится");
  }
  if (a === "share" && lookFile) share(lookFile);
  if (a === "del") {
    d.close(); l.del = Date.now(); await saveLook(l); if (S.stage.lid === l.id) { S.stage.lid = null; keepDraft(); } renderLooks();
    toast("Образ удалён", "Вернуть", () => { delete l.del; saveLook(l); renderLooks(); });
    toastEnd = () => purgeLook(l);
  }
});
async function purgeLook(l) { await putB(l.id + ":p", null); await putB(l.id + ":q", null); await tx("looks", "readwrite", (o) => o.delete(l.id)); S.looks = S.looks.filter((q) => q !== l); }
async function share(file) {
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer:coarse)").matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ================= Правка выреза: касанием и кистью ================= */
// picked: в маске уже выбранное касанием (или готовый вырез), до этого в режиме «Выбрать» видно всё фото
const C = { it: null, mode: "erase", undo: [], ptrs: new Map(), turn: 0, eye: null };
const cutC = $("#cutCanvas"), cutX = cutC.getContext("2d");
async function openCut(it, mode) {
  try {
    const o = await decode(await getB(it.id + ":o")), mb = await getB(it.id + ":m"), w = o.naturalWidth, h = o.naturalHeight;
    C.it = it; C.o = o; C.w = w; C.h = h; C.undo = []; C.ptrs.clear(); C.g = null; C.dirty = false; C.full = !mb;
    C.m = cv(w, h); const x = C.m.getContext("2d"); if (mb) x.drawImage(await decode(mb), 0, 0, w, h); else x.fillRect(0, 0, w, h);
    C.base = copyOf(C.m); C.t = cv(w, h); C.z = 1; C.px = 0; C.py = 0; C.cur = null; C.picked = false; C.last = null; C.spot = null; C.eye = null; C.bad = false; C.bare = false; C.skin = 0; C.turn++;
    $("#dCut").showModal(); cutMode(mode || (mb ? "erase" : "pick")); cutSize(); $("#cutAuto").disabled = false;
  } catch (e) { oops("Не удалось открыть фото")(e); }
}
function cutSize() { const r = cutC.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); cutC.width = r.width * d; cutC.height = r.height * d; C.d = d; drawCut(); }
const cutView = () => { const k = Math.min(cutC.width / C.w, cutC.height / C.h) * 0.94 * C.z; return { k, x: cutC.width / 2 - (C.w * k) / 2 + C.px * C.d, y: cutC.height / 2 - (C.h * k) / 2 + C.py * C.d }; };
let cutRaf = 0;
function drawCut() {
  if (cutRaf || !C.o) return;
  cutRaf = requestAnimationFrame(() => {
    cutRaf = 0; const v = cutView(), x = cutX, t = C.t.getContext("2d");
    t.globalCompositeOperation = "copy"; t.drawImage(C.o, 0, 0); t.globalCompositeOperation = "destination-in"; t.drawImage(C.m, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#DFE7EE"; x.fillRect(0, 0, cutC.width, cutC.height);
    x.setTransform(v.k, 0, 0, v.k, v.x, v.y); x.globalAlpha = C.mode === "pick" && !C.picked ? 1 : 0.22; x.drawImage(C.o, 0, 0); x.globalAlpha = 1; if (C.mode !== "pick" || C.picked) x.drawImage(C.t, 0, 0);
    if (C.spot?.x != null) { x.setTransform(1, 0, 0, 1, 0, 0); for (const [r, c, l] of [[17, "#fff", 6], [17, "#A5123E", 3]]) { x.beginPath(); x.arc(v.x + C.spot.x * v.k, v.y + C.spot.y * v.k, r * C.d, 0, 7); x.lineWidth = l * C.d; x.strokeStyle = c; x.stroke(); } }
    if (C.cur && C.mode !== "pick") { x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.arc(C.cur.x * C.d, C.cur.y * C.d, (brush() / 2) * C.d, 0, 7); x.lineWidth = 2 * C.d; x.strokeStyle = "#A5123E"; x.stroke(); }
    $("#cutUndo").disabled = !C.undo.length;
  });
}
const brush = () => +$("#cutSize").value;
function cutMode(m) {
  C.mode = m; $("#dCut").dataset.mode = m; $$("#cutMode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
  if (m === "pick") eyeOn().catch(() => {}); // готовим фото заранее, пока она смотрит
  cutSay(); drawCut();
}
const copyOf = (m) => { const c = cv(C.w, C.h); c.getContext("2d").drawImage(m, 0, 0); return c; };
function cutKeep() { C.undo.push({ m: copyOf(C.m), picked: C.picked, last: C.last, bare: C.bare, skin: C.skin }); if (C.undo.length > 8) C.undo.shift(); C.dirty = true; }
function cutBack() { const u = C.undo.pop(); if (!u) return; C.m = u.m; C.picked = u.picked; C.last = u.last; C.bare = u.bare; C.skin = u.skin; C.turn++; C.spot = null; cutSay(); drawCut(); }
function cutSay() {
  const first = !localStorage.getItem("g.eye");
  $("#cutHint").textContent = C.mode !== "pick" ? "Двумя пальцами можно приблизить и подвинуть."
    : C.bad ? "Не получилось. В первый раз нужен интернет: проверьте его и коснитесь вещи снова."
    : C.spot ? (C.ready ? (C.spot.bare ? "Убираю кожу…" : "Выделяю…") : first ? "Готовлю фото. В первый раз это дольше: скачивается 13 МБ." : "Готовлю фото, несколько секунд…")
    : C.picked && C.skin === 2 ? "Похоже, выбрана кожа. Нажмите «Без кожи», и останется вещь."
    : C.picked && C.skin === 1 ? "Осталась кожа? Нажмите «Без кожи». Другое лишнее уберёт касание."
    : C.picked ? "Коснитесь недостающего, чтобы добавить, или лишнего, чтобы убрать."
    : "Коснитесь вещи, и останется только она.";
  $("#cutScale").classList.toggle("off", !C.picked); $("#cutLess").disabled = !C.last?.level; $("#cutMore").disabled = !C.last || C.last.level === 2; $("#cutBare").disabled = C.bare;
  $("#cutDone").disabled = !!C.spot;
}
/* ---------- Выбор касанием ---------- */
function eyeOn() {
  if (!C.eye) {
    const key = (C.key = uid()); C.ready = false; C.bad = false;
    const p = (C.eye = cutAsk({ op: "look", key, w: C.w, h: C.h }, pixels(C.o)));
    p.then(() => { if (C.eye !== p) return; C.ready = true; try { localStorage.setItem("g.eye", 1); } catch (e) { /* только для подсказки */ } cutSay(); },
      (e) => { console.warn(e); if (C.eye !== p) return; C.eye = null; C.bad = true; C.spot = null; cutSay(); drawCut(); });
  }
  return C.eye;
}
async function askTap(q) {
  for (let again = false; ; again = true) {
    await eyeOn();
    try { return await cutAsk({ op: "tap", key: C.key, ...q }); }
    catch (e) { C.eye = null; if (again) throw e; } // рабочий поток перезапускался: смотрим фото заново
  }
}
const alphaOf = (m) => { const d = m.getContext("2d").getImageData(0, 0, C.w, C.h).data, a = new Uint8Array(C.w * C.h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return a; };
const setMask = (a) => { const d = new ImageData(C.w, C.h); for (let i = 0; i < a.length; i++) d.data[i * 4 + 3] = a[i]; C.m.getContext("2d").putImageData(d, 0, 0); };
// Первое касание оставляет только эту вещь. Дальше: касание вне выбранного добавляет, касание по выбранному убирает.
// q: точка и что было до неё; level задан, когда просят взять меньше или больше; bare — убрать кожу (без точки: из того, что уже есть).
// После «Без кожи» кожа убирается и у всего, что добавят дальше
async function tapCut(q) {
  if (C.bare) q.bare = true;
  const my = ++C.turn, on = () => my === C.turn && $("#dCut").open; C.spot = q; cutSay(); drawCut();
  try {
    const a = await askTap(q); if (!on()) return; C.spot = null;
    const some = a.some((v) => v > 127);
    if (!some && !q.off) toast("Здесь вещь не нашлась, коснитесь другого места");
    else { cutKeep(); if (some) setMask(a); else C.m = copyOf(C.base); C.picked = some; C.last = some && q.x != null ? { ...q, level: a.level } : null; C.bare = !!q.bare && some; C.skin = a.skin || 0; } // убрали всё: выбираем заново, вырез пока прежний
  } catch (e) { console.warn(e); if (!on()) return; C.spot = null; C.bad = true; }
  cutSay(); drawCut();
}
function tapAt(x, y) {
  x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= C.w || y >= C.h) return;
  const from = C.picked ? alphaOf(C.m) : null; tapCut({ x, y, from, off: !!from && from[y * C.w + x] > 127 });
}
const resize = (d) => { const l = C.last; if (l && !C.spot) tapCut({ ...l, level: clamp(l.level + d, 0, 2) }); };
$("#cutBare").onclick = () => { if (!C.spot && C.picked) tapCut(C.last && !C.last.off ? { ...C.last, bare: true } : { from: alphaOf(C.m), bare: true }); };
$("#cutLess").onclick = () => resize(-1); $("#cutMore").onclick = () => resize(1);
function stroke(a, b) {
  const v = cutView(), x = C.m.getContext("2d"), f = (q) => [(q.x * C.d - v.x) / v.k, (q.y * C.d - v.y) / v.k];
  x.globalCompositeOperation = C.mode === "erase" ? "destination-out" : "source-over"; x.strokeStyle = "#000"; x.lineCap = "round"; x.lineWidth = (brush() * C.d) / v.k;
  x.beginPath(); x.moveTo(...f(a)); x.lineTo(...f(b)); x.stroke(); x.globalCompositeOperation = "source-over";
}
const cutAt = (e) => { const r = cutC.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cutC.addEventListener("pointerdown", (e) => {
  if (C.ptrs.size > 1) return; try { cutC.setPointerCapture(e.pointerId); } catch (err) { /* уже отпущен */ }
  const q = cutAt(e); C.ptrs.set(e.pointerId, q);
  if (C.ptrs.size === 1) { C.g = C.mode === "pick" ? { t: "tap", start: q, px: C.px, py: C.py } : { t: "paint", last: q, start: q }; C.cur = q; }
  else {
    if (C.g?.on) cutBack(); // второй палец лёг: это масштаб, а не мазок
    const [a, b] = [...C.ptrs.values()]; C.cur = null;
    C.g = { t: "zoom", d: Math.hypot(b.x - a.x, b.y - a.y), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, z: C.z, px: C.px, py: C.py };
  }
  drawCut();
});
function zoomTo(z, c, z0, px0, py0, dx = 0, dy = 0) {
  z = clamp(z, 1, 8); const cx = c.x - cutC.width / C.d / 2, cy = c.y - cutC.height / C.d / 2, r = z / z0;
  C.z = z; C.px = z === 1 ? 0 : cx - (cx - px0) * r + dx; C.py = z === 1 ? 0 : cy - (cy - py0) * r + dy;
}
cutC.addEventListener("pointermove", (e) => {
  const q = cutAt(e);
  if (!C.ptrs.has(e.pointerId)) { if (e.pointerType === "mouse") { C.cur = q; drawCut(); } return; }
  C.ptrs.set(e.pointerId, q);
  if (C.g?.t === "paint") {
    if (!C.g.on) { if (Math.hypot(q.x - C.g.start.x, q.y - C.g.start.y) < 4) return; cutKeep(); C.last = null; C.g.on = true; }
    stroke(C.g.last, q); C.g.last = q; C.cur = q;
  } else if (C.g?.t === "tap") {
    const dx = q.x - C.g.start.x, dy = q.y - C.g.start.y; if (Math.hypot(dx, dy) > 9) C.g.moved = true;
    if (C.g.moved && C.z > 1) { C.px = C.g.px + dx; C.py = C.g.py + dy; }
  } else if (C.g?.t === "zoom" && C.ptrs.size === 2) {
    const [a, b] = [...C.ptrs.values()], G = C.g;
    zoomTo((G.z * Math.hypot(b.x - a.x, b.y - a.y)) / (G.d || 1), G.c, G.z, G.px, G.py, (a.x + b.x) / 2 - G.c.x, (a.y + b.y) / 2 - G.c.y);
  }
  drawCut();
});
const cutUp = (e) => {
  if (!C.ptrs.delete(e.pointerId)) return;
  if (C.g?.t === "paint") { if (!C.g.on && e.type === "pointerup") { cutKeep(); C.last = null; stroke(C.g.start, { x: C.g.start.x + 0.01, y: C.g.start.y }); } C.g = null; if (e.pointerType !== "mouse") C.cur = null; }
  else if (!C.ptrs.size) {
    if (C.g?.t === "tap" && !C.g.moved && e.type === "pointerup") { const v = cutView(); tapAt((C.g.start.x * C.d - v.x) / v.k, (C.g.start.y * C.d - v.y) / v.k); }
    C.g = null; if (e.pointerType !== "mouse") C.cur = null;
  }
  drawCut();
};
cutC.addEventListener("pointerup", cutUp); cutC.addEventListener("pointercancel", cutUp);
cutC.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !C.ptrs.size) { C.cur = null; drawCut(); } });
cutC.addEventListener("wheel", (e) => { e.preventDefault(); zoomTo(C.z * Math.exp(-e.deltaY / 400), cutAt(e), C.z, C.px, C.py); drawCut(); }, { passive: false });
addEventListener("resize", () => { if ($("#dCut").open) cutSize(); });
$("#cutUndo").innerHTML = I.undo; $("#cutUndo").onclick = cutBack;
$("#cutMode").addEventListener("click", (e) => { const m = e.target.closest("button")?.dataset.m; if (m) cutMode(m); });
$("#cutAll").onclick = () => { cutKeep(); C.m.getContext("2d").fillRect(0, 0, C.w, C.h); C.picked = false; C.last = null; C.bare = false; C.skin = 0; C.turn++; C.spot = null; cutSay(); drawCut(); };
$("#cutAuto").onclick = async (e) => {
  const b = e.currentTarget, it = C.it; b.disabled = true; b.textContent = "Вырезаю…";
  try {
    const r = await autoMask(it);
    if (C.it === it && $("#dCut").open) { cutKeep(); const d = new ImageData(r.w, r.h); r.m.forEach((a, i) => (d.data[i * 4 + 3] = a)); C.m.getContext("2d").putImageData(d, 0, 0); C.picked = true; C.last = null; C.bare = false; C.skin = 0; C.turn++; C.spot = null; cutSay(); drawCut(); }
  } catch (err) { oops("Не получилось: проверьте интернет")(err); }
  b.disabled = false; b.textContent = "Вырезать заново";
};
$("#cutCancel").onclick = () => $("#dCut").close();
$("#cutDone").onclick = async () => {
  const it = C.it, b = $("#cutDone"); if (!C.dirty) { $("#dCut").close(); return; }
  b.disabled = true;
  try {
    const was = await getB(it.id + ":m"); it.rev++;
    await putB(it.id + ":m", await toBlob(C.m, "image/png"));
    if (!(await renderCut(it))) { await putB(it.id + ":m", was); toast("Стёрто всё: верните хотя бы часть вещи"); b.disabled = false; return; }
    it.st = "ok"; await saveItem(it); $("#dCut").close(); await changed(it.id);
  } catch (e) { oops("Не удалось сохранить вырез")(e); }
  b.disabled = false;
};
$("#dCut").addEventListener("close", () => { if (C.eye && worker) cutAsk({ op: "forget" }).catch(() => {}); C.turn++; C.o = C.m = C.t = C.base = C.eye = C.last = C.spot = null; C.undo = []; cutC.width = cutC.height = 1; });

/* ================= Меню и резервная копия ================= */
let backup = null;
function openMenu() {
  backup = null;
  $("#dMenu").innerHTML = `<div class="sh" tabindex="-1" autofocus><h2>Меню</h2>${closeX}</div>
    <button class="mrow" data-a="save"><b>Сохранить резервную копию</b><span>${live().length ? pl(live().length, "вещь", "вещи", "вещей") + " и " + pl(looks().length, "образ", "образа", "образов") + " в одном файле. Всё хранится только на этом телефоне, поэтому копия пригодится." : "Пока сохранять нечего."}</span></button>
    <button class="mrow" data-a="load"><b>Загрузить из копии</b><span>Вещи из файла добавятся к тем, что уже есть.</span></button>`;
  openD($("#dMenu"));
}
const dataUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
// Копия: по одной строке JSON на вещь, чтобы не держать весь файл в памяти
async function makeBackup(step) {
  const its = live(), parts = [JSON.stringify({ app: "garderob", v: 1, at: new Date().toISOString(), items: its.length }) + "\n"];
  for (const [i, it] of its.entries()) {
    const o = await getB(it.id + ":o"), m = await getB(it.id + ":m");
    parts.push(new Blob([JSON.stringify({ item: it, o: await dataUrl(o), m: m ? await dataUrl(m) : null }) + "\n"])); step(i + 1, its.length);
  }
  looks().forEach((l) => parts.push(JSON.stringify({ look: l }) + "\n"));
  return new File(parts, `garderob-${new Date().toLocaleDateString("sv")}.json`, { type: "application/json" });
}
$("#dMenu").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-a]"); if (!b) return; const a = b.dataset.a, say = (t) => ($("span", b).textContent = t);
  if (a === "save") {
    if (backup) { share(backup); return; }
    if (!live().length || b.disabled) return; b.disabled = true;
    try { backup = await makeBackup((n, of) => say(`Собираю файл: ${n} из ${of}`)); $("b", b).textContent = "Файл готов, нажмите, чтобы сохранить"; say(`${backup.name}, ${(backup.size / 1048576).toFixed(1).replace(".", ",")} МБ`); }
    catch (err) { oops("Не удалось собрать копию")(err); }
    b.disabled = false;
  }
  if (a === "load") $("#pickBackup").click();
});
$("#pickBackup").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const row = $('#dMenu [data-a="load"] span'); let n = 0, k = 0;
  try {
    const lines = (await f.text()).split("\n").filter(Boolean), head = JSON.parse(lines[0]);
    if (head.app !== "garderob") throw new Error("чужой файл");
    for (const s of lines.slice(1)) {
      const r = JSON.parse(s);
      if (r.item) {
        const it = r.item; delete it.del;
        await putB(it.id + ":o", await (await fetch(r.o)).blob()); await putB(it.id + ":m", r.m ? await (await fetch(r.m)).blob() : null);
        await renderCut(it); await saveItem(it); S.items = S.items.filter((q) => q.id !== it.id).concat(it);
        if (row) row.textContent = `Загружаю: ${++n} из ${head.items}`;
      } else if (r.look) { await previewLook(r.look); await saveLook(r.look); S.looks = S.looks.filter((q) => q.id !== r.look.id).concat(r.look); k++; }
    }
    $("#dMenu").close(); render(); pump(); toast(`Загружено: ${pl(n, "вещь", "вещи", "вещей")}, ${pl(k, "образ", "образа", "образов")}`);
  } catch (err) { console.error(err); render(); toast(n ? `Файл прочитан не до конца, загружено вещей: ${n}` : "Это не похоже на копию гардероба"); }
});
addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); addFiles(f); } });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer?.files || []); });

/* ================= Вкладки ================= */
const TABS = [["closet", "Шкаф", I.closet], ["try", "Примерка", I.stand], ["looks", "Образы", I.looks]];
$("#tabs").innerHTML = TABS.map(([k, n, ic]) => `<button data-v="${k}">${ic}${n}</button>`).join("");
$("#tabs").addEventListener("click", (e) => { const v = e.target.closest("button")?.dataset.v; if (v) { if (v === S.view) scrollTo({ top: 0, behavior: "smooth" }); go(v); } });
const scrollY_ = {};
function go(v) {
  if (v !== S.view) scrollY_[S.view] = scrollY;
  const back = v !== S.view; S.view = v; render(); if (back) scrollTo(0, scrollY_[v] || 0);
}
function render() {
  const el = { closet: "#vCloset", try: "#vTry", looks: "#vLooks" };
  for (const k in el) $(el[k]).hidden = k !== S.view;
  $$("#tabs button").forEach((b) => (b.dataset.v === S.view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  if (S.view === "closet") renderCloset();
  if (S.view === "try") { $("#lookName").value = S.stage.name; renderTray(); drawStage(); }
  if (S.view === "looks") renderLooks();
}

/* ================= Обновления и запуск ================= */
let reloadLater = false;
function maybeReload() { if (!$("dialog[open]") && !pumping && !ptrs.size) location.reload(); else reloadLater = true; }
if ("serviceWorker" in navigator && isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) maybeReload(); });
  addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") r.update().catch(() => {}); });
  }).catch(() => {}));
}
addEventListener("online", () => { if (S.cutErr) retryCut(); });

try {
  [S.items, S.looks] = await Promise.all([all("items"), all("looks")]);
  try { const d = JSON.parse(localStorage.getItem("g.stage")); if (d?.pieces) S.stage = d; } catch (e) { /* нет черновика */ }
  render();
  for (const it of S.items.filter((i) => i.del)) await purge(it); // удалённое, которое не успели стереть
  for (const l of S.looks.filter((i) => i.del)) await purgeLook(l);
  pump();
} catch (e) {
  console.error(e);
  $("#vCloset").innerHTML = '<div class="empty"><h2>Не открылось хранилище</h2><p>Возможно, включён частный режим браузера. Откройте приложение в обычном окне.</p></div>';
}
