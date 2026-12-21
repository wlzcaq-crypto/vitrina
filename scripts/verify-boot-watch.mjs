// Проверка ответов при каждом запуске программы. Мессенджеры подменены, сети и настоящих контактов нет.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-boot-watch-'));
process.env.VITRINA_WATCH_DELAY = '50';
const timer = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => timer(fn, ms >= 4000 && ms <= 10000 ? 5 : ms, ...a);
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
const reads = []; let dead = false;
globalThis.__read = async (ch, target) => { reads.push(target); return dead ? { status: 'unknown' } : { status: 'ok', items: [], replied: /b3$/.test(target), texts: ['Здравствуйте, расскажите'] }; };
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const readChat=(...a)=>globalThis.__read(...a);' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
const mode = process.argv[2] || '';
dead = mode === 'dead';
store.updateSettings({ outreach: { watch: mode !== 'off', autoCheck: false, logged: { tg: 1 } } });
// проверяли 10 минут назад: обычная проверка раз в 40 минут их бы пропустила. 12 штук — больше обычных шести за раз
for (let i = 0; i < 12; i++) store.addLead({ id: 'b' + i, name: 'Тест ' + i, status: 'sent', contacts: { telegram: 'https://t.me/fixture_b' + i, phones: [] }, touches: [{ at: Date.now() - 864e5, ch: 'tg' }], replyCheck: { at: Date.now() - 10 * 60000 } });
for (let i = 0; i < 12; i++) store.patchLead('b' + i, { status: 'sent', touches: [{ at: Date.now() - 864e5, ch: 'tg' }], replyCheck: { at: Date.now() - 10 * 60000 } });
store.addLead({ id: 'c1', name: 'Не писали', status: 'new', contacts: { telegram: 'https://t.me/fixture_c1', phones: [] } });
const replies = [];
createOutreachApi({ onReply: async (l, r) => { replies.push([l.id, r.text]); }, json: () => {}, readBody: async () => ({}), readyMessage: async () => ({}), withDemoInfo: (x) => x });
await new Promise((r) => timer(r, 1500));
if (mode === 'off') assert.equal(reads.length, 0, 'слежение выключено — не лезем');
else if (dead) assert.equal(reads.length, 3, 'нет интернета — после трёх неудач хватит');
else {
  assert.equal(new Set(reads).size, 12, 'проверены все, кому писали'); assert.equal(reads.length, 12);
  assert.deepEqual(replies, [['b3', 'Здравствуйте, расскажите']]); assert.equal(store.getLead('b3').status, 'replied');
}
console.log('PASS проверка ответов при запуске', mode);
process.exit(0);
