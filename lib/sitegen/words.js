// Правки сайта обычными словами: список изменений от нейросети («сделай фон темнее, поменяй телефон»).
// Здесь только правила: что можно менять, как это назвать человеку и как применить к данным сайта.
// Работает и в конструкторе (браузер), и на сервере. Сам запрос к нейросети: lib/sitewords.js.
import { normalizeConfig, sectionOrder, fmtPrice } from './defaults.js';
import { TEMPLATES, PALETTES, FONT_PAIRS, RADII, BUTTONS, SECTIONS, CALM_FONTS, MOODS, moodOf, isHex, resolveTheme, withTemplate } from './themes.js';

const SEC = SECTIONS.map((x) => x.id), SECRE = SEC.join('|');
export const SET_PATH = new RegExp(`^(name|tagline|sub|cta|phone|address|city|email|marquee|socials\\.(telegram|whatsapp|max|vk)|about\\.\\d{1,2}|hours\\.\\d{1,2}\\.[dt]|(features|steps)\\.\\d{1,2}\\.[td]|services\\.\\d{1,3}\\.(name|desc|price|cat)|staff\\.\\d{1,2}\\.(name|role)|titles\\.(${SECRE}))$`);
const ROW = /^(services|features|steps|hours|about|photos|staff|quotes)\.(\d{1,3})$/;
const ADD = { services: ['cat', 'name', 'price', 'desc'], features: ['t', 'd'], steps: ['t', 'd'], hours: ['d', 't'], about: null, photos: null };
const LIMIT = { name: 80, tagline: 160, sub: 400, about: 900, address: 160, phone: 60, cta: 40, hours: 60, features: 300, steps: 300, services: 240, titles: 80, socials: 200, email: 80, city: 60, marquee: 400, staff: 40 };
const NEED = new Set(['name', 'tagline', 'cta']); // пустыми их сайт всё равно заполнит своим текстом
const THEME = { palette: ['Палитра', PALETTES], font: ['Шрифт', FONT_PAIRS], radius: ['Скругления', RADII], button: ['Кнопки', BUTTONS], layout: ['Шаблон', TEMPLATES], mood: ['Стиль', MOODS] };
const LISTS = { services: 'Услуга', features: 'Преимущество', steps: 'Шаг', hours: 'Часы', about: 'О заведении', photos: 'Фото', staff: 'Мастер', quotes: 'Отзыв' };
const PLAIN = { name: 'Название', tagline: 'Заголовок', sub: 'Подзаголовок', cta: 'Главная кнопка', phone: 'Телефон', address: 'Адрес', city: 'Город', email: 'Почта', marquee: 'Бегущая строка', 'socials.telegram': 'Telegram', 'socials.whatsapp': 'WhatsApp', 'socials.max': 'MAX', 'socials.vk': 'ВКонтакте' };
const FIELD = { name: 'название', desc: 'описание', price: 'цена', cat: 'категория', role: 'роль' };

const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
const line = (v) => (Array.isArray(v) ? v.join(', ') : String(v ?? '')).replace(/\s+/g, ' ').trim();
const digits = (v) => String(v || '').replace(/\D/g, '');
const secName = (k) => SECTIONS.find((x) => x.id === k)?.name || k;
const own = (o, k) => Object.hasOwn(o, k);

function cleanText(path, v) {
  const k = path.split('.')[0];
  let s = line(v).slice(0, LIMIT[k] || 200);
  if (path === 'socials.telegram') s = s.replace(/^(https?:\/\/)?(t|telegram)\.me\//i, '').replace(/^@/, '');
  if (path === 'socials.whatsapp') s = digits(s);
  // длинное тире между словами выдаёт текст нейросети
  return ['hours', 'socials', 'phone', 'email'].includes(k) ? s : s.replace(/\s+[—–]\s+/g, ', ');
}

/** «от 1 800 ₽» и 10% дают «от 1 980 ₽». Числа не про деньги (30 мин, 1 м²) не трогаем. */
export function bumpPrice(price, { pct = 0, plus = 0 } = {}) {
  const calc = (n) => { if (!n) return n; const x = n * (1 + pct / 100) + plus, step = x >= 200 ? 10 : 1; return Math.max(1, Math.round(x / step) * step); };
  if (typeof price === 'number') return calc(price);
  const s = fmtPrice(price);
  if (/\d[.,]\d{1,2}(?!\d)/.test(s)) return price;
  return s.replace(/((?:\d[\d\s]*[–—-]\s*)?\d[\d\s]*)(?=\s*₽)/g, (m) => m.replace(/\d[\d\s]*\d|\d/g, (n) => calc(+digits(n)).toLocaleString('ru-RU').replace(/\s/g, ' ')));
}
const inCat = (x, cat) => !cat || line(x.cat).toLowerCase() === cat.toLowerCase();

/**
 * Ответ нейросети -> проверенный список. Всё непонятное, запрещённое и ничего не меняющее отбрасываем.
 * was запоминаем: если место на сайте успели поменять руками, такая правка не применится.
 */
export function cleanChanges(config, raw, asked = '') {
  const c = normalizeConfig(config), out = [], seen = new Set();
  const said = digits(asked), words = String(asked).toLowerCase();
  const push = (x, key) => { if (!seen.has(key)) { seen.add(key); out.push(x); } };
  for (const r of (Array.isArray(raw) ? raw : []).slice(0, 250)) {
    if (!r || typeof r !== 'object') continue;
    if (typeof r.set === 'string' && SET_PATH.test(r.set)) {
      const path = r.set, k = path.split('.'), to = cleanText(path, r.to), was = line(get(c, path));
      if (k.length > 1 && own(LISTS, k[0]) && c[k[0]][k[1]] == null) continue;
      if (to === was || (!to && (NEED.has(path) || /^(hours|services\.\d+\.name|staff\.\d+\.name|(features|steps)\.\d+\.t)/.test(path)))) continue;
      if (path.endsWith('.price') && fmtPrice(to) === fmtPrice(was)) continue;
      if (path === 'email' && to && !/^\S+@\S+\.\S+$/.test(to)) continue;
      if (/^socials\.(max|vk)$/.test(path) && to && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(to)) continue;
      const x = { set: path, to, was };
      // номер и адреса страниц нейросеть могла выдумать или ослышаться
      if (path === 'phone' && to && !said.includes(digits(to).slice(-10))) x.warn = 'Проверьте номер: в просьбе он записан иначе';
      if (/^(email|socials\.)/.test(path) && to && !(words.includes(to.toLowerCase()) || (said && said.includes(digits(to).slice(-10)) && digits(to).length > 9))) x.warn = 'Проверьте: в просьбе этого не было';
      push(x, 's:' + path);
    } else if (typeof r.add === 'string' && own(ADD, r.add)) {
      const f = ADD[r.add];
      if (!f) {
        const v = r.add === 'photos' ? line(r.item) : cleanText('about', r.item);
        if (!v || (r.add === 'photos' && (!/^https?:\/\/\S+$/i.test(v) || !String(asked).includes(v)))) continue;
        push({ add: r.add, item: v }, 'a:' + r.add + v);
      } else {
        const item = Object.fromEntries(f.map((k) => [k, cleanText(r.add, r.item?.[k])]));
        if (!item[r.add === 'services' ? 'name' : 't']) continue;
        push({ add: r.add, item: r.add === 'services' ? { ...item, photo: '' } : item }, 'a:' + r.add + JSON.stringify(item));
      }
    } else if (typeof r.del === 'string' && ROW.test(r.del) && get(c, r.del) != null) {
      push({ del: r.del, was: rowText(get(c, r.del)) }, 'd:' + r.del);
    } else if (typeof r.move === 'string' && Number.isInteger(r.to) && r.to >= 0 && r.to < 300) {
      if (SEC.includes(r.move)) { if (sectionOrder(c).indexOf(r.move) !== r.to) push({ move: r.move, to: r.to }, 'm:' + r.move); }
      else if (ROW.test(r.move) && get(c, r.move) != null && +r.move.split('.')[1] !== r.to) push({ move: r.move, to: r.to, was: rowText(get(c, r.move)) }, 'm:' + r.move);
    } else if (SEC.includes(r.show) && typeof r.on === 'boolean') {
      if ((c.sections[r.show] !== false) !== r.on) push({ show: r.show, on: r.on }, 'v:' + r.show);
    } else if (r.prices && typeof r.prices === 'object') {
      const num = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
      const p = { pct: num(r.prices.pct, -90, 300), plus: num(r.prices.plus, -1e6, 1e6), cat: line(r.prices.cat).slice(0, 80) };
      if (c.services.some((x) => inCat(x, p.cat) && fmtPrice(bumpPrice(x.price, p)) !== fmtPrice(x.price))) push({ prices: p }, 'p:' + p.cat);
    } else if (r.theme === 'bg' || r.theme === 'accent') {
      const to = String(r.to || '').toUpperCase(), now = resolveTheme(c.theme, c.kind).pal[r.theme === 'bg' ? 'bg' : 'accent'];
      if (isHex(to) && to !== now.toUpperCase()) push({ theme: r.theme, to, was: now }, 't:' + r.theme);
    } else if (typeof r.theme === 'string' && own(THEME, r.theme)) {
      const calm = moodOf(c.theme) === 'calm', T = resolveTheme(c.theme, c.kind);
      const it = THEME[r.theme][1].find((x) => x.id === r.to), was = { palette: T.pal.id, font: T.font.id, layout: T.tpl.id, radius: c.theme.radius || T.tpl.radius, button: T.button, mood: T.mood }[r.theme];
      if (!it || (it.id === was && !(r.theme === 'palette' && (c.theme.bg || c.theme.accent)))) continue;
      if (r.theme === 'palette' && !!it.calm !== calm) continue;
      if (r.theme === 'font' && (calm ? !CALM_FONTS.has(it.id) : it.calm)) continue;
      push({ theme: r.theme, to: it.id, was }, 't:' + r.theme);
    }
  }
  return out;
}
const rowText = (x) => (typeof x === 'string' ? line(x) : line(x?.name || (x?.d && /\d/.test(x?.t || '') && x.d.length < 14 ? `${x.d} ${x.t}` : x?.t) || x?.text));

/** Применяет выбранные правки к копии данных. Номера строк всегда по исходному сайту, поэтому порядок правок не важен. */
export function applyChanges(config, changes) {
  const base = normalizeConfig(config), c = normalizeConfig(structuredClone(base)), skipped = [];
  const rows = Object.fromEntries(Object.keys(LISTS).map((k) => [k, c[k].map((v) => ({ v }))]));
  const src = Object.fromEntries(Object.keys(LISTS).map((k) => [k, [...rows[k]]]));
  const rank = (x) => (x.theme === 'mood' ? 0 : x.theme === 'layout' ? 1 : x.theme === 'palette' ? 2 : x.prices ? 3 : x.set ? 4 : x.del ? 5 : x.add ? 6 : x.show ? 7 : 8);
  const list = changes.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i);
  let order = null;
  for (const { x, i } of list) {
    const path = x.set || x.del || (x.move && ROW.test(x.move) ? x.move : '');
    if (path && x.was != null && (x.set ? line(get(base, path)) : rowText(get(base, path))) !== x.was) { skipped.push(i); continue; }
    if (x.set) {
      const k = x.set.split('.'), to = x.set === 'marquee' ? x.to.split(',').map((v) => v.trim()).filter(Boolean) : x.to;
      if (own(rows, k[0])) { const r = src[k[0]][k[1]]; r.v = k.length === 2 ? to : { ...r.v, [k[2]]: to }; }
      else if (k.length === 2) c[k[0]] = { ...c[k[0]], [k[1]]: to };
      else c[k[0]] = to;
      if (x.set === 'phone' && Array.isArray(c.phones) && c.phones.length) c.phones = [to, ...c.phones.slice(1)].filter(Boolean);
    } else if (x.del) {
      const [k, n] = x.del.split('.'), at = rows[k].indexOf(src[k][n]);
      if (k === 'photos' && c.theme.heroImage === src[k][n].v) c.theme.heroImage = '';
      if (at >= 0) rows[k].splice(at, 1);
    } else if (x.add) {
      const near = x.add === 'services' && x.item.cat ? rows.services.map((r) => inCat(r.v, x.item.cat)).lastIndexOf(true) + 1 : 0;
      rows[x.add].splice(near || rows[x.add].length, 0, { v: x.item });
    } else if (x.prices) {
      for (const r of rows.services) if (inCat(r.v, x.prices.cat)) r.v = { ...r.v, price: bumpPrice(r.v.price, x.prices) };
    } else if (x.show) c.sections[x.show] = x.on;
    else if (x.move && SEC.includes(x.move)) {
      order ||= sectionOrder(c);
      order.splice(order.indexOf(x.move), 1);
      order.splice(x.to, 0, x.move);
    } else if (x.move) {
      const [k, n] = x.move.split('.'), at = rows[k].indexOf(src[k][n]);
      if (at < 0) { skipped.push(i); continue; }
      rows[k].splice(x.to, 0, rows[k].splice(at, 1)[0]);
      if (k === 'photos' && !x.to) c.theme.heroImage = '';
    } else if (x.theme === 'layout') { c.theme = withTemplate(c.theme, x.to, c.kind); c.order = null; }
    else if (x.theme === 'mood') c.theme = { ...withTemplate({ ...c.theme, mood: x.to }, c.theme.layout, c.kind), accent: '' };
    else if (x.theme === 'palette') Object.assign(c.theme, { palette: x.to, accent: '', bg: '' });
    else if (x.theme) c.theme[x.theme] = x.to;
  }
  for (const k of Object.keys(rows)) c[k] = rows[k].map((r) => r.v);
  c.about = c.about.filter((v) => line(v));
  // убрали все строки: иначе сайт подставит примеры для ниши
  if (!c.hours.length) c.hours = base.hours;
  for (const k of ['features', 'steps']) if (base[k].length && !c[k].length) c.sections[k] = false;
  if (order) c.order = order;
  return { config: normalizeConfig(c), skipped };
}

const sign = (n) => (n > 0 ? '+' : '−') + Math.abs(n).toLocaleString('ru-RU').replace(/\s/g, ' ');
/** Правка человеческими словами: { t: что, was, to, sec: к какому блоку прокрутить, color } */
export function describeChange(config, x) {
  const c = normalizeConfig(config);
  if (x.set) {
    const k = x.set.split('.'), price = k[2] === 'price', show = (v) => (price ? fmtPrice(v) : v);
    let t = PLAIN[x.set];
    if (k[0] === 'titles') t = `Заголовок блока «${secName(k[1])}»`;
    else if (k[0] === 'services' || k[0] === 'staff') t = `${rowText(c[k[0]][k[1]]) || LISTS[k[0]]}: ${k[2] === 'name' && k[0] === 'staff' ? 'имя' : FIELD[k[2]]}`;
    else if (k[0] === 'hours') t = `Часы${c.hours[k[1]]?.d ? ', ' + c.hours[k[1]].d : ''}`;
    else if (!t) t = LISTS[k[0]];
    const sec = { services: 'services', about: 'about', features: 'features', steps: 'steps', marquee: 'marquee', titles: k[1], staff: 'about', name: '', tagline: '', sub: '', cta: '' }[k[0]] ?? 'contacts';
    return { t, was: show(x.was), to: show(x.to), sec };
  }
  const list = x.add || (x.del || (x.move && ROW.test(x.move) ? x.move : '')).split('.')[0];
  const sec = { photos: 'gallery', hours: 'contacts', staff: 'about', quotes: 'rating' }[list] || list;
  const num = (p) => (p.startsWith('photos.') ? `№ ${+p.split('.')[1] + 1}` : x.was);
  if (x.add) return { t: `${LISTS[x.add]}: добавить`, to: typeof x.item === 'string' ? x.item : [x.item.name || x.item.d && x.add === 'hours' ? x.item.name || x.item.d : x.item.t, x.add === 'hours' ? x.item.t : x.add === 'services' ? fmtPrice(x.item.price) : x.item.d, x.item.desc].filter(Boolean).join(', '), sec };
  if (x.del) return { t: `${LISTS[list]}: убрать`, was: num(x.del), to: '', sec };
  if (x.prices) {
    const all = c.services.filter((s) => inCat(s, x.prices.cat)), hit = all.filter((s) => fmtPrice(bumpPrice(s.price, x.prices)) !== fmtPrice(s.price)), s = hit[0];
    return { t: `Цены${x.prices.cat ? ` «${x.prices.cat}»` : ''}: ${[x.prices.pct && sign(x.prices.pct) + '%', x.prices.plus && sign(x.prices.plus) + ' ₽'].filter(Boolean).join(' и ')}, позиций ${hit.length}`, was: s && `${s.name}: ${fmtPrice(s.price)}`, to: s && fmtPrice(bumpPrice(s.price, x.prices)), sec: 'services' };
  }
  if (x.show) return { t: `Блок «${secName(x.show)}»`, was: x.on ? 'скрыт' : 'на сайте', to: x.on ? 'показать' : 'скрыть', sec: x.on ? x.show : '' };
  if (x.move && SEC.includes(x.move)) return { t: `Блок «${secName(x.move)}»: переставить`, to: `${x.to + 1}-й по счёту`, sec: x.move };
  if (x.move) return { t: `${LISTS[list]}: переставить`, was: num(x.move), to: list === 'photos' && !x.to ? 'на первый экран' : `${x.to + 1}-е место`, sec: list === 'photos' && !x.to ? '' : sec };
  if (x.theme === 'bg' || x.theme === 'accent') return { t: x.theme === 'bg' ? 'Цвет фона' : 'Цвет кнопок и акцентов', was: x.was, to: x.to, color: true, sec: '' };
  const name = (id) => THEME[x.theme][1].find((v) => v.id === id)?.name || id;
  return { t: THEME[x.theme][0], was: name(x.was), to: name(x.to), sec: '' };
}
