// Проба первого сообщения и стоп-кран глазами человека: настоящая программа, бот и окно в браузере; Telegram, мессенджер и сеть подставные.
// Запуск: node --test scripts/verify-trial.mjs; снимки экрана: SHOTS=папка
import { tgBody, tgResult, SCREEN } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-trialui-')), now = Date.now(), FAKE = path.join(dir, 'fake.json');
const load = () => JSON.parse(fs.readFileSync(FAKE, 'utf8')), save = (o) => fs.writeFileSync(FAKE, JSON.stringify(o));
save({ sent: [], says: {} });
fs.writeFileSync(path.join(dir, 'msgr.mjs'), `import fs from 'node:fs'; const F=${JSON.stringify(FAKE)}; const load=()=>JSON.parse(fs.readFileSync(F,'utf8'));
export const readChat=async(c,t)=>{const s=load().says[String(t).replace(/^@/,'')];return{status:'ok',items:[],replied:!!s,texts:s?[s]:[],mine:true}};
export const peekChat=async()=>null; export const closeReaders=async()=>{}; export const setVisible=async()=>{}; export const loginState=async()=>'ready'; export const selfTest=async()=>({status:'ok',sent:true});
export const sendMessage=async(c,t,text)=>{const s=load();s.sent.push(text);fs.writeFileSync(F,JSON.stringify(s));return{ok:true}};`);
fs.writeFileSync(path.join(dir, 'pre.mjs'), `import{registerHooks}from'node:module';
// паузы между чтением переписок по 4–10 секунд проходят сразу
const T=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>T(f,ms>=4000&&ms<=10000?50:ms,...a);
registerHooks({resolve(s,c,n){return s.endsWith('/messengers.js')?{url:${JSON.stringify(pathToFileURL(path.join(dir, 'msgr.mjs')).href)},shortCircuit:true}:n(s,c)}});
const real=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u?.url||u).includes('127.0.0.1')?real(u,o):String(u).includes('.vercel.app')?new Response("<html><script>/*demo*/</script></html>",{status:200,headers:{'content-type':'text/html'}}):Promise.reject(Error('сети нет'));`);
const sent = [], queue = []; let uid = 1, mid = 100, botOk = true;
const tg = http.createServer((req, res) => {
  const b = []; req.on('data', (d) => b.push(d)); req.on('end', async () => {
    const m = req.url.split('/').pop().split('?')[0], j = await tgBody(Buffer.concat(b), req.headers['content-type']).catch(() => ({}));
    let result = true;
    if (m === 'getMe') result = { id: 1, username: 'test_bot' };
    else if (m === 'getUpdates') { for (let i = 0; i < 20 && !queue.length; i++) await new Promise((r) => setTimeout(r, 50)); result = queue.splice(0); }
    else if (m === 'answerCallbackQuery') sent.push({ m, text: j.text || '' });
    else if (SCREEN.includes(m)) { result = tgResult(m, Number(j.message_id) || ++mid); sent.push({ m, ...j, id: result.message_id }); }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(botOk ? { ok: true, result } : { ok: false, description: 'бот недоступен' }));
  });
}).listen(0); await new Promise((r) => tg.once('listening', r));
const lead = (id, o) => [id, { id, name: 'Кофейня ' + id, kind: 'cafe', source: 'manual', status: 'demo', city: 'Казань', address: 'ул. Мира, 1', contacts: { phones: [], telegram: 'cafe_' + id }, goods: [], touches: [], createdAt: now, updatedAt: now, demo: { slug: id, config: {}, savedAt: now, publishedUrl: `https://demo-${id}.vercel.app` }, ...o }];
const old = (id) => lead(id, { status: 'sent', touches: [{ at: now - 36e5, ch: 'tg', variant: 'demo', auto: true }] });
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries([lead('new00001'), lead('new00002'), lead('new00003'), lead('new00004'), old('old00001'), old('old00002'), old('old00003')]),
  settings: { tgToken: 'x', tgOwner: '27', tgApi: 'http://127.0.0.1:' + tg.address().port, tgDigestHour: (new Date().getHours() + 5) % 24, discordRpc: false, outreach: { watch: false, autoCheck: false, tgFolder: false, variant: 'demo', rotateSet: true, from: 0, to: 24, gapMin: 200, gapMax: 200, logged: { tg: now } } } }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); tg.close(); tg.closeAllConnections(); });
const until = async (f, what, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 50))) { const x = await f(); if (x) return x; } throw Error(`не дождались: ${what}\n${JSON.stringify(sent.slice(-3), null, 1)}\n${log.slice(-1500)}`); };
await until(() => fetch(URL_).then((r) => r.ok, () => 0), 'программа');
const api = async (u, body, method = 'POST') => (await fetch(URL_ + u, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})).json();
const st = async () => (await api('/api/outreach')).send;
const wait = (from, re) => until(() => sent.slice(from).findLast((x) => re.test(x.text || '')), String(re));
const tap = (m, label, re) => { const b = m.reply_markup.inline_keyboard.flat().find((x) => label.test(x.text)); assert(b, 'нет кнопки ' + label); const n = sent.length; queue.push({ update_id: uid++, callback_query: { id: 'q' + uid, from: { id: 27 }, message: { message_id: m.id, chat: { id: 27, type: 'private' } }, data: b.callback_data } }); return wait(n, re); };
const page = await br.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
page.setDefaultTimeout(12000);
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
await page.goto(URL_ + '/#/crm'); await page.waitForTimeout(500);
const launch = async (ids) => { await page.evaluate(async (x) => (await import('/js/outreach.js')).bulkSend(x), ids); await page.waitForSelector('#m-ok:not([disabled])'); };

test('из окна: проба открывается сама, приходит в бот, людям ничего; «Всё ок» в боте', async () => {
  await launch(['new00001', 'new00002', 'new00003', 'new00004']);
  assert.equal(await page.isChecked('[data-ro=trial]'), true); await shot('запуск');
  await page.uncheck('[data-ro=test]', { force: true }); await page.waitForTimeout(300); await page.click('#m-ok');
  await page.waitForSelector('.trial-text'); const text = await page.innerText('.trial-text'); await shot('проба-в-окне');
  assert.match(text, /demo-new00001\.vercel\.app|демо/i); assert.equal(load().sent.length, 0);
  const m = await wait(0, /Проверьте первое сообщение/); assert.match(m.text, /blockquote/); assert.equal(m.reply_markup.inline_keyboard[0][0].url, 'https://demo-new00001.vercel.app#v-owner');
  assert.equal((await st()).trial.tg, true);
  if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'бот-проба.json'), JSON.stringify(m, null, 1));
  await page.keyboard.press('Escape'); await page.evaluate(async () => (await import('/js/modals.js')).close());
  await page.waitForSelector('[data-oa=trial]'); await shot('плашка-ждёт');
  await tap(m, /Всё ок/, /Авторассылка/);
  await until(() => load().sent.length === 1, 'отправку'); assert.equal(load().sent[0], text, 'ушёл ровно показанный текст');
  await tap(m, /Всё ок/, /неактуально/); assert.equal(load().sent.length, 1);
});
test('три отказа подряд: пауза, причина в боте и в окне', async () => {
  const s = load(); for (const x of ['old00001', 'old00002', 'old00003']) s.says['cafe_' + x] = 'Нет, спасибо, не нужно'; save(s);
  const n = sent.length; await api('/api/outreach/watch', {});
  const m = await wait(n, /Поставил рассылку на паузу/); assert.match(m.text, /Подряд 3 отказа/);
  assert.equal((await st()).manuallyPaused, true); assert.equal(load().sent.length, 1);
  await page.waitForFunction(() => /Подряд 3 отказа/.test(document.querySelector('#outreach-bar')?.innerText || '')); await shot('стоп-кран');
  await tap(m, /Остановить/, /Остановить рассылку\?/); await api('/api/outreach/send/stop', {}); assert.equal((await st()).running, false);
});
test('бот не отвечает: проба всё равно в окне, пропуск и остановка', async () => {
  await page.evaluate(() => document.querySelector('#toasts')?.replaceChildren()); // уведомления об отказах закрывают кнопку ещё 15 секунд
  botOk = false; await launch(['new00002', 'new00003']); await page.uncheck('[data-ro=test]', { force: true }); await page.waitForTimeout(300); await page.click('#m-ok');
  await page.waitForSelector('.trial-text'); await until(async () => (await st()).trial?.tg === false, 'отметку, что бот молчит', 30000);
  const key = (await st()).trial.key; await page.click('[data-tr=skip]'); await until(async () => { const t = (await st()).trial; return t && t.key !== key && t.id === 'new00003'; }, 'пробу на следующем');
  await api('/api/outreach/send/stop', {}); assert.equal(load().sent.length, 1);
});
test('настройки', async () => {
  await page.evaluate(async () => (await import('/js/modals.js')).close());
  await page.goto(URL_ + '/#/settings?s=outreach'); await page.waitForSelector('#oa-brake', { state: 'attached' });
  await page.evaluate(() => { const e = document.querySelector('#oa-brake'); e.closest('details')?.setAttribute('open', ''); e.scrollIntoView({ block: 'center' }); }); await shot('настройки');
  await page.evaluate(() => { const e = document.querySelector('#oa-brake'); e.value = '5'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await until(async () => (await api('/api/outreach')).settings.brakeAfter === 5, 'сохранение'); assert.deepEqual(bad, []);
});
