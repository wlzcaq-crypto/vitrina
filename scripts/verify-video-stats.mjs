// Режим TikTok в «Статистике»: настоящая программа и окно в браузере, база временная.
// Запуск: node --test scripts/verify-video-stats.mjs; снимки экрана: SHOTS=папка
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-video-')), now = Date.now(), DB = path.join(dir, 'db.json');
const lead = (n, o) => ({ id: 'aaaa000' + n, name: 'Заведение ' + n, kind: 'barber', source: 'manual', city: 'Казань', address: 'ул. Мира, ' + n, contacts: { phones: ['7843210101' + n] }, goods: [], createdAt: now, updatedAt: now, touches: [{ at: now, variant: 'demo' }], ...o });
const leads = [lead(1, { status: 'sent' }), lead(2, { status: 'replied' }), lead(3, { status: 'deal', deal: { price: 7000, support: 990, payments: [{ at: now, amount: 7000 }] } })];
fs.writeFileSync(DB, JSON.stringify({ leads: Object.fromEntries(leads.map((l) => [l.id, l])), settings: { tiktokMode: true, priceFrom: 15000, priceSupport: 990, discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_NO_TERMS: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); });
for (let i = 0; ; i++) { if (await fetch(URL_).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
const page = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const tiles = () => page.$$eval('.st-tile b', (x) => x.map((b) => b.textContent.replace(/\s/g, '')));
const shows = async (want) => { await page.waitForFunction((w) => JSON.stringify([...document.querySelectorAll('.st-tile b')].map((b) => b.textContent.replace(/\s/g, ''))) === w, JSON.stringify(want), { timeout: 6000 }).catch(async () => assert.deepEqual(await tiles(), want)); };
const seen = (s) => page.isVisible(s);
const REAL = ['3', '2', '1', '7000₽'];
await page.goto(URL_ + '/#/stats'); await page.waitForSelector('.st-tile');

test('Обычная страница показывает настоящие цифры', async () => { await shows(REAL); assert.equal(await seen('[data-tt-note]'), false); });

test('Запись настоящих: ни меню, ни кнопки, ни панели, ни названий; Esc возвращает', async () => {
  await page.click('[data-tt]'); await shot('панель-настоящие'); await page.click('[data-tt-act=rec]'); await shows(REAL);
  for (const s of ['.side', '[data-tt]', '[data-tt-panel]', '.ai-fab', '[data-tt-note]', '.st-few', '.goal']) assert.equal(await seen(s), false, s);
  assert.doesNotMatch(await page.innerText('.stats-page'), /Заведение \d|undefined|NaN/);
  await page.keyboard.press('Space'); await shows(REAL); await shot('кадр-настоящие');
  await page.keyboard.press('Escape'); assert.equal(await seen('[data-tt]'), true); assert.equal(await seen('.side'), true);
});

test('Пример: сумма и цена дают остальное, кадр подписан, база прежняя', async () => {
  const before = (await (await fetch(URL_ + '/api/state')).json()).leads;
  await page.click('[data-tt-src=calc]'); await shows(['320', '16', '4', '60000₽']);
  await page.fill('[data-tt-in=earned]', '180000'); await shows(['960', '48', '12', '180000₽']);
  await page.fill('[data-tt-in=price]', '20000'); await shows(['720', '36', '9', '180000₽']);
  await page.fill('[data-tt-in=kinds]', 'Кафе, <b>Йога</b>'); await page.waitForFunction(() => document.querySelector('.st-tbl')?.innerText.includes('<b>Йога</b>'));
  await page.fill('[data-tt-in=kinds]', 'Барбершопы, Маникюр, Кофейни'); await shot('панель-пример');
  await page.click('[data-tt-act=rec]'); assert.equal(await seen('[data-tt-note]'), true); assert.equal(await seen('[data-tt]'), false);
  await shot('кадр-пример'); await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  assert.deepEqual((await (await fetch(URL_ + '/api/state')).json()).leads, before); assert.equal(before.length, 3);
  const s = await (await fetch(URL_ + '/api/state')).json();
  assert.deepEqual(s.settings.tiktokStats, { earned: 180000, price: 20000, reply: null, close: null, kinds: ['Барбершопы', 'Маникюр', 'Кофейни'] });
  await page.click('[data-tt]'); await shows(REAL); assert.equal(await seen('[data-tt-note]'), false);
});

test('Вводные помнятся, узкое окно не ломается, ошибок нет', async () => {
  await page.reload(); await page.waitForSelector('.st-tile'); await shows(REAL);
  await page.click('[data-tt]'); await page.click('[data-tt-src=calc]'); assert.equal(await page.inputValue('[data-tt-in=earned]'), '180000');
  await page.setViewportSize({ width: 900, height: 700 }); await shot('узкое');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(bad, []);
});
