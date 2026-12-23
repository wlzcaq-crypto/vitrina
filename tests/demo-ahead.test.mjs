// Авторассылка готовит демо следующим заведениям заранее. Мессенджер подменён, сети нет.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-ahead-'));
const timer = globalThis.setTimeout, real = Date.now.bind(Date);
let skip = 0; Date.now = () => real() + skip;
globalThis.setTimeout = (fn, ms, ...a) => (ms > 1000 && ms <= 16000 ? timer(() => { skip += ms; fn(...a); }, 60) : timer(fn, ms, ...a));
globalThis.fetch = () => { throw Error('Сеть в проверке выключена'); };
const sent = [], made = [];
globalThis.__send = async (ch, target) => { sent.push({ target, demos: made.length }); };
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const setVisible=async()=>{};' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');

test('демо следующим двум готовятся заранее, каждому один раз, счётчик верный', async () => {
  store.updateSettings({ outreach: { trial: false, watch: false, autoCheck: false, from: 0, to: 24, gapMin: 10, gapMax: 10, breakEvery: 0, daily: 60, perDay: { tg: 50, max: 0, wa: 0, vk: 0 }, logged: { tg: 1 }, order: ['tg'] } });
  const ids = ['a0', 'a1', 'a2', 'a3', 'a4'];
  for (const id of ids) store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture_' + id, phones: [] } });
  const jobs = new Map(); // как makeDemoFor в server.js: одно заведение дважды не собираем
  const makeDemo = (id) => {
    if (!jobs.has(id)) jobs.set(id, (async () => { await new Promise((r) => timer(r, 10)); if (id === 'a2' && !made.includes('сбой')) { made.push('сбой'); throw new Error('сбой'); } made.push(id); return store.patchLead(id, { status: 'demo', demo: { slug: id } }); })().finally(() => jobs.delete(id)));
    return jobs.get(id);
  };
  const api = createOutreachApi({ json: (_, code, data) => ({ code, data }), readBody: async (r) => r.body, readyMessage: async () => ({ text: 'т', variant: 'demo' }), withDemoInfo: (x) => x, makeDemo });
  const call = (p, body = {}, method = 'POST') => api({ method, body }, {}, new URL('http://localhost/api/outreach' + p));
  await call('/send/start', { ids, opts: { variant: 'demo', check: false, demo: true }, confirm: true });
  let s;
  for (let i = 0; i < 500; i++) { s = (await call('', {}, 'GET')).data.send; if (!s.running) break; await new Promise((r) => timer(r, 10)); }
  assert.equal(sent.length, 5, JSON.stringify(s.errors));
  assert.ok(sent[1].demos >= 3, 'ко второму сообщению готовы и следующие демо');
  assert.deepEqual(made.filter((x) => x !== 'сбой').sort(), ids);
  assert.equal(s.demos, 5);
  setImmediate(() => process.exit());
});
