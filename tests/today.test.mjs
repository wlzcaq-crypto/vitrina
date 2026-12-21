import test from 'node:test';
import assert from 'node:assert/strict';
import { taskOf, buildToday, isClientOpen, doneToday } from '../public/js/today-rules.js';
import { dutyPatch, morning } from '../lib/duty.js';
import { followupDue } from '../lib/followup.js';

const DAY = 864e5, HOUR = 36e5, MIN = 60e3;
const now = new Date(2026, 11, 22, 12, 0).getTime();
const s = { followupDays: 3, followupMax: 2 };
const ago = (d) => now - d * DAY;
const L = (x) => { const l = { id: 'a', name: 'А', status: 'new', contacts: { phones: ['79990000000'], telegram: 'x' }, ...x }; return { ...l, followupAt: followupDue(l, s) }; };
const T = (x, at = now) => taskOf(L(x), s, at);
const sent = (...d) => ({ status: 'sent', statusAt: ago(d[0]), touches: d.map((n) => ({ at: ago(n) })) });
const apply = (l, b, at = now) => { const r = dutyPatch(l, b, at); assert.ok(!r.error, r.error); return L({ ...l, ...r.patch }); };

test('без события дела нет', () => {
  assert.equal(T({}), null);
  assert.equal(T(sent(1)), null);
  assert.equal(T({ status: 'work', statusAt: now - HOUR }), null);
  for (const x of [{ status: 'deal' }, { status: 'rejected' }, { status: 'replied', blocked: true }, { status: 'replied', source: 'demo' }]) assert.equal(T(x), null);
});
test('один и тот же список при повторном расчёте и другом порядке базы', () => {
  const a = Array.from({ length: 30 }, (_, i) => L({ id: 'x' + i, ...sent(5) }));
  assert.deepEqual(buildToday(a, s, now), buildToday([...a].reverse(), s, now));
});
test('первые открытия демо не интерес клиента', () => {
  const base = { ...sent(2) };
  assert.equal(T({ ...base, demo: { opens: 3, lastOpenAt: now - 5 * HOUR } }), null);
  assert.equal(T({ ...base, demo: { opens: 9, lastOpenAt: ago(3) } }), null, 'до первого сообщения');
  assert.equal(T({ ...base, demo: { opens: 9, publishedAt: now - 5 * HOUR - 5 * MIN, lastOpenAt: now - 5 * HOUR } }), null, 'сразу после публикации');
  assert.equal(T({ ...base, demo: { opens: 4, lastOpenAt: now - HOUR } }), null, 'рано');
  assert.equal(T({ ...base, demo: { opens: 4, lastOpenAt: now - 5 * HOUR } }).rule, 'opened');
  assert.equal(isClientOpen(L({}), now, 50), false, 'ещё не писали');
});
test('ответ: дело есть, пока нет отметки', () => {
  const l = L({ ...sent(2), status: 'replied', statusAt: ago(1), reply: { at: ago(1), ch: 'max', text: 'Сколько стоит?', kind: 'yes' } });
  const t = taskOf(l, s, now);
  assert.equal(t.kind, 'reply'); assert.match(t.why, /в MAX вчера/);
  const a = apply(l, { act: 'answered' });
  assert.equal(taskOf(a, s, now), null);
  assert.equal(taskOf(a, s, now + 3 * DAY).rule, 'quiet');
  assert.equal(taskOf(apply(a, { act: 'undo' }), s, now).kind, 'reply');
});
test('напоминание, потом звонок, потом тишина', () => {
  assert.match(T(sent(4)).why, /Первое напоминание/);
  assert.match(T(sent(12, 7)).why, /Последнее напоминание/);
  assert.equal(T(sent(20, 15, 4)).rule, 'silent');
  assert.equal(T({ ...sent(20, 15, 4), duty: { calledAt: ago(1) } }), null);
  assert.equal(T(sent(90, 80, 60)), null);
});
test('отложенное возвращается утром нужного дня с причиной', () => {
  const l = apply(L(sent(4)), { act: 'later', days: 1, kind: 'write' });
  assert.equal(taskOf(l, s, now), null);
  assert.equal(l.duty.plan.at, morning(now, 1));
  assert.match(taskOf(l, s, l.duty.plan.at).why, /откладывали до сегодня/);
  const fresh = L({ ...l, status: 'replied', statusAt: now + HOUR, reply: { at: now + HOUR, text: 'да' } });
  assert.equal(taskOf(fresh, s, now + 2 * HOUR).kind, 'reply', 'ответ клиента важнее отложенного');
});
test('итоги звонка', () => {
  const l = L(sent(20, 15, 4));
  const na = apply(l, { act: 'called', result: 'noanswer' });
  assert.equal(taskOf(na, s, now), null);
  assert.match(taskOf(na, s, morning(now, 1)).why, /вчера в 12:00, трубку не взяли/);
  const again = apply(na, { act: 'later', days: 3 }, morning(now, 1));
  assert.match(taskOf(again, s, morning(now, 4)).why, /4 дня назад, трубку/);
  assert.equal(apply(l, { act: 'called', result: 'no' }).status, 'rejected');
  const yes = apply(l, { act: 'called', result: 'yes' });
  assert.equal(yes.status, 'replied'); assert.equal(taskOf(yes, s, now), null);
  const back = apply(yes, { act: 'undo' });
  assert.equal(back.status, 'sent'); assert.equal(back.duty, null);
  assert.ok(dutyPatch(l, { act: 'called' }).error);
});
test('написал: касание записано, возврат снимает его и статус', () => {
  const l = L({ status: 'demo', statusAt: ago(2) });
  assert.equal(taskOf(l, s, now).kind, 'start');
  const w = apply(l, { act: 'written', variant: 'demo' });
  assert.equal(w.status, 'sent'); assert.equal(w.touches.length, 1); assert.equal(w.sentVariant, 'demo');
  assert.equal(doneToday([w], now), 1);
  const b = apply(w, { act: 'undo' });
  assert.equal(b.status, 'demo'); assert.equal(b.touches.length, 0); assert.equal(b.sentVariant, '');
  // пока висела кнопка «Вернуть», клиент ответил: статус не трогаем
  assert.equal(apply({ ...w, status: 'replied' }, { act: 'undo' }).status, 'replied');
});
test('заявка с демо и напоминание из бота', () => {
  const q = { inquiries: [{ at: now - HOUR, f: { name: 'Анна' }, text: '' }] };
  assert.match(T(q).why, /ещё не писали/);
  const t = T({ ...sent(1), ...q });
  assert.equal(t.kind, 'reply'); assert.equal(t.quote, 'Анна');
  const a = apply(L({ ...sent(1), ...q }), { act: 'answered' });
  assert.equal(a.status, 'replied'); assert.equal(taskOf(a, s, now), null);
  const r = { status: 'replied', statusAt: ago(5), duty: { answeredAt: ago(1) }, remind: { at: now - HOUR, set: now - 2 * HOUR } };
  assert.match(T(r).why, /просили напомнить сегодня/);
  assert.equal(T({ ...sent(4), remind: { at: now + DAY, set: now - HOUR } }), null);
});
test('без мессенджера предлагаем звонок', () => {
  assert.equal(T({ ...sent(4), contacts: { phones: ['7999'] } }).kind, 'call');
  assert.equal(T({ status: 'work', statusAt: ago(2), contacts: { phones: ['7999'] } }).call, true);
});
