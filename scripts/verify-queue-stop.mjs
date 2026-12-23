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
globalThis.setTimeout = (fn, ms, ...a) => (ms >= 4000 && ms <= 15000 ? timer(() => { offset += ms; fn(...a); }, 20) : timer(fn, ms, ...a));
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
let hang = false, odd = '', testRes = {}; const calls = [], tests = [], reads = []; let readRes = null;
globalThis.__test = async (ch, o) => { tests.push([ch, o.send]); return testRes[ch] || { status: 'ok', sent: o.send }; };
const folders = []; let folderErr = '';
globalThis.__folder = async (chat) => { folders.push(chat); if (folderErr) throw Error(folderErr); return 'added'; };
const tgFolders = []; let tgErr = null;
globalThis.__tgFolder = async (chat) => { tgFolders.push(chat); if (tgErr) throw tgErr; return 'added'; };
const files = []; let fileErr = null, fileRes = { ok: true, verified: true };
globalThis.__file = async (ch, target, file, o) => { files.push([ch, file, o.name]); if (fileErr) throw fileErr; return fileRes; };
globalThis.__read = async (...a) => { reads.push(a); return readRes; };
globalThis.__send = (ch, target, text, { signal } = {}) => {
  calls.push(ch);
  if (odd === ch) return Promise.reject(Object.assign(new Error('MAX: нет кнопки +'), { debug: 'x' }));
  if (!hang) return Promise.resolve({ ok: true, chat: ch === 'max' ? '777' : ch === 'tg' ? '555' : undefined });
  return new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('Остановлено'), { code: 'stopped' })), { once: true }));
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const setVisible=async()=>{};export const selfTest=(...a)=>globalThis.__test(...a);export const readChat=(...a)=>globalThis.__read(...a);export const maxToFolder=(...a)=>globalThis.__folder(...a);export const tgToFolder=(...a)=>globalThis.__tgFolder(...a);export const sendFile=(...a)=>globalThis.__file(...a);' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
store.updateSettings({ outreach: { trial: false, watch: false, autoCheck: false, from: 0, to: 24, gapMin: 10, gapMax: 10, logged: { tg: 1, wa: 1 }, daily: 50, order: ['tg', 'max', 'wa', 'vk'] } });
const ids = [];
const add = (n) => { const got = []; for (let i = 0; i < n; i++) { const id = 'q' + ids.length; ids.push(id); got.push(id); store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture' + id, whatsapp: '7999000' + String(1000 + ids.length), phones: [] } }); } return got; };
const replies = [];
const api = createOutreachApi({ onReply: async (lead, reply) => { replies.push(reply); }, json: (res, code, data) => ({ code, data }), readBody: async (r) => r.body, readyMessage: async () => ({ text: 'тест', variant: 'demo' }), withDemoInfo: (x) => x, makeDemo: () => new Promise(() => {}), makePromo: (id) => film(id) });
let film = async (id) => ({ file: '/tmp/' + id + '.mp4', lead: store.getLead(id) });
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
// 5. проверка перед запуском: слетел вход и поменялся вид
const only = (logged, order) => store.updateSettings({ outreach: { ...store.settings().outreach, guard: {}, logged, order, broken: {}, tested: {}, limited: {} } });
const testDone = async () => { await until(async () => !(await call('', {}, 'GET')).data.test.running); return (await call('', {}, 'GET')).data; };
const addMax = () => { const id = 'm' + ids.length; ids.push(id); store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture' + id, phones: ['+7999000' + String(2000 + ids.length)] } }); return id; };
only({ max: 1, tg: 1, wa: 1 }, ['max', 'tg', 'wa', 'vk']);
let one = addMax();
testRes = { max: { status: 'broken', note: 'нет кнопки +' } }; calls.length = 0;
await call('/test', { ids: [one] }); let d = await testDone();
assert.deepEqual(tests, [['max', true], ['tg', true]], 'проверяем только мессенджеры этого списка');
assert.equal(d.settings.broken.max.why, 'нет кнопки +'); assert.equal(calls.length, 0);
assert.equal((await call('/send/plan', { ids: [one] })).data.go[0].ch, 'tg', 'сломанный обходим');
tests.length = 0; testRes = { tg: { status: 'login' } };
await call('/test', { ids: [one] }); d = await testDone();
assert.equal(d.settings.broken.max, undefined, 'повторная проверка снимает отметку'); assert.equal(d.settings.logged.tg, 0);
assert.deepEqual(tests, [['max', true], ['tg', false]], 'второй тест за день сообщение не шлёт');
console.log('PASS проверка перед запуском: поломка, вход, сообщение раз в день');
// 6. MAX сломался посреди рассылки, запасных нет: очередь не теряется
only({ max: 1 }, ['max', 'tg', 'wa', 'vk']); odd = 'max'; calls.length = 0;
l = [addMax(), addMax(), addMax(), addMax()]; await start(l); await until(async () => /MAX: не прошёл/.test((await st()).pausedReason));
s = await st(); assert.equal(calls.length, 2, 'после двух непонятных страниц больше не долбимся'); assert.equal(s.left, 4); assert.equal(s.errors.length, 0);
r = await stop(); assert(!r.s.running);
console.log('PASS поломка посреди рассылки: 2 попытки, все 4 заведения остались в очереди');
// 7. ответ в MAX: статус, уведомление в бот, чат открывается напрямую
odd = ''; only({ max: 1 }, ['max', 'tg', 'wa', 'vk']); one = addMax(); await start([one]); await until(async () => (await st()).sent === 1 && !(await st()).running);
assert.equal(store.getLead(one).msgr.res.max.chat, '777');
assert.deepEqual(folders, ['777']); assert.equal(store.getLead(one).msgr.res.max.folder, true);
const T = store.getLead(one).touches; T[0].at -= 10 * 60000; store.patchLead(one, { touches: T });
for (const x of store.allLeads()) if (x.id !== one && x.status === 'sent') store.patchLead(x.id, { status: 'work' });
readRes = { status: 'ok', chat: '777', items: [], replied: true, texts: ['Да, интересно, сколько стоит?'] };
await call('/watch'); await until(() => replies.length === 1);
assert.equal(reads[0][0], 'max'); assert.equal(reads[0][2].chat, '777'); assert.equal(store.getLead(one).status, 'replied'); assert.equal(replies[0].text, 'Да, интересно, сколько стоит?');
assert.deepEqual(folders, ['777'], 'кто уже в папке, того не трогаем');
console.log('PASS ответ в MAX: «Ответили» и событие для бота');
// 8. папка «Лиды»: старых добавляем при чтении; ошибка папки не мешает рассылке и не повторяется без конца
await until(async () => !(await call('', {}, 'GET')).data.watch.running);
readRes = { status: 'ok', chat: '888', items: [], replied: false, texts: [] }; folders.length = 0;
const old = addMax(); store.patchLead(old, { status: 'sent', touches: [{ at: Date.now() - 3600e3, ch: 'max' }] });
await call('/watch'); await until(() => store.getLead(old).msgr?.res?.max?.folder); assert.deepEqual(folders, ['888']); assert.equal(store.getLead(old).status, 'sent');
await until(async () => !(await call('', {}, 'GET')).data.watch.running);
folderErr = 'чата не видно в списке'; folders.length = 0;
l = [addMax(), addMax(), addMax()]; await start(l); await until(async () => !(await st()).running);
assert.equal((await st()).sent, 3); assert.equal((await st()).errors.length, 0); assert.equal(folders.length, 2);
await call('/settings', { maxFolder: false }, 'PUT'); assert.equal((await call('', {}, 'GET')).data.settings.maxFolder, false);
console.log('PASS папка «Лиды»: старые, ошибка не мешает отправке, выключатель');
// 9. то же в Telegram: после отправки, старые при чтении, нет места под папку — сразу перестаём пробовать
const watched = async () => until(async () => !(await call('', {}, 'GET')).data.watch.running);
await watched(); for (const x of store.allLeads()) store.patchLead(x.id, { status: 'work' });
only({ tg: 1 }, ['tg', 'max', 'wa', 'vk']); store.updateSettings({ outreach: { ...store.settings().outreach, sentLog: {}, chLog: {}, perDay: { tg: 50 }, guard: { tg: { at: Date.now() } } } }); tgFolders.length = 0;
[one] = add(1); await start([one]); await until(async () => !(await st()).running);
assert.deepEqual(tgFolders, ['555']); assert.equal(store.getLead(one).tgChat.folder, true);
const [was, alien] = add(2); for (const id of [was, alien]) store.patchLead(id, { status: 'sent', touches: [{ at: Date.now() - 3600e3, ch: 'tg' }] });
readRes = { status: 'ok', chat: '666', items: [], replied: false, texts: [], mine: true };
await call('/watch'); await until(() => store.getLead(was).tgChat?.folder && store.getLead(alien).tgChat?.folder); await watched();
assert.equal(tgFolders.filter((x) => x === '666').length, 2);
store.patchLead(was, { replyCheck: null, tgChat: null }); store.patchLead(alien, { status: 'work' }); readRes = { ...readRes, mine: false }; tgFolders.length = 0;
await call('/watch'); await until(() => store.getLead(was).replyCheck); await watched(); assert.deepEqual(tgFolders, [], 'нашего сообщения в чате нет: это не лид');
tgErr = Object.assign(Error('уже максимум папок'), { full: true }); l = add(2); await start(l); await until(async () => !(await st()).running);
s = await st(); assert.equal(s.sent, 2); assert.equal(s.errors.length, 0); assert.equal(tgFolders.length, 1); assert(s.log.some((x) => /папка «Лиды» не получилась/.test(x.name)));
await call('/settings', { tgFolder: false }, 'PUT'); assert.equal((await call('', {}, 'GET')).data.settings.tgFolder, false);
console.log('PASS папка «Лиды» в Telegram');
// 10. личный ролик вслед за первым сообщением
const demoLeads = (n) => { const got = add(n); for (const id of got) store.patchLead(id, { demo: { slug: id, config: {} } }); return got; };
const done = async (list, opts) => { files.length = 0; await start(list, opts); await until(async () => !(await st()).running); return st(); };
s = await done(demoLeads(1)); assert.equal(files.length, 0, 'по умолчанию выключено');
l = demoLeads(2); const [plain] = add(1); store.patchLead(l[1], { status: 'sent', touches: [{ at: Date.now() - 9 * 864e5, ch: 'tg' }] });
let pl = (await call('/send/plan', { ids: [...l, plain], opts: { promo: true, check: false, again: true } })).data;
assert.deepEqual([pl.promo, pl.needPromo, pl.noPromo, pl.canPromo], [1, 1, 1, true]);
s = await done([...l, plain], { promo: true, again: true }); assert.equal(s.sent, 3);
assert.deepEqual(files, [['tg', '/tmp/' + l[0] + '.mp4', 'Тест ' + l[0] + ' - видео.mp4']], 'только первое сообщение и только с демо');
assert.equal(store.getLead(l[0]).sentFiles.promo.ch, 'tg'); assert(!store.getLead(l[0]).sentFiles.promo.unsure);
fileRes = { ok: true, verified: false }; l = demoLeads(1); s = await done(l, { promo: true }); assert.equal(store.getLead(l[0]).sentFiles.promo.unsure, true); assert(s.log.some((x) => /в чате его не увидел/.test(x.name)));
fileErr = Error('файл не принят'); l = demoLeads(2); s = await done(l, { promo: true });
assert.equal(s.sent, 2); assert.equal(s.errors.length, 0); assert.equal(store.getLead(l[0]).touches.length, 1); assert(s.log.some((x) => /ролик не отправился \(файл не принят\)/.test(x.name)));
fileErr = null; const good = film; film = async () => { throw Error('съёмка сорвалась'); }; s = await done(demoLeads(1), { promo: true });
assert.equal(s.sent, 1); assert.equal(files.length, 0); assert(s.log.some((x) => /ролик не снялся/.test(x.name)));
film = () => new Promise(() => {}); l = demoLeads(1); await start(l, { promo: true }); await until(async () => /Снимаю ролик/.test((await st()).step));
r = await stop(); assert(r.ms < 1000 && !r.s.running); assert.equal((store.getLead(l[0]).touches || []).length, 0);
film = good; await call('/settings', { promo: true }, 'PUT'); await done(demoLeads(1)); assert.equal(files.length, 1, 'включено в настройках: работает и из бота');
console.log('PASS личный ролик: выключатель, только первое сообщение, сбой не мешает отправке, остановка');
process.exit(0);
