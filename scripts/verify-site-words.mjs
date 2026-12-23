// Правки сайта обычными словами глазами человека: настоящая программа и окно в браузере, нейросеть подставная.
// Запуск: node --test scripts/verify-site-words.mjs; снимки экрана: SHOTS=папка
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { buildConfig } from '../lib/sitegen/content.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-words-'));
const asked = []; let reply = {}, wait = 0;
const ai = http.createServer(async (q, r) => {
  let b = ''; for await (const x of q) b += x;
  asked.push(JSON.parse(b).messages); const out = reply; await new Promise((k) => setTimeout(k, wait));
  r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ choices: [{ message: { content: typeof out === 'string' ? out : JSON.stringify(out) }, finish_reason: 'stop' }] }));
}).listen(0, '127.0.0.1');
await new Promise((k) => ai.once('listening', k));
const lead = { id: 'words001', name: 'Барбершоп Бритва', kind: 'barber', source: 'manual', status: 'work', city: 'Казань', address: 'ул. Мира, 1', contacts: { phones: ['+79991112233'] }, goods: [{ name: 'Мужская стрижка', price: '1 800 ₽' }, { name: 'Борода', price: '1 000 ₽' }, { name: 'Детская стрижка', price: '1 200 ₽' }], createdAt: Date.now() };
lead.demo = { config: buildConfig(lead, {}) };
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: { words001: lead }, settings: { discordRpc: false, aiProvider: 'custom', aiUrl: `http://127.0.0.1:${ai.address().port}/v1`, customAiKey: 'k', aiModels: { custom: 'm' } }, searches: [] }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1', NO_PROXY: '127.0.0.1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); ai.close(); });
for (let i = 0; ; i++) { if (await fetch(URL_).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
const page = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
page.setDefaultTimeout(12000);
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const shot = async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); } };
const site = () => page.frames().find((f) => f.parentFrame());
const bg = async (want) => { for (let i = 0; i < 40; i++) { const v = await site().evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()).catch(() => ''); if (!want || v.toLowerCase() === want.toLowerCase()) return v; await page.waitForTimeout(150); } throw Error('фон не ' + want); };
const saved = () => JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).leads.words001.demo.config;
const say = async (t, r) => { reply = r; await page.fill('#w-text', t); await page.press('#w-text', 'Enter'); };
await page.goto(URL_ + '/#/crm'); await page.waitForTimeout(500);
await page.evaluate(async () => (await import('/js/builder.js')).openBuilder('words001'));
await page.waitForSelector('#w-text');
const first = await bg();

test('просьба показана правками, но сайт ещё прежний', async () => {
  await shot('поле');
  await say('сделай фон темнее, поменяй телефон на 8 900 123-45-67, подними цены на 10%', { changes: [{ theme: 'bg', to: '#0B1322' }, { set: 'phone', to: '8 900 123-45-67' }, { prices: { pct: 10 } }], ask: '', note: '' });
  await page.waitForSelector('.b-chg'); assert.equal(await page.locator('.b-chg').count(), 3);
  assert.match(asked.at(-1)[1].content, /Мужская стрижка/); await bg('#0B1322');
  assert.equal(await page.isVisible('.b-tabs'), false); assert.notEqual(saved().theme.bg, '#0B1322'); await shot('правки');
});
test('«Было» и «Станет», лишнюю правку можно выключить, место правки видно', async () => {
  await page.click('[data-act=w-show][data-v="0"]'); await bg(first);
  await page.click('[data-act=w-show][data-v="1"]'); await bg('#0B1322');
  await page.locator('.b-chg .tog').nth(0).click(); await bg(first); assert.match(await page.innerText('[data-act=w-apply]'), /2 из 3/);
  await page.locator('.b-chg .tog').nth(0).click(); await bg('#0B1322');
  await page.click('[data-act=w-go][data-i="2"]'); await page.waitForTimeout(700);
  const y = await site().evaluate(() => [scrollY, document.getElementById('services').getBoundingClientRect().top]); assert.equal(await page.evaluate(() => document.querySelector('#b-stage').scrollTop), 0); assert.ok(y[0] > 200 && Math.abs(y[1]) < 200, String(y)); await shot('к-месту-правки');
});
test('пока правки ждут, сохранить сайт нельзя', async () => {
  await page.click('[data-act=save]'); await page.waitForFunction(() => /примените правки/.test(document.body.innerText)); assert.notEqual(saved().theme.bg, '#0B1322');
});
test('уточнение помнит прошлую просьбу', async () => {
  await say('фон ещё темнее', { changes: [{ theme: 'bg', to: '#050A14' }, { set: 'phone', to: '8 900 123-45-67' }, { prices: { pct: 10 } }] });
  await bg('#050A14'); assert.match(asked.at(-1)[1].content, /подними цены на 10%[\s\S]*#0B1322[\s\S]*фон ещё темнее/); assert.equal(await page.locator('.b-chg em').count(), 0);
});
test('применили, вернули, применили и сохранили', async () => {
  await page.click('[data-act=w-apply]'); await page.waitForSelector('#f-phone'); assert.equal(await page.inputValue('#f-phone'), '8 900 123-45-67'); await shot('применено');
  await page.click('[data-act=w-undo]'); await bg(first); assert.notEqual(await page.inputValue('#f-phone'), '8 900 123-45-67');
  await say('фон темнее', { changes: [{ theme: 'bg', to: '#0B1322' }] }); await page.click('[data-act=w-apply]'); await bg('#0B1322');
  await page.click('[data-act=save]'); await page.waitForFunction(() => /Сохранено на компьютере/.test(document.body.innerText));
  for (let i = 0; i < 30 && saved().theme.bg !== '#0B1322'; i++) await page.waitForTimeout(200); // база пишется на диск с задержкой
  assert.equal(saved().theme.bg, '#0B1322');
});
test('после ручной правки «Вернуть как было» пропадает', async () => {
  assert.equal(await page.locator('[data-act=w-undo]').count(), 1); await page.fill('#f-tagline', 'Своё'); assert.equal(await page.locator('[data-act=w-undo]').count(), 0);
});
test('нейросеть спрашивает, чего не хватает; непонятный ответ не теряет просьбу', async () => {
  await say('поменяй адрес', { changes: [], ask: 'Какой адрес поставить?' }); await page.waitForFunction(() => /Какой адрес/.test(document.querySelector('#b-words').innerText));
  await say('Баумана, 5', { changes: [{ set: 'address', to: 'Баумана, 5' }] }); await page.waitForSelector('.b-chg'); assert.match(asked.at(-1)[1].content, /поменяй адрес[\s\S]*Какой адрес/);
  await page.click('[data-act=w-drop]'); assert.equal(await page.locator('.b-chg').count(), 0); assert.notEqual(await page.inputValue('#f-address'), 'Баумана, 5');
  await say('сделай красиво', 'ну не знаю'); await page.waitForSelector('.b-say.err'); assert.equal(await page.inputValue('#w-text'), 'сделай красиво');
});
test('отмена ожидания и правка руками во время ожидания', async () => {
  wait = 1500; await say('слоган', { changes: [{ set: 'tagline', to: 'От нейросети' }] }); await page.click('[data-act=w-stop]'); await page.waitForTimeout(1800); assert.equal(await page.locator('.b-chg').count(), 0);
  await say('слоган и подзаголовок', { changes: [{ set: 'tagline', to: 'От нейросети' }, { set: 'sub', to: 'Новый' }] }); await page.fill('#f-tagline', 'Руками'); await page.waitForSelector('.b-chg');
  assert.equal(await page.locator('.b-chg').count(), 1); await page.click('[data-act=w-apply]'); assert.equal(await page.inputValue('#f-tagline'), 'Руками'); assert.equal(await page.inputValue('#f-sub'), 'Новый'); wait = 0;
});
test('узкое окно не ломается, ошибок на странице нет', async () => {
  await say('фон', { changes: [{ theme: 'bg', to: '#FFFFFF' }] }); await page.waitForSelector('.b-chg'); await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400); await shot('узко'); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.b-words *,.b-pane *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName)), []); assert.deepEqual(bad, []);
});
