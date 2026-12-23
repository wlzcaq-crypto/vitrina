// Проверка и чистка логотипа по точкам, без нейросети. Функция одна и та же для программы (выполняется во вкладке
// браузера, lib/logo.js) и для конструктора (файл с компьютера), поэтому внутри нельзя ссылаться ни на что снаружи.
//   cleanLogo({ d, w, h }) → { ok, why, box, colors, mono, plate } и сами точки d уже без фона
// Берём только то, что похоже на логотип: однотонный фон убираем, фотографии, баннеры и мелкие значки отбрасываем.
export function cleanLogo({ d, w, h }) {
  const N = w * h, no = (why) => ({ ok: false, why });
  if (w < 24 || h < 16) return no('small');
  const dist = (i, c) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]);
  let clear = 0;
  for (let i = 3; i < N * 4; i += 4) if (d[i] < 24) clear++;

  let plate = '';
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

  if (clear / N < 0.04) {
    // фон есть: он должен быть одного цвета по всему краю, иначе это фото или баннер
    const mid = (k) => edge.map((p) => d[p * 4 + k]).sort((a, b) => a - b)[edge.length >> 1];
    const bg = [mid(0), mid(1), mid(2)];
    if (edge.filter((p) => dist(p * 4, bg) <= 30).length / edge.length < 0.93) return no('background');
    plate = hex(bg);
    // заливка от краёв
    const out = new Uint8Array(N), st = edge.filter((p) => dist(p * 4, bg) <= 34);
    for (const p of st) out[p] = 1;
    const grow = (stack, mark) => {
      let n = stack.length;
      while (stack.length) {
        const p = stack.pop(), x = p % w;
        for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= N || out[q] || dist(q * 4, bg) > 34) continue;
          out[q] = mark; n++; stack.push(q);
        }
      }
      return n;
    };
    grow(st, 1);
    // просветы внутри букв «о», «а», «р»: у надписи их убираем, у цельной плашки со светлым рисунком оставляем
    let x0 = w, x1 = 0, y0 = h, y1 = 0, full = 0;
    for (let p = 0; p < N; p++) if (!out[p]) { const x = p % w, y = (p / w) | 0; full++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!full) return no('empty');
    // плашка: один цельный кусок занимает почти весь рисунок (надпись состоит из отдельных букв)
    let biggest = 0;
    const seen = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      if (out[p] || seen[p]) continue;
      let n = 0;
      const go = [p];
      seen[p] = 1;
      while (go.length) {
        const c = go.pop(), x = c % w;
        n++;
        for (const q of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) if (q >= 0 && q < N && !out[q] && !seen[q]) { seen[q] = 1; go.push(q); }
      }
      if (n > biggest) biggest = n;
    }
    if (biggest / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.6) for (let p = 0; p < N; p++) if (!out[p] && dist(p * 4, bg) <= 34) { out[p] = 1; grow([p], 1); }
    // край: точки, где цвет логотипа смешан с фоном, делаем полупрозрачными и возвращаем им свой цвет
    const src = d.slice();
    for (let p = 0; p < N; p++) {
      if (out[p]) { d[p * 4 + 3] = 0; continue; }
      const x = p % w, y = (p / w) | 0;
      let near = false, far = -1, best = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy, q = Y * w + X;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        if (out[q]) near = true;
        else { const v = Math.hypot(src[q * 4] - bg[0], src[q * 4 + 1] - bg[1], src[q * 4 + 2] - bg[2]); if (v > best) { best = v; far = q; } }
      }
      if (!near || far < 0) continue;
      const a = Math.min(1, Math.hypot(src[p * 4] - bg[0], src[p * 4 + 1] - bg[1], src[p * 4 + 2] - bg[2]) / best);
      if (a > 0.92) continue;
      for (let k = 0; k < 3; k++) d[p * 4 + k] = src[far * 4 + k];
      d[p * 4 + 3] = Math.round(a * 255);
    }
  }

  // границы рисунка
  let x0 = w, x1 = -1, y0 = h, y1 = -1, solid = 0;
  for (let p = 0; p < N; p++) if (d[p * 4 + 3] >= 40) { const x = p % w, y = (p / w) | 0; solid++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return no('empty');
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, ratio = bw / bh, fill = solid / (bw * bh);
  if (bh < 24 || bw < 32) return no('small');
  if (ratio > 12 || ratio < 0.4) return no('shape');
  if (fill < 0.03) return no('empty');
  // сплошной прямоугольник: рисунка внутри прозрачной рамки нет или это картинка с фоном
  if (fill > 0.985 && ratio < 6) return no('background');

  // цвета: у логотипа их мало, у фотографии много
  const bins = new Map();
  let ops = 0;
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (d[i + 3] < 170) continue;
    ops++;
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const b = bins.get(k) || [0, 0, 0, 0];
    b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2];
    bins.set(k, b);
  }
  if (ops < 60) return no('empty');
  const list = [...bins.values()].sort((a, b) => b[0] - a[0]);
  let sum = 0, need = 0;
  for (const b of list) { sum += b[0]; need++; if (sum / ops >= 0.85) break; }
  if (need > 60) return no('photo');
  const groups = [];
  for (const b of list) {
    const c = [b[1] / b[0], b[2] / b[0], b[3] / b[0]];
    const g = groups.find((x) => Math.hypot(x.c[0] - c[0], x.c[1] - c[1], x.c[2] - c[2]) < 58);
    if (g) g.n += b[0]; else groups.push({ c, n: b[0] });
  }
  groups.sort((a, b) => b.n - a.n);
  const grey = (x) => !x || Math.max(...x.c) - Math.min(...x.c) < 24; // серая кромка у белых букв: это сглаживание, а не второй цвет
  const colors = groups.slice(0, 6).map((g) => ({ hex: hex(g.c), share: Math.round((g.n / ops) * 100) / 100 })).filter((x) => x.share >= 0.03);
  return { ok: true, why: '', box: { x: x0, y: y0, w: bw, h: bh }, colors, mono: groups[0].n / ops >= 0.9 && (groups[1]?.n || 0) / ops < (grey(groups[0]) && grey(groups[1]) ? 0.06 : 0.03) && fill < 0.9, plate };
}

/** Картинка (адрес data:) → чистый логотип. Работает только в браузере: в программе это её вкладка, в конструкторе сама страница. */
export async function readLogo(src, clean) {
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return { ok: false, why: 'broken' }; }
  const nw = img.naturalWidth || 0, nh = img.naturalHeight || 0;
  if (!nw || !nh) return { ok: false, why: 'broken' };
  const svg = /^data:image\/svg/i.test(src);
  const k = svg ? Math.min(900 / nw, 300 / nh) : Math.min(1, 900 / nw, 600 / nh);
  const w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
  const sheet = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [a, g] = sheet(w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h);
  const r = clean({ d: px.data, w, h });
  if (!r.ok) return r;
  g.putImageData(px, 0, 0);
  const { box } = r;
  // в шапке логотип не выше 64 px: двойного запаса хватает и для чёткого экрана
  for (const max of [150, 110, 80]) {
    const s = Math.min(1, max / box.h, 600 / box.w), W = Math.max(1, Math.round(box.w * s)), H = Math.max(1, Math.round(box.h * s));
    const [c, q] = sheet(W, H);
    q.imageSmoothingQuality = 'high';
    q.drawImage(a, box.x, box.y, box.w, box.h, 0, 0, W, H);
    const png = c.toDataURL('image/png');
    if (png.length < 120000) return { ok: true, logo: { src: png, w: W, h: H, colors: r.colors, mono: r.mono } };
  }
  return { ok: false, why: 'photo' };
}
