// Экран поиска в боте: выбор городов и категорий, лимит на весь поиск, запуск ровно один раз.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash, timingSafeEqual } from 'node:crypto';
import { planService } from '../lib/bot-search-plan.js';
import { GROUPS, SITE_FILTERS } from '../lib/taxonomy.js';
import { hubTgMain } from '../lib/hubtg.js';
import { botMenu, botPaint } from '../lib/bot-menu.js';

const KEY = 'bot:search-plan:1:27';
function mem(opts = {}) {
  const rows = new Map();
  const db = async (cmds) => cmds.map(([cmd, ...a]) => {
    if (cmd === 'GET') return rows.get(a[0]) || null;
    if (cmd === 'SET') { rows.set(a[0], a[1]); return 'OK'; }
    if (cmd === 'DEL') return rows.delete(a[0]) ? 1 : 0;
    if (cmd === 'EVAL') { const [, n, k, old, value, ttl] = a; assert.equal(n, 1); assert(+ttl > 0); if ((rows.get(k) || '') !== old) return 0; rows.set(k, value); return 1; }
    throw Error(cmd);
  });
  const svc = planService(GROUPS, SITE_FILTERS, opts);
  let n = 0;
  const run = (act, o = {}) => svc.handle({ db, owner: '27', id: 'u' + (++n).toString(36), act, ...o });
  const type = (wait, text) => run('text', { wait, text });
  const obj = () => JSON.parse(rows.get(KEY) || 'null');
  return { rows, db, svc, run, type, obj };
}
const btn = (r, re) => { const b = r.kb.flat().find((x) => re.test(x.text)); assert(b, `нет кнопки ${re}: ${r.kb.flat().map((x) => x.text)}`); return b.callback_data; };
const ok64 = (r) => { for (const b of r.kb.flat()) assert(Buffer.byteLength(b.callback_data) <= 64, b.callback_data); assert(r.text.length <= 4096); assert(r.kb.every((x) => x.length)); };
async function ready(s) { await s.run('sr'); await s.type('city', 'Казань, самара'); return s.type('cat', 'кофейня'); }

test('несколько городов и категорий кнопками и сообщением', async () => {
  const s = mem({ defaults: { cities: ['Казань'] }, cities: ['Казань', 'Бугульма'] });
  let r = await s.run('sr'); ok64(r);
  assert.match(r.text, /Казань/); assert(!r.kb.flat().some((b) => /Найти/.test(b.text)));
  r = await s.run('qs:s:city'); ok64(r); assert.equal(r.wait, 'city');
  r = await s.run(btn(r, /^Бугульма/)); r = await s.run(btn(r, /^Москва/));
  assert.deepEqual(s.obj().cities, ['Казань', 'Бугульма', 'Москва']);
  r = await s.run(btn(r, /Ещё города/)); r = await s.run(btn(r, /^Уфа/)); assert.equal(s.obj().cities.length, 4); btn(r, /✅ Уфа/); btn(r, /◀️/);
  r = await s.type('city', 'спб,  нижний новгород, гусь-Хрустальный\nказань'); ok64(r); assert.equal(r.wait, 'city');
  assert.deepEqual(s.obj().cities.slice(4), ['Санкт-Петербург', 'Нижний Новгород', 'Гусь-Хрустальный']);
  await s.run(btn(r, /Гусь/)); assert(!s.obj().cities.includes('Гусь-Хрустальный'));
  r = await s.run(btn(await s.run('qs:s:city'), /Дальше/)); ok64(r);
  r = await s.run(btn(r, /^Красота/)); r = await s.run(btn(r, /^барбершоп/)); r = await s.run(btn(r, /^маникюр/));
  r = await s.run(btn(r, /Категории/)); btn(r, /✅ Красота · 2/);
  r = await s.run(btn(r, /^Авто/)); r = await s.run(btn(r, /всю категорию/)); ok64(r);
  r = await s.type('cat', 'Вейп шоп'); btn(r, /✅ вейп шоп/);
  assert.equal(s.obj().queries.length, 3 + GROUPS.find((g) => g.name === 'Авто').queries.length);
  ok64(await s.run('sr'));
});
test('быстрые и повторные нажатия не теряют отметки', async () => {
  const s = mem(); const r = await s.run('qs:s:group:0');
  const taps = r.kb.flat().filter((b) => /^qs:q1/.test(b.callback_data)).slice(0, 5).map((b) => b.callback_data);
  await Promise.all(taps.map((t) => s.run(t))); assert.equal(s.obj().queries.length, 5);
  await s.run(taps[0]); assert.equal(s.obj().queries.length, 5);
});
test('пределы и непонятный ввод', async () => {
  const s = mem(); await ready(s);
  let r = await s.type('city', Array.from({ length: 14 }, (_, i) => 'Город' + 'абвгдежзиклмно'[i]).join(',')); assert.equal(s.obj().cities.length, 10); assert.match(r.text, /Не больше 10/);
  for (let i = 0; i < GROUPS.length; i++) ok64(r = await s.run('qs:g1:' + i));
  assert.equal(s.obj().queries.length, 40); ok64(await s.run('sr')); ok64(await s.run('qs:s:cat')); assert((await s.run('sr')).text.length < 1000);
  assert.match((await s.type('cat', '+7 927 455-45-58')).text, /словами/);
  assert.match((await s.type('limit', 'сто')).text, /число/); await s.type('limit', '37'); assert.equal(s.obj().limit, 37);
  for (const x of ['qs:zz', 'qs:c1:нет', 'qs:q1:99:1', 'qs:p:9', 'qs:b1:constructor', 'qs:f:x', 'qs:s:group:99', 'qs']) ok64(await s.run(x));
});
test('лимит один на весь поиск, запуск с экрана, который видели, и ровно один раз', async () => {
  const s = mem(); await ready(s); await s.run('qs:n:100'); await s.run('qs:p:2'); await s.run('qs:b1:maps');
  const r = await s.run('sr'); assert.match(r.text, /до 100 новых заведений на весь поиск/); assert.match(r.text, /по 50 на город/); assert.doesNotMatch(r.text, /план/i);
  const go = btn(r, /Найти до 100/);
  await s.run('qs:n:25'); assert.match((await s.run(go, { direct: true })).toast, /изменился/); assert.equal(s.obj().status, 'draft');
  const go2 = btn(await s.run('sr'), /Найти до 25/);
  assert.equal((await s.run(go2, { direct: true })).queued, true); assert(!(await s.run(go2)).queued);
  let runs = 0; const run = async (d) => { runs++; assert.deepEqual(d.cities, ['Казань', 'Самара']); assert.deepEqual(d.providers, ['yandex', '2gis-web']); assert.deepEqual(d.noBooking, ['maps']); assert.equal(d.target, 25); assert.equal(d.plannedSearch, false); return true; };
  assert.deepEqual((await Promise.all([s.svc.consume(s.db, '27', () => true, run), s.svc.consume(s.db, '27', () => true, run)])).sort(), [false, true]); assert.equal(runs, 1);
  assert.match((await s.run(go2)).toast, /уже запускали/);
  assert.deepEqual(s.obj().cities, ['Казань', 'Самара']); assert.equal(s.obj().limit, 25); // выбор остался для следующего поиска
});
test('отмена, занятая программа, просрочка, чужой владелец, сбой без повтора', async () => {
  const s = mem(); await ready(s); let r = await s.run(btn(await s.run('sr'), /Найти/)); assert.match(r.text, /ждёт компьютер/);
  assert.equal(await s.svc.consume(s.db, '27', () => false, async () => true), false); assert.equal(await s.svc.consume(s.db, '28', () => true, async () => true), false);
  r = await s.run('qs:n:10'); assert.match(r.text, /ждёт компьютер/); r = await s.run(btn(r, /Отменить/)); assert.equal(s.obj().status, 'draft'); assert.match(r.toast, /отменён/);
  await s.run(btn(r, /Найти/)); s.rows.set(KEY, JSON.stringify({ ...s.obj(), until: Date.now() - 1 }));
  assert.equal(await s.svc.consume(s.db, '27', () => true, async () => true), false); r = await s.run('sr'); assert.match(r.text, /не дождалось/);
  await s.run(btn(r, /Найти/)); await assert.rejects(s.svc.consume(s.db, '27', () => true, async () => { throw Error('сеть'); }));
  assert.equal(s.obj().status, 'failed'); assert.equal(await s.svc.consume(s.db, '27', () => true, async () => true), false);
  await assert.rejects(async () => { const x = await s.svc.handle({ db: s.db, owner: '-1', act: 'sr' }); if (x === null) throw Error('owner'); });
});
test('задание, поставленное старым сборщиком, не теряется', async () => {
  const s = mem(); s.rows.set(KEY, JSON.stringify({ id: 'u1', owner: '27', rev: 4, status: 'queued', city: 'Пермь', query: 'пекарня', siteFilter: 'none', provider: 'yandex', noBooking: [], limit: 25, until: Date.now() + 1e6 }));
  let got; assert.equal(await s.svc.consume(s.db, '27', () => true, async (d) => (got = d)), true);
  assert.deepEqual([got.cities, got.queries, got.target, got.plannedSearch], [['Пермь'], ['пекарня'], 25, true]);
});
test('сборщик на Vercel: тот же экран без компьютера, выбор общий, с компьютером не вмешивается', async () => {
  const m = mem(), calls = [], up = []; let alive = false, uid = 8;
  const H = { redis: async (cmds) => { if (cmds[0][0] === 'HGET') return ['dummy', '27', alive ? '1' : null, '0', 'UTC', '0', m.rows.get('wait') || null]; if (cmds[0][0] === 'RPUSH') { up.push(cmds[0][2]); return [1, 1, 1]; } if (cmds[0][0] === 'SET' && /^upd:/.test(cmds[0][1])) return ['OK']; if (cmds[0][1] === 'cset') return [JSON.stringify({ defaultCity: 'Пермь', minRating: 4.2 })]; return m.db(cmds); }, body: async (req) => req.body, send: (_, c) => c };
  const sandbox = { require: () => ({ createHash, timingSafeEqual }), Buffer, Date, JSON, process: { env: { HUB_SECRET: 'local-fixture' } }, console, fetch: async (url, p) => { const j = JSON.parse(p.body); calls.push({ m: url.split('/').pop(), ...j }); return { json: async () => ({ ok: true, result: { message_id: 1 } }) }; } };
  const handler = vm.runInNewContext('(' + hubTgMain.toString() + ')', sandbox)(H, { searchGroups: GROUPS, siteFilters: SITE_FILTERS, statuses: [], icons: {} }, () => {}, vm.runInNewContext('(' + planService.toString() + ')', sandbox), () => {}, () => ({ handle: async () => null, answer: async () => false, queue: async () => [] }), () => false, botMenu, botPaint);
  const header = createHash('sha256').update('local-fixture:tg').digest('hex');
  const post = (u) => handler({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': header }, body: { update_id: ++uid, ...u } }, {});
  const msg = (text, from = 27) => post({ message: { message_id: uid, chat: { id: from, type: 'private' }, from: { id: from }, text } });
  const tap = (data, from = 27) => post({ callback_query: { id: 'c', from: { id: from }, message: { message_id: 1, chat: { type: 'private', id: 27 } }, data } });
  const last = () => { const c = calls.filter((x) => x.text && x.reply_markup).at(-1); return { text: c.text, kb: c.reply_markup.inline_keyboard }; };
  await msg('/search', 41); await tap('sr', 41); assert.equal(m.obj(), null);
  await msg('🔍 Поиск'); assert.match(last().text, /Пермь/); assert.match(last().text, /Рейтинг от 4.2/); assert.match(last().text, /Новый поиск/);
  await tap('qs:s:city'); await msg('Тула, Ижевск'); assert.deepEqual(m.obj().cities, ['Пермь', 'Тула', 'Ижевск']);
  await tap('qs:s:cat'); await msg('кондитерская'); await tap(btn(last(), /Готово/)); assert.match(last().text, /Компьютер выключен/);
  assert.equal(m.rows.has('wait'), false);
  await tap(btn(last(), /Найти до 50/)); assert.match(last().text, /ждёт компьютер/);
  const n = calls.length; alive = true; await tap('qs:s:city'); await tap('sr'); assert.equal(up.length, 2); assert.equal(calls.length, n);
  let got; assert.equal(await m.svc.consume(m.db, '27', () => true, async (d) => (got = d)), true); assert.deepEqual(got.cities, ['Пермь', 'Тула', 'Ижевск']); assert.equal(got.plannedSearch, true);
});
