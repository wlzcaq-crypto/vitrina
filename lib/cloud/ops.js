// Правки из бота, сделанные без компьютера, в виде операций. Один и тот же код применяет их дважды:
// бот на Vercel к своей копии (чтобы сразу показать результат) и программа к настоящей базе.
// У операции «изменить поле» есть прежнее значение: если в программе уже стоит другое, правку не навязываем.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { AI_PROVIDERS, aiConfig, hasAi } from '../aiprov.js';
import { STATUSES } from '../taxonomy.js';
import { STEP_KEYS, defaultItems } from '../../public/js/order-math.js';
import { DEFAULT_PRICELIST } from '../pricelist.js';

export const pack = (v) => deflateRawSync(Buffer.from(JSON.stringify(v))).toString('base64');
export const unpack = (s) => JSON.parse(inflateRawSync(Buffer.from(String(s), 'base64')).toString('utf8'));

const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '') || String(a ?? '') === String(b ?? '');
const BAD = new Set(['__proto__', 'constructor', 'prototype']);

export function getPath(o, p) {
  return String(p).split('.').reduce((x, k) => (x == null || BAD.has(k) || !Object.hasOwn(Object(x), k) ? undefined : x[k]), o);
}
/** Копия объекта с новым значением по пути. Исходный объект не меняется. */
export function setPath(o, p, v) {
  const [k, ...rest] = String(p).split('.');
  if (BAD.has(k)) throw new Error('Недопустимое поле');
  const base = Array.isArray(o) ? [...o] : { ...(o || {}) };
  base[k] = rest.length ? setPath(base[k] ?? (/^\d+$/.test(rest[0]) ? [] : {}), rest.join('.'), v) : v;
  return base;
}

// что вообще можно поменять у заведения
const LEAD_PATH = /^(name|city|address|hours|description|contacts\.(phones|telegram|whatsapp|vk|max|email|instagram|website)|deal\.(price|prepay|days|support|client\.(name|inn|ogrn|person|basis|address|email|phone)))$/;
const pays = (d) => (Array.isArray(d.payments) ? d.payments : []);
const statusTo = (l, status, at) => (l.status === status ? {} : { status, statusAt: at });

/** Одна операция над карточкой. Возвращает { patch } или { skip: причина }. */
export function leadOp(l, op, at = Date.now()) {
  const d = l.deal || {};
  const deal = (x) => ({ patch: { deal: { ...d, ...x } } });
  switch (op.k) {
    case 'set': {
      if (!LEAD_PATH.test(op.p)) return { skip: 'такое поле из бота не меняется' };
      const cur = getPath(l, op.p);
      if (same(cur, op.v)) return { patch: {} };
      if (!same(cur, op.was)) return { skip: 'в программе уже стоит другое значение', cur };
      const root = op.p.split('.')[0];
      const patch = { [root]: setPath(l, op.p, op.v)[root] };
      if (root === 'contacts') patch.contactsKnown = true;
      if (op.p === 'contacts.website') Object.assign(patch, { site: null, mobile: null });
      return { patch };
    }
    case 'pay': {
      if (!(op.amount > 0) || pays(d).some((p) => p.id === op.id)) return { patch: {} };
      const out = deal({ payments: [...pays(d), { id: op.id, at: op.at || at, amount: op.amount, kind: op.kind || 'other', note: 'из бота' }] });
      // как в программе: первая оплата переводит заведение в «Сделку»
      if (op.kind !== 'support') Object.assign(out.patch, statusTo(l, 'deal', at));
      return out;
    }
    case 'unpay': return deal({ payments: pays(d).filter((p) => p.id !== op.id) });
    case 'order': return d.order?.startedAt ? { patch: {} } : {
      patch: { deal: { ...d, order: { startedAt: at, items: defaultItems(l).map((x) => (x.id === 'client' && d.client?.name && d.client?.inn ? { ...x, state: 'got', at } : x)) } }, ...(['replied', 'deal'].includes(l.status) ? {} : statusTo(l, 'replied', at)) },
    };
    case 'step': return d.order && STEP_KEYS.includes(op.key) ? deal({ order: { ...d.order, [op.key]: op.on ? at : 0 } }) : { skip: 'заказ ещё не начат' };
    case 'item': return d.order ? deal({ order: { ...d.order, items: (d.order.items || []).map((x) => (x.id === op.id ? { ...x, state: op.state || '', at } : x)) } }) : { skip: 'заказ ещё не начат' };
    case 'inv': return (d.invoices || []).some((x) => x.no === op.no) ? { patch: {} } : deal({ invoices: [...(d.invoices || []), { no: op.no, at, part: op.part, amount: op.amount }] });
    // договор уже выписан в программе: номер не меняем
    case 'contract': return d.contractNo ? { patch: {} } : deal({ contractNo: op.no, contractAt: at });
    case 'care': return deal({ care: op.on ? { ...(d.care || {}), on: true, from: d.care?.from || at, since: d.care?.since || at } : { ...(d.care || {}), on: false } });
    case 'reply': {
      if ((l.reply?.at || 0) > at) return { skip: 'в программе уже есть ответ новее' };
      const reply = { at, ch: op.ch || l.reply?.ch || '', text: op.text };
      const items = [...(l.chat?.items || []), { side: 'in', text: op.text }].slice(-15);
      return { patch: { reply, firstReply: l.firstReply || reply, chat: { ch: reply.ch, at, items }, ...(['replied', 'deal', 'rejected'].includes(l.status) ? {} : statusTo(l, 'replied', at)) } };
    }
    case 'answered': return { patch: { duty: { ...(l.duty || {}), answeredAt: Math.max(at, l.duty?.answeredAt || 0) }, chat: { ...(l.chat || { ch: l.reply?.ch || '' }), at, items: [...(l.chat?.items || []), { side: 'out', text: op.text }].slice(-15) } } };
    case 'demo': {
      if ((l.demo?.savedAt || 0) > at) return { skip: 'в программе уже есть демо новее' };
      const demo = { ...(l.demo || {}), config: unpack(op.z), slug: op.slug, savedAt: at, shotAt: null, shotHub: null, videoAt: null, videoInfo: null, videoDeskAt: null, videoDeskInfo: null, promoAt: null, promoInfo: null };
      if (op.url) Object.assign(demo, { publishedUrl: op.url, publishedAt: at, project: op.project || '', beacon: true, publicLink: op.proof || null });
      return { patch: { demo, ...(['new', 'work'].includes(l.status) ? statusTo(l, 'demo', at) : {}) } };
    }
    default: return { skip: 'неизвестная правка' };
  }
}

/** Все операции по порядку. Возвращает { lead, patch, skipped }. */
export function leadOps(lead, ops, at = Date.now()) {
  let l = lead;
  const patch = {}, skipped = [];
  for (const op of ops || []) {
    const r = leadOp(l, op, at);
    if (r.skip) skipped.push({ op, why: r.skip });
    else { Object.assign(patch, r.patch); l = { ...l, ...r.patch }; }
  }
  return { lead: l, patch, skipped };
}

/** Правка из очереди «pend» целиком: и старые виды (статус, «написал», заметка…), и операции. null: карточку удалили. */
export function replay(l, x) {
  const at = x.at || Date.now();
  if (x.del) return null;
  l = { ...l, updatedAt: Math.max(l.updatedAt || 0, at) };
  const tt = () => l.touches || [];
  if (x.touch) {
    l.touches = [...tt(), { at, kind: tt().length ? 'follow' : 'first', variant: String(x.variant || l.lastVariant || 'demo') }];
    if (['new', 'work', 'demo'].includes(l.status)) Object.assign(l, statusTo(l, 'sent', at));
  }
  if (x.untouch) l.touches = tt().slice(0, -1);
  if (x.status && STATUSES.some((s) => s.id === x.status)) {
    Object.assign(l, statusTo(l, x.status, at));
    if (x.status === 'sent' && !tt().length) l.touches = [{ at, kind: 'first', variant: l.lastVariant || '' }];
  }
  if (typeof x.notes === 'string') l.notes = x.notes;
  if ('pinned' in x) l.pinned = x.pinned ? at : 0;
  if ('remind' in x) l.remind = x.remind ? { at: Number(x.remind), set: at } : null;
  if (x.sum) l.deal = { ...(l.deal || {}), price: Number(x.sum) || 0 };
  if (x.keep && l.demo) l.demo = { ...l.demo, keep: at, warned: null };
  if (x.ops) l = leadOps(l, x.ops, at).lead;
  return l;
}

// ───────── настройки ─────────
const priced = (s) => (s.pricelist ? s : { ...s, pricelist: structuredClone(DEFAULT_PRICELIST) });
/** Правка настройки: { p, was, v, row? }. Возвращает { s } или { skip }. row: название строки прайса, чтобы не попасть в чужую. */
export function settingOp(s, op) {
  if (!SETTING_PATH.test(op.p)) return { skip: 'такая настройка из бота не меняется' };
  const from = op.p.startsWith('pricelist.') ? priced(s) : s;
  if (op.row && getPath(from, op.p.replace(/\.[^.]+$/, '.name')) !== op.row) return { skip: 'строки прайса в программе уже другие' };
  const cur = getPath(from, op.p);
  if (same(cur, op.v)) return { s };
  if (!same(cur, op.was)) return { skip: 'в программе уже стоит другое значение' };
  return { s: setPath(from, op.p, op.v) };
}
export const SETTING_PATH = /^(senderName|senderContact|bizName|bizInn|bizStatus|bizCity|bizBank|pay\.bank\.(recipient|account|bank|bik|corr)|pay\.transfers|priceFrom|priceSupport|prepayPercent|devDays|pricelist\.(services|plans|edits|extras)\.\d+\.price|pricelist\.(editsFree|terms|badge)|shortMsg|linkFirst|caseWork|caseUrl|showRibbon|wantButton|demoTour|autoPublish|demoExpire|demoExpireDays|followupDays|followupMax|defaultCity|minRating|minReviews|tgDigestHour|tgNotify\.(search|opens|inquiries|replies|digest|update|captcha|care|guard|outreach|scout))$/;

// Что из настроек уходит в базу бота. Ключей и токенов здесь нет и быть не должно: они лежат в переменных Vercel.
const SHARED = ['senderName', 'senderContact', 'bizName', 'bizInn', 'bizStatus', 'bizCity', 'bizBank', 'pay', 'priceFrom', 'priceSupport', 'prepayPercent', 'devDays', 'pricelist', 'shortMsg', 'msgTone', 'linkFirst', 'caseWork', 'caseUrl', 'showRibbon', 'wantButton', 'demoTour', 'autoPublish', 'demoExpire', 'demoExpireDays', 'followupDays', 'followupMax', 'defaultCity', 'minRating', 'minReviews', 'tgDigestHour', 'tgNotify', 'aiProvider', 'aiModels', 'hubUrl'];
/** Ключи для переменных Vercel: токен для демо и выбранная нейросеть. Больше они никуда не попадают. */
export const cloudSecrets = (s) => {
  const c = aiConfig(s), out = {};
  if (s.ghToken) out.GH_TOKEN = String(s.ghToken); // раздача обновлений по ключу (lib/hubkeys.js), от «бота без компьютера» не зависит
  if (s.cloudKeys === false) return out;
  if (s.vercelToken) out.DEMO_TOKEN = String(s.vercelToken);
  if (hasAi(s)) out.AI_CONF = JSON.stringify({ aiProvider: c.id, aiModels: { [c.id]: c.model }, aiUrl: s.aiUrl || '', aiFormat: s.aiFormat || '', [AI_PROVIDERS.find((p) => p.id === c.id).keyField]: c.key });
  return out;
};
/** Что из настроек видит бот: без ключей. */
export const sharedSettings = (s) => Object.fromEntries(SHARED.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));

/** Карточка для копии бота: всё, кроме тяжёлого и служебного. */
export function sharedLead(l) {
  const { replyDraft, uptime, tgDrafts, queue, ...x } = l;
  if (tgDrafts) x.tgDrafts = tgDrafts;
  if (x.demo) {
    const { visits, acts, promoInfo, videoInfo, videoDeskInfo, ...demo } = x.demo;
    // свои картинки, вставленные в демо файлом, в базу бота не помещаются: такое демо обновляет только программа
    if (demo.config && JSON.stringify(demo.config).length > 300e3) { delete demo.config; demo.heavy = 1; }
    x.demo = demo;
  }
  return x;
}
