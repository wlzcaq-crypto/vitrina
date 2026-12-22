// Копия раз в день в настоящей программе на временной базе из 900 карточек: копия, удаление, возврат кнопкой, отмена, испорченный файл.
// node scripts/verify-backup.mjs. SHOTS=<папка>: снимки экрана (нужен playwright).
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import net from 'node:net'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-backup-')), data = path.join(dir, 'data'), out = path.join(dir, 'Копии'), DB = path.join(data, 'db.json');
fs.mkdirSync(data);
const N = 900, leads = {};
for (let i = 0; i < N; i++) leads['t' + i] = {
  id: 't' + i, name: `Проверка ${i}`, kind: 'barber', status: i % 3 ? 'new' : 'replied', source: 'yandex', extId: 'x' + i, city: 'Казань', address: `ул. Тестовая, ${i}`, createdAt: 1, updatedAt: 1, notes: '', rubrics: [], photos: [], goods: [], contactsKnown: true,
  contacts: { phones: ['7999' + String(1000000 + i)] }, point: { lat: 55 + i / 100, lon: 49 },
  ...(i % 3 ? {} : { touches: [{ at: 1000, ch: 'tg' }], reply: { at: 2000, ch: 'tg', text: 'Здравствуйте', kind: 'other', v: 3 }, chat: { ch: 'tg', at: 2000, items: [{ side: 'out', text: 'Добрый день' }, { side: 'in', text: 'Здравствуйте' }] } }),
};
fs.writeFileSync(DB, JSON.stringify({ leads, settings: { vercelToken: 'secret-fixture', senderName: 'Тест', autoPublish: false, tgBot: false, discordRpc: false, outreach: { watch: false, autoCheck: false, repliesFixedV: 3 } } }));
const CHAT = path.join(data, 'chats', 't0.json'), talk = { id: 't0', chats: { tg: { items: [{ side: 'in', text: 'вся переписка' }] } } };
fs.mkdirSync(path.dirname(CHAT)); fs.writeFileSync(CHAT, JSON.stringify(talk));
const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const port = s.address().port; await new Promise((r) => s.close(r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let app;
const start = async () => {
  app = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'ignore', process.env.VERBOSE ? 'inherit' : 'ignore'], env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1', VITRINA_APP_DIR: root, VITRINA_DATA_DIR: data, VITRINA_COPY_DIR: out } });
  for (let i = 0; ; i++) { try { return await call('/api/state'); } catch (e) { if (i > 100 || app.exitCode !== null) throw e; await sleep(80); } }
};
const stop = async () => { const gone = new Promise((r) => app.once('exit', r)); app.kill(); await gone; };
const call = async (p, body) => {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  return { status: r.status, body: await r.json() };
};
const all = async () => Object.fromEntries((await call('/api/state')).body.leads.map((l) => [l.id, l]));
let browser;
try {
  await start();
  let b = (await call('/api/backups')).body;
  assert.equal(b.items.length, 1); assert.ok(b.items[0].daily); assert.equal(fs.readdirSync(out).length, 1);
  assert.ok(!fs.readFileSync(path.join(out, b.items[0].name), 'utf8').includes('secret-fixture'));
  const daily = b.items[0].name;
  console.log('PASS ежедневная копия при запуске, вторая папка без ключей');

  const ids = Object.keys(leads).slice(0, 600);
  assert.equal((await call('/api/leads/bulk-delete', { ids })).status, 200);
  assert.equal(Object.keys(await all()).length, 300);
  fs.rmSync(CHAT, { force: true });
  assert.equal((await call('/api/backups/preview', { name: daily })).body.returned, 600);
  assert.equal(Object.keys(await all()).length, 300, 'счёт базу не меняет');

  if (process.env.SHOTS) {
    const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/#/settings?s=data`);
    await page.locator('#bk-back:enabled').waitFor(); await sleep(600);
    await page.screenshot({ path: path.join(process.env.SHOTS, 'копии.png') });
    await page.click('#bk-back'); await page.locator('#m-ok').waitFor(); await sleep(400);
    await page.screenshot({ path: path.join(process.env.SHOTS, 'вернуть.png') });
    await page.click('#m-ok');
    await page.getByText('Вернулось карточек: 600').waitFor(); await page.locator('#bk-back:enabled').waitFor(); await sleep(600);
    await page.screenshot({ path: path.join(process.env.SHOTS, 'вернулось.png') });
    assert.deepEqual(errors, []);
  } else {
    const t = Date.now(), r = await call('/api/restore?name=' + daily, {});
    assert.equal(r.status, 200); console.log('возврат 600 карточек, мс:', Date.now() - t);
  }
  let now = await all();
  assert.equal(Object.keys(now).length, N); assert.equal(now.t0.chat.items.length, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(CHAT, 'utf8')), talk);
  assert.equal(JSON.parse(fs.readFileSync(DB, 'utf8')).settings.vercelToken, 'secret-fixture');
  console.log('PASS удалённые 600 карточек вернулись с перепиской');

  const undo = (await call('/api/backups')).body.items.find((x) => /before-restore/.test(x.name)).name;
  assert.equal((await call('/api/restore?name=' + undo, {})).body.dropped, 600);
  assert.equal(Object.keys(await all()).length, 300);
  assert.equal((await call('/api/restore?name=' + daily, {})).body.returned, 600);
  assert.equal((await call('/api/restore?name=../db.json', {})).status, 400);
  console.log('PASS отмена возврата и повторный возврат');

  // чёрный список: t1 занесён (уже после копии), карточка удалена; с t2 запрет сняли после второй копии
  await call('/api/blacklist', { ids: ['t1', 't2'] });
  const listed = (await call('/api/backups', {})).body.name;
  assert.equal((await call('/api/blacklist/unblock', { id: 't2' })).status, 200);
  await call('/api/leads/bulk-delete', { ids: ['t1'] });
  assert.equal((await call('/api/restore?name=' + listed + '&full=1', {})).body.returned, 1);
  now = await all();
  assert.ok(now.t1.blocked && !now.t2.blocked);
  assert.deepEqual((await call('/api/blacklist')).body.items.map((x) => x.leadId), ['t1']);
  // удалили и карточку, и сам запрет: из копии возвращаются оба
  await call('/api/blacklist/unblock', { id: 't1' }); await call('/api/leads/bulk-delete', { ids: ['t1'] });
  await call('/api/restore?name=' + listed, {});
  assert.ok((await all()).t1.blocked); assert.equal((await call('/api/blacklist')).body.items.length, 1);
  console.log('PASS чёрный список в копии: запрет возвращается с карточкой, снятый не возвращается');

  await stop();
  const was = Object.keys(JSON.parse(fs.readFileSync(DB, 'utf8')).leads).length; assert.equal(was, N);
  fs.writeFileSync(DB, Buffer.alloc(5000)); // так выглядит файл после отключения света
  const st = (await start()).body;
  assert.ok(st.leads.length === N && st.recovered?.broken && st.leads.find((l) => l.id === 't1').blocked);
  assert.equal(fs.statSync(path.join(data, st.recovered.broken)).size, 5000);
  if (browser) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(`http://127.0.0.1:${port}/`); await page.getByText('База открыта из копии').waitFor(); await sleep(400);
    await page.screenshot({ path: path.join(process.env.SHOTS, 'испорченный-файл.png') });
  }
  console.log(`PASS испорченная база: программа открылась из копии, карточек ${st.leads.length}`);

  await stop(); fs.rmSync(data, { recursive: true }); fs.mkdirSync(data);
  await start();
  b = (await call('/api/backups')).body.items; assert.ok(b.length && b.every((x) => x.out));
  assert.equal((await call('/api/restore?name=' + daily, {})).status, 200);
  assert.equal(Object.keys(await all()).length, N); assert.deepEqual(JSON.parse(fs.readFileSync(CHAT, 'utf8')), talk);
  console.log('PASS папку программы удалили: 900 карточек вернулись из второй папки');
} finally {
  await browser?.close(); if (app.exitCode === null) app.kill(); await sleep(300);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
