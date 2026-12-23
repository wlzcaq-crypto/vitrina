// Защита аккаунтов в рассылке. Мессенджеры подменены, сети и настоящих контактов нет.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { guardLevel, guardSignal, guardLimit, guardScan } from '../lib/guard.js';
const H = 36e5, D = 24 * H, T = Date.now();
// правила
let r = guardSignal(undefined, 'refusals', T);
assert.equal(r.level, 'slow'); assert.equal(guardLimit(15, r.state, T), 8); assert.equal(guardLimit(1, r.state, T), 1); assert.equal(guardLimit(0, r.state, T), 0);
assert.equal(guardLevel(r.state, T + 3 * D + 1).level, 'ok');
r = guardSignal(r.state, 'undelivered', T + H); assert.equal(r.level, 'pause', 'второй признак — пауза'); assert.equal(guardLimit(15, r.state, T + 2 * H), 0);
assert.equal(guardSignal(r.state, 'refusals', T + 2 * H).changed, false, 'на паузе не повторяемся');
assert.equal(guardLevel(r.state, T + 26 * H).level, 'slow', 'после паузы осторожно'); assert.equal(guardLevel(r.state, T + 5 * D).level, 'ok');
assert.equal(guardSignal({}, 'limit', T).level, 'pause', 'лимит — сразу пауза');
const lead = (i, x = {}) => ({ touches: [{ at: T - 2 * D, ch: 'max' }], ...x }), no = (text = 'не нужно') => ({ reply: { kind: 'no', ch: 'max', at: T - H, text } });
const many = (n, x) => Array.from({ length: n }, (_, i) => lead(i, x));
assert.equal(guardScan([...many(5), ...many(2, no())], 'max', 0, T), null, 'два отказа — норма');
assert.equal(guardScan([...many(7), ...many(3, no())], 'max', 0, T).kind, 'refusals');
assert.equal(guardScan([...many(40), ...many(3, no())], 'max', 0, T), null, '3 из 43 — мало');
assert.equal(guardScan([...many(8), ...many(2, no('это спам'))], 'max', 0, T).kind, 'refusals', 'жалобы весят больше');
assert.equal(guardScan([...many(7), ...many(3, no())], 'max', T, T), null, 'старые отказы второй раз не считаем');
assert.equal(guardScan([...many(7), ...many(3, no())], 'tg', 0, T), null, 'другой мессенджер не виноват');
const seen = (lost) => ({ replyCheck: { ch: 'max', lost } });
assert.equal(guardScan([...many(3, seen(true)), ...many(2, seen(false))], 'max', 0, T).kind, 'undelivered');
assert.equal(guardScan([...many(2, seen(true)), ...many(3, seen(false))], 'max', 0, T), null);
assert.equal(guardScan(many(9), 'max', 0, T), null, 'не знаем — не пугаем');
console.log('PASS правила');

// очередь
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-guard-'));
const timer = globalThis.setTimeout; const waits = [];
const now = Date.now.bind(Date); let offset = 0; Date.now = () => now() + offset; // паузы проходят мгновенно, часы идут вместе с ними
globalThis.setTimeout = (fn, ms, ...a) => { if (ms >= 9000 && ms < 60000) waits.push(ms); return ms >= 4000 && ms < 60000 ? timer(() => { offset += ms; fn(...a); }, 5) : timer(fn, ms, ...a); };
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
const calls = []; let fail = {}, read = null;
globalThis.__send = async (ch) => { calls.push(ch); if (fail[ch]) throw Object.assign(new Error(fail[ch]), { code: fail[ch] }); return { ok: true }; };
globalThis.__read = async () => read;
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const readChat=(...a)=>globalThis.__read(...a);export const setVisible=async()=>{};' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
store.updateSettings({ outreach: { trial: false, watch: false, autoCheck: false, from: 0, to: 24, gapMin: 10, gapMax: 10, breakEvery: 0, logged: { tg: 1, wa: 1 }, order: ['tg', 'wa', 'max', 'vk'] } });
let n = 0; const alerts = [];
const add = (x = {}) => { const id = 'g' + n++; store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture' + id, whatsapp: '7999000' + (1000 + n), phones: [] } }); if (Object.keys(x).length) store.patchLead(id, x); return id; };
const api = createOutreachApi({ onAlert: (a) => { alerts.push(a); }, json: (res, code, data) => ({ code, data }), readBody: async (q) => q.body, readyMessage: async () => ({ text: 'тест', variant: 'demo' }), withDemoInfo: (x) => x });
const call = async (w, body = {}, method = 'POST') => (await api({ method, body }, {}, new URL('http://localhost/api/outreach' + w))).data;
const wait = (ms) => new Promise((q) => timer(q, ms));
const go = async (ids) => { await call('/send/start', { ids, confirm: true, opts: { check: false } }); for (let i = 0; i < 400; i++) { await wait(10); const s = (await call('', {}, 'GET')).send; if (!s.running || s.pausedReason) return s; } throw Error('Не дождались'); };
// лимит в Telegram: он на паузе, пишем в WhatsApp, человеку одно сообщение
fail = { tg: 'limit' };
let s = await go([add(), add(), add()]);
assert.equal(s.sent, 3); assert.deepEqual(calls, ['tg', 'wa', 'wa', 'wa'], 'после предупреждения в Telegram больше не лезем');
assert.equal(alerts.length, 1); assert.equal(alerts[0].level, 'pause'); assert.equal(alerts[0].name, 'Telegram');
// назавтра в полночь лимит снимается, а пауза ещё держится
store.updateSettings({ outreach: { ...store.settings().outreach, limited: {} } });
let p = await call('/send/plan', { ids: [add()] }); assert.equal(p.go[0].ch, 'wa'); assert.equal(p.chLeft.tg, 0); assert.equal(p.guard.tg.level, 'pause');
// всё закрыто: очередь ждёт и не теряется
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { tg: 1 } } });
s = await go([add()]); assert.match(s.pausedReason, /Telegram: пауза, берегу аккаунт/); assert.equal(s.left, 1); await call('/send/stop');
// человек снял паузу
await call('/settings', { resetGuard: 'tg' }, 'PUT'); assert.deepEqual((await call('', {}, 'GET')).guard, {});
console.log('PASS лимит: пауза, другой мессенджер, снятие');
// слетел вход: сбавляем темп, паузы вдвое длиннее
fail = { tg: 'login' }; alerts.length = 0; await go([add()]);
assert.deepEqual([alerts.length, alerts[0].level, alerts[0].why], [1, 'slow', 'слетел вход']); await call('/send/stop');
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { tg: 1 } } }); fail = {}; waits.length = 0;
await go([add(), add()]); assert(waits.some((x) => x >= 19900 && x <= 20100), 'пауза ' + waits);
p = await call('/send/plan', { ids: [add()] }); assert(p.chLeft.tg <= 8, 'лимит вдвое меньше');
await call('/logout', { service: 'tg' }); assert.equal(alerts.length, 1, 'сам отключил — не тревога');
console.log('PASS слетел вход: темп вдвое ниже');
// отказы при чтении ответов
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { wa: 1 }, guard: {} } }); alerts.length = 0;
for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work', touches: [] });
for (let i = 0; i < 4; i++) add({ status: 'sent', touches: [{ at: Date.now() - H, ch: 'wa' }] });
read = { status: 'ok', items: [], replied: true, texts: ['Нет, не интересно, не пишите'] };
await call('/watch'); for (let i = 0; i < 300 && !alerts.length; i++) await wait(10);
assert.deepEqual([alerts.length, alerts[0]?.level], [1, 'slow']); assert.match(alerts[0].why, /много отказов \(3 из 4/);
console.log('PASS рост отказов');
process.exit(0);
