// «Здоровье аккаунтов» глазами человека: настоящая программа и окно в браузере, мессенджеры и сеть подставные.
// Повторяет случай с MAX 23.12.2026: выкинуло после рассылки, вошли снова, и людей, которым писали, он не находит.
// Запуск: node scripts/verify-health.mjs; снимки экрана: SHOTS=папка; своя база: DB=файл (берём только карточки и настройки рассылки)
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-health-')), now = Date.now(), H = 36e5;
fs.writeFileSync(path.join(dir, 'msgr.mjs'), `export const readChat=async(c)=>c==='max'?{status:'no'}:{status:'ok',items:[],replied:false,texts:[],mine:true};
export const peekChat=async()=>null; export const closeReaders=async()=>{}; export const setVisible=async()=>{}; export const loginState=async()=>'ready'; export const selfTest=async()=>({status:'ok',sent:true});
export const sendMessage=async()=>{throw Error('в проверке никому не пишем')};`);
fs.writeFileSync(path.join(dir, 'pre.mjs'), `import{registerHooks}from'node:module';const T=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>T(f,ms>=4000&&ms<=10000?20:ms,...a);
registerHooks({resolve(s,c,n){return s.endsWith('/messengers.js')?{url:${JSON.stringify(pathToFileURL(path.join(dir, 'msgr.mjs')).href)},shortCircuit:true}:n(s,c)}});
const real=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u?.url||u).includes('127.0.0.1')?real(u,o):Promise.reject(Error('сети нет'));`);
const lead = (i, ch, x = {}) => ({ id: 'h' + ch + i, name: `Кофейня ${ch} ${i}`, kind: 'cafe', source: 'manual', status: 'sent', city: 'Казань', contacts: { phones: [], telegram: 'cafe_' + i, max: '+7999000' + (1000 + i), whatsapp: '7999000' + (1000 + i) }, goods: [], touches: [{ at: now - 20 * H, ch, auto: true, variant: 'demo' }], createdAt: now, updatedAt: now, ...x });
const rows = (n, ch, x) => Array.from({ length: n }, (_, i) => lead(i, ch, x));
let db = { leads: Object.fromEntries([...rows(18, 'max'), ...rows(9, 'wa'), lead(50, 'wa', { status: 'rejected', touches: [{ at: now - 40 * H, ch: 'wa', auto: true }], reply: { ch: 'wa', at: now - 5 * H, kind: 'no', text: 'Это спам, не пишите' } })].map((l) => [l.id, l])),
  settings: { outreach: { daily: 100, perDay: { max: 50, tg: 50, wa: 50, vk: 50 }, gapMin: 10, gapMax: 60, order: ['max', 'tg', 'wa', 'vk'], logged: { max: now, wa: now, tg: now }, guard: { max: { at: now - 3 * H, kind: 'login', why: 'слетел вход', pauseUntil: 0, slowUntil: now + 69 * H } } } } };
if (process.env.DB) { const d = JSON.parse(fs.readFileSync(process.env.DB, 'utf8')); db = { leads: d.leads, settings: { outreach: d.settings.outreach } }; }
Object.assign(db.settings, { discordRpc: false, outreach: { ...db.settings.outreach, autoCheck: false, rotateSet: true, watch: false } });
const tried = (i, x) => lead(i, 'tg', { status: 'demo', touches: [], ...x });
if (!process.env.DB) Object.assign(db.leads, Object.fromEntries([tried(90, { unsure: { at: now - 6e5, ch: 'tg', text: 'Здравствуйте', auto: true } }), tried(91, { lost: { at: now - 6e5, ch: 'tg', why: 'refused', touches: [{ at: now - 6e5, ch: 'tg', auto: true }] } })].map((x) => Array.isArray(x) ? x : [x.id, x])));
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(db));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_NO_TERMS: '1', VITRINA_NO_UPDATES: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what) => { for (let i = 0; i < 150; i++) { if (await fn().catch(() => 0)) return; await wait(100); } throw Error('Не дождались: ' + what + '\n' + log.slice(-800)); };
const api = async (p, o = {}) => (await fetch(URL_ + '/api/outreach' + p, { ...o, headers: { 'content-type': 'application/json', origin: URL_ }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) })).json();
const of = (d, ch) => d.health.find((h) => h.ch === ch);
let br;
try {
  await until(() => api(''), 'программу');
  br = await chromium.launch();
  const page = await br.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  const bad = []; page.on('pageerror', (e) => bad.push(e.message));
  const shot = async (n, sel) => { if (process.env.SHOTS) { await wait(400); await (sel ? page.locator(sel) : page).screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); } };
  await page.goto(URL_ + '/#/settings?s=outreach'); await page.waitForSelector('[data-hl=max]');
  await api('/watch', { method: 'POST', body: {} });
  await until(async () => of(await api(''), 'max')?.hold, 'остановку MAX');
  let d = await api(''); assert.match(of(d, 'max').why, /не находит людей/); assert.equal(of(d, 'max').limit, 0);
  for (const k of ['wa', 'tg']) if (of(d, k)) assert(['slow', 'pause'].includes(of(d, k).state), k + ' тоже осторожно');
  await page.reload(); await page.waitForSelector('[data-hl=max] .hl-s.stop'); await page.waitForSelector('.toast.err'); await shot('здоровье');
  await page.setViewportSize({ width: 480, height: 1000 }); assert(await page.evaluate(() => document.querySelector('.hl').scrollWidth <= document.querySelector('.hl').clientWidth), 'узкое окно'); await shot('узко', '.hl'); await page.setViewportSize({ width: 1280, height: 1000 });
  await page.click('[data-oc=calm]'); await page.waitForSelector('[data-oc=calm]', { state: 'detached' });
  d = await api(''); assert.equal(d.settings.perDay.max, 15); assert.equal(d.settings.gapMin, 120);
  await page.click('[data-hl=max] [data-oc=reset-guard]'); await page.waitForSelector('[data-hl=max] .hl-s.slow');
  assert.equal(of(await api(''), 'max').limit, 3); await shot('разрешили');
  // карточка: не видно, дошло ли, и «не дошло»
  if (!process.env.DB) {
    await page.evaluate(async () => { const m = await import('/js/drawer.js'); m.openDrawer('htg90', 'msg'); }); await page.waitForSelector('[data-act=unsure-no]'); await shot('не видно в чате');
    await page.click('[data-act=unsure-no]'); await page.waitForSelector('[data-act=unsure-no]', { state: 'detached' }); await page.getByText(/не дошло: мессенджер его не принял/).first().waitFor(); await shot('не дошло');
  }
  assert.deepEqual(bad, []);
  console.log('PASS здоровье аккаунтов: MAX остановлен, видно почему, бережные настройки, разгон с трёх');
} finally { await br?.close(); pc.kill(); await wait(300); fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
