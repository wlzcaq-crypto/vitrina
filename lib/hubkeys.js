// Доступ к Витрине по ключу: часть сборщика автора на Vercel, вместе со списком пользователей (lib/hubusers.js).
//   lib/keys.js  ключи и экраны бота «uk:…»; ключ приходит в обычной отметке программы (api/u.js)
//   api/up.js    POST {i, k, v}     последняя версия из закрытого репозитория (только с действующим ключом)
//                POST {i, k, v, f}  короткоживущая ссылка GitHub на файл f этой версии
//                GET  ?k=ключ       страница «Скачать Витрину» для нового человека
// Токен GitHub (GH_TOKEN, только чтение) лежит в скрытых переменных проекта и никому не отдаётся.
// Файлы идут с GitHub напрямую, через Vercel проходит только ссылка.
// База: uk ключ → {k, at, off, max, ids}, ukx текст ключа → его номер, cfg.keymode режим, rel последний релиз (на 5 минут).
//   ukq установка → запрос на вход {at, t, h, no}: одобрили — выдаём ей свой ключ, отказали — no. Программа получает ключ в ответ на отметку.
//   Режим: '' ключ не обязателен, 'upd' без ключа нет обновлений, 'all' вход по ключу или одобренному запросу. При включении тем, кто уже пользуется, доступ остаётся.
export const KEYS = String.raw`
const { redis, one, clip } = require('./hub.js');
const crypto = require('crypto');
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PAGE = 8, MAX_KEYS = 500;
const MODES = { '': 'не нужен никому', upd: 'без ключа нет обновлений', all: 'вход по ключу или запросу' };
const parse = (x) => { try { return JSON.parse(x) || null; } catch { return null; } };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const B = (text, data) => ({ text, callback_data: data });
const HOME = B('🏠 Меню', 'm');

function norm(s) {
  let t = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t.length === 18 && t.startsWith('VT')) t = t.slice(2);
  return t.length === 16 ? 'VT-' + t.match(/.{4}/g).join('-') : '';
}
async function all() {
  const flat = (await one('HGETALL', 'uk')) || [], out = {};
  if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = parse(flat[i + 1]);
  else for (const id of Object.keys(flat)) out[id] = parse(flat[id]);
  for (const id of Object.keys(out)) if (!out[id]) delete out[id];
  return out;
}
const put = (id, x) => one('HSET', 'uk', id, JSON.stringify(x));
const count = (x) => Object.keys(x.ids || {}).length;
async function find(key) {
  const k = norm(key), id = k && (await one('HGET', 'ukx', k));
  const x = id && parse(await one('HGET', 'uk', id));
  return x ? { id, x } : null;
}

// Состояние ключа для установки: ok | off отключён | full занят другими компьютерами | bad такого нет.
// bind: первая встреча, запоминаем компьютер за ключом
async function use(key, inst, name, bind) {
  const f = await find(key);
  if (!f) return 'bad';
  const { id, x } = f;
  if (x.off) return 'off';
  if (x.ids[inst]) {
    if (bind && name && x.ids[inst].h !== name) { x.ids[inst].h = name; await put(id, x); }
    return 'ok';
  }
  if (!bind) return 'bad';
  if (count(x) >= x.max) return 'full';
  // закрыли доступ одному компьютеру: с тем же ключом на новый не перейти
  const bans = await banned();
  if (Object.keys(x.ids).some((i) => bans.includes(i))) return 'off';
  await release(inst);
  x.ids[inst] = { h: name || '', at: Date.now() };
  await put(id, x);
  return 'ok';
}
// человек отозвал согласие или перешёл на другой ключ: место освобождается
async function release(inst) {
  const D = await all();
  for (const id of Object.keys(D)) if (D[id].ids && D[id].ids[inst]) { delete D[id].ids[inst]; await put(id, D[id]); }
}
const text = () => { let t = ''; for (let i = 0; i < 16; i++) t += ABC[crypto.randomInt(ABC.length)]; return norm(t); };
/** Выдать каждой установке свой ключ. list: [[номер установки, имя компьютера]] */
async function issue(list) {
  const cmds = [];
  for (const [inst, h] of list) {
    const id = crypto.randomBytes(4).toString('hex'), x = { k: text(), at: Date.now(), off: 0, max: 1, ids: { [inst]: { h: h || '', at: Date.now() } } };
    cmds.push(['HSET', 'uk', id, JSON.stringify(x)], ['HSET', 'ukx', x.k, id]);
  }
  if (cmds.length) await redis(cmds);
}
/** Ключ, который уже выдан этой установке и не отключён. */
async function granted(inst) {
  const x = Object.values(await all()).find((v) => v.ids && v.ids[inst] && !v.off);
  return x ? x.k : '';
}
const request = async (inst) => parse(await one('HGET', 'ukq', inst));
/** Запрос на вход: повторный заменяет прежний. */
const ask = (inst, t, h) => one('HSET', 'ukq', inst, JSON.stringify({ at: Date.now(), t, h }));
async function requests() {
  const flat = (await one('HGETALL', 'ukq')) || [], out = [];
  const add = (i, s) => { const q = parse(s); if (q) out.push([i, q]); };
  if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) add(flat[i], flat[i + 1]);
  else for (const i of Object.keys(flat)) add(i, flat[i]);
  return out.filter(([, q]) => !q.no).sort((a, b) => b[1].at - a[1].at);
}
async function requestScreen(page) {
  const list = await requests(), pages = Math.max(1, Math.ceil(list.length / PAGE));
  page = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  const kb = list.slice(page * PAGE, page * PAGE + PAGE).map(([i, q]) => [B('🔔 ' + clip((q.h || 'Без имени') + ': ' + q.t, 50), 'uc:' + i)]);
  const nav = [];
  if (page > 0) nav.push(B('◀️', 'uk:q:' + (page - 1)));
  if (page < pages - 1) nav.push(B('▶️', 'uk:q:' + (page + 1)));
  if (nav.length) kb.push(nav);
  kb.push([B('👥 Пользователи', 'us:0'), HOME]);
  return { text: '🔔 <b>Запросы на вход</b>\n\n' + (list.length ? 'Ждут ответа: <b>' + list.length + '</b>. Нажми на человека, чтобы одобрить или отказать.' : 'Сейчас никто не ждёт.'), kb };
}
/** Установки, которым доступ закрыт прямо сейчас (срок не вышел). */
async function banned() {
  const flat = (await one('HGETALL', 'ub')) || [], out = [];
  const add = (i, s) => { const b = parse(s); if (!(b && b.until && b.until <= Date.now())) out.push(i); };
  if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) add(flat[i], flat[i + 1]);
  else for (const i of Object.keys(flat)) add(i, flat[i]);
  return out;
}
const mode = async () => { const m = await one('HGET', 'cfg', 'keymode'); return MODES[m] ? m : ''; };
const site = async () => { const h = (await one('HGET', 'cfg', 'host')) || process.env.VERCEL_PROJECT_PRODUCTION_URL || ''; return h ? 'https://' + h : ''; };

const title = (x) => (count(x) ? Object.values(x.ids).map((c) => c.h || 'Без имени').join(', ') : 'ещё не введён') + ' · …' + x.k.slice(-4);
async function listScreen(page) {
  const D = await all(), m = await mode();
  const ids = Object.keys(D).sort((a, b) => !!D[a].off - !!D[b].off || D[b].at - D[a].at);
  const pages = Math.max(1, Math.ceil(ids.length / PAGE));
  page = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  const on = ids.filter((i) => !D[i].off);
  const lines = ['🔑 <b>Ключи Витрины</b>', '', 'Один ключ даёшь одному человеку, он вводит его в Витрине один раз.', '', 'Работают: <b>' + on.length + '</b>, из них введены: <b>' + on.filter((i) => count(D[i])).length + '</b>'];
  if (ids.length > on.length) lines.push('Отключены: <b>' + (ids.length - on.length) + '</b>');
  lines.push('Сейчас ключ: <b>' + MODES[m] + '</b>');
  const wait = (await requests()).length;
  const kb = [[B('➕ Новый ключ', 'uk:n')], ...(wait ? [[B('🔔 Запросы: ' + wait, 'uk:q:0')]] : [])];
  for (const i of ids.slice(page * PAGE, page * PAGE + PAGE)) kb.push([B((D[i].off ? '🚫 ' : count(D[i]) ? '✅ ' : '🔑 ') + clip(title(D[i]), 50), 'uk:c:' + i)]);
  const nav = [];
  if (page > 0) nav.push(B('◀️', 'uk:l:' + (page - 1)));
  if (page < pages - 1) nav.push(B('▶️', 'uk:l:' + (page + 1)));
  if (nav.length) kb.push(nav);
  kb.push([B('⚙️ Кому нужен ключ', 'uk:m')], [B('👥 Пользователи', 'us:0'), HOME]);
  return { text: lines.join('\n'), kb };
}
async function card(id, x) {
  const host = await site(), names = Object.values(x.ids).map((c) => esc(c.h || 'Без имени'));
  const lines = [x.off ? '🚫 <b>Ключ отключён</b>' : '🔑 <b>Ключ к Витрине</b>', '', '<code>' + esc(x.k) + '</code>'];
  if (!x.off && host) lines.push('', 'Скачать Витрину: ' + esc(host + '/api/up?k=' + x.k));
  lines.push('', names.length ? 'Введён на компьютерах: <b>' + names.join(', ') + '</b> (' + names.length + ' из ' + x.max + ')' : 'Ещё не введён. Можно ввести на компьютерах: ' + x.max);
  if (x.off) lines.push('', 'Обновления по нему не приходят, Витрина на этих компьютерах закрыта, если ключ обязателен. База у человека на месте.');
  else if (!names.length) lines.push('', 'Перешли это сообщение человеку. Ключ вводится в Витрине: Настройки → «Программа».');
  const kb = [];
  if (!x.off) kb.push([...(x.max > Math.max(1, names.length) ? [B('➖ Компьютер', 'uk:p:' + id + ':' + (x.max - 1))] : []), ...(x.max < 20 ? [B('➕ Ещё компьютер', 'uk:p:' + id + ':' + (x.max + 1))] : [])]);
  kb.push([x.off ? B('✅ Включить ключ', 'uk:on:' + id) : B('🚫 Отключить ключ', 'uk:off:' + id)]);
  if (!names.length) kb.push([B('🗑 Удалить', 'uk:d:' + id)]);
  kb.push([B('🔑 Все ключи', 'uk:l:0'), HOME]);
  return { text: lines.join('\n'), kb };
}
// users: сведения об установках, mine: установки автора. Показываем, кого заденет обязательный ключ
async function modeScreen(users, mine) {
  const m = await mode(), D = await all(), has = new Set();
  for (const x of Object.values(D)) if (!x.off) for (const i of Object.keys(x.ids)) has.add(i);
  const week = Date.now() - 7 * 864e5;
  const without = Object.keys(users).filter((i) => !mine.includes(i) && !has.has(i) && users[i].l > week);
  const lines = ['⚙️ <b>Кому нужен ключ</b>', '', 'Сейчас: <b>' + MODES[m] + '</b>', '', 'Тебе ключ не нужен никогда. Новое правило дойдёт до всех за полчаса, до версий старше 0.6.3 за три часа. Версии старше 0.5.7 про ключи не знают и открываются всегда.'];
  if (without.length) lines.push('', '⚠️ Без ключа за неделю заходили: <b>' + without.length + '</b> (' + without.slice(0, 10).map((i) => esc(users[i].h || 'Без имени')).join(', ') + (without.length > 10 ? '…' : '') + '). Если включишь вход по ключу или запросу, доступ у них останется, ключи выдадутся сами. Для обновлений ключ нужно дать каждому.');
  const row = (v, t) => [B((m === v ? '● ' : '○ ') + t, 'uk:M:' + (v || 'no'))];
  return { text: lines.join('\n'), kb: [row('', 'Ключ не обязателен'), row('upd', 'Без ключа нет обновлений'), row('all', 'Вход по ключу или запросу'), [B('🔑 Все ключи', 'uk:l:0'), HOME]] };
}

async function act(data, users, mine) {
  const [, cmd, a, b] = String(data).split(':');
  if (cmd === 'm') return modeScreen(users, mine);
  if (cmd === 'M') {
    const v = a === 'no' ? '' : a;
    let kept = 0;
    if (v === 'all') {
      // кто уже пользуется и не забанен, остаётся с доступом
      const D = await all(), has = new Set(Object.values(D).flatMap((x) => Object.keys(x.ids || {}))), bans = await banned();
      const list = Object.keys(users).filter((i) => !mine.includes(i) && !has.has(i) && !bans.includes(i) && !users[i].gone).map((i) => [i, users[i].h]);
      await issue(list);
      kept = list.length;
    }
    if (MODES[v]) await one('HSET', 'cfg', 'keymode', v);
    if (kept) return { ...(await modeScreen(users, mine)), toast: 'Включено. Доступ остался у тех, кто уже пользуется: ' + kept };
    return { ...(await modeScreen(users, mine)), toast: 'Готово: ' + MODES[await mode()] };
  }
  if (cmd === 'q') return requestScreen(a);
  if (cmd === 'y' || cmd === 'x') {
    const q = await request(a), open = [B('👤 Открыть', 'uc:' + a), B('🔔 Запросы', 'uk:q:0')];
    if (!q) return { ...(await requestScreen(0)), toast: 'На этот запрос уже ответили' };
    const who = '<b>' + esc(q.h || 'Без имени') + '</b>\n\n' + esc(q.t);
    if (cmd === 'x') {
      await one('HSET', 'ukq', a, JSON.stringify({ ...q, no: Date.now() }));
      return { text: '🚫 Отказано: ' + who, kb: [[B('✅ Всё-таки одобрить', 'uk:y:' + a)], open, [HOME]], toast: 'Отказано' };
    }
    if (!(await granted(a))) { await release(a); await issue([[a, q.h]]); }
    await one('HDEL', 'ukq', a);
    return { text: '✅ Доступ открыт: ' + who + '\n\nВитрина у него откроется сама в течение нескольких минут. После обновлений доступ останется.', kb: [open, [HOME]], toast: 'Одобрено' };
  }
  if (cmd === 'n') {
    if (Number(await one('HLEN', 'uk')) >= MAX_KEYS) return { ...(await listScreen(0)), toast: 'Ключей уже слишком много, удали лишние' };
    const id = crypto.randomBytes(4).toString('hex'), x = { k: text(), at: Date.now(), off: 0, max: 1, ids: {} };
    await redis([['HSET', 'uk', id, JSON.stringify(x)], ['HSET', 'ukx', x.k, id]]);
    return { ...(await card(id, x)), toast: 'Ключ создан' };
  }
  const x = a && parse(await one('HGET', 'uk', a));
  if (cmd === 'l' || !x) return { ...(await listScreen(cmd === 'l' ? a : 0)), ...(cmd === 'l' ? {} : { toast: 'Этого ключа уже нет' }) };
  let toast = '';
  if (cmd === 'off') { x.off = Date.now(); await put(a, x); toast = 'Ключ отключён'; }
  if (cmd === 'on') { x.off = 0; await put(a, x); toast = 'Ключ снова работает'; }
  if (cmd === 'p') { x.max = Math.min(20, Math.max(1, count(x), Number(b) || 1)); await put(a, x); toast = 'Компьютеров по ключу: ' + x.max; }
  if (cmd === 'd') {
    if (count(x)) toast = 'Ключ уже введён, его можно только отключить';
    else { await redis([['HDEL', 'uk', a], ['HDEL', 'ukx', x.k]]); return { ...(await listScreen(0)), toast: 'Ключ удалён' }; }
  }
  return { ...(await card(a, x)), toast };
}
// ключ этой установки: для карточки человека
async function ofUser(inst) {
  const D = await all(), id = Object.keys(D).find((i) => D[i].ids && D[i].ids[inst]);
  return id ? { id, off: !!D[id].off, tail: D[id].k.slice(-4) } : null;
}
module.exports = { norm, find, use, release, mode, act, ofUser, granted, request, ask, requests };
`;

export const UP = String.raw`
const { redis, one, body, send, tg, clip, hasRedis } = require('../lib/hub.js');
const keys = require('../lib/keys.js');
const API = process.env.GH_API || 'https://api.github.com', REPO = '/repos/wlzcaq-crypto/vitrina', FRESH = 300e3;
const parse = (x) => { try { return JSON.parse(x) || null; } catch { return null; } };
const FILES = [
  ['win', 'Windows', /^Vitrina-Setup\.exe$/i],
  ['mac', 'Mac на M1 и новее', /^Vitrina-mac-arm64\.dmg$/i],
  ['intel', 'Mac на Intel', /^Vitrina-mac-x64\.dmg$/i],
  ['linux', 'Linux (AppImage)', /^Vitrina-linux-x86_64\.AppImage$/i],
  ['deb', 'Ubuntu и Debian (.deb)', /^Vitrina-linux-amd64\.deb$/i],
];
const gh = (path, accept, o = {}) => fetch(API + REPO + path, { ...o, headers: { accept, 'user-agent': 'vitrina-hub', ...(process.env.GH_TOKEN ? { authorization: 'Bearer ' + process.env.GH_TOKEN } : {}) }, signal: AbortSignal.timeout(12000) });
// токен GitHub протух: обновления встали бы молча, поэтому раз в сутки пишем автору
async function trouble(code) {
  console.error('GitHub ответил', code);
  if (![401, 403, 404].includes(code) || !(await one('SET', 'ghbad', '1', 'NX', 'EX', 86400))) return;
  await tg('⚠️ Витрина не может раздавать обновления: GitHub ' + (process.env.GH_TOKEN ? 'не принял токен (ответ ' + code + '). Создай новый и вставь' : 'не пускает без токена. Вставь его') + ' в Настройки → «Программа» → «Раздача обновлений».').catch(() => {});
}
async function latest() {
  const was = parse(await one('GET', 'rel'));
  if (was && Date.now() - was.at < FRESH) return was;
  try {
    const r = await gh('/releases/latest', 'application/vnd.github+json');
    if (!r.ok) { await trouble(r.status); return was; }
    const j = await r.json();
    const rel = { at: Date.now(), version: clip(j.tag_name, 20).replace(/^v/i, ''), name: clip(j.name, 120), notes: String(j.body || '').slice(0, 4000), published: j.published_at || '', assets: (j.assets || []).map((a) => ({ id: a.id, name: clip(a.name, 80), size: a.size, digest: a.digest || '' })) };
    await one('SET', 'rel', JSON.stringify(rel));
    return rel;
  } catch (e) { console.error('GitHub:', e.message); return was; }
}
async function link(id) {
  const r = await gh('/releases/assets/' + id, 'application/octet-stream', { redirect: 'manual' });
  const to = r.headers.get('location') || '';
  if (r.body && r.body.cancel) r.body.cancel().catch(() => {});
  if (/^https:\/\/[a-z0-9.-]+\.githubusercontent\.com\//.test(to)) return to;
  await trouble(r.status);
  return '';
}
const ipOf = (req) => clip(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0], 60);
async function slow(req) { const [n] = await redis([['INCR', 'uu:' + ipOf(req)], ['EXPIRE', 'uu:' + ipOf(req), 3600]]); return n > 120; }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function page(res, code, inner) {
  res.statusCode = code;
  for (const [k, v] of [['content-type', 'text/html; charset=utf-8'], ['cache-control', 'no-store'], ['referrer-policy', 'no-referrer'], ['x-robots-tag', 'noindex'], ['content-security-policy', "default-src 'none'; style-src 'unsafe-inline'"]]) res.setHeader(k, v);
  res.end('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Скачать Витрину</title><style>body{margin:0;background:#141414;color:#ededed;font:16px/1.5 system-ui,sans-serif}main{max-width:460px;margin:0 auto;padding:48px 20px}h1{font-size:26px;margin:0 0 8px}p{color:#a8a8a8}a{display:block;margin:10px 0;padding:14px 16px;border:1px solid #333;border-radius:10px;color:#ededed;text-decoration:none}a:first-of-type{background:#e8a33d;border-color:#e8a33d;color:#141414;font-weight:600}code{color:#e8a33d;font-size:18px}</style><main>' + inner + '</main></html>');
}
async function download(req, res) {
  const q = new URL(req.url, 'http://x').searchParams, k = keys.norm(q.get('k')), what = FILES.find((f) => f[0] === q.get('f'));
  if (await slow(req)) return page(res, 429, '<h1>Слишком часто</h1><p>Попробуйте через час.</p>');
  const f = await keys.find(k);
  if (!f || f.x.off) return page(res, 403, '<h1>Ключ не действует</h1><p>Попросите новую ссылку у того, кто дал вам Витрину.</p>');
  const rel = await latest(), has = (x) => rel && rel.assets.find((a) => x[2].test(a.name));
  if (what && has(what)) {
    const to = await link(has(what).id).catch(() => '');
    if (to) { res.statusCode = 302; res.setHeader('location', to); res.setHeader('cache-control', 'no-store'); return res.end(); }
  }
  if (what || !rel) return page(res, 502, '<h1>Файл сейчас не отдаётся</h1><p>Попробуйте чуть позже.</p>');
  page(res, 200, '<h1>Витрина ' + esc(rel.version) + '</h1><p>Выберите свою систему:</p>' + FILES.filter(has).map((x) => '<a href="?k=' + k + '&amp;f=' + x[0] + '">' + x[1] + '</a>').join('') + '<p>После установки откройте Настройки → «Программа» и введите ключ:</p><p><code>' + k + '</code></p>');
}

module.exports = async (req, res) => {
  if (!hasRedis()) return send(res, 200, { ok: false, reason: 'off' });
  try {
    if (req.method === 'GET') return await download(req, res);
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    const b = await body(req), id = String(b.i || '');
    if (!/^[0-9a-f]{24}$/.test(id)) return send(res, 400, { error: 'bad' });
    if (await slow(req)) return send(res, 429, { error: 'slow' });
    const [mine, banRaw, ipBan] = await redis([['HEXISTS', 'ua', id], ['HGET', 'ub', id], ['HGET', 'ubi', ipOf(req)]]);
    if (!mine) {
      const byIp = parse(ipBan), until = (parse(banRaw) || {}).until || 0;
      if ((banRaw && !(until && until <= Date.now())) || (byIp && byIp.until > Date.now())) return send(res, 200, { ok: false, reason: 'blocked' });
      const st = await keys.use(b.k, id, '', false);
      if (st !== 'ok') return send(res, 200, { ok: false, reason: st });
    }
    const rel = await latest();
    if (!rel) return send(res, 200, { ok: false, reason: 'github' });
    if (b.f === undefined) return send(res, 200, { ok: true, rel });
    const a = rel.assets.find((x) => x.id === Number(b.f));
    if (!a) return send(res, 200, { ok: false, reason: 'gone' });
    const url = await link(a.id);
    return send(res, 200, url ? { ok: true, url } : { ok: false, reason: 'github' });
  } catch (e) {
    console.error('up', e && e.message);
    return send(res, 500, { error: 'Сбой, попробуйте позже' });
  }
};
`;
