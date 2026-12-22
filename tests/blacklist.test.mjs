// Грубый отказ → чёрный список, обычный нет. Мессенджеры и нейросеть подменены: сети и настоящих заведений здесь нет.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerHooks } from 'node:module';

const dir = process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-black-'));
process.env.VITRINA_WATCH_DELAY = '99999999';
// старая запись списка: контакты записаны по-старому, у второй карточки того же заведения отметки ещё нет
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({
  leads: { old1: { id: 'old1', name: 'Старое', status: 'new', contacts: { telegram: 'https://t.me/Old_Place', phones: [] } }, old2: { id: 'old2', name: 'Чужое', status: 'new', contacts: { phones: ['79990000099'] } } },
  blacklist: [{ id: 'b1', leadId: 'gone', at: 1, name: 'Старое', keys: ['telegram:old_place', 'whatsapp:89990000077'] }],
}));
const timer = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => timer(fn, ms >= 4000 && ms <= 10000 ? 5 : ms, ...a);
let tone = () => '{"rude":false}', drafts = 0;
const asked = [];
globalThis.fetch = async (url, o) => {
  assert.match(String(url), /^http:\/\/ai\.test/, 'кроме подставной нейросети, никуда не ходим');
  const { messages } = JSON.parse(o.body), sys = messages[0].content;
  let content;
  if (/разбирать ответы/.test(sys)) content = '{"kind":"no"}';
  else if (/грубый это отказ/.test(sys)) { asked.push(messages[1].content); content = tone(messages[1].content); }
  else { drafts++; content = '{"text":"Спасибо за ответ","note":""}'; }
  if (content instanceof Error) return new Response('{"error":{"message":"перегружена"}}', { status: 500 });
  return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }), { status: 200 });
};
const chats = {}, sent = [];
globalThis.__m = {
  readChat: async (ch, target) => {
    const items = chats[target] || [], after = items.filter((x) => x.side === 'in');
    return { status: 'ok', mine: true, items, replied: after.length > 0, texts: after.map((x) => x.text) };
  },
  sendMessage: async (...a) => { sent.push(a); return { ok: true }; },
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const readChat=(...a)=>__m.readChat(...a); export const sendMessage=(...a)=>__m.sendMessage(...a);' } : next(url, ctx); } });

const store = await import('../lib/store.js');
const { createOutreachApi, plan } = await import('../lib/outreach.js');
const { judgeRefusal } = await import('../lib/rude.js');
const aiOn = () => store.updateSettings({ aiProvider: 'custom', aiUrl: 'http://ai.test/v1', customAiKey: 'k', aiModels: { custom: 'm' } });
aiOn();
store.updateSettings({ outreach: { autoCheck: false, watch: true, tgFolder: false, maxFolder: false, logged: { tg: 1 } } });
const notes = [];
const api = createOutreachApi({ json: (res, code, body) => ({ code, ...body }), readBody: async (r) => r.body, readyMessage: async () => ({ text: 'Здравствуйте' }), withDemoInfo: (x) => x, onReply: async (l, r) => { notes.push([l.id, r.rude, r.draft]); } });
const post = (p, body = {}) => api({ method: 'POST', body }, {}, new URL('http://x/api/outreach/' + p));
const add = (id, said, contacts = {}) => {
  store.addLead({ id, name: 'Тест ' + id, contacts: { telegram: id, phones: [], ...contacts } });
  if (said) chats[id] = [{ side: 'out', text: 'Сделал демо-сайт' }, { side: 'in', text: said }];
  return store.patchLead(id, { status: 'sent', touches: [{ at: Date.now() - 864e5, ch: 'tg' }] });
};
const watch = async () => {
  await post('watch');
  for (let i = 0; i < 400; i++) { await new Promise((r) => timer(r, 10)); if (!(await api({ method: 'GET' }, {}, new URL('http://x/api/outreach'))).watch.running) return; }
  throw new Error('чтение переписок не закончилось');
};
const why = (id, opts = { again: true }) => plan([id], opts).skip[0]?.why;

test('старые записи списка: та же страница в другой записи и номер WhatsApp', () => {
  assert.equal(store.getLead('old1').blocked, true);
  assert.ok(!store.getLead('old2').blocked);
  assert.ok(store.isBlocked({ name: 'Другое имя', contacts: { phones: ['+7 (999) 000-00-77'] } }));
});

test('обычный отказ: статус «Отказ», в чёрный список не идёт, черновик есть', async () => {
  add('calm_one', 'Спасибо, не нужно');
  const n = store.blacklist().length;
  await watch();
  const l = store.getLead('calm_one');
  assert.equal(l.status, 'rejected'); assert.equal(l.reply.rude, false); assert.ok(!l.blocked);
  assert.equal(store.blacklist().length, n);
  assert.deepEqual(notes.at(-1), ['calm_one', false, 'Спасибо за ответ']);
  assert.match(asked.at(-1), /Студия: Сделал демо-сайт\nКлиент: Спасибо, не нужно/, 'нейросеть видит переписку');
});

test('грубый отказ: чёрный список, без черновика, писать нельзя ни рассылкой, ни кнопкой', async () => {
  tone = () => '{"rude":true}';
  add('rude_one', 'Да кому нужны ваши сайты, отвалите', { phones: ['79991112233'] });
  add('twin', '', { phones: ['79991112233'], telegram: '' }); // то же заведение второй карточкой
  const d = drafts;
  await watch();
  const l = store.getLead('rude_one');
  assert.equal(l.status, 'rejected'); assert.equal(l.blocked, true); assert.equal(l.reply.rude, true);
  assert.equal(drafts, d, 'отвечать нечего');
  assert.deepEqual(notes.at(-1), ['rude_one', true, '']);
  const b = store.blacklist()[0];
  assert.match(b.reason, /^грубый отказ: «Да кому нужны/); assert.equal(b.auto, true);
  assert.equal(why('rude_one'), 'в чёрном списке'); assert.equal(why('twin'), 'в чёрном списке');
  const r = await post('reply/send', { id: 'rude_one', replyAt: l.reply.at, text: 'Извините' });
  assert.equal(r.code, 400); assert.equal(sent.length, 0);
});

test('нашли заново: другое имя, источник и мессенджер', () => {
  const wa = store.addLead({ name: 'Совсем другое', source: '2gis', extId: '5', contacts: { whatsapp: '8 999 111-22-33', phones: [] } });
  assert.equal(why(wa.id), 'в чёрном списке');
  // номер появился позже, при поиске контактов
  const later = store.addLead({ name: 'Без номера', contacts: { phones: [] } });
  assert.ok(!later.blocked);
  store.patchLead(later.id, { contacts: { phones: ['79991112233'] } });
  assert.equal(why(later.id), 'в чёрном списке');
  // у заведения из списка нашёлся новый контакт: по нему тоже узнаём
  store.patchLead('rude_one', { contacts: { ...store.getLead('rude_one').contacts, vk: 'https://vk.com/rude_place' } });
  assert.ok(store.isBlocked({ name: 'Ещё одно', contacts: { vk: 'vk.com/rude_place', phones: [] } }));
  const other = store.addLead({ name: 'Соседи', contacts: { telegram: 'neighbours', phones: ['79991112234'] } });
  assert.ok(!other.blocked);
});

test('убрали из списка: отметка снята со всех карточек, сама обратно не попадёт', async () => {
  store.unblockLead('rude_one');
  assert.equal(store.getLead('rude_one').blocked, false); assert.equal(store.getLead('twin').blocked, false);
  assert.equal(store.isBlocked(store.getLead('twin')), null);
  assert.equal(store.getLead('old1').blocked, true, 'чужие записи на месте');
  await watch();
  assert.equal(store.getLead('rude_one').blocked, false);
});

test('нейросеть не ответила: в список не кидаем, спрашиваем в следующий раз', async () => {
  tone = () => new Error('нет');
  add('later_one', 'Не надо, отстаньте уже');
  await watch();
  let l = store.getLead('later_one');
  assert.equal(l.status, 'rejected'); assert.ok(!l.blocked); assert.equal(l.reply.rude, undefined);
  tone = () => '{"rude":true}';
  await watch();
  assert.equal(store.getLead('later_one').blocked, true);
});

test('клиент с заказом и карточка, с которой уже решил человек, сами в список не попадают', async () => {
  const no = { at: Date.now(), ch: 'tg', text: 'Отстаньте', kind: 'no' };
  add('paid'); store.patchLead('paid', { reply: no, status: 'rejected', deal: { payments: [{ sum: 1 }] } });
  assert.equal(await judgeRefusal('paid'), null);
  add('mine'); store.patchLead('mine', { reply: no, status: 'work' });
  await watch();
  assert.ok(!store.getLead('mine').blocked); assert.ok(!store.getLead('paid').blocked);
});

test('без нейросети: послали словами без «не нужно», это отказ, но не чёрный список', async () => {
  store.updateSettings({ customAiKey: '', aiUrl: '' });
  add('noai', 'Да идите вы лесом');
  add('lunch', 'Да, мы пошли на обед, потом отвечу');
  await watch();
  assert.equal(store.getLead('noai').status, 'rejected'); assert.ok(!store.getLead('noai').blocked);
  assert.equal(store.getLead('lunch').status, 'replied');
  aiOn();
});

test('пачкой и при восстановлении копии', () => {
  for (let i = 0; i < 300; i++) store.addLead({ id: 'bulk' + i, name: 'Пачка ' + i, contacts: { phones: ['7888' + String(1000000 + i)] } });
  const t = Date.now();
  assert.equal(store.blockMany([...Array(300)].map((_, i) => 'bulk' + i), 'вручную'), 300);
  assert.ok(Date.now() - t < 3000);
  const copy = store.snapshot();
  store.unblockLead('bulk1');
  store.restore(copy);
  assert.equal(store.getLead('bulk1').blocked, true);
});
