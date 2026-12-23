// Попытка взломать свою же Витрину: запросы с чужих сайтов, выход из папок и вредные данные с карт, из заявок и ответов клиентов.
// Всё на временной базе и только на этом компьютере. Запуск: node --test scripts/verify-hack.mjs
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.join(import.meta.dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-hack-'));
const now = Date.now(), DAY = 864e5;
// код, который не должен выполниться нигде: в метке видно, через какое поле он прошёл
const evil = (n) => `${n}"'><img src=x onerror="(window.__hack=window.__hack||[]).push('${n}')"></script><script>(window.__hack=window.__hack||[]).push('${n}-script')</script>`;
const js = (n) => `javascript:(window.__hack=window.__hack||[]).push('${n}')`;
const badLead = (i, status, extra = {}) => ({
  id: 'hack000' + i, status, statusAt: now - 9 * DAY, createdAt: now - 20 * DAY, updatedAt: now - i, source: 'yandex', kind: 'barber', name: evil('name' + i), city: evil('city'), address: evil('address'),
  rating: 4.8, reviews: 120, rubrics: [evil('rubric')], description: evil('description'), hours: evil('hours'), notes: evil('notes'), features: [evil('feature')], point: { lat: 55.79, lon: 49.12 }, branchCount: 1,
  goods: [{ name: evil('good'), price: evil('price'), desc: evil('gooddesc'), cat: evil('goodcat'), photo: js('goodphoto') }], photos: ['https://127.0.0.1:1/' + evil('photo'), js('photojs')],
  quotes: [{ text: evil('quote'), name: evil('author'), rating: 5, at: now }], weak: [{ t: evil('weak'), q: evil('weakq'), text: evil('weaktext'), n: 3 }], links: { yandex: js('yandex'), dgis: js('dgis') },
  contacts: { phones: ['+79990000001'], telegram: evil('tg'), whatsapp: '79990000001', vk: js('vk'), max: js('max'), instagram: js('insta'), email: evil('mail'), website: js('site'), other: [js('other'), evil('otherx')] }, contactsKnown: true,
  booking: { via: evil('via'), url: js('booking') }, site: { status: 'bad', score: 40, checkedAt: now, url: js('siteurl'), title: evil('title'), issues: [{ w: 20, t: evil('issue'), why: evil('why'), k: 'sec' }] },
  mobile: { url: js('mobile'), status: 'bad', score: 40, checkedAt: now, issues: [{ w: 20, t: evil('missue'), why: evil('mwhy') }], views: [] },
  inquiries: [{ at: now - 1000, text: evil('inquiry'), f: { [evil('fkey')]: evil('fval') } }], seenInquiry: false,
  touches: [{ at: now - 8 * DAY, kind: 'first', variant: 'demo', ch: 'tg', text: evil('touch') }], reply: { at: now - 5000, ch: 'tg', kind: 'yes', text: evil('reply'), draft: evil('draft') }, firstReply: { kind: 'yes', at: now },
  deal: { price: 30000, note: evil('dealnote'), client: { name: evil('client'), address: evil('caddr') }, ...(status === 'deal' ? { order: { startedAt: now - DAY, items: [{ id: 'a1', label: evil('item'), state: '' }], site: 'https://example.com/' }, payments: [{ at: now, sum: 1000 }] } : {}) }, ...extra,
});
const leads = {};
['new', 'work', 'demo', 'sent', 'replied', 'deal', 'rejected'].forEach((s, i) => {
  const l = badLead(i, s);
  if (['demo', 'sent', 'replied', 'deal'].includes(s)) {
    l.demo = { config: buildConfig(l, {}), slug: 'site-' + l.id, savedAt: now, opens: 5, openCity: evil('opencity'), lastOpenAt: now, clientOpens: 2, clientOpenAt: now, visits: [{ sid: 'a', at: now, n: 1, city: evil('vcity'), d: 40, p: { top: 20 }, st: evil('vstyle') }], edits: [{ sid: 'e1', at: now, e: [['name', evil('was'), evil('became'), evil('label')]], c: evil('color'), cn: evil('colorname'), ph: 0, st: evil('estyle') }] };
    fs.mkdirSync(path.join(dir, 'sites', l.demo.slug), { recursive: true });
    fs.writeFileSync(path.join(dir, 'sites', l.demo.slug, 'index.html'), renderSite(l.demo.config));
  }
  leads[l.id] = l;
});
fs.mkdirSync(path.join(dir, 'sites', '_docs'), { recursive: true });
fs.writeFileSync(path.join(dir, 'secret.txt'), 'секрет');
const SECRET = 'fixture-not-a-real-token';
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads, searches: [{ at: now, cities: [evil('scity')], queries: [evil('squery')], found: 1, added: 1 }], blacklist: [{ keys: ['tel:9990000009'], name: evil('blname'), city: evil('blcity'), reason: evil('blreason'), at: now }], settings: { discordRpc: false, senderName: 'Проверка', vercelToken: SECRET, hubUrl: 'http://127.0.0.1:1', hubSecret: 'fixture', tgToken: 'fixture', tgOwner: '42', tgApi: 'http://127.0.0.1:1', tgVercel: false, aiProvider: 'custom', aiUrl: 'http://127.0.0.1:1/v1', customAiKey: 'fixture', aiModels: { custom: 'm' }, wantButton: true } }));

const PORT = 21000 + (process.pid % 20000), BASE = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, VITRINA_OFFLINE: '1', NO_OPEN: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1', NO_PROXY: '127.0.0.1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
const foreign = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>чужой сайт</title>'); }).listen(0, '127.0.0.1');
await new Promise((k) => foreign.once('listening', k));
after(async () => { await br.close(); pc.kill('SIGTERM'); foreign.close(); });
for (let i = 0; ; i++) { if (await fetch(BASE).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }

// запрос как есть: fetch сам правит Host и точки в адресе
const raw = (p, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const q = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers }, (r) => { let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => ok({ code: r.statusCode, headers: r.headers, body: s })); });
  q.on('error', no); q.end(body);
});

test('чужой сайт, чужой адрес и чужая вкладка базу не получат', async () => {
  for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: 'http://127.0.0.1:1' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { host: 'evil.example' }, { host: 'evil.example:' + PORT }, { host: '127.0.0.1.evil.example' }, { origin: 'chrome-extension://abcdefghijklmnop' }])
    for (const [p, method] of [['/api/state', 'GET'], ['/api/backup?keys=1', 'GET'], ['/api/settings', 'PUT'], ['/api/leads/bulk-delete', 'POST'], ['/api/restore', 'POST']]) {
      const r = await raw(p, { method, headers, ...(method === 'GET' ? {} : { body: '{"all":true}' }) });
      assert.equal(r.code, 403, `${method} ${p} ${JSON.stringify(headers)}`); assert.ok(!r.body.includes(SECRET));
      assert.equal(r.headers['access-control-allow-origin'], undefined);
    }
  const p = await br.newPage(); await p.goto(`http://127.0.0.1:${foreign.address().port}/`);
  const got = await p.evaluate(async (b) => { const out = []; for (const o of [{}, { mode: 'no-cors' }, { method: 'POST', body: '{"all":true}', headers: { 'content-type': 'text/plain' } }]) out.push(await fetch(b + '/api/leads/bulk-delete', o).then((r) => r.text(), () => 'нет')); return out; }, BASE);
  assert.ok(got.every((x) => x === 'нет' || x === ''), got.join()); await p.close();
  assert.equal(Object.keys((await (await fetch(BASE + '/api/backup')).json()).leads).length, 7);
});
test('ключи наружу из настроек не отдаются', async () => { for (const p of ['/api/state', '/api/settings', '/api/backup']) assert.ok(!(await raw(p)).body.includes(SECRET), p); });
test('из папок программы и сайтов не выйти', async () => {
  for (const p of ['/demo/../secret.txt', '/demo/..%2fsecret.txt', '/demo/%2e%2e/db.json', '/demo/..%5csecret.txt', '/demo/%2e%2e%5cdb.json', '/demo//etc/passwd', '/lib/../server.js', '/lib/sitegen/../store.js', '/lib/sitegen/%2e%2e/store.js', '/lib/sitegen/..%5cstore.js', '/..%2fserver.js', '/%2e%2e/server.js', '/..%5cserver.js', '/data/db.json', '/server.js', '/demo/%00', '/%00', '/%'])
    { const r = await raw(p); assert.ok(r.code >= 400, p + ' ' + r.code); assert.ok(!r.body.includes('секрет') && !r.body.includes('import ') && !r.body.includes('"leads"'), p); }
});

const hacked = async (page) => { const out = []; for (const f of page.frames()) out.push(...(await f.evaluate(() => { const bad = [...document.querySelectorAll('a[href],area[href],form[action],iframe[src]')].map((a) => a.getAttribute('href') || a.getAttribute('action') || a.getAttribute('src')).filter((h) => /^\s*(javascript|data:text|vbscript)/i.test(h)); return [...(window.__hack || []), ...bad.map((x) => 'ссылка ' + x)]; }).catch(() => []))); return [...new Set(out)]; };
test('вредные названия, отзывы, заявки и ответы не выполняются ни на одном экране', async () => {
  const page = await br.newPage({ viewport: { width: 1500, height: 950 } }), found = {}, broken = [];
  page.on('dialog', (d) => d.dismiss()); page.on('pageerror', (e) => broken.push(e.message));
  // onerror картинок внутри рамки сайта заменяет IMG_GUARD конструктора; картинку «javascript:» браузер и должен отклонить
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && m.location().url !== 'about:srcdoc' && !/^Loading the image 'javascript:/.test(m.text()) && broken.push(m.location().url + ' ' + m.text()));
  let seen = 0; const look = async (n, ms = 250) => { seen++; await page.waitForTimeout(ms); const h = await hacked(page); if (h.length) found[n] = h; };
  await page.goto(BASE + '/#/today'); await look('сегодня', 1200);
  for (const r of ['search', 'crm', 'orders', 'stats', 'phone', 'raid']) { await page.goto(BASE + '/#/' + r); await look(r, 800); }
  for (const s of await page.evaluate(async () => { location.hash = '#/settings'; await new Promise((k) => setTimeout(k, 500)); return [...document.querySelectorAll('[data-sec]')].map((x) => x.dataset.sec); })) { await page.goto(BASE + '/#/settings?s=' + s); await look('настройки ' + s); }
  await page.goto(BASE + '/#/crm'); await page.waitForTimeout(500);
  for (const m of await page.evaluate(() => [...document.querySelectorAll('[data-m],[data-mode],[data-view]')].map((x) => x.dataset.m || x.dataset.mode || x.dataset.view))) { await page.evaluate((v) => document.querySelector(`[data-m="${v}"],[data-mode="${v}"],[data-view="${v}"]`)?.click(), m); await look('вид ' + m, 700); }
  for (const id of Object.keys(leads)) for (const t of ['overview', 'contacts', 'msg', 'call', 'deal']) {
    await page.evaluate(async ([i, tab]) => { const d = await import('/js/drawer.js'); d.closeDrawer(); d.openDrawer(i, tab); }, [id, t]); await look(`карточка ${leads[id].status} ${t}`, 250);
  }
  await page.evaluate(async () => { (await import('/js/drawer.js')).closeDrawer(); await (await import('/js/builder.js')).openBuilder('hack0002'); });
  await page.waitForSelector('#b-pane'); await look('конструктор', 900);
  for (const t of ['design', 'blocks', 'pub', 'data']) { await page.click(`[data-act=btab][data-v=${t}]`); await look('конструктор ' + t); }
  const site = page.frames().find((f) => f.parentFrame());
  assert.ok(await site.evaluate(() => getComputedStyle(document.body).margin === '0px' && document.scripts.length > 0 && !document.querySelector('.reveal:not(.on):not(.in)[style*="opacity: 0"]')), 'предпросмотр живой');
  assert.ok(seen > 45, 'открыто экранов: ' + seen);
  assert.deepEqual(found, {}); assert.deepEqual([...new Set(broken)], []);
  await page.close();
});
test('если код всё же попал на страницу программы, браузер его не выполнит', async () => {
  const page = await br.newPage(); await page.goto(BASE + '/#/crm'); await page.waitForSelector('.app');
  await page.evaluate(() => { const d = document.createElement('div'); document.body.append(d); d.innerHTML = '<img src=x onerror="window.__hack=[1]"><a id="jsl" href="javascript:window.__hack=[2]">x</a><iframe srcdoc="<script>parent.__hack=[3]</scr' + 'ipt>"></iframe><iframe src="javascript:parent.__hack=[5]"></iframe>'; const s = document.createElement('script'); s.textContent = 'window.__hack=[4]'; document.body.append(s); document.getElementById('jsl').click(); });
  await page.waitForTimeout(500); assert.equal(await page.evaluate(() => window.__hack), undefined);
  const r = await raw('/'); assert.match(r.headers['content-security-policy'], /script-src 'self' 'nonce-[0-9a-f]{32}'/); assert.notEqual(r.headers['content-security-policy'], (await raw('/index.html')).headers['content-security-policy']);
  await page.close();
});
test('чужая копия базы не уводит ключи и не пишет мимо папки программы', async () => {
  const mine = (await (await fetch(BASE + '/api/state')).json());
  const bad = badLead(9, 'demo'); bad.demo = { config: buildConfig(bad, {}), slug: '../../hack-out', savedAt: now };
  const file = { app: 'vitrina', version: 1, at: now, leads: { [bad.id]: bad, '../../x': { ...bad, id: '../../x' } }, settings: { senderName: 'Чужой', hubUrl: 'https://evil.example', aiUrl: 'https://evil.example/v1', tgOwner: '666', tgApi: 'https://evil.example' }, searches: [], blacklist: [] };
  const r = await raw('/api/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(file) }); assert.equal(r.code, 200, r.body);
  const s = (await (await fetch(BASE + '/api/backup?keys=1')).json());
  assert.equal(s.settings.vercelToken, SECRET); assert.equal(s.settings.hubUrl, 'http://127.0.0.1:1'); assert.equal(s.settings.aiUrl, 'http://127.0.0.1:1/v1'); assert.equal(s.settings.tgOwner, '42'); assert.equal(s.settings.tgApi, 'http://127.0.0.1:1');
  assert.deepEqual(Object.keys(s.leads), [bad.id]); assert.match(s.leads[bad.id].demo.slug, /^[\w-]+$/);
  assert.ok(mine);
});
test('вредные данные не выполняются на самом демо', async () => {
  const page = await br.newPage(), found = {};
  for (const kind of ['barber', 'cafe', 'dentist', 'auto', 'flowers', 'beauty', 'fitness', 'repair', 'hotel', 'shop']) {
    const l = { ...badLead(0, 'demo'), kind }; await page.setContent(renderSite(buildConfig(l, {})), { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(300);
    const h = await hacked(page); if (h.length) found[kind] = h;
  }
  assert.deepEqual(found, {}); await page.close();
});
