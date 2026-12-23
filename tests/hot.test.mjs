import test from 'node:test';
import assert from 'node:assert/strict';
import { taskOf, buildToday, hotOf, clientOpens } from '../public/js/today-rules.js';
import { hotText, hotMessage } from '../public/js/hot.js';

const DAY = 864e5, HOUR = 36e5;
const now = new Date(2026, 11, 22, 12, 0).getTime();
const s = { followupDays: 3, followupMax: 2 };
const ago = (d) => now - d * DAY;
const L = (demo, o = {}) => ({ id: 'a', name: 'Лён', status: 'sent', contacts: { phones: ['79990000000'], telegram: 'x' }, touches: [{ at: ago(4) }], demo, ...o });
const V = (at, d = 40) => ({ sid: 's' + at, at, d, p: {} });

test('горячий только тот, кто открывал сам и не один раз', () => {
  assert.equal(hotOf(L({ opens: 3, lastOpenAt: ago(1) }), now), null, 'первые открытия делает публикация');
  assert.equal(hotOf(L({ opens: 9, lastOpenAt: ago(1) }), now), null, 'сколько из них клиентских, неизвестно');
  assert.equal(hotOf(L({ opens: 4, clientOpens: 1, clientOpenAt: ago(1) }), now), null, 'один раз');
  assert.equal(hotOf(L({ opens: 5, clientOpens: 2, clientOpenAt: ago(1) }), now).n, 2);
  assert.equal(hotOf(L({ clientOpenAt: ago(1), visits: [V(ago(5)), V(ago(1))] }), now), null, 'просмотр до первого сообщения не в счёт');
  assert.deepEqual(hotOf(L({ clientOpenAt: ago(1), visits: [V(ago(2)), V(ago(1), 90)] }), now), { at: ago(1), n: 2, edited: false, sec: 130 });
});
test('открытие и просмотр одного визита не удваиваются', () => {
  assert.equal(clientOpens(L({ clientOpens: 1, clientOpenAt: ago(1), visits: [V(ago(1))] })), 1);
});
test('правки на демо это интерес и с одного визита, перенесённые уже нет', () => {
  const e = { sid: 'e', at: ago(1), e: [['a', 'б', 'в']] };
  assert.equal(hotOf(L({ clientOpenAt: ago(1), edits: [e] }), now).edited, true);
  assert.equal(hotOf(L({ clientOpenAt: ago(1), edits: [{ ...e, done: 1 }] }), now), null);
});
const demo = { clientOpens: 3, clientOpenAt: ago(1) };
test('уходит из списка, когда написали, позвонили, ответили или отказали', () => {
  const T = (o, d = demo) => taskOf(L(d, o), s, now);
  assert.equal(T({}).rule, 'hot'); assert.match(T({}).why, /Открывали демо 3 раза, последний раз вчера/);
  assert.notEqual(T({ touches: [{ at: ago(4) }, { at: now - HOUR }] })?.rule, 'hot');
  assert.notEqual(T({ duty: { calledAt: now - HOUR } })?.rule, 'hot');
  for (const o of [{ status: 'replied' }, { status: 'deal' }, { status: 'rejected' }, { blocked: true }, { source: 'demo' }]) assert.notEqual(T(o)?.rule, 'hot');
  assert.equal(T({}, { ...demo, clientOpenAt: now - HOUR }), null, 'ещё может ответить сам');
  assert.notEqual(T({}, { ...demo, clientOpenAt: ago(15) })?.rule, 'hot');
});
test('напоминания кончились: остаётся звонок', () => {
  const t = [ago(12), ago(8), ago(3)].map((at) => ({ at }));
  assert.equal(taskOf(L(demo, { touches: t }), s, now).call, true);
  assert.equal(taskOf(L(demo, { touches: t, contacts: { telegram: 'x' } }), s, now).call, false);
  assert.equal(taskOf(L(demo), s, now).call, false);
});
test('порядок: правки, потом кто открывал чаще', () => {
  const l = [L({ ...demo, clientOpens: 2 }, { id: 'two' }), L({ ...demo, clientOpens: 5 }, { id: 'five' }), L({ clientOpenAt: ago(2), edits: [{ at: ago(2), c: '#ffffff' }] }, { id: 'edit' })];
  const t = buildToday(l, s, now);
  assert.deepEqual(t.hot.map((x) => x.id), ['edit', 'five', 'two']); assert.equal(t.urgent, 3);
});
test('текст не выдаёт, что просмотры видны', () => {
  for (const n of [1, 2, 3]) for (const shortMsg of [true, false]) {
    const t = hotText(L(demo, { touches: Array.from({ length: n }, () => ({ at: ago(4) })) }), { shortMsg }, { edited: false });
    assert.match(t, /^Здравствуйте!/); assert.match(t, /Лён/);
    assert.doesNotMatch(t, /откры|смотрел|просм|заход|видел|—|undefined/i);
  }
  assert.equal(hotMessage(L({ opens: 2 }), s, now), '');
});
