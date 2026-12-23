// Защита аккаунтов в авторассылке: по признакам риска пишем реже или даём мессенджеру отдохнуть.
// Ограничения мессенджеров не обходим, а наоборот: при первом признаке сбавляем темп, при серьёзном останавливаемся.
const HOUR = 36e5, DAY = 24 * HOUR;
export const SLOW_DAYS = 3; // сколько держим осторожный темп
export const PAUSE_HOURS = 24;

/**
 * Признаки. hard — сразу пауза; остальные сначала сбавляют темп, а если за время осторожного темпа
 * случится ещё один, мессенджер тоже встаёт на паузу.
 */
const WHY = {
  limit: { hard: true, text: 'мессенджер показал предупреждение о лимите' },
  login: { text: 'слетел вход' },
  notsent: { text: 'сообщения не отправляются' },
  undelivered: { text: 'сообщения не доставляются' },
  refusals: { text: 'много отказов' },
};

/** Состояние мессенджера сейчас: { level: 'ok'|'slow'|'pause', why, until } */
export function guardLevel(g, now = Date.now()) {
  if (g?.pauseUntil > now) return { level: 'pause', why: g.why || '', until: g.pauseUntil };
  if (g?.slowUntil > now) return { level: 'slow', why: g.why || '', until: g.slowUntil };
  return { level: 'ok', why: '', until: 0 };
}

/** Новый признак. → { state, level, changed }; changed — стало строже, об этом надо сказать человеку */
export function guardSignal(g, kind, now = Date.now(), detail = '') {
  const w = WHY[kind], was = guardLevel(g, now).level;
  if (!w || was === 'pause') return { state: g || {}, level: was, changed: false };
  const why = w.text + (detail ? ` (${detail})` : '');
  const pause = w.hard || was === 'slow';
  const pauseUntil = pause ? now + PAUSE_HOURS * HOUR : 0;
  // после паузы человек возвращается не к прежнему темпу, а к осторожному
  const state = { at: now, kind, why, pauseUntil, slowUntil: (pauseUntil || now) + SLOW_DAYS * DAY };
  return { state, level: pause ? 'pause' : 'slow', changed: true };
}

/** Сколько сообщений в день можно сейчас: в осторожном темпе вдвое меньше, на паузе ни одного */
export function guardLimit(perDay, g, now = Date.now()) {
  const { level } = guardLevel(g, now);
  return level === 'pause' ? 0 : level === 'slow' ? Math.ceil(perDay / 2) : perDay;
}

const wrote = (l, ch) => (l.touches || []).filter((t) => String(t.ch || '').split('+').includes(ch)).at(-1)?.at || 0;
// «пожалуйста» не жалоба
export const COMPLAINT = /спам|жалоб|пожал(?!уйста)[уо]|заблокир|в бан|отстаньте|прекратите/i;

/** Признаки по карточкам: растут отказы, сообщения не доходят. since — прошлый признак: одно и то же дважды не считаем */
export function guardScan(leads, ch, since = 0, now = Date.now()) {
  const from = Math.max(since, now - 7 * DAY);
  const mine = leads.filter((l) => wrote(l, ch) > now - 7 * DAY);
  // «нет» посреди начатого разговора на рассылку не жалуется, если это не прямая жалоба
  const no = mine.filter((l) => l.reply?.kind === 'no' && l.reply.ch === ch && l.reply.at > from && ((l.firstReply?.kind || 'no') === 'no' || COMPLAINT.test(l.reply.text || '')));
  const angry = no.filter((l) => COMPLAINT.test(l.reply.text || '')).length;
  // жалоба весит как два обычных отказа; один-два отказа — это обычная жизнь
  if (no.length + angry >= 3 && (no.length + angry) / mine.length >= 0.15) return { kind: 'refusals', detail: `${no.length} из ${mine.length} за неделю` };
  // сутки на доставку: у человека мог быть выключен телефон
  const read = mine.filter((l) => wrote(l, ch) > since && wrote(l, ch) < now - DAY && l.replyCheck?.ch === ch && typeof l.replyCheck.lost === 'boolean').sort((a, b) => wrote(b, ch) - wrote(a, ch)).slice(0, 5);
  const lost = read.filter((l) => l.replyCheck.lost).length;
  if (lost >= 3) return { kind: 'undelivered', detail: `${lost} из ${read.length} последних` };
  return null;
}
