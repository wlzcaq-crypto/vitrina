// Стоп-кран рассылки: несколько заведений подряд отказали или пожаловались на спам → очередь встаёт на паузу.
// В отличие от guard.js смотрит не на аккаунт в одном мессенджере, а на саму рассылку: похоже, не тот текст или не те люди.
import { COMPLAINT } from './guard.js';

/** Жалоба или грубость: весит как два обычных отказа */
export const isComplaint = (reply) => reply?.kind === 'no' && (reply.rude === true || COMPLAINT.test(reply.text || ''));

/**
 * Последние ответы после from, от новых к старым, до первого не-отказа. limit — сколько отказов подряд терпим, 0 выключает.
 * → null или { why, names }
 */
export function refusalStreak(leads, from, limit) {
  if (!(limit > 0)) return null;
  const list = leads
    // только ответы, которые программа сама прочитала, и только на автоматические сообщения
    .filter((l) => l.reply?.ch && l.reply.at > from && l.source !== 'demo' && (l.touches || []).some((t) => t.auto))
    .sort((a, b) => b.reply.at - a.reply.at);
  const no = [];
  let angry = 0;
  for (const l of list) {
    if (l.reply.kind !== 'no') break;
    if (isComplaint(l.reply)) angry++;
    // сначала поговорили, потом отказались: к рассылке это не относится
    else if ((l.firstReply?.kind || 'no') !== 'no') continue;
    no.push(l);
  }
  // одна жалоба, даже грубая, рассылку не останавливает
  if (no.length < 2 && limit > 1) return null;
  if (no.length + angry < limit) return null;
  return { names: no.map((l) => l.name || ''), why: `Подряд ${no.length === 1 ? 'один отказ' : `${no.length} ${no.length < 5 ? 'отказа' : 'отказов'}`}${angry ? `, из них с жалобой или грубостью: ${angry}` : ''}` };
}
