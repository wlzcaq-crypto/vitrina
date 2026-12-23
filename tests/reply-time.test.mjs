import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-rt-'));
const store = await import('../lib/store.js');
const { wroteAt, fillReplyTimes } = await import('../lib/outreach.js');
const { recordChat } = await import('../lib/chat-log.js');

const now = Date.now(), H = 36e5;
const OUT = (at) => ({ side: 'out', text: 'Здравствуйте!', at }), IN = (text, o) => ({ side: 'in', text, ...o });

test('время ответа: первое сообщение человека после нашего', () => {
  assert.deepEqual(wroteAt([IN('старое', { at: 1 }), OUT(2), IN('Сколько стоит?', { at: 5 }), IN('Ау', { at: 9 })]), { wroteAt: 5 });
  assert.deepEqual(wroteAt([OUT(2), IN('Да', { clock: '14:20' })]), { clock: '14:20' });
  assert.deepEqual(wroteAt([OUT(2), IN('Да')]), {}); assert.deepEqual(wroteAt([]), {});
});
test('старые ответы получают время из сохранённой переписки, статус и текст не меняются', () => {
  const mk = (id) => ({ id, name: id, status: 'replied', source: 'manual', contacts: { phones: [] }, goods: [], touches: [{ at: now - 9 * H, ch: 'tg' }], firstReply: { at: now, ch: 'tg', text: 'Да', kind: 'yes', v: 4 }, reply: { at: now, ch: 'tg', text: 'Да', kind: 'yes', v: 4 } });
  const add = (n) => { const { id, ...o } = mk(n); return store.patchLead(store.addLead({ name: n, city: 'Казань', address: n, contacts: { phones: [] } }).id, o); };
  const a = add('есть'), b = add('нет');
  recordChat(a, 'tg', [OUT(now - 9 * H), IN('Да', { at: now - 7 * H })]);
  fillReplyTimes();
  const x = store.getLead(a.id);
  assert.equal(x.firstReply.wroteAt, now - 7 * H); assert.equal(x.status, 'replied'); assert.equal(x.firstReply.kind, 'yes');
  assert.equal(store.getLead(b.id).firstReply.wroteAt, undefined, 'время, когда прочитали, за ответ не выдаём');
});
