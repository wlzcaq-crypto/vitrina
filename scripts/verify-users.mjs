// Пользователи Витрины целиком: настоящая программа + сборщик на имитации (tests/fake-hub.mjs), интернета нет.
// Согласие → отметка → автор закрывает доступ → экран «закрыт», база цела → доступ вернули. И бот автора.
// Снимки: node scripts/verify-users.mjs <папка>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeHub, SECRET } from '../tests/fake-hub.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
const HUB = 'http://127.0.0.1:4393', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 150; i++) { if (await f()) return; await sleep(100); } throw Error('не дождались: ' + what); };

const h = fakeHub(), tg = [], updates = [];
h.H('cfg').set('tgToken', 'fake').set('tgChat', '42');
let down = false, address = HUB;
const web = http.createServer(async (req, res) => {
  let s = '';
  for await (const c of req) s += c;
  const body = s ? JSON.parse(s) : {}, out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/service.json' && address === null) return out(500, {});
  if (req.url === '/service.json') return out(200, { users: address });
  if (req.url.startsWith('/bot')) {
    const m = req.url.split('/').pop();
    if (m === 'getUpdates') { await sleep(100); return out(200, { ok: true, result: updates.splice(0) }); }
    tg.push({ m, ...body });
    return out(200, { ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : { message_id: 1 } });
  }
  if (down) return req.socket.destroy();
  const name = req.url.split('?')[0].split('/').pop();
  const r = await h.call(name, body, { method: req.method, ip: '1.2.3.4', headers: req.headers });
  out(r.code, r);
}).listen(4393);

const running = [];
async function start(port, settings, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-users-'))) {
  if (settings) fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: {}, settings }));
  const p = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_DATA_DIR: dir, VITRINA_NO_UPDATES: '1', VITRINA_SERVICE_URL: HUB + '/service.json', TG_API: HUB } });
  running.push(p);
  const base = 'http://127.0.0.1:' + port;
  await until(() => fetch(base + '/api/access').then((r) => r.ok, () => false), 'сервер');
  const call = async (u, b, m = b ? 'POST' : 'GET') => { const r = await fetch(base + u, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { code: r.status, ...(await r.json().catch(() => ({}))) }; };
  return { base, dir, call, stop: () => new Promise((r) => { p.once('exit', r); p.kill(); }) };
}
const act = (d) => h.call('u', { do: d }, { key: SECRET });
const browser = await chromium.launch();
try {
  // автор: свой сборщик совпал с адресом из service.json
  const me = await start(4394, { hubUrl: HUB, hubSecret: SECRET, tgToken: 'fake', tgOwner: '42', tgVercel: false, terms: { edition: '3', at: 1, app: 'x', data: true } });
  await until(() => h.H('us').size === 1, 'отметка автора');
  updates.push({ update_id: 1, message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/users' } });
  await until(() => tg.some((x) => /Пользователи Витрины/.test(x.text || '')), 'список в боте автора');
  console.log('PASS автор: список пользователей в боте');

  // обычный человек
  let bob = await start(4395);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await page.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const shot = (n) => shots && page.waitForTimeout(400).then(() => page.screenshot({ path: path.join(shots, n + '.png') }));
  await bob.call('/api/leads', { name: 'Тест', city: 'Москва', kind: 'beauty', contacts: { phones: ['+79990000000'] } });
  await sleep(6500);
  await bob.call('/api/access/check', {});
  assert.equal(h.H('us').size, 1, 'до согласия ничего не уходит');
  await page.goto(bob.base);
  await page.click('.tog:has(#terms-ok)');
  await page.click('.tog:has(#terms-data)');
  await shot('согласие');
  await page.click('[data-t=yes]');
  bob.call('/api/access/check', {}); // две проверки сразу: уведомление всё равно одно
  await until(() => h.H('us').size === 2, 'отметка после согласия');
  const id = [...h.H('us').keys()][1], rec = JSON.parse(h.H('us').get(id));
  assert.deepEqual(Object.keys(rec).sort(), ['a', 'c', 'h', 'ip', 'k', 'l', 'o', 'v'], 'в отметке только обещанное');
  assert.equal(rec.h, os.hostname());
  assert.ok(!JSON.stringify(await bob.call('/api/state')).includes(id));
  console.log('PASS до согласия тишина, после согласия одна отметка');

  // сервер автора не отвечает: программа работает
  down = true;
  assert.equal((await bob.call('/api/access/check', {})).ok, false);
  assert.equal((await bob.call('/api/state')).code, 200);
  down = false;

  assert.equal(h.sent.filter((x) => /Новый пользователь/.test(x.text || '')).length, 1);

  // адрес на GitHub не открылся: спрашиваем по последнему известному
  // закрываем посреди поиска: экран появляется сам, поиск встаёт, найденное остаётся в базе
  await page.waitForSelector('.nav-i');
  let line = '', found = 0;
  const search = fetch(bob.base + '/api/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cities: ['Казань'], queries: ['барбершоп', 'салон красоты', 'кофейня'], provider: 'demo', siteFilter: 'all', limit: 500, checkSites: false }) }).then(async (r) => { for await (const c of r.body) { line += Buffer.from(c).toString(); found = line.split('"type":"lead"').length - 1; } });
  await until(() => found > 2, 'первые находки');
  await act('uB:' + id + ':7');
  await bob.call('/api/access/check', {});
  await search;
  assert.match(line, /"aborted":true/, 'поиск остановлен');
  const kept = Object.values(JSON.parse(fs.readFileSync(path.join(bob.dir, 'db.json'), 'utf8')).leads).length;
  assert.equal(kept, 1 + line.split('"fresh":true').length - 1, 'все находки на диске');
  await page.getByText('Доступ к Витрине закрыт').waitFor({ timeout: 20000 });
  assert.equal(await page.locator('.nav-i').count(), 0, 'кроме экрана ничего нет');
  console.log('PASS закрыли посреди поиска: экран сам, найденное цело: ' + kept);
  address = null;
  assert.deepEqual(await bob.call('/api/access/check', {}), { code: 200, ok: true, blocked: true });
  address = HUB;
  assert.equal((await bob.call('/api/state')).code, 423);
  assert.equal((await bob.call('/api/outreach/send/start', { ids: [], confirm: true })).code, 423);
  await page.reload();
  await page.getByText('Доступ к Витрине закрыт').waitFor();
  await page.getByText('Потом Витрина откроется сама').waitFor();
  await shot('доступ-закрыт');
  await page.click('#appeal .acc');
  await page.getByText('Напишите сообщение').waitFor();
  await page.fill('#appeal-t', 'Это Боб, верните доступ');
  await page.click('#appeal .acc');
  await page.getByText('Отправлено.').waitFor();
  assert.match(h.sent.at(-1).text, /Просит вернуть доступ[\s\S]*Это Боб, верните доступ/);
  await shot('апелляция-отправлена');
  await page.setViewportSize({ width: 390, height: 700 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'узкое окно');
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(Object.keys((await bob.call('/api/backup')).leads).length, kept, 'свою базу можно забрать');
  await page.click('#lock-check');
  await page.getByText('Доступ пока закрыт.').waitFor();
  // перезапуск и обрыв связи закрытый доступ не снимают
  await bob.stop();
  down = true;
  bob = await start(4395, null, bob.dir);
  assert.equal((await bob.call('/api/access')).blocked, true);
  down = false;
  console.log('PASS доступ закрыт: экран, рассылка недоступна, база цела');

  // срок вышел, связи с сервером нет: открывается всё равно
  await bob.stop();
  const inst = path.join(bob.dir, 'install.json'), was = fs.readFileSync(inst, 'utf8');
  fs.writeFileSync(inst, JSON.stringify({ ...JSON.parse(was), until: Date.now() - 1 }));
  down = true;
  bob = await start(4395, null, bob.dir);
  assert.equal((await bob.call('/api/access')).blocked, false, 'срок бана вышел');
  down = false;
  await bob.call('/api/access/check', {});
  assert.equal((await bob.call('/api/access')).blocked, true, 'сервер подтвердил: срок ещё идёт');
  await act('uU:' + id);
  await page.reload();
  await page.click('#lock-check');
  await page.waitForSelector('.nav-i');
  assert.equal((await bob.call('/api/state')).leads.length, kept);
  console.log('PASS доступ вернули, база на месте');

  // автор выключил сервер совсем: закрытых не остаётся
  await act('uB:' + id); await bob.call('/api/access/check', {});
  address = '';
  assert.equal((await bob.call('/api/access/check', {})).blocked, false);
  address = HUB;
  await act('uU:' + id); await bob.call('/api/access/check', {});

  // отзыв согласия
  await page.goto(bob.base + '/#/settings?s=app');
  await page.reload();
  await shot('настройки-согласие');
  await page.click('[data-act=revoke-data]');
  await page.locator('#terms[open]').waitFor();
  assert.ok(!h.H('us').has(id), 'запись удалена');
  assert.equal((await bob.call('/api/access/check', {})).ok, false);
  assert.ok(!h.H('us').has(id), 'и больше не появляется');

  // автора закрыть нельзя, даже если запись о закрытии попала в базу
  h.H('ub').set([...h.H('ua').keys()][0], '{}');
  assert.equal((await me.call('/api/access/check', {})).blocked, false);
  console.log('PASS отзыв согласия и защита автора');
} finally {
  await browser.close();
  for (const p of running) p.kill();
  web.close(); web.closeAllConnections();
}
