import test from 'node:test';
import assert from 'node:assert/strict';
import { calcVideo, cleanVideo, ownRates, split } from '../public/js/video-math.js';

const sum = (rows, k) => rows.reduce((x, r) => x + r[k], 0);

test('60 000 при цене 15 000: четыре сделки, остальное по долям', () => {
  const d = calcVideo({ earned: 60000, price: 15000, reply: 5, close: 25, support: 990 });
  assert.deepEqual([d.won, d.replied, d.sent, d.money, d.check, d.waiting], [4, 16, 320, 60000, 15000, 304]);
});

test('Любые вводные: таблицы сходятся с итогом, воронка не растёт вниз', () => {
  for (const earned of [0, 1, 4990, 60000, 77777, 1234567]) for (const price of [100, 4990, 15000, 200000]) for (const reply of [0.5, 5, 33.3, 100]) for (const close of [0.5, 25, 100]) {
    const d = calcVideo({ earned, price, reply, close, support: 990 });
    const at = JSON.stringify({ earned, price, reply, close });
    for (const rows of [d.byKind, d.byTone]) {
      for (const k of ['sent', 'replied', 'won', 'money']) assert.equal(sum(rows, k), d[k], `${k} ${at}`);
      for (const r of rows) assert.ok(r.won <= r.replied && r.replied <= r.sent && (r.won > 0) === (r.money > 0), at);
    }
    assert.ok(d.found >= d.work && d.work >= d.sent && d.sent >= d.replied && d.replied >= d.won, at);
    assert.ok(d.due <= d.waiting && d.waiting + d.replied === d.sent, at);
  }
});

test('Когда сумма делится на цену, деньги в строке равны сделкам на цену', () => {
  const d = calcVideo({ earned: 180000, price: 15000, reply: 5, close: 25 });
  for (const r of d.byKind) assert.equal(r.money, r.won * 15000);
});

test('Доли берутся из своей статистики только при достатке данных', () => {
  assert.deepEqual(ownRates({ sent: 50, replied: 10, won: 5 }), { reply: 5, close: 25, own: { reply: false, close: false } });
  assert.deepEqual(ownRates({ sent: 400, replied: 40, won: 4 }), { reply: 10, close: 10, own: { reply: true, close: true } });
});

test('Старые сохранённые цифры сводятся к сумме, мусор отбрасывается', () => {
  assert.deepEqual(cleanVideo({ earned: 90000, found: 500, sent: 100, kinds: [{ label: 'Барбершопы', sent: 1 }] }), { earned: 90000, price: null, reply: null, close: null, kinds: ['Барбершопы'] });
  assert.deepEqual(cleanVideo({ earned: 'x', price: -5, reply: 900, close: '', kinds: ['', ' Кафе ', 'Кафе', null] }), { earned: 0, price: null, reply: 100, close: null, kinds: ['Кафе'] });
  assert.equal(cleanVideo(null), null);
  assert.deepEqual(split(5, [0, 0]), [0, 0]);
});
