// Цель по продажам: сколько сообщений нужно в день и кому писать первым. Без интерфейса (tests/sales-goal.test.mjs).
import { tgPerson } from './client-file.js';
import { isReplied, isRefused, isTouched, channelsOf, CH_LABEL } from './reply-stats.js';

const DAY = 864e5;
// С чего начинаем, пока своих данных мало: 5 ответов на 100 сообщений и 1 продажа из 4 ответов. Это ориентир, не статистика.
// Вес ориентира: 100 сообщений и 8 ответов. Свои цифры накопятся и вытеснят его сами.
export const START = { sent: 100, replied: 5, closed: 8, won: 2 };
const RIPE = 3; // дней: раньше молчание ещё не значит «не ответили»
const STALE = 14; // дней: ответил и замолчал, продажи уже не ждём
const KEEP = 30; // вес общего среднего, когда смотрим на нишу и мессенджер отдельно

const firstAt = (l) => (l.touches || [])[0]?.at || l.statusAt || 0;
const repliedAt = (l) => (l.firstReply ?? l.reply)?.at || l.statusAt || 0;
export const wonAt = (l) => {
  const pays = (l.deal?.payments || []).map((p) => Number(p.at) || 0).filter(Boolean);
  return pays.length ? Math.min(...pays) : l.statusAt || 0;
};
const real = (l) => l.source !== 'demo';

/** Свои цифры: сколько сообщений и ответов уже можно учитывать */
export function funnelOf(leads, now = Date.now()) {
  const f = { sent: 0, replied: 0, refused: 0, won: 0, closed: 0, talking: 0, fresh: 0 };
  for (const l of leads) {
    if (!real(l) || !isTouched(l)) continue;
    const hit = isReplied(l);
    // свежие не считаем целиком, вместе с быстрыми ответами: иначе доля ответов вышла бы завышенной
    if (now - firstAt(l) < RIPE * DAY) f.fresh++;
    else { f.sent++; if (hit) f.replied++; }
    if (!hit) continue;
    if (isRefused(l)) { f.refused++; f.closed++; }
    else if (l.status === 'deal') { f.won++; f.closed++; }
    else if (now - Math.max(repliedAt(l), l.reply?.at || 0) > STALE * DAY) f.closed++;
    else f.talking++;
  }
  return f;
}

/** План под цель goal продаж за 30 дней. limit: сколько первых сообщений в день пропустят лимиты рассылки */
export function planGoal(leads, goal, { limit = 0, now = Date.now() } = {}) {
  const f = funnelOf(leads, now);
  const a = f.replied + START.replied, n = f.sent + START.sent;
  const w = f.won + START.won, c = f.closed + START.closed;
  const reply = a / n, close = w / c;
  // насколько цифра может гулять: 8 случаев из 10 внутри границ
  const k = Math.exp(1.28 * Math.sqrt((1 - reply) / a + (1 - close) / w));
  // те, кто уже отвечает, тоже могут купить: на столько меньше нужно новых
  const soon = Math.min(goal, f.talking * close);
  const msgs = (goal - soon) / (reply * close);
  const perDay = Math.ceil(msgs / 30);
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const own = f.sent >= 200 && f.closed >= 20;
  return {
    goal, funnel: f, reply, close, own,
    msgs: Math.ceil(msgs), low: Math.round(msgs / k), high: Math.round(msgs * k), perDay,
    today: leads.filter((l) => real(l) && (l.touches || [])[0]?.at >= +d0).length,
    done: leads.filter((l) => real(l) && l.status === 'deal' && wonAt(l) > now - 30 * DAY).length,
    limit, tooMuch: limit > 0 && perDay > limit,
    // столько продаж в месяц реально при нынешнем лимите
    reach: limit > 0 ? soon + limit * 30 * reply * close : 0,
  };
}

const mobile = (c) => (c?.phones || []).some((p) => /^79\d{9}$/.test(String(p).replace(/\D/g, '')));
/** Мессенджеры, в которые можно написать, по порядку рассылки */
export function reachable(l, order = ['max', 'tg', 'wa', 'vk']) {
  const c = l.contacts || {}, no = l.msgr?.res?.max?.status === 'no';
  const has = { tg: !!tgPerson(l), wa: !!c.whatsapp, vk: /vk\.(com|ru)\/[\w.]+/.test(c.vk || ''), max: /^\+?\d{10,13}$/.test(c.max || '') || (mobile(c) && !no) };
  return order.filter((k) => has[k]);
}

/** Кому писать первым. Ниша и мессенджер берутся по своим ответам, но пока их мало, почти не влияют: решает потенциал */
export function whoFirst(leads, { order, kinds = {}, now = Date.now() } = {}) {
  const by = { kind: new Map(), ch: new Map() };
  const all = { sent: 0, hit: 0 };
  const add = (m, key, hit) => { const g = m.get(key) || { sent: 0, hit: 0 }; g.sent++; if (hit) g.hit++; m.set(key, g); };
  // отказ за удачу не считаем: ниша, где дружно отказывают, вперёд выйти не должна
  const good = (l) => isReplied(l) && !isRefused(l);
  for (const l of leads) {
    if (!real(l) || !isTouched(l) || now - firstAt(l) < RIPE * DAY) continue;
    all.sent++; if (good(l)) all.hit++;
    add(by.kind, l.kind || 'generic', good(l));
    const { used, answered } = channelsOf(l);
    for (const ch of used) add(by.ch, ch, good(l) && ch === answered);
  }
  const base = (all.hit + START.replied) / (all.sent + START.sent);
  const lift = (g) => (g ? (g.hit + base * KEEP) / (g.sent + KEEP) / base : 1);
  const out = [];
  for (const l of leads) {
    if (!real(l) || l.blocked || (l.touches || []).length || !['new', 'work', 'demo'].includes(l.status || 'new')) continue;
    const ch = reachable(l, order)[0];
    if (!ch) continue;
    const gk = by.kind.get(l.kind || 'generic'), gc = by.ch.get(ch);
    const lk = lift(gk), lc = lift(gc);
    const why = [];
    if (lk >= 1.3 && gk.hit >= 8) why.push(`${kinds[l.kind] || 'эта ниша'}: отвечают чаще других (${gk.hit} из ${gk.sent})`);
    if (lc >= 1.3 && gc.hit >= 8) why.push(`в ${CH_LABEL[ch]} отвечают чаще (${gc.hit} из ${gc.sent})`);
    why.push(`потенциал ${Math.round(l.potential || 0)}`);
    if (l.demo?.slug) why.push('демо готово');
    out.push({ id: l.id, ch, score: lk * lc * (0.5 + (l.potential || 0) / 100) * (l.demo?.slug ? 1.05 : 1), why });
  }
  return out.sort((x, y) => y.score - x.score);
}
