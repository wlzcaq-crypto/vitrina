import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createScout, cleanScout, isNewPlace, badFrom, reviewQueue } from '../lib/scout.js';
import { taskOf, buildToday } from '../public/js/today-rules.js';
import { templateMessage } from '../lib/ai.js';
import { reviewsFromApi as fromYandex } from '../lib/providers/yandex.js';
import { reviewsFromApi as fromDgis } from '../lib/providers/dgisweb.js';

const DAY = 864e5, HOUR = 36e5;
const noon = new Date(2026, 11, 22, 12).getTime();
const phones = ['+7 900 000-00-01'];
const bad = (o = {}) => ({ id: 'r1', text: 'Три дня звонила, невозможно дозвониться, трубку не берут.', rating: 1, at: noon - 2 * DAY, ...o });
const place = (o = {}) => ({ extId: '2gis:1', name: 'Новый барбер', source: '2gis-web', openedAt: noon - 10 * DAY, reviews: 1, contacts: { phones }, rubrics: ['Барбершопы'], ...o });

function world({ leads = [], scout = {}, places = [], reviews = async () => [], ...rest } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-'));
  const db = new Map(leads.map((l) => [l.id, l])), sent = [], t = { now: noon };
  const settings = { scout: { on: true, cities: ['Казань'], queries: ['барбершоп'], ...scout } };
  const store = {
    DATA_DIR: dir, settings: () => settings, allLeads: () => [...db.values()], getLead: (id) => db.get(id),
    addLead: (d) => { const l = { id: 'n' + db.size, status: 'new', ...d }; db.set(l.id, l); return l; },
    patchLead: (id, p) => Object.assign(db.get(id), p), removeLead: (id) => db.delete(id),
    isBlocked: (d) => d.name === 'В чёрном списке', findDuplicate: (d) => [...db.values()].find((l) => l.extId === d.extId) || null, searches: () => [{ cities: ['Уфа'], queries: ['маникюр'] }],
  };
  const asked = [];
  const make = () => createScout({
    store, now: () => t.now, rand: () => 0, wait: async () => {}, reviews: async (l, o) => { asked.push(l.id); return reviews(l, o); },
    search: async function* (o) { asked.push('поиск'); for (const p of places) if (!o.skip(p)) yield p; },
    notify: async (kind, list) => { sent.push([kind, list.map((l) => l.name)]); return true; }, ...rest,
  });
  return { s: make(), make, db, sent, t, asked, settings };
}
const lead = (o = {}) => ({ id: 'a', name: 'Локон', source: 'yandex', status: 'new', reviews: 40, contacts: { phones }, ...o });

test('новичок: дата 2ГИС, без сайта, не сеть, отзывов мало', () => {
  assert.ok(isNewPlace(place(), noon));
  for (const x of [{ openedAt: 0 }, { openedAt: noon - 90 * DAY }, { branchCount: 3 }, { reviews: 200 }, { contacts: { phones, website: 'https://barber-kazan.ru' } }]) assert.equal(isNewPlace(place(x), noon), false, JSON.stringify(x));
});
test('жалоба: только настоящий свежий отзыв на 1–3 звезды по нужной теме', () => {
  assert.equal(badFrom([bad()], noon).theme, 'phone');
  assert.match(badFrom([bad()], noon).quote, /дозвониться/);
  for (const x of [{ rating: 5 }, { rating: 0 }, { at: 0 }, { at: noon - 40 * DAY }, { text: 'Плохо подстригли, больше не приду сюда' }]) assert.equal(badFrom([bad(x)], noon), null, JSON.stringify(x));
  assert.equal(badFrom([bad(), bad({ id: 'r2', at: noon - HOUR, text: 'Не смогла записаться, запись только по телефону' })], noon).id, 'r2');
});
test('отзывы из ответов карт: без даты и скрытые не берём', () => {
  assert.deepEqual(fromYandex([{ reviewId: 'x', text: 'Т', rating: 2, updatedTime: '2026-12-20T10:00:00.000Z' }, { reviewId: 'y', text: 'Т', rating: 2 }]).map((r) => r.id), ['x']);
  assert.deepEqual(fromDgis([{ id: 1, text: 'Т', rating: 1, date_created: '2026-12-20T10:00:00+07:00' }, { id: 2, text: 'Т', is_hidden: true, date_created: '2026-12-20T10:00:00+07:00' }]).map((r) => r.id), ['1']);
});
test('очередь: только те, кому не писали и есть куда написать; кого не смотрели, первыми', () => {
  const list = [lead({ id: 'done' }), lead(), lead({ id: 'w', weak: [{ id: 'phone' }] }), lead({ id: 't', touches: [{ at: 1 }] }), lead({ id: 'nc', contacts: {} }), lead({ id: 'b', blocked: true }), lead({ id: 'm', source: 'manual' })];
  assert.deepEqual(reviewQueue(list, { done: noon - 5 * DAY }, noon).map((l) => l.id), ['w', 'a', 'done']);
  assert.deepEqual(reviewQueue(list, { done: noon - DAY, w: noon }, noon).map((l) => l.id), ['a']);
});
test('новые заведения попадают в базу один раз, лишние отсеяны', async () => {
  const w = world({ scout: { bad: false }, places: [place(), place({ extId: '2gis:2', name: 'В чёрном списке' }), place({ extId: '2gis:3', openedAt: noon - 300 * DAY })] });
  assert.equal(await w.s.step(), true);
  assert.deepEqual([...w.db.values()].map((l) => [l.name, l.fresh.openedAt, l.openedAt]), [['Новый барбер', noon - 10 * DAY, undefined]]);
  assert.equal(await w.s.step(), false, 'этот город сегодня уже смотрели');
  w.t.now += DAY + HOUR;
  await w.s.step();
  assert.equal(w.db.size, 1);
});
test('нашёлся свой сайт: заведение не оставляем', async () => {
  const w = world({ scout: { bad: false }, places: [place()], hasSite: async () => true });
  await w.s.step(); await w.s.flush();
  assert.equal(w.db.size, 0); assert.deepEqual(w.sent, []);
});
test('жалоба сохраняется, приходит один раз, сообщение начинается с неё', async () => {
  const w = world({ leads: [lead()], scout: { fresh: false }, reviews: async () => [bad()] });
  await w.s.step(); await w.s.flush(); await w.s.flush();
  const l = w.db.get('a');
  assert.equal(l.badReview.id, 'r1'); assert.equal(l.lastVariant, 'mix');
  assert.deepEqual(w.sent, [['bad', ['Локон']]]);
  w.t.now += 5 * DAY;
  await w.s.step(); await w.s.flush();
  assert.equal(w.sent.length, 1, 'тот же отзыв второй раз не повод');
  const real = Date.now();
  const text = templateMessage({ ...l, badReview: { ...l.badReview, date: real - DAY, at: real } }, {}, 'mix', '');
  assert.match(text, /В свежем отзыве человек пишет, что не смог до вас дозвониться/);
  assert.equal(text.includes('—'), false);
});
test('ночью молчим, утром присылаем; уже написали: не присылаем', async () => {
  const w = world({ leads: [lead(), lead({ id: 'b', name: 'Второй' })], scout: { fresh: false }, reviews: async (l) => [bad({ id: 'r-' + l.id })] });
  w.t.now = new Date(2026, 11, 22, 23).getTime();
  await w.s.step(); await w.s.step(); await w.s.flush();
  assert.deepEqual(w.sent, []);
  w.db.get('b').touches = [{ at: w.t.now }];
  w.t.now += 11 * HOUR;
  await w.make().flush(); // программа перезапускалась: очередь сохранилась
  assert.deepEqual(w.sent, [['bad', ['Локон']]]);
});
test('дневной предел, капча и ошибки останавливают', async () => {
  const many = Array.from({ length: 60 }, (_, i) => lead({ id: 'l' + i }));
  const w = world({ leads: many, scout: { fresh: false, perDay: 40 } });
  for (let i = 0; i < 40; i++) assert.equal(await w.s.step(), true);
  assert.equal(await w.s.step(), false);
  const c = world({ leads: many, reviews: async () => { throw Object.assign(new Error('робот'), { blocked: true }); } , scout: { fresh: false } });
  await c.s.tick(); await c.s.tick();
  assert.equal(c.asked.length, 1); assert.equal(c.s.view().restWhy, 'captcha');
  c.t.now += HOUR; await c.s.tick(); assert.equal(c.asked.length, 1);
  c.t.now += DAY; await c.s.tick(); assert.equal(c.asked.length, 2);
});
test('не мешает поиску, выключенное не ходит на карты, между страницами пауза', async () => {
  let busy = true;
  const w = world({ leads: [lead(), lead({ id: 'b' })], busy: () => busy });
  await w.s.tick(); assert.equal(w.asked.length, 0);
  busy = false; await w.s.tick(); await w.s.tick(); assert.equal(w.asked.length, 1);
  w.settings.scout.on = false; w.t.now += HOUR; await w.s.tick(); assert.equal(w.asked.length, 1);
});
test('«Проверить сейчас»: несколько страниц и понятный отказ', async () => {
  const w = world({ leads: [lead()], scout: { on: false } });
  assert.deepEqual(w.s.runNow(), {});
  assert.ok(w.s.runNow().error);
  for (let i = 0; i < 50 && w.s.view().manual; i++) await new Promise((r) => setTimeout(r, 2));
  assert.equal(w.s.view().burst.done, 2);
  assert.match(w.s.runNow().error, /уже проверено/);
});
test('ручной поиск проверяет доступ до запуска и между страницами', async () => {
  let allowed = false;
  const w = world({ leads: [lead()], allowed: () => allowed, wait: async () => { allowed = false; } });
  assert.match(w.s.runNow().error, /недоступен/);
  assert.equal(w.asked.length, 0);
  allowed = true;
  assert.deepEqual(w.s.runNow(), {});
  for (let i = 0; i < 50 && w.s.view().manual; i++) await new Promise((r) => setTimeout(r, 2));
  assert.equal(w.s.view().burst.done, 1);
  assert.equal(w.asked.length, 1);
});
test('настройки чистятся', () => {
  assert.deepEqual(cleanScout({ perDay: 9999, cities: ['Казань', 'Казань', ''] }), { on: false, fresh: true, bad: true, cities: ['Казань'], queries: [], perDay: 80 });
});
test('«Сегодня»: жалоба срочная, новичок нет, после сообщения и через две недели повода нет', () => {
  const b = lead({ badReview: { ...badFrom([bad()], noon), at: noon - HOUR, src: 'yandex' } });
  const f = lead({ id: 'f', fresh: { at: noon - HOUR, openedAt: noon - 5 * DAY } });
  const t = taskOf(b, {}, noon);
  assert.equal(t.kind, 'occasion'); assert.match(t.why, /Яндекс Картах, 1 звезда, 2 дня назад: не смогли дозвониться/); assert.match(t.quote, /дозвониться/);
  const all = buildToday([f, b], {}, noon);
  assert.deepEqual(all.occasion.map((x) => x.id), ['a', 'f']); assert.equal(all.urgent, 1);
  assert.equal(taskOf({ ...b, status: 'sent', touches: [{ at: noon }] }, {}, noon), null);
  assert.equal(taskOf(b, {}, noon + 15 * DAY), null);
});
