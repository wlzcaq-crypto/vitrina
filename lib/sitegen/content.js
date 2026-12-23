// Стартовая конфигурация сайта из данных лида: фото, товары и цены с карт, часы, контакты.
// Тексты нейтральные, правятся в конструкторе или через ИИ.
import { templateFor, ORDER } from './themes.js';
import { designFor } from './autodesign.js';
import { NICHE, niche, siteKind, KIND_NAMES, parseSchedule, parseHoursText, fmtPrice, fmtPhone, defaultSections, pairs, nicheSteps, daysOf, worksWithHair, FACE } from './defaults.js';

export { daysOf, parseSchedule, parseHoursText };

export function ctaLabel(kind) {
  return niche(kind).cta;
}

const clean = (v, n = 400) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  // длинное режем по слову и без висящего предлога: «на дом в удобное для в» хуже, чем короче
  const cut = t.slice(0, n + 1).replace(/\s+\S*$/, '').replace(/(?:\s+[а-яёa-z]{1,3})+$/i, '').replace(/[\s,;:(–-]+$/, '');
  return cut.length > n / 2 ? cut : t.slice(0, n).trim();
};
const isUrl = (u) => /^https?:\/\//i.test(String(u || ''));

function sourceLabel(src) {
  if (src === 'yandex') return 'Яндекс Картах';
  if (src === '2gis' || src === '2gis-web') return '2ГИС';
  return 'картах';
}

// Товары/услуги с карт -> строки прайса
export function goodsToServices(goods = []) {
  const out = [];
  const seen = new Set();
  for (const g of goods || []) {
    const name = clean(g?.name, 120);
    if (!name) continue;
    const key = name.toLowerCase() + '|' + (g.price ?? '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ cat: clean(g.category, 40), name, price: fmtPrice(g.price) || '', desc: clean(g.description, 160), photo: isUrl(g.photo) ? g.photo : '' });
    if (out.length >= 60) break;
  }
  return out;
}

// Цены заведения против типичных для ниши: -1 дешевле, 0 обычно, 1 дороже (для выбора стиля)
const pnum = (p) => Number(String(p ?? '').replace(/[\s\u00a0]/g, '').match(/\d+/)?.[0] || 0);
const median = (a) => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
export function priceLevel(goods, kind) {
  const own = median((goods || []).map((g) => pnum(g.price)).filter((n) => n > 0));
  const base = median(niche(kind).services.map((x) => pnum(x.price)).filter((n) => n > 0));
  if (!own || !base) return 0;
  const r = own / base;
  return r >= 1.35 ? 1 : r <= 0.7 ? -1 : 0;
}

// «Барбершоп {name}» → «Барбершоп «Борода и Ножницы»», но «Кафе Огород», а не «Кафе «Кафе Огород»»
function fillName(str, name = '') {
  const m = /^(.*?)\s*\{name\}/.exec(str);
  if (!m || !m[1]) return str.replace('{name}', name);
  const low = name.toLowerCase();
  const own = m[1].toLowerCase().split(/[\s-]+/).some((w) => w.length > 3 && low.includes(w.slice(0, 5)));
  if (own) return str.replace(m[0], name);
  return str.replace('{name}', /[«"„“]/.test(name) ? name : `«${name}»`);
}

export function buildConfig(lead, settings = {}) {
  const kind0 = siteKind(lead);
  const design = designFor({ ...lead, kind: kind0 }, priceLevel(lead.goods, kind0));
  // автоподбор поставил соседний шаблон (кондитерская в «кафе» → «Печь»): тексты и прайс по умолчанию тоже от него
  const kind = design.layout !== kind0 && design.layout !== 'relief' && NICHE[design.layout] ? design.layout : kind0;
  const fromMaps = goodsToServices(lead.goods);
  const k = kind === 'beauty' && !worksWithHair(fromMaps, lead.name) ? { ...niche(kind), ...FACE } : niche(kind);
  const c = lead.contacts || {};
  const inCity = lead.city ? `, ${lead.city}` : '';
  const fill = (str) => fillName(str, lead.name).replace('{inCity}', inCity);

  const hours = parseSchedule(lead.schedule) || parseHoursText(lead.hours) || [{ d: 'Ежедневно', t: k.hours }];
  const services = fromMaps.length ? fromMaps : k.services.map((x) => ({ ...x, price: '', photo: '' }));
  const photos = [...new Set((lead.photos || []).filter(isUrl))].slice(0, 12);

  const desc = clean(lead.description, 600);
  const about = desc ? [desc, fill(k.about[1])] : k.about.map(fill);

  const features = pairs(k.features);
  if (lead.rating && lead.reviews)
    features.push({ t: `Рейтинг ${String(lead.rating).replace('.', ',')}`, d: `По ${lead.reviews} отзывам на ${sourceLabel(lead.source)}` });

  const point = lead.point && Number.isFinite(+lead.point.lat) && Number.isFinite(+lead.point.lon) ? { lat: +lead.point.lat, lon: +lead.point.lon } : null;
  const mapQuery = [lead.city, lead.address, lead.name].filter(Boolean).join(', ');

  return {
    v: 2,
    kind,
    kindLabel: KIND_NAMES[kind],
    name: lead.name,
    city: lead.city || '',
    address: lead.address || '',
    point,
    phone: c.phones?.[0] ? fmtPhone(c.phones[0]) : '',
    phones: (c.phones || []).slice(0, 3).map(fmtPhone),
    email: c.email || '',
    cta: k.cta,
    tagline: k.tagline,
    sub: k.sub,
    about,
    features,
    services,
    staff: (lead.staff || []).filter((x) => x && x.name).slice(0, 12),
    // настоящие отзывы с карт, отобранные при загрузке карточки (quotes.js)
    quotes: (lead.quotes || []).slice(0, 12),
    steps: nicheSteps(kind),
    marquee: k.marquee,
    amenities: (lead.features || []).map((x) => clean(x, 40)).filter(Boolean).slice(0, 10),
    hours,
    photos,
    rating: Number(lead.rating) || 0,
    reviews: Number(lead.reviews) || 0,
    reviewsUrl: lead.links?.yandex || lead.links?.dgis || '',
    yandexUrl: lead.links?.yandex || '',
    dgisUrl: lead.links?.dgis || '',
    mapUrl: lead.links?.yandex || (mapQuery ? `https://yandex.ru/maps/?text=${encodeURIComponent(mapQuery)}` : ''),
    sourceLabel: sourceLabel(lead.source),
    socials: { telegram: c.telegram || '', whatsapp: c.whatsapp || '', vk: c.vk || '', max: c.max || '', instagram: c.instagram || '' },
    theme: design,
    sections: defaultSections(design.layout),
    order: null,
    meta: {
      ribbon: settings.showRibbon !== false,
      author: settings.senderName || '',
      authorContact: settings.senderContact || '',
      goodsFromMaps: fromMaps.length > 0,
      photosFromMaps: photos.length > 0,
    },
  };
}

export { ORDER };
