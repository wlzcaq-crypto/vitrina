// Ключ доступа в настоящей программе со сборщиком на имитации (tests/fake-hub.mjs), интернета нет.
// Автор включает «без ключа не открывается» → экран ключа → неверный ключ → верный → база на месте.
// Снимки: node scripts/verify-keys.mjs <папка>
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
const HUB = 'http://127.0.0.1:4396', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 150; i++) { if (await f()) return; await sleep(100); } throw Error('не дождались: ' + what); };
const h = fakeHub();
const web = http.createServer(async (req, res) => {
  let s = '';
  for await (const c of req) s += c;
  const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/service.json') return out(200, { users: HUB });
  const r = await h.call(req.url.split('/').pop(), s ? JSON.parse(s) : {}, { method: req.method, ip: '1.2.3.4', headers: req.headers });
  out(r.code, r);
}).listen(4396);
const running = [], terms = { edition: '4', at: 1, app: 'x', data: true };
async function start(port, settings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-keys-'));
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: {}, settings: { ...settings, terms } }));
  running.push(spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_DATA_DIR: dir, VITRINA_NO_UPDATES: '1', VITRINA_SERVICE_URL: HUB + '/service.json', VITRINA_NO_TERMS: '1' } }));
  const base = 'http://127.0.0.1:' + port;
  await until(() => fetch(base + '/api/access').then((r) => r.ok, () => false), 'сервер');
  return { base, call: async (u, b) => { const r = await fetch(base + u, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); return { code: r.status, ...(await r.json()) }; } };
}
const act = (d) => h.call('u', { do: d }, { key: SECRET });
const browser = await chromium.launch();
try {
  const me = await start(4397, { hubUrl: HUB, hubSecret: SECRET, ghToken: 'github_pat_fixture1234' });
  await until(() => h.H('us').size === 1, 'отметка автора');
  const bob = await start(4398, {});
  await bob.call('/api/leads', { name: 'Тест', city: 'Москва', kind: 'beauty', contacts: { phones: ['+79990000000'] } });
  await bob.call('/api/access/check', {});
  assert.equal((await bob.call('/api/state')).code, 200, 'пока ключ не обязателен, всё открыто');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const shot = async (n) => { if (!shots) return; await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, n + '.png') }); };
  await page.goto(bob.base + '/#/settings?s=app');
  await page.locator('#akey').waitFor();
  assert.equal(await page.locator('#share-card').isVisible(), false, 'раздача видна только автору');
  await shot('ключ-в-настройках');

  await act('uk:M:all');
  // Боб был до включения и остался бы с доступом: снимаем выданное, чтобы проверить экран
  h.H('uk').clear(); h.H('ukx').clear();
  await bob.call('/api/access/check', {});
  assert.equal((await bob.call('/api/state')).code, 423);
  assert.equal((await me.call('/api/access/check', {})).blocked, false);
  await page.reload();
  await page.getByText('Вход в Витрину').waitFor();
  await shot('нужен-ключ');
  await page.fill('#akey', 'VT-AAAA-AAAA-AAAA-AAAA');
  await page.click('#akey-form button');
  await page.getByText('Такого ключа нет').waitFor();
  const key = /VT-[A-Z0-9-]{19}/.exec((await act('uk:n')).text)[0];
  await page.fill('#akey', key);
  await page.click('#akey-form button');
  await page.waitForSelector('.nav-i');
  assert.equal((await bob.call('/api/state')).leads.length, 1);
  assert.ok(!JSON.stringify(await bob.call('/api/state')).includes(key));
  console.log('PASS без ключа закрыто, с ключом открылось, база на месте');

  // новый человек: запрос вместо ключа, автор одобряет
  const eve = await start(4399, {});
  await eve.call('/api/access/check', {});
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p2.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await p2.goto(eve.base);
  await p2.fill('#ask-t', 'Ева, от друга');
  if (shots) await p2.screenshot({ path: path.join(shots, 'запрос-на-вход.png') });
  await p2.click('#ask .btn');
  await p2.getByText('Запрос отправлен').waitFor();
  const eid = [...h.H('ukq').keys()][0];
  await act('uk:x:' + eid);
  await p2.click('#lock-check');
  await p2.getByText('Автор отклонил запрос').waitFor();
  await act('uk:y:' + eid);
  await p2.click('#lock-check');
  await p2.waitForSelector('.nav-i');
  await eve.call('/api/access/check', {});
  assert.equal((await eve.call('/api/access')).keyState, 'ok');
  assert.equal((await eve.call('/api/state')).code, 200);
  console.log('PASS вход по запросу: отказ, одобрение, Витрина открылась');

  await page.goto(me.base + '/#/settings?s=app');
  await page.locator('#share-card').waitFor();
  assert.ok(!JSON.stringify(await me.call('/api/state')).includes('github_pat_fixture'), 'токен в окно не уходит');
  await shot('раздача-у-автора');
  assert.deepEqual(errors, []);
  console.log('PASS у автора видна раздача, токен скрыт');
} finally {
  await browser.close();
  for (const p of running) p.kill();
  web.close(); web.closeAllConnections();
}
