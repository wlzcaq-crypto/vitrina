// Нормализация контактов, проверка сайта, оценка потенциала лида.
import dns from 'node:dns';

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

export async function checkSite(rawUrl) {
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : 'http://' + rawUrl;
  const started = Date.now();
  const issues = [];
  const out = { url, checkedAt: started, status: 'ok', score: 0, issues, timeMs: 0, https: false, title: '' };

  let res, html = '';
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 12000);
    res = await fetch(url, {
      signal: ctl.signal,
      redirect: 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'accept-language': 'ru-RU,ru;q=0.9',
      },
    });
    html = (await res.text()).slice(0, 600000);
    clearTimeout(t);
  } catch (e) {
    out.timeMs = Date.now() - started;
    const code = e?.cause?.code || e?.code || '';
    // Домена нет или сервер отказывает: сайт точно не работает
    if (/ENOTFOUND|ECONNREFUSED|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT/.test(code)) {
      out.status = 'dead';
      out.score = 100;
      issues.push({ w: 100, t: code === 'ENOTFOUND' ? 'Домен не найден: сайта больше нет' : code === 'ECONNREFUSED' ? 'Сервер сайта не принимает соединения' : 'Сертификат сайта недействителен, браузер покажет предупреждение' });
      return out;
    }
    // Тайм-аут или обрыв соединения: так бывает и с живым сайтом, если его блокирует сеть
    // (например, мобильный интернет с белыми списками). Не выдаём такой сайт за мёртвый.
    out.status = 'unknown';
    issues.push({ w: 0, t: e.name === 'AbortError' || /TIMEOUT/.test(code) ? 'Не открылся с этого компьютера за 10 секунд: проверьте вручную' : 'Соединение оборвалось: проверьте сайт вручную' });
    return out;
  }
  out.timeMs = Date.now() - started;
  out.https = res.url.startsWith('https://');

  // Защита от роботов (Qrator, DDoS-Guard, Cloudflare...) отвечает 401/403/429/503, хотя сайт работает
  const server = `${res.headers.get('server') || ''} ${res.headers.get('x-powered-by') || ''}`;
  if ([401, 403, 429, 503].includes(res.status) && (/qrator|ddos-guard|cloudflare|variti|servicepipe|stormwall|curator/i.test(server) || /challenge|captcha|не робот/i.test(html.slice(0, 20000)))) {
    out.status = 'unknown';
    issues.push({ w: 0, t: 'Сайт закрыт защитой от роботов, автоматически не проверить: откройте вручную' });
    return out;
  }
  if (res.status >= 400) {
    out.status = 'dead';
    out.score = 100;
    issues.push({ w: 100, t: `Сайт отвечает ошибкой ${res.status}` });
    return out;
  }

  let score = 0;
  const add = (w, t) => {
    score += w;
    issues.push({ w, t });
  };
  if (!out.https) add(20, 'Нет HTTPS, браузер пишет «не защищено»');
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) add(28, 'Нет мобильной версии');
  if (out.timeMs > 4500) add(16, `Медленно открывается: ${(out.timeMs / 1000).toFixed(1)} с`);
  else if (out.timeMs > 2500) add(8, `Открывается небыстро: ${(out.timeMs / 1000).toFixed(1)} с`);

  const year = new Date().getFullYear();
  const yrs = [...html.matchAll(/(?:©|&copy;|copyright)[^<]{0,40}?((?:19|20)\d\d)/gi)].map((m) => +m[1]);
  if (yrs.length && Math.max(...yrs) < year - 2) add(14, `В подвале старый год: ${Math.max(...yrs)}`);

  // Бесплатная визитка от самих карт (Яндекс clients.site, Google business.site): своего сайта по сути нет, это хороший лид
  if (/(^|\.)(clients\.site|business\.site)$/i.test(hostOf(res.url))) add(40, 'Бесплатная визитка от карт, а не свой сайт');
  else if (LEGACY_HOST.test(hostOf(res.url))) add(24, 'Сайт на бесплатном или устаревшем конструкторе');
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

  out.score = Math.min(100, score);
  out.status = out.score >= 40 ? 'bad' : 'ok';
  return out;
}

// ───────── проверка на телефоне (lib/sitecheck.js) ─────────

// Проблемы с телефона добавляются в общую проверку сайта: их видят текст сообщения, аудит в PDF и расширение.
// Собственные находки checkSite хранятся в baseIssues/baseScore, чтобы при повторной проверке не задвоить.
export function mergeMobile(site, mobile) {
  if (!mobile) return site;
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
  const own = baseIssues.filter((i) => (i.w || 0) < 100).filter((i) => !(mob.some((x) => x.id === 'notAdaptive') && /мобильной версии/i.test(i.t)) && !(mob.some((x) => x.id === 'slow') && /открывается/i.test(i.t)));
  const issues = [...mob.slice(0, 6).map((i) => ({ w: i.w, t: i.t, m: true })), ...own].sort((a, b) => b.w - a.w);
  const ownScore = Math.min(100, own.reduce((s, i) => s + (i.w || 0), 0));
  const hi = Math.max(ownScore, mobile.score || 0), lo = Math.min(ownScore, mobile.score || 0);
  const score = Math.min(100, hi + Math.round(lo / 2));
  const status = score >= 40 ? 'bad' : 'ok';
  return { ...base, status, score, issues, baseIssues, baseScore, mobileAt: mobile.checkedAt };
}
