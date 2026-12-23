// Переписка с заведением целиком: data/chats/<карточка>.json, отдельно от базы, чтобы она не росла.
//  { chats: { [wa|tg|max|vk]: { target, at, full, items: [{ side: 'in'|'out', text, at?, clock?, state?, read?, local? }] } } }
//  at — время сообщения, если мессенджер его показывает; clock — только «12:30»; full — начало переписки уже видели;
//  local — отправлено отсюда, в самом мессенджере ещё не прочитано.
// В карточке (lead.chat) по-прежнему лежит только конец разговора: он нужен боту и черновикам.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './paths.js';

export const CHATS_DIR = path.join(DATA_DIR, 'chats');
const KEEP = 500, DAY = 864e5;
const fileOf = (id) => path.join(CHATS_DIR, encodeURIComponent(String(id)).replace(/[*.]/g, '_').slice(0, 150) + '.json');

const flat = (t) => String(t || '').toLowerCase().replace(/\s+/g, '');
const bare = (x) => ({ side: x.side, at: x.local ? 0 : x.at || 0, t: flat(x.text) });
function same(a, b) {
  if (a.side !== b.side || (a.at && b.at && Math.abs(a.at - b.at) > 60000)) return false;
  // длинное сообщение мессенджер мог показать не до конца («Читать далее»)
  return a.t === b.t || (Math.min(a.t.length, b.t.length) > 100 && (a.t.startsWith(b.t.slice(0, -5)) || b.t.startsWith(a.t.slice(0, -5))));
}

/**
 * Где прочитанный кусок fresh (он всегда доходит до конца переписки) ложится на то, что уже знаем: самая длинная
 * общая последовательность, а из равных самая поздняя. cut — сколько старых сообщений остаётся перед fresh,
 * pairs — какое прочитанное какому известному соответствует. null — общего нет.
 */
function align(known, fresh) {
  const A = known.map(bare), B = fresh.map(bare), n = A.length, m = B.length, w = m + 1;
  const L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = same(A[i], B[j]) ? 1 + L[(i + 1) * w + j + 1] : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const best = L[0];
  // одно случайное «ок» в двух длинных кусках ещё не общее место
  if (!best || (best < 2 && n >= 10 && m >= 10)) return null;
  const pairs = new Map();
  let i = n - 1, j = 0;
  while (L[i * w] < best) i--;
  for (const start = i; i < n && j < m;) {
    if (same(A[i], B[j]) && L[i * w + j] === 1 + L[(i + 1) * w + j + 1]) { pairs.set(j, i); i++; j++; }
    else if (i > start && L[(i + 1) * w + j] === L[i * w + j]) i++;
    else j++;
  }
  const [j0, i0] = pairs.entries().next().value;
  return { cut: Math.max(0, i0 - j0), pairs };
}
function glue(known, fresh) {
  const a = known.length && fresh.length ? align(known, fresh) : null;
  if (!a) return null;
  const at = (x, i) => { const k = known[a.pairs.get(i)]; return !x.at && k?.at ? { ...x, at: k.at } : x; };
  return { old: known.slice(0, a.cut), items: fresh.map(at), isNew: (i) => !a.pairs.has(i) };
}
/** Приставить более свежий кусок к старому. null — общего места нет */
export function join(known = [], fresh = []) {
  const g = glue(known, fresh);
  return g && [...g.old, ...g.items];
}

// мессенджер показывает только «12:30»: день известен, если прошлый раз смотрели меньше суток назад
function dated(x, prevAt, now) {
  const m = !x.at && /^(\d{1,2}):(\d{2})$/.exec(x.clock || '');
  if (!m || !prevAt || now - prevAt > 20 * 3600e3) return x;
  const d = new Date(now);
  d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() > now + 60000) d.setDate(d.getDate() - 1);
  return d.getTime() >= prevAt - 60000 ? { ...x, at: d.getTime() } : x;
}

/** Новое состояние переписки после чтения. prev — что было, items — прочитанное сейчас */
export function merged(prev, items, { target = '', full = false, now = Date.now() } = {}) {
  const old = prev && (!prev.target || !target || prev.target === target) ? prev : null;
  const known = old?.items || [];
  const g = glue(known, items);
  // только что отправленное отсюда могло ещё не попасть в прочитанное
  const tail = [];
  const has = items.map(bare);
  for (let i = known.length - 1; i >= 0 && known[i].local && now - known[i].at < 120000 && !has.some((x) => same(x, bare(known[i]))); i--) tail.unshift(known[i]);
  const list = g ? [...g.old, ...g.items.map((x, i) => (g.isNew(i) ? dated(x, old.at, now) : x))] : items;
  return { target: target || old?.target || '', at: now, full: full || !!(g && old?.full), items: [...list, ...tail].slice(-KEEP) };
}

function read(id) {
  try { return JSON.parse(fs.readFileSync(fileOf(id), 'utf8')).chats || {}; } catch { return {}; }
}
function write(id, chats) {
  fs.mkdirSync(CHATS_DIR, { recursive: true });
  const f = fileOf(id);
  fs.writeFileSync(f + '.tmp', JSON.stringify({ id, chats }));
  fs.renameSync(f + '.tmp', f);
}

/** Что уже знаем о переписке в этом мессенджере; пока файла нет — конец разговора из карточки */
export function loadChat(lead, ch) {
  const c = read(lead.id)[ch];
  if (c) return c;
  if (lead.chat?.ch === ch && lead.chat.items?.length) return { target: '', at: 0, full: false, items: lead.chat.items };
  if (lead.reply?.ch === ch && lead.reply.text) return { target: '', at: 0, full: false, items: [{ side: 'in', text: lead.reply.text, at: lead.reply.at }] };
  return { target: '', at: 0, full: false, items: [] };
}
export function recordChat(lead, ch, items, { target = '', full = false } = {}) {
  if (!items?.length) return loadChat(lead, ch);
  const all = read(lead.id);
  const next = merged(all[ch] || loadChat(lead, ch), items.map(({ lost, ...x }) => ({ ...x, ...(lost === true && x.state === 'ok' ? { state: 'sent' } : {}) })), { target: String(target), full });
  const key = (c) => JSON.stringify([c?.target, c?.full, c?.items]);
  // ничего нового: файл раз в несколько секунд не переписываем
  if (key(all[ch]) !== key(next) || next.at - (all[ch]?.at || 0) > 60000) write(lead.id, { ...all, [ch]: next });
  return next;
}
/** Отправили отсюда: показываем сразу, не дожидаясь чтения */
export function pushSent(lead, ch, text, target = '') {
  const all = read(lead.id), cur = all[ch] || loadChat(lead, ch);
  const next = { ...cur, target: String(target) || cur.target, items: [...cur.items, { side: 'out', text, at: Date.now(), local: true }].slice(-KEEP) };
  write(lead.id, { ...all, [ch]: next });
  return next;
}
/** Это была не переписка с клиентом (канал): забыть её */
export function dropChat(id, ch) {
  const { [ch]: gone, ...rest } = read(id);
  if (gone) write(id, rest);
}
/** Переписки удалённых карточек храним неделю (карточку могут вернуть из копии), потом стираем */
export function sweepChats(alive) {
  let names = [];
  try { names = fs.readdirSync(CHATS_DIR); } catch { return; }
  const keep = new Set(alive.map((id) => path.basename(fileOf(id))));
  for (const n of names) {
    const f = path.join(CHATS_DIR, n);
    try { if (!keep.has(n) && Date.now() - fs.statSync(f).mtimeMs > 7 * DAY) fs.rmSync(f, { force: true }); } catch {}
  }
}
