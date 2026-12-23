// В контактах Telegram-канал, а не человек: не пишем, посты не считаем ответом, испорченные карточки чиним. Данные выдуманы.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerHooks } from 'node:module';

const dir = (process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-channel-')));
process.env.VITRINA_WATCH_DELAY = '99999999';
globalThis.fetch = async () => { throw new Error('сеть в тесте закрыта'); };
const timer = globalThis.setTimeout; // паузы между чатами в тесте не ждём
globalThis.setTimeout = (fn, ms, ...a) => { const t = timer(fn, ms > 20000 ? ms : Math.min(ms, 5), ...a); if (ms > 20000) t.unref(); return t; };
const reads = [], sends = [];
let answer = {};
globalThis.__m = {
  readChat: async (ch, target) => { reads.push([ch, target]); return answer[ch] || { status: 'unknown' }; },
  peekChat: async () => null,
  setVisible: async () => {},
  sendMessage: async (ch, target) => { sends.push([ch, target]); if (ch === 'tg' && !target.startsWith('+')) throw Object.assign(new Error('канал'), { code: 'channel' }); return { ok: true, verified: true }; },
};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: Object.keys(globalThis.__m).map((n) => `export const ${n}=(...a)=>__m.${n}(...a);`).join('') } : next(url, ctx); } });

const store = await import('../lib/store.js');
const { createOutreachApi, channelFor, fixChannels, plan } = await import('../lib/outreach.js');
const { loadChat, recordChat } = await import('../lib/chat-log.js');
const { tgPerson, tgIsChannel } = await import('../public/js/client-file.js');
const logged = (l) => store.updateSettings({ outreach: { autoCheck: false, watch: false, trial: false, maxFolder: false, tgFolder: false, from: 0, to: 24, order: ['max', 'tg', 'wa', 'vk'], logged: l } });
logged({ tg: 1, max: 1 });
const api = createOutreachApi({ json: (res, code, body) => ({ code, ...body }), readBody: async (r) => r.body, readyMessage: async () => ({ text: 'Здравствуйте!', variant: 'demo' }), withDemoInfo: (x) => x, onReply: async () => {} });
const post = (p, body = {}) => api({ method: 'POST', body }, {}, new URL('http://x/api/outreach/' + p));
const T = Date.now() - 864e5;
const posts = Array.from({ length: 20 }, (_, i) => ({ side: 'in', text: 'Акция недели номер ' + i, at: T - (20 - i) * 864e5 }));
const add = (id, extra) => { store.addLead({ id, name: 'Тест ' + id, contacts: { telegram: 'chan_' + id, phones: ['79000000001'] } }); return store.patchLead(id, extra); };
const until = async (ok) => { for (let i = 0; i < 400; i++) { if (ok()) return; await new Promise((r) => timer(r, 10)); } assert.fail('не дождались'); };

test('слетел вход в MAX: в Telegram ответ не ищем', async () => {
  logged({ tg: 1 });
  add('gone', { status: 'sent', touches: [{ at: T, ch: 'max', auto: true }] });
  add('hand', { status: 'sent', touches: [{ at: T, ch: 'tg', auto: true }], contacts: { telegram: 'person_hand', phones: [] } });
  answer = { tg: { status: 'ok', items: [{ side: 'out', text: 'Здравствуйте!' }], replied: false, texts: [], mine: true, chat: '55' } };
  const r = await post('watch');
  assert.ok(r.code < 300, JSON.stringify(r));
  await until(() => store.getLead('hand').replyCheck?.at);
  assert.deepEqual(reads, [['tg', 'person_hand']]);
  assert.equal(store.getLead('gone').status, 'sent');
  logged({ tg: 1, max: 1 });
});

test('при рассылке в контактах оказался канал: пропускаем без ошибки и запоминаем', async () => {
  store.addLead({ id: 'only', name: 'Только канал', contacts: { telegram: 'chan_only', phones: [] } });
  const r = await post('send/one', { id: 'only', text: 'Здравствуйте!' }).catch((e) => e);
  assert.match(String(r.error || r.message), /канал/);
  const l = store.getLead('only');
  assert.equal(l.tgChannel, 'chan_only');
  assert.equal(l.status, 'new');
  assert.ok(channelFor(l).skip);
  assert.equal(plan(['only']).go.length, 0);
  // человек вписал личный ник: снова пишем
  assert.equal(channelFor({ ...l, contacts: { telegram: 'owner_nick', phones: [] } }).target, 'owner_nick');
});

test('личный Telegram по номеру важнее канала из контактов', () => {
  const l = { contacts: { telegram: '@Chan_X' }, tgChannel: 'chan_x', msgr: { res: { tg: { status: 'yes', phone: '79000000001' } } } };
  assert.equal(tgIsChannel(l), true);
  assert.equal(tgPerson(l), '+79000000001');
  assert.equal(tgPerson({ ...l, msgr: null }), '');
  assert.equal(tgPerson({ ...l, tgChannel: '' }), '@Chan_X');
});

test('починка: посты канала не ответ, дошедшее в MAX остаётся «Отправлено»', () => {
  const at = Date.now() - 5000, fake = (ch) => ({ at, ch, kind: 'other', text: 'Акция недели', v: 4 });
  const bad = (ch) => ({ status: 'replied', statusAt: at, reply: fake(ch), firstReply: fake(ch), replyDraft: { text: 'х' }, chat: { ch, items: posts.slice(-15) }, replyCheck: { at, ch } });
  add('viamax', { touches: [{ at: T, ch: 'max', auto: true }], tgChat: { id: '-1001', target: 'chan_viamax' }, ...bad('tg') });
  add('nowhere', { touches: [{ at: T, ch: 'tg', auto: true }], tgChat: { id: '-1002', target: 'chan_nowhere' }, ...bad('tg') });
  add('human', { touches: [{ at: T, ch: 'max', auto: true }], tgChat: { id: '-1003', target: 'chan_human' }, ...bad('tg'), status: 'deal', statusAt: at + 60000 });
  add('real', { touches: [{ at: T, ch: 'tg', auto: true }], tgChat: { id: '777', target: 'chan_real' }, ...bad('tg') });
  add('alien', { touches: [{ at: T, ch: 'max', auto: true }], ...bad('wa') });
  add('byhand', { touches: [{ at: T }], ...bad('wa') });
  for (const id of ['viamax', 'nowhere', 'human']) recordChat(store.getLead(id), 'tg', posts, { target: 'chan_' + id });
  recordChat(store.getLead('viamax'), 'max', [{ side: 'out', text: 'Здравствуйте!' }], { target: '79000000001' });
  recordChat(store.getLead('alien'), 'wa', posts, { target: '79000000001' });
  recordChat(store.getLead('byhand'), 'wa', posts, { target: '79000000001' });
  const same = ['real', 'byhand'].map((id) => JSON.stringify(store.getLead(id)));

  assert.equal(fixChannels(), 4);
  const g = store.getLead;
  assert.equal(g('viamax').status, 'sent'); assert.equal(g('viamax').statusAt, T); assert.equal(g('viamax').touches.length, 1);
  for (const id of ['viamax', 'nowhere', 'human', 'alien']) for (const k of ['reply', 'firstReply', 'replyDraft', 'chat', 'replyCheck']) assert.equal(g(id)[k], null, id + ' ' + k);
  assert.equal(g('nowhere').status, 'new'); assert.equal(g('nowhere').touches.length, 0); assert.equal(g('nowhere').lost.ch, 'tg');
  assert.equal(g('human').status, 'deal', 'статус, который поставил человек, не трогаем');
  assert.equal(g('alien').status, 'sent'); assert.equal(g('alien').tgChannel, undefined);
  assert.equal(loadChat(g('viamax'), 'tg').items.length, 0);
  assert.equal(loadChat(g('viamax'), 'max').items.length, 1);
  assert.deepEqual(['real', 'byhand'].map((id) => JSON.stringify(g(id))), same);
  assert.ok(fs.readdirSync(path.join(dir, 'backups')).some((n) => n.includes('before-channels')));
  assert.equal(fixChannels(), 0, 'второй раз чинить нечего');
});
