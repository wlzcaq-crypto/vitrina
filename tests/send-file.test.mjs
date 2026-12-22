// Кнопки «Отправить клиенту»: файл и черновик уходят только по нажатию и туда, где уже писали. Мессенджеры подменены.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-send-'));
process.env.VITRINA_DATA_DIR = dir;
process.env.VITRINA_OFFLINE = '1';
const sent = [];
let fail = null, result = { ok: true, verified: true };
globalThis.__m = {
  sendFile: async (ch, target, file, o) => { if (fail) throw fail; sent.push([ch, target, path.basename(file), o]); return result; },
  sendMessage: async (ch, target, text) => { if (fail) throw fail; sent.push([ch, target, text]); return { ok: true }; },
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendFile=(...a)=>__m.sendFile(...a); export const sendMessage=(...a)=>__m.sendMessage(...a);' } : next(url, ctx); } });

const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
const { botVideo } = await import('../lib/bot-video.js');
const { botReply } = await import('../lib/bot-reply.js');
const { chatPlace } = await import('../public/js/client-file.js');
store.updateSettings({ outreach: { autoCheck: false, watch: false, logged: { tg: true, max: true } } });
const api = createOutreachApi({ json: (res, code, body) => ({ code, ...body }), readBody: async (r) => r.body, readyMessage: async () => ({}), withDemoInfo: (x) => x, clientFile: (l, kind) => `/x/${kind}.mp4` });
const post = (p, body = {}) => api({ method: 'POST', body }, {}, new URL('http://x/api/outreach/' + p));
const add = (id, extra = {}) => {
  store.addLead({ id, name: 'Кафе "Тест"', contacts: { telegram: id, phones: ['79991112233'] } });
  return store.patchLead(id, { status: 'sent', touches: [{ at: 1000, ch: 'tg' }], demo: { slug: id, promoAt: 5000, promoInfo: { message: 'Снял видео про вас' } }, ...extra });
};

test('куда отправлять: откуда ответили, иначе куда писали и дошло', () => {
  assert.equal(chatPlace({ touches: [{ ch: 'tg' }], reply: { ch: 'max' } }), 'max');
  assert.equal(chatPlace({ touches: [{ ch: 'tg' }, { ch: 'max+wa' }], lost: { ch: 'max' } }), 'wa');
  assert.equal(chatPlace({ touches: [{ at: 1 }] }), '');
  assert.equal(chatPlace({}), '');
});

test('видео клиенту: один раз, с текстом, в нужный чат, без траты лимита рассылки', async () => {
  add('f_one');
  assert.equal((await post('file', { id: 'f_one', kind: 'promo', at: 1 })).code, 409, 'видео перезаписали');
  assert.equal((await post('file', { id: 'f_one', kind: 'audit', at: 1 })).code, 400);
  assert.equal((await post('file', { id: 'f_one', kind: 'constructor', at: 1 })).code, 404);
  assert.equal(sent.length, 0);
  const r = await post('file', { id: 'f_one', kind: 'promo', at: 5000 });
  assert.equal(r.code, 200, r.error); assert.equal(r.ch, 'tg');
  assert.deepEqual(sent, [['tg', 'f_one', 'promo.mp4', { caption: 'Снял видео про вас', name: 'Кафе Тест - видео.mp4' }]]);
  let l = store.getLead('f_one');
  assert.equal(l.sentFiles.promo.file, 5000); assert.equal(l.touches.length, 1); assert.equal(r.settings.sentLog?.n || 0, 0);
  assert.equal((await post('file', { id: 'f_one', kind: 'promo', at: 5000 })).code, 409, 'второй раз сам не уходит');
  assert.equal(sent.length, 1);
  assert.equal((await post('file', { id: 'f_one', kind: 'promo', at: 5000, again: true })).code, 200);
  // клиент ответил и ждал: файл — это наш ответ
  store.patchLead('f_one', { reply: { at: 2000, ch: 'max', text: 'Покажите' }, chat: { ch: 'max', at: 2000, items: [{ side: 'in', text: 'Покажите' }] } });
  assert.equal((await post('file', { id: 'f_one', kind: 'promo', at: 5000, again: true, text: 'Вот' })).ch, 'max');
  l = store.getLead('f_one');
  assert.ok(l.duty.answeredAt >= l.reply.at); assert.deepEqual(l.chat.items.at(-1), { side: 'out', text: 'Вот' });
});

test('не писали или в чёрном списке — не отправляем; неясный исход запоминаем', async () => {
  add('f_new', { touches: [] }); add('f_bl', { blocked: true }); add('f_un');
  sent.length = 0;
  assert.equal((await post('file', { id: 'f_new', kind: 'promo', at: 5000 })).code, 400);
  assert.equal((await post('file', { id: 'f_bl', kind: 'promo', at: 5000 })).code, 400);
  assert.equal(sent.length, 0);
  result = { ok: true, verified: false };
  let r = await post('file', { id: 'f_un', kind: 'promo', at: 5000 });
  assert.equal(r.code, 502); assert.match(r.error, /Проверьте чат/); assert.equal(r.lead.sentFiles.promo.unsure, true);
  result = { ok: true, verified: true };
  add('f_no'); fail = new Error('не прикрепился');
  r = await post('file', { id: 'f_no', kind: 'promo', at: 5000 });
  assert.equal(r.code, 502); assert.equal(store.getLead('f_no').sentFiles, undefined, 'точно не ушло: можно пробовать снова');
  fail = null;
  assert.equal((await post('file', { id: 'f_no', kind: 'promo', at: 5000 })).code, 200, 'отправка не залипла');
});

// ───────── бот ─────────
const out = [];
let waited = null;
const local = async (p, { body } = {}) => { const r = await post(p.replace('/api/outreach/', ''), body); if (r.code >= 400) throw new Error(r.error); return r; };
const D = { local, lead: (id) => store.getLead(id), patch: (id, p) => store.patchLead(id, p), wait: (w) => { waited = w; }, send: async (text, kb) => { out.push({ text, kb }); return { message_id: out.length }; }, show: async (id, text, kb) => { out.push({ text, kb, id }); return { message_id: id || out.length }; } };
const btn = (re) => out.at(-1).kb.flat().find((b) => re.test(b.text));
const until = async (re) => { for (let i = 0; i < 300; i++) { if (re.test(out.at(-1)?.text || '')) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail(`${re} не дождались: ${out.at(-1)?.text}`); };

test('бот: черновик уходит по кнопке, устаревшая и повторная кнопка ничего не шлют', async () => {
  const R = botReply(D);
  add('b_one', { reply: { at: 3000, ch: 'tg', kind: 'no', text: 'Спасибо, <не> надо' }, replyDraft: { at: 4000, replyAt: 3000, text: 'Понял, хорошего дня', warn: [], note: '' } });
  sent.length = 0;
  await D.send(...R.card('b_one'));
  assert.match(out.at(-1).text, /Отказ/); assert.match(out.at(-1).text, /&lt;не&gt;/);
  const b = btn(/Отправить клиенту · Telegram/).callback_data;
  assert.ok(Buffer.byteLength(b) <= 64);
  // человек вписал своё: старая кнопка больше не действует
  await R.handle('re:b_one', 1); assert.equal(waited.kind, 'reply');
  await R.typed(waited, 'Хорошо, спасибо за ответ');
  const own = btn(/Отправить клиенту/).callback_data;
  assert.notEqual(own, b);
  assert.match(await R.handle(b, 1), /изменился/); assert.equal(sent.length, 0);
  assert.equal(await R.handle(own, 7), 'Отправляю');
  assert.equal(await R.handle(own, 7), 'Уже отправляю');
  await until(/✅ Отправил клиенту в Telegram/);
  assert.deepEqual(sent, [['tg', 'b_one', 'Хорошо, спасибо за ответ']]);
  await R.handle(own, 7); await until(/уже ответили/);
  assert.equal(sent.length, 1);
});

test('бот: ошибка отправки видна, кнопка остаётся; клиент написал ещё — старый текст не принимается', async () => {
  const R = botReply(D);
  add('b_two', { reply: { at: 3000, ch: 'tg', text: 'Сколько?' }, replyDraft: { at: 4000, replyAt: 3000, text: '4 990', warn: ['цена'], note: '' } });
  sent.length = 0; fail = Object.assign(new Error('поле не опустело'), { sent: true });
  await R.handle('ry:b_two:' + (4000).toString(36), 3); await until(/Не подтвердилось.*Проверьте переписку/s);
  assert.ok(btn(/Отправить клиенту/)); fail = null;
  await R.handle('re:b_two', 1); store.patchLead('b_two', { reply: { at: 3500, ch: 'tg', text: 'Ау' } });
  await R.typed(waited, 'текст'); assert.match(out.at(-1).text, /клиент ответил ещё/); assert.equal(sent.length, 0);
});

test('бот: видео клиенту один раз, повтор только отдельной кнопкой', async () => {
  const V = botVideo({ ...D, dir: () => '/x', exists: () => true, size: () => 1e6, sendVideo: async () => {} });
  add('v_one'); sent.length = 0;
  await V.handle('vs:v_one:promo', 1);
  assert.match(out.at(-1).text, /Снял видео про вас/);
  const b = btn(/Отправить клиенту · Telegram/).callback_data;
  await V.handle(b, 1); assert.equal(await V.handle(b, 1), 'Уже отправляю'); await until(/✅ Отправил клиенту/);
  assert.equal(sent.length, 1);
  await V.handle(b, 1); assert.match(out.at(-1).text, /уже отправляли в Telegram/); assert.equal(sent.length, 1);
  await V.handle(btn(/ещё раз/).callback_data, 1); await until(/✅ Отправил/); assert.equal(sent.length, 2);
  store.patchLead('v_one', { demo: { ...store.getLead('v_one').demo, promoAt: 9000 } });
  await assert.rejects(V.handle(b, 1), /переделали/);
  add('v_new', { touches: [] }); await V.handle('vs:v_new:promo', 1); assert.equal(btn(/Отправить клиенту/), undefined);
});
