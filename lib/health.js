// Здоровье аккаунтов: что происходит в каждом мессенджере, одним взглядом. Только считает и объясняет;
// сбавляет темп и останавливает guard.js, а решения исполняет outreach.js.
import { guardLevel, guardLimit, COMPLAINT } from './guard.js';
const DAY = 864e5;
export const CALM = { daily: 40, perDay: 15, gapMin: 120, gapMax: 300 }; // выше этого советуем сбавить

const via = (t, ch) => t.auto && String(t.ch || '').split('+').includes(ch);

/** Цифры за неделю: кому писала программа и чем кончилось */
export function weekOf(leads, chs, now = Date.now()) {
  const from = now - 7 * DAY;
  const out = Object.fromEntries(chs.map((ch) => [ch, { sent: 0, replied: 0, refused: 0, angry: 0, silent: 0, waiting: 0, lost: 0 }]));
  for (const l of leads) {
    if (l.source === 'demo') continue;
    for (const ch of chs) {
      const w = out[ch];
      if (l.lost?.ch === ch && !(ch === 'tg' && l.tgChannel) && (l.lost.touches || []).some((t) => t.at > from)) w.lost++;
      const at = (l.touches || []).filter((t) => via(t, ch) && t.at > from).at(-1)?.at;
      if (!at) continue;
      w.sent++;
      // ответ на это сообщение, а не старый разговор
      const r = l.reply?.ch === ch && l.reply.at > from ? l.reply : null;
      if (r) {
        w.replied++;
        if (r.kind === 'no') w.refused++;
        if (r.kind === 'no' && (r.rude === true || COMPLAINT.test(r.text || ''))) w.angry++;
      } else if (now - at > DAY) w.silent++;
      else w.waiting++; // меньше суток: ещё могут ответить
      if (l.replyCheck?.ch === ch && l.replyCheck.lost === true) w.lost++;
    }
  }
  return out;
}

/**
 * → [{ ch, state, today, limit, week, why, until, hold }], по порядку order.
 * state: stop — ждём человека, pause — отдыхает, slow — осторожно, ok — спокойно, off — не подключён
 */
export function health(leads, c, now = Date.now()) {
  const week = weekOf(leads, c.order, now);
  return c.order.filter((ch) => c.logged[ch] || c.guard[ch]?.hold || week[ch].sent).map((ch) => {
    const g = guardLevel(c.guard[ch], now);
    // блокировка важнее того, что вход слетел: иначе её не видно
    const state = g.hold ? 'stop' : !c.logged[ch] ? 'off' : g.level;
    return { ch, state, today: c.chLog[ch] || 0, limit: guardLimit(c.perDay[ch], c.guard[ch], now), week: week[ch], why: g.why, until: g.until, hold: !!g.hold };
  });
}

/** Настройки, с которыми блокируют чаще всего. Пусто — всё бережно */
export function tooFast(c) {
  const out = [];
  if (c.gapMin < CALM.gapMin) out.push('паузы короче двух минут');
  if (c.order.some((ch) => c.logged[ch] && c.perDay[ch] > CALM.perDay)) out.push(`больше ${CALM.perDay} сообщений в день в один мессенджер`);
  if (c.daily > CALM.daily) out.push(`больше ${CALM.daily} сообщений в день всего`);
  return out;
}
/** Бережные настройки: только вниз, то, что и так ниже, не трогаем */
export const calmed = (c) => ({
  daily: Math.min(c.daily, CALM.daily),
  perDay: Object.fromEntries(Object.entries(c.perDay).map(([k, n]) => [k, Math.min(n, CALM.perDay)])),
  gapMin: Math.max(c.gapMin, CALM.gapMin),
  gapMax: Math.max(c.gapMax, CALM.gapMax),
});
