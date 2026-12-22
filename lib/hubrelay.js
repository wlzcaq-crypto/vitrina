// Связь программы с ботом на Vercel через базу сборщика (Upstash Redis, REST).
//   • heartbeat(): ключ «pc» живёт 70 секунд. Пока он есть, бот на Vercel отдаёт сообщения программе.
//   • next(): ждёт сообщение бота из очереди «upd» (BLPOP), до 45 секунд за один запрос.
//   • syncLeads(): копия базы для бота, когда компьютер выключен (li: строка списка, lc: карточка),
//     отправляются только изменившиеся карточки.
//   • take(): правки и просьбы, которые бот принял, пока компьютер был выключен (pend, later).
// Команд Upstash уходит примерно 2 в минуту, бесплатного лимита хватает с запасом.
import crypto from 'node:crypto';
import { pack } from './cloud/ops.js';

const R = { url: '', token: '', sent: new Map(), full: false, beatAt: 0, stampAt: 0 };

export function setCreds(c) {
  if (!c || !c.url || !c.token) return false;
  if (c.url !== R.url || c.token !== R.token) {
    R.url = c.url;
    R.token = c.token;
    R.sent = new Map();
    R.full = false;
    R.cfg = '';
    R.cset = '';
    R.known = null;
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
    if (!Array.isArray(out) || out.length !== cmds.length || out.some(x => !x || x.error || !('result' in x))) throw new Error('База не подтвердила все операции');
    return out.map(x => x.result);
  } finally {
    clearTimeout(t);
    signal?.removeEventListener('abort', stop);
  }
}

// Dedicated owner-only search plan: raw REST credentials are never returned to Telegram.
export const searchPlanDb=cmds=>rq(cmds);

/** Сводку за день шлёт кто-то один: программа или сборщик (api/cron.js). true, если очередь наша. */
export async function claimDigest() {
  const [r] = await rq([['SET', 'digest:' + new Date().toISOString().slice(0, 10), '1', 'NX', 'EX', 90000]]);
  return !!r;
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
export async function syncLeads(items, cfg) {
  const seen = new Set();
  const changed = [];
  for (const it of items) {
    const id = String(it.id);
    seen.add(id);
    const li = JSON.stringify(it.li), lc = JSON.stringify(it.lc);
    const h = hash(li + '\n' + lc);
    if (!R.full || R.sent.get(id) !== h) changed.push([id, li, lc, h]);
  }
  // правила повторных сообщений: по ним бот без компьютера пересчитывает «Пора написать»
  if (cfg && JSON.stringify(cfg) !== R.cfg) { await rq([['SET', 'botcfg', JSON.stringify(cfg)]]); R.cfg = JSON.stringify(cfg); }
  // Discover obsolete IDs without erasing the last good offline snapshot on startup.
  const old=R.full?[...R.sent.keys()]:(await rq([['HKEYS','li'],['HKEYS','lc']])).flat();
  const gone=[...new Set(old.map(String))].filter(id=>!seen.has(id));
  if (!changed.length && !gone.length && R.full) return { sent: 0, removed: 0 };
  // Drafts can be long. Bound each serialized HTTP request (not just the row count).
  let batch=[], bytes=2;
  async function flush(){if(batch.length) await rq(batch,{timeout:30000});batch=[];bytes=2;}
  for(const [id,li,lc] of changed){
    const ops=[['HSET','li',id,li],['HSET','lc',id,lc]];
    const cost=Buffer.byteLength(JSON.stringify(ops))+2;
    if(batch.length && (bytes+cost>768*1024 || batch.length>=100)) await flush();
    batch.push(...ops);bytes+=cost;
  }
  await flush();
  for(let i=0;i<gone.length;i+=200){const ids=gone.slice(i,i+200);await rq([['HDEL','li',...ids],['HDEL','lc',...ids],['DEL',...ids.map(id=>'sh:'+id)]]);}
  await rq([['SET','draftSnapshotAt',String(Date.now())]]);
  for (const x of changed) R.sent.set(x[0], x[3]);
  for (const id of gone) R.sent.delete(id);
  R.full = true;
  return { sent: changed.length, removed: gone.length };
}

/**
 * Полные карточки и настройки для бота на Vercel: по ним он без компьютера делает демо, документы и ответы.
 * leads: карточки, light(l) карточка без лишнего, settings без ключей. Уходят только изменившиеся карточки.
 */
export async function syncFull(leads, light, settings) {
  if (!R.known) {
    const flat = (await rq([['HGETALL', 'lfh']]))[0] || [];
    R.known = new Map(Array.isArray(flat) ? flat.flatMap((x, i) => (i % 2 ? [] : [[x, flat[i + 1]]])) : Object.entries(flat));
    R.looked = new Map();
  }
  const seen = new Set();
  let cmds = [], bytes = 0, sent = 0;
  const flush = async () => {
    if (!cmds.length) return;
    await rq([['HSET', 'lf', ...cmds.flatMap((x) => [x.id, x.z])], ['HSET', 'lfh', ...cmds.flatMap((x) => [x.id, x.h])]], { timeout: 60000 });
    for (const x of cmds) R.known.set(x.id, x.h);
    sent += cmds.length;
    cmds = []; bytes = 0;
  };
  for (const l of leads) {
    const id = String(l.id);
    seen.add(id);
    // карточку не трогали с прошлого раза: даже не считаем её отпечаток
    const mark = `${l.updatedAt || 0}:${l.demo?.savedAt || 0}:${l.demo?.publishedAt || 0}:${l.demo?.publicLink?.verifiedAt || 0}:${l.demo?.publishedUrl || ''}`;
    if (R.known.has(id) && R.looked.get(id) === mark) continue;
    const x = light(l), h = hash(JSON.stringify(x));
    R.looked.set(id, mark);
    if (R.known.get(id) === h) continue;
    const z = pack(x);
    if (bytes + z.length > 700e3) await flush();
    cmds.push({ id, h, z }); bytes += z.length;
  }
  await flush();
  const gone = [...R.known.keys()].filter((id) => !seen.has(id));
  for (let i = 0; i < gone.length; i += 200) {
    const ids = gone.slice(i, i + 200);
    await rq([['HDEL', 'lf', ...ids], ['HDEL', 'lfh', ...ids]]);
    for (const id of ids) R.known.delete(id);
  }
  const cset = JSON.stringify(settings);
  if (cset !== R.cset) { await rq([['SET', 'cset', cset]]); R.cset = cset; }
  return { sent, removed: gone.length };
}

/** Снимки демо для бота без компьютера: ключ sh:<карточка>, картинки в base64. */
export async function saveShot(id, { phone, desktop }) {
  await rq([['SET', 'sh:' + id, JSON.stringify({ p: phone.toString('base64'), d: desktop.toString('base64') })]], { timeout: 60000 });
}
export const dropShots = (ids) => rq([['DEL', ...ids.map((id) => 'sh:' + id)]]);
export async function haveShots(ids) {
  if (!ids.length) return new Set();
  const got = await rq(ids.map((id) => ['EXISTS', 'sh:' + id]));
  return new Set(ids.filter((_, i) => got[i]));
}

/** Сбросить память о копии: следующий syncLeads заменит всё заново. */
export function resetSync() {
  R.sent = new Map();
  R.full = false;
  R.known = null;
  R.cset = '';
}
