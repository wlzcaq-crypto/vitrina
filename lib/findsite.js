// Сайт и онлайн-запись, которых нет в карточке на картах.
// Владельцы часто не вписывают сайт в карточку, хотя он есть и находится обычным поиском. Поэтому заведение
// «без сайта» ещё раз ищем в Яндексе (название, рубрика, адрес, затем телефон), открываем найденные страницы и
// берём только ту, где видно именно это заведение. Каталоги и отзовики не считаются.
// Одного телефона мало: у хозяина бывает и барбершоп, и столовая с одним номером. Нужно ещё название, адрес или то же занятие.
import { hostOf, isNotSite, sanitizeContacts, bookingOfLinks, availability } from './analyze.js';
import { NOT_OWN_SITE } from './enrich.js';
import { nameKey } from './store.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const jitter = (a, b) => a + Math.floor(Math.random() * (b - a));
const IS_CAPTCHA = `(() => location.pathname.includes('showcaptcha') || !!document.querySelector('.CheckboxCaptcha, .AdvancedCaptcha, #checkbox-captcha-form, .SmartCaptcha') || /не робот/i.test(document.title))()`;

// Справочники, отзовики, «кто звонил», агрегаторы. Незнакомые каталоги отсеивает matchPage: на их главной нет телефона заведения.
const CATALOG =
  /(^|\.)(jsprav\.ru|spravker\.ru|spravka\.city|spravka-region\.ru|spravportal\.ru|orgzz\.ru|orgs\.biz|totadres\.ru|cityorg\.net|rubrikator\.org|firmap\.ru|firmdigest\.ru|gdefirmi\.ru|rusprofile\.ru|list-org\.com|checko\.ru|zachestnyibiznes\.ru|audit-it\.ru|kto-zvonili\.(ru|com)|kody\.su|tbank\.ru|biglion\.ru|frendi\.ru|gilmon\.ru|kupikupon\.ru|stilist\.ru|resnitsi\.ru|tattoo-firmika\.ru|beautywin\.ru|barber\.su|pro-barbershop\.ru|top-barbershop\.com|salonymoskvy\.ru|stilistic\.ru|gdesalon\.ru|bellehub\.ru|bestfixmasters\.ru|master-smartfonov\.ru|remkarta\.ru|remont\.top|xtool\.ru|vetspravka\.ru|gde-vet\.ru|pet911\.ru|restaurantguru\.(ru|com)|chibbis\.ru|edagda\.ru|telemaps\.ru|yango\.com|waze\.com|vkvideo\.ru|plaso\.pro|hh\.ru|superjob\.ru|irecommend\.ru|otzovik\.com|auto\.ru|drom\.ru|drive2\.ru|wikipedia\.org|kleos\.ru|youdo\.com|remontnik\.ru|uslugi\.ru)$/i;
// демо самой Витрины: на них телефон и название заведения, но это не его сайт
const OUR_DEMO = /^vitrina-[a-z0-9-]*\.vercel\.app$/i;

const sleep = (ms, signal) => new Promise((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
// браузер подключаем при первом поиске: выбор браузера из настроек читается при его загрузке
const browser = () => import('./browser/cdp.js');
const plain = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const digits = (s) => String(s || '').replace(/\D/g, '');

/** Улица и дом из адреса карты: «проспект Ямашева, 36, 305 офис» → { street: 'ямашева', house: '36' } */
export function streetOf(address, city = '') {
  const parts = String(address || '').split(',').map((x) => plain(x)).filter(Boolean);
  const STREET = /(^|\s)(ул|улица|просп|проспект|пр-т|пер|переулок|наб|набережная|шоссе|бульвар|б-р|проезд|площадь|пл|тракт|аллея|линия|дорога)\.?(?=\s|$)/;
  const town = plain(city);
  let i = parts.findIndex((p) => STREET.test(p) && p !== town);
  if (i < 0) i = parts.findIndex((p, k) => p !== town && /[а-я]{4}/.test(p) && /^\d+/.test(parts[k + 1] || ''));
  if (i < 0) return null;
  const word = parts[i].replace(STREET, ' ').split(/[^а-яa-z0-9-]+/).filter((w) => /[а-яa-z]{3}/.test(w)).sort((a, b) => b.length - a.length)[0];
  const house = (parts.slice(i + 1).find((p) => /^\d+/.test(p)) || '').match(/^\d+/)?.[0] || '';
  return word && house ? { street: word, house } : null;
}

const textOf = (html) =>
  String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&(?:#0?39|#x27|apos|rsquo);/gi, '’').replace(/&nbsp;|&#160;/gi, ' ').replace(/&[a-z#0-9]+;/gi, ' ');

/** Номера, которые видит посетитель: текст и ссылки «позвонить», последние 10 цифр. */
function phonesIn(html) {
  const out = new Set();
  const src = `${textOf(html)} ${[...String(html || '').matchAll(/(?:tel:|wa\.me\/|phone=)([^"'&\s<>]+)/gi)].map((m) => ` ${m[1]} `).join(' ')}`;
  for (const m of src.matchAll(/(?:\+?7|8)[\s()\-–‑‒—.]*\d(?:[\s()\-–‑‒—.]*\d){9}(?!\d)/g)) out.add(digits(m[0]).slice(-10));
  return out;
}

// Имя сайта: у обычного адреса это часть перед зоной (в «kazan.site.ru» город не имя), у бесплатных площадок поддомен
const siteName = (host) => {
  const p = String(host || '').replace(/^www\./, '').split('.');
  const shared = /(^|\.)(clients\.site|business\.site|tilda\.ws|vercel\.app|wixsite\.com|nethouse\.ru|ucoz\.(ru|net)|narod\.ru|tb\.ru|(spb|msk|com|org|net)\.ru)$/i.test(host);
  return nameKey((shared ? p.slice(0, -2) : p.slice(-2, -1)).join(' '));
};
// по таким словам сайт не узнать: они есть у сотен заведений
const COMMON_WORDS = 'город салон студия красота красоты мебель ремонт массаж массажа маникюр маникюра педикюра ногти ногтевая окна двери потолки натяжные квартир кухни центр мастер мастерская сервис автосервис барбершоп дизайн интерьер интерьера груминг кофейня любимый beauty studio salon master service barbershop massage nails brows lashes coffee house center'.split(' ');
const COMMON = new Set(COMMON_WORDS.map((w) => nameKey(w)));
/** Адрес сайта похож на название: tsatsagroom.ru и «Цацагрум» */
export function hostLikeName(host, name) {
  const h = siteName(host);
  const both = (w) => [nameKey(w), nameKey(String(w).replace(/ц/gi, 'ts'))]; // «ц» в адресах пишут и как c, и как ts
  // Bbeauty и beauty после упрощения одинаковы, поэтому редкое написание сверяем как есть
  const raw = plain(name).replace(/\s+/g, '');
  if (/^[a-z0-9]{6,}$/.test(raw) && !COMMON_WORDS.includes(raw) && String(host || '').toLowerCase().includes(raw)) return true;
  const words = [...both(name || ''), ...String(name || '').split(/[\s,«»"().-]+/).filter((w) => !topicsOf(w).size).flatMap(both).filter((w) => w.length >= 5 && !COMMON.has(w))].filter((w) => w.length >= 4 && !COMMON.has(w));
  return !!h && words.some((w) => h.includes(w) || (h.length >= 5 && w.includes(h)));
}

// Чем занимается: по названию и рубрикам у нас, по заголовку у страницы
const TOPICS = [
  ['food', /столов(ая|ой)|кафе(?![а-я])|кофейн|ресторан|пекарн|булочн|пицц|суши|шаурм|бургер|кондитер|кулинар|доставка еды|(?<![a-z])(cafe|coffee|pizza|restaurant)/],
  ['beauty', /красот|барбер|barber|парикмахер|стриж|волос|маникюр|педикюр|ногт|ногот|nail|ресниц|бров|lash|brow|массаж|massag|(?<![а-я])спа(?![а-я])|(?<![a-z])spa(?![a-z])|тату|tattoo|пирсинг|косметолог|эпиляц|макияж|перманент|загар|солярий|(?<![а-я])бан[яиь](?![а-я])|саун|beauty|(?<![a-z])hair/],
  ['home', /ремонт (квартир|помещен|дом|ванн|под ключ)|потол|мебел|кухн|(?<![а-я])(окна|окон|двер)|строител|отделк|отделоч|интерьер|ландшафт|дизайн-проект/],
  ['auto', /автосервис|шиномонтаж|детейлинг|автомойк|автозапчаст|ремонт авто/],
  ['sport', /фитнес|тренаж[её]рн|(?<![а-я])йог|пилатес|растяжк|единоборств|кроссфит|fitness|yoga/],
  ['other', /транспортн|логистик|грузоперевоз|недвижим|жиль[яё]|металлоконструк|юрист|юридич|бухгалтер|гостиниц|(?<![а-я])отел|хостел|автошкол|стоматолог|ветеринар|турагент|типограф/],
];
const topicsOf = (text) => { const t = plain(text); return new Set(TOPICS.filter(([, re]) => re.test(t)).map(([k]) => k)); };
const shares = (a, b) => [...a].some((x) => b.has(x));
const FILLER = new Set('про для или the and spb спб студия салон центр мастер дом house home room lab bar new'.split(' ').map((w) => nameKey(w)));
/** В заголовке страницы стоит название заведения или его приметное слово */
function nameInHead(head, lead) {
  const key = nameKey(lead.name);
  if (key.length >= 4 && !COMMON.has(key) && nameKey(head).includes(key)) return true;
  const words = (t) => plain(t).split(/[^а-яa-z0-9]+/).filter((w) => w.length >= 3);
  const town = new Set(words(lead.city).map((w) => nameKey(w)));
  const inHead = new Set(words(head).map((w) => nameKey(w)));
  return words(lead.name).some((w) => { const k = nameKey(w); return k.length >= 3 && !COMMON.has(k) && !FILLER.has(k) && !town.has(k) && !topicsOf(w).size && inHead.has(k); });
}
const ROAD = '(?:ул\\.?|улица|проспект|просп\\.?|пр-т|пер\\.?|переулок|наб\\.?|набережная|шоссе|бульвар|б-р|проезд|площадь|линия|аллея)';
const ANY_ADDRESS = new RegExp(`(?<![а-я])${ROAD}\\s+[а-я][а-я .-]{2,40}?,?\\s*(?:д\\.?|дом)?\\s*\\d+|[а-я-]{4,}\\s+${ROAD},?\\s*(?:д\\.?|дом)?\\s*\\d+`);

const AGGREGATOR = /агрегатор|каталог (организаций|компаний|фирм|салонов|мастеров|заведений)|рейтинг (фирм|компаний|организаций|салонов)|(от|из) \d+ (компани|производител|организаци|салонов|мастеров)/i;
const headOf = (html) => [...String(html || '').matchAll(/<(?:title|h1)[^>]*>([\s\S]*?)<\/(?:title|h1)>/gi)].map((m) => textOf(m[1])).join(' ');
const aboutUs = (lead) => [lead.name, ...(lead.rubrics || [])].join(' ');
/** На странице телефон заведения. Много разных номеров на чужом домене: это каталог, а не сайт заведения. */
function sharesPhone({ html, url }, lead) {
  const seen = phonesIn(html);
  const mine = (lead.contacts?.phones || []).map((p) => digits(p).slice(-10)).some((p) => p.length === 10 && seen.has(p));
  return mine && (hostLikeName(hostOf(url), lead.name) || (seen.size <= 6 && !AGGREGATOR.test(textOf(html))));
}
/** Это страница самого заведения? 'phone' | 'address' | ''. booking: страница записи, на ней названия и адреса часто нет */
export function matchPage({ html, url }, lead, { booking = false } = {}) {
  const own = hostLikeName(hostOf(url), lead.name);
  const text = plain(textOf(html));
  const head = headOf(html);
  const a = streetOf(lead.address, lead.city);
  const here = !!a && new RegExp(`${a.street.replace(/[^а-яa-z0-9]/g, '.')}[^0-9]{0,45}${a.house}(?!\\d)`).test(text);
  const about = topicsOf(head), ours = topicsOf(aboutUs(lead));
  if (sharesPhone({ html, url }, lead)) {
    const named = own || nameInHead(head, lead);
    // страница про другое дело (столовая у барбершопа): верим, только если сошлись и название, и адрес
    if (about.size && ours.size && !shares(about, ours)) return named && here ? 'phone' : '';
    if (named || here || booking) return 'phone';
    // ни названия, ни нашего адреса: берём, если занятие то же и другого адреса на странице нет
    return shares(about, ours) && !(a && ANY_ADDRESS.test(text)) ? 'phone' : '';
  }
  if (!here) return '';
  const key = nameKey(lead.name);
  return own || (key.length >= 4 && nameKey(head).includes(key)) ? 'address' : '';
}

// старые сайты бывают в windows-1251: иначе вместо названия и адреса каша
function decode(buf, type) {
  const cs = /charset=["']?([\w-]+)/i.exec(`${type || ''} ${buf.subarray(0, 3000).toString('latin1')}`)?.[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(buf); } catch { return buf.toString('utf8'); }
}
export async function load(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': UA, 'accept-language': 'ru-RU,ru;q=0.9', accept: 'text/html,*/*;q=0.8' } });
    if (!res.ok || !/html|text/i.test(res.headers.get('content-type') || 'text/html')) return null;
    return { html: decode(Buffer.from(await res.arrayBuffer()), res.headers.get('content-type')).slice(0, 1_500_000), url: res.url || url };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const contactLinks = ({ html, url }) => {
  const out = [];
  for (const m of String(html).matchAll(/href=["']([^"'#]+)["'][^>]*>([^<]{0,40})/gi)) {
    if (!/contact|kontakt|контакт|adres|адрес|filial|филиал/i.test(m[1] + ' ' + m[2])) continue;
    try {
      const u = new URL(m[1], url);
      if (/^https?:$/.test(u.protocol) && u.hostname === new URL(url).hostname && u.href !== url && !out.includes(u.href)) out.push(u.href);
    } catch {}
    if (out.length >= 2) break;
  }
  return out;
};

const isSiteHost = (h) => h.includes('.') && !isNotSite('http://' + h) && !NOT_OWN_SITE.test(h) && !CATALOG.test(h) && !OUR_DEMO.test(h);
export const isFreePage = (h) => /(^|\.)(clients\.site|business\.site)$/i.test(h);

/**
 * Из ссылок выдачи выбирает сайт заведения и его онлайн-запись. fetchPage подменяется в тестах.
 * Настоящий сайт важнее бесплатной страницы Яндекса (clients.site): её берём, только если другого нет.
 */
export async function pickSite(urls, lead, { fetchPage = load, signal } = {}) {
  let site = '', by = '', booking = null, doubt = '';
  const hosts = new Set();
  const list = [];
  for (const u of urls || []) {
    const h = hostOf(u).toLowerCase();
    if (!h) continue;
    const bk = !booking && bookingOfLinks([u]);
    if (bk) {
      if (list.filter((x) => x.bk).length < 3) list.push({ u, h, bk });
    } else if (isSiteHost(h) && !hosts.has(h) && !lead.webSearch?.banned?.includes(h)) {
      hosts.add(h);
      list.push({ u, h });
    }
  }
  // сначала похожие на название, бесплатные страницы Яндекса после них
  const rank = (x) => (x.bk ? 3 : isFreePage(x.h) ? 2 : hostLikeName(x.h, lead.name) ? 0 : 1);
  list.sort((a, b) => rank(a) - rank(b));
  const sites = list.filter((y) => !y.bk).slice(0, 10).map((x) => ({ ...x, root: new URL('/', x.u).href }));
  const pages = await Promise.all(sites.map((x) => fetchPage(x.root)));
  for (const [i, x] of sites.entries()) {
    if (signal?.aborted) break;
    const { root } = x, page = pages[i];
    let ok = page && isSiteHost(hostOf(page.url).toLowerCase()) ? matchPage(page, lead) : '';
    // телефон только на странице контактов или филиала: верим, если сам адрес сайта похож на название
    if (!ok && hostLikeName(x.h, lead.name)) {
      for (const u of [...new Set([x.u, ...(page ? contactLinks(page) : [])])].filter((y) => y !== root).slice(0, 3)) {
        const p = await fetchPage(u);
        if (p && isSiteHost(hostOf(p.url).toLowerCase()) && (ok = matchPage(p, lead))) break;
      }
    }
    if (!ok) {
      // телефон его, а страница будто не о нём: сайтом не считаем, но и «сайта нет» уже не скажем (lib/send-check.js)
      if (page && !isFreePage(x.h) && sharesPhone(page, lead)) doubt ||= x.h;
      continue;
    }
    site = root.replace(/\/$/, '');
    by = ok;
    break;
  }
  for (const x of list.filter((y) => y.bk)) {
    if (booking || signal?.aborted) break;
    const p = await fetchPage(x.u);
    if (p && matchPage(p, lead, { booking: true })) booking = x.bk;
  }
  return { site, by, booking, ...(doubt && !site ? { doubt } : {}) };
}

const RESULTS = `(() => [...document.querySelectorAll('#search-result > li')].map((li) => {
  const a = li.querySelector('a.OrganicTitle-Link, .OrganicTitle a');
  return a ? a.href : '';
}).filter((u) => /^https?:/.test(u) && !/\\/\\/(yabs\\.|([a-z]+\\.)?yandex\\.|ya\\.ru)/.test(u)))()`;

export function queriesFor(lead) {
  const a = streetOf(lead.address, lead.city);
  const kind = (lead.rubrics || [])[0] || '';
  const ph = digits((lead.contacts?.phones || [])[0]).slice(-10);
  return [
    [lead.name, plain(lead.name).includes(plain(kind)) ? '' : kind, lead.city, a ? `${a.street} ${a.house}` : ''].filter(Boolean).join(' '),
    ph.length === 10 ? `+7 (${ph.slice(0, 3)}) ${ph.slice(3, 6)}-${ph.slice(6, 8)}-${ph.slice(8)}` : '',
  ].filter(Boolean);
}

/** Правило, по которому страница признана своей. 2: одного телефона мало. Меняется правило matchPage: поднять, и база перепроверится сама. */
export const SITE_RULE = 2;
/** Сайт в карточке нашли поиском по прежнему, слабому правилу: в сообщение его нельзя, пока не перепроверен. */
export function needsSiteRecheck(lead) {
  const w = lead?.webSearch;
  return !!w?.site && (w.rule || 1) < SITE_RULE && hostOf(w.site) === hostOf(sanitizeContacts(lead.contacts).website || '');
}
/** Сайт, который точно его: стоит в карточке на картах, вписан человеком или найден и проверен. Иначе ''. */
export const confirmedSite = (lead) => (needsSiteRecheck(lead) ? '' : sanitizeContacts(lead?.contacts).website || '');
/** Ещё раз открыть найденный сайт: 'ok' | 'wrong' (чужой) | 'unknown' (не открылся). */
export async function recheckFound(lead, { fetchPage = load } = {}) {
  const url = lead.webSearch.site, root = new URL('/', url).href;
  const page = await fetchPage(root);
  if (!page) return 'unknown';
  if (matchPage(page, lead)) return 'ok';
  // адрес сайта похож на название, а телефон когда-то нашёлся на внутренней странице: верим, если страница не про другое дело
  if (!hostLikeName(hostOf(url), lead.name)) return 'wrong';
  const about = topicsOf(headOf(page.html)), ours = topicsOf(aboutUs(lead));
  return about.size && ours.size && !shares(about, ours) ? 'wrong' : 'ok';
}
/** Что записать после перепроверки. Чужой сайт убираем и разрешаем поискать настоящий заново. */
export function recheckPatch(lead, verdict) {
  const w = lead.webSearch;
  if (verdict === 'ok') return { webSearch: { ...w, rule: SITE_RULE } };
  if (verdict !== 'wrong') return null;
  const contactSrc = { ...lead.contactSrc };
  delete contactSrc.website;
  return {
    contacts: sanitizeContacts({ ...lead.contacts, website: '' }), contactSrc, site: null, mobile: null,
    webSearch: { ...(w.banned ? { banned: w.banned } : {}), at: 0, site: '', by: '', wrong: [...new Set([...(w.wrong || []), hostOf(w.site)])] },
  };
}

/** Нужна ли проверка: сайта в карточке нет, а поиском ещё не смотрели. */
export function needsSiteSearch(lead, maxAge = 60 * 864e5) {
  if (!lead || ['demo', 'manual', 'import'].includes(lead.source) || lead.verification?.website === false) return false;
  return !sanitizeContacts(lead.contacts).website && !(lead.webSearch?.at && Date.now() - lead.webSearch.at < maxAge);
}

/**
 * Одна вкладка на всю серию проверок. quiet: на капче окно не показываем и сразу прекращаем.
 * find() отдаёт { site, by, booking } или бросает ошибку; после капчи, которую не прошли, blocked = true.
 */
export function createSiteFinder({ onStatus, signal, quiet = false } = {}) {
  let page = null;
  const me = {
    blocked: false,
    async results(query) {
      const { newPage, waitForHuman } = await browser();
      page ||= await newPage();
      await page.navigate(`https://yandex.ru/search/?text=${encodeURIComponent(query)}`, { timeout: 45000 });
      if (await page.evaluate(IS_CAPTCHA).catch(() => false)) {
        me.blocked = true;
        if (quiet) throw new Error('Яндекс просит подтвердить, что вы не робот');
        await waitForHuman(page, { isCaptchaExpr: IS_CAPTCHA, onStatus, signal, site: 'Яндекс', message: 'Проверяю, нет ли у заведений сайта в поиске. Яндекс просит подтвердить, что вы не робот: пройдите проверку в открывшемся окне' });
        me.blocked = false;
      }
      if (!(await page.waitFor(`!!document.querySelector('#search-result > li, .EmptySearchResults, .misspell__message')`, { timeout: 15000, signal }))) throw new Error('Поиск Яндекса не открылся');
      return (await page.evaluate(RESULTS)) || [];
    },
    async find(lead) {
      const known = availability(lead).online === true;
      const best = { site: '', by: '', booking: null };
      for (const q of queriesFor(lead)) {
        if (signal?.aborted || me.blocked) break;
        const r = await pickSite(await me.results(q), lead, { signal });
        await sleep(jitter(1200, 2600), signal);
        if (r.site && (!best.site || !isFreePage(hostOf(r.site)))) Object.assign(best, { site: r.site, by: r.by });
        if (r.doubt) best.doubt = r.doubt;
        if (!best.booking && !known) best.booking = r.booking;
        // второй запрос, по телефону, если своего сайта не нашлось: только бесплатная страница Яндекса или ничего
        if (best.site && !isFreePage(hostOf(best.site))) break;
      }
      return best;
    },
    async close() {
      const p = page;
      page = null;
      await p?.close().catch(() => {});
    },
  };
  return me;
}

/** Что записать в карточку по итогам поиска. */
export function sitePatch(lead, found) {
  const { banned } = lead.webSearch || {};
  const wrong = [...new Set([...(lead.webSearch?.wrong || []), found.site ? '' : found.doubt].filter(Boolean))];
  const patch = { webSearch: { at: Date.now(), site: found.site || '', by: found.by || '', rule: SITE_RULE, ...(wrong?.length ? { wrong } : {}), ...(banned?.length ? { banned } : {}) } };
  if (found.site) {
    patch.contacts = sanitizeContacts({ ...lead.contacts, website: found.site });
    Object.assign(patch, { site: null, mobile: null });
  }
  if (found.booking && !lead.booking) patch.booking = found.booking;
  return patch;
}
