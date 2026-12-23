// Общее состояние приложения и мелкая шина событий.
import { api, toast } from './util.js';

export const state = {
  leads: new Map(),
  settings: null,
  terms: null, // { app, accepted, skip }: согласие с условиями (terms.js)
  groups: [],
  statuses: [],
  kinds: {},
  providers: [],
  siteFilters: [],
  session: [], // id лидов текущего поиска
  enriching: new Set(), // id лидов, для которых сейчас ищем контакты и товары
  prefs: load('vitrina.prefs', {
    cities: ['Москва'],
    provider: '', // пусто: источник из настроек
    siteFilter: 'none',
    noBooking: [], needMessenger: false,
    groups: ['beauty'],
    queries: ['барбершоп', 'маникюр'],
    limit: 50,
    minRating: 4.2,
    minReviews: 10,
    excludeChains: true,
    target: 0, // сколько заведений найти всего, 0 = без предела
    checkSites: true,
    mode: 'cards',
    scope: 'session',
    sort: 'potential',
    crmMode: 'board',
    crmSort: 'potential',
  }),
};
// старые значения источника из прошлых версий
if (state.prefs.provider === 'auto') state.prefs.provider = '';

function load(k, d) {
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') };
  } catch {
    return d;
  }
}
export const savePrefs = () => {
  try {
    localStorage.setItem('vitrina.prefs', JSON.stringify(state.prefs));
  } catch {}
};

const subs = {};
export const on = (ev, fn) => ((subs[ev] ||= []).push(fn), fn);
export const emit = (ev, ...a) => (subs[ev] || []).forEach((f) => f(...a));

export async function boot() {
  const s = await api('/api/state');
  state.settings = s.settings;
  state.terms = s.terms || null;
  state.groups = s.groups;
  state.statuses = s.statuses;
  state.kinds = s.kinds;
  state.providers = s.providers || [];
  state.siteFilters = s.siteFilters || [];
  state.leads = new Map(s.leads.map((l) => [l.id, l]));
  state.blacklist = s.blacklist || 0;
  state.recovered = s.recovered || null;
}

// Кому пора написать ещё раз
export const isDue = (l) => !!(l.followupAt && l.followupAt <= Date.now());
export async function blockMany(ids, { remove: rm = false, reason = '' } = {}) {
  const out = await api('/api/blacklist', { body: { ids, remove: rm, reason } });
  if (rm) removeMany(out.removed || []);
  else {
    for (const l of out.leads || []) state.leads.set(l.id, l);
    emit('leads');
  }
  state.blacklist = out.total;
  return out.blocked;
}

// Источник поиска: выбранный в поиске или по умолчанию из настроек
export const currentProvider = () => state.prefs.provider || state.settings?.provider || 'yandex';
export const providerInfo = (id) => {
  if (id === 'both') {
    const ya = state.providers.find((p) => p.id === 'yandex'), dg = state.providers.find((p) => p.id === '2gis-web');
    return { id: 'both', name: 'Яндекс Карты + 2ГИС', hint: 'Ссылки на обе карты, ручной ввод', available: !!(ya?.available && dg?.available) };
  }
  return state.providers.find((p) => p.id === id) || { id, name: id, available: false };
};
// Какие источники опрашивать для выбранного варианта
export const providersOf = (id) => (id === 'both' ? ['yandex', '2gis-web'] : [id]);

export function upsert(lead) {
  if (lead.enrichReport) {
    lead = { ...lead };
    delete lead.enrichReport;
  }
  state.leads.set(lead.id, lead);
  emit('lead', lead);
}
export function remove(id) {
  state.leads.delete(id);
  state.session = state.session.filter((x) => x !== id);
  emit('leads');
}
export function removeMany(ids) {
  const set = new Set(ids);
  for (const id of set) state.leads.delete(id);
  state.session = state.session.filter((x) => !set.has(x));
  emit('leads');
}

export async function patch(id, body) {
  const lead = await api(`/api/leads/${id}`, { method: 'PATCH', body });
  upsert(lead);
  return lead;
}

// Массовые действия
export async function bulkDelete(selector) {
  const out = await api('/api/leads/bulk-delete', { body: selector });
  removeMany(out.ids || []);
  return out.deleted;
}
export async function bulkStatus(ids, status) {
  const out = await api('/api/leads/bulk-status', { body: { ids, status } });
  for (const l of out.leads) state.leads.set(l.id, l);
  emit('leads');
  return out.updated;
}

// Найти контакты, товары и фото: карточка на картах + сайт/таплинк заведения
export async function enrichLead(id) {
  if (state.enriching.has(id)) return;
  const before = state.leads.get(id);
  if (!before) return;
  state.enriching.add(id);
  emit('lead', before);
  try {
    const out = await api(`/api/leads/${id}/enrich`, { method: 'POST', body: {} });
    const rep = out.enrichReport || {};
    state.enriching.delete(id);
    upsert(out);
    if (rep.found?.length) toast(`Нашлось: ${rep.found.join(', ')}`);
    else if (rep.details === 'missing' && rep.messengers === 'missing') toast('Поиск контактов пока недоступен: модули карт и сайтов не установлены', 'err');
    else if (rep.details === 'error') toast(`Карты не ответили: ${rep.message}`, 'err');
    else toast('Ничего нового не нашлось');
    return out;
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    if (state.enriching.delete(id)) {
      const l = state.leads.get(id);
      if (l) emit('lead', l);
    }
  }
}

export const PRES_LABEL = {
  nothing: 'Сайта нет',
  phone: 'Сайта нет',
  socials: 'Только соцсети',
  site_dead: 'Сайт не открывается',
  site_bad: 'Плохой сайт',
  site_unchecked: 'Сайт не проверен',
  site_ok: 'Сайт нормальный',
  unknown: 'Контакты не получены',
};
export const NEED = ['nothing', 'phone', 'socials', 'site_dead', 'site_bad'];

// Каналы связи: ключ в contacts, подпись, иконка
export const CHANNELS = [
  ['telegram', 'Telegram', 'tg'],
  ['whatsapp', 'WhatsApp', 'wa'],
  ['max', 'MAX', 'max'],
  ['vk', 'VK', 'vk'],
  ['instagram', 'Instagram', 'ig'],
  ['phones', 'Телефон', 'phone'],
  ['email', 'Почта', 'mail'],
  ['website', 'Сайт', 'globe'],
];
export const hasMessenger = (l) => !!(l.contacts && (l.contacts.telegram || l.contacts.whatsapp || l.contacts.max || l.contacts.vk));
