// Проверка перед отправкой: ссылка, «нет сайта», «нет записи». Мессенджеры, Яндекс и Vercel подменены.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerHooks } from 'node:module';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-send-check-'));
const timer = globalThis.setTimeout, now = Date.now.bind(Date); let offset = 0;
Date.now = () => now() + offset;
globalThis.setTimeout = (fn, ms, ...a) => (ms >= 2000 && ms <= 15000 ? timer(() => { offset += ms; fn(...a); }, 5) : timer(fn, ms, ...a));
const sent = [];
globalThis.__send = async (ch, target, text) => { sent.push(text); return { ok: true }; };
registerHooks({ load(url, ctx, next) { return url.endsWith('/lib/messengers.js') ? { format: 'module', shortCircuit: true, source: 'export const sendMessage=(...a)=>globalThis.__send(...a);export const setVisible=async()=>{};' } : next(url, ctx); } });
const { claimsOf, demoHosts, checkBeforeSend } = await import('../lib/send-check.js');
const { pitchMessage, followupText, problemsOf } = await import('../lib/pitch.js');
const { decorate } = await import('../lib/analyze.js');
const store = await import('../lib/store.js');
const { createOutreachApi } = await import('../lib/outreach.js');

const URL_ = 'https://vitrina-kafe-1a2b.vercel.app';
const lead = (x = {}) => ({ id: 'a', name: 'Локон', source: '2gis-web', status: 'new', touches: [], ...x, contacts: { phones: ['+79990001122'], telegram: 'https://t.me/lokon_test', ...x.contacts } });
const said = (t) => Object.entries(claimsOf(t)).filter(([, v]) => v).map(([k]) => k).join('+');
const nope = () => assert.fail('лишняя проверка');

test('утверждения в текстах программы', () => {
  const seen = { site: 0, dead: 0, booking: 0 };
  const site = (status, issues = []) => ({ status, score: 50, issues, checkedAt: 1 });
  const all = ['Нет HTTPS: браузер пишет «не защищено»', 'Не подходит для мобильных', 'На сайте нельзя записаться или оставить заявку', 'На сайте почти нет текста', 'На сайте не видно телефона', 'Картинки не загружаются', 'Меню на телефоне не открывается', 'Битые ссылки', 'Сертификат безопасности просрочен'];
  const list = [
    lead(), lead({ group: 'food' }), lead({ contacts: { telegram: '' } }), lead({ rivals: [{ name: 'Соседи' }] }), lead({ booking: { via: 'DIKIDI', url: 'https://dikidi.net/1' } }),
    lead({ contacts: { website: 'http://x.ru' }, site: site('dead') }), ...all.map((t) => lead({ contacts: { website: 'http://x.ru' }, site: site('bad', [{ t, w: 20 }]) })), lead({ contacts: { website: 'http://x.ru' }, site: site('ok') }),
  ];
  for (const raw of list) for (const demo of [null, { slug: 'kafe-1a2b', publishedUrl: URL_ }]) for (const shortMsg of [false, true]) for (const v of ['demo', 'mix', 'problem', 'auto', 'case', 'follow']) {
    const l = { ...decorate({ ...raw, demo }), rivals: raw.rivals };
    const t = v === 'follow' ? followupText({ ...l, touches: [{ at: now() - 4 * 864e5, variant: 'demo' }] }, { shortMsg }) : pitchMessage(l, { shortMsg, caseWork: 'сайт для барбершопа' }, v, demo?.publishedUrl || '');
    const c = claimsOf(t);
    for (const k in seen) seen[k] += c[k];
    const own = !!l.contacts.website;
    assert.ok(!(own && c.site), 'у заведения с сайтом «нет сайта»: ' + t);
    assert.equal(c.dead, /не открывается/.test(t) && l.presence === 'site_dead', t);
    if (/нет сайта|соседи с сайтами/.test(t)) assert.ok(c.site, t);
    if (/только (по телефону|через переписку)|онлайн-записи/.test(t) && /запис/.test(t)) assert.ok(c.booking || /заказать/.test(t), t);
    if (v === 'demo' && l.presence !== 'site_dead') assert.ok(!c.site && !c.dead && (!c.booking), t);
  }
  assert.ok(seen.site && seen.dead && seen.booking, JSON.stringify(seen));
  assert.ok(problemsOf(decorate(lead())).length);
});

test('утверждения своими словами', () => {
  for (const [t, want] of [
    ['Заметил, что у вас нет своего сайта.', 'site'], ['Вижу, что сайта у вас пока нет, и люди уходят', 'site'], ['Не нашёл у вас сайта', 'site'], ['сайт в карточке не указан', 'site'], ['Вы работаете без сайта', 'site'],
    ['Ваш сайт lokon.ru не открывается', 'dead'], ['Хотел зайти на ваш сайт, а он не открывается.', 'dead'],
    ['Не нашла у вас онлайн-записи', 'booking'], ['Онлайн-записи у вас нет', 'booking'], ['записаться у вас можно только по телефону', 'booking'],
    ['У сайта нет защищённого соединения (https)', ''], ['в демо-сайте такой проблемы нет', ''], ['Сделал для вас демо-сайт', ''], ['сайт без ошибок', ''], ['На сайте нет цен', ''], ['Демо-сайт сделал без предоплаты', ''],
  ]) assert.equal(said(t), want, t);
  assert.deepEqual(demoHosts(`Вот он:\n${URL_}\nУдобнее. И https://evil.vercel.app.example.com, ${URL_}/`), ['vitrina-kafe-1a2b.vercel.app']);
});

test('ссылка: открывается, просит вход, не открывается', async () => {
  const run = (states) => { const s = [...states]; return checkBeforeSend(lead(), 'Вот он: ' + URL_, { probe: async () => s.shift(), pause: async () => {}, findSite: nope }); };
  assert.equal((await run(['verified'])).ok, true);
  assert.equal((await run(['pending', 'verified'])).ok, true);
  const p = await run(['protected']); assert.match(p.why, /войти в Vercel/); assert.ok(!p.net);
  const n = await run(['pending', 'pending']); assert.equal(n.kind, 'link'); assert.ok(n.net);
});

test('сайт и запись: нашлись, не нашлись, не проверить', async () => {
  const T = 'Заметил, что в карточке на картах нет сайта.', B = 'Увидел, что записаться у вас можно только по телефону.';
  const found = (x) => async () => lead({ webSearch: { at: Date.now() }, ...x });
  assert.equal((await checkBeforeSend(lead(), T, { findSite: found({}) })).ok, true);
  assert.match((await checkBeforeSend(lead(), T, { findSite: found({ contacts: { website: 'https://lokon.ru' } }) })).why, /он есть: lokon\.ru/);
  assert.equal((await checkBeforeSend(lead(), T, { findSite: found({ contacts: { website: 'https://lokon.clients.site' } }) })).ok, true, 'бесплатная страница Яндекса не свой сайт');
  assert.match((await checkBeforeSend(lead(), B, { findSite: found({ booking: { via: 'DIKIDI', url: 'https://dikidi.net/1' } }) })).why, /она есть: DIKIDI/);
  assert.equal((await checkBeforeSend(lead(), T, { findSite: async () => lead() })).kind, 'unknown');
  assert.equal((await checkBeforeSend(lead({ webSearch: { at: Date.now() } }), T, { findSite: nope })).ok, true, 'уже искали: второй раз не ходим');
  assert.equal((await checkBeforeSend(lead(), 'Сделал для вас демо-сайт', { findSite: nope })).ok, true);
  const dead = (status) => checkBeforeSend(lead({ contacts: { website: 'http://x.ru' } }), 'Ваш сайт не открывается', { recheckSite: async () => lead({ contacts: { website: 'http://x.ru' }, site: { status } }) });
  assert.deepEqual([(await dead('dead')).ok, (await dead('ok')).kind, (await dead('unknown')).kind], [true, 'dead', 'unknown']);
});

test('чужой сайт в тексте: перепроверяем до отправки', async () => {
  const T = 'Зашёл на ваш сайт stolovaya.clients.site с телефона.', web = { contacts: { website: 'https://stolovaya.clients.site' }, webSearch: { at: 1, site: 'https://stolovaya.clients.site', by: 'phone' } };
  const run = (confirmSite, t = T, l = lead(web)) => checkBeforeSend(l, t, { confirmSite, findSite: nope });
  const gone = async () => lead({ webSearch: { at: Date.now(), wrong: ['stolovaya.clients.site'] } });
  const r = await run(gone); assert.equal(r.kind, 'site'); assert.match(r.why, /чужим/);
  assert.equal((await run(async () => lead(web))).kind, 'unknown', 'не открылся: не отправляем');
  assert.equal((await run(async () => lead({ ...web, webSearch: { ...web.webSearch, rule: 2 } }))).ok, true, 'свой');
  assert.equal((await run(nope, 'Сделал для вас демо-сайт')).ok, true, 'о сайте речи нет');
  assert.equal((await run(nope, T, await gone())).kind, 'site', 'старый текст про уже убранный сайт');
  const doubt = (h) => run(nope, 'Заметил, что у вас нет сайта.', lead({ webSearch: { at: Date.now(), wrong: [h] } }));
  assert.equal((await doubt('jannadart.tilda.ws')).kind, 'unknown'); assert.equal((await doubt('a.clients.site')).ok, true);
});

// ── рассылка целиком ──
store.updateSettings({ outreach: { trial: false, watch: false, autoCheck: false, from: 0, to: 24, gapMin: 10, gapMax: 10, breakEvery: 0, logged: { tg: 1 }, daily: 90, perDay: { tg: 50 } } });
let text = () => ({ text: 'тест', variant: 'mix' }), probe = async () => 'verified', findSite = async (id) => store.patchLead(id, { webSearch: { at: Date.now() } });
const api = createOutreachApi({ json: (res, code, data) => ({ code, data }), readBody: async (r) => r.body, readyMessage: async (l, v) => text(l, v), withDemoInfo: (x) => x, checks: { probe: (h) => probe(h), findSite: (id) => findSite(id), pause: async () => {} } });
const call = (w, body = {}, method = 'POST') => api({ method, body }, {}, new URL('http://localhost/api/outreach' + w));
const st = async () => (await call('', {}, 'GET')).data.send;
let n = 0;
const add = (k = 1) => Array.from({ length: k }, () => { const id = 's' + ++n; store.addLead(lead({ id, name: 'Тест ' + id, contacts: { phones: [], telegram: 'https://t.me/fixture' + id } })); return id; });
const mail = async (ids) => {
  sent.length = 0;
  assert.equal((await call('/send/start', { ids, confirm: true, opts: { check: false, demo: false, variant: 'mix' } })).code, 200);
  for (let i = 0; i < 500 && (await st()).running; i++) await new Promise((r) => timer(r, 10));
  const s = await st(); assert.ok(!s.running, JSON.stringify(s)); return s;
};
const CLAIM = 'Заметил, что в карточке на картах нет сайта.';

test('рассылка: нашёлся сайт, сообщение не ушло, остальные получили', async () => {
  text = () => ({ text: CLAIM, variant: 'mix' });
  const [a, b] = add(2);
  findSite = async (id) => store.patchLead(id, { webSearch: { at: Date.now() }, ...(id === a ? { contacts: { ...store.getLead(id).contacts, website: 'https://lokon.ru' } } : {}) });
  const s = await mail([a, b]);
  assert.equal(sent.length, 1); assert.equal(s.sent, 1); assert.equal(s.held.length, 1);
  assert.deepEqual([s.held[0].id, s.held[0].check, s.errors.length], [a, 'site', 0]);
  const l = store.getLead(a); assert.match(l.sendCheck.why, /lokon\.ru/); assert.equal((l.touches || []).length, 0); assert.equal(l.status, 'new');
  assert.equal(store.getLead(b).status, 'sent');
  // кнопка в карточке: сначала причина, потом по решению человека уходит, и отметка снимается
  const no = await call('/send/one', { id: a, text: CLAIM });
  assert.equal(no.code, 409); assert.equal(no.data.check, 'site'); assert.equal(sent.length, 1);
  assert.equal((await call('/send/one', { id: a, text: CLAIM, skipCheck: true })).code, 200);
  assert.equal(sent.length, 2); assert.ok(!store.getLead(a).sendCheck);
});

test('рассылка: Яндекс просит капчу, уходит текст без утверждений', async () => {
  findSite = async (id) => store.getLead(id);
  text = (l, v) => (v === 'demo' ? { text: 'Сделал для вас демо-сайт', variant: 'demo' } : { text: CLAIM, variant: 'mix' });
  const [a] = add(); const s = await mail([a]);
  assert.deepEqual(sent, ['Сделал для вас демо-сайт']); assert.equal(s.held.length, 0);
  assert.equal(store.getLead(a).touches[0].variant, 'demo');
  text = () => ({ text: CLAIM, variant: 'mix' });
  const s2 = await mail(add()); assert.equal(sent.length, 0); assert.equal(s2.held[0].check, 'unknown');
});

test('рассылка: ссылка просит вход, ссылка моргнула, интернет пропал', async () => {
  text = () => ({ text: 'Вот он: ' + URL_, variant: 'demo' });
  probe = async () => 'protected';
  let s = await mail(add(2)); assert.equal(sent.length, 0); assert.equal(s.held.length, 2); assert.ok(!s.pausedReason);
  let k = 0; probe = async () => (++k <= 2 ? 'pending' : 'verified');
  s = await mail(add(2)); assert.equal(sent.length, 2, 'вторая попытка в конце очереди'); assert.equal(s.held.length, 0);
  probe = async () => 'pending';
  const ids = add(5); s = await mail(ids);
  assert.equal(sent.length, 0); assert.match(s.pausedReason, /три раза подряд/); assert.equal(s.left, 5, 'никто не потерялся');
  await call('/send/stop');
});
