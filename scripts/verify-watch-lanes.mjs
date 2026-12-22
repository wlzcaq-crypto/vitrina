// Проверка ответов в нескольких вкладках: мессенджеры читаются одновременно, MAX в две вкладки, WhatsApp в одну. Всё подменено.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-lanes-')); process.env.VITRINA_WATCH_DELAY = '50';
const timer = globalThis.setTimeout; globalThis.setTimeout = (fn, ms, ...a) => timer(fn, ms >= 4000 && ms <= 10000 ? 5 : ms, ...a);
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
const now = {}, most = {}; let all = 0, top = 0, closed = 0; const read = [];
globalThis.__read = async (ch, target, { lane = '' } = {}) => {
  read.push(ch + lane); now[ch] = (now[ch] || 0) + 1; most[ch] = Math.max(most[ch] || 0, now[ch]); top = Math.max(top, ++all);
  await new Promise((r) => timer(r, 40)); now[ch]--; all--;
  if (ch === 'vk') return { status: 'unknown' };
  const no = target.endsWith('3');
  return { status: 'ok', items: [{ side: 'out', text: 'Сайт' }, ...(no ? [{ side: 'in', text: 'Не интересно' }] : [])], mine: true, replied: no, texts: no ? ['Не интересно'] : [] };
};
globalThis.__closed = () => closed++;
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const readChat=(...a)=>globalThis.__read(...a);export const closeReaders=async()=>globalThis.__closed();' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
store.updateSettings({ outreach: { autoCheck: false, maxFolder: false, logged: { tg: 1, wa: 1, vk: 1, max: 1 } } });
const at = Date.now() - 36e5;
for (const ch of ['wa', 'max', 'tg', 'vk']) for (let i = 0; i < 6; i++) { const id = ch + i, n = '7999000' + { wa: 1, max: 2, tg: 3, vk: 4 }[ch] + '00' + i; store.addLead({ id, name: id, contacts: { phones: [], [{ wa: 'whatsapp', max: 'max', tg: 'telegram', vk: 'vk' }[ch]]: ch === 'vk' ? 'https://vk.com/fix' + i : ch === 'tg' ? 'https://t.me/fixture_' + i : n } }); store.patchLead(id, { status: 'sent', touches: [{ at, ch, auto: true }] }); }
const replies = [];
createOutreachApi({ onReply: async (l) => { replies.push(l.id); }, json: () => {}, readBody: async () => ({}), readyMessage: async () => ({}), withDemoInfo: (x) => x });
for (let i = 0; i < 100 && !closed; i++) await new Promise((r) => timer(r, 200));
assert.deepEqual(replies.sort(), ['max3', 'tg3', 'wa3']); assert.equal(store.getLead('wa3').status, 'rejected');
assert.equal(read.filter((x) => /^(wa|max|tg)/.test(x)).length, 18, 'за один проход прочитаны все');
assert.deepEqual([most.wa, most.max, most.tg], [1, 2, 1]); assert(top >= 4 && top <= 5, 'одновременно ' + top);
assert.equal(read.filter((x) => x === 'vk').length, 3, 'непонятный мессенджер бросаем, остальных это не задело'); assert.equal(closed, 1, 'лишняя вкладка закрыта');
console.log('PASS проверка ответов в нескольких вкладках');
process.exit(0);
