// Защита аккаунтов в рассылке. Мессенджеры подменены, сети и настоящих контактов нет.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { guardLevel, guardSignal, guardLimit, guardScan, guardRelease } from '../lib/guard.js';
import { weekOf } from '../lib/health.js';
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
// блокировка: люди, которым программа писала, вдруг «не находятся»
const look = (status) => ({ touches: [{ at: T - 2 * D, ch: 'max', auto: true }], replyCheck: { ch: 'max', status, at: T - H } });
assert.equal(guardScan(many(4, look('no')), 'max', 0, T).kind, 'hidden');
assert.equal(guardScan([...many(4, look('no')), ...many(1, look('ok'))], 'max', 0, T).kind, 'hidden');
assert.equal(guardScan([...many(3, look('no')), ...many(5, look('ok'))], 'max', 0, T), null, 'один-два удалились сами');
assert.equal(guardScan(many(4, look('no')), 'max', T, T), null, 'человек разрешил: старое не считаем');
assert.equal(guardScan(many(6, { ...look('no'), touches: [{ at: T - 2 * D, ch: 'max' }] }), 'max', 0, T), null, 'писал человек сам: чата могло и не быть');
// чаты пустые, отметку «Отправлено» уже сняли
assert.equal(guardScan(many(3, { touches: [], lost: { ch: 'max', at: T - H, touches: [{ at: T - D, auto: true }] } }), 'max', 0, T).kind, 'undelivered');
assert.equal(guardScan(many(3, { touches: [], tgChannel: '@x', lost: { ch: 'tg', at: T - H, touches: [{ at: T - D, auto: true }] } }), 'tg', 0, T), null, 'каналы вместо людей — не недоставка');
// тишина
const quiet = (n, x) => Array.from({ length: n }, (_, i) => lead(i, { touches: [{ at: T - 3 * D, ch: 'max' }], ...x }));
assert.equal(guardScan(quiet(50), 'max', 0, T).kind, 'silence'); assert.equal(guardScan(quiet(49), 'max', 0, T), null, 'мало данных');
assert.equal(guardScan([...quiet(48), ...quiet(2, { reply: { kind: 'other', ch: 'max', at: T - D } })], 'max', 0, T), null);
r = guardSignal({}, 'silence', T); assert.equal(r.level, 'slow'); assert.equal(guardSignal(r.state, 'silence', T + H).changed, false, 'тишина до паузы не доводит');
// остановка до решения человека
r = guardSignal(guardSignal({}, 'limit', T).state, 'banned', T + H); assert.equal(r.changed, true, 'на паузе блокировку всё равно замечаем');
assert.deepEqual([guardLevel(r.state, T + 90 * D).level, guardLevel(r.state, T + 90 * D).hold, guardLimit(50, r.state, T + 90 * D)], ['pause', true, 0], 'сама не снимется');
assert.equal(guardSignal(r.state, 'hidden', T + 2 * H).changed, false);
const warm = guardRelease(r.state, T); assert.deepEqual([0, 1, 3, 6].map((d) => guardLimit(50, warm, T + d * D)), [3, 6, 12, 15]); assert.equal(guardLimit(50, warm, T + 8 * D), 50);
assert.equal(guardLimit(50, guardSignal({}, 'refusals', T).state, T), 15, 'осторожно — это не 25 в день');
// паузы за две недели всё длиннее
let g = {}, at = T; const len = []; for (let i = 0; i < 4; i++) { g = guardSignal(g, 'limit', at).state; len.push((g.pauseUntil - at) / H); at = g.pauseUntil + 1; } assert.deepEqual(len, [24, 72, 168, 168]);
// цифры
const wk = weekOf([lead(0, look('ok')), lead(1, { ...look('ok'), reply: { kind: 'no', ch: 'max', at: T - H, text: 'это спам' } }), lead(2, { touches: [{ at: T - H, ch: 'max+tg', auto: true }] }), lead(3, { touches: [{ at: T - 9 * D, ch: 'max', auto: true }] })], ['max', 'tg'], T);
assert.deepEqual(wk, { max: { sent: 3, replied: 1, refused: 1, angry: 1, silent: 1, waiting: 1, lost: 0 }, tg: { sent: 1, replied: 0, refused: 0, angry: 0, silent: 0, waiting: 1, lost: 0 } });
const seen = (lost) => ({ replyCheck: { ch: 'max', lost } });
assert.equal(guardScan([...many(3, seen(true)), ...many(2, seen(false))], 'max', 0, T).kind, 'undelivered');
assert.equal(guardScan([...many(2, seen(true)), ...many(3, seen(false))], 'max', 0, T), null);
assert.equal(guardScan(many(9), 'max', 0, T), null, 'не знаем — не пугаем');
console.log('PASS правила');

// очередь
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-guard-'));
const timer = globalThis.setTimeout; const waits = [];
const now = Date.now.bind(Date); let offset = 0; Date.now = () => now() + offset; // паузы проходят мгновенно, часы идут вместе с ними
globalThis.setTimeout = (fn, ms, ...a) => { if (ms >= 9000 && ms < 600000) waits.push(ms); return ms >= 4000 && ms < 600000 ? timer(() => { offset += ms; fn(...a); }, 5) : timer(fn, ms, ...a); };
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
await go([add(), add()]); assert(waits.some((x) => x >= 119900 && x <= 300100), 'пауза ' + waits);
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
// выкинуло из аккаунта вскоре после рассылки, как в MAX 23.12: туда больше не пишем, в остальные осторожно
const base = store.settings().outreach;
for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work', touches: [], reply: null, replyCheck: null });
store.updateSettings({ outreach: { ...base, logged: { tg: 1, wa: 1 }, guard: {}, limited: {}, chLog: {}, sentLog: {}, perDay: { tg: 50, wa: 50 }, daily: 100 } }); fail = {}; alerts.length = calls.length = 0;
await go([add()]); assert.deepEqual(calls, ['tg']);
fail = { tg: 'login' }; s = await go([add(), add()]);
assert.deepEqual([alerts.length, alerts[0].level, alerts[0].hold], [1, 'pause', true], 'одно сообщение человеку'); assert.match(alerts[0].why, /выкинуло/);
assert.deepEqual(calls, ['tg', 'tg', 'wa', 'wa'], 'вторую попытку в Telegram не делаем');
let d = await call('', {}, 'GET'); assert.equal(d.health.find((h) => h.ch === 'tg').state, 'stop'); assert.deepEqual([d.health.find((h) => h.ch === 'wa').state, d.health.find((h) => h.ch === 'wa').limit], ['slow', 15]);
// вошли снова: этого мало, разрешает только человек
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { tg: 1, wa: 1 } } }); fail = {};
assert.equal((await call('/send/plan', { ids: [add()] })).chLeft.tg, 0);
await assert.rejects(call('/send/one', { id: add(), ch: 'tg' }), /Новым людям туда сейчас не пишу/, 'и кнопкой в карточке новым не пишем');
// некуда больше писать: заведение ждёт, а не теряется
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { tg: 1 } } });
s = await go([add()]); assert.match(s.pausedReason, /похоже на блокировку, больше туда не пишу/); assert.equal(s.left, 1); await call('/send/stop');
d = await call('/settings', { resetGuard: 'tg' }, 'PUT'); assert.equal(d.health[0].limit, 3, 'после разрешения начинаем с трёх');
console.log('PASS выкинуло после рассылки: стоп, остальные осторожно, разгон с трёх');
// людей, которым писали, больше не находит
store.updateSettings({ outreach: { ...store.settings().outreach, logged: { wa: 1 }, guard: {} } }); alerts.length = 0;
for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work', touches: [], replyCheck: null, reply: null });
for (let i = 0; i < 7; i++) add({ status: 'sent', touches: [{ at: Date.now() - H, ch: 'wa', auto: true }] });
read = { status: 'no' }; await call('/watch'); for (let i = 0; i < 300 && !alerts.length; i++) await wait(10);
assert.deepEqual([alerts[0]?.level, alerts[0]?.hold], ['pause', true]); assert.match(alerts[0].why, /не находит людей.*4 из 4/);
console.log('PASS не находит тех, кому писали');
// бережные настройки: только вниз
d = await call('/settings', { calm: true, perDay: undefined }, 'PUT'); assert.deepEqual([d.settings.daily, d.settings.perDay.tg, d.settings.perDay.max, d.settings.gapMin, d.settings.gapMax, d.tooFast.length], [40, 15, 10, 120, 300, 0]);
console.log('PASS бережные настройки');
// каждое сообщение проверяем: не ушло или не видно — не засчитываем
{
  const reset = (logged) => { store.updateSettings({ outreach: { ...store.settings().outreach, logged, guard: {}, broken: {}, limited: {}, chLog: {}, sentLog: {} } }); for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work', touches: [], replyCheck: null, reply: null, unsure: null, lost: null }); alerts.length = calls.length = 0; fail = {}; read = null; };
  const count = () => { const o = store.settings().outreach; return [o.sentLog?.n || 0, o.chLog?.tg || 0, o.chLog?.wa || 0]; };
  reset({ tg: 1 }); fail = { tg: 'undelivered' };
  let id = add(); let s = await go([id]); let l = store.getLead(id);
  assert.deepEqual([s.sent, s.errors.length, l.status, (l.touches || []).length, l.lost.ch, l.lost.why], [0, 1, 'new', 0, 'tg', 'refused'], 'не принял: не отправлено'); assert.deepEqual(count(), [0, 0, 0]);
  assert.equal(alerts.length, 1); assert.equal((await call('', {}, 'GET')).health.find((h) => h.ch === 'tg').week.lost, 1, 'видно в здоровье');
  await call('/send/stop').catch(() => {});
  // дошло через другой мессенджер: засчитано один раз, недошедшее помним
  reset({ tg: 1, wa: 1 }); fail = { tg: 'undelivered' }; id = add(); await go([id]); l = store.getLead(id);
  assert.deepEqual([l.status, l.touches.length, l.touches[0].ch, l.lost.ch], ['sent', 1, 'wa', 'tg']); assert.deepEqual(count(), [1, 0, 1]);
  // не видно, ушло ли: второй мессенджер не трогаем, повторно не пишем
  reset({ tg: 1, wa: 1 }); fail = { tg: 'unsure' }; id = add(); await go([id]); l = store.getLead(id);
  assert.deepEqual(calls, ['tg']); assert.deepEqual([l.status, (l.touches || []).length, l.unsure.ch], ['new', 0, 'tg']); assert.deepEqual(count(), [0, 1, 0]);
  fail = {}; await assert.rejects(async () => { const r = await call('/send/plan', { ids: [id], again: true }); if (!r.go.length) throw Error(r.skip[0].why); }, /не знаю, дошло ли/);
  // чат прочитали: сообщение там
  const later = async (value, done) => { read = value; store.patchLead(id, { unsure: { ...store.getLead(id).unsure, at: Date.now() - H, seen: 0 } }); for (let i = 0; i < 300 && !done(store.getLead(id)); i++) { if (i % 20 === 0) await call('/watch'); await wait(10); } return store.getLead(id); };
  l = await later({ status: 'ok', items: [{ side: 'out', text: 'тест', state: 'ok' }], replied: false, texts: [] }, (x) => !x.unsure);
  assert.deepEqual([l.status, l.touches.length, l.touches[0].ch, l.unsure], ['sent', 1, 'tg', null]); assert.deepEqual(count(), [1, 1, 0]);
  // чат прочитали: сообщения нет
  store.patchLead(id, { status: 'new', touches: [], unsure: { at: Date.now(), ch: 'tg', text: 'тест', variant: 'demo', auto: true } });
  l = await later({ status: 'ok', items: [{ side: 'in', text: 'Привет', state: 'ok' }], replied: false, texts: [] }, (x) => !x.unsure);
  assert.deepEqual([l.status, l.touches.length, l.unsure, l.lost.why], ['new', 0, null, 'refused']);
  // человек сам посмотрел
  store.patchLead(id, { lost: null, unsure: { at: Date.now(), ch: 'tg', text: 'тест' } }); await call('/unsure', { id }); l = store.getLead(id); assert.deepEqual([l.unsure, l.lost.ch], [null, 'tg']);
  // два подряд не видно: мессенджер в сторону
  reset({ tg: 1 }); await go([add()]); calls.length = 0; fail = { tg: 'unsure' }; await go([add(), add(), add()]); assert.deepEqual(calls, ['tg', 'tg']); assert.ok(store.settings().outreach.broken.tg); await call('/send/stop').catch(() => {});
  console.log('PASS доставка: не ушло и не видно — не засчитано');
}
process.exit(0);
