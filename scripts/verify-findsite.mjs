// Сайты, которых нет в карточке на картах: настоящий сервер и окно, карты и вкладка Яндекса подменены, сайты поднимаются локально.
// Запуск: node --test scripts/verify-findsite.mjs; снимок экрана: SHOT=файл.png
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-site-')), hook = path.join(dir, 'hook.mjs'), flag = path.join(dir, 'captcha');
fs.writeFileSync(hook, `import { registerHooks } from 'node:module'; import fs from 'node:fs';
const map = \`export const available = async () => true; export const fetchDetails = async () => ({});
export async function* search({ city, accept }) {
  const P = [['Альфа', '79270000001', ''], ['Бета', '79270000002', ''], ['Гамма', '79270000003', ''], ['Дельта', '79270000004', 'https://delta-kzn.ru/']];
  for (const [name, tel, website] of P) { const d = { source: 'yandex', extId: 'ya:' + tel, name, city, address: 'ул. Мира, 1', point: { lat: 55 + Number(tel.slice(-1)), lon: 49 }, rating: 4.9, reviews: 50, rubrics: ['Кофейня'], branchCount: 1, links: { dgis: '', yandex: '' }, contacts: { phones: [tel], website, telegram: 'x' + tel, other: [] }, contactsKnown: true, photos: [], goods: [], features: [], description: '' };
    if (!accept || accept(d)) yield d; }
}\`;
const cdp = \`import fs from 'node:fs'; export const sleep = async () => {}; export const findBrowserExe = () => ''; export const closeBrowser = async () => {}; export const closeIfIdle = async () => {}; export const isOpen = () => false; export const showWindow = async () => {}; export const hideWindow = async () => {}; export const isWindowVisible = () => false; export const getBrowser = async () => ({});
export const waitForHuman = async () => { throw new Error('не пустил без проверки'); };
export async function newPage() { let q = ''; return { navigate: async (u) => { q = decodeURIComponent(u); }, waitFor: async () => true, close: async () => {}, captureResponses: () => () => {},
  evaluate: async (x) => x.includes('showcaptcha') ? fs.existsSync(\${JSON.stringify(process.env.CAPTCHA)}) : /Альфа/.test(q) ? ['https://alfa-kzn.ru/uslugi', 'https://zoon.ru/x'] : /Бета/.test(q) ? ['https://beta-ulica-mira.clients.site/'] : ['https://chuzhoy.ru/'] }; }\`;
registerHooks({ load(url, ctx, next) { const s = /providers\\/(yandex|dgisweb)\\.js/.test(url) ? map : /browser\\/cdp\\.js/.test(url) ? cdp : ''; return s ? { format: 'module', source: s, shortCircuit: true } : next(url, ctx); } });
const T = { 'alfa-kzn.ru': '8 (927) 000-00-01', 'beta-ulica-mira.clients.site': '+7 927 000-00-02', 'chuzhoy.ru': '+7 927 555-55-55' };
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => { const h = new URL(u?.url || u).hostname; if (/^(127|localhost)/.test(h)) return real(u, o); if (!T[h]) throw new Error('нет сети');
  return new Response('<html><head><title>Сайт</title><meta name="viewport" content="width=device-width"><meta name="description" content="x"></head><body><h1>Услуги</h1><a href="tel:' + T[h] + '">' + T[h] + '</a>' + '<p>Описание услуг и цены.</p>'.repeat(60) + '</body></html>', { status: 200, headers: { 'content-type': 'text/html' } }); };
`);
const now = Date.now();
const old = (id, name, tel, o = {}) => [id, { id, name, status: 'new', source: 'yandex', extId: 'ya:' + id, city: 'Казань', address: 'ул. Мира, 9', rubrics: [], contacts: { phones: [tel], other: [] }, contactsKnown: true, touches: [], goods: [], createdAt: now, updatedAt: now, ...o }];
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: {}, settings: { provider: 'yandex', discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
const PORT = 21000 + (process.pid % 20000), U = 'http://127.0.0.1:' + PORT;
let pc, log = '';
const start = async () => {
  pc = spawn(process.execPath, ['--import', 'file://' + hook, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, CAPTCHA: flag, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_SITESEARCH: '1', VITRINA_NO_TERMS: '1' } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  for (let i = 0; ; i++) { if (await fetch(U).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
};
const stop = () => new Promise((r) => { pc.once('exit', r); pc.kill('SIGTERM'); });
await start();
after(() => pc.kill('SIGTERM'));
const post = (p, b = {}) => fetch(U + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: U }, body: JSON.stringify(b) });
const search = async (siteFilter) => (await (await post('/api/search', { cities: ['Казань'], queries: ['кофейня'], siteFilter, provider: 'yandex', providers: ['yandex'], limit: 20 })).text()).trim().split('\n').map((x) => JSON.parse(x));
const names = (ev) => ev.filter((e) => e.type === 'lead').map((e) => e.lead.name).sort();

test('«Без сайта»: свой сайт найден и отсеян, страница Яндекса остаётся с пометкой, без сайта остаётся', async () => {
  const ev = await search('none');
  assert.deepEqual(names(ev), ['Бета', 'Гамма'], JSON.stringify(ev.slice(-2)) + log.slice(-500));
  const beta = ev.find((e) => e.lead?.name === 'Бета').lead;
  assert.match(beta.contacts.website, /clients\.site/); assert.equal(beta.webSearch.by, 'phone');
  assert.equal(ev.at(-1).skippedBy.site, 2);
});
test('Капча: поиск не падает, заведения остаются непроверенными', async () => {
  await stop(); fs.writeFileSync(flag, ''); fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: {}, settings: { provider: 'yandex', discordRpc: false, outreach: { watch: false, autoCheck: false } } })); await start();
  const ev = await search('none');
  assert.deepEqual(names(ev), ['Альфа', 'Бета', 'Гамма']);
  assert.ok(ev.filter((e) => e.type === 'lead').every((e) => !e.lead.webSearch));
  assert.equal(ev.at(-1).type, 'done');
});
test('Старая база: кнопка «Найти сайты» перепроверяет, запись 2ГИС видна', async () => {
  await stop(); fs.rmSync(flag);
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries([old('a1', 'Альфа', '79270000001'), old('g1', 'Гамма', '79270000003', { source: '2gis-web', contacts: { phones: ['79270000003'], other: ['http://dikidi.net/1'] } })]), settings: { provider: 'yandex', discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
  await start();
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const page = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 });
    const bad = []; page.on('pageerror', (e) => bad.push(e.message));
    await page.goto(U + '/#/phone'); await page.waitForSelector('[data-sc=web]', { timeout: 15000 });
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.click('[data-sc=web]');
    await page.waitForFunction(() => !document.querySelector('[data-sc=web], [data-sc=web-stop]'), null, { timeout: 30000 });
    assert.deepEqual(bad, []);
  } finally { await br.close(); }
  const leads = (await (await fetch(U + '/api/state')).json()).leads, by = (n) => leads.find((l) => l.name === n);
  assert.equal(by('Альфа').contacts.website, 'https://alfa-kzn.ru'); assert.ok(by('Альфа').site?.status);
  assert.ok(!by('Гамма').contacts.website); assert.ok(by('Гамма').webSearch.at); assert.equal(by('Гамма').booking.via, 'DIKIDI');
});

test('После обновления: чужой сайт уходит из старых карточек, свой остаётся, копия базы сделана', async () => {
  await stop();
  const web = (h) => ({ contacts: { phones: [], website: 'https://' + h, other: [] }, contactSrc: { website: 'site' }, webSearch: { at: Date.now(), site: 'https://' + h, by: 'phone' } });
  const put = (id, name, tel, h) => { const [k, l] = old(id, name, tel, web(h)); l.contacts.phones = [tel]; return [k, l]; };
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries([put('own', 'Альфа', '79270000001', 'alfa-kzn.ru'), put('alien', 'Магнум', '79275555555', 'chuzhoy.ru'), put('off', 'Омега', '79270000009', 'zakryt.ru')]), settings: { provider: 'yandex', discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
  await start();
  let l = {};
  for (let i = 0; i < 50 && !l.alien?.webSearch?.wrong; i++) { await new Promise((r) => setTimeout(r, 200)); l = Object.fromEntries((await (await fetch(U + '/api/state')).json()).leads.map((x) => [x.id, x])); }
  assert.ok(!l.alien.contacts.website, JSON.stringify(l.alien.webSearch)); assert.deepEqual(l.alien.webSearch.wrong, ['chuzhoy.ru']); assert.equal(l.alien.contacts.phones.length, 1);
  assert.ok(l.own.contacts.website); assert.equal(l.own.webSearch.rule, 2);
  assert.ok(l.off.contacts.website && !l.off.webSearch.rule, 'не открылся: ждёт следующей проверки');
  assert.ok(fs.readdirSync(path.join(dir, 'backups')).some((f) => /before-sites/.test(f)));
});
