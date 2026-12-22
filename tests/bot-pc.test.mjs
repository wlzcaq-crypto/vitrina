import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bot-pc-'));
process.env.VITRINA_VIDEO_POLL = '5';
const { shotQueue, shotExtra } = await import('../lib/shotsync.js');
const { botOutreach } = await import('../lib/bot-outreach.js');
const { botVideo } = await import('../lib/bot-video.js');

const L = (id, demo, o = {}) => ({ id, name: id, status: 'demo', touches: [], demo, ...o });
test('Снимки: только новые и изменённые демо, свежие первыми, лишние убираем', () => {
  const list = [L('a', { slug: 'a', config: {}, savedAt: 1, shotHub: 1 }), L('b', { slug: 'b', config: {}, savedAt: 5, shotHub: 2 }), L('c', { slug: 'c', config: {}, savedAt: 9 }), L('d', null), L('e', { slug: 'e', config: {}, savedAt: 7 }, { status: 'rejected' })];
  assert.deepEqual(shotQueue(list).map((l) => l.id), ['c', 'b']);
  assert.deepEqual(shotExtra(list, 1).map((l) => l.id), ['a']);
});

test('Рассылка: запускается только показанный план, один раз', async () => {
  const started = [], shown = [];
  const st = { settings: { daily: 40, perDay: { tg: 15, max: 10, wa: 15, vk: 15 }, order: ['tg', 'max', 'wa', 'vk'], logged: { tg: 1 }, chLog: {}, from: 9, to: 20, watch: true }, guard: {}, send: { running: false, total: 0, sent: 0, left: 0, log: [], errors: [], skipped: [], endedAt: 0 } };
  const leads = Array.from({ length: 30 }, (_, i) => L('l' + i, null, { status: 'new' }));
  const o = botOutreach({
    leads: () => leads, show: async (_id, text, kb) => shown.push([text, kb]),
    local: async (p, x) => {
      if (p.endsWith('/plan')) return { go: x.body.ids.map((id) => ({ id, name: id, ch: 'tg', chName: 'Telegram' })), skip: [], leftToday: 40, daily: 40, gapMin: 120, gapMax: 300 };
      if (p.endsWith('/start')) { started.push(x.body); return { ...st, send: { ...st.send, running: true } }; }
      return st;
    },
  });
  await o.handle('o:n:5', 1); await o.handle('o:plan', 1);
  assert.equal(started.length, 0);
  const go = shown.at(-1)[1][0][0].callback_data;
  assert.equal(await o.handle(go, 1), 'Рассылка запущена');
  assert.equal(started[0].ids.length, 5); assert.equal(started[0].confirm, true);
  await o.handle(go, 1); assert.equal(started.length, 1, 'двойное нажатие второй раз не запускает');
});
test('Рассылка: о конце сообщаем один раз', async () => {
  const send = { running: true, sent: 1, total: 3, errors: [], skipped: [], endedAt: 0 };
  const o = botOutreach({ leads: () => [], show: async () => {}, local: async () => ({ send }) });
  assert.equal(await o.news(), null);
  Object.assign(send, { running: false, sent: 3, endedAt: 5 });
  assert.match((await o.news())[0], /закончена[\s\S]*3 из 3/);
  assert.equal(await o.news(), null);
});

function videoRig({ size = 1e6, drop = false } = {}) {
  const lead = L('v', { slug: 'v' }), sent = [], shown = [], posts = [];
  let state = { busy: false };
  const v = botVideo({
    lead: () => lead, dir: () => '/d', exists: () => true, size: () => size,
    show: async (_i, t) => shown.push(t), send: async () => ({ message_id: 1 }), sendVideo: async (f, p) => sent.push([f, p]),
    local: async (_p, x) => {
      if (!x) return state;
      posts.push(x.body); state = { busy: true, mode: x.body.mode, p: 40 };
      const done = () => { state = { busy: false }; lead.demo[x.body.mode === 'phone' ? 'videoAt' : 'videoDeskAt'] = Date.now(); };
      if (drop) { setTimeout(done, 60); throw new Error('fetch failed'); }
      await new Promise((r) => setTimeout(r, 40)); done();
    },
  });
  const idle = async () => { for (let i = 0; i < 400 && v.busy(); i++) await new Promise((r) => setTimeout(r, 5)); };
  return { v, sent, shown, posts, idle };
}
test('Видео: оба по очереди, повтор не удваивает', async () => {
  const r = videoRig();
  await r.v.handle('vr:v:both', 1);
  assert.match(await r.v.handle('vr:v:phone', 1), /уже записывается/);
  await r.idle();
  assert.deepEqual(r.posts.map((x) => [x.mode, x.forTelegram]), [['phone', true], ['desktop', true]]);
  assert.deepEqual(r.sent.map((x) => path.basename(x[0])), ['preview.mp4', 'preview-desktop.mp4']);
  assert.ok(r.shown.some((t) => /40%/.test(t)));
});
test('Видео: оборвался запрос, а запись идёт: дожидаемся и присылаем', async () => {
  const r = videoRig({ drop: true });
  await r.v.handle('vr:v:phone', 1); await r.idle();
  assert.equal(r.sent.length, 1);
});
test('Видео тяжелее 50 МБ: понятная ошибка', async () => {
  const r = videoRig({ size: 60e6 });
  await r.v.handle('vr:v:phone', 1); await r.idle();
  assert.equal(r.sent.length, 0); assert.match(r.shown.at(-1), /60 МБ/);
});
