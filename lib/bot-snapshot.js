// Копия карточки, с которой бот работает без компьютера. Считает её и программа (lib/tgbot.js),
// и сам бот на Vercel, когда правит карточку (lib/cloud/edge.js). Без базы и файлов.
import { botDraftPack } from './bot-draft-pack.js';
import { contactBlock, blockChannels } from './bot-contacts.js';
import { remindAt, OPEN_NOISE } from './bot-work.js';
import { verifiedDemoUrl } from './public-demo-record.js';
import { KIND_LABEL } from './taxonomy.js';
import { followupDue } from './followup.js';

const DAY = 864e5;
const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));

// срок «Пора написать»: заданный вручную из бота или обычный
export const botDue = (l, s) => remindAt(l, followupDue(l, s));
export const isHot = (l) => l.status !== 'deal' && l.status !== 'rejected' && (l.seenInquiry === false || (l.seenOpen === false && (l.demo?.opens > OPEN_NOISE || l.demo?.visits?.length)) || l.status === 'replied');

// Derived only from the delivery history that the existing sender already persists.
export function botSentMask(l) {
  let bits=0;
  for (const t of Array.isArray(l?.touches) ? l.touches : []) {
    if (t?.auto !== true || !Number.isFinite(t.at) || t.at <= 0 || typeof t.ch !== 'string') continue;
    const ch=t.ch.split('+');
    if (ch.some(x=>['tg','wa','max','vk'].includes(x))) bits |= 1;
    if (ch.includes('tg')) return 3;
  }
  return bits;
}

// сумма сделки живёт в deal.price (см. cleanDeal в server.js); у несостоявшихся там цена по умолчанию
export const dealSum = (l) => (l.status === 'deal' ? Number(l.deal?.price) || 0 : 0);

export function phones(l) {
  const c = l.contacts || {};
  return [...new Set([...(c.phones || []), l.phone].filter(Boolean))];
}
export function fmtPhone(p) {
  let d = String(p).replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d.length === 11 && d[0] === '7' ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}` : String(p);
}
export const tgUser = (v) => String(v || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
export const waNum = (v) => String(v || '').replace(/\D/g, '');

export const PRES = { nothing: 'Сайта нет', phone: 'Сайта нет, только телефон', socials: 'Сайта нет, только соцсети', site_dead: 'Сайт не открывается', site_bad: 'Плохой сайт', site_unchecked: 'Сайт не проверен', site_ok: 'Сайт нормальный', unknown: 'Контакты не получены' };

/** Копия карточки для бота в сборщике: li (строка списка, статистика, поиск) и lc (карточка). */
export function snapshot(l, s, now, includeDrafts = true) {
  const c = l.contacts || {};
  const inq = l.inquiries || [];
  const last = inq[inq.length - 1];
  const lf = (last && last.f) || {};
  const tt = (l.touches || []).map((t) => t.at).filter((t) => now - t < 14 * DAY);
  const due = botDue(l, s);
  const ph = phones(l).slice(0, 3).map(fmtPhone);
  const tgU = tgUser(c.telegram);
  const li = { n: cut(l.name || 'без названия', 80), s: l.status, c: cut(l.city || '', 40), u: l.updatedAt || 0 };
  if (l.createdAt) li.ca = l.createdAt;
  if (due) li.f = due;
  if (isHot(l)) li.h = 1;
  const verified=verifiedDemoUrl(l.demo);
  if (verified) li.d = 1;
  if (l.pinned) li.pi = 1;
  if (l.deal?.order?.startedAt || l.deal?.care?.on) li.or = 1; // есть заказ или обслуживание
  if (includeDrafts) li.au = botSentMask(l); // only two flags; never sync delivery logs or message contents here
  li.m = l.blocked || l.source === 'demo' || !(ph.length || c.telegram || c.whatsapp || c.vk || c.max) ? 0 : 1; // можно ли написать
  if (l.demo?.slug) li.sl = l.demo.slug;
  if (l.reply?.at) li.rp = [l.reply.at, l.reply.ch || '', cut(l.reply.text, 90)];
  if (l.demo?.opens) li.o = l.demo.opens;
  if (l.demo?.lastOpenAt) li.lo = l.demo.lastOpenAt;
  if (l.demo?.visits?.length && l.demo.clientOpenAt) li.cv = l.demo.clientOpenAt;
  const who = [lf.name, lf.phone].filter(Boolean).join(', ') || (last && last.text) || '';
  if (inq.length) { li.iq = inq.length; li.ia = last.at; if (who) li.il = cut(who, 80); }
  if (l.seenInquiry === false) li.ni = 1;
  if (tt.length) li.tt = tt;
  if (dealSum(l)) li.sum = dealSum(l);
  const q = [ph.join(' '), tgU, c.vk, c.email, c.website, l.address].filter(Boolean).join(' ');
  if (q) li.q = cut(q, 300);
  const lc = { n: li.n, s: l.status, c: li.c, u: li.u };
  const kind = KIND_LABEL?.[l.kind];
  if (kind) lc.k = kind;
  if (l.address) lc.a = cut(l.address, 140);
  if (l.rating) lc.r = l.rating;
  if (l.reviews) lc.rv = l.reviews;
  const pres = PRES[l.presence] || (c.website ? 'Есть сайт' : '');
  if (pres) lc.pr = pres;
  if (c.website) lc.w = cut(c.website, 120);
  if (ph.length) lc.p = ph;
  if (tgU) lc.tg = tgU;
  if (c.whatsapp) lc.wa = waNum(c.whatsapp);
  if (c.vk) lc.vk = cut(c.vk, 80);
  if (c.email) lc.em = cut(c.email, 80);
  if ((l.touches || []).length) { lc.t = l.touches.length; lc.lt = l.touches[l.touches.length - 1].at; }
  // история для бота: когда, куда и каким текстом писали, и что ответили
  if ((l.touches || []).length) lc.hs = l.touches.slice(-8).reverse().map((t) => [t.at, t.ch || t.via || '', t.variant || '']);
  if (l.reply?.at) lc.rp = [l.reply.at, l.reply.ch || '', cut(l.reply.text, 1000)];
  if (l.remind?.at) lc.rm = [l.remind.at, l.remind.set || 0];
  if (l.lastVariant) lc.lv = l.lastVariant;
  if (l.pinned) lc.pi = 1;
  if (l.demo?.slug) lc.sl = l.demo.slug;
  if (l.demo?.slug && l.demo.shotHub) lc.sh = 1; // снимок демо уже лежит в сборщике
  if (l.demo?.lastOpenAt) lc.lo = l.demo.lastOpenAt;
  if (due) lc.f = due;
  if (verified) lc.du = lc.d = verified;
  else if (l.demo?.slug) lc.ds = 1;
  if (l.demo?.opens) lc.o = l.demo.opens;
  if (inq.length) { lc.iq = inq.length; lc.ia = last.at; if (who) lc.il = cut(who, 80); lc.iqs = inq.slice(-3).reverse().map((q) => [q.at, cut(q.text || Object.values(q.f || {}).join(', '), 500)]); }
  if (li.sum) lc.sum = li.sum;
  if (l.notes) lc.no = cut(l.notes, 600);
  const y = l.links?.yandex || l.links?.dgis;
  if (y && /^https:\/\//.test(y)) lc.y = y;
  lc.ct = contactBlock(l);
  li.mg = blockChannels(lc.ct); // в какие мессенджеры можно написать: выбор в «Писать по очереди»
  if (includeDrafts) lc.dr=botDraftPack(l,s);
  return { id: l.id, li, lc };
}
