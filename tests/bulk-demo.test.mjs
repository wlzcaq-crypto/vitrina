// «Демо всем» по несколько сразу: предел, очередь видео, лимит нейросети, добавление и остановка. Сети и браузера нет.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBulkDemo, demoParallel, aiBusy } from '../lib/bulk-demo.js';
import { createSlots } from '../lib/slots.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rig({ n = 6, limit = 3, compose, record } = {}) {
  const leads = new Map(Array.from({ length: n }, (_, i) => ['l' + i, { id: 'l' + i, name: 'Заведение ' + i }]));
  const c = { now: 0, max: 0, rec: 0, recMax: 0, composed: [], recorded: [], busy: false };
  const slots = createSlots(limit);
  const bulk = createBulkDemo({
    slots, getLead: (id) => leads.get(id), settings: () => ({ vercelToken: 't' }), hasAi: () => true, enrich: async () => {},
    compose: async (l, o) => { c.composed.push(l.id); c.max = Math.max(c.max, ++c.now); await sleep(15); c.now--; return compose ? compose(l, c) : { config: { t: l.id }, aiError: null }; },
    save: async (l) => { l.demo = { slug: l.id, publishedUrl: 'https://' + l.id }; return { lead: l, publishError: '' }; },
    publishers: {}, verifiedUrl: (d) => d?.publishedUrl || '',
    record: async (l) => { c.recMax = Math.max(c.recMax, ++c.rec); await sleep(20); c.rec--; if (record) record(l); c.recorded.push(l.id); },
    videoBusy: () => c.busy, videoModes: ['phone', 'desktop'],
  }, { retryWaits: [5, 5], poll: 3 });
  const all = [...leads.values()];
  const end = async () => { for (let i = 0; i < 1000 && bulk.running; i++) await sleep(3); assert.equal(bulk.running, false); return bulk.view(); };
  return { leads, all, c, slots, bulk, end };
}
const opts = { ai: true, publish: true };

test('собирает по несколько сразу, но не больше предела', async () => {
  const r = rig({ n: 8 });
  assert.equal(r.bulk.add(r.all, opts), 8);
  assert.equal(r.bulk.view().items.filter((x) => x.state === 'work').length, 3);
  const v = await r.end();
  assert.equal(r.c.max, 3);
  assert.equal(v.done, 8);
  assert.ok(v.items.every((x) => x.state === 'ok' && x.url === 'https://' + x.id));
  assert.ok(v.finishedAt);
});
test('общий предел: рассылка и «Демо всем» вместе не превышают его', async () => {
  const r = rig({ n: 4, limit: 2 });
  let out = 0;
  const other = Promise.all([1, 2].map(() => r.slots.run(async () => { out++; await sleep(30); assert.ok(r.slots.busy <= 2); out--; })));
  r.bulk.add(r.all, opts);
  await other; await r.end();
  assert.equal(out, 0); assert.ok(r.c.max <= 2);
});
test('видео пишется по одному и не держит сборку остальных', async () => {
  const r = rig({ n: 5 });
  r.c.busy = true; // запись, начатая из карточки
  r.bulk.add(r.all, { ...opts, video: true });
  await sleep(120);
  assert.equal(r.c.composed.length, 5, 'сайты собраны, пока видео занято');
  assert.equal(r.c.recorded.length, 0);
  r.c.busy = false;
  const v = await r.end();
  assert.equal(r.c.recMax, 1); assert.equal(r.c.recorded.length, 5);
  assert.match(v.items[0].step, /видео записано/);
});
test('видео не вышло: демо остаётся со ссылкой', async () => {
  const r = rig({ n: 1, record: () => { throw new Error('кодек'); } });
  r.bulk.add(r.all, { ...opts, video: true });
  const [x] = (await r.end()).items;
  assert.equal(x.state, 'err'); assert.equal(x.url, 'https://l0'); assert.match(x.error, /Видео: кодек/);
});
test('ошибка одного не мешает другим', async () => {
  const r = rig({ n: 4, compose: (l) => { if (l.id === 'l1') throw new Error('сбой'); return { config: {} }; } });
  r.bulk.add(r.all, opts);
  assert.deepEqual((await r.end()).items.map((x) => x.state), ['ok', 'err', 'ok', 'ok']);
});
test('лимит нейросети: ждёт, повторяет, дальше тексты по одному', async () => {
  let hit = 0;
  const r = rig({ n: 6, compose: () => (hit++ < 1 ? { config: { t: 'шаблон' }, aiError: 'Gemini: You exceeded your current quota' } : { config: { t: 'живой' }, aiError: null }) });
  r.bulk.add(r.all, opts);
  const v = await r.end();
  assert.ok(v.items.every((x) => x.state === 'ok' && !x.error));
  assert.equal(r.c.composed.length, 7);
  r.c.max = 0; r.leads.forEach((l) => delete l.demo);
  assert.equal(aiBusy('OpenAI: 429 Too Many Requests'), true);
  assert.equal(aiBusy('OpenAI: You exceeded your current quota, please check your plan and billing details'), false);
  assert.equal(aiBusy('DeepSeek: Insufficient Balance'), false);
  assert.equal(aiBusy(''), false);
});
test('можно добавить во время сборки, повторы не дублируются', async () => {
  const r = rig({ n: 5 });
  assert.equal(r.bulk.add(r.all.slice(0, 3), opts), 3);
  assert.equal(r.bulk.add(r.all, opts), 2);
  const v = await r.end();
  assert.equal(v.total, 5); assert.equal(r.c.composed.length, 5);
});
test('остановка: начатые доделаны, остальные отменены, потом можно снова', async () => {
  const r = rig({ n: 7, limit: 2 });
  r.bulk.add(r.all, opts);
  await sleep(3);
  r.bulk.stop();
  assert.equal(r.bulk.view().stopping, true);
  assert.throws(() => r.bulk.add(r.all, opts), { code: 409 });
  const v = await r.end();
  assert.equal(v.items.filter((x) => x.state === 'ok').length, 2);
  assert.equal(v.items.filter((x) => x.step === 'Отменено').length, 5);
  r.bulk.add(r.all, opts);
  assert.equal((await r.end()).items.filter((x) => x.state === 'ok').length, 5);
});
test('предел по компьютеру и по настройке', () => {
  assert.equal(demoParallel(0, { cores: 4, mem: 16e9 }), 2);
  assert.equal(demoParallel(0, { cores: 12, mem: 32e9 }), 3);
  assert.equal(demoParallel(4, { cores: 2, mem: 4e9 }), 4);
  assert.equal(demoParallel(99), 5);
});
