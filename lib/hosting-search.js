// Чтобы настоящий сайт («Сайт для хостинга») нормально жил в поиске и не зависел от чужих серверов:
// свои шрифты, заголовок и описание, разметка заведения, robots.txt, карта сайта, страница 404.
import { esc } from './sitegen/html.js';
import { weekHours } from './sitegen/defaults.js';
import { resolveTheme } from './sitegen/themes.js';

// без современного браузера в запросе Google отдаёт тяжёлые ttf без деления на алфавиты
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const SUBSETS = new Set(['cyrillic', 'latin', 'latin-ext']); // знак рубля лежит в latin-ext

/** Шрифты Google в папку fonts. Не скачался хоть один: оставляем страницу как была, ok: false. */
export async function localFonts(html, fetchFn = fetch) {
  const link = html.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/[^"]+)">/);
  if (!link) return { html, files: [], ok: true };
  try {
    const get = async (u) => { const r = await fetchFn(u, { signal: AbortSignal.timeout(25000), headers: { 'user-agent': UA } }); if (!r.ok) throw new Error('font'); return r; };
    const css = await (await get(link[1].replace(/&amp;/g, '&'))).text();
    const names = new Map();
    let out = '';
    for (const [, sub, face] of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)) {
      const u = face.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/)?.[1];
      if (!SUBSETS.has(sub)) continue;
      if (!u) throw new Error('font');
      if (!names.has(u)) names.set(u, `${(face.match(/font-family:\s*'([^']+)'/)?.[1] || 'font').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${sub}-${names.size + 1}.woff2`);
      out += face.replace(u, names.get(u)) + '\n';
    }
    if (!names.size) throw new Error('font');
    const files = await Promise.all([...names].map(async ([u, n]) => {
      const b = Buffer.from(await (await get(u)).arrayBuffer());
      if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error('font');
      return ['fonts/' + n, b];
    }));
    html = html.replace(/<link rel="preconnect" href="https:\/\/fonts\.[^>]+>/g, '').replace(link[0], () => '<link rel="stylesheet" href="fonts/fonts.css">');
    return { html, files: [['fonts/fonts.css', Buffer.from(out)], ...files], ok: true };
  } catch {
    return { html, files: [], ok: false };
  }
}

/** «моясалон.рф/страница» → https://xn--….xn--p1ai. Пусто, если это не адрес. */
export function siteOrigin(s) {
  s = String(s || '').trim();
  if (!s || /\s/.test(s)) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    return /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(u.hostname) && !u.port && !u.username ? 'https://' + u.hostname : '';
  } catch { return ''; }
}

const TYPE = { barber: 'HairSalon', beauty: 'BeautySalon', nails: 'NailSalon', cafe: 'CafeOrCoffeeShop', bakery: 'Bakery', fitness: 'ExerciseGym', auto: 'AutoRepair', flowers: 'Florist' };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Разметка заведения. Только то, что известно из карточки: рейтинг с карт сюда не ставим, Google такое запрещает. */
export function placeData({ lead, c, origin, image }) {
  const p = c.point, d = { '@context': 'https://schema.org', '@type': TYPE[c.kind] || 'LocalBusiness', name: c.name };
  if (c.phone) d.telephone = c.phone;
  if (c.address || c.city) d.address = { '@type': 'PostalAddress', ...(c.address ? { streetAddress: c.address } : {}), ...(c.city ? { addressLocality: c.city } : {}), addressCountry: 'RU' };
  if (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon)) d.geo = { '@type': 'GeoCoordinates', latitude: +p.lat, longitude: +p.lon };
  if (origin) { d.url = origin + '/'; if (image) d.image = image; }
  // часы только настоящие: примерные часы ниши поисковикам не сообщаем
  if (lead.schedule || lead.hours) {
    const h = weekHours(c.hours).map((t, i) => { const m = t.match(/^(\d{1,2}:\d\d)\s*[–—-]\s*(\d{1,2}:\d\d)$/); return m && { '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[i], opens: m[1].padStart(5, '0'), closes: m[2].padStart(5, '0') === '24:00' ? '23:59' : m[2].padStart(5, '0') }; }).filter(Boolean);
    if (h.length) d.openingHoursSpecification = h;
  }
  return d;
}

/** Заголовок с тем, что ищут люди (кто это и где), описание, картинка для ссылки, разметка. */
export function searchHead(html, { lead, c, origin }) {
  const what = String((lead.rubrics || [])[0]?.name || (lead.rubrics || [])[0] || '').trim();
  const has = (a, b) => a.toLowerCase().includes(b.toLowerCase());
  const title = [c.name, what && !has(c.name, what) ? what : '', c.city && !has(c.name, c.city) ? c.city : ''].filter(Boolean).join(', ') + (what ? '' : ': ' + c.tagline);
  const end = (s) => (/[.!?…]$/.test(s) ? s : s + '.');
  const desc = [c.tagline, c.sub, [c.city, c.address].filter(Boolean).join(', '), c.phone].filter(Boolean).map((s) => end(String(s).trim())).join(' ').slice(0, 300);
  let image = '';
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${esc(desc)}">`)
    .replace(/<meta property="og:image" content="([^"]*)">/, (all, u) => {
      image = /^https?:/.test(u) ? u : origin ? `${origin}/${u}` : '';
      return image ? `<meta property="og:image" content="${image}">` : ''; // относительный адрес мессенджеры не понимают
    });
  const data = JSON.stringify(placeData({ lead, c, origin, image: image.replace(/&amp;/g, '&') })).replace(/</g, '\\u003c');
  const add = `${origin ? `<link rel="canonical" href="${origin}/">\n<meta property="og:url" content="${origin}/">\n` : ''}<meta property="og:type" content="website">\n<script type="application/ld+json">${data}</script>\n`;
  return html.replace('</head>', () => add + '</head>');
}

export const robotsTxt = (origin) => `User-agent: *\nDisallow: /zayavka-data/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;
export const sitemapXml = (origin) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc></url>\n</urlset>\n`;
export const HTACCESS = 'ErrorDocument 404 /404.html\n';

/** Страница «Такой страницы нет» в цветах сайта. Открывается с любого адреса, поэтому без своих файлов рядом. */
export function page404(c) {
  const { pal } = resolveTheme(c.theme, c.kind), tel = String(c.phone || '').replace(/[^\d+]/g, '');
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Такой страницы нет. ${esc(c.name)}</title>
<style>*{box-sizing:border-box;margin:0}body{min-height:100vh;min-height:100dvh;display:grid;align-content:center;gap:20px;padding:32px clamp(20px,8vw,120px);background:${pal.bg};color:${pal.ink};font:18px/1.5 system-ui,sans-serif}h1{font-size:clamp(32px,6vw,64px);line-height:1.1;font-weight:600;max-width:14ch}p{max-width:36em}a{color:inherit;text-underline-offset:4px}nav{display:flex;flex-wrap:wrap;gap:12px 28px}nav a{padding:10px 0}</style></head>
<body><p>${esc(c.name)}</p><h1>Такой страницы нет</h1><p>Возможно, в адресе опечатка или страницу убрали.</p><nav><a href="/">На главную</a>${tel ? `<a href="tel:${esc(tel)}">Позвонить: ${esc(c.phone)}</a>` : ''}</nav></body></html>
`;
}
