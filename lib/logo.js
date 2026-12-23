// Логотип, фирменный цвет и фото с собственного сайта заведения. Без нейросети: открываем сайт во вкладке браузера,
// как человек, и ищем логотип по его месту в шапке. Каждую находку проверяет и чистит lib/sitegen/logo-pixels.js.
// Если уверенности нет, логотип не ставим: на демо остаётся название. С карт логотип не берём, только со своего сайта.
import { withPage } from './printer.js';
import { cleanLogo, readLogo } from './sitegen/logo-pixels.js';
import { brandColor } from './sitegen/logo.js';

// Выполняется на странице заведения. Ничего не нажимает и не отправляет.
export function scanSite(name) {
  const plain = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const words = plain(name).split(/[^а-яa-z0-9]+/).filter((w) => w.length > 3);
  const attrs = (e) => plain([e.id, e.getAttribute?.('class'), e.getAttribute?.('alt'), e.getAttribute?.('title'), e.getAttribute?.('aria-label')].join(' '));
  const LOGO = /(?:^|[^a-zа-я])(?:logo|logotip|logotype|лого|логотип|brand)|logo(?:$|[^a-z])|[_-]logo|sitelogo/;
  const BAD = /visa|mastercard|maestro|(?:^|[^a-z])mir[-_.]|sber|tinkoff|yookassa|robokassa|payment|paypal|whats|telegram|viber|vkontakte|(?:^|[^a-z])vk[-_.]|instagram|youtube|facebook|odnoklas|(?:^|[^a-z])max[-_.]|phone|cart|basket|search|burger|hamburger|menu-icon|flag|banner|slide|partner|client|sertif|award|rating|yclients|dikidi|bitrix|counter|top-?mail|liveinternet|appstore|app-store|google-?play|arrow|close|user|avatar|captcha|cookie|placeholder|no-?photo|loader|spinner/;
  const abs = (u) => { try { return new URL(u, location.href).href; } catch { return ''; } };
  const found = [];
  // строка меню вверху страницы: на конструкторах вроде Tilda у шапки и логотипа нет понятных имён
  const links = [...document.querySelectorAll('a,button')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width > 20 && r.height > 8 && r.top + scrollY < 170 && (e.textContent || '').trim().length > 2);
  const inRow = (r) => links.filter(([, b]) => b.left > r.right && b.top + b.height / 2 > r.top - 6 && b.top + b.height / 2 < r.bottom + 6).length >= 3;
  const svgSrc = (el, r) => {
    const c = el.cloneNode(true), a = [el, ...el.querySelectorAll('*')], b = [c, ...c.querySelectorAll('*')];
    a.forEach((n, i) => {
      const s = getComputedStyle(n);
      for (const k of ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-rule', 'stop-color']) if (s.getPropertyValue(k)) b[i].style.setProperty(k, s.getPropertyValue(k));
      if (n.tagName.toLowerCase() === 'use') {
        const ref = document.querySelector((n.getAttribute('href') || n.getAttribute('xlink:href') || '').replace(/^[^#]*/, '') || '#-');
        if (!ref) return void (c.dataset.lost = '1');
        if (ref) { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); if (ref.getAttribute('viewBox')) g.setAttribute('viewBox', ref.getAttribute('viewBox')); g.innerHTML = ref.innerHTML; b[i].replaceWith(g); }
      }
    });
    if (c.dataset.lost || c.querySelector('foreignObject,script')) return '';
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('width', Math.round(r.width * 3)); c.setAttribute('height', Math.round(r.height * 3));
    if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
  };
  for (const el of document.querySelectorAll('img,svg,[class*="logo" i],[id*="logo" i],a[href="/"]')) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg' ? el.parentElement?.closest('svg') : el.closest('svg')) continue;
    const r = el.getBoundingClientRect(), top = r.top + scrollY, st = getComputedStyle(el);
    if (r.width < 28 || r.height < 16 || r.width > 640 || r.height > 280 || top > 320 || top < -40 || st.visibility === 'hidden' || Number(st.opacity) < 0.1) continue;
    let src = '';
    if (tag === 'img') src = el.currentSrc || el.src || abs(el.dataset.src || el.dataset.original || '');
    else if (tag === 'svg') src = svgSrc(el, r);
    else { const m = /url\(["']?([^"')]+)/.exec(st.backgroundImage); if (m) src = abs(m[1]); }
    if (!src || /^data:image\/gif/.test(src)) continue;
    const link = el.closest('a'), up = [el.parentElement, el.parentElement?.parentElement, link].filter(Boolean);
    const file = /^data:/.test(src) ? '' : plain(decodeURIComponent(src.split(/[?#]/)[0].split('/').slice(-2).join('/')).slice(-120));
    const own = attrs(el) + ' ' + file, near = up.map(attrs).join(' ');
    let score = 0; const why = [];
    const add = (n, t) => { score += n; why.push(t); };
    if (LOGO.test(own)) add(6, 'назван логотипом'); else if (LOGO.test(near)) add(5, 'в блоке логотипа');
    let home = false;
    if (link) { const h = link.getAttribute('href') || ''; try { const u = new URL(h, location.href); home = u.origin === location.origin && /^\/(?:index\.\w+|ru\/?)?$/.test(u.pathname) && !u.search && !(u.hash && u.hash.length > 4); } catch {} }
    if (home) add(4, 'ведёт на главную');
    const bar = !!el.closest('header,[class*="header" i],[id*="header" i],nav,[class*="menu" i],[class*="top" i]');
    if (bar) add(2, 'в шапке');
    // картинка посреди страницы логотипом не считается, даже если так названа: это может быть партнёр или рисунок
    if (!bar && !home && top > 90) add(-6, 'не в шапке и не ссылка на главную');
    if (tag !== 'a' && !LOGO.test(own + near) && top < 110 && r.width >= 40 && r.height >= 22 && r.height <= 120 && r.left < innerWidth * 0.3 && inRow(r)) add(5, 'в одной строке с меню');
    if (words.some((w) => plain(el.getAttribute?.('alt') || '').includes(w))) add(3, 'подписан названием');
    if (top < 160) add(1, 'вверху');
    if (r.left < innerWidth * 0.35 || Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.12) add(1, 'слева или по центру');
    if (BAD.test(own) || BAD.test(link?.getAttribute('href') || '')) add(-9, 'чужой значок');
    if (link && !home && /^https?:/i.test(link.getAttribute('href') || '') && new URL(link.href).hostname.replace(/^www\./, '') !== location.hostname.replace(/^www\./, '')) add(-6, 'ведёт на чужой сайт');
    if (el.closest('footer,[class*="footer" i],[class*="slider" i],[class*="swiper" i],[class*="partner" i],[class*="social" i],[class*="messenger" i]')) add(-6, 'не в шапке');
    if (r.width / r.height > 0.8 && r.width / r.height < 1.25 && r.width < 40) add(-4, 'мелкий значок');
    found.push({ src, score, why, w: Math.round(r.width), h: Math.round(r.height) });
  }
  const best = new Map();
  for (const x of found) if (!best.has(x.src) || best.get(x.src).score < x.score) best.set(x.src, x);
  const photos = [];
  for (const el of document.querySelectorAll('img,[style*="background-image"],.t-bgimg,[data-original]')) {
    const bg = /url\(["']?([^"')]+)/.exec(getComputedStyle(el).backgroundImage)?.[1];
    const src = el.tagName === 'IMG' ? el.currentSrc || el.src : abs(el.dataset?.original || bg || '');
    const r = el.getBoundingClientRect();
    if (!/^https:\/\//.test(src) || /\.(svg|gif)(\?|$)/i.test(src) || LOGO.test(plain(src)) || BAD.test(plain(src.split('/').pop())) || photos.includes(src)) continue;
    if (el.tagName === 'IMG' ? el.naturalWidth >= 640 && el.naturalHeight >= 420 && el.naturalWidth / el.naturalHeight < 2.6 : r.width >= 300 && r.height >= 220) photos.push(src);
  }
  return {
    url: location.href,
    logos: [...best.values()].filter((x) => x.score >= 7).sort((a, b) => b.score - a.score).slice(0, 6),
    seen: found.length,
    theme: document.querySelector('meta[name="theme-color"]')?.content || '',
    photos: photos.slice(0, 16),
  };
}

const TYPES = [[/^\x89PNG/, 'image/png'], [/^\xff\xd8\xff/, 'image/jpeg'], [/^RIFF....WEBP/s, 'image/webp'], [/^GIF8/, 'image/gif'], [/^....ftypavif/s, 'image/avif']];
/** Картинка с сайта в виде data:. Тип смотрим по содержимому: серверы часто врут. */
export async function grab(src, referer = '') {
  if (/^data:image\/(png|jpeg|webp|svg\+xml)/i.test(src)) return src.length < 3e6 ? src : '';
  if (!/^https?:\/\//i.test(src)) return '';
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'image/*,*/*;q=0.8', ...(referer ? { referer } : {}) } });
    if (!r.ok || Number(r.headers.get('content-length')) > 4e6) return '';
    const b = Buffer.from(await r.arrayBuffer());
    if (!b.length || b.length > 4e6) return '';
    return asData(b);
  } catch { return ''; }
}
function asData(b) {
  const head = b.subarray(0, 16).toString('latin1');
  const type = TYPES.find(([re]) => re.test(head))?.[1] || (/<svg[\s>]/i.test(b.subarray(0, 3000).toString('utf8')) ? 'image/svg+xml' : '');
  return type ? `data:${type};base64,${b.toString('base64')}` : '';
}

export const WHY = {
  nosite: 'У заведения нет своего сайта, логотип взять неоткуда',
  offline: 'Сайт не открылся',
  none: 'На сайте нет логотипа-картинки: похоже, название написано обычным текстом',
  background: 'Логотип на сайте вклеен в картинку с фоном, чисто вырезать не получится',
  small: 'Логотип на сайте слишком мелкий, на экране будет мутным',
  photo: 'В шапке сайта фотография, а не логотип',
  shape: 'В шапке длинная полоса или баннер, а не логотип',
  empty: 'Картинка логотипа пустая',
  broken: 'Картинка логотипа не открылась',
};

/**
 * Бренд заведения с его сайта. { logo, color, photos, why, tried }: logo null, если надёжного логотипа нет, причина в why.
 * Кандидатов проверяем по очереди от самого похожего; сомнительные не берём.
 */
export function siteBrand(site, name, { page = withPage, timeout = 25000, load = grab, onHeader = null } = {}) {
  return page(async (tab) => {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 850, deviceScaleFactor: 1, mobile: false });
    try { await tab.navigate(site, { timeout }); } catch { return { logo: null, color: '', photos: [], why: 'offline', tried: [] }; }
    await tab.waitFor('document.readyState === "complete"', { timeout: 6000 });
    // ждём картинки шапки и сам текст: сайты на конструкторах рисуют их уже после загрузки
    await tab.waitFor('document.body && document.body.innerText.trim().length > 80 && [...document.images].every((i) => i.complete || i.getBoundingClientRect().top > 320)', { timeout: 7000 });
    await new Promise((r) => setTimeout(r, 1500));
    const look = () => tab.evaluate(`(${scanSite})(${JSON.stringify(String(name || ''))})`).catch(() => null);
    let scan = await look();
    if (scan && !scan.logos.length) { await new Promise((r) => setTimeout(r, 3000)); scan = (await look()) || scan; }
    if (!scan || !/^https?:/.test(scan.url)) return { logo: null, color: '', photos: [], why: 'offline', tried: [] };
    // снимок шапки настоящего сайта: сверить глазами, тот ли логотип взят (scripts/check-logos.mjs)
    if (onHeader) await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: 1366, height: 300, scale: 0.6 } }).then((x) => onHeader('data:image/jpeg;base64,' + x.data), () => {});
    // картинки, которые вкладка уже скачала: сайт с защитой от программ по второму разу их не отдаст
    const cached = new Map();
    const frame = (await tab.send('Page.getFrameTree').catch(() => null))?.frameTree?.frame?.id;
    if (frame) for (const x of scan.logos) if (/^https?:/i.test(x.src)) {
      const c = await tab.send('Page.getResourceContent', { frameId: frame, url: x.src }).catch(() => null);
      if (c?.content && c.content.length < 5e6) cached.set(x.src, asData(Buffer.from(c.content, c.base64Encoded ? 'base64' : 'utf8')));
    }
    await tab.navigate('about:blank', { timeout: 10000 });
    const tried = [];
    let logo = null;
    for (const x of scan.logos) {
      const data = cached.get(x.src) || (await load(x.src, scan.url));
      const r = data ? await tab.evaluate(`(${readLogo})(${JSON.stringify(data)}, ${cleanLogo})`, { timeout: 20000 }).catch(() => ({ ok: false, why: 'broken' })) : { ok: false, why: 'broken' };
      tried.push({ src: x.src.slice(0, 200), score: x.score, signs: x.why, why: r.ok ? '' : r.why });
      if (r.ok) { logo = { ...r.logo, from: new URL(scan.url).hostname.replace(/^www\./, '') }; break; }
    }
    return { logo, color: brandColor(logo, scan.theme), photos: scan.photos, why: logo ? '' : tried[0]?.why || 'none', tried };
  });
}
