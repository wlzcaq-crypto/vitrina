// Фоновая проверка номеров: сбой на одной карточке не останавливает остальные, аккаунт под ограничением не трогаем.
// Мессенджеры подменены, номера вымышленные.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-check-')); process.env.VITRINA_WATCH_DELAY = '999999';
const timer = globalThis.setTimeout, every = globalThis.setInterval;
globalThis.setTimeout = (fn, ms, ...a) => timer(fn, ms >= 8000 && ms <= 30000 ? 5 : ms, ...a);
globalThis.setInterval = (fn, ms, ...a) => every(fn, ms >= 60000 && ms <= 100000 ? 25 : ms, ...a);
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
const calls = [];
globalThis.__check = async (phone, services) => { calls.push([phone, services.join()]); if (phone.endsWith('9')) throw Error('Браузер закрылся'); return Object.fromEntries(services.map((k) => [k, { status: phone.endsWith('8') ? 'unknown' : k === 'max' ? 'yes' : 'no', at: Date.now() }])); };
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const checkPhone=(...a)=>globalThis.__check(...a);export const readChat=async()=>({status:"unknown"});' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi, autoQueue } = await import('../lib/outreach.js');
const DAY = 864e5;
store.updateSettings({ outreach: { autoCheck: true, checkDaily: 60, checkServices: ['wa', 'tg', 'max'], logged: { tg: 1, wa: 1, max: 1 }, guard: { tg: { pauseUntil: Date.now() + DAY } } } });
const add = (id, n, at) => { store.addLead({ id, name: id, status: 'new', contacts: { phones: ['7999000000' + n] } }); store.patchLead(id, { createdAt: at }); };
add('fail', 9, Date.now()); add('odd', 8, Date.now() - 1000); add('a', 1, Date.now() - 2000); add('b', 2, Date.now() - 3000);
createOutreachApi({ json: () => {}, readBody: async () => ({}), readyMessage: async () => ({}), withDemoInfo: (x) => x });
await new Promise((r) => timer(r, 1500));
const L = (id) => store.getLead(id);
assert(L('fail').msgr.failAt > 0 && !L('fail').msgr.at, 'сбой записан'); assert.equal(calls.filter((c) => c[0].endsWith('9')).length, 1, 'одну и ту же карточку подряд не мучаем');
assert.equal(L('odd').msgr.res.max.tries, 1); assert.equal(calls.filter((c) => c[0].endsWith('8')).length, 1);
for (const id of ['a', 'b']) assert.equal(L(id).contacts.max, id === 'a' ? '+79990000001' : '+79990000002', 'очередь дошла до остальных');
const paused = calls.every((c) => !c[1].includes('tg'));
assert(paused, 'на паузе в Telegram номера не проверяем: ' + JSON.stringify(calls));
// новая карточка из поиска попадает в очередь сама
add('found', 3, Date.now()); assert.equal(autoQueue(['found']), 1); await new Promise((r) => timer(r, 300)); assert.equal(L('found').contacts.max, '+79990000003');
// не вышло второй раз — следующая попытка через три дня, а не завтра
store.patchLead('odd', { msgr: { at: 1, res: { wa: { status: 'unknown', at: Date.now() - 2 * DAY, tries: 2 }, max: { status: 'unknown', at: Date.now() - 2 * DAY, tries: 2 } } } });
await new Promise((r) => timer(r, 200)); assert.equal(calls.filter((c) => c[0].endsWith('8')).length, 1);
console.log('PASS фоновая проверка номеров');
process.exit(0);
