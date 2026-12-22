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

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (x) => 1 - Math.pow(1 - clamp(x), 4); // быстрый старт, мягкая остановка
const inOut = (x) => { const k = clamp(x); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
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
function rise(block, x, y, lh, t, { color = P.theme.ink, delay = 0, step = 0.09, leave = 0 } = {}) {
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
  box(x - b, y - b, SCREEN.w + b * 2, SCREEN.h + b * 2, 74);
  g.fillStyle = '#0B0B0B'; g.fill();
  g.lineWidth = 3; g.strokeStyle = P.theme.dark ? '#4A4741' : '#2B2925'; g.stroke();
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
  const h = b.lines.length * lh + (sub ? 58 : 0);
  let y = 84 + Math.max(0, (270 - h) / 2);
  y = rise(b, PAD, y, lh, t, { leave });
  if (sub) fade(sub, bodyFont(36), PAD, y + 46, out(prog(t, 0.35, 0.5)) * (1 - leave), P.theme.muted);
}

// ───────── сцены ─────────
const S = {
  intro(t, d) {
    const th = P.theme;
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
    const th = P.theme, F = P.found;
    let y = 190;
    if (F.rating) {
      const v = (F.rating * out(prog(t, 0.1, 1.1))).toFixed(1).replace('.', ',');
      const size = 420;
      g.font = headFont(size); g.fillStyle = th.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const m = g.measureText('4,8');
      g.fillText(v, PAD - 6, y + m.actualBoundingBoxAscent);
      y += m.actualBoundingBoxAscent + 80;
    }
    if (F.reviewsText) {
      const r = fit(F.reviewsText, F.rating ? 54 : 84, W - PAD * 2, 2, (s) => bodyFont(s, F.rating ? 400 : 700));
      y = rise(r, PAD, y, Math.round(r.size * 1.25), t, { delay: 0.35 }) + 70;
    }
    F.facts.forEach(([k, v, bad], i) => {
      const a = out(prog(t, 0.9 + i * 0.22, 0.5));
      const ry = y + i * 118;
      g.fillStyle = th.line;
      g.fillRect(PAD, ry, (W - PAD * 2) * a, 2);
      fade(k, bodyFont(48), PAD, ry + 76, a, bad ? th.ink : th.muted);
      fade(v, bodyFont(48, bad ? 700 : 400), W - PAD, ry + 76, a, bad ? th.text : th.muted, 'right');
    });
    y += F.facts.length * 118;
    const b = fit(up(F.title), 104, W - PAD * 2, 4, headFont);
    const lh = Math.round(b.size * P.font.scale * 1.1);
    rise(b, PAD, Math.max(y + 70, H - 150 - b.lines.length * lh), lh, t, { delay: 0.9 + F.facts.length * 0.22 });
  },
  problem(t, d) {
    const th = P.theme, B = P.problem;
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
        const s = SCREEN.w / imgs.shot.width, extra = Math.max(0, imgs.shot.height * s - SCREEN.h);
        g.drawImage(imgs.shot, x, PHONE_Y - extra * inOut(prog(t, d * 0.45, 1.6)), SCREEN.w, imgs.shot.height * s);
      } else {
        g.textAlign = 'left';
        fade('Не удаётся открыть сайт', bodyFont(46, 700), x + 60, PHONE_Y + 560, 1, '#202124');
        fade(B.host, bodyFont(36), x + 60, PHONE_Y + 625, 1, '#5F6368');
        fade('Адрес не отвечает', bodyFont(36), x + 60, PHONE_Y + 680, 1, '#5F6368');
      }
    });
  },
  site(t, d, first) {
    const marks = clip.marks;
    let i = 0;
    while (i + 1 < marks.length && marks[i + 1].at <= t) i++;
    const m = marks[i], next = marks[i + 1];
    caption(P.site[m.id], t - m.at, { leave: next ? prog(t, next.at - 0.22, 0.22) : 0 });
    const x = PHONE_X + (first ? (1 - out(prog(t, 0, 0.8))) * W * 0.9 : 0);
    phone(x, PHONE_Y, () => {
      g.fillStyle = P.theme.bg; g.fillRect(x, PHONE_Y, SCREEN.w, SCREEN.h);
      if (clipFrame) g.drawImage(clipFrame, x, PHONE_Y, SCREEN.w, SCREEN.h);
      // смена места на сайте: прошлый кадр растворяется в новом
      const cut = clip.cuts.findLast((c) => c / 60 <= t);
      const gone = cut == null ? 1 : prog(t, cut / 60, 0.45);
      if (cutFrame && gone < 1) { g.save(); g.globalAlpha = 1 - inOut(gone); g.drawImage(cutFrame, x, PHONE_Y, SCREEN.w, SCREEN.h); g.restore(); }
      for (const a of clip.taps) { const k = prog(t, a.at - 0.22, 0.6); if (k > 0 && k < 1) touch(x + a.x * SCREEN.w / 360, PHONE_Y + a.y * SCREEN.w / 360, k); }
    });
  },
  order(t) {
    const th = P.theme;
    const b = fit(up(P.site.sent), 128, W - PAD * 2, 4, headFont);
    const lh = Math.round(b.size * P.font.scale * 1.08);
    let y = rise(b, PAD, 210, lh, t) + 80;
    const font = bodyFont(46), llh = 68, bw = W - PAD * 2, inner = bw - 112;
    const lines = clip.message.split('\n').flatMap((l) => wrap(l, font, inner)).slice(0, 11);
    const h = 78 + 76 + lines.length * llh + 50;
    const k = out(prog(t, 0.35, 0.7));
    if (k <= 0) return;
    g.save();
    g.globalAlpha = k;
    g.translate(0, (1 - k) * 120);
    box(PAD, y, bw, h, 40); g.fillStyle = th.surface; g.fill(); g.lineWidth = 2; g.strokeStyle = th.line; g.stroke();
    fade('Новая заявка с сайта', bodyFont(36), PAD + 56, y + 84, 1, th.muted);
    lines.forEach((l, i) => fade(l, font, PAD + 56, y + 78 + 96 + i * llh, out(prog(t, 0.7 + i * 0.12, 0.4)), th.ink));
    g.restore();
    fade(P.site.via, bodyFont(44, 700), PAD, y + h + 92, out(prog(t, 1.2, 0.5)), th.ink);
    const note = 'Пример заявки: имя и номер придуманы';
    fade(note, bodyFont(32), PAD, y + h + 156, out(prog(t, 1.4, 0.5)), th.muted);
  },
  finale(t) {
    const th = P.theme, F = P.finale;
    const n = fit(up(P.name), 84, W - PAD * 2, 2, headFont);
    const nlh = Math.round(n.size * P.font.scale * 1.1);
    rise(n, PAD, 200, nlh, t, { color: th.text });
    const b = fit(up(F.title), 160, W - PAD * 2, 5, headFont);
    const lh = Math.round(b.size * P.font.scale * 1.06);
    let y = rise(b, PAD, 560, lh, t, { delay: 0.15 }) + 70;
    g.fillStyle = th.accent;
    g.fillRect(PAD, y, (W - PAD * 2) * out(prog(t, 0.6, 0.9)), 5);
    const x = fit(F.text, 66, W - PAD * 2, 3, (s) => bodyFont(s, 700));
    y = rise(x, PAD, y + 50, Math.round(x.size * 1.28), t, { delay: 0.75 }) + 40;
    if (F.price) fade(F.price, bodyFont(50), PAD, y + 50, out(prog(t, 1.1, 0.5)), th.muted);
    if (F.author) fade(F.author, bodyFont(44), PAD, H - 170, out(prog(t, 1.2, 0.5)), th.muted);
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
    const list = [['intro', 2.9], ['found', 4.6]];
    if (P.problem) list.push(['problem', P.problem.type === 'weak' ? (P.problem.quote ? 6.2 : 4.6) : 0.5 + 2.8 * P.problem.lines.length]);
    list.push(['site', clip.seconds]);
    if (clip.message) list.push(['order', 4.4]);
    list.push(['finale', 4]);
    let at = 0;
    scenes = list.map(([id, dur]) => { const s = { id, at, dur }; at += dur; return s; });
    total = at;
    return { seconds: total, siteAt: scenes.find((s) => s.id === 'site').at, scenes };
  },
  async setClipFrame(b64, cut) {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (cut) { cutFrame?.close?.(); cutFrame = clipFrame; } else clipFrame?.close?.();
    clipFrame = await createImageBitmap(new Blob([bin], { type: 'image/jpeg' }));
  },
  draw(t) {
    let i = 0;
    while (i + 1 < scenes.length && scenes[i + 1].at <= t) i++;
    const s = scenes[i], lt = t - s.at;
    g.globalAlpha = 1;
    g.fillStyle = P.theme.bg;
    g.fillRect(0, 0, W, H);
    // между сценами кадр уходит вверх, следующий поднимается за ним. Телефон со старым сайтом меняется на новый сбоку
    const swap = (a, b) => a === 'problem' && b === 'site' && !!P.problem && P.problem.type !== 'weak';
    const D = 0.5, next = scenes[i + 1], prev = scenes[i - 1];
    const paint = (sc, x, y, time) => {
      g.save(); g.translate(x, y);
      g.beginPath(); g.rect(0, 0, W, H); g.clip();
      g.fillStyle = P.theme.bg; g.fillRect(0, 0, W, H);
      S[sc.id](time, sc.dur, swap(prev?.id, sc.id));
      g.restore();
    };
    if (prev && lt < D && !swap(prev.id, s.id)) {
      const k = inOut(lt / D);
      paint(prev, 0, -k * H, prev.dur);
      paint(s, 0, (1 - k) * H, lt);
    } else if (next && swap(s.id, next.id) && s.dur - lt < 0.3) {
      paint(s, -inOut(1 - (s.dur - lt) / 0.3) * W, 0, lt);
    } else paint(s, 0, 0, lt);
  },
};
window.promoReady = true;
