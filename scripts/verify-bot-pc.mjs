// Бот и компьютер целиком: настоящая программа, настоящий сборщик и браузер, а Telegram и Redis имитируются здесь же.
// Проверяем снимки демо без компьютера, авторассылку, видео (меню), выключение, отмену и сон.
// Питание компьютера не трогаем: VITRINA_POWER_LOG только записывает команду.
// Запуск на Linux без экрана: xvfb-run -a node --test scripts/verify-bot-pc.mjs (браузер в VITRINA_BROWSER).
import { tgBody, tgResult } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { hubFiles, HUB_VERSION } from '../lib/hubsrc.js';

const SECRET = 'fixture-hub', now = Date.now(), DAY = 864e5;
const hub = Object.fromEntries(hubFiles().map((f) => [f.file, f.data]));
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length, EXISTS: (k) => (db.has(k) ? 1 : 0),
  EXPIRE: () => 1, HGET: (k, f) => H(k).get(f) ?? null, HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size,
  RPUSH: (k, ...v) => L(k).push(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; }, EVAL: () => 0,
};
const calls = [], errors = [], mods = {};
let base = '';
function load(file) {
  if (mods[file]) return mods[file].exports;
  const m = (mods[file] = { exports: {} });
  const req = (n) => (n.startsWith('.') ? load(path.posix.join(path.posix.dirname(file), n)) : createRequire(import.meta.url)(n));
  vm.runInNewContext(hub[file], { module: m, require: req, process: { env: { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg' } }, Buffer, URL, FormData, Blob, fetch, console: { error: (...a) => errors.push(a.join(' ')) } });
  return m.exports;
}
const srv = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) return load(p.slice(1) + '.js')(req, res);
  const chunks = []; for await (const c of req) chunks.push(c);
  const buf = Buffer.concat(chunks), type = req.headers['content-type'] || '';
  const v = await tgBody(buf, type);
  const out = (j) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP' && !L('upd').length) await new Promise((r) => setTimeout(r, 200)); return out(v.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return { result: REDIS[c](...a) }; })); }
  const m = p.split('/').pop(); calls.push({ m, v });
  for (const b of (v.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || Buffer.byteLength(b.callback_data) <= 64, JSON.stringify(b));
  if (m === 'sendMediaGroup') return out({ ok: true, result: [{ photo: [{ file_id: 'small' }, { file_id: 'F1' }] }, { photo: [{ file_id: 'F2' }] }] });
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : tgResult(m, calls.length) });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bot-pc-')), POWER = path.join(dir, 'power.log');
const lead = (id, o) => [id, { id, name: id, status: 'new', source: 'manual', city: 'Казань', contacts: { phones: ['79991112233'], telegram: '@' + id }, touches: [], goods: [], notes: '', createdAt: now - DAY, updatedAt: now - DAY, ...o }];
const seed = { leads: Object.fromEntries([lead('cccc0001', { name: 'Барбершоп Борода', kind: 'barber' }), lead('cccc0002', { name: 'Без демо' }), lead('cccc0003', { name: 'Уже писали', status: 'sent', touches: [{ at: now - 3600e3, variant: 'demo', ch: 'tg' }] })]),
  settings: { tgToken: 'fixture', tgOwner: '42', tgApi: base + '/tg', hubUrl: base, hubSecret: SECRET, hubState: { redis: true, tg: true }, hubVersion: HUB_VERSION, tgDigestHour: (new Date().getHours() + 5) % 24, discordRpc: false, outreach: { logged: { tg: now }, watch: false, autoCheck: false, from: 0, to: 24 } } };
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(seed));
const PORT = 20000 + (process.pid % 20000), PC = 'http://127.0.0.1:' + PORT;
let pc = null, log = '';
async function wait(what, fn, sec = 40) { for (let i = 0; i < sec * 5; i++) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw Error('не дождались: ' + what + '\n' + log.slice(-1500)); }
async function on() {
  pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_SHOT_EVERY: '1000', VITRINA_POWER_LOG: POWER, VITRINA_POWER_WAIT: '2500' } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  const t = Date.now(); await wait('синхронизация', () => Number(db.get('draftSnapshotAt')) > t);
}
async function off() { const p = pc; pc = null; await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); }); db.delete('pc'); }
after(() => { pc?.kill('SIGTERM'); srv.closeAllConnections(); srv.close(); });
const api = async (u, body, method = 'POST') => { const r = await fetch(PC + u, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); const j = await r.json(); assert.ok(r.ok, JSON.stringify(j)); return j; };

const chat = { id: 42, type: 'private' }, sig = crypto.createHash('sha256').update(SECRET + ':tg').digest('hex');
let uid = 1;
const hook = (data) => { calls.length = 0; return fetch(base + '/api/tg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': sig }, body: JSON.stringify({ update_id: uid++, callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } }) }); };
const seen = (re) => calls.find((c) => re.test(c.v.text || ''))?.v;
const ask = async (data, re) => { await hook(data); return wait(String(re), () => seen(re)); };
const btn = (s, re) => (s.reply_markup?.inline_keyboard || []).flat().find((b) => re.test(b.text));
const power = () => (fs.existsSync(POWER) ? fs.readFileSync(POWER, 'utf8').trim().split('\n') : []);

test('Снимок демо сам попадает в сборщик, и бот присылает его с выключенным компьютером', async () => {
  await on();
  const r = await api('/api/leads/cccc0001/demo', {});
  await api('/api/leads/cccc0001/demo', { config: r.config }, 'PUT');
  await wait('снимок в сборщике', () => db.has('sh:cccc0001'));
  const x = JSON.parse(db.get('sh:cccc0001'));
  for (const k of ['p', 'd']) { const b = Buffer.from(x[k], 'base64'); assert.equal(b.readUInt16BE(0), 0xffd8); assert.ok(b.length > 20000 && b.length < 400000, k + ' ' + b.length); }
  await wait('пометка в карточке', () => JSON.parse(H('lc').get('cccc0001')).sh, 60);
  await off();
  await ask('l:cccc0001', /Барбершоп/); const s = await ask('ld:cccc0001', /Барбершоп/); assert.equal(btn(s, /📸 Скрин/).text, '📸 Скрин', 'снимок уже в сборщике, ждать компьютер не надо');
  await hook('ds:cccc0001');
  let g = calls.find((c) => c.m === 'sendMediaGroup').v; assert.ok(g.phone.size > 20000); assert.match(g.media, /attach:\/\/desktop/); assert.equal(L('later').length, 0);
  assert.deepEqual(JSON.parse(db.get('sh:cccc0001')), { f: ['F1', 'F2'] });
  await hook('ds:cccc0001'); g = calls.find((c) => c.m === 'sendMediaGroup').v; assert.equal(g.media[0].media, 'F1');
  await hook('ds:cccc0002'); assert.match(calls.find((c) => c.m === 'answerCallbackQuery').v.text, /как только он включится/); assert.equal(L('later').length, 1); db.delete('later');
  assert.deepEqual(errors, []);
});
test('Компьютер включён: скрин и меню видео', async () => {
  await on();
  await hook('ds:cccc0001'); await wait('альбом', () => calls.find((c) => c.m === 'sendMediaGroup'));
  const s = await ask('vd:cccc0001', /Видео демо/); for (const re of [/телефона/, /компьютера/, /Оба/, /Личный ролик/]) assert.ok(btn(s, re));
});
test('Авторассылка: экран, план без отправки, лимиты', async () => {
  let s = await ask('o', /Авторассылка/); assert.match(s.text, /не запущена/); assert.match(s.text, /Telegram: 0 из 15/); assert.match(s.text, /MAX: нет входа/);
  s = await ask('o:new', /Новая рассылка/); assert.match(s.text, /в базе таких 2/);
  s = await ask('o:plan', /План рассылки/); assert.match(s.text, /Уйдёт сообщений: <b>2/); assert.match(btn(s, /Запустить: 2/).callback_data, /^o:go:\d+$/);
  s = await ask('o:go:123', /План рассылки/); assert.equal((await api('/api/outreach')).send.running, false, 'чужой ключ ничего не запускает');
  s = await ask('o:v:daily:-1', /Всего в день: <b>35/); s = await ask('o:v:tg:1', /Telegram: <b>20/); s = await ask('o:first:max', /Сначала пишу в <b>MAX/);
  await hook('o:pause'); assert.match((await wait('ответ', () => calls.find((c) => c.m === 'answerCallbackQuery'))).v.text, /Нет активной очереди/);
});
test('Питание: подтверждение, отмена, старая кнопка, сон, выключение', async () => {
  let s = await ask('pw:off', /Выключить компьютер\?/); assert.match(s.text, /несохранённое/); assert.deepEqual(power(), []);
  const go = btn(s, /Да, выключить/).callback_data;
  await ask('pW:off:' + (Date.now() - 180e3).toString(36), /Выключить компьютер\?/); assert.deepEqual(power(), [], 'кнопка старше двух минут не срабатывает');
  s = await ask(go, /через минуту/); assert.deepEqual(power(), ['off']);
  await ask(btn(s, /Отменить/).callback_data, /Отменил/); assert.deepEqual(power(), ['off', 'cancel']);
  await new Promise((r) => setTimeout(r, 3000)); assert.ok(db.has('pc'), 'после отмены бот на связи');
  s = await ask('pw:sleep', /в сон/); await ask(btn(s, /Да/).callback_data, /засыпает/); await wait('сон', () => power().at(-1) === 'sleep');
  s = await ask('pw:off', /Выключить компьютер\?/); await ask(btn(s, /Да/).callback_data, /через минуту/);
  await wait('бот перешёл на копию базы', () => !db.has('pc')); assert.ok(seen(/сейчас выключится/));
  s = await ask('m', /Компьютер выключен/);
});
test('Обновление: кнопка в меню, какая версия стоит', async () => {
  await off(); await on();
  let s = await ask('pc', /Компьютер/); assert.equal(btn(s, /бновл|бновить/).callback_data, 'pu');
  s = await ask('pu', /Стоит версия/); assert.match(s.text, /каждую минуту/); assert.ok(btn(s, /Проверить ещё раз/));
  assert.deepEqual(errors, []);
});
