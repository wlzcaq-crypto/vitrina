// Стартовая конфигурация сайта из данных лида: фото, товары и цены с карт, часы, контакты.
// Тексты нейтральные, правятся в конструкторе или через ИИ.
import { templateFor, ORDER } from './themes.js';
import { NICHE, niche, KIND_NAMES, parseSchedule, parseHoursText, fmtPrice, fmtPhone, defaultSections, pairs, nicheSteps, daysOf } from './defaults.js';

export { daysOf, parseSchedule, parseHoursText };

export function ctaLabel(kind) {
  return niche(kind).cta;
}

const clean = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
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
    const name = clean(g?.name, 80);
    if (!name) continue;
    const key = name.toLowerCase() + '|' + (g.price ?? '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ cat: clean(g.category, 40), name, price: fmtPrice(g.price) || '', desc: clean(g.description, 120), photo: isUrl(g.photo) ? g.photo : '' });
    if (out.length >= 60) break;
  }
  return out;
}

export function buildConfig(lead, settings = {}) {
  const kind = NICHE[lead.kind] ? lead.kind : 'generic';
  const k = niche(kind);
  const tpl = templateFor(kind);
  const c = lead.contacts || {};
  const inCity = lead.city ? ` в городе ${lead.city}` : '';
  const fill = (str) => str.replace('{name}', lead.name).replace('{inCity}', inCity);

  const hours = parseSchedule(lead.schedule) || parseHoursText(lead.hours) || [{ d: 'Ежедневно', t: k.hours }];
  const fromMaps = goodsToServices(lead.goods);
  const services = fromMaps.length ? fromMaps : k.services.map((x) => ({ ...x, photo: '' }));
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
    steps: nicheSteps(kind),
    marquee: k.marquee,
    amenities: (lead.features || []).map((x) => clean(x, 40)).filter(Boolean).slice(0, 10),
    hours,
    photos,
    rating: Number(lead.rating) || 0,
    reviews: Number(lead.reviews) || 0,
    reviewsUrl: lead.links?.yandex || lead.links?.dgis || '',
    mapUrl: lead.links?.yandex || (mapQuery ? `https://yandex.ru/maps/?text=${encodeURIComponent(mapQuery)}` : ''),
    sourceLabel: sourceLabel(lead.source),
    socials: { telegram: c.telegram || '', whatsapp: c.whatsapp || '', vk: c.vk || '', max: c.max || '', instagram: c.instagram || '' },
    theme: { layout: tpl.id, palette: tpl.palette, font: tpl.font, radius: tpl.radius, button: tpl.button, accent: '', heroImage: '' },
    sections: defaultSections(tpl.id),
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
