// Картинка к экрану бота: витрина магазина. Компьютер включён: козырёк янтарный и внутри светло, выключен: серый и темно.
// Рисуем сами, без браузера и библиотек, чтобы в программе и на Vercel получалось одно и то же за доли секунды.
// Буквы и значки лежат в pic-data.js, их готовит build/bot-pics.mjs.
import zlib from 'node:zlib';
import { DATA, FONTS, ICON, ICONS } from './pic-data.js';

const W = 1280, H = 640, PAD = 64, TOP = 92;
const AMBER = [232, 163, 61], WHITE = [244, 242, 238], SOFT = [168, 164, 156], GREY = [112, 114, 120], GREEN = [96, 200, 128], RED = [226, 106, 92];
let sheet = null;
const base = {};

/** Фон: козырёк, свет из витрины, тёмный пол. Считаем один раз на включённый и выключенный вид. */
function backdrop(on) {
  if (base[on]) return base[on];
  const px = Buffer.alloc(W * H * 3), n = 16, sw = W / n, r = sw / 2;
  let seed = 7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, k = Math.floor(x / sw), dx = x - (k + 0.5) * sw, edge = TOP - r + Math.sqrt(Math.max(0, r * r - dx * dx));
    // лёгкий шум: без него на тёмном видны полосы
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const noise = (seed >> 16) % 3 / 3 - 0.33;
    if (y < edge) {
      const shade = (0.8 + 0.2 * (y / TOP)) * (Math.abs(dx) > r - 1.5 ? 0.86 : 1), c = k % 2 ? (on ? [58, 48, 36] : [44, 45, 49]) : on ? AMBER : [92, 94, 100];
      for (let j = 0; j < 3; j++) px[i + j] = c[j] * shade;
      continue;
    }
    const gx = (x - 1050) / 620, gy = (y - 340) / 430, glow = Math.exp(-(gx * gx + gy * gy) * 1.7), under = Math.max(0, 1 - (y - edge) / 46) * 0.42;
    const c = on ? [23 + 62 * glow, 23 + 39 * glow, 25 + 13 * glow] : [21 + 13 * glow, 22 + 13 * glow, 25 + 15 * glow];
    for (let j = 0; j < 3; j++) px[i + j] = Math.max(0, c[j] * (1 - under) + noise);
  }
  return (base[on] = px);
}

function painter(px) {
  sheet ||= zlib.inflateRawSync(Buffer.from(DATA, 'base64'));
  const mix = (x, y, c, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H || !a) return;
    const i = (y * W + x) * 3;
    for (let j = 0; j < 3; j++) px[i + j] += (c[j] - px[i + j]) * a;
  };
  const stamp = (at, w, h, x, y, c, k = 1) => { for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) mix(x + u, y + v, c, (sheet[at + v * w + u] / 255) * k); };
  const small = (at, x, y, c) => {
    for (let v = 0; v < ICON; v += 2) for (let u = 0; u < ICON; u += 2) { const i = at + v * ICON + u; mix(x + u / 2, y + v / 2, c, (sheet[i] + sheet[i + 1] + sheet[i + ICON] + sheet[i + ICON + 1]) / 1020); }
  };
  // чего нет в нашем наборе букв (смайлики, иероглифы), пропускаем
  const glyphs = (f, t) => Array.from(String(t)).filter((ch) => Object.hasOwn(FONTS[f], ch)).map((ch) => FONTS[f][ch]);
  const width = (f, t) => glyphs(f, t).reduce((n, g) => n + g[4], 0);
  function text(f, t, x, y, c, max = W) {
    t = String(t).replace(/\s+/g, ' ').trim();
    if (width(f, t) > max) {
      const a = Array.from(t);
      while (a.length && width(f, a.join('') + '…') > max) a.pop();
      t = a.join('').trim() + '…';
    }
    for (const [w, h, ox, oy, adv, at] of glyphs(f, t)) { stamp(at, w, h, Math.round(x + ox), Math.round(y + oy), c); x += adv; }
    return x;
  }
  /** Прямоугольник со скруглением. */
  function box(x, y, w, h, r, c, a = 1) {
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const qx = Math.max(r - u - 0.5, u + 0.5 - (w - r), 0), qy = Math.max(r - v - 0.5, v + 0.5 - (h - r), 0);
      mix(x + u, y + v, c, a * Math.min(1, Math.max(0, r - Math.hypot(qx, qy) + 0.5)));
    }
  }
  return { text, width, box, stamp, small };
}

function png(px) {
  const line = W * 3, raw = Buffer.alloc((line + 1) * H);
  // каждая строка как разница с верхней: ровный фон так почти ничего не весит
  for (let y = 0; y < H; y++) {
    raw[y * (line + 1)] = 2;
    for (let i = 0; i < line; i++) raw[y * (line + 1) + 1 + i] = px[y * line + i] - (y ? px[(y - 1) * line + i] : 0);
  }
  const part = (name, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); data.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)) >>> 0, data.length + 8);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw, { level: 4 })), part('IEND', Buffer.alloc(0))]);
}

/**
 * Готовый PNG. s: { icon, title, on компьютер включён, sub строка под названием, nums: [[число, подпись, важно?]] до трёх,
 * jobs: [{ t, p от 0 до 100 или нет, wait }] что идёт сейчас, idle текст, когда ничего не идёт }
 */
export function drawPic(s) {
  const px = Buffer.from(backdrop(!!s.on)), { text, width, box, stamp, small } = painter(px), hue = s.on ? AMBER : GREY;
  const nums = (s.nums || []).slice(0, 3), jobs = s.jobs || [], list = !nums.length && (jobs.length || s.idle);

  // значок справа; рядом со списком дел он вдвое меньше, чтобы не залезать на строки
  if (list) small(ICONS[s.icon] ?? ICONS.menu, W - PAD - ICON / 2, 150, hue);
  else stamp(ICONS[s.icon] ?? ICONS.menu, ICON, ICON, W - PAD - ICON + 10, s.jobs ? 130 : 190, hue);

  const state = s.on ? 'Компьютер включён' : 'Компьютер выключен';
  box(PAD, 128, Math.round(width('M', state)) + 82, 60, 30, s.on ? GREEN : WHITE, s.on ? 0.16 : 0.09);
  box(PAD + 26, 149, 18, 18, 9, s.on ? GREEN : GREY);
  text('M', state, PAD + 60, 171, s.on ? WHITE : SOFT);

  text('T', s.title, PAD - 4, 300, WHITE, W - PAD * 2 - ICON);
  if (s.sub) text('M', s.sub, PAD, 366, SOFT, W - PAD * 2 - ICON - 20);
  nums.forEach(([n, label, hot], i) => {
    const x = PAD + i * 278;
    text('N', String(n), x - 3, s.jobs ? 428 : 470, hot && Number(n) ? AMBER : WHITE, 260);
    text('M', label, x, s.jobs ? 480 : 526, SOFT, 262);
  });

  const row = (j, y) => {
    const bar = j.p >= 0 && j.p <= 100, right = bar ? 220 : 0;
    box(PAD, y, W - PAD * 2, 76, 20, WHITE, 0.07);
    box(PAD + 26, y + 30, 16, 16, 8, j.bad ? RED : j.wait ? GREY : AMBER);
    text('M', j.t, PAD + 62, y + 51, WHITE, W - PAD * 2 - 96 - right);
    if (bar) { box(W - PAD - 226, y + 32, 196, 12, 6, WHITE, 0.14); if (j.p > 3) box(W - PAD - 226, y + 32, Math.round(1.96 * j.p), 12, 6, AMBER); }
  };
  if (list) {
    if (!jobs.length) row({ t: s.idle, wait: 1 }, 440);
    jobs.slice(0, jobs.length > 3 ? 2 : 3).forEach((j, i) => row(j, 352 + i * 88));
    if (jobs.length > 3) row({ t: `и ещё ${jobs.length - 2}`, wait: 1 }, 528);
  } else if (s.jobs) row(jobs.length ? { ...jobs[0], t: jobs[0].t + (jobs.length > 1 ? ` и ещё ${jobs.length - 1}` : '') } : { t: s.idle || 'Сейчас ничего не запущено', wait: 1 }, 528);
  return png(px);
}
