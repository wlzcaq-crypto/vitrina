// Переписка в карточке глазами человека: настоящая программа и окно в браузере, мессенджер и нейросеть подставные.
// Запуск: node --test scripts/verify-chat-ui.mjs; снимки экрана: SHOTS=папка
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-chatui-')), now = Date.now(), FAKE = path.join(dir, 'fake.json');
const at = (min) => now - min * 60000;
const OUT = (text, m, o) => ({ side: 'out', text, at: at(m), state: 'ok', ...o }), IN = (text, m) => ({ side: 'in', text, at: at(m), state: 'ok' });
const chat = [
  OUT('Здравствуйте! Посмотрел вашу карточку на картах: сайта нет, запись только через переписку.\n\nСделал демо-сайт: услуги, цены, фото и запись в пару нажатий.\n\nМогу скинуть скрин, посмотрите?', 1500, { read: true }),
  IN('Здравствуйте!) Сейчас занята, отпишусь, как освобожусь 😊', 1490), IN('У меня запись через Дикиди. Зачем мне сайт?', 1300),
  OUT('Дикиди оставляем, запись можно встроить прямо на страницу.', 1290, { read: true }), IN('Понятно', 80), IN('А сколько стоит?', 79)];
const save = (o) => fs.writeFileSync(FAKE, JSON.stringify(o)), load = () => JSON.parse(fs.readFileSync(FAKE, 'utf8'));
save({ chat, sent: [], ai: [] });
fs.writeFileSync(path.join(dir, 'msgr.mjs'), `import fs from 'node:fs'; const F=${JSON.stringify(FAKE)}; const load=()=>JSON.parse(fs.readFileSync(F,'utf8'));
const shape=(items)=>{const i=items.findIndex(x=>x.side==='out'),a=items.slice(i+1).filter(x=>x.side==='in');return{status:'ok',items,replied:a.length>0,texts:a.map(x=>x.text),mine:i>=0}};
let open=false; export const readChat=async(c,t,o={})=>{open=!o.deep;const x=load().chat;return{...shape(x),...(o.deep?{older:x,full:true}:{})}};
export const peekChat=async()=>open?shape(load().chat):null; export const closeReaders=async()=>{}; export const setVisible=async()=>{}; export const loginState=async()=>'ready';
export const sendMessage=async(c,t,text)=>{const s=load();s.sent.push(text);s.chat.push({side:'out',text,at:Date.now(),state:'ok'});fs.writeFileSync(F,JSON.stringify(s));await new Promise(r=>setTimeout(r,300));return{ok:true}};`);
fs.writeFileSync(path.join(dir, 'pre.mjs'), `import{registerHooks}from'node:module';import fs from'node:fs';const F=${JSON.stringify(FAKE)};
registerHooks({resolve(s,c,n){return s.endsWith('/messengers.js')?{url:${JSON.stringify(pathToFileURL(path.join(dir, 'msgr.mjs')).href)},shortCircuit:true}:n(s,c)}});
const real=globalThis.fetch;globalThis.fetch=async(u,o)=>{if(!String(u).startsWith('http://127.0.0.1:1/'))return String(u).includes('127.0.0.1')?real(u,o):Promise.reject(Error('сети нет'));
const b=JSON.parse(o.body),q=b.messages.map(m=>m.content).join('\\n');let content='{"kind":"yes"}';
if(!/разбирать ответы/.test(q)){const s=JSON.parse(fs.readFileSync(F,'utf8'));s.ai.push(q);fs.writeFileSync(F,JSON.stringify(s));content=JSON.stringify({text:/набросал ответ/.test(q)?'Сделаем за 5 дней.':/выполни его/.test(q)?'Визитка с записью 4 990 ₽.':'Визитка с записью стоит 4 990 ₽. Показать пример?',note:''})}
return new Response(JSON.stringify({choices:[{message:{content},finish_reason:'stop'}]}),{status:200})};`);
const lead = (n, o) => ({ id: 'chat000' + n, name: 'Студия маникюра ' + n, kind: 'beauty', source: 'manual', city: 'Казань', address: 'ул. Мира, ' + n, contacts: { phones: [], telegram: 'cafe_test' + n }, goods: [], createdAt: now, updatedAt: now, touches: [{ at: at(1500), ch: 'tg', variant: 'demo' }], ...o });
const leads = [lead(1, { status: 'sent' }), lead(2, { status: 'new', touches: [] })];
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries(leads.map((l) => [l.id, l])), settings: { discordRpc: false, aiProvider: 'custom', aiUrl: 'http://127.0.0.1:1/v1', customAiKey: 'k', aiModels: { custom: 'm' }, outreach: { watch: false, autoCheck: false, tgFolder: false, logged: { tg: now } } } }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); });
for (let i = 0; ; i++) { if (await fetch(URL_).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
const page = await br.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
page.setDefaultTimeout(12000);
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const has = (t) => page.waitForFunction((x) => document.querySelector('#ch-log')?.innerText.includes(x), t);
const field = (t) => page.waitForFunction((x) => document.querySelector('#ch-text')?.value === x, t);
const open = async (id) => { await page.evaluate(async (x) => (await import('/js/drawer.js')).openDrawer(x, 'msg'), id); await page.waitForSelector('#drawer.on'); };
await page.goto(URL_ + '/#/crm'); await page.waitForTimeout(500);

test('кому не писали, переписки нет', async () => { await open('chat0002'); await page.waitForSelector('#msg-text'); assert.equal(await page.isVisible('#ch-log'), false); });

test('переписка подтянулась вся, внизу последнее сообщение, черновик в поле', async () => {
  await open('chat0001'); await has('А сколько стоит?'); await has('Сделал демо-сайт');
  assert.equal(await page.$$eval('#ch-log li.in, #ch-log li.out', (x) => x.length), 6);
  assert.ok(await page.$eval('#ch-log', (e) => e.scrollHeight - e.scrollTop - e.clientHeight < 3));
  await field('Визитка с записью стоит 4 990 ₽. Показать пример?'); await shot('переписка-и-черновик');
  assert.deepEqual(load().sent, []);
});

test('новое сообщение приходит само и не трогает набранный текст', async () => {
  await page.click('#ch-text'); await page.fill('#ch-text', 'зделаем за 5 дней');
  const s = load(); s.chat.push(IN('И как быстро?', 0)); save(s);
  await has('И как быстро?'); assert.equal(await page.inputValue('#ch-text'), 'зделаем за 5 дней');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ch-text');
  await page.waitForSelector('.ch-var'); await shot('новое-сообщение');
});

test('нейросеть правит текст, прежний можно вернуть', async () => {
  await page.click('[data-act=ch-fix]'); await field('Сделаем за 5 дней.'); assert.match(load().ai.at(-1), /зделаем за 5 дней/);
  await page.click('[data-act=ch-back]'); await field('зделаем за 5 дней');
  await page.click('[data-act=ch-hint][data-v="1"]'); await field('Визитка с записью 4 990 ₽.'); assert.match(load().ai.at(-1), /назови подходящую цену/);
  assert.deepEqual(load().sent, []);
});

test('отправка: сообщение ушло один раз и сразу видно', async () => {
  await page.fill('#ch-text', 'Визитка 4 990 ₽, готово за 5 дней'); await page.press('#ch-text', 'Enter'); assert.deepEqual(load().sent, []);
  await page.fill('#ch-text', 'Визитка 4 990 ₽, готово за 5 дней'); await page.press('#ch-text', 'Control+Enter');
  await has('Визитка 4 990 ₽, готово за 5 дней'); await field('');
  assert.deepEqual(load().sent, ['Визитка 4 990 ₽, готово за 5 дней']);
  await page.waitForTimeout(5000); assert.equal(await page.$$eval('#ch-log li.out', (x) => x.filter((e) => e.innerText.includes('готово за 5 дней')).length), 1);
  await shot('отправлено');
  const l = (await (await fetch(URL_ + '/api/state')).json()).leads.find((x) => x.id === 'chat0001');
  assert.equal(l.status, 'replied'); assert.ok(l.duty.answeredAt >= l.reply.at);
});

test('узкое окно не ломается, ошибок нет', async () => {
  await page.setViewportSize({ width: 760, height: 640 }); await shot('узкое');
  assert.ok(await page.$eval('#drawer .dr-b', (e) => e.scrollWidth <= e.clientWidth + 1)); assert.deepEqual(bad, []);
});
