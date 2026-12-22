// Исходники сборщика «vitrina-hub»: бессерверные функции, которые Витрина
// сама выкладывает в ваш Vercel. Своего хостинга не нужно.
//   POST /api/e      демо-сайт: «открыли», «сейчас смотрят», «заявка», «хочу такой сайт», «нажали позвонить»
//   GET  /api/e?s=   демо-сайт спрашивает, показывать ли владельцу кнопку «Хочу такой сайт»
//   GET  /api/pull   программа забирает новые события (ключ x-hub-key)
//   POST /api/sync   программа присылает список сайтов, напоминания и токен бота
//   POST /api/notify программа просит бота что-то написать
//   GET  /api/cron   раз в день: сводка «пора написать повторно»
//   POST /api/tg     Telegram-бот (webhook): живёт здесь всегда, см. lib/hubtg.js
//   POST /api/u      кто пользуется Витриной (только у автора программы), см. lib/hubusers.js
//   GET  /api/relay  программа узнаёт адрес и ключ базы, чтобы забирать сообщения бота напрямую
// База: Upstash Redis из Vercel Storage (переменные KV_REST_API_* подставляет Vercel).

import { hubTgMain, ST_ICON } from './hubtg.js';
import { STATUSES, GROUPS, SITE_FILTERS } from './taxonomy.js';
import { planService } from './bot-search-plan.js';
import { DRAFT_LABELS } from './bot-draft-pack.js';
import { draftScreen } from './bot-draft-view.js';
import { sendContactList } from './bot-contacts.js';
import { botWork, OPEN_NOISE } from './bot-work.js';
import { wantScript, EXTRA_NAMES } from './want.js';
import { USERS } from './hubusers.js';

export const HUB_VERSION = 14;

const LIB = String.raw`
const VERSION = ${HUB_VERSION};
function envBy(suffix) {
  if (process.env[suffix]) return process.env[suffix];
  const k = Object.keys(process.env).find((x) => x.endsWith('_' + suffix));
  return k ? process.env[k] : '';
}
const R_URL = envBy('KV_REST_API_URL') || envBy('UPSTASH_REDIS_REST_URL');
const R_TOK = envBy('KV_REST_API_TOKEN') || envBy('UPSTASH_REDIS_REST_TOKEN');
const hasRedis = () => !!(R_URL && R_TOK);
const TG = process.env.TG_API || 'https://api.telegram.org';

async function redis(cmds) {
  if (!hasRedis()) throw new Error('no-redis');
  const r = await fetch(R_URL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + R_TOK, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  const out = await r.json();
  return out.map((x) => (x && 'result' in x ? x.result : null));
}
const one = async (...c) => (await redis([c]))[0];

function body(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve({}); } }
  return new Promise((ok) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 64e3) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok({}); } });
    req.on('error', () => ok({}));
  });
}
function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(obj));
}
function authed(req) {
  const k = process.env.HUB_SECRET;
  return !!k && (req.headers['x-hub-key'] === k || req.headers.authorization === 'Bearer ' + (process.env.CRON_SECRET || k));
}
async function tg(text, kb) {
  const [tok, chat] = await redis([['HGET', 'cfg', 'tgToken'], ['HGET', 'cfg', 'tgChat']]);
  if (!tok || !chat) return false;
  const r = await fetch(TG + '/bot' + tok + '/sendMessage', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) }),
  });
  return r.ok;
}
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
module.exports = { TG, VERSION, hasRedis, redis, one, body, send, authed, tg, clip, R_URL, R_TOK };
`;

// Демо-сайт сообщает о себе. Без ключа, поэтому проверяем, что сайт наш.
const E = String.raw`
const { redis, one, body, send, tg, clip, hasRedis } = require('../lib/hub.js');
// кнопка под уведомлением: карточка этого заведения (её находит бот по адресу сайта)
const cardButton = (s) => (Buffer.byteLength(s) <= 60 && !s.includes(':') ? [[{ text: 'Открыть карточку', callback_data: 'sl:' + s }]] : null);
const LABELS = { name: 'Имя', phone: 'Телефон', svc: 'Услуга', extra: 'Пожелания', when: 'Когда' };
const EXTRAS = ${JSON.stringify(EXTRA_NAMES)};
const VISIT = 2700; // вернулся в течение 45 минут: это всё ещё тот же визит
const parse = (x, d) => { try { return JSON.parse(x) || d; } catch { return d; } };
const pack = (x) => ({ sid: x.sid, at: x.at, n: x.n, city: x.city, d: x.d, p: x.p, st: x.st });

// Визит одного человека: собираем время и блоки со всех загрузок страницы.
async function visit(s, v, city) {
  const key = 'vis:' + s + ':' + v;
  let x = parse(await one('GET', key), null);
  if (!x) x = { sid: v + '-' + Date.now().toString(36), at: Date.now(), n: await one('INCR', 'vn:' + s + ':' + v), city, pg: {}, d: 0, p: {}, st: '' };
  x.save = () => redis([['SET', key, JSON.stringify(x), 'EX', VISIT], ['EXPIRE', 'vn:' + s + ':' + v, 7776000]]);
  return x;
}
module.exports = async (req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (!hasRedis()) return send(res, 200, { ok: false, reason: 'no-redis' });
  try {
    if (req.method === 'GET') {
      const slug = clip(new URL(req.url, 'http://x').searchParams.get('s'), 80);
      const [name, sold] = await redis([['HGET', 'sites', slug], ['GET', 'sold']]);
      return send(res, 200, { ok: true, want: !!name && !parse(sold, []).includes(slug) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    const b = await body(req);
    const s = clip(b.s, 80), v = clip(b.v, 40) || 'x', t = clip(b.t, 10);
    if (!s || !['open', 'view', 'lead', 'want', 'act'].includes(t)) return send(res, 400, { error: 'bad' });
    const [name, soldRaw, cfgRaw] = await redis([['HGET', 'sites', s], ['GET', 'sold'], ['GET', 'botcfg']]);
    if (!name) return send(res, 200, { ok: false, reason: 'unknown-site' });
    const sold = parse(soldRaw, []).includes(s), cfg = parse(cfgRaw, {});
    const ip = clip(req.headers['x-forwarded-for'] || '', 60).split(',')[0];
    // не больше 60 событий с одного адреса за 10 минут
    const [n] = await redis([['INCR', 'rl:' + ip], ['EXPIRE', 'rl:' + ip, 600]]);
    if (n > 60) return send(res, 429, { error: 'slow' });
    let city = '';
    try { city = clip(decodeURIComponent(req.headers['x-vercel-ip-city'] || ''), 40); } catch {}
    const ev = { s, t, v, at: Date.now(), city };
    const save = async () => { ev.id = await one('INCR', 'evid'); await redis([['LPUSH', 'ev', JSON.stringify(ev)], ['LTRIM', 'ev', 0, 999]]); };
    const bot = require('./tg.js');

    if (t === 'open') {
      const x = await visit(s, v, city);
      // один человек за 12 часов считается одним открытием
      const fresh = await one('SET', 'seen:' + s + ':' + v, '1', 'NX', 'EX', 43200);
      if (!fresh) { await x.save(); return send(res, 200, { ok: true, dup: true }); }
      ev.ref = clip(b.r, 120);
      await save();
      const cnt = await one('HINCRBY', 'opens', s, 1);
      // первые открытия случаются сами при создании сайта: о них не пишем. Сайт продан: это уже его посетители
      if (cnt > ${OPEN_NOISE} && !sold && !cfg.noopens) {
        x.on = 1;
        const m = await bot.visit(s, name, x, true);
        if (m) Object.assign(x, m);
        else if (m === null) await tg('Открыли демо «' + name + '»' + (city ? ' (' + city + ')' : '') + '. Открытий: ' + cnt, cardButton(s));
      }
      await x.save();
    } else if (t === 'view') {
      // человек листает демо: сколько секунд и какие блоки (присылает сама страница, итог по каждой загрузке)
      const x = await visit(s, v, city), first = x.d < 20;
      const pages = Object.keys(x.pg), k = clip(b.k, 12) || 'x';
      if (!x.pg[k] && pages.length >= 20) return send(res, 200, { ok: true });
      const p = {};
      for (const [id, sec] of Object.entries(b.p || {}).slice(0, 14)) if (/^[a-z]{2,12}$/.test(id) && sec > 0) p[id] = Math.min(3600, Math.round(sec));
      x.pg[k] = [Math.min(3600, Math.max(0, Math.round(Number(b.d)) || 0)), p];
      x.d = 0; x.p = {};
      for (const [d, q] of Object.values(x.pg)) { x.d += d; for (const id in q) x.p[id] = (x.p[id] || 0) + q[id]; }
      x.st = clip(b.y, 40) || x.st;
      x.on = b.on ? 1 : 0;
      // меньше 20 секунд: отдельного сообщения не стоит, только обновляем уже отправленное
      if (!sold && !cfg.noopens && (x.mid || x.d >= 20)) {
        const m = await bot.visit(s, name, x, Number(await one('HGET', 'opens', s)) > ${OPEN_NOISE});
        if (m) Object.assign(x, m);
      }
      await x.save();
      if (x.d >= 20 && (first || !b.on)) { ev.x = pack(x); await save(); }
    } else if (t === 'want') {
      const dup = !(await one('SET', 'want:' + s + ':' + v, '1', 'NX', 'EX', 600));
      if (dup) return send(res, 200, { ok: true, dup: true });
      const x = await visit(s, v, city);
      ev.ch = b.ch === 'call' ? 'call' : 'msg';
      ev.ex = (Array.isArray(b.x) ? b.x : []).map(String).filter((k) => Object.hasOwn(EXTRAS, k)).slice(0, 6);
      ev.st = clip(b.y, 40);
      ev.text = ['Хочет такой сайт, просит ' + (ev.ch === 'call' ? 'позвонить' : 'написать'), ev.ex.length ? 'Дополнительно: ' + ev.ex.map((k) => EXTRAS[k]).join(', ') : '', ev.st ? 'Вид сайта: ' + ev.st : ''].filter(Boolean).join('. ') + '.';
      await save();
      if (!cfg.noinq && !(await bot.want(s, name, ev, x))) await tg('Хотят такой сайт: «' + name + '»\n' + ev.text, cardButton(s));
    } else if (t === 'lead') {
      const f = {};
      for (const [k, x] of Object.entries(b.f || {}).slice(0, 12)) f[clip(k, 30)] = clip(x, 400);
      ev.f = f;
      ev.text = String(b.text == null ? '' : b.text).replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').trim().slice(0, 1500);
      await save();
      const lines = ['Заявка с сайта «' + name + '»'];
      if (ev.text) lines.push(ev.text);
      else for (const [k, x] of Object.entries(f)) if (x) lines.push((LABELS[k] || k) + ': ' + x);
      if (!cfg.noinq) await tg(lines.join('\n'), cardButton(s));
    } else {
      ev.ch = clip(b.ch, 12);
      await save();
    }
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 500, { error: String(e.message || e) });
  }
};
`;

const PULL = String.raw`
const { redis, send, authed, hasRedis, VERSION } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: true, redis: false, events: [], version: VERSION });
  const after = Number(new URL(req.url, 'http://x').searchParams.get('after')) || 0;
  const [list, chat, tok] = await redis([['LRANGE', 'ev', 0, 999], ['HGET', 'cfg', 'tgChat'], ['HGET', 'cfg', 'tgToken']]);
  const all = (list || []).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
  const last = all.length ? all[0].id : 0;
  // база новая (счётчик меньше, чем у программы): отдаём всё, что есть
  const from = last < after ? 0 : after;
  const events = all.filter((e) => e.id > from).reverse();
  send(res, 200, { ok: true, redis: true, tg: !!(chat && tok), version: VERSION, last, reset: from !== after, events });
};
`;

const SYNC = String.raw`
const { redis, one, body, send, authed, tg, hasRedis, clip, VERSION, TG } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: false, redis: false, version: VERSION });
  const b = await body(req);
  const cmds = [];
  if (b.sites && typeof b.sites === 'object') {
    const flat = [];
    for (const [k, v] of Object.entries(b.sites).slice(0, 5000)) flat.push(clip(k, 80), clip(v, 120));
    if (b.replaceSites) cmds.push(['DEL', 'sites']);
    if (flat.length) cmds.push(['HSET', 'sites', ...flat]);
  }
  // проданные сайты: кнопку «Хочу такой сайт» прячем, о посетителях не пишем
  if (Array.isArray(b.sold)) cmds.push(['SET', 'sold', JSON.stringify(b.sold.slice(0, 2000).map((x) => clip(x, 80)))]);
  if (Array.isArray(b.follow)) cmds.push(['SET', 'follow', JSON.stringify(b.follow.slice(0, 300).map((x) => ({ n: clip(x.n, 120), at: Number(x.at) || 0, ph: clip(x.ph, 40) })))], ['SET', 'followAt', String(Date.now())]);
  if (typeof b.tgToken === 'string') cmds.push(b.tgToken ? ['HSET', 'cfg', 'tgToken', clip(b.tgToken, 100)] : ['HDEL', 'cfg', 'tgToken', 'tgChat']);
  if (typeof b.tz === 'string') cmds.push(['HSET', 'cfg', 'tz', clip(b.tz, 60)]);
  if (b.tgChat && /^-?\d{1,20}$/.test(String(b.tgChat))) cmds.push(['HSET', 'cfg', 'tgChat', String(b.tgChat)]);
  // установка автора программы: с неё сборщик начинает принимать отметки пользователей (api/u.js)
  const author = /^[0-9a-f]{24}$/.test(String(b.author || ''));
  if (author) cmds.push(['SADD', 'ua', b.author]);
  if (cmds.length) await redis(cmds);
  const out = { ok: true, redis: true, version: VERSION, ...(author ? { author: true } : {}) };
  // найти чат: пользователь нажал «Старт» у своего бота
  if (b.findChat) {
    const tok = await one('HGET', 'cfg', 'tgToken');
    if (!tok) return send(res, 200, { ...out, tg: false, tgError: 'Нет токена бота' });
    const me = await fetch(TG + '/bot' + tok + '/getMe').then((r) => r.json()).catch(() => ({}));
    if (!me.ok) return send(res, 200, { ...out, tg: false, tgError: 'Telegram не принял токен. Скопируйте его из @BotFather ещё раз' });
    const up = await fetch(TG + '/bot' + tok + '/getUpdates?limit=50').then((r) => r.json()).catch(() => ({}));
    const msgs = (up.result || []).map((u) => u.message || u.my_chat_member || u.edited_message).filter(Boolean);
    const chat = msgs.length ? msgs[msgs.length - 1].chat : null;
    if (chat && chat.type === 'private') await one('HSET', 'cfg', 'tgChat', String(chat.id));
    const saved = await one('HGET', 'cfg', 'tgChat');
    if (!saved) return send(res, 200, { ...out, tg: false, bot: me.result.username, tgError: 'Откройте @' + me.result.username + ' в Telegram, нажмите «Старт» и проверьте ещё раз' });
    const sent = await tg('Витрина на связи. Сюда будут приходить открытия демо, заявки с сайтов и утренняя сводка, кому пора написать повторно.');
    return send(res, 200, { ...out, tg: sent, bot: me.result.username });
  }
  const [chat, tok] = await redis([['HGET', 'cfg', 'tgChat'], ['HGET', 'cfg', 'tgToken']]);
  send(res, 200, { ...out, tg: !!(chat && tok) });
};
`;

const NOTIFY = String.raw`
const { body, send, authed, tg, clip, hasRedis } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: false, redis: false });
  const b = await body(req);
  send(res, 200, { ok: await tg(clip(b.text, 3500)) });
};
`;

// Vercel Hobby: расписание раз в день, точность ±59 минут. 06:00 UTC это 9:00 по Москве.
const CRON = String.raw`
const { one, redis, send, authed, tg, hasRedis } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: false });
  await require('./u.js').clean().catch(() => {});
  let list = [];
  try { list = JSON.parse((await one('GET', 'follow')) || '[]'); } catch {}
  const now = Date.now();
  const [n, snapAt, followAt, cf] = await redis([['HLEN', 'li'], ['GET', 'draftSnapshotAt'], ['GET', 'followAt'], ['GET', 'botcfg']]);
  let cfg = {};
  try { cfg = JSON.parse(cf || '{}') || {}; } catch {}
  if (cfg.nodigest) return send(res, 200, { ok: true, off: true });
  // сводку за день шлёт кто-то один: программа или сборщик
  if (!(await one('SET', 'digest:' + new Date(now).toISOString().slice(0, 10), '1', 'NX', 'EX', 90000))) return send(res, 200, { ok: true, dup: true });
  // копия базы бота свежее списка: в ней уже учтено всё, что отметили с телефона без компьютера
  if (n && Number(snapAt) > (Number(followAt) || 0) - 2 * 36e5) return send(res, 200, { ok: true, sent: await require('./tg.js').digest() });
  const due = list.filter((x) => x.at && x.at <= now + 12 * 36e5).sort((a, b) => a.at - b.at);
  if (!due.length) return send(res, 200, { ok: true, due: 0 });
  const lines = due.slice(0, 25).map((x) => '• ' + x.n + (x.at > now ? ' (сегодня)' : ''));
  const more = due.length > 25 ? '\nи ещё ' + (due.length - 25) : '';
  await tg('Пора написать повторно (' + due.length + '):\n' + lines.join('\n') + more + '\n\nТексты уже готовы в Витрине: «Напоминания».');
  send(res, 200, { ok: true, due: due.length });
};
`;

// Бот: функция из lib/hubtg.js выкладывается текстом, вместе со списком статусов.
const TGBOT = 'const H = { ...require(\'../lib/hub.js\'), usersAct: (d) => require(\'./u.js\').act(d) };\nmodule.exports = (' + hubTgMain.toString() + ')(H, ' +
  JSON.stringify({ statuses: STATUSES.map((x) => ({ id: x.id, name: x.name })), icons: ST_ICON, draftLabels:DRAFT_LABELS, searchGroups:GROUPS, siteFilters:SITE_FILTERS, openNoise: OPEN_NOISE }) + ', (' + draftScreen.toString() + '), (' + planService.toString() + '), (' + sendContactList.toString() + '), (' + botWork.toString() + '));\n';

// Программа на компьютере забирает сообщения бота прямо из базы (BLPOP), без лишних вызовов Vercel.
const RELAY = String.raw`
const { send, authed, hasRedis, R_URL, R_TOK, VERSION } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: false, redis: false, version: VERSION });
  send(res, 200, { ok: true, redis: true, version: VERSION, url: R_URL, token: R_TOK });
};
`;

const INDEX = `<!doctype html><meta charset="utf-8"><title>vitrina-hub</title><body style="font:16px system-ui;padding:40px;background:#111;color:#ddd">Сборщик Витрины работает. Здесь ничего смотреть не нужно.</body>`;

export function hubFiles() {
  return [
    { file: 'lib/hub.js', data: LIB },
    { file: 'api/e.js', data: E },
    { file: 'api/pull.js', data: PULL },
    { file: 'api/sync.js', data: SYNC },
    { file: 'api/notify.js', data: NOTIFY },
    { file: 'api/cron.js', data: CRON },
    { file: 'api/tg.js', data: TGBOT },
    { file: 'api/relay.js', data: RELAY },
    { file: 'api/u.js', data: USERS },
    { file: 'index.html', data: INDEX },
    { file: 'package.json', data: JSON.stringify({ name: 'vitrina-hub', private: true, engines: { node: '>=18' } }, null, 2) },
    { file: 'vercel.json', data: JSON.stringify({ crons: [{ path: '/api/cron', schedule: '0 6 * * *' }] }, null, 2) },
  ];
}

// Скрипт, который вставляется в опубликованный демо-сайт.
// Сам владелец (ссылка из программы с #v-owner) не считается.
// Время считаем, только пока вкладка открыта и человек сам листает: роботы и забытые вкладки не в счёт.
function beacon(H, S) {
  try {
    var L = localStorage, d = document;
    if (location.hash.indexOf('v-owner') > -1) { L.vOwner = '1'; history.replaceState(null, '', location.pathname + location.search); }
    var own = !!L.vOwner, v = L.vVid || (L.vVid = Math.random().toString(36).slice(2, 12));
    var go = function (o) {
      o.s = S; o.v = v; var b = JSON.stringify(o);
      try { if (navigator.sendBeacon && navigator.sendBeacon(H, new Blob([b], { type: 'text/plain' }))) return; } catch (e) {}
      try { fetch(H, { method: 'POST', body: b, keepalive: true, mode: 'no-cors', headers: { 'content-type': 'text/plain' } }); } catch (e) {}
    };
    var T = 0, P = {}, act = 0, was = '', k = Math.random().toString(36).slice(2, 8), FIRST = 20, nextAt = FIRST;
    // кнопки «Хочу такой сайт» (lib/want.js) пользуются этим же каналом
    window.__vh = {
      owner: own,
      note: function (id) { P[id] = (P[id] || 0) + 1; },
      ask: function (o) { o.s = S; o.v = v; return fetch(H, { method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'text/plain' } }).then(function (r) { return r.json(); }).then(function (r) { return !!r.ok; }).catch(function () { return false; }); },
      live: function () { return fetch(H + '?s=' + encodeURIComponent(S)).then(function (r) { return r.json(); }).then(function (r) { return !!r.want; }).catch(function () { return false; }); },
    };
    if (own) return;
    go({ t: 'open', r: document.referrer.slice(0, 120) });

    var human = function (e) { if (e.isTrusted) act = Date.now(); };
    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (x) { addEventListener(x, human, { passive: true, capture: true }); });
    var where = function () {
      var y = innerHeight * 0.45, a = d.querySelectorAll('section');
      for (var i = 0; i < a.length; i++) { var r = a[i].getBoundingClientRect(); if (r.top <= y && r.bottom > y) return /^[a-z]{2,12}$/.test(a[i].id) ? a[i].id : a[i].classList.contains('hero') ? 'top' : ''; }
      return '';
    };
    var tell = function (on) {
      if (T < 3) return;
      var o = { t: 'view', k: k, d: T, p: P, on: on, y: d.documentElement.dataset.styleName || '' }, sig = JSON.stringify(o);
      if (sig !== was) { was = sig; go(o); }
    };
    if (!navigator.webdriver) setInterval(function () {
      if (d.hidden || Date.now() - act > 60000) return;
      T++;
      if (!d.querySelector('dialog[open]')) { var w = where(); if (w) P[w] = (P[w] || 0) + 1; }
      if (T >= nextAt) { nextAt = T * 3; tell(1); }
    }, 1000);
    d.addEventListener('visibilitychange', function () { if (d.hidden) tell(0); });
    addEventListener('pagehide', function () { tell(0); });

    var last = 0, pend = null;
    var fin = function (txt) { if (!pend) return; var f = pend; pend = null; go(txt ? { t: 'lead', text: txt.slice(0, 1500), f: f } : { t: 'lead', f: f }); };
    var wo = window.open;
    window.open = function (u) { try { var m = String(u || '').match(/[?&]text=([^&]*)/); if (pend && m) fin(decodeURIComponent(m[1].replace(/\+/g, ' '))); } catch (e) {} return wo.apply(window, arguments); };
    try { var cb = navigator.clipboard, wt = cb && cb.writeText; if (wt) cb.writeText = function (x) { if (pend) fin(String(x)); return wt.apply(cb, arguments); }; } catch (e) {}
    d.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-send],a[href]');
      if (!t || t.closest('.vwd')) return;
      var f = t.closest('form');
      if (f && t.hasAttribute('data-send')) {
        if (Date.now() - last < 3000) return;
        last = Date.now(); var q = {};
        try { new FormData(f).forEach(function (x, n) { if (typeof x == 'string' && x.trim()) q[n] = x.slice(0, 300); }); } catch (_) {}
        var on = [].map.call(f.querySelectorAll('.chip.on'), function (c) { return c.textContent.trim(); });
        if (on.length) q.when = on.join(', ');
        pend = q; setTimeout(function () { fin(''); }, 600); return;
      }
      var h = t.getAttribute('href') || '', ch = /^tel:/.test(h) ? 'call' : /wa\.me|whatsapp/.test(h) ? 'wa' : /t\.me/.test(h) ? 'tg' : /vk\.com/.test(h) ? 'vk' : '';
      if (ch) go({ t: 'act', ch: ch });
    }, true);
  } catch (e) {}
}
export function beaconScript(hubUrl, slug) {
  const H = JSON.stringify(String(hubUrl).replace(/\/$/, '') + '/api/e');
  return `<script>(${beacon.toString()})(${H},${JSON.stringify(slug)});</script>`;
}

/** Маячок и кнопки для владельца. offer: wantOffer() из lib/want.js, null без кнопок. */
export function withBeacon(html, hubUrl, slug, offer = null) {
  if (!hubUrl || !slug || !html) return html;
  const tag = beaconScript(hubUrl, slug) + wantScript(offer);
  return html.includes('</body>') ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => tag + '</body>') : html + tag;
}
