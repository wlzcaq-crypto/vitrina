// Рисование личного видео для клиента: вертикальный кадр 1080×1920 на холсте.
// Время задаёт съёмка (lib/promo-record.js): draw(t) рисует кадр на секунде t, поэтому результат всегда одинаковый.
// Сайт внутри телефона приходит готовыми кадрами (setClipFrame).
const W = 1080, H = 1920, PAD = 84;
const canvas = document.getElementById('c');
const g = canvas.getContext('2d', { alpha: false });

let P = null; // сценарий
let imgs = {}; // photo, shot
let clip = null, clipFrame = null, cutFrame = null; // разметка съёмки сайта и текущий кадр
let scenes = [], total = 0;
let firstFrame = null; // первый кадр сайта: стоит в телефоне в последней сцене
let C = null; // цвета текущей сцены
// Сцены идут через одну: на фоне сайта и на его главном цвете: ролик не сливается в одну картинку, а телефон на цвете хорошо виден
const mix = (a, b, k) => { const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map((i) => Math.round(n(a, i) * k + n(b, i) * (1 - k)).toString(16).padStart(2, '0')).join(''); };
function tone(id) {
  const t = P.theme, at = scenes.findIndex((x) => x.id === id), site = scenes.findIndex((x) => x.id === 'site');
  if ((at - site) % 2 === 0) return { ...t, bg: t.accent, ink: t.on, muted: mix(t.on, t.accent, 0.78), line: mix(t.on, t.accent, 0.3), text: t.on, surface: mix(t.on, t.accent, 0.12), accent: t.on, on: t.accent };
  return t;
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (x) => 1 - Math.pow(1 - clamp(x), 4); // быстрый старт, мягкая остановка
const inOut = (x) => { const k = clamp(x); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const slide = (x) => { const k = clamp(x); return k * k * k * (k * (k * 6 - 15) + 10); }; // мягкий старт и мягкая остановка
const prog = (t, from, dur) => clamp((t - from) / dur);

const bodyFont = (size, weight = 400) => `${weight} ${size}px "${P.font.body}", "Golos Text", sans-serif`;
const headFont = (size) => `${P.font.weight} ${Math.round(size * P.font.scale)}px "${P.font.display}", "Golos Text", sans-serif`;
const up = (s) => (P.font.upper ? s.toUpperCase() : s);

function wrap(text, font, width) {
  g.font = font;
  const res = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && g.measureText(next).width > width) { res.push(line); line = word; } else line = next;
    }
    res.push(line);
  }
  return res;
}
// Строки примерно одной длины, без одинокого слова в конце
function even(text, font, width) {
  const lines = wrap(text, font, width);
  if (lines.length < 2 || lines.length > 4) return lines;
  let best = lines;
  for (let w = width - 20; w > width * 0.45; w -= 20) {
    const next = wrap(text, font, w);
    if (next.length !== lines.length || next.some((l) => g.measureText(l).width > width)) break;
    best = next;
  }
  return best;
}
// Заголовок: крупно, но не больше maxLines строк, и чтобы самое длинное слово поместилось
function fit(text, size, width, maxLines, fontOf) {
  let s = size;
  for (; s > 34; s -= 4) {
    const font = fontOf(s);
    const lines = wrap(text, font, width);
    if (lines.length <= maxLines && lines.every((l) => g.measureText(l).width <= width)) return { size: s, font, lines: even(text, font, width) };
  }
  const font = fontOf(s);
  return { size: s, font, lines: wrap(text, font, width) };
}
// Строки выезжают снизу из-под края, одна за другой
function rise(block, x, y, lh, t, { color = C.ink, delay = 0, step = 0.09, leave = 0 } = {}) {
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const asc = lh * 0.8;
  block.lines.forEach((line, i) => {
    const k = out(prog(t, delay + i * step, 0.7));
    if (k <= 0) return;
    g.save();
    g.beginPath();
    g.rect(0, y + i * lh - lh * 0.2, W, lh * 1.5); // с запасом на хвосты букв «у», «р»
    g.clip();
    g.globalAlpha = 1 - leave;
    g.fillStyle = color;
    g.font = block.font;
    g.fillText(line, x, y + i * lh + asc + (1 - k) * lh * 1.4);
    g.restore();
  });
  return y + block.lines.length * lh;
}
function fade(text, font, x, y, alpha, color, align = 'left') {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillText(text, x, y);
  g.restore();
}
function box(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function cover(img, x, y, w, h, zoom = 1) {
  const s = Math.max(w / img.width, h / img.height) * zoom;
  g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
}

// ───────── телефон ─────────
const SCREEN = { w: 864, h: 1488 }; // столько же пикселей, сколько в кадрах сайта: картинка остаётся резкой
const PHONE_X = (W - SCREEN.w) / 2, PHONE_Y = 398;
function phone(x, y, paint) {
  const b = 16;
  g.fillStyle = '#0B0B0B';
  box(x + SCREEN.w + b - 4, y + 330, 12, 150, 6); g.fill();
  box(x - b - 8, y + 260, 12, 96, 6); g.fill();
  box(x - b - 8, y + 384, 12, 96, 6); g.fill();
  box(x - b, y - b, SCREEN.w + b * 2, SCREEN.h + b * 2, 74);
  g.fillStyle = '#0B0B0B'; g.fill();
  g.lineWidth = 3; g.strokeStyle = '#3A3835'; g.stroke();
  g.save();
  box(x, y, SCREEN.w, SCREEN.h, 58);
  g.clip();
  paint();
  g.restore();
}
function touch(x, y, k) {
  // след пальца: сжимается к точке касания и расходится
  const r = k < 0.4 ? 62 - 26 * (k / 0.4) : 36 + 60 * ((k - 0.4) / 0.6);
  g.save();
  g.globalAlpha = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = P.theme.accent; g.globalAlpha *= 0.45; g.fill();
  g.globalAlpha /= 0.45; g.lineWidth = 5; g.strokeStyle = P.theme.accent; g.stroke();
  g.restore();
}
function caption(text, t, { leave = 0, sub = '' } = {}) {
  const b = fit(up(text), 84, W - PAD * 2, 2, headFont);
  const lh = Math.round(b.size * P.font.scale * 1.12);
  const h = b.lines.length * lh + (sub ? 62 : 0);
  let y = Math.max(44, 40 + (322 - h) / 2 - (sub ? 16 : 0));
  y = rise(b, PAD, y, lh, t, { leave });
  if (sub) fade(sub, bodyFont(38), PAD, y + 48, out(prog(t, 0.35, 0.5)) * (1 - leave), C.muted);
}

// Галочка, которая прочерчивается слева направо. k: сколько уже нарисовано
function tick(x, y, size, k, color) {
  if (k <= 0) return;
  g.save();
  g.translate(x, y); g.scale(size, size);
  g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color;
  g.setLineDash([60]); g.lineDashOffset = 60 * (1 - k);
  g.beginPath(); g.moveTo(0, 2); g.lineTo(13, 15); g.lineTo(38, -13); g.stroke();
  g.restore();
}
// Звезда, закрашенная на долю part
function star(x, y, r, part, k, th) {
  if (k <= 0) return;
  g.save();
  g.translate(x, y); g.scale(k, k);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath();
  g.fillStyle = th.line; g.fill();
  g.clip();
  g.fillStyle = th.text; g.fillRect(-r, -r, r * 2 * part, r * 2);
  g.restore();
}
// Облачко сообщения: приходит снизу, угол со стороны автора острый. mine: справа
function bubble(text, y, t, { mine = false, size = 56, fill, color }) {
  const k = out(prog(t, 0, 0.55));
  const font = bodyFont(size), lines = even(text, font, W - PAD * 2 - 230), lh = Math.round(size * 1.3);
  g.font = font;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 96, h = lines.length * lh + 62;
  if (k > 0) {
    const x = mine ? W - PAD - w : PAD;
    g.save();
    g.globalAlpha = k;
    g.translate(0, (1 - k) * 90);
    g.beginPath(); g.roundRect(x, y, w, h, mine ? [44, 44, 10, 44] : [44, 44, 44, 10]);
    g.fillStyle = fill; g.fill();
    lines.forEach((l, i) => fade(l, font, x + 48, y + 31 + lh * (i + 0.76), 1, color));
    g.restore();
  }
  return y + h;
}

// Где на снимке кончается содержимое: ниже только ровный фон, листать туда незачем
function contentEnd(img) {
  const w = 64, h = Math.min(4000, Math.round(img.height / 4)), c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, w, h);
  const px = c.getImageData(0, 0, w, h).data, last = (h - 1) * w * 4;
  for (let y = h - 1; y >= 0; y--) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    if (Math.abs(px[(y * w + x) * 4 + k] - px[last + k]) > 10) return Math.min(img.height, ((y + 1) / h) * img.height + 40);
  }
  return img.height;
}

// ───────── сцены ─────────
const S = {
  intro(t, d) {
    const th = C;
    if (imgs.photo) {
      const h = 1060;
      cover(imgs.photo, 0, 0, W, h, 1.12 - 0.08 * (t / d));
      g.fillStyle = th.bg;
      g.fillRect(0, h, W, H - h);
    }
    const top = imgs.photo ? 1150 : 560;
    // первый кадр виден в чате ещё до нажатия, поэтому название на нём уже стоит
    const b = fit(up(P.name), 168, W - PAD * 2, 3, headFont);
    const lh = Math.round(b.size * P.font.scale * 1.06);
    let y = rise(b, PAD, top, lh, 9);
    if (P.intro.place) { const pl = wrap(P.intro.place, bodyFont(38), W - PAD * 2)[0]; fade(pl, bodyFont(38), PAD, y + 62, 1, th.muted); y += 62; }
    const hk = fit(P.intro.hook, 62, W - PAD * 2, 2, (s) => bodyFont(s, 700));
    g.fillStyle = th.accent;
    g.fillRect(PAD, y + 62, (W - PAD * 2) * out(prog(t, 0.35, 0.9)), 5);
    rise(hk, PAD, y + 100, Math.round(hk.size * 1.24), t, { delay: 0.55 });
  },
  found(t) {
    const th = C, F = P.found;
    let y = 190;
    if (F.rating) {
      const v = (F.rating * out(prog(t, 0.1, 1.1))).toFixed(1).replace('.', ',');
      const size = 420;
      g.font = headFont(size); g.fillStyle = th.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const m = g.measureText('4,8');
      g.fillText(v, PAD - 6, y + m.actualBoundingBoxAscent);
      y += m.actualBoundingBoxAscent + 92;
      for (let i = 0; i < 5; i++) star(PAD + 40 + i * 96, y + 36, 38, clamp(F.rating - i), out(prog(t, 0.3 + i * 0.08, 0.5)), th);
      y += 116;
    }
    if (F.reviewsText) {
      const r = fit(F.reviewsText, F.rating ? 54 : 84, W - PAD * 2, 2, (s) => bodyFont(s, F.rating ? 400 : 700));
      y = rise(r, PAD, y, Math.round(r.size * 1.25), t, { delay: 0.35 }) + 70;
    }
    F.facts.forEach(([k, v, bad], i) => {
      const from = 0.9 + i * 0.2, a = out(prog(t, from, 0.5)), ry = y + i * 118, right = W - PAD;
      if (bad) {
        // чего нет, то и выделяем: плашка на всю строку
        const w = out(prog(t, from + 0.35, 0.6));
        g.fillStyle = th.accent;
        box(PAD, ry + 8, (W - PAD * 2) * w, 104, 18); g.fill();
        fade(k, bodyFont(50, 700), PAD + 36, ry + 78, w, th.on);
        fade(v, bodyFont(50, 700), right - 36, ry + 78, w, th.on, 'right');
        return;
      }
      g.fillStyle = th.line;
      g.fillRect(PAD, ry, (W - PAD * 2) * a, 2);
      fade(k, bodyFont(48), PAD, ry + 76, a, th.ink);
      if (v === 'есть') tick(right - 52, ry + 60, 1.25, out(prog(t, from + 0.15, 0.45)), th.text);
      else fade(v, bodyFont(44), right, ry + 76, a, th.muted, 'right');
    });
    y += F.facts.length * 118;
    const b = fit(up(F.title), 104, W - PAD * 2, 4, headFont);
    const lh = Math.round(b.size * P.font.scale * 1.1);
    rise(b, PAD, Math.max(y + 70, H - 150 - b.lines.length * lh), lh, t, { delay: 0.9 + F.facts.length * 0.22 });
  },
  ask(t) {
    const th = C, A = P.ask;
    const b = fit(up(A.title), 116, W - PAD * 2, 3, headFont);
    let y = rise(b, PAD, 190, Math.round(b.size * P.font.scale * 1.1), t) + 90;
    A.list.forEach((q, i) => { y = bubble(q, y, t - 0.5 - i * 0.6, { size: 60, fill: th.surface, color: th.ink }) + 38; });
    // ответ сайта одним сообщением на все вопросы
    bubble(A.answer, y + 40, t - 2.5, { mine: true, size: 62, fill: th.accent, color: th.on });
  },
  problem(t, d) {
    const th = C, B = P.problem;
    if (B.type === 'weak') {
      fade('Что пишут в отзывах', bodyFont(42), PAD, 240, out(prog(t, 0, 0.5)), th.muted);
      const b = fit(up(B.lines[0]), 124, W - PAD * 2, 5, headFont);
      const lh = Math.round(b.size * P.font.scale * 1.08);
      let y = rise(b, PAD, 300, lh, t, { delay: 0.1 }) + 90;
      if (B.quote) {
        const q = fit(`«${B.quote.replace(/[«»]/g, '"')}»`, 54, W - PAD * 2, 8, (s) => bodyFont(s));
        y = rise(q, PAD, y, Math.round(q.size * 1.42), t, { delay: 1.1, step: 0.12, color: th.muted }) + 80;
      }
      const f = fit(B.fix, 66, W - PAD * 2, 4, (s) => bodyFont(s, 700));
      const flh = Math.round(f.size * 1.26), fy = Math.max(y + 40, H - 190 - f.lines.length * flh);
      g.fillStyle = th.accent;
      g.fillRect(PAD, fy - 40, (W - PAD * 2) * out(prog(t, d * 0.5, 0.8)), 5);
      rise(f, PAD, fy, flh, t, { delay: d * 0.5 + 0.2 });
      return;
    }
    const lines = B.lines;
    const each = (d - 0.3) / lines.length;
    const i = Math.min(lines.length - 1, Math.floor(t / each));
    const lt = t - i * each;
    caption(lines[i], lt, { leave: i < lines.length - 1 ? prog(lt, each - 0.25, 0.25) : 0, sub: `${B.host}, проверил ${B.date}` });
    const x = PHONE_X + (1 - out(prog(t, 0, 0.8))) * W * 0.9;
    phone(x, PHONE_Y, () => {
      g.fillStyle = '#fff'; g.fillRect(x, PHONE_Y, SCREEN.w, SCREEN.h);
      if (B.type === 'site' && imgs.shot) {
        const s = SCREEN.w / imgs.shot.width, extra = Math.max(0, (imgs.shotEnd ||= contentEnd(imgs.shot)) * s - SCREEN.h);
        g.drawImage(imgs.shot, x, PHONE_Y - extra * inOut(prog(t, d * 0.45, 1.6)), SCREEN.w, imgs.shot.height * s);
      } else {
        g.textAlign = 'left';
        fade('Не удаётся открыть сайт', bodyFont(46, 700), x + 60, PHONE_Y + 560, 1, '#202124');
        fade(B.host, bodyFont(36), x + 60, PHONE_Y + 625, 1, '#5F6368');
        fade('Адрес не отвечает', bodyFont(36), x + 60, PHONE_Y + 680, 1, '#5F6368');
      }
    });
  },
  site(t) {
    const marks = clip.marks;
    let i = 0;
    while (i + 1 < marks.length && marks[i + 1].at <= t) i++;
    const m = marks[i], next = marks[i + 1];
    caption(P.site[m.id], t - m.at, { leave: next ? prog(t, next.at - 0.22, 0.22) : 0, sub: P.site.sub[m.id] });
    const x = PHONE_X;
    phone(x, PHONE_Y, () => {
      g.fillStyle = P.theme.bg; g.fillRect(x, PHONE_Y, SCREEN.w, SCREEN.h);
      // смена экрана: прошлый уезжает, новый идёт следом вплотную. Нижняя кнопка сайта при этом стоит на месте
      const cut = clip.cuts.findLast((c) => c.i / 60 <= t);
      const k = cut && cutFrame ? slide(prog(t, cut.i / 60, 0.8)) : 1;
      if (clipFrame && k >= 1) g.drawImage(clipFrame, x, PHONE_Y, SCREEN.w, SCREEN.h);
      else if (clipFrame) {
        const part = 1 - cut.bar / 620, h = SCREEN.h * part, dy = Math.round(k * h) * cut.dir;
        const piece = (img, y, from, to) => g.drawImage(img, 0, img.height * from, img.width, img.height * (to - from), x, y, SCREEN.w, SCREEN.h * (to - from));
        g.save();
        g.beginPath(); g.rect(x, PHONE_Y, SCREEN.w, h); g.clip();
        piece(cutFrame, PHONE_Y - dy, 0, part);
        piece(clipFrame, PHONE_Y - dy + h * cut.dir, 0, part);
        g.restore();
        if (cut.bar) piece(clipFrame, PHONE_Y + h, part, 1);
      }
      for (const a of clip.taps) { const k = prog(t, a.at - 0.22, 0.6); if (k > 0 && k < 1) touch(x + a.x * SCREEN.w / 360, PHONE_Y + a.y * SCREEN.w / 360, k); }
    });
  },
  order(t) {
    const th = C;
    const b = fit(up(P.site.sent), 124, W - PAD * 2, 4, headFont);
    let y = rise(b, PAD, 190, Math.round(b.size * P.font.scale * 1.08), t) + 60;
    // мессенджеры кнопками: какой удобен, туда и придёт
    let cx = PAD;
    P.site.via.forEach((v, i) => {
      const f = bodyFont(38, 700); g.font = f;
      const w = g.measureText(v).width + 56, k = out(prog(t, 0.5 + i * 0.12, 0.5));
      if (cx + w > W - PAD + 1) { cx = PAD; y += 96; }
      if (k > 0) { g.save(); g.globalAlpha = k; g.translate(0, (1 - k) * 40); box(cx, y, w, 78, 39); g.lineWidth = 3; g.strokeStyle = th.text; g.stroke(); fade(v, f, cx + 28, y + 52, 1, th.ink); g.restore(); }
      cx += w + 18;
    });
    y += 78 + 64;
    const font = bodyFont(46), llh = 68, bw = W - PAD * 2, inner = bw - 112;
    const lines = clip.message.split('\n').flatMap((l) => wrap(l, font, inner)).slice(0, 11);
    const h = 92 + 76 + lines.length * llh + 40;
    const k = out(prog(t, 1, 0.7));
    if (k <= 0) return;
    g.save();
    g.globalAlpha = k;
    g.translate(0, (1 - k) * 140);
    g.beginPath(); g.roundRect(PAD, y, bw, h, [48, 48, 48, 12]); g.fillStyle = th.surface; g.fill();
    g.fillStyle = th.accent; g.beginPath(); g.arc(PAD + 70, y + 76, 14, 0, Math.PI * 2); g.fill();
    fade('Новая заявка с сайта', bodyFont(42, 700), PAD + 104, y + 91, 1, th.ink);
    fade('сейчас', bodyFont(34), W - PAD - 52, y + 90, 1, th.muted, 'right');
    lines.forEach((l, i) => fade(l, font, PAD + 56, y + 92 + 86 + i * llh, out(prog(t, 1.3 + i * 0.12, 0.4)), th.ink));
    g.restore();
    fade('Пример заявки: имя и номер придуманы', bodyFont(32), PAD, y + h + 64, out(prog(t, 1.8, 0.5)), th.muted);
  },
  finale(t) {
    const th = C, F = P.finale;
    const n = fit(up(P.name), 62, W - PAD * 2, 1, (s) => bodyFont(s, 700));
    rise(n, PAD, 130, 78, t, { color: th.muted });
    const b = fit(up(F.title), 150, W - PAD * 2, 3, headFont);
    let y = rise(b, PAD, 236, Math.round(b.size * P.font.scale * 1.06), t, { delay: 0.1 }) + 44;
    const x = fit(F.text, 62, W - PAD * 2, 2, (s) => bodyFont(s, 700));
    y = rise(x, PAD, y, Math.round(x.size * 1.28), t, { delay: 0.45 }) + 24;
    for (const [line, d] of [[F.inside, 0.7], [[F.price, F.author].filter(Boolean).join('. '), 0.85]]) {
      if (!line) continue;
      const l = fit(line, 42, W - PAD * 2, 1, (s) => bodyFont(s));
      fade(l.lines[0], l.font, PAD, y + 46, out(prog(t, d, 0.5)), th.muted);
      y += 64;
    }
    // тот самый сайт выезжает снизу и остаётся в кадре
    const py = Math.max(y + 90, 960) + (1 - out(prog(t, 0.35, 1))) * 900;
    if (firstFrame) phone(PHONE_X, Math.round(py), () => g.drawImage(firstFrame, PHONE_X, Math.round(py), SCREEN.w, SCREEN.h));
  },
};

const load = (src) => new Promise((r) => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

window.promo = {
  canvas,
  /** plan: сценарий, clip: { seconds, marks, taps, cuts, message }, images: { photo, shot } как data:. Возвращает длину ролика и где в нём съёмка сайта */
  async init(plan, clipInfo, images = {}) {
    P = plan; clip = clipInfo;
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = P.font.href;
    await Promise.race([new Promise((r) => { link.onload = link.onerror = r; document.head.append(link); }), new Promise((r) => setTimeout(r, 6000))]);
    const sample = 'Вижу сайт 0123456789 Abc ₽«»';
    const fonts = [headFont(80), bodyFont(40), bodyFont(40, 700), '400 40px "Golos Text"', '700 40px "Golos Text"'];
    await Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f, sample).catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]);
    imgs = { photo: await load(images.photo), shot: await load(images.shot) };
    // без снимка показывать «ваш сайт на телефоне» нечем
    if (P.problem?.type === 'site' && !imgs.shot) P.problem = null;
    const list = [['intro', 2.9], ['found', 4.8]];
    if (P.ask) list.push(['ask', 5]);
    if (P.problem) list.push(['problem', P.problem.type === 'weak' ? (P.problem.quote ? 6.2 : 4.6) : 0.5 + 2.8 * P.problem.lines.length]);
    list.push(['site', clip.seconds]);
    if (clip.message) list.push(['order', 5]);
    list.push(['finale', 4.6]);
    let at = 0;
    scenes = list.map(([id, dur]) => { const s = { id, at, dur }; at += dur; return s; });
    total = at;
    return { seconds: total, siteAt: scenes.find((s) => s.id === 'site').at, scenes };
  },
  async setClipFrame(b64, cut) {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (cut) { cutFrame?.close?.(); cutFrame = clipFrame; } else clipFrame?.close?.();
    clipFrame = await createImageBitmap(new Blob([bin], { type: 'image/jpeg' }));
    firstFrame ||= await createImageBitmap(clipFrame);
  },
  draw(t) {
    let i = 0;
    while (i + 1 < scenes.length && scenes[i + 1].at <= t) i++;
    const s = scenes[i], lt = t - s.at;
    g.globalAlpha = 1;
    // следующая сцена сдвигает прошлую вверх. Телефон со старым сайтом уходит вбок, на его место приезжает телефон с новым
    const D = 0.7, prev = scenes[i - 1];
    const paint = (sc, x, y, time) => {
      C = tone(sc.id);
      g.save(); g.translate(Math.round(x), Math.round(y));
      g.beginPath(); g.rect(0, 0, W, H); g.clip();
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      S[sc.id](time, sc.dur);
      g.restore();
    };
    if (!prev || lt >= D) return paint(s, 0, 0, lt);
    const k = slide(lt / D), side = prev.id === 'problem' && s.id === 'site' && P.problem.type !== 'weak';
    if (side) { paint(prev, -k * W, 0, prev.dur); paint(s, (1 - k) * W, 0, lt); }
    else { paint(prev, 0, -k * H, prev.dur); paint(s, 0, (1 - k) * H, lt); }
  },
};
window.promoReady = true;
