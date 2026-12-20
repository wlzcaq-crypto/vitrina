// Связь программы с ботом на Vercel через базу сборщика (Upstash Redis, REST).
//   • heartbeat(): ключ «pc» живёт 70 секунд. Пока он есть, бот на Vercel отдаёт сообщения программе.
//   • next(): ждёт сообщение бота из очереди «upd» (BLPOP), до 45 секунд за один запрос.
//   • syncLeads(): копия базы для бота, когда компьютер выключен (li: строка списка, lc: карточка),
//     отправляются только изменившиеся карточки.
//   • take(): правки и просьбы, которые бот принял, пока компьютер был выключен (pend, later).
// Команд Upstash уходит примерно 2 в минуту, бесплатного лимита хватает с запасом.
import crypto from 'node:crypto';

const R = { url: '', token: '', sent: new Map(), full: false, beatAt: 0, stampAt: 0 };

export function setCreds(c) {
  if (!c || !c.url || !c.token) return false;
  if (c.url !== R.url || c.token !== R.token) {
    R.url = c.url;
    R.token = c.token;
    R.sent = new Map();
    R.full = false;
  }
  return true;
}
export const ready = () => !!(R.url && R.token);

/** Ключ, которым Telegram подписывает запросы к боту в сборщике (тот же считает api/tg.js). */
export const webhookSecret = (hubSecret) => crypto.createHash('sha256').update(String(hubSecret) + ':tg').digest('hex');

async function rq(cmds, { timeout = 20000, signal } = {}) {
  if (!ready()) throw new Error('Нет связи с базой сборщика');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  const stop = () => ctl.abort();
  signal?.addEventListener('abort', stop);
  try {
    const r = await fetch(R.url + '/pipeline', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + R.token, 'content-type': 'application/json' },
      body: JSON.stringify(cmds),
      signal: ctl.signal,
    });
    if (!r.ok) {
      const e = new Error('База сборщика: ' + r.status);
      e.status = r.status;
      throw e;
    }
    const out = await r.json();
    return out.map((x) => (x && 'result' in x ? x.result : null));
  } finally {
    clearTimeout(t);
    signal?.removeEventListener('abort', stop);
  }
}

/** Отметиться: программа на связи. Раз в 5 минут ещё и «был на связи» для бота. */
export async function heartbeat(force = false) {
  const now = Date.now();
  if (!force && now - R.beatAt < 25000) return;
  const cmds = [['SET', 'pc', String(now), 'EX', 70]];
  if (force || now - R.stampAt > 300e3) {
    cmds.push(['SET', 'pcAt', String(now)]);
    R.stampAt = now;
  }
  await rq(cmds);
  R.beatAt = now;
}

/** Программа закрывается: бот сразу переходит на копию базы. */
export async function goodbye() {
  if (!ready()) return;
  await rq([['DEL', 'pc'], ['SET', 'pcAt', String(Date.now())]], { timeout: 3000 }).catch(() => {});
  R.beatAt = 0;
}

/** Следующее сообщение бота или null. Старые (пролежавшие дольше maxAge) пропускаем. */
export async function next({ wait = 45, signal, maxAge = 300e3 } = {}) {
  const [x] = await rq([['BLPOP', 'upd', String(wait)]], { timeout: (wait + 15) * 1000, signal });
  if (!x) return null;
  const raw = Array.isArray(x) ? x[1] : x;
  let item;
  try { item = JSON.parse(raw); } catch { return { skip: true }; }
  if (!item || !item.u || Date.now() - (item.at || 0) > maxAge) return { skip: true };
  return item.u;
}

/** Правки из бота, пока компьютер был выключен (pend) и отложенные просьбы (later). Забирает и чистит. */
export async function take() {
  const [pend, later] = await rq([['LRANGE', 'pend', 0, -1], ['LRANGE', 'later', 0, -1], ['DEL', 'pend', 'later']]);
  const parse = (a) => (Array.isArray(a) ? a : []).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
  return { pend: parse(pend), later: parse(later) };
}

const hash = (s) => crypto.createHash('sha1').update(s).digest('base64');

/**
 * Копия базы для бота. items: [{ id, li, lc }]. Первый раз после запуска заменяет всё,
 * потом отправляет только изменения. Куски по 150 карточек: у Upstash предел размера запроса.
 */
export async function syncLeads(items) {
  const seen = new Set();
  const changed = [];
  for (const it of items) {
    const id = String(it.id);
    seen.add(id);
    const li = JSON.stringify(it.li), lc = JSON.stringify(it.lc);
    const h = hash(li + '\n' + lc);
    if (!R.full || R.sent.get(id) !== h) changed.push([id, li, lc, h]);
  }
  const gone = R.full ? [...R.sent.keys()].filter((id) => !seen.has(id)) : [];
  if (!changed.length && !gone.length && R.full) return { sent: 0, removed: 0 };
  const cmds = [];
  if (!R.full) cmds.push(['DEL', 'li', 'lc']);
  for (let i = 0; i < changed.length; i += 150) {
    const part = changed.slice(i, i + 150);
    cmds.push(['HSET', 'li', ...part.flatMap((x) => [x[0], x[1]])]);
    cmds.push(['HSET', 'lc', ...part.flatMap((x) => [x[0], x[2]])]);
  }
  if (gone.length) cmds.push(['HDEL', 'li', ...gone], ['HDEL', 'lc', ...gone]);
  // по 6 команд за запрос, чтобы не упереться в размер
  for (let i = 0; i < cmds.length; i += 6) await rq(cmds.slice(i, i + 6), { timeout: 30000 });
  for (const x of changed) R.sent.set(x[0], x[3]);
  for (const id of gone) R.sent.delete(id);
  R.full = true;
  return { sent: changed.length, removed: gone.length };
}

/** Сбросить память о копии: следующий syncLeads заменит всё заново. */
export function resetSync() {
  R.sent = new Map();
  R.full = false;
}
