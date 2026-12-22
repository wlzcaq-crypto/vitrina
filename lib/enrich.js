// Поиск мессенджеров и почты на сайте бизнеса и его страницах-визитках (taplink и т.п.).
// Обычный fetch с браузерным User-Agent, без браузера. Никогда не бросает ошибок.
// Здесь же общие функции раскладки ссылок по полям контактов (их используют провайдеры).
import { emptyContacts, normPhone, hostOf } from './analyze.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT = 8000;

// Сайты, которые не являются собственным сайтом бизнеса: запись онлайн, агрегаторы, мультиссылки, соцсети
export const NOT_OWN_SITE =
  /(^|\.)(yclients\.(com|ru)|dikidi\.(net|ru|app)|sonline\.su|arn\.su|booksy\.com|arnica\.pro|easyweek\.(io|ru)|restoplace\.(cc|ru)|biglion\.ru|kupikupon\.ru|zoon\.ru|flamp\.ru|2gis\.(ru|com)|yandex\.(ru|com)|ya\.ru|avito\.ru|ok\.ru|youtube\.com|youtu\.be|rutube\.ru|dzen\.ru|tiktok\.com|facebook\.com|fb\.com|twitter\.com|x\.com|pinterest\.(com|ru)|viber\.click|viber\.com|taplink\.(cc|ws|at|ru)|linktr\.ee|hipolink\.(net|me)|mssg\.me|bio\.link|inbio\.ru|lnk\.bio|wi-fi\.ru|delivery-club\.ru|tripadvisor\.(ru|com)|afisha\.ru|restoclub\.ru|vk\.cc|clck\.ru|ozon\.ru|wildberries\.ru|wb\.ru|apps\.apple\.com|play\.google\.com|instagram\.com|vk\.com|vk\.ru|t\.me|wa\.me|max\.ru)$/i;

// Страницы-визитки, на которых обычно лежат ссылки на мессенджеры
const LINK_PAGE = /(^|\.)(taplink\.(cc|ws|at|ru)|linktr\.ee|hipolink\.(net|me)|mssg\.me|bio\.link|inbio\.ru|lnk\.bio|tap\.link|msg\.link|vizitka\.online)$/i;

/** Убрать рекламные метки из ссылки (yclid, utm_*). */
// Без пересборки через URL(): иначе кириллические домены превращаются в punycode (xn--...).
export function cleanUrl(url) {
  let s = String(url || '').trim();
  if (!s) return '';
  const hash = s.includes('#') ? s.slice(s.indexOf('#')) : '';
  s = s.slice(0, s.length - hash.length);
  const q = s.indexOf('?');
  if (q >= 0) {
    const keep = s
      .slice(q + 1)
      .split('&')
      .filter((p) => p && !/^(utm_[^=]*|yclid|ysclid|gclid|fbclid|from|_openstat)(=|$)/i.test(p));
    s = s.slice(0, q) + (keep.length ? '?' + keep.join('&') : '');
  }
  try {
    s = decodeURI(s);
  } catch {}
  s = s.replace(/^(https?:\/\/[^/?#]+)\/$/i, '$1');
  return s + (hash.length > 1 ? hash : '');
}

/** Ник Telegram без @ ('name'), '+7XXXXXXXXXX' для ссылок по номеру, 'joinchat/..' или '+код' для приглашений. */
export function tgFrom(url) {
  let s = String(url || '');
  try {
    s = decodeURIComponent(s);
  } catch {}
  const m = s.match(/(?:t\.me|telegram\.me|telegram\.dog)\/(?:s\/)?([^?#"'\s<>]+)/i);
  const rest = (m ? m[1] : s).replace(/\/+$/, '').trim();
  if (/^joinchat\//i.test(rest)) return rest;
  if (/^[+\d()\s-]+$/.test(rest)) {
    const d = rest.replace(/\D/g, '');
    return d.length >= 10 && d.length <= 15 ? '+' + normPhone(d) : '';
  }
  const h = rest.split('/')[0].replace(/^@/, '');
  if (/^(share|iv|addstickers|proxy|socks|setlanguage|login|tg)$/i.test(h)) return '';
  if (/bot$/i.test(h) || /[?&]start(group)?=/i.test(s)) return ''; // бот записи, а не человек
  return /^\+?[\w.-]{2,64}$/.test(h) ? h : '';
}

/** Номер WhatsApp цифрами (7XXXXXXXXXX). */
export function waFrom(url) {
  let s = String(url || '');
  try {
    s = decodeURIComponent(s);
  } catch {}
  const m = s.match(/(?:wa\.me\/|phone=)\+?([\d()\s+-]{10,24})/i);
  if (m) {
    const d = m[1].replace(/\D/g, '');
    if (d.length >= 10 && d.length <= 15) return normPhone(d);
  }
  if (/wa\.me|whatsapp/i.test(s)) {
    const d = s.replace(/\?.*$/, '').replace(/\D/g, '');
    if (d.length >= 10 && d.length <= 15) return normPhone(d);
  }
  return '';
}

/**
 * Разложить ссылку в нужное поле контактов. hint — тип ссылки из источника
 * ('telegram', 'whatsapp', 'vkontakte', 'instagram', 'max', 'website', 'booking', ...).
 */
export function placeLink(c, raw, hint = '') {
  if (!raw) return false;
  const rawS = String(raw).trim();
  const t = String(hint).toLowerCase();
  if (/^mailto:/i.test(rawS) || t === 'email') {
    if (!c.email) c.email = rawS.replace(/^mailto:/i, '').split('?')[0].trim();
    return true;
  }
  if (/^tel:/i.test(rawS) || t === 'phone') {
    const p = normPhone(rawS.replace(/^tel:/i, ''));
    if (p.length === 11 && !c.phones.includes(p)) c.phones.push(p);
    return true;
  }
  // 2ГИС бывает ведёт на сайт через прокладку info2gis.tilda.ws/proxy…?target=настоящий адрес
  const via = /^https?:\/\/info2gis\.[^?]*\?(?:.*&)?target=([^&]+)/i.exec(rawS);
  if (via) {
    try { return placeLink(c, decodeURIComponent(via[1]), hint); } catch {}
  }
  const url = cleanUrl(rawS);
  const h = hostOf(url).toLowerCase();
  if (t === 'telegram' || /^(t\.me|telegram\.me|telegram\.dog)$/.test(h)) {
    const v = tgFrom(rawS);
    if (v && !c.telegram) c.telegram = v;
    return !!v;
  }
  if (t === 'whatsapp' || /(^|\.)(wa\.me|whatsapp\.com)$/.test(h)) {
    const v = waFrom(rawS);
    if (v && !c.whatsapp) c.whatsapp = v;
    return !!v;
  }
  if (t === 'vkontakte' || t === 'vk' || /(^|\.)(vk\.com|vk\.ru|vkontakte\.ru)$/.test(h)) {
    if (!c.vk) c.vk = url.replace(/^http:/, 'https:');
    return true;
  }
  if (t === 'instagram' || /(^|\.)instagram\.com$/.test(h)) {
    if (!c.instagram) c.instagram = url;
    return true;
  }
  if (t === 'max' || /(^|\.)max\.ru$/.test(h)) {
    if (!c.max) c.max = url;
    return true;
  }
  if (!h) return false;
  if (NOT_OWN_SITE.test(h) || /^n\d+\.yclients\.(com|ru)$/.test(h) || (t && t !== 'website' && t !== 'url')) {
    if (!c.other.includes(url)) c.other.push(url);
    return true;
  }
  if (!c.website) c.website = url;
  else if (hostOf(c.website) !== h && !c.other.includes(url)) c.other.push(url);
  return true;
}

// ───────── загрузка и разбор страниц ─────────

async function getHtml(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(/^https?:\/\//i.test(url) ? url : 'http://' + url, {
      signal: ctl.signal,
      redirect: 'follow',
      headers: { 'user-agent': UA, 'accept-language': 'ru-RU,ru;q=0.9', accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (type && !/html|text|json/i.test(type)) return null;
    const text = (await res.text()).slice(0, 1_500_000);
    return { html: text, url: res.url };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// Запасной путь: загрузить страницу в браузере (модуль браузера грузим только при необходимости)
async function getHtmlBrowser(url) {
  let page;
  try {
    const { newPage, sleep } = await import('./browser/cdp.js');
    page = await newPage();
    await page.navigate(/^https?:\/\//i.test(url) ? url : 'http://' + url, { timeout: 15000, waitUntil: 'domcontentloaded' });
    await sleep(1200);
    const html = await page.evaluate('document.documentElement.outerHTML', { timeout: 5000 });
    return { html: String(html || '').slice(0, 1_500_000), url: await page.url() };
  } catch {
    return null;
  } finally {
    await page?.close().catch(() => {});
  }
}

const EMAIL_BAD = /\.(png|jpe?g|gif|svg|webp|css|js)$|example\.|sentry|wixpress|domain\.|email\.com$|your@|@mail\.example|noreply|no-reply|test@/i;

function extract(html, baseUrl) {
  const found = emptyContacts();
  // ссылки бывают внутри JSON (\/), в атрибутах и просто текстом
  const src = html.replace(/\\\//g, '/').replace(/&amp;/g, '&').replace(/\\u002F/gi, '/');
  const grab = (re) => [...src.matchAll(re)].map((m) => m[0]);
  for (const u of grab(/(?:https?:)?\/\/(?:www\.)?(?:t\.me|telegram\.me)\/[^\s"'<>)\\]+/gi)) {
    const v = tgFrom(u);
    if (v && !found.telegram) found.telegram = v;
  }
  if (!found.telegram) {
    const m = src.match(/tg:\/\/resolve\?domain=([\w.]+)/i);
    if (m && !/bot$/i.test(m[1])) found.telegram = m[1];
  }
  for (const u of grab(/(?:https?:)?\/\/(?:wa\.me\/[^\s"'<>\\]+|(?:api\.|web\.)?whatsapp\.com\/send\/?\?[^\s"'<>\\]+)|whatsapp:\/\/send\?[^\s"'<>\\]+/gi)) {
    const v = waFrom(u);
    if (v && !found.whatsapp) found.whatsapp = v;
  }
  for (const u of grab(/https?:\/\/(?:www\.)?max\.ru\/[^\s"'<>)\\]+/gi)) {
    if (/max\.ru\/(?:u\/|join\/|[\w.-]{3,})/i.test(u) && !/max\.ru\/(?:static|assets|images|favicon|download|policy|legal)/i.test(u)) {
      found.max = found.max || u.replace(/[.,;]+$/, '');
    }
  }
  for (const u of grab(/https?:\/\/(?:www\.|m\.)?vk\.(?:com|ru)\/[^\s"'<>)\\]+/gi)) {
    if (/vk\.(com|ru)\/(share\.php|widget|js\/|images|away\.php|dev|wall-?\d|video|doc|app\d|login|im\b|write)/i.test(u)) continue;
    const m = u.match(/vk\.(?:com|ru)\/([\w.]+)/i);
    if (m && m[1].length > 2) {
      found.vk = found.vk || `https://vk.com/${m[1]}`;
    }
  }
  for (const u of grab(/https?:\/\/(?:www\.)?instagram\.com\/[^\s"'<>)\\]+/gi)) {
    const m = u.match(/instagram\.com\/([\w.]+)/i);
    if (m && !/^(p|explore|accounts|reel|stories|static|developer)$/i.test(m[1])) found.instagram = found.instagram || `https://instagram.com/${m[1]}`;
  }
  for (const m of src.matchAll(/mailto:([^"'?\s<>]+)/gi)) {
    const e = decodeURIComponent(m[1]).trim();
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e) && !EMAIL_BAD.test(e)) {
      found.email = found.email || e;
      break;
    }
  }
  if (!found.email) {
    const text = src.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
    for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)) {
      if (!EMAIL_BAD.test(m[0]) && !/@\dx\./.test(m[0])) {
        found.email = m[0];
        break;
      }
    }
  }
  for (const m of src.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    const p = normPhone(decodeURIComponent(m[1]));
    if (p.length === 11 && p[0] === '7' && !found.phones.includes(p)) found.phones.push(p);
    if (found.phones.length >= 5) break;
  }
  // ссылки на страницу контактов (для второго шага)
  const contactPages = [];
  try {
    const base = new URL(baseUrl);
    for (const m of src.matchAll(/href=["']([^"'#]+)["'][^>]*>([^<]{0,40})/gi)) {
      if (!/contact|kontakt|контакт|about|o-nas|о нас/i.test(m[1] + ' ' + m[2])) continue;
      try {
        const u = new URL(m[1], base);
        if (u.hostname === base.hostname && u.href !== base.href && !contactPages.includes(u.href)) contactPages.push(u.href);
      } catch {}
      if (contactPages.length >= 2) break;
    }
  } catch {}
  return { found, contactPages };
}

function merge(into, f) {
  for (const k of ['telegram', 'whatsapp', 'max', 'vk', 'instagram', 'email']) if (!into[k] && f[k]) into[k] = f[k];
  for (const p of f.phones) if (!into.phones.includes(p) && into.phones.length < 5) into.phones.push(p);
}

/**
 * Ищет мессенджеры, почту и телефоны на сайте и страницах-визитках бизнеса.
 * Возвращает только то, чего не было в contacts (поля как в emptyContacts()). Не бросает.
 * opts.browser = true — если обычный запрос не прошёл (бывает, что сеть не пускает к части хостингов),
 * открыть страницу в браузере Витрины (медленнее, до ~15 с на страницу). По умолчанию выключено.
 */
export async function findMessengers(contacts, opts = {}) {
  try {
    const c = { ...emptyContacts(), ...(contacts || {}) };
    const pages = [];
    if (c.website) pages.push(c.website);
    for (const o of c.other || []) if (LINK_PAGE.test(hostOf(o))) pages.push(o);
    if (!pages.length) return {};
    const acc = emptyContacts();
    const list = pages.slice(0, 4);
    const results = await Promise.all(list.map((u) => getHtml(u).then((r) => (r ? extract(r.html, r.url) : null))));
    if (opts.browser) {
      for (let i = 0; i < list.length; i++) {
        if (results[i]) continue;
        const r = await getHtmlBrowser(list[i]);
        if (r) results[i] = extract(r.html, r.url);
      }
    }
    const second = [];
    for (const r of results) {
      if (!r) continue;
      merge(acc, r.found);
      second.push(...r.contactPages);
    }
    const need = () => !(c.telegram || acc.telegram) || !(c.whatsapp || acc.whatsapp) || !(c.email || acc.email);
    if (need() && second.length) {
      const more = await Promise.all(second.slice(0, 2).map((u) => getHtml(u).then((r) => (r ? extract(r.html, r.url) : null))));
      for (const r of more) if (r) merge(acc, r.found);
    }
    const out = {};
    for (const k of ['telegram', 'whatsapp', 'max', 'vk', 'instagram', 'email']) if (!c[k] && acc[k]) out[k] = acc[k];
    const known = (c.phones || []).map(normPhone);
    const newPhones = acc.phones.filter((p) => !known.includes(p));
    if (newPhones.length) out.phones = [...(c.phones || []), ...newPhones];
    return out;
  } catch {
    return {};
  }
}
