// Черновик ответа клиенту: заведение ответило в мессенджере → нейросеть пишет готовый ответ с учётом переписки,
// данных заведения, демо и прайса. Сам черновик никогда не отправляется: человек читает, правит и жмёт кнопку.
//  lead.chat       = { ch, at, items: [{ side: 'in'|'out', text }], sig }   последняя прочитанная переписка
//  lead.replyDraft = { at, replyAt, text, note, warn: [] } или { …, error } черновик на ответ lead.reply с тем же временем
import * as store from './store.js';
import { hasAi, chat as aiChat } from './aiprov.js';
import { answered, draftMessages, draftWarnings, writeDraft } from './reply-prompt.js';

export { answered, answeredPatch, chatChange, chatOf, draftMessages, draftWarnings, tailOf } from './reply-prompt.js';

const TIMEOUT = 75000; // запас на одну переписку робота (lib/human.js)

const jobs = new Map(); // id → номер последнего запроса: поздний ответ не затирает свежий
let seq = 0;
export const drafting = (id) => jobs.has(id);

/**
 * Написать черновик и сохранить в карточке. Ошибка нейросети не бросается, а остаётся в черновике.
 * Возвращает карточку, или null, если пока писали, клиент ответил ещё раз (тогда пишется уже другой черновик).
 */
export async function makeDraft(id, { decorate, hint = '', again = false } = {}) {
  const lead = store.getLead(id);
  const s = store.settings();
  if (!lead?.reply || !hasAi(s)) return null;
  const replyAt = lead.reply.at;
  const prev = lead.replyDraft?.replyAt === replyAt ? lead.replyDraft : null;
  const my = ++seq;
  jobs.set(id, my);
  let draft, timer;
  try {
    const messages = draftMessages(lead, s, { decorate, hint, previous: again && !hint ? prev?.text || '' : '', all: store.allLeads() });
    const { text, note } = await Promise.race([
      writeDraft(messages, (m) => aiChat(s, m, { json: true, temperature: again ? 0.8 : 0.5, max: 2048 }), { order: lead.status === 'deal' }),
      new Promise((_, no) => { timer = setTimeout(() => no(new Error('Нейросеть не ответила вовремя')), TIMEOUT); }),
    ]);
    draft = { at: Date.now(), replyAt, text: text.slice(0, 4000), note, warn: draftWarnings(text, store.getLead(id) || lead, s, hint) };
  } catch (e) {
    // удачный прошлый вариант из-за сбоя не теряем
    draft = { at: Date.now(), replyAt, text: prev?.text || '', note: prev?.note || '', warn: prev?.warn || [], error: String(e.message || e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
  if (jobs.get(id) !== my) return null;
  jobs.delete(id);
  const fresh = store.getLead(id);
  if (!fresh || fresh.reply?.at !== replyAt || answered(fresh)) return null;
  return store.patchLead(id, { replyDraft: draft });
}

/**
 * Текст для поля ввода в переписке, по кнопке: ничего не сохраняет, ошибку бросает.
 * items — переписка, own — набросок человека, который надо поправить, previous — вариант, который не подошёл.
 */
export async function suggest(id, { decorate, items = [], hint = '', own = '', previous = '' } = {}) {
  const s = store.settings();
  const base = store.getLead(id);
  const lead = items.length ? { ...base, chat: { items: items.slice(-25) } } : base;
  const silent = !own && items.at(-1)?.side === 'out';
  let timer;
  try {
    const { text, note } = await Promise.race([
      writeDraft(draftMessages(lead, s, { decorate, hint, own, previous, silent, all: store.allLeads() }), (m) => aiChat(s, m, { json: true, temperature: previous ? 0.8 : 0.5, max: 2048 }), { order: lead.status === 'deal' }),
      new Promise((_, no) => { timer = setTimeout(() => no(new Error('Нейросеть не ответила вовремя')), TIMEOUT); }),
    ]);
    return { text: text.slice(0, 4000), note, warn: text ? draftWarnings(text, lead, s, `${hint}\n${own}`) : [] };
  } finally {
    clearTimeout(timer);
  }
}
