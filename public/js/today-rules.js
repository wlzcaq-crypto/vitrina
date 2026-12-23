// Правила экрана «Сегодня»: почему заведение попало в список дел и что с ним сделать.
// Без DOM и без сети: одни и те же правила читают программа и сервер (lib/duty.js, lib/hub.js).
// Дело появляется только из записанного события (ответ, заявка, отметка, дата), случайного отбора здесь нет.

import { orderTodos } from './order-math.js';
import { occasionOf, BAD_THEMES } from './scout-rules.js';

const MIN = 60e3, HOUR = 36e5, DAY = 864e5;

// Первые открытия демо приходят сами: сайт только что выложен и его проверяют автоматы, а не клиент.
export const AUTO_OPENS = 3;
export const PUBLISH_QUIET = 15 * MIN;
const OPEN_WAIT = 3 * HOUR; // даём человеку время ответить самому
const OPEN_FRESH = 7 * DAY;
const SILENT_FRESH = 30 * DAY;
const START_WAIT = DAY;
const HOT_OPENS = 2; // столько раз клиент открывал демо: это уже не случайный взгляд
const HOT_FRESH = 14 * DAY;

export const KINDS = ['reply', 'hot', 'occasion', 'call', 'write', 'start'];

const last = (a) => (a && a.length ? a[a.length - 1] : null);
export const firstTouchAt = (l) => l.touches?.[0]?.at || 0;
export const lastTouchAt = (l) => last(l.touches)?.at || 0;

/** Открытие похоже на клиента: не из первых, не сразу после публикации и уже после первого сообщения. n: какое это открытие по счёту. */
export function isClientOpen(l, at, n) {
  const first = firstTouchAt(l);
  if (!first || !at || n <= AUTO_OPENS || at <= first) return false;
  const pub = l.demo?.publishedAt || 0;
  return !(at >= pub && at - pub < PUBLISH_QUIET);
}
/** Когда клиент последний раз открывал демо. 0: не открывал или уверенности нет. */
export function clientOpenAt(l) {
  const d = l.demo || {};
  if (d.clientOpenAt) return d.clientOpenAt;
  return isClientOpen(l, d.lastOpenAt || 0, d.opens || 0) ? d.lastOpenAt : 0;
}

/** Сколько раз демо открывал клиент. Открытие и просмотр приходят об одном визите, поэтому берём большее, а не сумму. */
export function clientOpens(l) {
  const d = l.demo || {}, first = firstTouchAt(l);
  const seen = first ? (d.visits || []).filter((v) => v.at > first).length : 0;
  return Math.max(d.clientOpens ?? (clientOpenAt(l) ? 1 : 0), seen);
}
/** Горячий: несколько раз открывал демо или сам менял на нём сайт, а на сообщение не ответил. null: не горячий */
export function hotOf(l, now = Date.now()) {
  if (l?.status !== 'sent' || l.blocked || l.source === 'demo' || !l.touches?.length) return null;
  const at = clientOpenAt(l), first = firstTouchAt(l);
  if (!at || now - at < OPEN_WAIT || now - at > HOT_FRESH || at <= Math.max(lastTouchAt(l), l.duty?.calledAt || 0)) return null;
  const n = clientOpens(l);
  const edited = (l.demo.edits || []).some((e) => e.at > lastTouchAt(l) && !e.done && (e.e?.length || e.c || e.ph));
  if (n < HOT_OPENS && !edited) return null;
  return { at, n, edited, sec: (l.demo.visits || []).filter((v) => v.at > first).reduce((a, v) => a + (v.d || 0), 0) };
}

const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
export const daysBetween = (t, now) => Math.round((dayStart(now) - dayStart(t)) / DAY);
const plural = (n, a, b, c) => {
  const m = n % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c;
};
const days = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
const clock = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
/** «сегодня в 14:20», «вчера в 14:20», «3 дня назад» */
export function whenText(t, now) {
  const d = daysBetween(t, now);
  return d <= 0 ? `сегодня в ${clock(t)}` : d === 1 ? `вчера в ${clock(t)}` : `${days(d)} назад`;
}

const CH = { tg: 'Telegram', max: 'MAX', wa: 'WhatsApp', vk: 'VK' };
const hasPhone = (l) => !!l.contacts?.phones?.length;
const hasChat = (l) => ['telegram', 'whatsapp', 'max', 'vk'].some((k) => l.contacts?.[k]);

// ───────── правила ─────────
// Каждое: (лид, { s, now }) → null или { kind, at, why, ... }. Порядок важен: берётся первое подошедшее.
// at: от какого события считаем, по нему же сортируем.

function inquiry(l, { now }) {
  const q = last(l.inquiries);
  if (!q?.at || q.at <= Math.max(lastTouchAt(l), l.duty?.answeredAt || 0, l.duty?.calledAt || 0)) return null;
  const f = q.f || {};
  const quote = q.text || Object.values(f).filter(Boolean).join(', ');
  return { rule: 'inquiry', kind: 'reply', at: q.at, quote, hot: true,
    why: `${q.want ? 'Нажали «Хочу такой сайт»' : 'Оставили заявку на демо-сайте'} ${whenText(q.at, now)}${l.touches?.length ? '' : '. Вы этому заведению ещё не писали, проверьте, не ваша ли это проба'}` };
}

function replied(l, { now }) {
  if (l.status !== 'replied') return null;
  const at = Math.max(l.reply?.at || 0, l.statusAt || 0);
  const done = Math.max(l.duty?.answeredAt || 0, l.duty?.calledAt || 0, lastTouchAt(l));
  if (done && done >= at) return null;
  const ch = CH[l.reply?.ch];
  return { rule: 'replied', kind: 'reply', at, quote: l.reply?.text || '', hot: l.reply?.kind === 'yes',
    why: at ? `Ответили ${ch ? `в ${ch} ` : ''}${whenText(at, now)}, вашего ответа пока нет` : 'Стоит статус «Ответили», вашего ответа пока нет' };
}

function quietAfterAnswer(l, { s, now }) {
  if (l.status !== 'replied') return null;
  const at = Math.max(l.duty?.answeredAt || 0, l.duty?.calledAt || 0, lastTouchAt(l));
  const gap = Number(s.followupDays) || 3;
  if (!at || now - at < gap * DAY) return null;
  return { rule: 'quiet', kind: 'write', at, why: `Разговор начат, но последняя ваша отметка была ${whenText(at, now)}` };
}

const spent = (sec) => (sec < 60 ? `${sec} сек` : `${Math.round(sec / 60)} мин`);
function hot(l, { s, now }) {
  const h = hotOf(l, now);
  if (!h) return null;
  // напоминания кончились: ещё одно сообщение только надоест, остаётся звонок
  const call = hasPhone(l) && (l.touches.length > Number(s.followupMax ?? 2) || !hasChat(l));
  const did = [h.n > 1 ? `Открывали демо ${h.n} ${plural(h.n, 'раз', 'раза', 'раз')}` : '', h.edited ? `${h.n > 1 ? 'меняли' : 'Меняли'} сайт под себя` : ''].filter(Boolean).join(', ');
  return { rule: 'hot', kind: 'hot', at: h.at, hot: true, n: h.n, edited: h.edited, call,
    why: `${did}, ${h.n > 1 ? 'последний раз ' : ''}${whenText(h.at, now)}${h.sec ? `, всего смотрели ${spent(h.sec)}` : ''}. Не ответили` };
}

function openedDemo(l, { now }) {
  if (l.status !== 'sent') return null;
  const at = clientOpenAt(l);
  if (!at || now - at < OPEN_WAIT || now - at > OPEN_FRESH) return null;
  if (at <= Math.max(lastTouchAt(l), l.duty?.calledAt || 0)) return null;
  return { rule: 'opened', kind: hasPhone(l) ? 'call' : 'write', at, hot: true, why: `Демо открывали ${whenText(at, now)}, уже после вашего сообщения, но не ответили` };
}

function due(l, { now }) {
  if (l.status !== 'sent' || !l.followupAt || l.followupAt > now) return null;
  const n = l.touches?.length || 0;
  const why = `Писали ${whenText(lastTouchAt(l), now)}, ответа нет. ${n > 1 ? 'Последнее напоминание' : 'Первое напоминание'}`;
  // без мессенджера напоминание не отправить
  return { rule: 'due', kind: !hasChat(l) && hasPhone(l) ? 'call' : 'write', at: l.followupAt, why };
}

function silent(l, { s, now }) {
  const n = l.touches?.length || 0;
  if (l.status !== 'sent' || !n || n <= Number(s.followupMax ?? 2) || !hasPhone(l)) return null;
  const at = lastTouchAt(l);
  if ((l.duty?.calledAt || 0) >= at || now - at < (Number(s.followupDays) || 3) * DAY || now - at > SILENT_FRESH) return null;
  return { rule: 'silent', kind: 'call', at, why: `Писали ${n} ${plural(n, 'раз', 'раза', 'раз')}, последний раз ${whenText(at, now)}, ответа нет. Остался звонок` };
}

function started(l, { now }) {
  if (!['work', 'demo'].includes(l.status) || l.touches?.length) return null;
  const at = l.statusAt || 0;
  if (!at || now - at < START_WAIT || (l.duty?.calledAt || 0) >= at) return null;
  const what = l.status === 'demo' ? 'Демо готово' : 'Взяли в работу';
  return { rule: 'started', kind: 'start', at, call: !hasChat(l) && hasPhone(l),
    why: `${what} ${whenText(at, now)}, а сообщение не отправлено${!hasChat(l) ? (hasPhone(l) ? '. Мессенджера нет, есть телефон' : '. Контактов для связи нет, поищите их в карточке') : ''}` };
}

const STARS = (n) => `${n} ${plural(n, 'звезда', 'звезды', 'звёзд')}`;
/** Нашло наблюдение за картами (lib/scout.js): свежая жалоба или заведение недавно открылось. */
function occasion(l, { now }) {
  const o = occasionOf(l, now);
  if (!o || !['new', 'work', 'demo'].includes(l.status) || (l.duty?.calledAt || 0) >= o.at) return null;
  const call = !hasChat(l) && hasPhone(l);
  if (o.kind === 'bad')
    return { rule: 'bad', kind: 'occasion', at: o.at, hot: true, call, quote: o.bad.quote, why: `Свежий отзыв ${o.bad.src === 'yandex' ? 'на Яндекс Картах' : 'в 2ГИС'}, ${STARS(o.bad.rating)}, ${daysBetween(o.bad.date, now) <= 0 ? 'сегодня' : daysBetween(o.bad.date, now) === 1 ? 'вчера' : days(daysBetween(o.bad.date, now)) + ' назад'}: ${BAD_THEMES[o.bad.theme]}` };
  return { rule: 'new', kind: 'occasion', at: o.at, call, why: `Новое заведение: появилось в 2ГИС ${new Date(o.fresh.openedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, сайта нет` };
}

export const RULES = [inquiry, replied, hot, openedDemo, due, silent, quietAfterAnswer, occasion, started];

const PLAN_WHY = {
  noanswer: (t, now) => `Звонили ${whenText(t, now)}, трубку не взяли`,
  think: (t, now) => `Звонили ${whenText(t, now)}, обещали подумать`,
};

const untilText = (t, now) => (daysBetween(t, now) <= 0 ? 'сегодня' : new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }));

/** Отложенное: отметка этого экрана или напоминание из карточки в боте (lead.remind), что поставлено позже. */
export function planOf(l) {
  const p = l.duty?.plan;
  const m = l.remind;
  const done = Math.max(lastTouchAt(l), l.duty?.answeredAt || 0, l.duty?.calledAt || 0);
  if (m?.at && (m.set || 0) > done && (m.set || 0) > (p?.setAt || 0)) return { at: m.at, setAt: m.set, kind: 'write', why: 'later' };
  return p?.at ? p : null;
}

/** Дело по заведению на сейчас или null. */
export function taskOf(l, s = {}, now = Date.now()) {
  if (!l || l.blocked || l.source === 'demo' || ['rejected', 'deal'].includes(l.status)) return null;
  const ctx = { s, now };
  let base = null;
  for (const r of RULES) if ((base = r(l, ctx))) break;
  // заказ уже идёт: его шаги показывает группа «Заказы», здесь остаётся только новый ответ или заявка клиента
  const started = l.deal?.order?.startedAt;
  if (started && !(base?.rule === 'inquiry' || (base?.rule === 'replied' && (l.reply?.at || 0) > started))) return null;
  const p = planOf(l);
  if (p) {
    // клиент написал уже после того, как дело отложили: показываем сразу
    const fresh = base?.kind === 'reply' && base.at > (p.setAt || 0);
    if (!fresh) {
      if (p.at > now) return null;
      // после назначенной даты уже написали: договорённость выполнена
      if (lastTouchAt(l) <= (p.setAt || 0)) {
        const own = PLAN_WHY[p.why];
        if (own) base = { rule: 'plan', kind: 'call', at: p.at, why: own(l.duty.calledAt || p.setAt, now) };
        else if (base) base = { ...base, why: `${base.why}. Вы откладывали до ${untilText(p.at, now)}` };
        else base = { rule: 'plan', kind: KINDS.includes(p.kind) ? p.kind : 'write', at: p.at, why: `Вы просили напомнить ${untilText(p.at, now)}` };
      }
    }
  }
  return base ? { id: l.id, ...base } : null;
}

const byAge = (a, b) => a.at - b.at;
const ORDER = {
  // сначала заявки и явный интерес, дальше кто дольше ждёт
  reply: (a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || byAge(a, b),
  // сначала кто менял сайт под себя, дальше кто открывал чаще и недавно
  hot: (a, b) => (b.edited ? 1 : 0) - (a.edited ? 1 : 0) || b.n - a.n || b.at - a.at,
  // сначала те, кто недавно смотрел демо
  call: (a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || (a.hot ? b.at - a.at : byAge(a, b)),
  write: byAge,
  // сначала жалобы, дальше самые свежие находки
  occasion: (a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || b.at - a.at,
  start: (a, b) => (b.potential || 0) - (a.potential || 0) || byAge(a, b),
};

/** Дела по заказам и обслуживанию (order-math.js): только то, что пора делать сегодня. */
function orderTasks(l, s, now) {
  if (l.source === 'demo') return [];
  return orderTodos(l, s, now).filter((t) => t.urgent || dayStart(t.at) <= dayStart(now)).map((t) => ({ id: l.id, rule: t.kind, kind: 'order', at: t.at, why: t.text, hot: t.kind === 'down' }));
}

/** Все дела: { order, reply, hot, occasion, call, write, start, urgent, next }. next: ближайшая дата, когда появится ещё что-то. */
export function buildToday(leads, s = {}, now = Date.now()) {
  const out = { order: [], reply: [], hot: [], occasion: [], call: [], write: [], start: [], urgent: 0, next: 0 };
  for (const l of leads) {
    out.order.push(...orderTasks(l, s, now));
    const t = taskOf(l, s, now);
    if (t) { out[t.kind].push({ ...t, potential: l.potential || 0 }); continue; }
    if (l.blocked || l.source === 'demo' || ['rejected', 'deal'].includes(l.status)) continue;
    const plan = planOf(l);
    const at = plan?.at > now ? plan.at : l.followupAt > now ? l.followupAt : 0;
    if (at && (!out.next || at < out.next)) out.next = at;
  }
  for (const k of KINDS) out[k].sort((a, b) => ORDER[k](a, b) || (a.id < b.id ? -1 : 1));
  out.order.sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || byAge(a, b) || (a.id < b.id ? -1 : 1));
  out.urgent = out.order.length + out.reply.length + out.hot.length + out.call.length + out.write.length + out.occasion.filter((x) => x.hot).length; // новички подождут, жалоба остывает
  return out;
}

/** Сколько дел закрыто сегодня: сообщения, отправленные вами (не авторассылкой), ответы и звонки */
export function doneToday(leads, now = Date.now()) {
  const from = dayStart(now);
  let n = 0;
  for (const l of leads) {
    for (const x of l.touches || []) if (x.at >= from && !x.auto) n++;
    for (const x of l.duty?.log || []) if (x.at >= from && !['later', 'written'].includes(x.act)) n++;
  }
  return n;
}
