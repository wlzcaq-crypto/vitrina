// Поиск на сайте 2ГИС через настоящий браузер: открываем выдачу, первая страница лежит
// в состоянии страницы (initialState), следующие приходят ответом catalog.api.2gis.ru/3.0/items
// после клика по номеру страницы. Контакты 2ГИС показывает только в карточке, поэтому
// по очереди открываем карточки (как человек) и забираем ответ /3.0/items/byid.
import { newPage, waitForHuman, findBrowserExe, sleep } from '../browser/cdp.js';
import { emptyContacts, bookingOfLinks } from '../analyze.js';
import { placeLink } from '../enrich.js';
import { detectKind, groupOfKind } from '../taxonomy.js';

const BASE = 'https://2gis.ru';
const IS_CAPTCHA = `(() => { const f = document.querySelector('#id_captcha_frame_div'); return /captcha|robot/i.test(location.href) || !!document.querySelector('iframe[src*="captcha"], .captcha, #captcha') || /не робот|captcha/i.test(document.title) || !!(f && f.style.display !== 'none' && f.offsetHeight > 0); })()`;
// Страница-заглушка защиты 2ГИС (servicepipe): крутится спиннер, пока браузер не пройдёт проверку
const IS_CHALLENGE = `(() => !window.initialState && !!document.querySelector('js-challenge-loader, #id_captcha_frame_div'))()`;
const jitter = (a, b) => a + Math.floor(Math.random() * (b - a));

const CITY_SLUG = {
  москва: 'moscow', 'санкт-петербург': 'spb', петербург: 'spb', казань: 'kazan', новосибирск: 'novosibirsk',
  екатеринбург: 'ekaterinburg', 'нижний новгород': 'n_novgorod', челябинск: 'chelyabinsk', самара: 'samara',
  омск: 'omsk', 'ростов-на-дону': 'rostov', уфа: 'ufa', красноярск: 'krasnoyarsk', воронеж: 'voronezh',
  пермь: 'perm', волгоград: 'volgograd', краснодар: 'krasnodar', саратов: 'saratov', тюмень: 'tyumen',
  тольятти: 'tolyatti', ижевск: 'izhevsk', барнаул: 'barnaul', ульяновск: 'ulyanovsk', иркутск: 'irkutsk',
  хабаровск: 'khabarovsk', ярославль: 'yaroslavl', владивосток: 'vladivostok', махачкала: 'makhachkala',
  томск: 'tomsk', оренбург: 'orenburg', кемерово: 'kemerovo', новокузнецк: 'novokuznetsk', рязань: 'ryazan',
  астрахань: 'astrakhan', 'набережные челны': 'nabchelny', пенза: 'penza', липецк: 'lipetsk', киров: 'kirov',
  чебоксары: 'cheboksary', тула: 'tula', калининград: 'kaliningrad', курск: 'kursk', сочи: 'sochi',
  ставрополь: 'stavropol', белгород: 'belgorod', сургут: 'surgut', тверь: 'tver', брянск: 'bryansk',
  иваново: 'ivanovo', владимир: 'vladimir', архангельск: 'arkhangelsk', калуга: 'kaluga', смоленск: 'smolensk',
  мурманск: 'murmansk', якутск: 'yakutsk', 'улан-удэ': 'ulanude', чита: 'chita', грозный: 'grozny',
  вологда: 'vologda', курган: 'kurgan', орёл: 'orel', орел: 'orel', саранск: 'saransk', тамбов: 'tambov',
  кострома: 'kostroma', новороссийск: 'novorossiysk', йошкар: 'yoshkarola', 'йошкар-ола': 'yoshkarola',
  сыктывкар: 'syktyvkar', нальчик: 'nalchik', петрозаводск: 'petrozavodsk', благовещенск: 'blagoveshchensk',
  'великий новгород': 'v_novgorod', псков: 'pskov', магнитогорск: 'magnitogorsk', стерлитамак: 'sterlitamak',
  'нижний тагил': 'ntagil', 'нижневартовск': 'nizhnevartovsk', альметьевск: 'almetyevsk', зеленодольск: 'kazan',
};
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export function citySlug(city) {
  const k = String(city || '').trim().toLowerCase();
  if (!k) return 'moscow';
  if (CITY_SLUG[k]) return CITY_SLUG[k];
  return [...k].map((ch) => (ch in TR ? TR[ch] : /[a-z0-9]/.test(ch) ? ch : '_')).join('').replace(/_+/g, '_');
}

// ───────── разбор ─────────

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_RU = { Mon: 'пн', Tue: 'вт', Wed: 'ср', Thu: 'чт', Fri: 'пт', Sat: 'сб', Sun: 'вс' };
/** Расписание 2ГИС -> «Ежедневно 10:00–21:00» / «Пн-пт 09:00–20:00; сб,вс 10:00–18:00». */
export function hoursFromSchedule(s) {
  if (!s) return '';
  if (s.is_24x7) return 'Круглосуточно';
  const spans = DAY_ORDER.map((d) => (s[d]?.working_hours || []).map((w) => `${w.from}–${w.to}`).join(', '));
  if (spans.every((x) => !x)) return '';
  if (spans.every((x) => x === spans[0])) return `Ежедневно ${spans[0] === '00:00–24:00' ? 'круглосуточно' : spans[0]}`;
  const parts = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && spans[j + 1] === spans[i]) j++;
    const days = i === j ? DAY_RU[DAY_ORDER[i]] : j === i + 1 ? `${DAY_RU[DAY_ORDER[i]]},${DAY_RU[DAY_ORDER[j]]}` : `${DAY_RU[DAY_ORDER[i]]}-${DAY_RU[DAY_ORDER[j]]}`;
    parts.push(`${days} ${spans[i] || 'выходной'}`);
    i = j + 1;
  }
  const t = parts.join('; ');
  return t[0].toUpperCase() + t.slice(1);
}

function contactsOf(groups) {
  const c = emptyContacts();
  for (const g of groups || []) {
    for (const it of g.contacts || []) {
      const type = String(it.type || '').toLowerCase();
      const value = String(it.value || '').trim();
      const text = String(it.text || '').trim();
      // ссылки 2ГИС часто идут через редирект link.2gis.ru — берём настоящий адрес из value/text
      const pick = [value, it.url, text].map((x) => String(x || '').trim()).find((x) => x && !/link\.2gis\.(ru|com)/i.test(x)) || '';
      if (type === 'phone') placeLink(c, 'tel:' + (value || text), 'phone');
      else if (type === 'email') placeLink(c, 'mailto:' + (value || text), 'email');
      else if (type === 'website') placeLink(c, pick, 'website');
      else if (pick) placeLink(c, pick, type);
    }
  }
  return c;
}

/**
 * Кнопка «Записаться онлайн» в карточке: в контактах её нет, ссылка стоит только на самой странице и идёт
 * через link.2gis.ru (адрес и описание внутри в base64). Рядом бывает реклама соседей, поэтому сверяем id заведения.
 */
export function bookingFromButtons(hrefs, id) {
  for (const href of hrefs || []) {
    const code = /link\.2gis\.(?:ru|com)\/[\d.]+\/[^/]+\/([^?#]+)/i.exec(String(href || ''))?.[1];
    if (!code) continue;
    let text = '';
    try { text = Buffer.from(decodeURIComponent(code), 'base64').toString('utf8'); } catch { continue; }
    if (!text.includes(`"entity":{"id":"${id}"`) || /"ownerName":"adsBanner"/.test(text)) continue;
    const b = bookingOfLinks([text.split('\n')[0]]);
    if (b) return b;
  }
  return null;
}
const buttonsOf = (page) => page.evaluate(`[...document.querySelectorAll('a[href*="link.2gis."]')].filter((a) => /запис/i.test(a.textContent || '')).map((a) => a.href)`).catch(() => []);

function photosOf(it) {
  const out = [];
  for (const e of it.external_content || []) {
    if (e.type === 'photo_album' && e.main_photo_url && !out.includes(e.main_photo_url)) out.push(e.main_photo_url);
  }
  return out.slice(0, 12);
}

function featuresOf(it) {
  const out = [];
  for (const g of it.attribute_groups || []) {
    for (const a of g.attributes || []) if (a.name && !out.includes(a.name)) out.push(a.name);
    if (out.length >= 16) break;
  }
  return out.slice(0, 16);
}

export function toDraft(it, { city, group }) {
  const rubrics = (it.rubrics || []).map((r) => r.name).filter(Boolean);
  const name = it.name_ex?.primary || it.org?.primary || it.name || '';
  const kind = detectKind(rubrics, it.name || name);
  const rev = it.reviews || {};
  const firmId = String(it.id || '').split('_')[0];
  const slug = it.city_alias || citySlug(city);
  const known = Array.isArray(it.contact_groups);
  const contacts = known ? contactsOf(it.contact_groups) : emptyContacts();
  return {
    source: '2gis-web',
    extId: '2gis:' + firmId,
    name,
    kind,
    group: group || groupOfKind(kind),
    rubrics,
    city: city || (it.adm_div || []).find((x) => /^(city|settlement)$/.test(x.type))?.name || '',
    address: [it.address_name, it.address_comment].filter(Boolean).join(', ') || it.full_name || '',
    point: it.point ? { lat: Number(it.point.lat), lon: Number(it.point.lon) } : null,
    rating: Math.round((Number(rev.general_rating ?? rev.org_rating) || 0) * 10) / 10,
    reviews: Number(rev.general_review_count ?? rev.org_review_count) || 0,
    branchCount: Number(it.org?.branch_count) || 1,
    links: { dgis: firmId ? `${BASE}/${slug}/firm/${firmId}` : '', yandex: '' },
    contacts,
    booking: bookingOfLinks([contacts.website, ...contacts.other]),
    contactsKnown: known,
    schedule: it.schedule || null,
    hours: hoursFromSchedule(it.schedule),
    openedAt: Date.parse(it.dates?.created_at || '') || 0, // когда заведение открылось, по данным 2ГИС (есть не у всех)
    photos: photosOf(it),
    goods: [],
    description: typeof it.description === 'string' ? it.description.slice(0, 800) : '',
    features: featuresOf(it),
  };
}

// ───────── работа со страницей ─────────

async function firstPage(page) {
  return page
    .evaluate(
      `(() => {
        const st = window.initialState; if (!st || !st.data) return null;
        const pag = st.data.search && st.data.search.pagination || {};
        const prof = st.data.search && st.data.search.profile || {};
        const key = Object.keys(pag)[0]; if (!key) return null;
        const ids = (pag[key]['1'] && pag[key]['1'].data) || [];
        const ent = (st.data.entity && st.data.entity.profile) || {};
        const meta = (prof[key] && prof[key].data) || {};
        return { total: meta.total || 0, pages: meta.pages || 1, items: ids.map((id) => ent[id] && ent[id].data).filter(Boolean) };
      })()`,
      { timeout: 20000 },
    )
    .catch(() => null);
}

async function clickSelector(page, selectorExpr) {
  const box = await page
    .evaluate(
      `(() => { const el = ${selectorExpr}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
        return r.width ? { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 } : null; })()`,
    )
    .catch(() => null);
  if (!box) return false;
  await sleep(jitter(150, 350));
  await page.click(box.x, box.y);
  return true;
}

/**
 * Капча или проверка браузера перед сайтом. Обычная проверка проходит сама за несколько секунд;
 * если нет, показываем окно человеку. Если страница защиты так и не загрузилась (бывает, когда
 * сервис защиты недоступен из сети пользователя), выдаём понятную ошибку, а не «ничего не нашлось».
 */
async function passGate(page, { onStatus, signal, quiet = false }) {
  await waitForHuman(page, { isCaptchaExpr: IS_CAPTCHA, onStatus, signal, site: '2ГИС', quiet });
  if (!(await page.evaluate(IS_CHALLENGE).catch(() => false))) return;
  onStatus?.({ type: 'info', message: '2ГИС проверяет браузер, подождите' });
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    if (signal?.aborted) throw abortErr();
    await sleep(1500, signal);
    if (await page.evaluate(IS_CAPTCHA).catch(() => false)) await waitForHuman(page, { isCaptchaExpr: IS_CAPTCHA, onStatus, signal, site: '2ГИС', quiet });
    if (!(await page.evaluate(IS_CHALLENGE).catch(() => false))) return;
  }
  if (quiet) throw Object.assign(new Error('2ГИС просит проверку браузера'), { blocked: true });
  try {
    await waitForHuman(page, {
      isCaptchaExpr: IS_CHALLENGE,
      onStatus,
      signal,
      site: '2ГИС',
      timeoutMs: 60000,
      message: '2ГИС не пропускает без проверки браузера. Посмотрите в открывшееся окно: если там проверка, пройдите её',
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw Object.assign(new Error('2ГИС не пропустил: его страница проверки так и не загрузилась (защита 2ГИС недоступна из вашей сети или временно блокирует). Попробуйте позже или выберите Яндекс Карты'), { fatal: true });
  }
}

function abortErr() {
  return Object.assign(new Error('Поиск остановлен'), { name: 'AbortError' });
}

/**
 * Поиск на сайте 2ГИС. Как и yandex.search, понимает необязательные accept(draft) и maxScan.
 * withContacts=false — не открывать карточки (быстрее, но без телефонов и соцсетей).
 * newest — порядок «По новизне»: сначала недавно открывшиеся. skip(draft) — не открывать карточку этого заведения.
 * quiet — на капче не показывать окно, а прекратить.
 */
export async function* search({ city = '', query, group = '', maxItems = 30, signal, onStatus, accept, maxScan, withContacts = true, onePage = false, newest = false, skip = null, quiet = false } = {}) {
  if (!query) return;
  const scanLimit = accept ? Math.min(400, maxScan || maxItems * 6) : maxItems;
  const page = await newPage();
  const pageItems = [];
  const details = new Map();
  const stop1 = page.captureResponses(/catalog\.api\.2gis\.(ru|com)\/3\.0\/items\?/, (body) => {
    try {
      const j = JSON.parse(body);
      pageItems.push(j.result?.items || []);
    } catch {}
  });
  const stop2 = page.captureResponses(/catalog\.api\.2gis\.(ru|com)\/3\.0\/items\/byid\?/, (body) => {
    try {
      for (const it of JSON.parse(body).result?.items || []) details.set(String(it.id).split('_')[0], it);
    } catch {}
  });
  const seen = new Set();
  let yielded = 0;
  let scanned = 0;
  try {
    const slug = citySlug(city);
    onStatus?.({ type: 'info', message: `2ГИС: ищу «${query}»${city ? ' в городе ' + city : ''}` });
    await page.navigate(`${BASE}/${slug}/search/${encodeURIComponent(query)}${newest ? '/filters/sort%3Dopened_time' : ''}`, { timeout: 60000 });
    if (signal?.aborted) throw abortErr();
    await passGate(page, { onStatus, signal, quiet });
    await page.waitFor(`!!window.initialState && !!document.querySelector('a[href*="/firm/"]')`, { timeout: onePage ? 8000 : 20000, signal });
    if (!(await page.evaluate('!!window.initialState').catch(() => false))) throw Object.assign(new Error('2ГИС не открыл выдачу (страница не загрузилась). Попробуйте позже или выберите Яндекс Карты'), { fatal: true });
    const first = await firstPage(page);
    if (!first || !first.items.length) {
      onStatus?.({ type: 'info', message: `2ГИС: по запросу «${query}» ${city ? `в городе ${city} ` : ''}ничего не нашлось` });
      return;
    }
    let items = first.items;
    let pageNo = 1;
    while (true) {
      for (const it of items) {
        if (signal?.aborted) throw abortErr();
        const id = String(it.id || '').split('_')[0];
        if (!id || seen.has(id) || it.type !== 'branch') continue;
        seen.add(id);
        if (skip?.(toDraft(it, { city, group }))) continue;
        scanned++;
        let full = it;
        if (withContacts) {
          // открываем карточку кликом по названию в списке
          // карточка не ответила: пробуем ещё раз, иначе заведение запишется «без сайта», хотя контактов мы не видели
          for (let n = 0; n < 2 && !details.has(id) && !signal?.aborted; n++) {
            const clicked = await clickSelector(page, `document.querySelector('a[href*="/firm/${id}"]')`);
            if (!clicked) break;
            const t0 = Date.now();
            while (!details.has(id) && Date.now() - t0 < 6000 && !signal?.aborted) await sleep(200, signal);
          }
          if (details.has(id)) full = { ...it, ...details.get(id) };
          await sleep(jitter(500, 1100), signal);
        }
        const draft = toDraft(full, { city, group });
        if (withContacts && !draft.booking) draft.booking = bookingFromButtons(await buttonsOf(page), id);
        if (accept && !accept(draft)) {
          if (scanned >= scanLimit) return;
          continue;
        }
        yielded++;
        yield draft;
        if (yielded >= maxItems || scanned >= scanLimit) return;
      }
      if (onePage || pageNo >= first.pages) return;
      // следующая страница: кликаем по её номеру внизу списка
      pageNo++;
      pageItems.length = 0;
      const ok = await clickSelector(page, `[...document.querySelectorAll('a[href*="/page/${pageNo}"]')].pop()`);
      if (!ok) return;
      const t0 = Date.now();
      while (!pageItems.length && Date.now() - t0 < 10000 && !signal?.aborted) await sleep(250, signal);
      if (await page.evaluate(`${IS_CAPTCHA} || ${IS_CHALLENGE}`).catch(() => false)) await passGate(page, { onStatus, signal });
      if (!pageItems.length) return;
      items = pageItems.flat();
      await page.waitFor(`!!document.querySelector('a[href*="/firm/${String(items[0]?.id || '').split('_')[0]}"]')`, { timeout: 8000, signal });
      onStatus?.({ type: 'info', message: `2ГИС: страница ${pageNo}, просмотрено ${seen.size}` });
      await sleep(jitter(600, 1200), signal);
    }
  } finally {
    stop1();
    stop2();
    await page.close();
  }
}

function goodsOf(results, { max = 60, text = 300 } = {}) {
  const out = [];
  const seen = new Set();
  for (const r of results) {
    for (const it of r?.items || []) {
      const p = it.product || {};
      const o = it.offer || {};
      const name = String(p.name || '').replace(/\s+/g, ' ').trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const from = o.price_value?.from?.value;
      const to = o.price_value?.to?.value;
      const fmt = (v) => `${Number(v).toLocaleString('ru-RU')} ₽`;
      let price = null;
      if (from != null && to != null && to !== from) price = `${fmt(from)} – ${fmt(to)}`;
      else if (from != null) price = `от ${fmt(from)}`;
      else if (o.price != null) price = fmt(o.price);
      const img = (p.images || [])[0] || '';
      out.push({
        name: name.slice(0, 120),
        price,
        category: String(p.categories?.[0]?.label || '').slice(0, 80),
        description: String(p.description || '').replace(/\s+/g, ' ').trim().slice(0, text),
        photo: img ? img.replace('{height}', '800').replace('{width}', '800') : '',
      });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Снимки из ответа галереи 2ГИС: берём полный размер, превью и аватары авторов пропускаем. */
export function photosFromApi(body) {
  const out = [];
  try {
    const r = JSON.parse(body);
    for (const x of r.items || r.result?.items || []) {
      const u = String(x?.url || x?.photo?.url || Object.values(x?.preview_urls || {})[0] || '');
      if (/^https:\/\/[\w.-]+\.2gis\.(com|ru)\//.test(u) && !/\/profile\//.test(u) && !out.includes(u)) out.push(u);
    }
  } catch {}
  return out;
}

const SCROLL_ALL = `(() => { for (const el of document.querySelectorAll('div')) if (el.scrollHeight > el.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight; return true; })()`;
// листаем вкладку, пока приходят новые порции
async function scrollTab(page, count, enough, signal) {
  for (let i = 0, idle = 0; i < 25 && idle < 3 && count() < enough() && !signal?.aborted; i++) {
    const was = count();
    await page.evaluate(SCROLL_ALL).catch(() => {});
    await sleep(jitter(900, 1500), signal);
    idle = count() > was ? 0 : idle + 1;
  }
}

/** Подробности по карточке 2ГИС: контакты, описание, фото, товары и цены (из вкладки «Цены»). */
// full: для выгрузки карточки. Листаем фото и цены до конца.
export async function fetchDetails(lead, { signal, onStatus, full = false } = {}) {
  const id = String(lead?.extId || '').replace(/^2gis:/, '').split('_')[0];
  if (!/^\d+$/.test(id)) return {};
  const slug = (String(lead?.links?.dgis || '').match(/2gis\.ru\/([\w-]+)\/firm\//) || [])[1] || citySlug(lead.city);
  const page = await newPage();
  const patch = {};
  let detail = null;
  const market = [];
  const stop1 = page.captureResponses(/catalog\.api\.2gis\.(ru|com)\/3\.0\/items\/byid\?/, (body) => {
    try {
      detail = JSON.parse(body).result?.items?.[0] || detail;
    } catch {}
  });
  const stop2 = page.captureResponses(/market-backend\.api\.2gis\.(ru|com)\/[\d.]+\/product\/items_by_branch/, (body) => {
    try {
      market.push(JSON.parse(body).result);
    } catch {}
  });
  const shots = [];
  const stop3 = full ? page.captureResponses(/api\.photo\.2gis\.(ru|com)\/.*\/media\?/, (body) => { for (const u of photosFromApi(body)) if (!shots.includes(u)) shots.push(u); }) : null;
  try {
    await page.navigate(`${BASE}/${slug}/firm/${id}`, { timeout: 60000 });
    await passGate(page, { onStatus, signal });
    await page.waitFor('!!window.initialState', { timeout: 15000, signal });
    await sleep(2500, signal); // даём догрузиться ценам
    if (!detail) {
      detail = await page
        .evaluate(`(() => { const e = window.initialState && window.initialState.data.entity.profile[${JSON.stringify(id)}]; return e ? e.data : null; })()`)
        .catch(() => null);
    }
    if (detail) {
      const d = toDraft(detail, { city: lead.city, group: lead.group });
      if (d.contactsKnown) patch.contacts = d.contacts;
      const bk = d.booking || bookingFromButtons(await buttonsOf(page), id);
      if (bk) patch.booking = bk;
      if (d.description) patch.description = d.description;
      if (d.hours) patch.hours = d.hours;
      if (d.schedule) patch.schedule = d.schedule;
      if (d.features.length) patch.features = d.features;
      if (d.photos.length) patch.photos = d.photos;
    }
    patch.goods = goodsOf(market, full ? { max: 500, text: 1500 } : {});
    if (full && !signal?.aborted) {
      const opt = { max: 500, text: 1500 };
      const total = () => Math.min(500, Math.max(0, ...market.map((r) => Number(r?.total) || 0)));
      if (patch.goods.length < total()) {
        await page.navigate(`${BASE}/${slug}/firm/${id}/tab/prices`, { timeout: 60000 });
        await passGate(page, { onStatus, signal });
        await sleep(2000, signal);
        await scrollTab(page, () => goodsOf(market, opt).length, total, signal);
        patch.goods = goodsOf(market, opt);
      }
      await page.navigate(`${BASE}/${slug}/firm/${id}/tab/photos`, { timeout: 60000 });
      await passGate(page, { onStatus, signal });
      await sleep(2500, signal);
      await scrollTab(page, () => shots.length, () => 200, signal);
      if (shots.length) patch.photos = shots.slice(0, 200);
    }
  } catch (e) {
    if (e.name === 'AbortError' || e.fatal) throw e;
  } finally {
    stop1();
    stop2();
    stop3?.();
    await page.close();
  }
  return patch;
}

/** Отзывы 2ГИС: { id, text, rating, at }. Скрытые и без даты не берём. */
export function reviewsFromApi(list) {
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && !r.is_hidden)
    .map((r) => ({ id: String(r.id || ''), text: String(r.text || '').slice(0, 1200), rating: Number(r.rating) || 0, at: Date.parse(r.date_created || '') || 0 }))
    .filter((r) => r.text && r.at);
}
const PAGE_REVIEWS = `(() => { const out = []; for (const q of (window.__REACT_QUERY_STATE__ || {}).queries || []) { if (!q.queryKey || q.queryKey[0] !== 'fetchEntityReviews') continue; for (const p of (q.state && q.state.data && q.state.data.pages) || []) out.push(...(p.items || [])); } return out.map((r) => ({ id: r.id, text: r.text, rating: r.rating, date_created: r.date_created, is_hidden: r.is_hidden })); })()`;

/**
 * Свежие отзывы заведения. Первые 50 лежат в самой странице, но в порядке «Сначала подтверждённые».
 * Если их больше, просим «Сначала новые»: этот ответ идёт с public-api.reviews.2gis.com, а он открывается
 * не из каждой сети. Не пришёл: работаем с тем, что есть.
 */
export async function recentReviews(lead, { signal, quiet = true } = {}) {
  const id = (String(lead?.extId || '').match(/^2gis:(\d+)/) || String(lead?.links?.dgis || '').match(/\/firm\/(\d+)/) || [])[1];
  if (!id) return null;
  const slug = (String(lead?.links?.dgis || '').match(/2gis\.ru\/([\w-]+)\/firm\//) || [])[1] || citySlug(lead.city);
  const page = await newPage();
  let asked = false;
  const extra = [];
  const stop = page.captureResponses(/public-api\.reviews\.2gis\.(ru|com)\/[\d.]+\/branches\/\d+\/reviews/, (body) => {
    try { if (asked) extra.push(...(JSON.parse(body).reviews || [])); } catch {}
  });
  try {
    await page.navigate(`${BASE}/${slug}/firm/${id}/tab/reviews`, { timeout: 60000 });
    await passGate(page, { signal, quiet });
    if (!(await page.waitFor('!!window.initialState', { timeout: 15000, signal }))) throw new Error('2ГИС не открыл отзывы');
    const first = (await page.evaluate(PAGE_REVIEWS).catch(() => [])) || [];
    if (first.length >= 50) {
      await sleep(jitter(1200, 2000), signal);
      asked = true;
      await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Хорошо'); if (b) b.click(); const t = document.querySelector('[title="Сначала новые"]'); if (t) t.click(); return !!t; })()`).catch(() => {});
      for (let i = 0; i < 20 && !extra.length && !signal?.aborted; i++) await sleep(250, signal);
    }
    return reviewsFromApi([...extra, ...first]);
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
    await page.navigate(`${BASE}/moscow`, { timeout: 45000 });
    const ok = await page.waitFor('!!window.initialState', { timeout: 10000 });
    if (ok) return { ok: true, message: '2ГИС открывается в браузере' };
    const gate = await page.evaluate(IS_CHALLENGE).catch(() => false);
    return { ok: false, message: gate ? '2ГИС показывает страницу проверки браузера, и она не проходит. Попробуйте позже или выберите Яндекс Карты' : '2ГИС открылся, но страница не похожа на обычную' };
  } catch (e) {
    return { ok: false, message: `2ГИС недоступен: ${e.message}` };
  } finally {
    await page?.close();
  }
}
