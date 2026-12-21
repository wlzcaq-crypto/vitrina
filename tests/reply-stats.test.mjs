// Чередование подходов и подсчёт ответов. Заведения выдуманы, сети нет.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotationSet, assigned, pickVariant } from '../lib/rotation.js';
import { byChannel, compareVariants, chance, range, ENOUGH } from '../public/js/reply-stats.js';

const lead = (o = {}) => ({ id: 'x', status: 'demo', kind: 'barber', presence: 'nothing', demo: { slug: 'x' }, touches: [], contacts: {}, ...o });
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('в сравнение попадают только те, кому подходит любой текст', () => {
  assert.deepEqual(rotationSet(lead()), ['demo', 'mix', 'problem', 'auto']);
  assert.deepEqual(rotationSet(lead(), { caseWork: 'сайт' }).at(-1), 'case');
  assert.deepEqual(rotationSet(lead({ demo: null })), []);
  assert.equal(rotationSet(lead({ demo: null }), {}, { willHaveDemo: true }).length, 4);
  assert.deepEqual(rotationSet(lead({ presence: 'site_ok', site: { issues: [] } })), [], 'проблем нет');
  assert.deepEqual(rotationSet(lead({ touches: [{ at: 1 }] })), [], 'уже писали');
  assert.deepEqual(rotationSet(lead({ status: 'sent' })), []);
});

test('поровну всего и внутри каждой ниши и мессенджера', () => {
  const leads = [];
  for (let i = 0; i < 400; i++) {
    const l = lead({ id: String(i), kind: ['barber', 'cafe', 'auto'][Math.floor(rnd() * 3)] });
    const ch = rnd() < 0.6 ? 'max' : 'tg', set = rotationSet(l);
    const p = pickVariant(l, ch, set, assigned(leads, set), rnd);
    leads.push({ ...l, status: 'sent', touches: [{ at: i, variant: p.variant, ch, ab: p.ab }] });
  }
  const spread = (list) => { const n = ['demo', 'mix', 'problem', 'auto'].map((v) => list.filter((l) => l.touches[0].variant === v).length); return Math.max(...n) - Math.min(...n); };
  assert(spread(leads) <= 3, 'всего ' + spread(leads));
  for (const k of ['barber', 'cafe', 'auto']) assert(spread(leads.filter((l) => l.kind === k)) <= 4, k);
  for (const c of ['max', 'tg']) assert(spread(leads.filter((l) => l.touches[0].ch === c)) <= 4, c);
});

test('новый подход не забирает все сообщения подряд', () => {
  const old = Array.from({ length: 80 }, (_, i) => lead({ touches: [{ variant: ['demo', 'mix', 'problem', 'auto'][i % 4], ch: 'tg', ab: 'demo,mix,problem,auto' }] }));
  assert.equal(assigned(old, ['demo', 'mix', 'problem', 'auto', 'case']).length, 0);
  assert.equal(assigned(old, ['demo', 'mix', 'problem', 'auto']).length, 80);
});

const sent = (variant, n, hit, extra = {}) => Array.from({ length: n }, (_, i) => lead({ status: i < hit ? 'replied' : 'sent', reply: i < hit ? { kind: 'yes', ch: 'tg' } : undefined, touches: [{ variant, ch: 'tg', ab: 'demo,problem', ...extra }] }));

test('вывод делается только на достаточных данных и неслучайной разнице', () => {
  assert.equal(compareVariants([]).state, 'empty');
  const few = compareVariants([...sent('demo', 30, 9), ...sent('problem', 30, 0)]);
  assert.equal(few.state, 'few'); assert.equal(few.need, 2 * (ENOUGH - 30)); assert.equal(few.best, '');
  assert.equal(compareVariants([...sent('demo', 200, 12), ...sent('problem', 200, 9)]).state, 'same');
  const best = compareVariants([...sent('demo', 200, 26), ...sent('problem', 200, 8)]);
  assert.equal(best.state, 'best'); assert.equal(best.best, 'demo');
  assert.equal(compareVariants(sent('demo', 50, 5, { ab: undefined })).state, 'empty', 'отправленное вручную не сравниваем');
});

test('случайность и границы доли', () => {
  assert(Math.abs(chance(3, 4, 1, 4) - 0.4857) < 0.001); // известный пример Фишера
  assert.equal(chance(5, 100, 5, 100) > 0.99, true);
  assert.deepEqual(range(0, 0), [0, 100]);
  assert.deepEqual(range(10, 200), [3, 9]);
});

test('мессенджеры: ответ засчитан там, где пришёл', () => {
  const rows = byChannel([
    lead({ status: 'replied', reply: { ch: 'max', kind: 'yes' }, touches: [{ ch: 'max' }, { ch: 'tg' }] }),
    lead({ status: 'rejected', touches: [{ via: 'wa' }] }), // статус поставлен руками
    lead({ status: 'sent', touches: [{ ch: 'max' }], replyCheck: { status: 'unknown' } }),
    lead({ status: 'sent', touches: [{ ch: 'max' }], replyCheck: { status: 'ok' } }),
    lead({ status: 'sent', touches: [{}] }),
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.deepEqual([by.max.sent, by.max.replied, by.max.keen, by.max.unread], [3, 1, 1, 1]);
  assert.deepEqual([by.tg.sent, by.tg.replied], [1, 0]);
  assert.deepEqual([by.wa.sent, by.wa.replied, by.wa.keen], [1, 1, 0]);
  assert.equal(by[''].label, 'Не записан');
});

test('переписка продолжилась: считаем по первому ответу, интерес не теряется', () => {
  const l = lead({ status: 'replied', firstReply: { ch: 'max', kind: 'yes' }, reply: { ch: 'tg', kind: 'other' }, touches: [{ ch: 'max' }, { ch: 'tg' }] });
  const by = Object.fromEntries(byChannel([l]).map((r) => [r.key, r]));
  assert.deepEqual([by.max.replied, by.max.keen, by.tg.replied], [1, 1, 0]);
  assert.equal(byChannel([lead({ status: 'replied', firstReply: { ch: 'tg', kind: 'other' }, reply: { ch: 'tg', kind: 'yes' }, touches: [{ ch: 'tg' }] })])[0].keen, 1);
});
