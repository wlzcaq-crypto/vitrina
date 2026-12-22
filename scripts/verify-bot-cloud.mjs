// Бот без компьютера: демо, ответ нейросети, счёт и договор, заказ, реквизиты, статистика. Сборщик настоящий и работает
// из тех файлов, которые программа выложила бы в Vercel; Telegram, Redis, Vercel и нейросеть имитируются здесь же.
// Настоящий PDF: HUB_MODULES=<папка node_modules с puppeteer-core и @sparticuz/chromium>.
import { tgBody, tgResult, SCREEN } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';

const ROOT = path.join(import.meta.dirname, '..'), SECRET = 'fixture-hub', AI_KEY = 'fixture-ai-key-0001', TOKEN = 'fixture-vercel-token', DAY = 864e5, now = Date.now();
// ── Redis ──
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length, EXISTS: (k) => (db.has(k) ? 1 : 0),
  INCR: (k) => { const n = Number(db.get(k) || 0) + 1; db.set(k, String(n)); return n; }, EXPIRE: () => 1,
  HGET: (k, f) => H(k).get(f) ?? null, HMGET: (k, ...f) => f.map((x) => H(k).get(x) ?? null), HEXISTS: (k, f) => (H(k).has(f) ? 1 : 0), HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size,
  RPUSH: (k, ...v) => L(k).push(...v), LPUSH: (k, ...v) => L(k).unshift(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; }, EVAL: () => 0,
};
const run = (cs) => cs.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return REDIS[c](...a); });

// ── Telegram, нейросеть, Vercel ──
const calls = [], files = [], asked = [], sites = new Map(), envs = [], hubDeploys = [], ALL = [];
let base = '', hubDir = '', failAi = false, failPdfBuild = true;
const read = async (req) => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a); };
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (p.startsWith('/api/') && !fs.existsSync(hubDir + p + '.js')) { res.writeHead(404); return res.end(); }
  if (p.startsWith('/api/')) return createRequire(hubDir + '/x.js')(hubDir + p + '.js')(req, res);
  const raw = await read(req), out = (j, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (p.startsWith('/site/')) { const h = sites.get(p.slice(6)); res.writeHead(h ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); return res.end(h || ''); }
  if (/sendDocument$/.test(p)) {
    const f = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData();
    files.push({ name: f.get('document').name, buf: Buffer.from(await f.get('document').arrayBuffer()) });
    return out({ ok: true, result: { message_id: 1 } });
  }
  const v = await tgBody(raw, req.headers['content-type']);
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP' && !L('upd').length) await new Promise((r) => setTimeout(r, 300)); return out(run(v).map((result) => ({ result }))); }
  if (p === '/ai/chat/completions') {
    assert.equal(req.headers.authorization, 'Bearer ' + AI_KEY);
    const sys = v.messages[0].content, usr = v.messages.at(-1).content; asked.push(usr);
    if (failAi) return out({ error: { message: 'Incorrect API key provided: ' + AI_KEY } }, 401);
    return out({ choices: [{ message: { content: JSON.stringify(/копирайтер/.test(sys) ? { tagline: 'Кофе у парка', sub: 'Заходите утром', about: ['Варим кофе с восьми утра.'] } : { text: /Пожелание/.test(usr) ? 'Скидки нет, но можно частями.' : 'Сайт стоит 4 990 ₽. Показать пример?', note: '' }) } }] });
  }
  if (p.startsWith('/vercel/')) {
    assert.equal(req.headers.authorization, 'Bearer ' + TOKEN);
    if (/\/env$/.test(p) && req.method === 'POST') { for (const e of v) { const i = envs.findIndex((x) => x.key === e.key); if (i >= 0) envs.splice(i, 1); envs.push({ id: 'env' + e.key, ...e }); } return out({}); }
    if (/\/env$/.test(p)) return out({ envs });
    if (/\/env\//.test(p)) { envs.splice(envs.findIndex((e) => e.id === p.split('/').pop()), 1); return out({}); }
    if (/deployments$/.test(p) && v.name === 'vitrina-hub') { hubDeploys.push(v.files); const pdf = v.files.some((f) => f.file === 'api/pdf.js'); return out({ id: 'dpl_hub', readyState: pdf && failPdfBuild ? 'ERROR' : 'READY', alias: ['vitrina-hub.vercel.app'] }); }
    if (/deployments$/.test(p)) { const host = v.name + '.vercel.app'; sites.set(host, v.files[0].data); return out({ id: 'dpl_' + v.name.replace(/\W/g, ''), url: 'u-' + host, projectId: 'prj_1', target: 'production' }); }
    const id = p.split('/').pop(), host = [...sites.keys()].find((h) => 'dpl_' + h.replace('.vercel.app', '').replace(/\W/g, '') === id);
    return out(host ? { id, readyState: 'READY', target: 'production', aliasAssigned: true, alias: [host], url: 'u-' + host, projectId: 'prj_1' } : {});
  }
  const m = p.split('/').pop(); calls.push({ m, v }); ALL.push(v);
  if (SCREEN.includes(m)) {
    if (v.text.length > 9000) return out({ ok: false, error_code: 400, description: 'too long' });
    for (const b of (v.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.copy_text || (b.callback_data && Buffer.byteLength(b.callback_data) <= 64), JSON.stringify(b));
  }
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : tgResult(m, calls.length) });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;
process.env.FAKE_NET = base;
await import('./fake-net.mjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bot-cloud-'));
const L0 = (id, o) => [id, { id, name: id, status: 'new', source: 'manual', kind: 'cafe', group: 'food', rubrics: [], city: 'Казань', address: 'ул. Мира, 1', contacts: { phones: ['7999' + String(1000000 + Number(id.slice(-4)))], telegram: 'cafe_' + id }, contactsKnown: true, links: {}, touches: [], notes: '', createdAt: now - 5 * DAY, updatedAt: now - 5 * DAY, ...o }];
const seed = { docSeq: 6, leads: Object.fromEntries([
  L0('aaaa0001', { name: 'Кофейня <Пар>' }),
  L0('aaaa0002', { name: 'Вторая', status: 'sent', touches: [{ at: now - DAY, variant: 'demo', ch: 'tg', ab: 'demo,mix' }] }),
  L0('aaaa0003', { name: 'Третья', status: 'sent', touches: [{ at: now - DAY, variant: 'mix', ch: 'max', ab: 'demo,mix' }] }),
]), settings: { tgToken: 'fixture', tgOwner: '42', tgApi: base + '/tg', hubUrl: base, hubSecret: SECRET, hubState: { redis: true, tg: true }, hubVersion: 1, tgDigestHour: (new Date().getHours() + 5) % 24, discordRpc: false, vercelToken: TOKEN, aiProvider: 'custom', aiUrl: base + '/ai', aiModels: { custom: 'fixture-model' }, customAiKey: AI_KEY, senderName: 'Проверка', bizName: 'Проверка П. П.', priceFrom: 4990, priceSupport: 490 } };
let pc = null, log = '';
async function wait(what, fn) { for (let i = 0; i < 150; i++) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw Error('не дождались: ' + what + '\n' + log.slice(-1500)); }
const PORT = 20000 + (process.pid % 20000);
async function on() {
  pc = spawn(process.execPath, ['--import', path.join(ROOT, 'scripts/fake-net.mjs'), 'server.js'], { cwd: ROOT, env: { ...process.env, TZ: '', AI_CONF: '', DEMO_TOKEN: '', PORT: String(PORT), VITRINA_DATA_DIR: dir, VITRINA_NO_OPEN: '1' } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  const t = Date.now(); await wait('синхронизация', () => Number(db.get('draftSnapshotAt')) > t);
}
async function off() { const p = pc; await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); }); db.delete('pc'); pc = null; }
const local = (p, o = {}) => fetch(`http://127.0.0.1:${PORT}${p}`, { method: o.method || 'GET', headers: { 'content-type': 'application/json' }, body: o.body && JSON.stringify(o.body) }).then((r) => r.json());
const saved = () => JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(seed));
/** Разложить последний выложенный сборщик по файлам и «запустить» его с переменными, которые прислала программа. */
function install(list) {
  hubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-hub-'));
  for (const f of list) { const p = path.join(hubDir, f.file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(f.data, f.encoding || 'utf8')); }
  if (process.env.HUB_MODULES) fs.symlinkSync(process.env.HUB_MODULES, path.join(hubDir, 'node_modules'));
  for (const k of ['AI_CONF', 'DEMO_TOKEN']) delete process.env[k];
  for (const e of envs) process.env[e.key] = e.value;
}
Object.assign(process.env, { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg', HUB_BASE: base });
{ const { hubFiles } = await import('../lib/hubsrc.js'); install(hubFiles()); }
const errors = [], realError = console.error; console.error = (...a) => { errors.push(a.join(' ')); };
after(() => { pc?.kill('SIGKILL'); srv.closeAllConnections(); srv.close(); console.error = realError; });

const chat = { id: 42, type: 'private' }, sig = crypto.createHash('sha256').update(SECRET + ':tg').digest('hex');
let uid = 1;
async function hook(u, id = uid++) {
  calls.length = 0;
  const r = await fetch(base + '/api/tg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': sig }, body: JSON.stringify({ update_id: id, ...u }) }).then((x) => x.json());
  return { r, s: calls.filter((c) => SCREEN.includes(c.m)).at(-1)?.v, toast: calls.find((c) => c.m === 'answerCallbackQuery' && c.v.text)?.v.text };
}
const cb = (data) => ({ callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } });
const tap = (data) => hook(cb(data)), say = (text) => hook({ message: { text, chat, from: { id: 42 } } });
const btn = (s, re) => (s.reply_markup?.inline_keyboard || []).flat().find((b) => re.test(b.text));

test('«Проверить»: сборщик выложен вместе с экранами, ключи в переменных Vercel, PDF не собрался, но бот цел', async () => {
  await on();
  const r = await local('/api/hub/check', { method: 'POST', body: {} });
  assert.equal(r.ok, true, r.message); assert.equal(r.state.deployError, '');
  assert.equal(hubDeploys.length, 2); assert.ok(!hubDeploys[1].some((f) => f.file === 'api/pdf.js')); assert.ok(hubDeploys[0].some((f) => f.file === 'api/pdf.js'));
  assert.deepEqual(envs.map((e) => e.key).sort(), ['AI_CONF', 'DEMO_TOKEN']);
  for (const f of hubDeploys.flat()) assert.ok(!f.data.includes(AI_KEY) && !f.data.includes(TOKEN), f.file);
  assert.equal(r.settings.hubKeysHash, '');
  install(hubDeploys[process.env.HUB_MODULES ? 0 : 1]);
  await wait('полные карточки', () => H('lf').size === 3);
  // второй раз те же ключи не перекладываем
  failPdfBuild = false; const was = envs.slice(); await local('/api/hub/check', { method: 'POST', body: {} }); assert.equal(hubDeploys.length, 3); assert.deepEqual(envs, was);
  await wait('синхронизация', () => db.has('cset'));
  await new Promise((x) => setTimeout(x, 1500));
  await off();
});
test('Демо: список, вид, готовая ссылка, тексты нейросети; повтор обновления не делает второй раз', async () => {
  let { s } = await say('/menu'); assert.ok(btn(s, /Сделать демо/)); assert.ok(btn(s, /Заказы/)); s = (await tap('cfg')).s; assert.ok(btn(s, /Реквизиты/));
  s = (await tap('cd')).s; assert.ok(btn(s, /Кофейня/), s.text);
  s = (await tap(btn(s, /Кофейня/).callback_data)).s; assert.match(s.text, /Кофейня &lt;Пар&gt;/); assert.ok(s.reply_markup.inline_keyboard.flat().length >= 6);
  const look = s.reply_markup.inline_keyboard.flat().find((b) => /^cd:aaaa0001:1$/.test(b.callback_data));
  const id = uid++; const r = await hook(cb(look.callback_data), id); s = r.s;
  assert.match(s.text, /Демо готово/, s.text + errors.join('\n')); assert.doesNotMatch(s.text, /шаблона/);
  const host = s.text.match(/https:\/\/(\S+\.vercel\.app)/)[1], html = sites.get(host);
  assert.match(html, /Кофе у парка/); assert.ok(html.includes(base + '/api/e') || html.includes('/api/e')); assert.ok(H('sites').size);
  const n = sites.size; assert.equal((await hook(cb(look.callback_data), id)).r.dup, true); assert.equal(sites.size, n);
  s = (await tap('l:aaaa0001')).s; assert.ok(s.text.includes(host)); assert.match(s.text, /Статус: <b>Демо/); assert.ok(btn((await tap('ld:aaaa0001')).s, /Сменить вид/));
  s = (await tap('bm:aaaa0001')).s; assert.ok(s);
  // другой вид: тексты прежние, нейросеть не спрашиваем
  const q = asked.length; s = (await tap('cd:aaaa0001:2')).s; assert.match(s.text, /Демо готово/); assert.equal(asked.length, q); assert.match(sites.get(host), /Кофе у парка/); assert.notEqual(sites.get(host), html);
});
test('Ответ клиенту: вставили, получили текст, другой вариант, пожелание, отправил', async () => {
  let r = await say('Здравствуйте, а сколько это будет стоить, и можно ли скидку?'); assert.ok(btn(r.s, /ответ клиента/));
  r = await tap('ca'); assert.ok(btn(r.s, /Вторая/)); r = await tap('ca:aaaa0002');
  assert.match(r.s.text, /Сайт стоит 4 990/, r.s.text); assert.match(asked.at(-1), /можно ли скидку/); assert.match(btn(r.s, /Telegram/).url, /\?text=%/);
  r = await tap('ca:aaaa0002:n'); assert.match(asked.at(-1), /не подошёл/);
  await tap('ca:aaaa0002:h'); r = await say('скидки нет'); assert.match(r.s.text, /можно частями/);
  r = await tap('ca:aaaa0002:s'); assert.match(r.toast, /ответили/);
  r = await tap('l:aaaa0002'); assert.match(r.s.text, /Ответили/);
  failAi = true; await tap('ca:aaaa0003'); r = await say('Интересно, расскажите'); failAi = false;
  assert.match(r.s.text, /не получился/); assert.ok(!r.s.text.includes(AI_KEY));
});
test('Реквизиты и цены из бота, опечатки, ИНН', async () => {
  let r = await tap('ce'); assert.ok(btn(r.s, /Реквизиты/)); assert.match(r.s.text, /только в программе/);
  await tap('ce:f:1:1'); r = await say('123'); assert.match(r.s.text, /10 или 12/); r = await say('500100732259'); assert.match(r.s.text, /500100732259/, r.s.text);
  r = await tap('ce:f:1:2'); assert.match(r.s.text, /Статус: <b>ИП/);
  await tap('ce:ta'); r = await say('123'); assert.match(r.s.text, /⚠️/); r = await say('+7 900 000-00-00, Сбербанк, Т-Банк, Проверка П.'); assert.match(r.s.text, /\+7 900 000-00-00 · Сбербанк, Т-Банк · Проверка П\./, r.s.text);
  await tap('ce:f:2:0'); r = await say('много'); assert.match(r.s.text, /Нужно число/); r = await say('5 500 ₽'); assert.match(r.s.text, /5.500/);
  r = await tap('ce:pl'); assert.match(r.s.text, /Прайс/); await tap('ce:pr:services:0'); r = await say('7777'); assert.match(r.s.text, /7.777/, r.s.text);
  r = await tap('ce:f:5:3'); assert.ok(btn(r.s, /▫️ Утренняя/)); assert.equal(JSON.parse(db.get('botcfg')).nodigest, 1);
  await tap('ce:e:aaaa0003:5'); r = await say('8 900 111-22-33, 89001112234'); assert.match(r.s.text, /79001112233, 79001112234/, r.s.text);
  await tap('ce:e:aaaa0003:2'); await say('ул. Новая, 5');
});
test('Заказ: договор и счёт файлами, шаги, оплата, материалы, обслуживание', async () => {
  let r = await tap('co:aaaa0002'); assert.match(r.s.text, /ещё не начат/);
  await tap('ce:e:aaaa0002:13'); await say('12000'); files.length = 0;
  r = await tap('co:aaaa0002:b'); assert.match(r.s.text, /Договор № 7/, r.s.text + errors.join('\n')); assert.match(r.s.text, /Счёт № 8/);
  assert.equal(files.length, 3); const ext = process.env.HUB_MODULES ? 'pdf' : 'html';
  assert.ok(files.every((f) => f.name.endsWith('.' + ext)), files.map((f) => f.name).join());
  if (ext === 'pdf') { assert.ok(files.every((f) => f.buf.subarray(0, 4).toString() === '%PDF')); if (process.env.OUT) for (const f of files) fs.writeFileSync(path.join(process.env.OUT, f.name), f.buf); }
  else assert.match(files[1].buf.toString(), /500100732259/);
  r = await tap('co:aaaa0002:d:o'); assert.match(r.s.text, /Договор № 7/); assert.match(r.s.text, /Счёт № 8/, 'второй раз те же номера');
  r = await tap('co:aaaa0002'); r = await tap(btn(r.s, /Отправил/).callback_data); assert.match(r.s.text, /✅ Документы отправлены/);
  r = await tap('co:aaaa0002:t'); assert.match(r.s.text, /<code>/);
  r = await tap('co:aaaa0002:p'); r = await tap(btn(r.s, /Предоплата 6/).callback_data); assert.match(r.s.text, /получено <b>6.000/);
  r = await tap('co:aaaa0002:i:logo'); assert.ok(btn(r.s, /✅ Логотип/));
  r = await tap('co:aaaa0002:c'); assert.match(r.s.text, /Обслуживание 490/);
  r = await tap('co'); assert.match(r.s.text, /Вторая/);
  r = await tap('cs'); assert.match(r.s.text, /Получено за месяц: <b>6.000/, r.s.text); assert.match(r.s.text, /Мало данных/);
  await tap('cd:zzz'); r = await tap('co:zzz'); assert.match(r.s.text, /уже нет/);
});
test('Заведение, добавленное с телефона: сразу делаем демо', async () => {
  await tap('ad'); let r = await say('Барбершоп Усы, 8 999 555-44-33, Москва'); const id = btn(r.s, /демо/).callback_data.split(':')[1];
  r = await tap(`cd:${id}:a`); assert.match(r.s.text, /Демо готово/, r.s.text);
});
test('Компьютер включился: правки в базе, то, что новее в программе, не затёрто', async () => {
  // в программе успели поменять адрес, пока правка из бота лежала в очереди
  const f = path.join(dir, 'db.json'), d = saved(); d.leads.aaaa0003.address = 'ул. Своя, 9'; fs.writeFileSync(f, JSON.stringify(d));
  calls.length = 0; await on();
  const rep = (await wait('перенос', () => calls.find((c) => /Перенёс/.test(c.v.text || '')))).v.text;
  assert.doesNotMatch(rep, /Не получилось/, rep); assert.match(rep, /Оставил как в программе[\s\S]*Третья/);
  await new Promise((r) => setTimeout(r, 900));
  const s = saved(), a = s.leads.aaaa0001, b = s.leads.aaaa0002, c = s.leads.aaaa0003;
  assert.equal(a.status, 'demo'); assert.equal(a.demo.config.tagline, 'Кофе у парка'); assert.match(a.demo.publishedUrl, /vercel\.app/); assert.ok(a.demo.publicLink); assert.ok(fs.existsSync(path.join(dir, 'sites', a.demo.slug, 'index.html')));
  assert.equal(b.status, 'deal'); assert.equal(b.deal.price, 12000); assert.equal(b.deal.contractNo, 7); assert.deepEqual(b.deal.invoices.map((x) => x.no), [8]); assert.equal(b.deal.payments[0].amount, 6000); assert.ok(b.deal.order.docsAt); assert.ok(b.deal.care.on); assert.equal(b.deal.order.items.find((x) => x.id === 'logo').state, 'got');
  assert.match(b.reply.text, /скидку/); assert.equal(b.chat.items.at(-1).side, 'out');
  assert.equal(c.address, 'ул. Своя, 9'); assert.deepEqual(c.contacts.phones, ['79001112233', '79001112234']);
  assert.equal(s.settings.bizInn, '500100732259'); assert.equal(s.settings.priceFrom, 5500); assert.equal(s.settings.pay.transfers.length, 1); assert.equal(s.settings.pricelist.services[0].price, 7777); assert.equal(s.settings.tgNotify.digest, false); assert.equal(s.docSeq, 8);
  const n = Object.values(s.leads).find((x) => x.name === 'Барбершоп Усы'); assert.ok(n.demo.publishedUrl); assert.equal(n.status, 'demo');
});
test('Компьютер включён: те же экраны отвечает программа', async () => {
  const ask = async (u, re) => { calls.length = 0; await hook(u); return (await wait(re, () => calls.find((c) => re.test(c.v.text || '')))).v; };
  let s = await ask(cb('co:aaaa0002'), /Договор № 7/); s = await ask(cb('ce:g:1'), /500100732259/);
  await ask(cb('ce:f:1:3'), /Город договора/); await ask({ message: { text: 'Казань', chat, from: { id: 42 } } }, /Город договора: <b>Казань/);
  await ask(cb('ca:aaaa0002:n'), /Сайт стоит/); s = await ask(cb('cs'), /Статистика/);
});
test('Ключей нет ни в сообщениях, ни в базе, ни в журнале; выключатель убирает их из Vercel', async () => {
  const all = JSON.stringify([...db].map(([k, v]) => [k, v instanceof Map ? [...v] : v])) + JSON.stringify(ALL) + errors.join() + log;
  assert.ok(!all.includes(AI_KEY)); assert.ok(!all.includes(TOKEN));
  await local('/api/settings', { method: 'PUT', body: { cloudKeys: false } }); await local('/api/hub/check', { method: 'POST', body: {} });
  assert.deepEqual(envs, []);
});
