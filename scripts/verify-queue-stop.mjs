// «Остановить» и настройка перерыва в очереди авторассылки. Мессенджеры подменены, сети и настоящих контактов нет.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-queue-stop-'));
const timer = globalThis.setTimeout;
// короткая пауза 10–15 с проходит мгновенно, длинный перерыв остаётся настоящим
const now = Date.now.bind(Date); let offset = 0; Date.now = () => now() + offset;
globalThis.setTimeout = (fn, ms, ...a) => (ms >= 5000 && ms <= 15000 ? timer(() => { offset += ms; fn(...a); }, 20) : timer(fn, ms, ...a));
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
let hang = false; const calls = [];
globalThis.__send = (ch, target, text, { signal } = {}) => {
  calls.push(ch);
  if (!hang) return Promise.resolve({ ok: true });
  return new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('Остановлено'), { code: 'stopped' })), { once: true }));
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const setVisible=async()=>{};' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
store.updateSettings({ outreach: { watch: false, autoCheck: false, from: 0, to: 24, gapMin: 10, gapMax: 10, logged: { tg: 1, wa: 1 }, daily: 50, order: ['tg', 'max', 'wa', 'vk'] } });
const ids = [];
const add = (n) => { const got = []; for (let i = 0; i < n; i++) { const id = 'q' + ids.length; ids.push(id); got.push(id); store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture' + id, whatsapp: '7999000' + String(1000 + ids.length), phones: [] } }); } return got; };
const api = createOutreachApi({ json: (res, code, data) => ({ code, data }), readBody: async (r) => r.body, readyMessage: async () => ({ text: 'тест', variant: 'demo' }), withDemoInfo: (x) => x, makeDemo: () => new Promise(() => {}) });
const call = (w, body = {}, method = 'POST') => api({ method, body }, {}, new URL('http://localhost/api/outreach' + w));
const st = async () => (await call('', {}, 'GET')).data.send;
const wait = (ms) => new Promise((r) => timer(r, ms));
const until = async (fn) => { for (let i = 0; i < 300; i++) { if (await fn()) return; await wait(10); } throw Error('Не дождались'); };
const start = (list, opts = {}) => call('/send/start', { ids: list, confirm: true, opts: { check: false, demo: false, ...opts } });
const stop = async () => { const t = Date.now(); const r = await call('/send/stop'); return { ms: Date.now() - t, s: r.data.send }; };

// 1. во время отправки
hang = true;
let l = add(3); await start(l); await until(() => calls.length === 1);
let r = await stop();
assert(r.ms < 1000 && !r.s.running && !r.s.left, JSON.stringify(r));
assert.equal(r.s.errors.length, 0); assert.deepEqual(calls, ['tg'], 'после остановки не пробуем другой мессенджер');
assert.equal((store.getLead(l[0]).touches || []).length, 0); assert.equal(store.getLead(l[0]).status, 'new');
console.log('PASS остановка во время отправки, мс:', r.ms);
// 2. пока делается демо-сайт
l = add(2); await start(l, { demo: true }); await until(async () => /демо/.test((await st()).step));
r = await stop(); assert(r.ms < 1000 && !r.s.running && !r.s.errors.length);
console.log('PASS остановка во время демо-сайта, мс:', r.ms);
// 3. перерыв по настройке: после 2 сообщений 15 минут; остановка во время перерыва
hang = false; calls.length = 0;
const set = await call('/settings', { breakEvery: 2, breakMin: 15, breakMax: 15 }, 'PUT');
assert.deepEqual([set.data.settings.breakEvery, set.data.settings.breakMin, set.data.settings.breakMax], [2, 15, 15]);
l = add(4); await start(l); await until(async () => (await st()).sent === 2 && (await st()).nextAt);
await wait(80); let s = await st(); const min = (s.nextAt - Date.now()) / 60000;
assert(s.sent === 2 && min > 14.9 && min < 15.4, 'перерыв ' + min); assert.match(s.step, /Перерыв после 2/);
r = await stop(); assert(r.ms < 1000 && !r.s.running); assert.equal(calls.length, 2);
console.log('PASS перерыв 15 минут после 2 сообщений; остановка в перерыве, мс:', r.ms);
// 4. 0 — без перерывов, подряд уходят все
await call('/settings', { breakEvery: 0 }, 'PUT'); calls.length = 0;
l = add(7); await start(l); await until(async () => !(await st()).running); assert.equal(calls.length, 7);
console.log('PASS без перерывов ушли все 7');
process.exit(0);
