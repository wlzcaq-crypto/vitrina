// Нормализация контактов, проверка сайта, оценка потенциала лида.
import { madeWith, ownerFromHtml } from '../public/js/owner.js';
import dns from 'node:dns';
import { siteSecurity, certDaysLeft } from './sitesec.js';

// Сначала IPv4. У многих сайтов (в том числе *.clients.site Яндекса) есть IPv6-адрес, а IPv6 у провайдера
// часто не работает: fetch тогда ждёт 10 с и сайт ложно считается «не открылся». Браузер и curl
// переключаются на IPv4 сами, Node нет. Настройка общая для процесса: DeepSeek, Vercel и проверка сайтов.
dns.setDefaultResultOrder('ipv4first');

// Ссылки, которые сайтом не считаются: соцсети, мессенджеры, мультиссылки, карты, агрегаторы и онлайн-запись.
const NOT_SITE_HOST =
  /(^|\.)(vk\.com|vk\.ru|vk\.me|vk\.link|vk\.cc|vkontakte\.ru|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|t\.me|telegram\.me|telegram\.org|telegram\.dog|wa\.me|wa\.link|whatsapp\.com|ok\.ru|odnoklassniki\.ru|youtube\.com|youtu\.be|rutube\.ru|dzen\.ru|tiktok\.com|pinterest\.(com|ru)|taplink\.(cc|ws|at|ru|me)|linktr\.ee|hipolink\.(net|me)|mssg\.me|lnk\.bio|link\.me|bio\.link|vsite\.biz|avito\.ru|yandex\.(ru|com|by|kz|net)|ya\.ru|2gis\.(ru|com|kz)|zoon\.ru|flamp\.ru|yell\.ru|max\.ru|dikidi\.(net|ru|app)|yclients\.(com|ru)|y-clients\.com|booksy\.com|sonline\.su|arnica\.pro|restoclub\.ru|tripadvisor\.(ru|com)|google\.(com|ru)|goo\.gl|g\.page|clck\.ru|profi\.ru|delivery-club\.ru|sbermarket\.ru|kuper\.ru|navse360\.ru|360tours\.ru|3dtour\.ru|viber\.com|vb\.me|ozon\.ru|wildberries\.ru)$/i;

const LEGACY_HOST = /(^|\.)(ucoz\.(ru|net|com|org)|narod\.ru|nethouse\.ru|jimdo(free)?\.com|setup\.ru|wixsite\.com|000webhostapp\.com|webnode\.(ru|com)|at\.ua|business\.site|clients\.site|tb\.ru|mya5\.ru|okis\.ru)$/i;

export function hostOf(url) {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : 'http://' + url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function emptyContacts() {
  return { phones: [], email: '', website: '', telegram: '', whatsapp: '', vk: '', max: '', instagram: '', other: [] };
}

// Бот, а не живой человек: у ботов Telegram имя всегда кончается на «bot» (@salon_bot, @BookingBot),
// ссылка вида t.me/x?start=… — тоже запуск бота. Ботам не пишем: они не ответят по-человечески.
export function isBotHandle(v) {
  const s = String(v || '').trim();
  if (!s) return false;
  if (/[?&]start(group)?=/i.test(s)) return true;
  const h = s.replace(/^.*(?:t\.me|telegram\.me|telegram\.dog|max\.ru)\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  return /bot$/i.test(h) || /(^|[_.-])бот$/i.test(h);
}

function tgHandle(v) {
  const m = String(v).match(/(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)?([\w.-]+)/i);
  if (m) return m[1];
  return String(v).replace(/^@/, '').trim();
}
function waNumber(v) {
  const m = String(v).match(/(?:wa\.me|phone=)\/?(\d{7,15})/i);
  if (m) return m[1];
  const d = String(v).replace(/\D/g, '');
  return d.length >= 10 ? d : '';
}

export function normPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) return '7' + d.slice(1);
  if (d.length === 10) return '7' + d;
  return d;
}
export function fmtPhone(raw) {
  const d = normPhone(raw);
  if (d.length !== 11) return String(raw || '');
  return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}`;
}

// contact_groups из 2ГИС -> наш формат
export function normalizeContacts(groups = []) {
  const c = emptyContacts();
  for (const g of groups || []) {
    for (const it of g.contacts || []) {
      const type = String(it.type || '').toLowerCase();
      const value = String(it.value || it.text || '').trim();
      const url = String(it.url || '').trim();
      if (!value && !url) continue;
      if (type === 'phone') {
        const p = normPhone(value);
        if (p && !c.phones.includes(p)) c.phones.push(p);
      } else if (type === 'email') c.email = c.email || value;
      else if (type === 'telegram') c.telegram = c.telegram || tgHandle(value || url);
      else if (type === 'whatsapp') c.whatsapp = c.whatsapp || waNumber(value || url);
      else if (type === 'vkontakte') c.vk = c.vk || (url || value);
      else if (type === 'instagram') c.instagram = c.instagram || (url || value);
      else if (type === 'max') c.max = c.max || (url || value);
      else if (type === 'website') classifyLink(url || value, c);
      else if (['viber', 'youtube', 'odnoklassniki', 'facebook', 'twitter'].includes(type)) c.other.push(url || value);
    }
  }
  return c;
}

// Ссылка ведёт не на собственный сайт (соцсеть, мессенджер, карты, агрегатор)
export function isNotSite(url) {
  const raw = String(url || '').trim();
  if (!raw || raw.startsWith('@')) return true;
  const h = hostOf(raw);
  if (!h || !h.includes('.')) return true;
  if (/^sites\.google\.com$/i.test(h)) return false; // Google Сайты: настоящий сайт на домене Google
  return NOT_SITE_HOST.test(h);
}

// Раскладывает ссылку по нужному полю контактов (мутирует c)
export function classifyLink(link, c) {
  const raw = String(link || '').trim();
  if (!raw) return c;
  const h = hostOf(raw);
  const add = (v) => {
    if (v && !c.other.includes(v)) c.other.push(v);
  };
  if (/^(t\.me|telegram\.me|telegram\.dog)$/i.test(h)) c.telegram = c.telegram || tgHandle(raw);
  else if (/(^|\.)(vk\.(com|ru|me|link|cc)|vkontakte\.ru)$/i.test(h)) c.vk = c.vk || raw;
  else if (/(^|\.)(instagram\.com|instagr\.am)$/i.test(h)) c.instagram = c.instagram || raw;
  else if (/(^|\.)max\.ru$/i.test(h)) c.max = c.max || raw;
  else if (/(^|\.)(wa\.me|wa\.link|whatsapp\.com)$/i.test(h)) {
    const n = waNumber(raw);
    if (n) c.whatsapp = c.whatsapp || n;
    else add(raw);
  } else if (isNotSite(raw)) add(raw);
  else c.website = c.website || raw;
  return c;
}

// Приводит контакты к общему виду: соцсети не считаются сайтом, телефоны в цифрах, без дублей.
export function sanitizeContacts(src) {
  const c = { ...emptyContacts(), ...(src || {}) };
  c.other = [...new Set((c.other || []).filter(Boolean).map(String))];
  c.phones = [...new Set((c.phones || []).map(normPhone).filter((p) => p.length >= 10))];
  if (c.website && isNotSite(c.website)) {
    const w = c.website;
    c.website = '';
    classifyLink(w, c);
  }
  if (c.telegram) c.telegram = tgHandle(c.telegram);
  // бот вместо контакта: убираем из мессенджеров, ссылку оставляем в «прочих»
  if (c.telegram && isBotHandle(c.telegram)) {
    const link = 'https://t.me/' + c.telegram.replace(/^@/, '');
    if (!c.other.includes(link)) c.other.push(link);
    c.telegram = '';
  }
  if (c.max && /max\.ru\//i.test(c.max) && isBotHandle(c.max)) {
    if (!c.other.includes(c.max)) c.other.push(c.max);
    c.max = '';
  }
  if (c.whatsapp) c.whatsapp = String(c.whatsapp).replace(/\D/g, '');
  for (const k of ['email', 'vk', 'max', 'instagram', 'website']) c[k] = String(c[k] || '').trim();
  return c;
}

// Дописывает в контакты то, чего там не было (ничего не затирает)
export function mergeContacts(base, extra) {
  const c = sanitizeContacts(base);
  if (!extra) return c;
  const e = sanitizeContacts(extra);
  for (const k of ['email', 'website', 'telegram', 'whatsapp', 'vk', 'max', 'instagram']) if (!c[k] && e[k]) c[k] = e[k];
  for (const p of e.phones) if (!c.phones.includes(p)) c.phones.push(p);
  for (const o of e.other) if (!c.other.includes(o)) c.other.push(o);
  return sanitizeContacts(c);
}

export function hasMessenger(c) {
  return !!(c && (c.telegram || c.whatsapp || c.max || c.vk));
}

// Часы работы 2ГИС -> «Пн–Пт 10:00–20:00, Сб–Вс 11:00–18:00»
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export function hoursFromSchedule(s) {
  if (!s || typeof s !== 'object') return '';
  if (s.is_24x7) return 'Круглосуточно';
  const spans = DAYS.map((d) => {
    const wh = s[d]?.working_hours || [];
    if (!wh.length) return 'выходной';
    return wh.map((w) => (w.from === '00:00' && (w.to === '24:00' || w.to === '00:00') ? 'круглосуточно' : `${w.from}–${w.to}`)).join(', ');
  });
  if (spans.every((x) => x === 'выходной')) return '';
  if (spans.every((x) => x === spans[0])) return `Ежедневно ${spans[0]}`;
  const parts = [];
  for (let i = 0; i < 7; ) {
    let j = i;
    while (j + 1 < 7 && spans[j + 1] === spans[i]) j++;
    parts.push(`${i === j ? DAY_RU[i] : DAY_RU[i] + '–' + DAY_RU[j]} ${spans[i]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

// true — признак есть, false — явно проверено отсутствие, null — сведений нет.
// Наличие самой ссылки на карты ничего не говорит о записи.
// Карточку с карт (Яндекс, 2ГИС через сайт, демо) программа видела целиком: если ссылки записи там нет,
// значит её нет. У ручных и импортированных записей без отметки статус неизвестен.
const BOOKING_LINK = /(^|\.)(yclients\.(com|ru)|y-clients\.com|dikidi\.(net|ru|app)|sonline\.su|arnica\.pro|booksy\.com|easyweek\.(io|ru)|bookon\.ru)$/i;
/** Онлайн-запись по ссылкам из контактов: { via, url } или null. 2ГИС кладёт DIKIDI и YCLIENTS в обычные ссылки. */
export function bookingOfLinks(links) {
  for (const u of links || []) {
    const h = hostOf(String(u || ''));
    if (!h || !BOOKING_LINK.test(h)) continue;
    return { via: /yclients|y-clients/i.test(h) ? 'YCLIENTS' : /dikidi/i.test(h) ? 'DIKIDI' : 'other', url: String(u).slice(0, 300) };
  }
  return null;
}
/** Дописывает booking, если запись видна по ссылкам, а поле пустое: его читают тексты сообщений, нейросеть и карточка. */
export function fillBooking(lead) {
  if (!lead || lead.booking || lead.verification?.online === false) return lead;
  const b = bookingOfLinks([lead.contacts?.website, ...(lead.contacts?.other || [])]);
  if (b) lead.booking = b;
  return lead;
}
export function availability(lead, contacts = sanitizeContacts(lead.contacts)) {
  const verified = lead.verification || {};
  const booking = lead.booking || {};
  const links = [booking.url, contacts.website, ...(contacts.other || [])].map((v) => hostOf(String(v || ''))).filter(Boolean);
  const via = String(booking.via || '').toLowerCase();
  const yclients = links.some((h) => /(^|\.)(yclients\.(com|ru)|y-clients\.com)$/i.test(h)) || /^y-?clients$/.test(via);
  const dikidi = links.some((h) => /(^|\.)dikidi\.(net|ru|app)$/i.test(h)) || via === 'dikidi';
  const maps = via === 'yandex' || via === '2gis';
  const online = yclients || dikidi || maps || !!booking.url || !!via || links.some((h) => BOOKING_LINK.test(h));
  const seen = lead.contactsKnown !== false && !['manual', 'import'].includes(lead.source);
  const status = (key, found) => (found ? true : typeof verified[key] === 'boolean' ? verified[key] : seen ? false : null);
  const out = {
    website: contacts.website ? true : verified.website === false || lead.contactsKnown !== false ? false : null,
    yclients: status('yclients', yclients),
    dikidi: status('dikidi', dikidi),
    maps: status('maps', maps),
  };
  out.online = status('online', online || out.yclients === true || out.dikidi === true || out.maps === true);
  return out;
}

// Что у бизнеса есть в сети
export function presenceOf(lead) {
  const c = sanitizeContacts(lead.contacts);
  if (c.website) {
    const s = lead.site;
    if (!s || !s.status) return 'site_unchecked';
    if (s.status === 'dead') return 'site_dead';
    if (s.status === 'unknown') return lead.mobile && lead.mobile.status !== 'dead' ? (lead.mobile.score >= 40 ? 'site_bad' : 'site_ok') : 'site_unchecked';
    return s.status === 'bad' ? 'site_bad' : 'site_ok';
  }
  if (c.telegram || c.whatsapp || c.vk || c.max || c.instagram || (c.other && c.other.length)) return 'socials';
  if (c.phones.length || c.email) return 'phone';
  if (lead.contactsKnown === false) return 'unknown';
  return 'nothing';
}

export const PRESENCE_LABEL = {
  nothing: 'Ничего нет',
  phone: 'Только телефон',
  socials: 'Только соцсети',
  site_dead: 'Сайт не открывается',
  site_bad: 'Плохой сайт',
  site_unchecked: 'Сайт не проверен',
  site_ok: 'Нормальный сайт',
  unknown: 'Контакты не получены',
};

// Потенциал лида, 0..100: насколько нужен сайт + насколько бизнес живой + можно ли написать
export function potentialParts(lead) {
  const p = presenceOf(lead);
  const c = sanitizeContacts(lead.contacts);
  let need = { nothing: 30, phone: 40, socials: 40, site_dead: 40, site_bad: 0, site_unchecked: 12, site_ok: 0, unknown: 16 }[p];
  if (p === 'site_bad') need = Math.min(38, 16 + Math.round((lead.site?.score || 40) * 0.25));
  const r = Number(lead.rating) || 0;
  const n = Number(lead.reviews) || 0;
  const q1 = r >= 4.6 ? 20 : r >= 4.3 ? 15 : r >= 4 ? 8 : r > 0 ? 2 : 0;
  const q2 = n >= 100 ? 25 : n >= 50 ? 20 : n >= 20 ? 14 : n >= 10 ? 8 : n >= 5 ? 4 : 0;
  let reach = 0;
  for (const k of ['telegram', 'whatsapp', 'max', 'vk']) if (c[k]) reach += 5;
  reach = Math.min(15, reach);
  const chain = (lead.branchCount || 1) >= 3 ? -30 : 0;
  const total = Math.max(0, Math.min(100, Math.round(need + q1 + q2 + reach + chain)));
  return { need, quality: q1 + q2, reach, chain, total };
}
export const potentialOf = (lead) => potentialParts(lead).total;

export function decorate(lead) {
  const contacts = sanitizeContacts(lead.contacts);
  const parts = potentialParts(lead);
  return {
    ...lead,
    contacts,
    availability: availability(lead, contacts),
    hours: lead.hours || hoursFromSchedule(lead.schedule),
    photos: lead.photos || [],
    goods: lead.goods || [],
    presence: presenceOf(lead),
    potential: parts.total,
    potentialParts: parts,
  };
}

// ───────── проверка сайта ─────────

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Один запрос к сайту. Возвращает { res, html, ms } или { error, code, ms }.
async function fetchSite(url, timeout = 12000) {
  const started = Date.now();
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctl.signal,
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ru-RU,ru;q=0.9,en;q=0.6',
        'upgrade-insecure-requests': '1',
      },
    });
    const html = (await res.text()).slice(0, 600000);
    return { res, html, ms: Date.now() - started };
  } catch (e) {
    return { error: e, code: e?.cause?.code || e?.code || (e?.name === 'AbortError' ? 'TIMEOUT' : ''), ms: Date.now() - started };
  } finally {
    clearTimeout(t);
  }
}

// Сайты с сертификатом российского УЦ (Сбер, Т-Банк, госуслуги) или когда HTTPS перехватывает антивирус/VPN:
// Node им не доверяет, но сайт работает. Читаем страницу без проверки сертификата, только чтобы оценить её.
const CERT_TRUST = /SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT|CERT_UNTRUSTED|ERR_CERT_AUTHORITY_INVALID/;
async function fetchInsecure(url, hops = 5) {
  const started = Date.now();
  const { request } = await import(url.startsWith('https:') ? 'node:https' : 'node:http');
  return new Promise((resolve) => {
    const req = request(url, { rejectUnauthorized: false, timeout: 15000, headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.8', 'accept-language': 'ru-RU,ru;q=0.9' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume();
        return fetchInsecure(new URL(res.headers.location, url).href, hops - 1).then(resolve);
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (body.length < 600000) body += c; });
      res.on('end', () => resolve({ url, status: res.statusCode, html: body, ms: Date.now() - started }));
      res.on('error', () => resolve({ error: true }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve({ error: true }));
    req.end();
  });
}

// Второе мнение: открываем сайт настоящим браузером (тем же, что ходит по картам, за краем экрана).
// Он доверяет сертификатам Windows (в том числе российским), проходит JS-защиты и рисует сайты на React/Vue.
async function browserProbe(url) {
  try {
    const { withPage } = await import('./printer.js');
    return await withPage(async (page) => {
      const t0 = Date.now();
      let err = '';
      // сертификат российского УЦ или перехват антивирусом: страницу всё равно открываем, чтобы оценить
      await page.send('Security.setIgnoreCertificateErrors', { ignore: true }).catch(() => {});
      try {
        await page.navigate(url, { timeout: 25000 });
      } catch (e) {
        err = e?.message || String(e);
      }
      await new Promise((r) => setTimeout(r, 1500));
      const info = await page
        .evaluate(`(() => { const n = performance.getEntriesByType('navigation')[0] || {};
          return { href: location.href, status: n.responseStatus || 0, title: document.title || '',
            text: (document.body && document.body.innerText || '').length,
            html: document.documentElement ? document.documentElement.outerHTML.slice(0, 600000) : '' }; })()`)
        .catch(() => null);
      await page.send('Security.setIgnoreCertificateErrors', { ignore: false }).catch(() => {});
      if (!info || /^chrome-error:/.test(info.href || '')) return { err: err || 'Страница не открылась', ms: Date.now() - t0 };
      return { ...info, err: '', ms: Date.now() - t0 };
    });
  } catch (e) {
    return { err: e?.message || String(e), unavailable: true };
  }
}

const BOT_HOSTS = /qrator|ddos-guard|cloudflare|variti|servicepipe|stormwall|curator|ngenix|wafld/i;

export async function checkSite(rawUrl) {
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : 'http://' + rawUrl;
  const started = Date.now();
  const issues = [];
  const out = { url, checkedAt: started, status: 'ok', score: 0, issues, timeMs: 0, https: false, title: '' };
  const unknown = (t) => {
    out.status = 'unknown';
    out.score = 0;
    issues.push({ w: 0, t });
    return out;
  };
  const dead = (t) => {
    out.status = 'dead';
    out.score = 100;
    issues.push({ w: 100, t });
    return out;
  };

  // 1. Прямой запрос, при сбое сети ещё раз (VPN, медленный DNS, обрыв)
  let r = await fetchSite(url);
  if (r.error && !/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(r.code)) {
    await new Promise((ok) => setTimeout(ok, 800));
    r = await fetchSite(url, 15000);
  }

  let html = '', finalUrl = url, status = 0, viaBrowser = false;
  if (r.error && CERT_TRUST.test(r.code)) {
    const x = await fetchInsecure(url).catch(() => ({ error: true }));
    if (!x.error && x.status < 400) {
      r = { res: { url: x.url, status: x.status, headers: new Headers() }, html: x.html, ms: x.ms, insecure: true };
      issues.push({ w: 0, t: 'Сертификат не проверился с этого компьютера (российский УЦ, антивирус или VPN). Сам сайт работает' });
    }
  }
  if (!r.error) {
    html = r.html;
    finalUrl = r.res.url || url;
    status = r.res.status;
    out.timeMs = r.ms;
  }
  const server = r.res ? `${r.res.headers.get('server') || ''} ${r.res.headers.get('x-powered-by') || ''}` : '';
  const textLen = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;

  // 2. Если прямой запрос не дал нормальной страницы (ошибка сети, сертификат, 4xx/5xx, защита, пустой SPA),
  //    проверяем настоящим браузером. Вывод «не работает» делаем, только если и браузер не открыл.
  // современный сайт на JS: мобильная вёрстка и текст появляются только после отрисовки
  const jsHeavy = !/<meta[^>]+name=["']?viewport/i.test(html) && ((html.match(/<script\b/gi) || []).length >= 5 || html.length > 150000);
  const needBrowser = !!r.error || status >= 400 || textLen(html) < 500 || jsHeavy;
  if (needBrowser) {
    const b = await browserProbe(url);
    const alive = !b.err && (b.status === 0 || b.status < 400 || b.text > 300);
    if (alive) {
      viaBrowser = true;
      if (b.html && (textLen(b.html) >= textLen(html) || !html)) html = b.html;
      finalUrl = b.href || finalUrl;
      status = b.status || 200;
      if (!out.timeMs) out.timeMs = 0; // время браузера включает отрисовку, за скорость его не судим
    } else if (b.unavailable) {
      // браузера нет: судим по прямому запросу, но осторожно
      if (r.error) {
        if (r.code === 'ENOTFOUND') return dead('Домен не найден: сайта больше нет');
        if (r.code === 'CERT_HAS_EXPIRED') return dead('Сертификат сайта просрочен, браузер покажет предупреждение');
        return unknown('Не открылся с этого компьютера: возможно, мешает VPN или сеть. Проверьте вручную');
      }
      if ([401, 403, 405, 429, 451, 503].includes(status) || BOT_HOSTS.test(server)) return unknown('Сайт закрыт защитой от роботов, автоматически не проверить: откройте вручную');
      if (status >= 400) return dead(`Сайт отвечает ошибкой ${status}`);
    } else {
      const e = `${r.code || ''} ${b.err || ''}`;
      if (CERT_TRUST.test(e)) return unknown('Сертификат не проверился с этого компьютера (российский УЦ, антивирус или VPN). Проверьте сайт вручную');
      out.timeMs = r.ms || b.ms || 0;
      if (/ENOTFOUND/.test(e) && /NAME_NOT_RESOLVED/.test(e)) return dead('Домен не найден: сайта больше нет');
      if (/CERT_HAS_EXPIRED|ERR_CERT_DATE_INVALID/.test(e)) return dead('Сертификат сайта просрочен, браузер покажет предупреждение');
      if ([404, 410].includes(status) && [404, 410].includes(b.status)) return dead(`Сайт отвечает ошибкой ${status}`);
      if (status >= 500 && b.status >= 500 && !BOT_HOSTS.test(server)) return dead(`Сайт отвечает ошибкой ${status}`);
      if ([401, 403, 405, 429, 451, 503].includes(status) || [401, 403, 429].includes(b.status) || BOT_HOSTS.test(server)) return unknown('Сайт закрыт защитой от роботов, автоматически не проверить: откройте вручную');
      return unknown('Не открылся ни напрямую, ни в браузере: возможно, мешает VPN или сеть. Проверьте вручную');
    }
  }
  // страница-заглушка защиты от роботов (WAF, капча): сам сайт мы не видели
  if (viaBrowser && textLen(html) < 150) return unknown('Сайт не показал содержимое автоматической проверке (защита или сбой загрузки): откройте вручную');
  if (textLen(html) < 400 && /waf|user_blocked|captcha|challenge|ddos|не робот|access denied|доступ (?:ограничен|запрещ)/i.test(html.slice(0, 30000)))
    return unknown('Сайт закрыт защитой от роботов, автоматически не проверить: откройте вручную');
  out.https = finalUrl.startsWith('https://');
  out.via = viaBrowser ? 'browser' : 'fetch';

  let score = 0;
  const add = (w, t) => {
    score += w;
    issues.push({ w, t });
  };
  if (!out.https) {
    score += 20;
    issues.push({ w: 20, t: 'Нет HTTPS, браузер пишет «не защищено»', k: 'sec', vid: 'nohttps', why: 'Рядом с адресом браузер пишет «Не защищено», а данные из форм идут открытым текстом.' });
  }
  if (!/<meta[^>]+name=["']?viewport/i.test(html) && !/@media[^{]{0,80}(max|min)-width/i.test(html)) add(28, 'Нет мобильной версии');
  if (!viaBrowser && out.timeMs > 4500) add(16, `Медленно открывается: ${(out.timeMs / 1000).toFixed(1)} с`);
  else if (!viaBrowser && out.timeMs > 2500) add(8, `Открывается небыстро: ${(out.timeMs / 1000).toFixed(1)} с`);

  const year = new Date().getFullYear();
  // «© 2006–2026»: берём последний год из строки, а не первый
  const yrs = [...html.matchAll(/(?:©|&copy;|copyright)[^<]{0,60}/gi)].flatMap((m) => (m[0].match(/(?:19|20)\d\d/g) || []).map(Number)).filter((y) => y <= year);
  if (yrs.length && Math.max(...yrs) < year - 2) add(14, `В подвале старый год: ${Math.max(...yrs)}`);

  // Бесплатная визитка от самих карт (Яндекс clients.site, Google business.site): своего сайта по сути нет, это хороший лид
  if (/(^|\.)(clients\.site|business\.site)$/i.test(hostOf(finalUrl))) add(40, 'Бесплатная визитка от карт, а не свой сайт');
  else if (LEGACY_HOST.test(hostOf(finalUrl))) add(24, 'Сайт на бесплатном или устаревшем конструкторе');
  if (/<(marquee|frameset|blink)\b|<font\b|<embed[^>]+\.swf|swfobject/i.test(html) || (html.match(/<table\b/gi) || []).length > 8)
    add(16, 'Устаревшая вёрстка');

  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length < 500) add(16, 'Почти нет текста на странице');

  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  out.title = (title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!out.title) add(8, 'Нет заголовка страницы');
  if (!/<meta[^>]+name=["']description["']/i.test(html)) add(6, 'Нет описания для поиска');
  if (!/<h1\b/i.test(html)) add(6, 'Нет главного заголовка');
  if (!/(\+7|8)[\s(-]*\d{3}/.test(text) && !/tel:/i.test(html)) add(8, 'На странице не видно телефона');

  // Уязвимости и ошибки, которые мешают работе (lib/sitesec.js): только то, что видит обычный посетитель
  try {
    const certDays = out.https ? await certDaysLeft(hostOf(finalUrl)) : null;
    const headers = !r.error && !r.insecure && r.res?.status < 400 ? r.res.headers : null;
    for (const x of siteSecurity({ html, headers, finalUrl, certDays })) {
      score += x.w;
      issues.push(x);
    }
  } catch {}
  issues.sort((a, b) => (b.w || 0) - (a.w || 0));

  const made = madeWith(html), owner = ownerFromHtml(html);
  if (made) out.made = made;
  if (owner) out.owner = owner;
  out.score = Math.min(100, score);
  out.status = out.score >= 40 ? 'bad' : 'ok';
  return out;
}

// ───────── проверка на телефоне (lib/sitecheck.js) ─────────

// Проблемы с телефона добавляются в общую проверку сайта: их видят текст сообщения, аудит в PDF и расширение.
// Собственные находки checkSite хранятся в baseIssues/baseScore, чтобы при повторной проверке не задвоить.
// Какие находки с телефона считать ошибками работы сайта, а какие уязвимостями
const MOBILE_KIND = { dead: 'err', menuDead: 'err', deadButtons: 'err', badTel: 'err', badMessenger: 'err', brokenLinks: 'err', brokenImages: 'err', brokenFiles: 'err', jsErrors: 'err', deadAnchors: 'err', pagesBad: 'err', mixed: 'sec' };
export function mergeMobile(site, mobile) {
  if (!mobile || mobile.status === 'unknown') return site; // телефон не смог открыть из-за сети: ничего не знаем
  const base = site || { url: mobile.url, checkedAt: mobile.checkedAt, status: 'unknown', score: 0, issues: [], timeMs: 0, https: /^https:/.test(mobile.finalUrl || ''), title: '' };
  const baseIssues = base.baseIssues || (base.issues || []).filter((i) => !i.m);
  const baseScore = base.baseScore ?? base.score ?? 0;
  if (mobile.status === 'dead') {
    // браузер тоже не открыл: сайт мёртв, если и прямая проверка так считает или не смогла проверить
    if (base.status === 'dead' || base.status === 'unknown') return { ...base, status: 'dead', score: 100, baseIssues, baseScore, mobileAt: mobile.checkedAt, issues: [...baseIssues.filter((i) => i.w > 0), { w: 100, t: 'Сайт не открывается и в браузере телефона', m: true }] };
    return { ...base, baseIssues, baseScore, mobileAt: mobile.checkedAt };
  }
  const mob = (mobile.issues || []).filter((i) => i.w > 0);
  // «нет мобильной версии» из прямой проверки и с телефона это одно и то же
  // прямая проверка сочла сайт мёртвым, а браузер его открыл: верим браузеру
  const own = baseIssues.filter((i) => (i.w || 0) < 100).filter((i) => !(mob.some((x) => x.id === 'notAdaptive') && /мобильной версии/i.test(i.t)) && !(mob.some((x) => x.id === 'slow') && /открывается/i.test(i.t)) && !(mob.some((x) => x.id === 'mixed') && /незащищённому http/i.test(i.t)));
  const issues = [...mob.slice(0, 8).map((i) => ({ w: i.w, t: i.t, m: true, id: i.id, why: i.why, ...(MOBILE_KIND[i.id] ? { k: MOBILE_KIND[i.id] } : {}) })), ...own].sort((a, b) => b.w - a.w);
  const ownScore = Math.min(100, own.reduce((s, i) => s + (i.w || 0), 0));
  const hi = Math.max(ownScore, mobile.score || 0), lo = Math.min(ownScore, mobile.score || 0);
  const score = Math.min(100, hi + Math.round(lo / 2));
  const status = score >= 40 ? 'bad' : 'ok';
  return { ...base, status, score, issues, baseIssues, baseScore, mobileAt: mobile.checkedAt };
}
