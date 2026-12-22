// Картинки к экранам бота: рисует буквы, значки и козырёк витрины и складывает их в lib/cloud/pic-data.js.
// Сам бот потом собирает из них картинку без браузера (lib/cloud/pic.js), поэтому она одинаковая в программе и на Vercel.
// Запускать, только если меняете вид: node build/bot-pics.mjs (нужен Playwright с Chromium).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(import.meta.dirname, '..');
const font = (w) => ['cyrillic', 'latin'].map((r) => `@font-face{font-family:G${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, `public/vendor/fonts/golos-text-${r}-${w}-normal.woff2`), 'base64')});unicode-range:${r === 'cyrillic' ? 'U+0400-04FF,U+2116' : 'U+0000-00FF,U+2000-206F,U+20BD,U+2212'}}`).join('');

const RU = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя', EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', NUM = '0123456789', SIGN = ' .,:;!?-–—…«»"\'()/+%№&·@#₽_';
const FONTS = { T: [104, 700, RU + EN + NUM + ' -,.'], N: [84, 700, NUM + ' %+'], M: [38, 500, RU + EN + NUM + SIGN] };

// линии на поле 24×24
const ICONS = {
  menu: '<path d="M3 10l1.5-6h15L21 10M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M4.5 13v7h15v-7M9.5 20v-4.5h5V20"/>',
  run: '<path d="M12 3a9 9 0 1 1-8.5 6M12 7.5V12l3 2.2M3.2 4.2l.3 4.8 4.6-1.1"/>',
  write: '<path d="M21 3L10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6z"/>',
  base: '<rect x="3" y="4" width="18" height="16" rx="2.2"/><circle cx="8.6" cy="10.2" r="2.1"/><path d="M5.4 16.2c.6-1.8 1.8-2.6 3.2-2.6s2.6.8 3.2 2.6M14.6 9h3.6M14.6 12.4h3.6M14.6 15.8h2.2"/>',
  demo: '<rect x="3" y="4" width="18" height="16" rx="2.2"/><path d="M3 8.6h18M6 6.3h.01M8.4 6.3h.01M6.4 12h5M6.4 15h3.4"/><path d="M14.4 11.6h3.4v5h-3.4z"/>',
  orders: '<path d="M12 3l8.4 4.4v9.2L12 21l-8.4-4.4V7.4zM3.6 7.4L12 12l8.4-4.6M12 12v9M7.6 5.3l8.6 4.6"/>',
  stats: '<path d="M4 20h16M6.5 16.5v-4M11 16.5V8M15.5 16.5v-6M20 5.5l-4.4 2.4L11 4.6 5 8.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="M15.8 15.8L21 21M10.5 14.2s-2.9-2.6-2.9-4.6a2.9 2.9 0 0 1 5.8 0c0 2-2.9 4.6-2.9 4.6zM10.5 9.6h.01"/>',
  outreach: '<path d="M4 10v4a1 1 0 0 0 1 1h2.4L17 19.6V4.4L7.4 9H5a1 1 0 0 0-1 1zM8 15l1.4 5h2.2l-1-3.6M20 9.4a4 4 0 0 1 0 5.2"/>',
  inbox: '<path d="M3.5 5.5h12v8.4H9.2L6 16.8v-2.9H3.5zM18.4 9.2h2.1v8.4H18v2.9l-3.2-2.9H9.6M7 9.2h5M7 11.4h3"/>',
  settings: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h7M15 17h5"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="13" cy="17" r="2"/>',
  pc: '<rect x="3" y="4" width="18" height="12.4" rx="2"/><path d="M9 20.4h6M12 16.4v4M12 7.4v3.2M9.7 8.6a3.3 3.3 0 1 0 4.6 0"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M15.8 8.2l-2 5.6-5.6 2 2-5.6zM12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21"/>',
};
const ICON = 300;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<style>${font(500)}${font(700)}</style><p style="font:20px G500">Аа Aa ₽№</p><p style="font:20px G700">Аа Aa</p>`);
const got = await page.evaluate(async ({ FONTS, ICONS, ICON }) => {
  await document.fonts.ready;
  const ctxOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  const alpha = (x, w, h) => { const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return a; };
  const fonts = {};
  for (const [k, [size, weight, chars]] of Object.entries(FONTS)) {
    await document.fonts.load(`${size}px G${weight}`, chars);
    const W = size * 2, H = size * 2, x = ctxOf(W, H), g = {};
    x.font = `${size}px G${weight}`;
    for (const ch of new Set(chars)) {
      x.clearRect(0, 0, W, H); x.fillText(ch, size / 2, size * 1.3);
      const a = alpha(x, W, H); let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let i = 0; i < a.length; i++) if (a[i] > 8) { const X = i % W, Y = (i / W) | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      const w = x1 < 0 ? 0 : x1 - x0 + 1, h = x1 < 0 ? 0 : y1 - y0 + 1, px = [];
      for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) px.push(a[(y0 + y) * W + x0 + i]);
      g[ch] = { m: [w, h, x0 - size / 2, y0 - Math.round(size * 1.3), Math.round(x.measureText(ch).width * 10) / 10], px };
    }
    fonts[k] = g;
  }
  const icons = {};
  for (const [k, body] of Object.entries(ICONS)) {
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${ICON}" height="${ICON}" viewBox="1.5 1.5 21 21" fill="none" stroke="#000" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`);
    await img.decode();
    const x = ctxOf(ICON, ICON); x.drawImage(img, 0, 0); icons[k] = [...alpha(x, ICON, ICON)];
  }
  return { fonts, icons };
}, { FONTS, ICONS, ICON });
await browser.close();

// 16 ступеней прозрачности глазу хватает, а сжимается это вдвое лучше
const bytes = [], fonts = {}, icons = {};
let at = 0;
const put = (px) => { const o = at; for (const v of px) bytes.push(Math.round(v / 17) * 17); at += px.length; return o; };
for (const [k, g] of Object.entries(got.fonts)) fonts[k] = Object.fromEntries(Object.entries(g).map(([ch, { m, px }]) => [ch, [...m, put(px)]]));
for (const [k, px] of Object.entries(got.icons)) icons[k] = put(px);
const z = zlib.deflateRawSync(Buffer.from(bytes), { level: 9 }).toString('base64');
fs.writeFileSync(path.join(ROOT, 'lib/cloud/pic-data.js'), `// Собрано build/bot-pics.mjs, руками не править. Буквы: [ширина, высота, сдвиг x, сдвиг y, шаг, начало]; шрифт Golos Text (OFL).
export const ICON = ${ICON};
export const FONTS = ${JSON.stringify(fonts)};
export const ICONS = ${JSON.stringify(icons)};
export const DATA = '${z}';
`);
console.log(`lib/cloud/pic-data.js: ${Math.round(fs.statSync(path.join(ROOT, 'lib/cloud/pic-data.js')).size / 1024)} КБ`);
