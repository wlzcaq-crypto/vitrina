// Горячие клиенты и «Когда лучше писать» глазами человека: настоящая программа, сборщик, мессенджер подставные.
// Запуск: node --test scripts/verify-hot.mjs; снимки экрана: SHOTS=папка
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-hot-')), now = Date.now(), DAY = 864e5, HOUR = 36e5, SENT = path.join(dir, 'sent.json');
fs.writeFileSync(SENT, '[]');
fs.writeFileSync(path.join(dir, 'msgr.mjs'), `import fs from 'node:fs'; const F=${JSON.stringify(SENT)};
export const readChat=async()=>({status:'ok',items:[{side:'out',text:'Здравствуйте!',at:${now - 4 * DAY},state:'ok'}],replied:false,texts:[],mine:true}); export const peekChat=async()=>null;
export const closeReaders=async()=>{}; export const setVisible=async()=>{}; export const loginState=async()=>'ready';
export const sendMessage=async(c,t,text)=>{const s=JSON.parse(fs.readFileSync(F,'utf8'));s.push({c,t,text});fs.writeFileSync(F,JSON.stringify(s));return{ok:true}};`);
fs.writeFileSync(path.join(dir, 'pre.mjs'), `import{registerHooks}from'node:module';registerHooks({resolve(s,c,n){return s.endsWith('/messengers.js')?{url:${JSON.stringify(pathToFileURL(path.join(dir, 'msgr.mjs')).href)},shortCircuit:true}:n(s,c)}});
const real=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u?.url||u).includes('127.0.0.1')?real(u,o):Promise.reject(Error('сети нет'));`);
// сборщик отдаёт два открытия «Берёзы»: до них клиент уже открывал демо один раз
const events = [{ id: 1, s: 'bereza', t: 'open', v: 'a', at: now - 20 * HOUR }, { id: 2, s: 'bereza', t: 'open', v: 'a', at: now - 5 * HOUR }];
const hub = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); const after = Number(new URL(q.url, 'http://x').searchParams.get('after')) || 0; r.end(JSON.stringify({ ok: true, redis: true, tg: false, version: 24, events: q.url.startsWith('/api/pull') ? events.filter((e) => e.id > after) : [] })); });
await new Promise((r) => hub.listen(0, '127.0.0.1', r));

let n = 0;
const lead = (name, kind, city, o = {}) => ({ id: 'hot' + ++n, name, kind, source: 'manual', city, address: 'ул. Мира, ' + n, contacts: { phones: ['7999000' + String(1000 + n)], telegram: 'test_place' + n }, goods: [], createdAt: now - 20 * DAY, updatedAt: now - n, status: 'sent', statusAt: now - 4 * DAY, touches: [{ at: now - 4 * DAY, ch: 'tg', variant: 'demo' }], ...o });
const demo = (slug, o) => ({ slug, opens: 6, publishedAt: now - 6 * DAY, publishedUrl: `https://vitrina-${slug}.vercel.app`, beacon: true, ...o });
const V = (h, d) => ({ sid: 's' + h, at: now - h * HOUR, d, p: {} });
const leads = [
  lead('Студия «Лён»', 'nails', 'Казань', { demo: demo('len', { clientOpenAt: now - 26 * HOUR, visits: [V(50, 45), V(30, 130), V(26, 60)] }) }),
  lead('Пекарня «Утро»', 'bakery', 'Новосибирск', { demo: demo('utro', { clientOpens: 1, clientOpenAt: now - 8 * HOUR, edits: [{ sid: 'e', at: now - 8 * HOUR, e: [['hero.t', 'Хлеб', 'Свежий хлеб']], c: '', ph: 0, st: '' }] }) }),
  lead('Автосервис «Берёза»', 'auto', 'Самара', { demo: demo('bereza', { opens: 4, clientOpens: 1, clientOpenAt: now - 40 * HOUR }) }),
  lead('Барбершоп «Один раз»', 'barber', 'Москва', { demo: demo('one', { clientOpens: 1, clientOpenAt: now - 20 * HOUR }) }),
  lead('Кафе «Автоматы»', 'cafe', 'Москва', { demo: demo('auto', { opens: 3, lastOpenAt: now - 3 * DAY }) }),
];
// история для «Когда лучше писать»: кафе охотнее отвечают после обеда, у салонов данных мало
const noon = new Date(now - 12 * DAY).setUTCHours(0, 0, 0, 0);
const hist = (kind, hour, count, hits) => { for (let i = 0; i < count; i++) { const at = noon + (hour - 3) * HOUR + i * 1000, hit = i < hits; leads.push(lead(`${kind} ${hour} ${i}`, kind, 'Москва', { status: 'rejected', statusAt: at + HOUR, touches: [{ at, ch: 'tg', variant: 'demo' }], ...(hit ? { firstReply: { at: at + 3 * HOUR, wroteAt: at + HOUR, ch: 'tg', text: 'нет', kind: 'no', v: 4 }, reply: { at: at + 3 * HOUR, ch: 'tg', text: 'нет', kind: 'no', v: 4, rude: false } } : { status: 'sent', touches: [{ at, ch: 'tg', variant: 'demo' }, { at: at + DAY, ch: 'tg', variant: 'followup' }, { at: at + 2 * DAY, ch: 'tg', variant: 'followup' }], duty: { calledAt: now } }) })); } };
hist('cafe', 10, 110, 4); hist('cafe', 16, 110, 24); hist('beauty', 11, 14, 2);
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries(leads.map((l) => [l.id, l])), settings: { discordRpc: false, hubUrl: 'http://127.0.0.1:' + hub.address().port, hubSecret: 'x', outreach: { repliesFixedV: 4, watch: false, autoCheck: false, tgFolder: false, logged: { tg: now } } } }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); hub.close(); hub.closeAllConnections(); });
for (let i = 0; ; i++) { if (await fetch(URL_).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
const page = await br.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
page.setDefaultTimeout(12000);
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const sent = () => JSON.parse(fs.readFileSync(SENT, 'utf8'));
const names = () => page.$$eval('.td-g.hot .lead-open', (x) => x.map((e) => e.textContent));
await fetch(URL_ + '/api/hub/pull', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });

test('в списке только те, кто открывал сам и не раз; открытия из сборщика учтены', async () => {
  await page.goto(URL_ + '/#/today'); await page.waitForSelector('.td-g.hot');
  const list = await names();
  assert.deepEqual([list[0], ...list.slice(1).sort()], ['Пекарня «Утро»', 'Автосервис «Берёза»', 'Студия «Лён»']);
  const t = await page.innerText('.td-g.hot');
  assert.match(t, /Открывали демо 3 раза/); assert.match(t, /Увидел ваши правки/); assert.match(t, /Мало данных, это общий совет/); assert.match(t, /так чаще отвечают вам/);
  await shot('сегодня');
});
test('«Написать» кладёт текст в поле, без кнопки ничего не уходит', async () => {
  await page.click('.td-row[data-id=hot1] [data-act=td-go]'); await page.waitForSelector('#drawer.on #ch-text');
  assert.match(await page.inputValue('#ch-text'), /Это снова я, насчёт сайта\. То, что я присылал/);
  await page.waitForFunction(() => document.querySelector('#msg-text')?.value.includes('насчёт сайта'));
  assert.match(await page.innerText('#drawer'), /Сейчас у них \d\d:\d\d/);
  assert.deepEqual(sent(), []); await shot('карточка');
});
test('узкое окно и статистика', async () => {
  await page.keyboard.press('Escape'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  assert.ok(await page.$$eval('#td, #td *', (x) => x.every((e) => e.closest('svg') || e.getBoundingClientRect().right <= document.querySelector('.td-page').getBoundingClientRect().right + 1))); await shot('сегодня-узко');
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(URL_ + '/#/stats');
  const card = page.locator('.st-card', { hasText: 'Когда лучше писать' }); await card.waitFor();
  const t = await card.innerText(); assert.match(t, /Кафе\s+15:00–18:00\s+на случайность не похоже/); assert.match(t, /Салоны\s+\d+ из 200\s+9:00–12:00\s+мало данных/);
  await card.scrollIntoViewIfNeeded(); await shot('когда-писать');
  assert.deepEqual(bad, []);
});
