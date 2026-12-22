// Бот без компьютера целиком: настоящий сборщик и настоящая программа, а Telegram и Redis имитируются
// на этом же компьютере. Компьютер «выключен» → работаем в боте → «включён» → правки должны оказаться в базе.
import { tgBody, tgResult, SCREEN } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { hubFiles, HUB_VERSION } from '../lib/hubsrc.js';

const SECRET = 'fixture-hub', DAY = 864e5, now = Date.now();
const hub = Object.fromEntries(hubFiles().map((f) => [f.file, f.data]));
// ── Redis ──
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length,
  INCR: (k) => { const n = Number(db.get(k) || 0) + 1; db.set(k, String(n)); return n; }, EXPIRE: () => 1,
  HGET: (k, f) => H(k).get(f) ?? null, HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size, HINCRBY: (k, f, n) => { const v = Number(H(k).get(f) || 0) + n; H(k).set(f, String(v)); return v; },
  RPUSH: (k, ...v) => L(k).push(...v), LPUSH: (k, ...v) => L(k).unshift(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; }, EVAL: () => 0,
};
const run = (cs) => cs.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return REDIS[c](...a); });
// ── Telegram и сборщик ──
const calls = [];
let base = '', failUrl = false;
const mods = {};
function load(file) {
  if (mods[file]) return mods[file].exports;
  const m = (mods[file] = { exports: {} });
  const req = (n) => (n.startsWith('.') ? load(path.posix.join(path.posix.dirname(file), n)) : createRequire(import.meta.url)(n));
  vm.runInNewContext(hub[file], { module: m, require: req, process: { env: { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg' } }, Buffer, URL, fetch, console: { error: (...a) => errors.push(a.join(' ')) } });
  return m.exports;
}
const errors = [];
const srv = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) return load(p.slice(1) + '.js')(req, res);
  const a = []; for await (const c of req) a.push(c);
  const v = await tgBody(Buffer.concat(a), req.headers['content-type']), out = (j) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP' && !L('upd').length) await new Promise((r) => setTimeout(r, 300)); return out(run(v).map((result) => ({ result }))); }
  const m = p.split('/').pop(); calls.push({ m, v });
  if (SCREEN.includes(m)) {
    if (v.text.length > 9000) return out({ ok: false, error_code: 400, description: 'too long' });
    for (const b of (v.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.copy_text || Buffer.byteLength(b.callback_data) <= 64, JSON.stringify(b));
  }
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : tgResult(m, calls.length) });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bot-work-'));
const L0 = (id, o) => [id, { id, name: id, status: 'new', source: 'manual', city: 'Казань', contacts: { phones: ['7999' + String(1000000 + [...id].reduce((n, c) => n * 7 + c.charCodeAt(0), 0) % 9e6)] }, touches: [], notes: '', createdAt: now - 5 * DAY, updatedAt: now - 5 * DAY, ...o }];
const demo = (slug, opens, at) => ({ slug, opens, lastOpenAt: at });
const seed = { leads: Object.fromEntries([
  L0('aaaa0001', { name: 'Новое <А> & Б', createdAt: now - DAY, contacts: { phones: ['79991112233'], telegram: '@novoe', vk: 'https://vk.com/novoe' } }),
  L0('aaaa0002', { name: 'Без контактов', contacts: {} }),
  L0('aaaa0003', { name: 'Пора напомнить', status: 'sent', touches: [{ at: now - 4 * DAY, variant: 'demo', ch: 'wa', auto: true }] }),
  L0('aaaa0004', { name: 'Открывал демо', status: 'sent', demo: demo('hot', 5, now - 3600e3), touches: [{ at: now - DAY, variant: 'mix', ch: 'max' }] }),
  L0('aaaa0005', { name: 'Случайные открытия', status: 'sent', demo: demo('noise', 3, now - 3600e3), touches: [{ at: now - DAY, variant: 'mix' }] }),
  L0('aaaa0006', { name: 'Ответил', status: 'replied', touches: [{ at: now - 2 * DAY, ch: 'max' }], reply: { at: now - DAY, ch: 'max', text: 'Сколько <стоит>?', kind: 'yes' } }),
  L0('aaaa0007', { name: 'Второе новое', createdAt: now - 2 * DAY }),
  L0('aaaa0008', { name: 'На удаление', createdAt: now - 3 * DAY }),
]), settings: { tgToken: 'fixture', tgOwner: '42', tgApi: base + '/tg', hubUrl: base, hubSecret: SECRET, hubState: { redis: true, tg: true }, hubVersion: HUB_VERSION, tgDigestHour: (new Date().getHours() + 5) % 24, tgVercel: true, discordRpc: false } };
let pc = null, log = '';
async function wait(what, fn) { for (let i = 0; i < 150; i++) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw Error('не дождались: ' + what + '\n' + log.slice(-1500)); }
const PORT = 20000 + (process.pid % 20000);
async function on() {
  pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, VITRINA_NO_OPEN: '1' } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  const t = Date.now(); await wait('синхронизация', () => Number(db.get('draftSnapshotAt')) > t);
}
async function off() { const p = pc; await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); }); db.delete('pc'); pc = null; }
const base0 = () => JSON.parse(fs.readFileSync(path.join(dir, FILE), 'utf8')).leads;
const FILE = 'db.json';
fs.writeFileSync(path.join(dir, FILE), JSON.stringify(seed));
after(() => { pc?.kill('SIGKILL'); srv.closeAllConnections(); srv.close(); });

const chat = { id: 42, type: 'private' }, sig = crypto.createHash('sha256').update(SECRET + ':tg').digest('hex');
let uid = 1;
async function hook(u) {
  calls.length = 0;
  await fetch(base + '/api/tg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': sig }, body: JSON.stringify({ update_id: uid++, ...u }) });
  assert.deepEqual(errors, []);
  return { s: calls.filter((c) => SCREEN.includes(c.m)).at(-1)?.v, toast: calls.find((c) => c.m === 'answerCallbackQuery')?.v.text };
}
const tap = (data) => hook({ callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } });
const say = (text) => hook({ message: { text, chat, from: { id: 42 } } });
const btn = (s, re) => (s.reply_markup?.inline_keyboard || []).flat().find((b) => re.test(b.text));

test('Компьютер выключился: в боте есть всё меню', async () => {
  await on(); await off();
  assert.ok(btn((await say('/menu')).s, /Сообщения/)); assert.ok(btn((await tap('mb')).s, /Добавить/));
  const { s } = await tap('mw');
  assert.ok(btn(s, /Писать по очереди · 4$/)); // напомнить + три новых; без контактов не предлагаем
  assert.ok(btn(s, /Кому написать первым · 2$/));
});
test('Очередь спрашивает мессенджер, показывает только его, остальных не трогает', async () => {
  const was = JSON.stringify([...H('li')]);
  let { s } = await tap('wq:all'); assert.match(s.text, /В каком мессенджере/);
  assert.ok(btn(s, /MAX · 4$/)); assert.ok(btn(s, /ВК · 1$/)); assert.ok(btn(s, /Все сразу · 4$/));
  s = (await tap(btn(s, /ВК/).callback_data)).s; assert.match(s.text, /Новое &lt;А&gt;/); assert.match(s.text, /ВКонтакте, в очереди 1/);
  assert.equal(btn(s, /🔵/).url, 'https://vk.me/novoe'); assert.ok(!btn(s, /WhatsApp|Telegram|MAX/)); assert.doesNotMatch(s.text, /🟣/);
  s = (await tap(btn(s, /Пропустить/).callback_data)).s; assert.match(s.text, /остались: 1/); assert.match(s.text, /Без ВКонтакте: 3/);
  s = (await tap(btn(s, /Пройти/).callback_data)).s; assert.match(s.text, /Новое/); assert.ok(!btn(s, /WhatsApp/));
  assert.match((await tap(btn(s, /Мессенджер/).callback_data)).s.text, /В каком/);
  s = (await tap('wq:all.max')).s; assert.match(s.text, /🟣 MAX: <code>\+79/); assert.ok(!btn(s, /WhatsApp|Telegram|🔵/));
  assert.equal(JSON.stringify([...H('li')]), was, 'пропуск ничего не меняет'); assert.equal(L('pend').length, 0);
  // отметка и отмена остаются в том же мессенджере
  s = (await tap('wq:all.vk')).s; s = (await tap(btn(s, /Написал/).callback_data)).s; assert.match(s.text, /ВКонтакте: писать больше некому/);
  s = (await tap(btn(s, /Отменить/).callback_data)).s; assert.match(s.text, /Новое/); assert.ok(!btn(s, /WhatsApp/));
  // копия базы от прежней версии: мессенджеров в строке нет, смотрим карточку
  for (const [k, v] of H('li')) { const x = JSON.parse(v); delete x.mg; H('li').set(k, JSON.stringify(x)); }
  s = (await tap('wq:all.vk')).s; assert.match(s.text, /Новое/);
  s = (await tap(btn(s, /Пропустить/).callback_data)).s; assert.match(s.text, /дошла до конца/);
  H('li').clear(); for (const [k, v] of JSON.parse(was)) H('li').set(k, v);
  for (const k of ['aaaa0001']) { const c = JSON.parse(H('lc').get(k)); assert.equal(c.s, 'new'); }
  db.set('pend', []);
});
test('Очередь: напоминания первыми, текст в ссылке, дальше, отмена, пропуск, отказ', async () => {
  let { s } = await tap('wq:all.any'); assert.match(s.text, /Пора напомнить/); assert.match(s.text, /Напоминание/);
  assert.match(btn(s, /WhatsApp/).url, /^https:\/\/wa\.me\/79\d+\?text=%/);
  const done = btn(s, /Написал/).callback_data;
  let r = await tap(done); s = r.s; assert.match(s.text, /Записал: «Пора напомнить»/); assert.match(s.text, /Новое &lt;А&gt; &amp; Б/); assert.match(s.text, /в очереди 3/);
  assert.match(btn(s, /Telegram/).url, /^https:\/\/t\.me\/novoe\?text=/); assert.equal(btn(s, /ВК/).url, 'https://vk.me/novoe');
  assert.match((await tap(done)).s.text, /Новое/); assert.equal(L('pend').length, 1, 'двойное нажатие не пишет второй раз');
  assert.notEqual((await tap(btn(s, /Другой текст/).callback_data)).s.text, s.text);
  s = (await tap(btn(s, /Отменить/).callback_data)).s; assert.match(s.text, /Пора напомнить/);
  assert.equal(JSON.parse(H('lc').get('aaaa0003')).t, 1);
  s = (await tap(done)).s; const a1 = btn(s, /Написал/).callback_data;
  s = (await tap(btn(s, /Пропустить/).callback_data)).s; assert.match(s.text, /Второе новое/);
  s = (await tap(btn(s, /Отказ/).callback_data)).s; assert.match(s.text, /На удаление/);
  s = (await tap(btn(s, /Пропустить/).callback_data)).s; assert.match(s.text, /остались: 2/);
  s = (await tap(a1)).s; assert.match(s.text, /На удаление/);
});
test('Сообщения: ответ, случайные открытия не показаны, новая заявка без компьютера видна сразу', async () => {
  H('sites').set('hot', 'Открывал демо'); H('opens').set('hot', '5');
  calls.length = 0;
  await fetch(base + '/api/e', { method: 'POST', body: JSON.stringify({ s: 'hot', v: 'x', t: 'lead', text: 'Хочу <сайт>', f: { name: 'Анна' } }) });
  assert.equal(btn(calls.at(-1).v, /карточку/).callback_data, 'sl:hot');
  assert.match((await tap('sl:hot')).s.text, /Открывал демо/);
  let { s } = await say('💬 Сообщения');
  assert.match(s.text, /Сколько &lt;стоит&gt;/); assert.match(s.text, /Анна/); assert.doesNotMatch(s.text, /Случайные/);
  s = (await tap('hi:aaaa0004')).s; assert.match(s.text, /Хочу &lt;сайт&gt;/); assert.match(s.text, /MAX/);
  s = (await tap('hi:aaaa0006')).s; assert.match(s.text, /Сколько &lt;стоит&gt;/);
});
test('Первые открытия демо: молчим, с четвёртого пишем', async () => {
  H('sites').set('noise', 'Случайные'); const got = [];
  for (let i = 0; i < 4; i++) { calls.length = 0; await fetch(base + '/api/e', { method: 'POST', body: JSON.stringify({ s: 'noise', v: 'v' + i, t: 'open' }) }); got.push(calls.length); }
  assert.deepEqual(got, [0, 0, 0, 1]);
});
test('Утренний список: кто открывал и кому напомнить, с текстом, один раз за день', async () => {
  const cron = () => { calls.length = 0; return fetch(base + '/api/cron', { headers: { 'x-hub-key': SECRET } }).then((r) => r.json()); };
  assert.equal((await cron()).sent, true);
  const s = calls.at(-1).v; assert.match(s.text, /Кому написать первым/); assert.match(s.text, /1\. (Открывал демо|Случайные)/); assert.match(s.text, /<code>/);
  assert.match((await tap(btn(s, /Открывал/).callback_data)).s.text, /но не ответили/);
  assert.equal((await cron()).dup, true); assert.equal(calls.length, 0);
});
test('Карточка: напоминание, закреп, сумма, удаление, добавление, задания', async () => {
  let r = await tap('rs:aaaa0006:7'); assert.match(r.toast, /Напомню/); assert.match(r.s.text, /Напомнить/);
  await tap('pn:aaaa0006'); r = await tap('lm:aaaa0006'); assert.ok(btn(r.s, /Открепить/));
  await tap('sm:aaaa0005'); r = await say('много'); assert.match(r.s.text, /Нужно число/); r = await say('15 000 ₽'); assert.match(r.s.text, /15.000 ₽/);
  await tap('dl:aaaa0008'); r = await tap('DL:aaaa0008'); assert.equal(r.toast, 'Удалено');
  await tap('ad'); r = await say('Кофейня Пятница, 8 999 555-44-33, @pyatnica_cafe, Москва, набрать в среду');
  assert.match(r.s.text, /Кофейня Пятница/); assert.match(r.s.text, /Добавлено с телефона/);
  const id = btn(r.s, /Написал/).callback_data.split(':')[1];
  await tap('tc:' + id); await tap('nt:' + id); r = await say('Перезвонить'); assert.match(r.s.text, /Перезвонить/);
  await tap('ad'); assert.match((await say('Другое имя, +79995554433')).s.text, /уже есть в базе/);
  await tap('mc:' + id); await tap('mc:' + id); assert.equal(L('later').length, 1);
  r = await tap('ql'); assert.match(r.s.text, /Проверку сайта.*Пятница/); await tap('qx'); assert.equal(L('later').length, 0);
});
test('Компьютер включился: все правки в базе программы, временем телефона', async () => {
  const touchAt = JSON.parse(H('lc').get('aaaa0001')).lt;
  await on();
  await wait('перенос', () => calls.find((c) => /Перенёс/.test(c.v.text || '')) || L('pend').length === 0 && calls.find((c) => /Перенёс/.test(c.v.text || '')));
  const rep = calls.find((c) => /Перенёс/.test(c.v.text || '')).v.text; assert.doesNotMatch(rep, /Не получилось/, rep);
  await new Promise((r) => setTimeout(r, 800));
  const l = base0(), by = (n) => Object.values(l).find((x) => x.name === n);
  assert.equal(l.aaaa0001.status, 'sent'); assert.equal(l.aaaa0001.touches.length, 1); assert.ok(Math.abs(l.aaaa0001.touches[0].at - touchAt) < 50); assert.ok(l.aaaa0001.touches[0].variant);
  assert.equal(l.aaaa0003.touches.length, 2); assert.equal(l.aaaa0007.status, 'rejected'); assert.ok(!l.aaaa0008);
  assert.ok(l.aaaa0006.pinned); assert.ok(l.aaaa0006.remind.at > now + 6 * DAY); assert.equal(l.aaaa0006.status, 'replied');
  assert.equal(l.aaaa0005.status, 'deal'); assert.equal(l.aaaa0005.deal.price, 15000);
  const c = by('Кофейня Пятница'); assert.equal(c.notes, 'Перезвонить'); assert.equal(c.status, 'sent'); assert.equal(c.city, 'Москва'); assert.equal(c.contacts.telegram, 'pyatnica_cafe');
  assert.ok(![...H('li').keys()].some((k) => k.startsWith('n')), 'временная карточка убрана');
});
test('При включённом компьютере те же кнопки отвечает программа', async () => {
  const ask = async (u, re) => { calls.length = 0; await hook(u); return (await wait(re, () => calls.find((c) => re.test(c.v.text || '')))).v; };
  const cb = (data) => ({ callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } });
  let s = await ask(cb('wq:all'), /В каком мессенджере|Писать больше некому/);
  s = await ask(cb('wq:all.max'), /в очереди|дошла до конца|исать больше некому/);
  s = await ask(cb('fd:all:0'), /Сколько &lt;стоит/); s = await ask(cb('hi:aaaa0003'), /Мы писали/);
  await hook(cb('sm:aaaa0003')); await wait('вопрос', () => calls.find((c) => /сумму/.test(c.v.text || '')));
  s = await ask({ message: { text: '7000', chat, from: { id: 42 } } }, /7.000 ₽/);
});
