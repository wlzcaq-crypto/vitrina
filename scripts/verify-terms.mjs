// Окно условий в браузере: первый запуск, отказ, согласие, перезапуск, обновление. База временная, сети нет.
// Главное: пока окно открыто, сервер продолжает работать. Снимки: node scripts/verify-terms.mjs <папка>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-terms-')), DB = path.join(dir, 'db.json');
const base = 'http://127.0.0.1:4391';
let app;
async function start() {
  app = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: '4391', NO_OPEN: '1', VITRINA_DATA_DIR: dir, VITRINA_NO_UPDATES: '1' } });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/api/state')).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error('сервер не запустился');
}
const stop = () => new Promise((r) => { app.once('exit', r); app.kill(); });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await page.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const open = () => page.locator('#terms[open]');
const shot = (n) => shots && page.waitForTimeout(400).then(() => page.screenshot({ path: path.join(shots, n + '.png') }));
try {
  await start();
  await page.goto(base);
  await open().waitFor();
  assert.match(await open().innerText(), /прежде чем начать/);
  await shot('условия-первый-запуск');
  // не закрывается клавишами, кнопка закрыта до галочки
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await page.keyboard.press('Control+j');
  assert.ok(await open().isVisible());
  assert.ok(await page.locator('[data-t=yes]').isDisabled());
  await page.click('[data-t=no]');
  assert.ok(await page.locator('#terms-no').isVisible());
  // сервер работает, пока окно ждёт ответа
  const r = await fetch(base + '/api/leads', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Тест', city: 'Москва', kind: 'beauty', contacts: {} }) });
  assert.ok(r.ok, 'работа без ответа на окно');
  // подделать согласие общей ручкой настроек нельзя
  await fetch(base + '/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ terms: { at: 1 } }) });
  assert.equal((await (await fetch(base + '/api/state')).json()).terms.accepted, null);
  await page.click('#terms .tog:has(#terms-ok)');
  assert.ok(await page.locator('[data-t=yes]').isDisabled(), 'нужно и отдельное согласие на сведения об установке');
  await page.click('.terms-d summary');
  assert.match(await page.locator('.terms-d').innerText(), /случайный номер установки/);
  await shot('согласие-подробно');
  await page.click('#terms .tog:has(#terms-data)');
  await page.click('[data-t=yes]');
  await open().waitFor({ state: 'detached' });
  await page.reload();
  await page.waitForSelector('.nav-i');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#terms').count(), 0, 'второй раз не спрашиваем');
  // посмотреть условия из настроек
  await page.goto(base + '/#/settings?s=app');
  await page.click('[data-act=terms]');
  await open().waitFor();
  await page.keyboard.press('Escape');
  await open().waitFor({ state: 'detached' });
  await shot('настройки');
  await page.waitForTimeout(500);
  await stop();
  // как после обновления: согласие было на прошлой версии
  const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  db.settings.terms.app = '0.0.1';
  fs.writeFileSync(DB, JSON.stringify(db));
  await start();
  await page.goto(base);
  await page.reload();
  await open().waitFor();
  assert.match(await open().innerText(), /Витрина обновилась/);
  await page.setViewportSize({ width: 390, height: 640 });
  const box = await page.locator('[data-t=yes]').boundingBox();
  assert.ok(box.y + box.height <= 640, 'кнопка видна в маленьком окне');
  await shot('условия-маленькое-окно');
  assert.deepEqual(errors, []);
  console.log('PASS условия пользования');
} finally {
  await browser.close();
  app?.kill();
}
