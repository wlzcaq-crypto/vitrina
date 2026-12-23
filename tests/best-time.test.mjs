import test from 'node:test';
import assert from 'node:assert/strict';
import { bestTimes, hourAt, offsetOf, replyHour, timeLine, timesText, typeOf } from '../public/js/best-time.js';

const DAY = 864e5, now = Date.UTC(2026, 11, 22, 9, 0); // 12:00 по Москве
const at = (h, d = 10) => Date.UTC(2026, 11, 22 - d, h - 3, 10); // h часов по Москве
const mk = (h, hit, o = {}) => ({ status: hit ? 'replied' : 'sent', kind: 'cafe', city: 'Москва', touches: [{ at: at(h) }], ...(hit ? { firstReply: { at: at(h) + 2 * DAY / 24, wroteAt: at(h) + DAY / 24, ch: 'tg' } } : {}), ...o });
const many = (h, n, hits, o) => Array.from({ length: n }, (_, i) => mk(h, i < hits, o));
const cafe = (l) => bestTimes(l, now).find((g) => g.id === 'food');

test('час считается по городу заведения', () => {
  const t = Date.UTC(2026, 11, 22, 9, 0);
  assert.equal(hourAt({ city: 'Москва' }, t), 12); assert.equal(hourAt({ city: 'Новосибирск' }, t), 16);
  assert.equal(hourAt({ city: 'г. Калининград' }, t), 11); assert.equal(hourAt({ city: 'Артем' }, t), 19);
  assert.equal(offsetOf({ city: 'Неизвестный' }, t), -new Date(t).getTimezoneOffset() / 60);
});
test('час ответа берётся из переписки, а не из момента, когда программа её прочитала', () => {
  assert.equal(replyHour({ city: 'Москва', firstReply: { at: at(3) } }), null);
  assert.equal(replyHour({ city: 'Москва', firstReply: { at: at(3), wroteAt: at(19) } }), 19);
  const pc = -new Date(now).getTimezoneOffset() / 60;
  assert.equal(replyHour({ city: 'Омск', reply: { at: now, clock: '23:15' } }), (23 + 6 - pc + 24) % 24);
});
test('мало данных: общий совет, даже если пока отвечали только в один час', () => {
  const g = cafe([...many(10, 10, 5), ...many(16, 10, 0)]);
  assert.equal(g.state, 'few'); assert.equal(g.sent, 20); assert.equal(g.need, 180);
  assert.match(timeLine(mk(10), bestTimes([], now), now), /Сейчас у них 12:00, лучше писать в 15:00–18:00\. Мало данных, это общий совет/);
});
test('случайная разница не становится советом', () => {
  assert.equal(cafe([...many(10, 120, 8), ...many(16, 120, 5)]).state, 'same');
  assert.equal(cafe(many(10, 300, 20)).state, 'few', 'сравнивать не с чем');
  assert.equal(cafe([...many(10, 199, 1), ...many(16, 5, 5)]).state, 'few', 'пять отправок не промежуток');
});
test('настоящая разница видна, и решает доля, а не число ответов', () => {
  const g = cafe([...many(10, 300, 15), ...many(16, 100, 25)]);
  assert.equal(g.state, 'best'); assert.equal(g.slot, 2);
  assert.match(timeLine(mk(10), [g], at(16, 0)), /подходящее время: так чаще отвечают вам/);
});
test('свежие, пробные и ответившие после напоминания', () => {
  assert.equal(cafe([mk(10, false, { touches: [{ at: now - DAY }] }), mk(10, false, { source: 'demo' })]).sent, 0);
  const l = mk(10, true); l.touches.push({ at: at(10) + 60e3 });
  const g = cafe([l]); assert.equal(g.sent, 1); assert.equal(g.replied, 0); assert.equal(g.timed, 1);
});
test('типы заведений и строка для рассылки', () => {
  assert.equal(typeOf({ kind: 'nails' }).id, 'beauty'); assert.equal(typeOf({ kind: 'generic' }).id, 'other'); assert.equal(typeOf({}).id, 'other');
  const t = timesText([{ kind: 'cafe' }, { kind: 'auto' }], bestTimes([], now));
  assert.match(t, /^Мало данных, общий совет: кафе 15:00–18:00, автосервисы 12:00–15:00\./); assert.equal(timesText([], bestTimes([], now)), '');
});
