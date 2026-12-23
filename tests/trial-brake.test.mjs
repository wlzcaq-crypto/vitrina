// Проба первого сообщения и стоп-кран рассылки. Мессенджеры подменены, сети и настоящих контактов нет.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-trial-'));
const timer = globalThis.setTimeout, now = Date.now.bind(Date); let offset = 0; Date.now = () => now() + offset;
globalThis.setTimeout = (fn, ms, ...a) => (ms >= 4000 && ms < 60000 ? timer(() => { offset += ms; fn(...a); }, 20) : timer(fn, ms === 500 ? 5 : ms, ...a));
globalThis.fetch = async (u) => (dead.has(String(u)) ? { ok: false, status: 404, url: String(u), headers: new Headers(), text: async () => '' } : { ok: true, status: 200, url: String(u), headers: new Headers({ 'content-type': 'text/html' }), text: async () => '<html>ok</html>' });
const dead = new Set(), sent = []; let gate = null;
globalThis.__send = async (ch, target, text) => { sent.push(text); return { ok: true }; };
globalThis.__read = async (ch, target) => ({ status: 'ok', items: [], replied: !!says[target], texts: says[target] ? [says[target]] : [] });
const says = {};
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const readChat=(...a)=>globalThis.__read(...a);export const setVisible=async()=>{};' } : next(url, ctx); } });
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');
const { refusalStreak } = await import('../lib/send-brake.js');
const { createQueuePause } = await import('../lib/queue-pause.js');
const { botOutreach } = await import('../lib/bot-outreach.js');

const base = { watch: false, autoCheck: false, tgFolder: false, from: 0, to: 24, gapMin: 10, gapMax: 10, breakEvery: 0, logged: { tg: 1 }, order: ['tg', 'max', 'wa', 'vk'] };
const setup = (o = {}) => store.updateSettings({ outreach: { ...base, ...o } });
let n = 0, version = 1, tgOk = true;
const add = (k, x = {}) => Array.from({ length: k }, () => { const id = 't' + n++; store.addLead({ id, name: 'Тест ' + id, status: 'new', contacts: { telegram: 'https://t.me/fixture' + id, phones: [] } }); store.patchLead(id, x); return id; });
const alerts = [], trials = [];
const api = createOutreachApi({ onAlert: (a) => { alerts.push(a); }, onTrial: async (t) => { trials.push(t); return tgOk; }, json: (r, code, data) => ({ code, data }), readBody: async (q) => q.body, withDemoInfo: (x) => x,
  readyMessage: async (l) => { if (gate) await gate; return { text: `v${version} для ${l.id}`, variant: 'demo' }; } });
const call = (w, body = {}, method = 'POST') => api({ method, body }, {}, new URL('http://localhost/api/outreach' + w));
const st = async () => (await call('', {}, 'GET')).data.send;
const wait = (ms) => new Promise((r) => timer(r, ms));
const until = async (fn, what = '') => { for (let i = 0; i < 500; i++) { if (await fn()) return; await wait(10); } throw Error('Не дождались ' + what); };
const start = (ids) => call('/send/start', { ids, confirm: true, opts: { check: false } });
const trial = async () => { await until(async () => (await st()).trial, 'пробу'); return (await st()).trial; };
const answer = (key, action) => call('/send/trial', { key, action });
const ended = () => until(async () => !(await st()).running, 'конец');
const clean = () => { sent.length = alerts.length = trials.length = 0; };

test('Без «Всё ок» никому ничего не уходит, потом уходит ровно показанный текст', async () => {
  setup(); clean(); const ids = add(3); await start(ids);
  const t = await trial(); await wait(80);
  assert.equal(sent.length, 0); assert.equal((await st()).left, 3); assert.equal(trials.length, 1);
  assert.equal(t.text, 'v1 для ' + ids[0]); assert.equal(t.tg, true);
  assert.equal((await answer('чужой', 'ok')).code, 409); await wait(30); assert.equal(sent.length, 0);
  version = 2; // текст успел поменяться: первому уходит то, что видел человек
  await answer(t.key, 'ok'); await ended();
  assert.deepEqual(sent, ['v1 для ' + ids[0], 'v2 для ' + ids[1], 'v2 для ' + ids[2]]);
  assert.equal(trials.length, 1, 'спрашиваем один раз на рассылку');
  assert.equal((await answer(t.key, 'ok')).code, 409); version = 1;
});
test('Показать заново, пропустить, остановить; бота нет', async () => {
  setup(); clean(); tgOk = false; const ids = add(3); await start(ids);
  let t = await trial(); await until(async () => (await st()).trial?.tg === false, 'пометку, что бота нет');
  version = 3; await answer(t.key, 'again'); let t2 = await trial(); assert.notEqual(t2.key, t.key); assert.equal(t2.text, 'v3 для ' + ids[0]);
  await answer(t2.key, 'skip'); t = await trial(); assert.equal(t.id, ids[1]); assert.equal(sent.length, 0);
  const r = await call('/send/stop'); assert.equal(r.data.send.running, false); assert.equal(r.data.send.trial, null); assert.equal(sent.length, 0);
  assert.equal(store.getLead(ids[1]).status, 'new'); version = 1; tgOk = true;
});
test('Проба приходит и вне рабочих часов, а заведениям ждём утра', async () => {
  const h = new Date().getHours(), from = h < 12 ? 22 : 0; setup({ from, to: from + 1 }); clean();
  await start(add(1)); const t = await trial(); await answer(t.key, 'ok');
  await until(async () => /Вне рабочих часов/.test((await st()).pausedReason)); assert.equal(sent.length, 0); await call('/send/stop'); await ended();
});
test('Выключена: сразу пишем', async () => {
  setup({ trial: false }); clean(); await start(add(2)); await ended(); assert.equal(sent.length, 2); assert.equal(trials.length, 0);
});
test('Пауза во время пробы: на диске нет одобрения, после «Всё ок» и продолжения уходит', async () => {
  setup(); clean(); await start(add(2)); const t = await trial();
  await call('/send/pause'); const file = path.join(process.env.VITRINA_DATA_DIR, 'outreach-paused-v1.json');
  assert.equal(JSON.parse(fs.readFileSync(file)).trialOk, false);
  await answer(t.key, 'ok'); assert.equal(JSON.parse(fs.readFileSync(file)).trialOk, false, 'одобренное ещё не ушло: после перезапуска покажем заново');
  await wait(60); assert.equal(sent.length, 0);
  await call('/send/resume', { confirm: true }); await ended(); assert.equal(sent.length, 2);
});
test('Очередь на паузе из прошлой версии: после перезапуска проба обязательна', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-j-')), f = path.join(dir, 'outreach-paused-v1.json');
  fs.writeFileSync(f, JSON.stringify({ v: 1, queue: ['a'], later: [], opts: {} }));
  const s = {}; createQueuePause(dir).restore(s); assert.equal(s.trialOk, false); assert.equal(s.opts.trial, true); assert.equal(s.brake, null);
});

test('Стоп-кран: что считается подряд', () => {
  const L = (at, kind, text = '', o = {}) => ({ name: 'n' + at, touches: [{ auto: true, ch: 'tg' }], reply: { ch: 'tg', at, kind, text, ...o.r }, ...o.l });
  const no = (at) => L(at, 'no', 'не нужно');
  assert.equal(refusalStreak([no(1), no(2)], 0, 3), null);
  assert.match(refusalStreak([no(1), no(2), no(3)], 0, 3).why, /Подряд 3 отказа$/);
  assert.equal(refusalStreak([no(1), no(2), L(3, 'other', 'кто это?'), no(4)], 0, 3), null, 'другой ответ начинает счёт заново');
  assert.equal(refusalStreak([no(1), no(2), no(3)], 1, 3), null, 'старые до запуска не считаем');
  assert.match(refusalStreak([L(1, 'no', 'это спам'), no(2)], 0, 3).why, /2 отказа, из них с жалобой/);
  assert.equal(refusalStreak([L(1, 'no', 'хватит спама')], 0, 3), null, 'один злой человек не останавливает');
  assert.equal(refusalStreak([L(1, 'no', 'пожалуйста, не пишите'), no(2)], 0, 3), null, '«пожалуйста» не жалоба');
  assert.ok(refusalStreak([L(1, 'no', 'идите лесом', { r: { rude: true } }), no(2)], 0, 3));
  assert.equal(refusalStreak([no(1), no(2), L(3, 'no', 'дорого', { l: { firstReply: { kind: 'yes' } } })], 0, 3), null, 'отказ после разговора не считаем');
  assert.equal(refusalStreak([no(1), no(2), { ...no(3), touches: [{ ch: 'tg' }] }], 0, 3), null, 'писали руками');
  assert.equal(refusalStreak([no(1), no(2), no(3)], 0, 0), null, '0 выключает');
});
const refuse = async (k, text = 'Нет, не нужно') => {
  const ids = add(k, { status: 'sent', touches: [{ at: Date.now() - 36e5, ch: 'tg', auto: true }] });
  for (const id of ids) for (const key of ['https://t.me/fixture' + id, 'fixture' + id, store.getLead(id).contacts.telegram]) says[key] = text;
  await call('/watch'); await until(async () => !(await call('', {}, 'GET')).data.watch.running && ids.every((id) => store.getLead(id).reply), 'ответы');
  return ids;
};
test('Три отказа подряд: пауза, причина, одно уведомление; продолжает только человек', async () => {
  for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work' });
  setup({ gapMin: 100, gapMax: 100 }); clean(); const ids = add(3); await start(ids);
  await refuse(3); assert.equal((await st()).manuallyPaused, false, 'пока ждём пробу, не срабатывает');
  await answer((await trial()).key, 'ok'); await until(() => sent.length === 1);
  await refuse(2); assert.equal((await st()).manuallyPaused, false);
  await refuse(1); let s = await st();
  assert.equal(s.manuallyPaused, true); assert.match(s.brake.why, /Подряд 3 отказа/); assert.equal(s.left, 2);
  const mine = () => alerts.filter((a) => a.level === 'brake'); assert.equal(mine().length, 1); assert.equal(mine()[0].names.length, 3); assert.equal(mine()[0].left, 2);
  assert.match(JSON.parse(fs.readFileSync(path.join(process.env.VITRINA_DATA_DIR, 'outreach-paused-v1.json'))).brake.why, /Подряд 3/);
  await refuse(1); assert.equal(mine().length, 1); assert.equal(sent.length, 1);
  await call('/send/resume', { confirm: true }); s = await st(); assert.equal(s.brake, null); assert.equal(s.manuallyPaused, false);
  await refuse(1); assert.equal((await st()).manuallyPaused, false, 'после продолжения считаем заново');
  await call('/send/stop'); await ended();
});
test('Стоп-кран во время подготовки: этому заведению уже не пишем, оно остаётся в очереди', async () => {
  for (const l of store.allLeads()) store.patchLead(l.id, { status: 'work' });
  setup({ trial: false }); clean(); let open; gate = new Promise((r) => (open = r));
  const ids = add(2); await start(ids); await until(async () => /Готовлю текст/.test((await st()).step));
  await refuse(3); assert.equal((await st()).manuallyPaused, true); open(); gate = null;
  await until(async () => !(await st()).inFlight); const s = await st();
  assert.equal(sent.length, 0); assert.equal(s.left, 2); assert.equal(s.errors.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(process.env.VITRINA_DATA_DIR, 'outreach-paused-v1.json'))).uncertain, null);
  setup({ trial: false }); // отказы заодно включили осторожный темп: здесь проверяем не его
  await call('/send/resume', { confirm: true }); await ended(); assert.equal(sent.length, 2);
});

test('Бот: проба, кнопки, старая кнопка', async () => {
  const shown = [], posts = []; let send = { running: true, total: 2, sent: 0, left: 2, log: [], errors: [], skipped: [], trial: { key: 'k1', name: 'Кафе <Б>', chName: 'MAX', text: 'Вот демо https://a.vercel.app/?x=1&y=2 смотрите', url: 'https://a.vercel.app/?x=1&y=2', open: 'https://a.vercel.app/?x=1&y=2#v-owner', left: 2 } };
  const settings = { daily: 40, perDay: {}, order: ['tg'], logged: {}, chLog: {}, from: 9, to: 20 };
  const o = botOutreach({ leads: () => [], show: async (_i, text, kb) => shown.push([text, kb]), local: async (p, x) => {
    if (p.endsWith('/trial')) { posts.push(x.body); if (x.body.key !== 'k1') throw Error('409'); send = { ...send, trial: null }; }
    return { settings, send };
  } });
  const [text, kb] = o.trialCard(send.trial);
  assert.match(text, /Кафе &lt;Б&gt;/); assert.ok(text.includes('<a href="https://a.vercel.app/?x=1&amp;y=2#v-owner">https://a.vercel.app/?x=1&amp;y=2</a> смотрите'));
  assert.equal(kb[0][0].url, 'https://a.vercel.app/?x=1&y=2#v-owner'); assert.equal(kb[1][0].callback_data, 'o:ok:k1');
  await o.handle('o', 1); assert.match(shown.at(-1)[0], /Жду вашей проверки/); assert.equal(shown.at(-1)[1][0][0].callback_data, 'o:try');
  assert.match(await o.handle('o:ok:старый', 1), /неактуально/);
  assert.match(await o.handle('o:ok:k1', 1), /Начинаю писать/); assert.deepEqual(posts.at(-1), { key: 'k1', action: 'ok' });
  assert.match(o.brakeCard({ why: 'Подряд 3 отказа', names: ['А', 'Б'], left: 4 })[0], /на паузу[\s\S]*«А», «Б»[\s\S]*осталось: 4/);
});
test.after(() => timer(() => process.exit(), 50));
