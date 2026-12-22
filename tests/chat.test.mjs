// Переписка в карточке: склейка истории, синхронизация, отправка, текст от нейросети. Без сети и мессенджеров.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerHooks } from 'node:module';

process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-chat-'));
process.env.VITRINA_WATCH_DELAY = '99999999';
const timer = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => { const t = timer(fn, ms, ...a); if (ms > 20000) t.unref(); return t; };
const asked = [];
globalThis.fetch = async (url, o) => {
  assert.match(String(url), /^http:\/\/ai\.test/, 'кроме подставной нейросети, никуда не ходим');
  const body = JSON.parse(o.body), kind = /разбирать ответы/.test(body.messages[0].content);
  if (!kind) asked.push(body.messages[1].content);
  return new Response(JSON.stringify({ choices: [{ message: { content: kind ? '{"kind":"yes"}' : '{"text":"Готовый текст","note":""}' }, finish_reason: 'stop' }] }), { status: 200 });
};
const chats = {}, sent = [], calls = [];
let open = '', fail = null;
const shape = (items) => { const i = items.findIndex((x) => x.side === 'out'), after = items.slice(i + 1).filter((x) => x.side === 'in'); return { status: 'ok', items: items.slice(-60), replied: after.length > 0, texts: after.map((x) => x.text), mine: i >= 0 }; };
globalThis.__m = {
  readChat: async (ch, target, o) => { calls.push(['read', target, !!o.deep]); open = o.deep ? '' : target; return { ...shape(chats[target]), ...(o.deep ? { older: chats[target], full: true } : {}) }; },
  peekChat: async (ch, target) => { calls.push(['peek', target]); return open === target ? shape(chats[target]) : null; },
  sendMessage: async (ch, target, text) => { if (fail) throw fail; sent.push([ch, target, text]); chats[target].push({ side: 'out', text }); return { ok: true }; },
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: ['readChat', 'peekChat', 'sendMessage'].map((n) => `export const ${n}=(...a)=>__m.${n}(...a);`).join('') } : next(url, ctx); } });

const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
const { join, merged } = await import('../lib/chat-log.js');
store.updateSettings({ aiProvider: 'custom', aiUrl: 'http://ai.test/v1', customAiKey: 'k', aiModels: { custom: 'm' }, outreach: { autoCheck: false, watch: false, maxFolder: false, tgFolder: false, logged: { tg: 1 } } });
const api = createOutreachApi({ json: (res, code, body) => ({ code, ...body }), readBody: async (r) => r.body, readyMessage: async () => ({}), withDemoInfo: (x) => x, onReply: async () => {} });
const post = (p, body = {}) => api({ method: 'POST', body }, {}, new URL('http://x/api/outreach/chat/' + p));
const IN = (text, o) => ({ side: 'in', text, ...o }), OUT = (text, o) => ({ side: 'out', text, ...o });
const add = (id, extra = {}) => { store.addLead({ id, name: 'Тест ' + id, status: 'sent', contacts: { telegram: id, phones: [] } }); return store.patchLead(id, { status: 'sent', touches: [{ at: Date.now() - 864e5, ch: 'tg' }], ...extra }); };
const texts = (r) => r.chat.items.map((x) => x.text);
const until = async (ok) => { for (let i = 0; i < 300; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('не дождались'); };

test('склейка: продолжение, повторы, удалённое сообщение, другой чат', () => {
  const t = (l) => l?.map((x) => x.text).join(' ');
  const A = [OUT('а'), IN('ок'), OUT('б'), IN('ок')];
  assert.equal(t(join(A, [IN('ок'), IN('в')])), 'а ок б ок в', 'короткий повтор приклеился к концу');
  assert.equal(t(join(A, A)), 'а ок б ок');
  assert.equal(t(join(A, [OUT('а'), OUT('б'), IN('ок'), IN('г')])), 'а б ок г', 'удалённое в мессенджере пропало и здесь');
  assert.equal(t(join([OUT('1'), IN('2'), OUT('3')], [IN('2, правка'), OUT('3'), IN('4')])), '1 2, правка 3 4', 'исправленное сообщение не задвоилось');
  assert.equal(join(A, [IN('совсем другое')]), null);
  assert.equal(t(merged({ target: 'x', items: A }, [IN('новый')], { target: 'y' }).items), 'новый', 'контакт сменили: старую переписку не смешиваем');
  // отправленное отсюда ещё не прочитано в мессенджере
  const now = Date.now(), prev = { target: 'x', at: now, items: [...A, OUT('моё', { at: now, local: true })] };
  assert.equal(t(merged(prev, A, { target: 'x' }).items), 'а ок б ок моё');
  assert.equal(t(merged(prev, [...A, OUT('моё')], { target: 'x' }).items), 'а ок б ок моё', 'без повтора');
  // MAX и VK показывают только часы
  const noon = new Date(2026, 11, 22, 12, 0).getTime();
  const m = merged({ target: 'x', at: noon - 3600e3, items: A }, [...A, IN('пришло', { clock: '11:40' })], { target: 'x', now: noon });
  assert.equal(m.items.at(-1).at, new Date(2026, 11, 22, 11, 40).getTime());
});

test('открыли карточку: вся история, новое появляется само, ответ и черновик записаны', async () => {
  add('one');
  chats.one = [...Array.from({ length: 80 }, (_, i) => (i % 2 ? OUT : IN)('старое ' + i)), OUT('Сделал демо')];
  let r = await post('get', { id: 'one' });
  assert.deepEqual([r.code, r.ch, r.places, r.chat.items.length], [200, 'tg', ['tg'], 0]);
  r = await post('sync', { id: 'one' });
  assert.equal(r.state, 'ok'); assert.equal(r.chat.items.length, 81); assert.equal(r.chat.full, true);
  await post('sync', { id: 'one' });
  chats.one.push(IN('Сколько стоит?'));
  const reads = calls.filter((x) => x[0] === 'read').length;
  r = await post('sync', { id: 'one' });
  assert.equal(texts(r).at(-1), 'Сколько стоит?'); assert.equal(r.chat.items.length, 82);
  assert.equal(calls.filter((x) => x[0] === 'read').length, reads, 'чат не открывали заново');
  // прошлый ответ ещё разбирался: новый запишется при следующем опросе
  await until(() => store.getLead('one').replyDraft);
  await new Promise((r) => setTimeout(r, 30));
  await post('sync', { id: 'one' });
  await until(() => /Сколько стоит/.test(store.getLead('one').reply.text) && store.getLead('one').replyDraft);
  const l = store.getLead('one');
  assert.equal(l.status, 'replied'); assert.equal(l.reply.text.split('\n').at(-1), 'Сколько стоит?'); assert.ok(l.chat.items.length <= 15, 'в базе только конец разговора');
});

test('отправка из поля: устаревший экран, обычный ответ, сбой', async () => {
  const l = store.getLead('one');
  assert.equal((await post('send', { id: 'one', text: 'А', last: 'старое 78' })).code, 409); assert.equal(sent.length, 0);
  const r = await post('send', { id: 'one', text: 'Визитка 4 990 ₽', last: 'Сколько стоит?' });
  assert.equal(r.code, 200); assert.deepEqual(sent, [['tg', 'one', 'Визитка 4 990 ₽']]);
  assert.equal(texts(r).at(-1), 'Визитка 4 990 ₽'); assert.ok(r.lead.duty.answeredAt >= l.reply.at); assert.equal(r.lead.touches.length, 1);
  assert.equal(texts(await post('sync', { id: 'one' })).filter((t) => t === 'Визитка 4 990 ₽').length, 1, 'после чтения не задвоилось');
  fail = Object.assign(new Error('Нет подтверждения'), { sent: true });
  const bad = await post('send', { id: 'one', text: 'Ещё', last: 'Сколько стоит?' });
  fail = null;
  assert.equal(bad.code, 502); assert.match(bad.error, /Проверьте переписку/); assert.notEqual(texts(bad).at(-1), 'Ещё');
});

test('клиент молчит: сообщение идёт как повторное, с отметкой в касаниях', async () => {
  add('two'); chats.two = [OUT('Привет')]; sent.length = 0;
  const r = await post('send', { id: 'two', text: 'Посмотрели?' });
  assert.equal(r.code, 200, r.error); assert.equal(sent.length, 1);
  assert.equal(r.lead.touches.length, 2); assert.equal(r.lead.touches[1].kind, 'follow'); assert.equal(r.lead.status, 'sent');
  assert.equal(texts(r).at(-1), 'Посмотрели?');
});

test('нейросеть: читает переписку, правит набросок, ничего не отправляет и не сохраняет', async () => {
  sent.length = 0; asked.length = 0;
  const was = JSON.stringify(store.getLead('two'));
  const r = await post('suggest', { id: 'two', hint: 'покороче', own: 'зделаем за 5 дней' });
  assert.equal(r.text, 'Готовый текст');
  assert.match(asked[0], /Разработчик: Посмотрели\?/); assert.match(asked[0], /выполни его: покороче/); assert.match(asked[0], /зделаем за 5 дней/);
  await post('suggest', { id: 'two' }); assert.match(asked[1], /клиент на него пока не ответил/);
  assert.equal(sent.length, 0); assert.equal(JSON.stringify(store.getLead('two')), was);
});

test('кому не писали и кто в чёрном списке', async () => {
  add('three', { touches: [], status: 'new' }); assert.equal((await post('sync', { id: 'three' })).code, 400);
  add('four', { blocked: true }); chats.four = [OUT('Привет')];
  assert.equal((await post('send', { id: 'four', text: 'А' })).code, 400);
  store.updateSettings({ outreach: { ...store.settings().outreach, logged: {} } });
  assert.equal((await post('sync', { id: 'two' })).state, 'login');
});
