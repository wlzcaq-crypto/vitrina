// Список контактов в боте: формат, порции, карточка по ссылке, бот на Vercel без компьютера. Без сети.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire, registerHooks } from 'node:module';
import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-contacts-'));
const target = new URL('../lib/tgbot.js', import.meta.url).href;
registerHooks({ load(url, ctx, next) { const r = next(url, ctx); return url !== target ? r : { ...r, source: Buffer.from(r.source).toString('utf8') + '\nexport { handleUpdate as testUpdate };\n' }; } });
let calls = [], failFrom = Infinity;
globalThis.fetch = async (url, o) => {
  assert.match(String(url), /^https:\/\/fixture\.invalid\/botfixture\//);
  const c = { m: String(url).split('/').pop(), v: JSON.parse(o.body) };
  const ok = !(c.m === 'sendMessage' && /^\d+\. /.test(c.v.text) && calls.filter((x) => x.m === 'sendMessage').length >= failFrom);
  if (ok) calls.push(c);
  return { ok, status: 200, json: async () => (ok ? { ok, result: { message_id: 7 } } : { ok, error_code: 429, description: 'Too Many Requests' }) };
};
const { contactBlock } = await import('../lib/bot-contacts.js');
const { snapshot, testUpdate } = await import('../lib/tgbot.js');
const store = await import('../lib/store.js');
const { hubFiles } = await import('../lib/hubsrc.js');
store.updateSettings({ tgToken: 'fixture', tgOwner: '42', tgKeys: 2, tgApi: 'https://fixture.invalid' });

const chat = { id: 42, type: 'private' };
const cb = (data) => ({ update_id: 1, callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } });
const msg = (text) => ({ update_id: 1, message: { text, chat, from: { id: 42 } } });
const sent = () => calls.filter((c) => c.m === 'sendMessage').map((c) => c.v);
const buttons = (v) => (v.reply_markup?.inline_keyboard || []).flat();
const numbers = (vs) => vs.flatMap((v) => [...v.text.matchAll(/^(\d+)\. «Точка (\d+)»/gm)].map((m) => [+m[1], +m[2]]));

test('Формат: ссылки, номер вместо ссылки, «нет», карточка, экранирование', () => {
  assert.equal(contactBlock({ id: 'ab12cd34', name: 'Кофе & <Чай>', contacts: { phones: ['8 (999) 111-22-33'], telegram: '@coffee', whatsapp: '79991112233', vk: 'https://vk.com/public77', max: 'https://max.ru/coffee' } }),
    '«Кофе &amp; &lt;Чай&gt;» +79991112233\n(TG: https://t.me/coffee)\n(WH: https://wa.me/79991112233)\n(VK: https://vk.me/club77)\n(MAX: https://max.ru/coffee)\n\nКарточка: /card_ab12cd34');
  const byPhone = contactBlock({ id: 'a', name: 'Б', contacts: { phones: ['79991112233'] }, msgr: { res: { wa: { status: 'no' } } } });
  assert.match(byPhone, /TG: https:\/\/t\.me\/\+79991112233 · по номеру\)\n\(WH: нет\)\n\(VK: нет\)\n\(MAX: \+79991112233 · по номеру\)/);
  assert.match(contactBlock({ id: 'a', name: 'Г', contacts: { phones: ['74951112233'] } }), /TG: нет\)\n\(WH: нет\)\n\(VK: нет\)\n\(MAX: нет\)/);
  const x = contactBlock({ id: 'a', name: 'Д', contacts: { telegram: '+79260818818', vk: 'https://vk.ru/id628674587', max: '+79260818818' } });
  assert.match(x, /https:\/\/t\.me\/\+79260818818\)/); assert.match(x, /vk\.me\/id628674587/); assert.match(x, /MAX: \+79260818818\)/);
});

const leads = [];
for (let i = 0; i < 120; i++) {
  const l = store.addLead({ name: 'Точка ' + i, status: 'new', source: 'x', city: 'Город', contacts: { phones: ['7999' + String(1000000 + i)] } });
  leads.push(store.patchLead(l.id, { createdAt: 1000 + i }) || store.getLead(l.id));
}

/** Пройти весь список кнопкой «Дальше», между порциями меняя данные. */
async function walk(click, between = () => {}) {
  const all = []; let data = 'ct:all';
  for (let k = 0; data && k < 10; k++) {
    calls = []; await click(cb(data));
    const s = sent(); all.push(...s);
    for (const v of s) assert.ok(v.text.length <= 4096);
    data = buttons(s.at(-1)).find((b) => b.callback_data.startsWith('ct:'))?.callback_data;
    if (data) assert.ok(Buffer.byteLength(data) <= 64);
    between();
  }
  return all;
}
const full = Array.from({ length: 120 }, (_, i) => [i + 1, 119 - i]);

test('Программа включена: кнопка в «Базе», все 120 по одному разу, даже если статусы меняются по ходу', async () => {
  calls = []; await testUpdate(cb('L:all:0'));
  assert.ok(calls.some((c) => c.v.reply_markup?.inline_keyboard.flat().some((b) => b.callback_data === 'ct:all')));
  const got = await walk(testUpdate, () => store.patchLead(leads[60].id, { notes: 'правка ' + Date.now() }));
  assert.deepEqual(numbers(got), full);
  assert.match(got.at(-1).text, /все контакты: 120/);
});
test('Сбой Telegram посередине: продолжение с того же места', async () => {
  calls = []; failFrom = 2; await testUpdate(cb('ct:all'));
  const a = sent(); failFrom = Infinity;
  const next = buttons(a.at(-1)).find((b) => /Продолжить/.test(b.text)).callback_data;
  calls = []; await testUpdate(cb(next));
  const seen = numbers([...a, ...sent()]).map((x) => x[0]);
  assert.deepEqual(seen, seen.map((_, i) => i + 1));
});
test('Ссылка на карточку и /contacts', async () => {
  calls = []; await testUpdate(msg('/card_' + leads[5].id)); assert.match(sent()[0].text, /Точка 5</);
  calls = []; await testUpdate(msg('/contacts')); assert.equal(numbers(sent()).length, 50);
});

test('Компьютер выключен: бот на Vercel выдаёт тот же список и карточку', async () => {
  const now = Date.now(), li = {}, lc = {};
  for (const l of store.allLeads()) { const s = snapshot(l, {}, now, true); li[l.id] = JSON.stringify(s.li); lc[l.id] = JSON.stringify(s.lc); }
  const key = 'k', sig = crypto.createHash('sha256').update(key + ':tg').digest('hex');
  const H = { TG: 'https://fixture.invalid', body: async (r) => r.body, send: (r, status) => { r.status = status; }, redis: async (cs) => cs.map(([c, k, f]) => {
    if (c === 'GET' || c === 'DEL') return null;
    if (c === 'LRANGE') return []; if (c === 'LLEN') return 0;
    if (c === 'HGETALL') return Object.entries(li).flat();
    if (c === 'HGET') return k === 'cfg' ? { tgToken: 'fixture', tgChat: '42', tz: 'UTC' }[f] : k === 'lc' ? lc[f] : null;
    throw Error('неожиданная команда ' + c);
  }) };
  const errors = [];
  const ctx = { require: (n) => (n === '../lib/hub.js' ? H : createRequire(import.meta.url)('node:crypto')), module: { exports: {} }, Buffer, console: { error: (...a) => errors.push(a.join(' ')) }, process: { env: { HUB_SECRET: key } }, fetch: globalThis.fetch };
  vm.runInNewContext(hubFiles().find((x) => x.file === 'api/tg.js').data, ctx);
  const click = async (u) => { const r = {}; await ctx.module.exports({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': sig }, body: u }, r); assert.equal(r.status, 200); };
  calls = []; await click(cb('L:all:0'));
  assert.ok(calls.some((c) => c.v.reply_markup?.inline_keyboard.flat().some((b) => b.callback_data === 'ct:all')));
  assert.deepEqual(numbers(await walk(click)), full);
  calls = []; await click(msg('/card_' + leads[5].id)); assert.match(sent()[0].text, /Точка 5</);
  calls = []; await click(msg('/contacts')); assert.equal(numbers(sent()).length, 50);
  assert.deepEqual(errors, []);
});
