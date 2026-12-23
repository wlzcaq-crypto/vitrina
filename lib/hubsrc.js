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
//   /api/up          обновления и установщик по ключу (только у автора программы), см. lib/hubkeys.js
//   GET  /api/relay  программа узнаёт адрес и ключ базы, чтобы забирать сообщения бота напрямую
// База: Upstash Redis из Vercel Storage (переменные KV_REST_API_* подставляет Vercel).

import { hubTgMain, ST_ICON } from './hubtg.js';
import { STATUSES, GROUPS, SITE_FILTERS } from './taxonomy.js';
import { planService } from './bot-search-plan.js';
import { DRAFT_LABELS } from './bot-draft-pack.js';
import { draftScreen } from './bot-draft-view.js';
import { sendContactList } from './bot-contacts.js';
import { botWork, OPEN_NOISE } from './bot-work.js';
import { botMenu, botPaint, REPLY_KB } from './bot-menu.js';
import { EXTRA_NAMES } from './want.js';
import { USERS } from './hubusers.js';
import { KEYS, UP } from './hubkeys.js';
import { phoneHas } from '../public/js/phone-find.js';

export const HUB_VERSION = 29;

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

function body(req, max = 64e3) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve({}); } }
  return new Promise((ok) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > max) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok({}); } });
    req.on('error', () => ok({}));
    req.on('close', () => ok({}));
  });
}
function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(obj));
}
// сравнение за одинаковое время: по скорости ответа ключ не подобрать
function same(a, b) {
  const c = require('crypto'), h = (x) => c.createHash('sha256').update(String(x || '')).digest();
  return c.timingSafeEqual(h(a), h(b));
}
function authed(req) {
  const k = process.env.HUB_SECRET;
  return !!k && (same(req.headers['x-hub-key'], k) || same(req.headers.authorization, 'Bearer ' + (process.env.CRON_SECRET || k)));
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
// экраны бота, общие с программой: ES-модули, поэтому подключаются только когда понадобились
const cloud = () => import('../cloud/lib/cloud/edge.mjs');
// картинки к экранам: лёгкий модуль, остальные экраны из-за него не поднимаем
const pic = () => import('../cloud/lib/cloud/pic.mjs').catch(() => ({ drawPic: () => null }));
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
module.exports = { TG, VERSION, hasRedis, redis, one, body, send, authed, tg, cloud, pic, clip, R_URL, R_TOK };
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
    if (!s || !['open', 'view', 'lead', 'want', 'edit', 'act'].includes(t)) return send(res, 400, { error: 'bad' });
    const [name, soldRaw, cfgRaw] = await redis([['HGET', 'sites', s], ['GET', 'sold'], ['GET', 'botcfg']]);
    if (!name) return send(res, 200, { ok: false, reason: 'unknown-site' });
    const sold = parse(soldRaw, []).includes(s), cfg = parse(cfgRaw, {});
    const ip = clip(req.headers['x-forwarded-for'] || '', 60).split(',')[0];
    // не больше 60 событий с одного адреса за 10 минут. Заявкам свой счёт: человек долго листал демо, и отметки о просмотре не должны съесть его заявку
    const rl = 'rl:' + (t === 'lead' || t === 'want' ? 'q:' : '') + ip + ':' + Math.floor(Date.now() / 600000);
    const [n] = await redis([['INCR', rl], ['EXPIRE', rl, 600]]);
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
      for (const [id, sec] of Object.entries(b.p || {}).slice(0, 22)) if (/^[a-z]{2,12}$/.test(id) && sec > 0) p[id] = Math.min(3600, Math.round(sec));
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
    } else if (t === 'edit') {
      // владелец сам меняет сайт: страница каждый раз присылает весь список «было, стало», мы держим одно сообщение и дописываем его
      if (sold) return send(res, 200, { ok: true });
      const e = (Array.isArray(b.e) ? b.e : []).filter((r) => Array.isArray(r) && /^[a-z]{2,10}(\.\d{1,3})?(\.[a-z]{1,5})?$/.test(r[0])).slice(0, 60).map((r) => [r[0], clip(r[1], 900), clip(r[2], 900)]);
      const c = /^(#[0-9a-f]{6}|[a-z_0-9]{2,20})$/i.test(b.c || '') ? b.c : '', ph = Math.max(0, Math.min(99, Math.round(Number(b.ph)) || 0));
      const key = 'edt:' + s + ':' + v, x = parse(await one('GET', key), {}), sig = JSON.stringify([e, c, ph]);
      if (x.sig === sig && !b.end) return send(res, 200, { ok: true, dup: true });
      x.sid = x.sid || v + '-e' + Date.now().toString(36); x.at = Date.now(); x.on = b.end ? 0 : 1; x.e = e; x.c = c; x.ph = ph; x.st = clip(b.y, 40); x.city = city;
      if (!cfg.noinq) {
        const m = await bot.edit(s, x);
        if (m) x.mid = m.mid; else if (m === null && !x.mid) { x.mid = -1; await tg('«' + name + '» меняет сайт под себя. Правок: ' + (e.length + (c ? 1 : 0) + ph), cardButton(s)); }
      }
      const news = x.sig !== sig || !x.saved;
      x.sig = sig;
      // программе хватает первого раза, каждой минуты и итога
      if (news && (b.end || !x.saved || Date.now() - x.saved > 60000)) { x.saved = Date.now(); ev.x = { sid: x.sid, at: x.at, e, c, ph, st: x.st }; await save(); } else if (news) x.sig = '';
      await redis([['SET', key, JSON.stringify(x), 'EX', 86400]]);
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
    console.error('e', e && e.message); // подробности только в журнал Vercel, посторонним они ни к чему
    return send(res, 500, { error: 'Сбой, попробуйте позже' });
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
  if (author) cmds.push(['HSET', 'ua', b.author, '1']);
  if (author && /^[a-z0-9-]+\.vercel\.app$/.test(req.headers.host || '')) cmds.push(['HSET', 'cfg', 'host', req.headers.host]);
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
  JSON.stringify({ statuses: STATUSES.map((x) => ({ id: x.id, name: x.name })), icons: ST_ICON, draftLabels:DRAFT_LABELS, searchGroups:GROUPS, siteFilters:SITE_FILTERS, openNoise: OPEN_NOISE, replyKb: REPLY_KB }) + ', (' + draftScreen.toString() + '), (' + planService.toString() + '), (' + sendContactList.toString() + '), (' + botWork.toString() + '), (' + phoneHas.toString() + '), (' + botMenu.toString() + '), (' + botPaint.toString() + '));\n';

// Программа на компьютере забирает сообщения бота прямо из базы (BLPOP), без лишних вызовов Vercel.
const RELAY = String.raw`
const { send, authed, hasRedis, R_URL, R_TOK, VERSION } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  if (!hasRedis()) return send(res, 200, { ok: false, redis: false, version: VERSION });
  send(res, 200, { ok: true, redis: true, version: VERSION, url: R_URL, token: R_TOK });
};
`;

// Счёт и договор в PDF. Отдельной функцией: браузер тяжёлый, и если он не запустится, бот продолжит работать.
const PDF = String.raw`
const { body, send, authed } = require('../lib/hub.js');
module.exports = async (req, res) => {
  if (!authed(req)) return send(res, 401, { error: 'key' });
  const { docs } = await body(req, 4e6);
  if (!Array.isArray(docs) || !docs.length || docs.length > 5) return send(res, 400, { error: 'docs' });
  let browser = null;
  try {
    const chromium = (await import('@sparticuz/chromium')).default;
    const puppeteer = await import('puppeteer-core');
    browser = await puppeteer.launch({ args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), executablePath: await chromium.executablePath(), headless: 'shell' });
    const pdf = [];
    for (const html of docs) {
      const page = await browser.newPage();
      await page.setContent(String(html), { waitUntil: 'load', timeout: 20000 });
      await page.evaluate(() => document.fonts.ready.then(() => 1));
      pdf.push(Buffer.from(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })).toString('base64'));
      await page.close();
    }
    send(res, 200, { ok: true, pdf });
  } catch (e) {
    console.error('pdf', e && e.message);
    send(res, 200, { ok: false });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
};
`;

const INDEX = `<!doctype html><meta charset="utf-8"><title>vitrina-hub</title><body style="font:16px system-ui;padding:40px;background:#111;color:#ddd">Сборщик Витрины работает. Здесь ничего смотреть не нужно.</body>`;

/**
 * Файлы сборщика. cloud: ещё и экраны из lib/cloud (их собирает lib/hubcloud.js), тогда боту нужно больше времени на ответ.
 * pdf: функция с браузером и её пакеты; без неё счёт и договор приходят страницей.
 */
export function hubFiles({ cloud = null, pdf = false } = {}) {
  const functions = {
    ...(cloud ? { 'api/tg.js': { maxDuration: 180, includeFiles: 'cloud/**' } } : {}),
    ...(pdf ? { 'api/pdf.js': { maxDuration: 60, includeFiles: 'node_modules/@sparticuz/chromium/**' } } : {}),
  };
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
    { file: 'lib/keys.js', data: KEYS },
    { file: 'api/up.js', data: UP },
    ...(pdf ? [{ file: 'api/pdf.js', data: PDF }] : []),
    ...(cloud || []),
    { file: 'index.html', data: INDEX },
    { file: 'package.json', data: JSON.stringify({ name: 'vitrina-hub', private: true, engines: { node: cloud ? '24.x' : '>=18' }, ...(pdf ? { dependencies: { '@sparticuz/chromium': '158.0.1', 'puppeteer-core': '26.3.0' } } : {}) }, null, 2) },
    { file: 'vercel.json', data: JSON.stringify({ ...(cloud ? { fluid: true, functions } : {}), crons: [{ path: '/api/cron', schedule: '0 6 * * *' }] }, null, 2) },
  ];
}

export { beaconScript, withBeacon } from './beacon.js';
