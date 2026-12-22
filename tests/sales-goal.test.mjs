// Цель по продажам: сколько писать и кому первым. Заведения выдуманы.
import test from 'node:test';
import assert from 'node:assert/strict';
import { funnelOf, planGoal, whoFirst, reachable } from '../public/js/sales-goal.js';
import { compareVariants } from '../public/js/reply-stats.js';

const DAY = 864e5, now = new Date(2026, 11, 22, 15).getTime();
let n = 0;
const lead = (o = {}) => ({ id: 'l' + n++, status: 'new', kind: 'barber', potential: 60, contacts: { telegram: '@x', phones: [] }, touches: [], ...o });
const wrote = (days, status = 'sent', o = {}) => lead({ status, statusAt: now - days * DAY, touches: [{ at: now - days * DAY, ch: 'tg' }], ...o });
const many = (k, f) => Array.from({ length: k }, f);

test('без своих данных считает по ориентиру и честно говорит об этом', () => {
  const p = planGoal([], 3, { now });
  assert.equal(p.msgs, 240); assert.equal(p.perDay, 8); assert.equal(p.own, false);
  assert(p.low < 120 && p.high > 480, `${p.low}–${p.high}`);
});

test('свои цифры вытесняют ориентир, границы сужаются', () => {
  const good = [...many(360, () => wrote(10)), ...many(24, () => wrote(10, 'rejected')), ...many(16, () => wrote(10, 'deal'))];
  const p = planGoal(good, 3, { now });
  assert.equal(p.own, true); assert(p.msgs < 110, String(p.msgs));
  const bad = planGoal([...many(400, () => wrote(10)), ...many(10, () => wrote(10, 'rejected'))], 3, { now });
  assert(bad.msgs > 500, 'одни отказы: писать нужно больше ' + bad.msgs);
  assert(p.high / p.low < planGoal([], 3, { now }).high / planGoal([], 3, { now }).low);
});

test('свежие сообщения не занижают и не завышают долю ответов', () => {
  const f = funnelOf([...many(50, () => wrote(1)), wrote(1, 'replied', { reply: { at: now, kind: 'yes', ch: 'tg' } }), ...many(10, () => wrote(5))], now);
  assert.deepEqual([f.sent, f.replied, f.fresh, f.talking], [10, 0, 51, 1]);
  assert.equal(funnelOf([wrote(30, 'replied', { reply: { at: now - 20 * DAY } })], now).closed, 1, 'замолчал давно');
  assert.equal(funnelOf([wrote(5, 'sent', { source: 'demo' })], now).sent, 0, 'примеры не считаем');
});

test('кто уже отвечает, уменьшает число новых сообщений; лимит и продажи за 30 дней', () => {
  const talk = many(4, () => wrote(1, 'replied', { reply: { at: now, ch: 'tg' } }));
  assert.equal(planGoal(talk, 3, { now }).msgs, 160);
  const p = planGoal([wrote(40, 'deal', { deal: { payments: [{ at: now - 2 * DAY }] } }), wrote(60, 'deal'), wrote(0)], 10, { now, limit: 5 });
  assert.equal(p.done, 1); assert.equal(p.today, 1); assert.equal(p.tooMuch, true); assert(p.reach > 0 && p.reach < 10);
});

test('кому первым: только те, кому можно написать, и отказы нишу не поднимают', () => {
  const skip = [lead({ blocked: true }), lead({ status: 'rejected' }), lead({ contacts: { phones: ['74951234567'] } }), wrote(1)];
  const a = lead({ potential: 90 }), b = lead({ potential: 40 });
  assert.deepEqual(whoFirst([b, a, ...skip], { now }).map((x) => x.id), [a.id, b.id]);
  const hist = [...many(40, () => wrote(9, 'sent', { kind: 'cafe' })), ...many(12, () => wrote(9, 'replied', { kind: 'cafe', reply: { at: now, ch: 'tg', kind: 'yes' } })), ...many(80, () => wrote(9)), ...many(20, () => wrote(9, 'rejected', { kind: 'auto' }))];
  const cafe = lead({ kind: 'cafe', potential: 60 }), auto = lead({ kind: 'auto', potential: 60 }), bar = lead({ potential: 60 });
  const w = whoFirst([auto, bar, cafe, ...hist], { now, kinds: { cafe: 'Кафе' } });
  assert.equal(w[0].id, cafe.id); assert.match(w[0].why[0], /Кафе: отвечают чаще других \(12 из 52\)/);
});

test('мессенджеры: порядок рассылки, MAX по мобильному, пока поиск не сказал «нет»', () => {
  const l = { contacts: { telegram: '@x', phones: ['79001112233'] } };
  assert.deepEqual(reachable(l), ['max', 'tg']);
  assert.deepEqual(reachable({ ...l, msgr: { res: { max: { status: 'no' } } } }), ['tg']);
  assert.deepEqual(reachable(l, ['tg', 'max']), ['tg', 'max']);
});

test('сравнение текстов видит, где отказывают чаще', () => {
  const s = (variant, k, no) => many(k, (_, i) => lead({ status: i < no ? 'rejected' : 'sent', touches: [{ at: 1, variant, ab: 'demo,problem', ch: 'tg' }] }));
  const c = compareVariants([...s('demo', 200, 4), ...s('problem', 200, 24)]);
  assert.equal(c.worst, 'problem'); assert.equal(c.rows.find((r) => r.key === 'demo').refused, 4);
  assert.equal(compareVariants([...s('demo', 200, 9), ...s('problem', 200, 12)]).worst, '');
  assert.equal(compareVariants([...s('demo', 40, 0), ...s('problem', 40, 20)]).worst, '', 'мало данных: молчим');
});
