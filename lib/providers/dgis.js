// Официальный Places API 2ГИС. Документация: docs.2gis.com/ru/api/search/places
// Демо-ключ: page_size до 10, до 5 страниц, 1000 запросов на сервис, контакты (contact_groups) закрыты.
import { normalizeContacts, hoursFromSchedule } from '../analyze.js';
import { detectKind } from '../taxonomy.js';

const BASE = 'https://catalog.api.2gis.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, params, signal) {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { headers: { accept: 'application/json' }, signal: signal || AbortSignal.timeout(15000) });
  let json;
  try {
    json = await res.json();
  } catch {
    throw new Error(`2ГИС вернул не JSON (HTTP ${res.status})`);
  }
  const code = json?.meta?.code ?? res.status;
  if (code >= 400) {
    const msg = json?.meta?.error?.message || json?.meta?.error?.type || `ошибка ${code}`;
    const err = new Error(`2ГИС: ${msg}`);
    err.code = code;
    err.raw = json?.meta?.error;
    throw err;
  }
  return json.result || {};
}

export async function findRegion(key, city) {
  const r = await call('/2.0/region/search', { q: city, key, locale: 'ru_RU' });
  const it = (r.items || [])[0];
  if (!it) throw new Error(`2ГИС не нашёл город «${city}»`);
  return { id: it.id, name: it.name };
}

export async function ping(key) {
  if (!key) return { ok: false, message: 'Ключ 2ГИС не указан' };
  const r = await findRegion(key, 'Москва');
  return { ok: true, region: r.name, message: `Ключ работает, найден город ${r.name}` };
}

function toLead(it, { city, group, contactsKnown }) {
  const rubrics = (it.rubrics || []).map((r) => r.name);
  const firmId = String(it.id || '').split('_')[0];
  const name = it.name || it.full_name || '';
  const rev = it.reviews || {};
  return {
    source: '2gis',
    extId: it.id,
    name,
    kind: detectKind(rubrics, name),
    group,
    rubrics,
    city,
    address: [it.address_name, it.address_comment].filter(Boolean).join(', ') || it.full_name || '',
    point: it.point || null,
    rating: Number(rev.general_rating ?? rev.org_rating) || 0,
    reviews: Number(rev.general_review_count ?? rev.org_review_count) || 0,
    branchCount: Number(it.org?.branch_count) || 1,
    links: {
      dgis: firmId ? `https://2gis.ru/firm/${firmId}` : '',
      yandex: `https://yandex.ru/maps/?text=${encodeURIComponent(name + ' ' + (it.address_name || city))}`,
    },
    contacts: normalizeContacts(it.contact_groups),
    contactsKnown: contactsKnown && Array.isArray(it.contact_groups),
    schedule: it.schedule || null,
    hours: hoursFromSchedule(it.schedule),
    photos: [],
    goods: [],
    description: String(it.description || it.ads?.text || '').trim(),
    features: (it.attribute_groups || []).flatMap((g) => (g.attributes || []).map((a) => a.name)).filter(Boolean).slice(0, 12),
  };
}

// Повторный запрос одной организации: контакты (если тариф позволяет), часы, атрибуты
export async function fetchDetails(lead, { key } = {}) {
  if (!key || !lead.extId) return {};
  const fields = 'items.contact_groups,items.schedule,items.attribute_groups,items.description';
  let r;
  try {
    r = await call('/3.0/items/byid', { id: lead.extId, key, locale: 'ru_RU', fields });
  } catch {
    r = await call('/3.0/items/byid', { id: lead.extId, key, locale: 'ru_RU', fields: 'items.schedule,items.attribute_groups' });
  }
  const it = (r.items || [])[0];
  if (!it) return {};
  const out = {};
  if (it.contact_groups) out.contacts = normalizeContacts(it.contact_groups);
  const hours = hoursFromSchedule(it.schedule);
  if (hours) out.hours = hours;
  const features = (it.attribute_groups || []).flatMap((g) => (g.attributes || []).map((a) => a.name)).filter(Boolean);
  if (features.length) out.features = features.slice(0, 12);
  if (it.description) out.description = String(it.description);
  return out;
}

// Генератор страниц результатов. Если у ключа нет прав на contact_groups, повторяем без них.
export async function* search({ key, tier, city, query, group, maxItems, state, signal }) {
  state ||= { regions: {} };
  const region = state.regions[city] || (state.regions[city] = await findRegion(key, city));
  const pageSize = tier === 'full' ? 50 : 10;
  const maxPages = tier === 'full' ? Math.ceil(maxItems / 50) : 5;
  for (let page = 1; page <= maxPages; page++) {
    if (signal?.aborted) return;
    const baseFields = 'items.point,items.address,items.rubrics,items.reviews,items.org,items.name_ex,items.schedule';
    const params = {
      q: query,
      region_id: region.id,
      type: 'branch',
      page,
      page_size: pageSize,
      key,
      locale: 'ru_RU',
      sort: 'rating',
    };
    let result;
    let contactsKnown = state.contacts !== false;
    try {
      result = await call('/3.0/items', { ...params, fields: contactsKnown ? baseFields + ',items.contact_groups' : baseFields });
    } catch (e) {
      const mentions = /contact|field|permission|forbidden|доступ|поле/i.test(`${e.message} ${JSON.stringify(e.raw || '')}`);
      if (contactsKnown && (e.code === 403 || e.code === 400 || mentions)) {
        state.contacts = false;
        contactsKnown = false;
        result = await call('/3.0/items', { ...params, fields: baseFields });
      } else if (e.code === 404 || /not found|ничего не найдено/i.test(e.message)) {
        return;
      } else throw e;
    }
    const items = result.items || [];
    if (!items.length) return;
    // Если поле вернулось пустым у всех, значит прав на контакты нет
    if (contactsKnown && items.every((i) => !i.contact_groups)) {
      state.contacts = false;
      contactsKnown = false;
    }
    for (const it of items) yield toLead(it, { city, group, contactsKnown });
    if (items.length < pageSize) return;
    await sleep(250);
  }
}
