// Защита аккаунтов в авторассылке: по признакам риска пишем реже или даём мессенджеру отдохнуть.
// Ограничения мессенджеров не обходим, а наоборот: при первом признаке сбавляем темп, при серьёзном останавливаемся.
const HOUR = 36e5, DAY = 24 * HOUR;
export const SLOW_DAYS = 3; // сколько держим осторожный темп
export const PAUSE_HOURS = 24;
export const WARM_DAYS = 7; // после ограничения начинаем почти с нуля и прибавляем понемногу
export const SLOW_MAX = 15; // в осторожном темпе не больше, какой бы лимит ни стоял в настройках
export const SLOW_GAP = [120, 300]; // и паузы между сообщениями не короче, секунд
const REPEAT = [24, 72, 168]; // пауза, часов: первая, вторая и третья за две недели

/**
 * Признаки. hard — сразу пауза; hold — похоже на блокировку: не пишем, пока человек сам не разрешит;
 * soft — только сбавляет темп, до паузы сам не доводит; остальные сначала сбавляют темп, а если за время
 * осторожного темпа случится ещё один, мессенджер тоже встаёт на паузу.
 */
const WHY = {
  limit: { hard: true, text: 'мессенджер показал предупреждение о лимите' },
  banned: { hold: true, text: 'мессенджер ограничил аккаунт' },
  kicked: { hold: true, text: 'выкинуло из аккаунта после рассылки, похоже на блокировку' },
  hidden: { hold: true, text: 'не находит людей, которым вы уже писали, похоже на блокировку' },
  login: { text: 'слетел вход' },
  notsent: { text: 'сообщения не отправляются' },
  undelivered: { text: 'сообщения не доставляются' },
  refusals: { text: 'много отказов' },
  silence: { soft: true, text: 'почти никто не отвечает' },
  neighbor: { soft: true, text: 'пишу осторожнее' },
};

/** Состояние мессенджера сейчас: { level: 'ok'|'slow'|'pause', why, until, hold }. hold: срока нет, ждём человека */
export function guardLevel(g, now = Date.now()) {
  if (g?.hold) return { level: 'pause', why: g.why || '', until: 0, hold: true };
  if (g?.pauseUntil > now) return { level: 'pause', why: g.why || '', until: g.pauseUntil };
  if (g?.slowUntil > now) return { level: 'slow', why: g.why || '', until: g.slowUntil };
  return { level: 'ok', why: '', until: 0 };
}

/** Новый признак. → { state, level, changed }; changed — стало строже, об этом надо сказать человеку */
export function guardSignal(g, kind, now = Date.now(), detail = '') {
  const w = WHY[kind], was = guardLevel(g, now).level;
  // на паузе важно только одно: оказалось, что это блокировка
  if (!w || g?.hold || (was === 'pause' && !w.hold) || (was === 'slow' && w.soft)) return { state: g || {}, level: was, changed: false };
  const why = w.text + (detail ? ` (${detail})` : '');
  const pause = w.hold || w.hard || was === 'slow';
  const pauses = (g?.pauses || []).filter((t) => t > now - 14 * DAY);
  const pauseUntil = pause && !w.hold ? now + REPEAT[Math.min(pauses.length, REPEAT.length - 1)] * HOUR : 0;
  if (pause) pauses.push(now);
  // после паузы человек возвращается не к прежнему темпу, а к осторожному
  const state = { at: now, kind, why, pauseUntil, slowUntil: w.hold ? 0 : (pauseUntil || now) + SLOW_DAYS * DAY, pauses, ...(w.hold ? { hold: true } : {}), ...(g?.warmAt > now - WARM_DAYS * DAY ? { warmAt: g.warmAt } : {}) };
  return { state, level: pause ? 'pause' : 'slow', changed: true };
}

/** Человек снял защиту. После блокировки не сразу к прежнему темпу: неделя разгона с нескольких сообщений в день */
export function guardRelease(g, now = Date.now()) {
  const pauses = (g?.pauses || []).filter((t) => t > now - 14 * DAY);
  if (!g?.hold) return { at: now, ...(pauses.length ? { pauses } : {}) };
  return { at: now, kind: 'warm', why: 'начинаю понемногу после ограничения', pauseUntil: 0, slowUntil: now + WARM_DAYS * DAY, warmAt: now, pauses };
}

/** Сколько сообщений в день можно сейчас: в осторожном темпе вдвое меньше, на паузе ни одного */
export function guardLimit(perDay, g, now = Date.now()) {
  const { level } = guardLevel(g, now);
  if (level !== 'slow') return level === 'pause' ? 0 : perDay;
  const warm = g.warmAt ? 3 + 3 * Math.floor((now - g.warmAt) / DAY) : Infinity;
  return Math.min(Math.ceil(perDay / 2), SLOW_MAX, warm);
}

const wrote = (l, ch) => (l.touches || []).filter((t) => String(t.ch || '').split('+').includes(ch)).at(-1)?.at || 0;
const byProgram = (l, ch) => (l.touches || []).some((t) => t.auto && String(t.ch || '').split('+').includes(ch));
// «пожалуйста» не жалоба
export const COMPLAINT = /спам|жалоб|пожал(?!уйста)[уо]|заблокир|в бан|отстаньте|прекратите/i;

/** Признаки по карточкам: растут отказы, сообщения не доходят. since — прошлый признак: одно и то же дважды не считаем */
export function guardScan(leads, ch, since = 0, now = Date.now()) {
  const from = Math.max(since, now - 7 * DAY);
  // тем, кому сообщение уже уходило, мессенджер вдруг отвечает «такого нет»: одному верим, почти всем подряд нет
  const looked = leads.filter((l) => byProgram(l, ch) && l.replyCheck?.ch === ch && ['ok', 'no'].includes(l.replyCheck.status) && l.replyCheck.at > from).sort((a, b) => b.replyCheck.at - a.replyCheck.at).slice(0, 5);
  const none = looked.filter((l) => l.replyCheck.status === 'no').length;
  if (none >= 4) return { kind: 'hidden', detail: `${none} из ${looked.length} последних` };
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
  // чат оказался пуст, и отметку «Отправлено» уже сняли (notDelivered в outreach.js)
  // канал вместо человека (tgChannel) — ошибка в контактах, аккаунт тут ни при чём
  const gone = leads.filter((l) => l.lost?.ch === ch && !(ch === 'tg' && l.tgChannel) && l.lost.at > from && (l.lost.touches || []).some((t) => t.at > from)).length;
  if (gone >= 3 && gone / (gone + mine.length) >= 0.2) return { kind: 'undelivered', detail: `${gone} за неделю` };
  // молчат все: на рассылку в этом мессенджере скоро начнут жаловаться. Двое суток ждём, пока ответят
  const old = leads.filter((l) => wrote(l, ch) > Math.max(since, now - 14 * DAY) && wrote(l, ch) < now - 2 * DAY);
  const heard = old.filter((l) => l.reply?.ch === ch || l.firstReply?.ch === ch).length;
  if (old.length >= 50 && heard / old.length < 0.02) return { kind: 'silence', detail: `${heard} из ${old.length}` };
  return null;
}
