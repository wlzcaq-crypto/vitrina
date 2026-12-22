import test from 'node:test';
import assert from 'node:assert/strict';
import { expireInfo, createExpire } from '../lib/demo-expire.js';

const DAY = 864e5, now = Date.now();
const S = { demoExpire: true, demoExpireDays: 3, followupDays: 3, followupMax: 2, vercelToken: 't' };
const ago = (d) => now - d * DAY;
const L = (x = {}) => ({ id: 'a', name: 'А', status: 'sent', statusAt: 0, touches: [], ...x, demo: { slug: 'a-1', publishedUrl: 'https://a.vercel.app', project: 'prj_1', publishedAt: ago(30), ...x.demo } });
const sent = (...d) => ({ touches: d.map((n) => ({ at: ago(n) })) });
const dueIn = (x, s = S) => { const r = expireInfo(L(x), s); return r && Math.round((r.due - now) / DAY); };

test('срок идёт от последнего сообщения, первое напоминание ждём', () => {
  assert.equal(dueIn(sent(0)), 6); // напоминание на 3-й день и ещё 3 дня
  assert.equal(dueIn(sent(3, 0)), 3);
  assert.equal(dueIn(sent(0), { ...S, followupMax: 0 }), 3);
  assert.equal(dueIn(sent(9), { ...S, demoExpireDays: 7 }), 1);
});
test('отказ: от дня отказа, а если уломали, не трогаем', () => {
  assert.equal(dueIn({ status: 'rejected', statusAt: ago(1), ...sent(20) }), 2);
  for (const status of ['replied', 'deal', 'new', 'work', 'demo']) assert.equal(dueIn({ status, ...sent(20) }), null);
});
test('не трогаем заказы, оставленные, ответивших заявкой и неопубликованные', () => {
  for (const deal of [{ payments: [{ amount: 1 }] }, { contractNo: 5 }, { order: { startedAt: 1 } }, { invoices: [{ no: 1 }] }, { care: { on: true } }])
    assert.equal(dueIn({ status: 'rejected', statusAt: ago(20), deal }), null);
  assert.equal(dueIn({ ...sent(20, 10), deal: { price: 5000, payments: [], invoices: [], contractNo: null, order: null, care: null } }), -7);
  assert.equal(dueIn({ ...sent(20), demo: { keep: 1 } }), null);
  assert.equal(dueIn({ ...sent(20), demo: { publishedUrl: '' } }), null);
  assert.equal(dueIn({ ...sent(20), inquiries: [{ at: ago(5) }] }), null);
  assert.equal(dueIn({ ...sent(5, 4), inquiries: [{ at: ago(9) }] }), -1);
});
test('новая публикация и отложенное дело сдвигают срок', () => {
  assert.equal(dueIn({ ...sent(20, 10), demo: { publishedAt: now } }), 3);
  assert.equal(dueIn({ ...sent(20, 10), duty: { plan: { at: now + 5 * DAY } } }), 8);
});

function rig(leads, over = {}) {
  const db = Object.fromEntries(leads.map((l) => [l.id, l])), settings = { ...S }, log = { warned: [], gone: [], removed: [] };
  const store = { settings: () => settings, allLeads: () => Object.values(db), getLead: (id) => db[id], save() {}, patchLead: (id, p) => Object.assign(db[id], p) };
  const e = createExpire({ store, unpublish: async (t, slug) => log.removed.push(slug), warn: async (b) => log.warned.push(b), done: (g) => log.gone.push(...g.map((l) => l.id)), ready: async () => true, busy: () => false, ...over });
  return { e, db, settings, log, go: (t) => e.sweep(t, { warmup: 0 }) };
}
const old = (id, x = {}) => ({ ...L({ ...sent(20, 10), ...x }), id });

test('сначала предупреждение, через сутки удаление; карточка и файлы остаются', async () => {
  const r = rig([old('a')]);
  await r.go(now); assert.equal(r.log.warned.length, 1); assert.deepEqual(r.log.removed, []);
  await r.go(now + DAY - 1000); assert.equal(r.log.warned.length, 1); assert.deepEqual(r.log.removed, []);
  await r.go(now + DAY); assert.deepEqual(r.log.removed, ['a-1']); assert.deepEqual(r.log.gone, ['a']);
  assert.equal(r.db.a.demo.publishedUrl, ''); assert.equal(r.db.a.demo.slug, 'a-1'); assert.equal(r.db.a.demo.takenDown.why, 'silent');
  await r.go(now + 9 * DAY); assert.equal(r.log.removed.length, 1);
});
test('«Оставить», ответ и новое сообщение отменяют удаление', async () => {
  const r = rig([old('a'), old('b'), old('c')]);
  await r.go(now);
  r.e.keep('a'); r.db.b.status = 'replied'; r.db.c.touches.push({ at: now + 1000 });
  await r.go(now + DAY + 5000); assert.deepEqual(r.log.removed, []);
  await r.go(now + 3 * DAY + 5000); assert.deepEqual(r.log.removed, [], 'после нового сообщения нужно новое предупреждение');
  await r.go(now + 4 * DAY + 9000); assert.deepEqual(r.log.removed, ['a-1']);
  assert.deepEqual(r.log.gone, ['c']);
});
test('предупреждение не дошло: срок не идёт', async () => {
  const r = rig([old('a')], { warn: async () => false });
  await r.go(now); await r.go(now + 5 * DAY); assert.deepEqual(r.log.removed, []); assert.equal(r.db.a.demo.warned, null);
});
test('ошибка Vercel: сайт числится опубликованным, пробуем снова', async () => {
  let fail = true;
  const r = rig([old('a')], { unpublish: async () => { if (fail) throw Error('Vercel: 500'); } });
  await r.go(now); await r.go(now + DAY); assert.ok(r.db.a.demo.publishedUrl); assert.equal(r.e.list(now + DAY)[0].error, 'Vercel: 500');
  fail = false; await r.go(now + DAY + 1); assert.equal(r.db.a.demo.publishedUrl, '');
});
test('выключили и включили: старое предупреждение не срабатывает', async () => {
  const r = rig([old('a')]);
  await r.go(now); r.settings.demoExpire = false; await r.go(now + DAY); r.settings.demoExpire = true;
  await r.go(now + 2 * DAY); assert.deepEqual(r.log.removed, []); assert.equal(r.log.warned.length, 2);
});
test('нет связи с ботом: ждём двое суток сверх срока; занятого не трогаем; после запуска не спешим', async () => {
  const r = rig([old('a', sent(20, 3))], { ready: async () => { throw Error('сеть'); } });
  await r.go(now); await r.go(now + DAY); assert.deepEqual(r.log.removed, []);
  await r.go(now + 2 * DAY); assert.equal(r.log.removed.length, 1);
  const b = rig([old('a')], { busy: () => true }); await b.go(now); await b.go(now + 9 * DAY); assert.deepEqual(b.log.removed, []);
  const w = rig([old('a')]); await w.e.sweep(now); await w.e.sweep(now + 60e3 + DAY - DAY); assert.deepEqual(w.log.removed, []);
});

test('автоотправка: без подтверждённой доставки не снимаем', () => {
  const touches = [{ at: ago(20), auto: true, ch: 'tg' }, { at: ago(10), auto: true, ch: 'tg' }];
  const c = (x) => dueIn({ touches, replyCheck: { at: ago(0), ch: 'tg', status: 'ok', mine: true, ...x } });
  assert.equal(c({}), -7);
  for (const x of [{ mine: false }, { mine: undefined }, { status: 'error' }, { lost: true }, { at: ago(11) }, { ch: 'max' }]) assert.equal(c(x), null);
  assert.equal(dueIn({ touches }), null);
  assert.equal(dueIn({ ...sent(20, 10), lost: { at: ago(1), ch: 'tg' } }), null);
});
