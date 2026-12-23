// Всё, что известно о заведении, для нейросети. Без базы и файлов: этим же пользуется бот на Vercel (lib/cloud).
import { STATUSES, KIND_LABEL } from './taxonomy.js';
import { problemsOf } from './pitch.js';
import { hostOf, PRESENCE_LABEL } from './analyze.js';
import { competitors } from './market.js';

export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s.name]));
export const PRESENCE = PRESENCE_LABEL;
const TOUCH = { first: 'первое сообщение', follow: 'повторное' };
export const day = (t) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/ г\.$/, '') : null);
export const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
export const clean = (o) => {
  // убираем пустое, чтобы не тратить токены
  if (Array.isArray(o)) { const a = o.map(clean).filter((v) => v !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const r = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined) r[k] = c; }
    return Object.keys(r).length ? r : undefined;
  }
  return o === null || o === '' || o === false || Number.isNaN(o) ? undefined : o;
};

const CONTACT_KEYS = ['phone', 'phones', 'website', 'whatsapp', 'telegram', 'instagram', 'vk', 'max', 'email'];
export function contactsOf(l) {
  const c = l.contacts || {};
  const out = {};
  for (const k of CONTACT_KEYS) {
    const v = c[k];
    if (Array.isArray(v) ? v.length : v) out[k] = Array.isArray(v) ? v.slice(0, 4).join(', ') : cut(v, 160);
  }
  return out;
}

// Тексты демо-сайта (без картинок и служебных полей), коротко
function demoTexts(cfg) {
  if (!cfg || typeof cfg !== 'object') return undefined;
  const out = [];
  const walk = (v, key, depth) => {
    if (out.join(' ').length > 2500 || depth > 5) return;
    if (typeof v === 'string') {
      if (/^(https?:|data:|#[0-9a-f]{3,8}$|\/)/i.test(v) || /photo|image|img|icon|color|font|palette|theme|style|url|href|id$/i.test(key || '')) return;
      if (v.trim().length > 2) out.push(cut(v, 200));
    } else if (Array.isArray(v)) v.slice(0, 20).forEach((x) => walk(x, key, depth + 1));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
  };
  walk(cfg, '', 0);
  return out.length ? cut(out.join(' | '), 2500) : undefined;
}

// Всё, что известно о заведении, для подробного разговора
export function leadFacts(l, decorate, all = []) {
  const d = decorate ? decorate(l) : l;
  let rivals = (l.rivals || []).slice(0, 4).map((r) => cut(`${r.name}${r.site ? ' (сайт ' + hostOf(r.site) + ')' : ''}${r.rating ? ' ★' + r.rating : ''}`, 120));
  if (!rivals.length) {
    try { rivals = competitors(l, { extra: all, limit: 4 }).map((r) => cut(`${r.name}${r.rating ? ' ★' + r.rating : ''}${r.dist ? ', ' + Math.round(r.dist) + ' м' : ''}${r.site ? ', сайт ' + hostOf(r.site) : ''}`, 120)); } catch { /* нет точки на карте */ }
  }
  return clean({
    id: l.id,
    название: l.name,
    тип: KIND_LABEL[l.kind] || l.kind,
    рубрики: (l.rubrics || []).slice(0, 8),
    город: l.city,
    адрес: l.address,
    рейтинг: l.rating,
    отзывов: l.reviews,
    сеть: l.chain ? (typeof l.chain === 'string' ? l.chain : 'да') : undefined,
    филиалов: l.branchCount > 1 ? l.branchCount : undefined,
    описание: cut(l.description, 600),
    часы: cut(l.hours, 200),
    особенности: (l.features || []).slice(0, 15).map((x) => cut(typeof x === 'string' ? x : x?.name || x?.title || JSON.stringify(x), 80)),
    услуги_и_цены: (l.goods || []).slice(0, 40).map((g) => cut(typeof g === 'string' ? g : [g.name || g.title, g.price].filter(Boolean).join(' — '), 100)),
    мастера: (l.staff || []).map((x) => [x.name, x.role].filter(Boolean).join(', ')),
    онлайн_запись: l.booking ? (l.booking.via && l.booking.via !== 'other' ? `есть (${l.booking.via})` : 'есть') : 'не нашли, но у заведения она может быть',
    контакты: contactsOf(l),
    что_в_интернете: PRESENCE[d.presence] || d.presence,
    сайт: l.site ? clean({ адрес: hostOf(l.contacts?.website || '') || undefined, состояние: l.site.status, проблемы: (l.site.issues || []).slice(0, 10).map((i) => cut(typeof i === 'string' ? i : i.t || i.text, 160)) }) : undefined,
    на_телефоне: l.mobile && typeof l.mobile === 'object' ? clean({ состояние: l.mobile.status, проблемы: (l.mobile.issues || []).slice(0, 8).map((i) => cut(`${i.t}${i.why ? ' (' + i.why + ')' : ''}`, 200)) }) : undefined,
    проблемы_для_сообщения: problemsOf(d).slice(0, 6).map((p) => `${p.what}; чем мешает: ${p.then}${p.fix ? '; решение: ' + p.fix : ''}`),
    слабые_места_из_отзывов: (l.weak || []).slice(0, 6).map((w) => cut(`${w.label || w.id}${w.count ? ` (${w.count} отзывов)` : ''}${w.quote ? `: «${w.quote}»` : ''}`, 220)),
    конкуренты_рядом: rivals,
    потенциал: d.potential,
    статус: STATUS[l.status] || l.status,
    статус_с: day(l.statusAt),
    в_базе_с: day(l.createdAt),
    заметки: cut(l.notes, 1500),
    касания: (l.touches || []).slice(-10).map((t) => cut(`${day(t.at) || ''}: ${TOUCH[t.kind] || t.kind || 'сообщение'}${t.variant ? ', подход ' + t.variant : ''}${t.via ? ', через ' + t.via : ''}`, 200)),
    напомнить: d.followupAt ? day(d.followupAt) : undefined,
    демо: l.demo ? clean({ сделано: day(l.demo.savedAt), опубликовано: l.demo.publishedUrl, тексты_сайта: demoTexts(l.demo.config) }) : undefined,
    открывали_демо: l.demo?.opens,
    заявки_с_демо: (l.inquiries || []).slice(-5).map((q) => cut(`${day(q.at) || ''} ${Object.values(q.f || {}).join(', ')} ${q.text || ''}`, 300)),
    сделка: l.deal ? clean({ цена: l.deal.price, предоплата_проц: l.deal.prepay, срок_дней: l.deal.days, абонплата: l.deal.support, оплачено: (l.deal.payments || []).reduce((a, p) => a + (p.amount || 0), 0) || undefined }) : undefined,
    в_чёрном_списке: l.blocked,
  });
}
