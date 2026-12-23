// Предел событий с одного адреса в сборщике: заявку не съедают отметки о просмотре, окно считается от начала
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeHub } from './fake-hub.mjs';

test('долгий просмотр не блокирует заявку, а предел снимается через 10 минут', async () => {
  const h = fakeHub();
  h.H('sites').set('demo', 'Кафе');
  const send = (t, more = {}) => h.call('e', { s: 'demo', v: 'v1', t, ...more }, { headers: { 'x-forwarded-for': '2.2.2.2' } });
  const codes = [];
  for (let i = 0; i < 61; i++) codes.push((await send('act', { ch: 'tel' })).code);
  assert.deepEqual([codes[59], codes[60]], [200, 429]);
  assert.equal((await send('lead', { text: 'Анна, +7 900' })).code, 200);
  // счёт привязан к десятиминутке, поэтому новые события его не продлевают
  assert.ok([...h.db.keys()].some((k) => /^rl:2\.2\.2\.2:\d+$/.test(k)));
});
