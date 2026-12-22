// Поиск на Яндекс Картах через настоящий браузер (как человек): открываем поиск,
// читаем первую страницу из состояния страницы, затем листаем список слева —
// Яндекс сам подгружает следующие страницы, а мы забираем их JSON из сети.
// Капчу никогда не проходим сами: показываем окно и ждём человека.
import { newPage, waitForHuman, findBrowserExe, sleep } from '../browser/cdp.js';
import { emptyContacts, normPhone } from '../analyze.js';
import { placeLink } from '../enrich.js';
import { detectKind, groupOfKind } from '../taxonomy.js';

const BASE = 'https://yandex.ru';
const CAPTCHA_MSG = 'Яндекс просит подтвердить, что вы не робот. Пройдите проверку в открывшемся окне браузера';
const IS_CAPTCHA = `(() => location.pathname.includes('showcaptcha') ||
  !!document.querySelector('.CheckboxCaptcha, .AdvancedCaptcha, #checkbox-captcha-form, .SmartCaptcha') ||
  /не робот|robot/i.test(document.title))()`;

const jitter = (a, b) => a + Math.floor(Math.random() * (b - a));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // у Яндекса неделя начинается с воскресенья

// ───────── ссылки и контакты ─────────

function contactsOf(it) {
  const c = emptyContacts();
  for (const p of it.phones || []) {
    const v = normPhone(p.value || p.number);
    if (v.length >= 10 && !c.phones.includes(v)) c.phones.push(v);
  }
  for (const s of it.socialLinks || []) placeLink(c, s.href, s.type);
  for (const u of it.urls || []) placeLink(c, u, 'website');
  for (const b of it.businessLinks || []) if (b.href) placeLink(c, b.href, b.type || 'booking');
  if (it.email) c.email = String(it.email);
  for (const e of it.emails || []) if (!c.email && e) c.email = String(e.value || e);
  return c;
}

// Онлайн-запись: кнопка «Записаться онлайн» в карточке (через Яндекс или YCLIENTS, DIKIDI и т.п.).
const BOOKING_HOSTS = /yclients|dikidi|sonline|arnica|easyweek|bookon|n\d+\.yclients|online-zapis|zapis|booking/i;
export function bookingOf(it) {
  for (const b of it.businessLinks || []) {
    const href = b?.href || '';
    if (/booking|appointment|record/i.test(b?.type || '') || BOOKING_HOSTS.test(href)) return { via: viaOf(href), url: href };
  }
  for (const u of [...(it.urls || []), ...(it.socialLinks || []).map((x) => x?.href)]) if (u && BOOKING_HOSTS.test(u)) return { via: viaOf(u), url: u };
  let raw = '';
  try { raw = JSON.stringify(it); } catch {}
  if (/"(?:type|kind|id|action)":"(?:booking|online_?booking|appointment|yandex_?booking)"|Записаться онлайн|"bookingLinks?":\[\{/i.test(raw)) return { via: 'yandex', url: '' };
  return null;
}
function viaOf(u) {
  const h = String(u || '').toLowerCase();
  return /yclients/.test(h) ? 'YCLIENTS' : /dikidi/.test(h) ? 'DIKIDI' : /yandex/.test(h) || !h ? 'yandex' : 'other';
}

// ───────── прочие поля ─────────

export function photoUrl(tpl, size = 'XXL') {
  if (!tpl) return '';
  let u = String(tpl);
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.includes('%s')) return u.replace('%s', size);
  if (u.includes('{size}')) return u.replace('{size}', size);
  if (/\/%$/.test(u)) return u.slice(0, -1) + size;
  // уже конкретный размер: …/M_height, …/L и т.п.
  if (/avatars\.mds\.yandex\.net\/get-[\w-]+\/\d+\/[\w-]+\/[\w_]+$/.test(u)) return u.replace(/\/[\w_]+$/, '/' + size);
  return u;
}

function hoursText(it) {
  const t = String(it.workingTimeText || '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

const hm = (o) => `${String(o?.hours ?? 0).padStart(2, '0')}:${String(o?.minutes ?? 0).padStart(2, '0')}`;
/** workingTime Яндекса (7 дней, с воскресенья) -> формат расписания 2ГИС. */
function scheduleOf(it) {
  const wt = it.workingTime;
  if (!Array.isArray(wt) || wt.length !== 7) return null;
  const out = {};
  wt.forEach((day, i) => {
    if (!Array.isArray(day) || !day.length) return;
    out[DAYS[i]] = { working_hours: day.map((iv) => ({ from: hm(iv.from), to: iv.to?.hours === 24 ? '24:00' : hm(iv.to) })) };
  });
  const keys = Object.keys(out);
  if (!keys.length) return null;
  if (keys.length === 7 && wt.every((d) => d.length === 1 && hm(d[0].from) === '00:00' && (d[0].to?.hours === 24 || hm(d[0].to) === '00:00')))
    out.is_24x7 = true;
  return out;
}

function featuresOf(it) {
  const out = [];
  for (const f of it.features || []) {
    if (!f.name) continue;
    if (f.type === 'bool') {
      if (f.value === true) out.push(f.name[0].toUpperCase() + f.name.slice(1));
    } else if (Array.isArray(f.value)) {
      const vals = f.value.map((v) => v.name).filter(Boolean);
      if (vals.length) out.push(`${f.name[0].toUpperCase() + f.name.slice(1)}: ${vals.join(', ')}`);
    } else if (typeof f.value === 'string' && f.value.length < 80) out.push(`${f.name}: ${f.value}`);
    if (out.length >= 16) break;
  }
  return out;
}

function photosOf(it) {
  const list = [];
  const add = (u) => {
    const p = photoUrl(u);
    if (p && !list.includes(p)) list.push(p);
  };
  for (const p of it.photos?.items || []) add(p.urlTemplate);
  if (!list.length && it.photos?.urlTemplate) add(it.photos.urlTemplate);
  return list.slice(0, 12);
}

export function orgUrl(it) {
  return it.seoname && it.id ? `${BASE}/maps/org/${it.seoname}/${it.id}/` : it.id ? `${BASE}/maps/org/${it.id}/` : '';
}

function chainOf(it) {
  const c = it.chain || (Array.isArray(it.chains) ? it.chains[0] : null);
  if (!c || !(c.id || c.name || c.seoname)) return null;
  const size = Number(c.quantity ?? c.count ?? c.size ?? c.branchCount ?? c.organizationCount) || 0;
  return { id: String(c.id || c.seoname || c.name), name: c.name || '', size };
}

export function toDraft(it, { city, group, chainSeen }) {
  const rubrics = (it.categories || []).map((r) => r.name).filter(Boolean);
  const name = it.title || it.shortTitle || '';
  const kind = detectKind(rubrics, name);
  const rd = it.ratingData || {};
  const contacts = contactsOf(it);
  // Сеть: в карточке есть «Все филиалы сети» (ссылка /maps/.../chain/...). Точного числа филиалов поиск часто не даёт,
  // поэтому любая сеть без числа считается за 3 филиала и отсеивается фильтром «Пропускать сети».
  let branchCount = 1;
  const chain = chainOf(it);
  if (chain) branchCount = Math.max(chain.size || 3, chainSeen.get(chain.id) || 0);
  const coords = it.coordinates || it.displayCoordinates;
  const address = [it.address || it.description || '', it.additionalAddress || ''].filter(Boolean).join(', ');
  return {
    source: 'yandex',
    extId: 'ya:' + it.id,
    name,
    kind,
    group: group || groupOfKind(kind),
    rubrics,
    city: city || it.region?.names?.nominative || '',
    address,
    point: Array.isArray(coords) && coords.length === 2 ? { lat: Number(coords[1]), lon: Number(coords[0]) } : null,
    rating: Math.round((Number(rd.ratingValue) || 0) * 10) / 10,
    reviews: Number(rd.reviewCount ?? rd.ratingCount) || 0,
    branchCount,
    links: { dgis: '', yandex: orgUrl(it) },
    booking: bookingOf(it),
    chain: chain ? chain.name || true : false,
    contacts,
    contactsKnown: true,
    schedule: scheduleOf(it),
    hours: hoursText(it),
    photos: photosOf(it),
    goods: [],
    description: '',
    features: featuresOf(it),
  };
}

// ───────── страница ─────────

async function readState(page) {
  return page
    .evaluate(
      `(() => {
        for (const s of document.querySelectorAll('script.state-view')) {
          try { const j = JSON.parse(s.textContent); if (j && j.stack) return j.stack[0] || null; } catch (e) {}
        }
        return null;
      })()`,
      { timeout: 20000 },
    )
    .catch(() => null);
}

async function guardCaptcha(page, { onStatus, signal, quiet = false }) {
  return waitForHuman(page, { isCaptchaExpr: IS_CAPTCHA, onStatus, signal, quiet, message: CAPTCHA_MSG, site: 'Яндекс' });
}

function abortErr() {
  return Object.assign(new Error('Поиск остановлен'), { name: 'AbortError' });
}

function inCity(it, city) {
  if (!city) return true;
  const full = `${it.fullAddress || ''} ${it.address || ''} ${it.description || ''}`.toLowerCase();
  if (!full.trim()) return true;
  const key = city.toLowerCase().replace(/ё/g, 'е').split(/[\s,-]+/)[0];
  return full.replace(/ё/g, 'е').includes(key) || it.region?.names?.nominative?.toLowerCase() === city.toLowerCase();
}

/**
 * Поиск организаций.
 * Расширение контракта (необязательно): accept(draft) => bool — если передан, в maxItems
 * засчитываются и отдаются только подходящие черновики (например, без сайта), а листаем
 * дальше, до maxScan просмотренных организаций (по умолчанию maxItems * 8, не больше 500).
 */
export async function* search({ city = '', query, group = '', maxItems = 30, signal, onStatus, accept, maxScan, onePage = false } = {}) {
  if (!query) return;
  const scanLimit = accept ? Math.min(500, maxScan || maxItems * 8) : maxItems;
  const page = await newPage();
  const queue = [];
  let captchaInXhr = false;
  let total = Infinity;
  const stopCapture = page.captureResponses(
    (u) => /\/maps\/api\/search\?/.test(u) && !/business_oid=/.test(u),
    (body) => {
      try {
        const j = JSON.parse(body);
        if (j.captcha || j.type === 'captcha') {
          captchaInXhr = true;
          return;
        }
        const d = j.data || j;
        if (Number.isFinite(d.totalResultCount)) total = d.totalResultCount;
        for (const it of d.items || []) queue.push(it);
      } catch {}
    },
  );
  const seen = new Set();
  const chainSeen = new Map();
  let yielded = 0;
  let scanned = 0;
  const drain = function* () {
    while (queue.length && !signal?.aborted) {
      const it = queue.shift();
      if (it.type !== 'business' || !it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      if (it.status && /closed|permanent|moved/i.test(it.status) && it.status !== 'open') continue;
      if (!inCity(it, city)) continue;
      scanned++;
      const ch = chainOf(it);
      if (ch) chainSeen.set(ch.id, (chainSeen.get(ch.id) || 0) + 1);
      const draft = toDraft(it, { city, group, chainSeen });
      if (accept && !accept(draft)) continue;
      yielded++;
      yield draft;
      if (yielded >= maxItems) return;
    }
  };
  try {
    onStatus?.({ type: 'info', message: `Яндекс Карты: ищу «${query}»${city ? ' в городе ' + city : ''}` });
    const url = `${BASE}/maps/?text=${encodeURIComponent([query, city].filter(Boolean).join(' '))}`;
    await page.navigate(url, { timeout: 60000 });
    if (signal?.aborted) throw abortErr();
    await guardCaptcha(page, { onStatus, signal });
    await page.waitFor(`!!document.querySelector('.search-snippet-view, .search-list-view, .orgpage-header-view, .nothing-found-view')`, {
      timeout: 20000,
      signal,
    });
    const st = await readState(page);
    const res = st?.results;
    if (res?.items) {
      if (Number.isFinite(res.totalResultCount)) total = res.totalResultCount;
      queue.unshift(...res.items);
    } else if (st) {
      // запрос сразу открыл карточку одной организации
      for (const k of Object.keys(st)) if (st[k]?.items) queue.unshift(...st[k].items);
    }
    yield* drain();
    if (yielded >= maxItems || onePage) return;

    let idle = 0;
    let rounds = 0;
    while (yielded < maxItems && scanned < scanLimit && seen.size < total && idle < 4 && rounds < 60) {
      if (signal?.aborted) throw abortErr();
      rounds++;
      const before = seen.size + queue.length;
      // листаем список как человек: колесо мыши над списком + докрутка до конца
      await page.scrollElement('.scroll__container', { dy: jitter(600, 1100) }).catch(() => {});
      await page
        .evaluate(`(() => { const el = document.querySelector('.search-list-view')?.closest('.scroll__container') || document.querySelector('.scroll__container'); if (el) el.scrollTop = el.scrollHeight; })()`)
        .catch(() => {});
      const t0 = Date.now();
      while (Date.now() - t0 < 6000 && !queue.length && !captchaInXhr && !signal?.aborted) await sleep(250, signal);
      if (captchaInXhr) {
        captchaInXhr = false;
        await page.navigate(await page.url(), { timeout: 60000 }).catch(() => {});
        await guardCaptcha(page, { onStatus, signal });
        await sleep(2000, signal);
        const again = await readState(page);
        if (again?.results?.items) queue.unshift(...again.results.items);
      }
      if (await page.evaluate(IS_CAPTCHA).catch(() => false)) await guardCaptcha(page, { onStatus, signal });
      yield* drain();
      idle = seen.size + queue.length > before ? 0 : idle + 1;
      if (onStatus && rounds % 3 === 0) onStatus({ type: 'info', message: `Яндекс Карты: просмотрено ${seen.size} организаций` });
      await sleep(jitter(700, 1500), signal);
    }
  } finally {
    stopCapture();
    await page.close();
  }
}

// ───────── подробности: товары, цены, фото, описание ─────────

const EXTRACT_GOODS = `(() => {
  const out = [];
  const txt = (el, sel) => { const e = el.querySelector(sel); return e ? (e.getAttribute('title') || e.textContent || '').trim() : ''; };
  const cats = document.querySelectorAll('.business-full-items-grouped-view__category');
  const scan = (root, category) => {
    let items = root.querySelectorAll('.business-full-items-grouped-view__item');
    if (!items.length) items = root.querySelectorAll('.related-product-view, .related-item-list-view, .related-item-photo-view');
    items.forEach((it) => {
      const name = txt(it, '[class*="__title"]');
      if (!name) return;
      const price = txt(it, '[class*="__price"]');
      const description = txt(it, '[class*="__description"]');
      const img = it.querySelector('img');
      out.push({ name, price, category, description, photo: img ? img.getAttribute('src') || '' : '' });
    });
  };
  if (cats.length) cats.forEach((c) => scan(c, (c.querySelector('.business-full-items-grouped-view__title')?.textContent || '').trim()));
  else scan(document, '');
  return out;
})()`;

/** Полный список услуг из состояния страницы «Товары и услуги»: описания целиком и фото каждой позиции. */
export function goodsFromState(it) {
  const out = [];
  for (const c of it?.fullObjects?.categories || []) {
    for (const g of c?.categoryItems || []) {
      const price = String(g.price ?? '').trim();
      out.push({ name: g.title, price: price && /^[\d\s.,]+$/.test(price) ? `${price} ${g.currency || '₽'}` : price, category: c.categoryName, description: g.description, photo: g.photoLink });
    }
  }
  return out;
}

/** Ответ галереи: [{ url, tag }]. Имена авторов снимков не берём. */
export function photosFromApi(body) {
  const out = [];
  try {
    for (const p of JSON.parse(body).data || []) if (/^https:\/\/avatars\.mds\.yandex\.net\//.test(p?.url || '')) out.push({ url: photoUrl(p.url), tag: String(p.tags?.[0]?.name || '') });
  } catch {}
  return out;
}

export function cleanGoods(list, { max = 60, text = 300 } = {}) {
  const seen = new Set();
  const out = [];
  for (const g of list || []) {
    const name = String(g.name || '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    // в полном списке одна услуга у разных мастеров стоит в разных разделах: это не повтор
    const key = name.toLowerCase() + '|' + (g.price || '') + (max > 60 ? '|' + (g.category || '') : '');
    if (seen.has(key)) continue;
    seen.add(key);
    const price = String(g.price || '').replace(/\s+/g, ' ').trim();
    out.push({
      name: name.slice(0, 120),
      price: price || null,
      category: String(g.category || '').trim().slice(0, 80),
      description: String(g.description || '').replace(/\s+/g, ' ').trim().slice(0, text),
      photo: g.photo && !/^data:/.test(g.photo) ? photoUrl(g.photo) : '',
    });
    if (out.length >= max) break;
  }
  return tidyGoods(out);
}

// Владельцы часто пишут «Замена масла | Козья Слобода» (филиал в каждом названии)
// и «Автоуслуги | Диагностика» в категориях. Общий хвост или префикс убираем.
function tidyGoods(list) {
  if (list.length < 2) return list;
  const common = (vals, re) => {
    const m = vals.map((v) => (v.match(re) || [])[1] || '');
    return m[0] && m.filter((x) => x === m[0]).length >= Math.max(2, vals.length * 0.6) ? m[0] : '';
  };
  const tail = common(list.map((g) => g.name), /\s+\|\s+([^|]+)$/);
  const head = common(list.map((g) => g.category).filter(Boolean), /^([^|]+?)\s+\|\s+/);
  for (const g of list) {
    if (tail && g.name.endsWith(' | ' + tail)) g.name = g.name.slice(0, -(' | ' + tail).length).trim();
    if (head && g.category.startsWith(head + ' | ')) g.category = g.category.slice(head.length + 3).trim();
  }
  return list;
}

async function scrollAll(page, signal, rounds = 6) {
  let last = -1;
  for (let i = 0; i < rounds && !signal?.aborted; i++) {
    const h = await page
      .evaluate(`(() => { const els = [...document.querySelectorAll('.scroll__container')]; const el = els.find((e) => e.querySelector('.business-full-items-grouped-view, .business-full-items-view, .photo-list, .media-wrapper, .business-photo-list')) || els.pop(); if (!el) return 0; el.scrollTop = el.scrollHeight; return el.scrollHeight; })()`)
      .catch(() => 0);
    await page.scrollElement('.scroll__container', { dy: 800 }).catch(() => {});
    await sleep(jitter(800, 1400), signal);
    if (h === last) break;
    last = h;
  }
}

// full: для выгрузки карточки. Все фото галереи с подписями и весь прайс, а не первые 12 и 60.
export async function fetchDetails(lead, { signal, onStatus, full = false } = {}) {
  let base = lead?.links?.yandex || '';
  const id = String(lead?.extId || '').replace(/^ya:/, '');
  if (!/\/maps\/org\//.test(base)) {
    if (!/^\d+$/.test(id)) return {};
    base = `${BASE}/maps/org/${id}/`;
  }
  base = base.replace(/[?#].*$/, '');
  if (!base.endsWith('/')) base += '/';
  const patch = {};
  const page = await newPage();
  const gallery = [];
  const stopGallery = full ? page.captureResponses(/\/maps\/api\/photos\/getByBusinessId/, (body) => gallery.push(...photosFromApi(body))) : null;
  try {
    await page.navigate(base, { timeout: 60000 });
    await guardCaptcha(page, { onStatus, signal });
    await page.waitFor(`!!document.querySelector('.orgpage-header-view, .tabs-select-view')`, { timeout: 15000, signal });
    const st = await readState(page);
    const it = st?.results?.items?.find((x) => x.type === 'business') || null;
    if (it) {
      const d = toDraft(it, { city: lead.city, group: lead.group, chainSeen: new Map() });
      patch.contacts = d.contacts;
      patch.hours = d.hours;
      if (d.schedule) patch.schedule = d.schedule;
      patch.features = d.features;
      patch.photos = d.photos;
    }
    const info = await page
      .evaluate(
        `(() => {
          const tabs = {};
          document.querySelectorAll('.tabs-select-view__title').forEach((t) => {
            const m = t.className.match(/_name_(\\w+)/); const a = t.querySelector('a[href]');
            if (m) tabs[m[1]] = a ? a.getAttribute('href') : '';
          });
          const desc = document.querySelector('.business-story-entry-view__description, .orgpage-header-view__org-description, .business-story-entry-view__text');
          const btns = [...document.querySelectorAll('.orgpage-header-view button, .orgpage-header-view a, .business-card-view button, .business-card-view a, .action-button-view')];
          const bk = btns.find((b) => /записаться|онлайн-запись|запись онлайн/i.test(b.textContent || ''));
          const chainA = document.querySelector('a[href*="/chain/"]');
          return { tabs, description: desc ? desc.textContent.trim() : '', booking: bk ? (bk.getAttribute('href') || '') : null, chain: !!chainA };
        })()`,
      )
      .catch(() => ({ tabs: {}, description: '' }));
    if (info.description && info.description.length > 20) patch.description = info.description.slice(0, 800);
    if (info.booking !== null && info.booking !== undefined) patch.booking = { via: viaOf(info.booking && /^https?:/.test(info.booking) ? info.booking : ''), url: /^https?:/.test(info.booking || '') ? info.booking : '' };
    else if (it && bookingOf(it)) patch.booking = bookingOf(it);
    if (info.chain) {
      patch.chain = patch.chain || lead.chain || true;
      patch.branchCount = Math.max(3, Number(lead.branchCount) || 1);
    }

    const goodsTab = ['menu', 'prices', 'goods', 'services'].find((k) => k in (info.tabs || {}));
    if (goodsTab && !signal?.aborted) {
      const href = info.tabs[goodsTab] || `${new URL(base).pathname}${goodsTab}/`;
      await sleep(jitter(600, 1200), signal);
      await page.navigate(new URL(href, BASE).toString(), { timeout: 60000 });
      await guardCaptcha(page, { onStatus, signal });
      await page.waitFor(`!!document.querySelector('.business-full-items-grouped-view, .related-item-photo-view, .related-item-list-view, .business-full-items-view')`, {
        timeout: 15000,
        signal,
      });
      await scrollAll(page, signal);
      const shown = await page.evaluate(EXTRACT_GOODS).catch(() => []);
      if (full) {
        const st2 = await readState(page);
        const all = goodsFromState(st2?.results?.items?.find((x) => x.type === 'business'));
        patch.goods = cleanGoods(all.length >= shown.length ? all : shown, { max: 500, text: 1500 });
      } else patch.goods = cleanGoods(shown);
    } else patch.goods = [];

    const maxPhotos = full ? 200 : 12;
    if ((patch.photos || []).length < maxPhotos && 'gallery' in (info.tabs || {}) && !signal?.aborted) {
      await sleep(jitter(600, 1200), signal);
      await page.navigate(new URL(info.tabs.gallery || `${new URL(base).pathname}gallery/`, BASE).toString(), { timeout: 60000 });
      await guardCaptcha(page, { onStatus, signal });
      await page.waitFor(`document.querySelectorAll('img[src*="get-altay"]').length > 2`, { timeout: 12000, signal });
      await scrollAll(page, signal, 2);
      const imgs = await page
        .evaluate(`[...document.querySelectorAll('img[src*="avatars.mds.yandex.net/get-altay"]')].map((i) => i.getAttribute('src'))`)
        .catch(() => []);
      const list = [...(patch.photos || lead.photos || [])];
      if (full) {
        for (let i = 0; i < 20 && !gallery.length && !signal?.aborted; i++) await sleep(250, signal);
        patch.photoTags = Object.fromEntries(gallery.filter((x) => x.tag).map((x) => [x.url, x.tag]));
        for (const x of gallery) if (list.length < maxPhotos && !list.includes(x.url)) list.push(x.url);
      }
      for (const s of imgs || []) {
        const u = photoUrl(s);
        if (list.length >= maxPhotos) break;
        if (u && !list.includes(u)) list.push(u);
      }
      patch.photos = list;
    }
    // Отзывы: ищем жалобы, которые решает сайт (не дозвониться, неудобно записаться и т.п.)
    if (!signal?.aborted && (lead.reviews || 0) > 0) {
      try {
        patch.reviewTexts = await readReviews(page, base, info.tabs?.reviews, { signal, onStatus });
      } catch {
        /* отзывы не обязательны */
      }
    }
    // Мастера из онлайн-записи (YCLIENTS, DIKIDI): имя, роль, фото. Не нашли: на сайте будут заглушки «нет фото»
    const bkUrl = patch.booking?.url || lead.booking?.url || '';
    if (!signal?.aborted && /^https?:\/\/[^/]*(yclients|dikidi)\./i.test(bkUrl)) {
      try {
        const staff = await readStaff(page, bkUrl, { signal });
        if (staff.length) patch.staff = staff;
      } catch {
        /* мастера не обязательны */
      }
    }
  } finally {
    stopGallery?.();
    await page.close();
  }
  return patch;
}

// Страница выбора мастера: у YCLIENTS это /company/<id>/personal/select-master
function staffUrl(u) {
  const y = /^(https?:\/\/[^/]*yclients\.com\/company\/\d+)/i.exec(u);
  return y ? `${y[1]}/personal/select-master` : u;
}
const STAFF_RE = 'master|staff|specialist|employee|worker|stylist';
// Карточки мастеров ищем по классам (master, staff, specialist...) и имени с заглавной буквы
const EXTRACT_STAFF = `(() => {
  const RE = new RegExp('${STAFF_RE}', 'i');
  const NAME = /^[А-ЯЁA-Z][а-яёa-z-]{1,20}( [А-ЯЁA-Z][а-яёa-z.-]{0,20}){0,2}$/;
  const BAD = /^(Любой|Выбрать|Выберите|Записаться|Далее|Мастер|Мастера|Специалист|Сотрудник|Отзыв|Ближайш|Сегодня|Завтра|Услуг)/i;
  const lines = (x) => String(x.innerText || '').split('\\n').map((s) => s.trim()).filter(Boolean);
  const inStaff = (x) => { for (let e = x; e && e !== document.body; e = e.parentElement) if (typeof e.className === 'string' && RE.test(e.className)) return true; return false; };
  const bgOf = (x) => { const b = getComputedStyle(x).backgroundImage; return b && b.startsWith('url(') ? b.slice(4, -1).replace(/["']/g, '') : ''; };
  // опоры: фото, фон-картинка или кружок-аватар внутри блока мастеров
  const anchors = [...document.querySelectorAll('img, [class*="avatar" i], [class*="photo" i], [class*="image" i], [style*="background"]')].filter(inStaff);
  const out = [], seen = new Set();
  for (const a of anchors) {
    let card = a.parentElement;
    while (card && card !== document.body && !lines(card).some((s) => NAME.test(s) && !BAD.test(s))) card = card.parentElement;
    if (!card || card === document.body) continue;
    const ls = lines(card);
    if (ls.length > 8 || anchors.filter((x) => card.contains(x) && !x.contains(a) && !a.contains(x)).length > 2) continue;
    const i = ls.findIndex((s) => NAME.test(s) && !BAD.test(s));
    if (i < 0 || seen.has(ls[i])) continue;
    const next = ls[i + 1] || '';
    const role = next.length < 40 && !/\\d{1,2}:\\d{2}|₽|отзыв|оцен|\\d[.,]\\d/i.test(next) ? next : '';
    let photo = a.tagName === 'IMG' ? a.currentSrc || a.src || '' : bgOf(a);
    if (!photo) { const im = a.querySelector && a.querySelector('img'); photo = im ? im.currentSrc || im.src || '' : ''; }
    if (!/^https?:/.test(photo) || /placeholder|default|no[-_]?photo|empty|blank/i.test(photo)) photo = '';
    seen.add(ls[i]);
    out.push({ name: ls[i], role, photo });
    if (out.length >= 12) break;
  }
  return out;
})()`;
async function readStaff(page, url, { signal } = {}) {
  await sleep(jitter(600, 1200), signal);
  await page.navigate(staffUrl(url), { timeout: 60000 });
  await page.waitFor(`[...document.querySelectorAll('[class]')].some((e) => typeof e.className === 'string' && /${STAFF_RE}/i.test(e.className) && /[А-ЯЁA-Z][а-яё]/.test(e.innerText || ''))`, { timeout: 15000, signal });
  await sleep(1500, signal);
  const list = await page.evaluate(EXTRACT_STAFF).catch(() => []);
  return (Array.isArray(list) ? list : []).filter((x) => x && x.name).slice(0, 12);
}

// Отзывы с вкладки «Отзывы»: сначала из ответов fetchReviews, потом из страницы.
// Сортировка «по новизне» не нужна: берём, что показали, и плохие оценки отдельно, если есть фильтр.
async function readReviews(page, base, tabHref, { signal, onStatus } = {}) {
  const got = [];
  const stop = page.captureResponses(
    (u) => /fetchReviews|\/reviews\b.*ajax=1/.test(u),
    (body) => {
      try {
        const j = JSON.parse(body);
        for (const r of j?.data?.reviews || j?.reviews || []) got.push({ text: String(r.text || ''), rating: Number(r.rating) || 0, author: String(r.author?.name || '') });
      } catch {}
    },
  );
  try {
    await sleep(jitter(600, 1200), signal);
    await page.navigate(new URL(tabHref || `${new URL(base).pathname}reviews/`, BASE).toString(), { timeout: 60000 });
    await guardCaptcha(page, { onStatus, signal });
    await page.waitFor(`!!document.querySelector('.business-review-view, .business-reviews-card-view__review')`, { timeout: 12000, signal });
    for (let i = 0; i < 4 && !signal?.aborted; i++) {
      await page.scrollElement('.scroll__container', { dy: 1600 }).catch(() => {});
      await page
        .evaluate(`(() => { const els = [...document.querySelectorAll('.scroll__container')]; const el = els.find((e) => e.querySelector('.business-review-view')) || els.pop(); if (el) el.scrollTop = el.scrollHeight; return true; })()`)
        .catch(() => {});
      await sleep(jitter(700, 1200), signal);
    }
    // «Ещё» в длинных отзывах раскрывать не нужно: текст обычно уже в разметке
    const dom = await page
      .evaluate(
        `[...document.querySelectorAll('.business-review-view')].slice(0, 120).map((r) => {
          const t = r.querySelector('.business-review-view__body-text, .spoiler-view__text-container, .business-review-view__body');
          const full = r.querySelectorAll('.business-rating-badge-view__star._full, .business-rating-badge-view__star_full').length;
          const meta = r.querySelector('meta[itemprop="ratingValue"]');
          const who = r.querySelector('.business-review-view__author-name, .business-review-view__author [itemprop="name"], .business-review-view__link');
          return { text: t ? t.textContent.trim() : '', rating: meta ? Number(meta.getAttribute('content')) : full, author: who ? who.textContent.trim() : '' };
        })`,
      )
      .catch(() => []);
    for (const r of dom || []) if (r.text && !got.some((g) => g.text.slice(0, 60) === r.text.slice(0, 60))) got.push(r);
  } finally {
    stop?.();
  }
  return got.filter((r) => r.text && r.text.length > 10).slice(0, 150).map((r) => ({ text: r.text.slice(0, 1200), rating: r.rating, author: String(r.author || '').slice(0, 60) }));
}

/** Отзывы из ответа Яндекса: { id, text, rating, at }. Без даты не берём: свежесть не проверить. */
export function reviewsFromApi(list) {
  return (Array.isArray(list) ? list : [])
    .map((r) => ({ id: String(r?.reviewId || ''), text: String(r?.text || '').slice(0, 1200), rating: Number(r?.rating) || 0, at: Date.parse(r?.updatedTime || '') || 0 }))
    .filter((r) => r.text && r.at);
}

/** Самые свежие отзывы заведения (до 50): вкладка «Отзывы», порядок «По новизне». quiet: на капче не показываем окно. */
export async function recentReviews(lead, { signal, quiet = true } = {}) {
  const base = (String(lead?.links?.yandex || '').match(/^https:\/\/yandex\.ru\/maps\/org\/[^?#]+/) || [])[0] || (/^ya:\d+$/.test(lead?.extId || '') ? `${BASE}/maps/org/${lead.extId.slice(3)}/` : '');
  if (!base) return null;
  const page = await newPage();
  let sorted = null;
  const stop = page.captureResponses(
    (u) => /fetchReviews/.test(u) && /ranking=by_time/.test(u),
    (body) => { try { const j = JSON.parse(body); sorted = j?.data?.reviews || j?.reviews || null; } catch {} },
  );
  try {
    await page.navigate(`${base.replace(/\/(reviews\/?)?$/, '')}/reviews/`, { timeout: 60000 });
    await guardCaptcha(page, { signal, quiet });
    if (!(await page.waitFor(`!!document.querySelector('.orgpage-header-view, .business-reviews-card-view, .business-review-view')`, { timeout: 15000, signal }))) throw new Error('Яндекс не открыл отзывы');
    const st = await readState(page);
    const first = st?.results?.items?.find((x) => x.type === 'business')?.reviewResults?.reviews || [];
    // показаны все отзывы: порядок не важен. Иначе просим «По новизне»
    if (first.length >= 50) {
      const click = async (expr) => {
        const box = await page.waitFor(`(() => { const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`, { timeout: 5000, signal });
        if (box) await page.click(box.x, box.y);
        return !!box;
      };
      await sleep(jitter(700, 1400), signal);
      if (await click(`document.querySelector('.rating-ranking-view')`)) {
        await sleep(jitter(400, 800), signal);
        await click(`[...document.querySelectorAll('.rating-ranking-view__popup-line')].find((x) => /по новизне/i.test(x.textContent))`);
        for (let i = 0; i < 32 && !sorted && !signal?.aborted; i++) await sleep(250, signal);
      }
      if (await page.evaluate(IS_CAPTCHA).catch(() => false)) await guardCaptcha(page, { signal, quiet });
    }
    return reviewsFromApi([...(sorted || []), ...first]);
  } finally {
    stop();
    await page.close();
  }
}

export async function ping() {
  if (!findBrowserExe()) return { ok: false, message: 'Не найден Microsoft Edge или Google Chrome' };
  let page;
  try {
    page = await newPage();
    await page.navigate(`${BASE}/maps/`, { timeout: 45000 });
    if (await page.evaluate(IS_CAPTCHA).catch(() => false))
      return { ok: true, message: 'Яндекс Карты открываются, но просят пройти проверку «я не робот» — она появится в окне браузера при поиске' };
    return { ok: true, message: 'Яндекс Карты открываются в браузере' };
  } catch (e) {
    return { ok: false, message: `Яндекс Карты недоступны: ${e.message}` };
  } finally {
    await page?.close();
  }
}
