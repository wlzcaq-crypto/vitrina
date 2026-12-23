// Интерес на демо: визиты, «Хочу такой сайт» и дополнения. Настоящий код сборщика, Telegram и Redis имитируются.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { createRequire } from 'node:module';
import { hubFiles, withBeacon } from '../lib/hubsrc.js';
import { wantOffer, EXTRA_NAMES } from '../lib/want.js';
import { samples } from '../lib/want-demo.js';

process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-interest-'));
const store = await import('../lib/store.js');
const { snapshot } = await import('../lib/tgbot.js');
const { pullEvents } = await import('../lib/hub.js');
const SECRET = 'fixture-hub', DAY = 864e5, now = Date.now();
const hub = Object.fromEntries(hubFiles().map((f) => [f.file, f.data]));
// ── Redis ──
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length,
  INCR: (k) => { const n = Number(db.get(k) || 0) + 1; db.set(k, String(n)); return n; }, EXPIRE: () => 1,
  HGET: (k, f) => H(k).get(f) ?? null, HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size, HINCRBY: (k, f, n) => { const v = Number(H(k).get(f) || 0) + n; H(k).set(f, String(v)); return v; },
  RPUSH: (k, ...v) => L(k).push(...v), LPUSH: (k, ...v) => L(k).unshift(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; }, EVAL: () => 0,
};
const run = (cs) => cs.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return REDIS[c](...a); });
// ── Telegram и сборщик ──
const calls = [];
let base = '', failUrl = false;
const mods = {};
function load(file) {
  if (mods[file]) return mods[file].exports;
  const m = (mods[file] = { exports: {} });
  const req = (n) => (n.startsWith('.') ? load(path.posix.join(path.posix.dirname(file), n)) : createRequire(import.meta.url)(n));
  vm.runInNewContext(hub[file], { module: m, require: req, process: { env: { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg' } }, Buffer, URL, fetch, console: { error: (...a) => errors.push(a.join(' ')) } });
  return m.exports;
}
const errors = [];
const srv = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) return load(p.slice(1) + '.js')(req, res);
  let s = ''; for await (const c of req) s += c;
  const v = JSON.parse(s || '{}'), out = (j) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP' && !L('upd').length) await new Promise((r) => setTimeout(r, 300)); return out(run(v).map((result) => ({ result }))); }
  const m = p.split('/').pop(); calls.push({ m, v });
  if (m === 'sendMessage' || m === 'editMessageText') {
    if (v.text.length > 9000) return out({ ok: false, error_code: 400, description: 'too long' });
    for (const b of (v.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.copy_text || Buffer.byteLength(b.callback_data) <= 64, JSON.stringify(b));
  }
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : { message_id: calls.length } });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;

after(() => { srv.closeAllConnections(); srv.close(); });

const mk = (id, o = {}) => ({ id, name: 'Кафе ' + id, kind: 'cafe', status: 'sent', source: 'manual', city: 'Казань', contacts: { phones: ['79991112233'] }, touches: [{ at: now - DAY, variant: 'demo', ch: 'wa' }], goods: [], notes: '', createdAt: now, updatedAt: now, demo: { slug: 's-' + id, publishedUrl: 'https://' + id + '.vercel.app', publishedAt: now - DAY, config: {} }, ...o });
const leads = [mk('wrote'), mk('fresh', { status: 'demo', touches: [] }), mk('sold', { status: 'deal' }), mk('no', { status: 'rejected' }), mk('press')];
for (const l of leads) store.addLead(l);
store.updateSettings({ hubUrl: base, hubSecret: SECRET, tgToken: 'fixture', tgOwner: '42' });
const s0 = store.settings();
H('cfg').set('tgToken', 'fixture'); H('cfg').set('tgChat', '42');
for (const l of leads) { H('sites').set(l.demo.slug, l.name); const x = snapshot(store.getLead(l.id), s0, now, true); H('li').set(l.id, JSON.stringify(x.li)); H('lc').set(l.id, JSON.stringify(x.lc)); }
db.set('sold', '["s-sold"]');
async function ev(o) { calls.length = 0; const r = await fetch(base + '/api/e', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(o) }); const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j)); return { j, m: calls.at(-1) }; }
const kb = (v) => v.reply_markup.inline_keyboard.flat();

test('Первые открытия молчат, а живой просмотр после нашего сообщения приходит с первого раза', async () => {
  assert.equal((await ev({ s: 's-wrote', v: 'bot1', t: 'open' })).m, undefined);
  assert.equal((await ev({ s: 's-wrote', v: 'anna', t: 'open' })).m, undefined);
  const { m } = await ev({ s: 's-wrote', v: 'anna', t: 'view', k: 'a', d: 20, on: 1, p: { services: 12, top: 5 } });
  assert.equal(m.m, 'sendMessage'); assert.match(m.v.text, /Сейчас на демо: «Кафе wrote»/); assert.match(m.v.text, /уже 20 сек/); assert.match(m.v.text, /Смотрят: услуги и цены/);
  assert.match(m.v.text, /<code>Здравствуйте! Услуги и цены на демо стоят для примера/); assert.ok(kb(m.v).some((b) => /wa\.me\/79991112233\?text=/.test(b.url || '')));
  assert.ok(!/видел|заметил|открывали/i.test(m.v.text.match(/<code>(.*?)<\/code>/s)[1]), 'клиенту не пишем, что следим');
});
test('Второе сообщение за визит не шлём, обновляем первое; перезагрузка страницы складывает время', async () => {
  let { m } = await ev({ s: 's-wrote', v: 'anna', t: 'view', k: 'a', d: 70, on: 0, p: { services: 40, booking: 20 } });
  assert.equal(m.m, 'editMessageText'); assert.match(m.v.text, /Заходили на демо/); assert.match(m.v.text, /пробыли 1 мин 10 сек/);
  ({ m } = await ev({ s: 's-wrote', v: 'anna', t: 'view', k: 'b', d: 30, on: 0, p: { price: 1, contacts: 9 } }));
  assert.match(m.v.text, /1 мин 40 сек/); assert.match(m.v.text, /Смотрели: цена и срок сайта, услуги/); assert.match(m.v.text, /вопросы по цене и срокам/);
});
test('Вернулся позже: новое сообщение с номером захода', async () => {
  db.delete('vis:s-wrote:anna');
  const o = await ev({ s: 's-wrote', v: 'anna', t: 'open' }); assert.ok(o.j.dup); assert.equal(o.m, undefined);
  const { m } = await ev({ s: 's-wrote', v: 'anna', t: 'view', k: 'c', d: 20, on: 1, p: { gallery: 9 } });
  assert.equal(m.m, 'sendMessage'); assert.match(m.v.text, /заход № 2/);
});
test('Не писали: молчим до четвёртого открытия, потом предупреждаем; продано и отключено: молчим', async () => {
  assert.equal((await ev({ s: 's-fresh', v: 'me', t: 'view', k: 'a', d: 40, on: 1, p: {} })).m, undefined);
  for (const v of ['1', '2', '3']) assert.equal((await ev({ s: 's-fresh', v, t: 'open' })).m, undefined);
  assert.match((await ev({ s: 's-fresh', v: '4', t: 'open' })).m.v.text, /ещё не писали/);
  for (const v of ['1', '2', '3', '4', '5']) assert.equal((await ev({ s: 's-sold', v, t: 'open' })).m, undefined);
  assert.equal((await ev({ s: 's-sold', v: '1', t: 'view', k: 'a', d: 90, on: 1, p: {} })).m, undefined);
  db.set('botcfg', '{"noopens":1,"noinq":1}');
  assert.equal((await ev({ s: 's-no', v: 'q', t: 'view', k: 'a', d: 90, on: 1, p: {} })).m, undefined);
  db.delete('botcfg');
  assert.match((await ev({ s: 's-no', v: 'q', t: 'view', k: 'a', d: 95, on: 1, p: {} })).m.v.text, /Сайт для вас я пока не убираю/);
  assert.equal((await ev({ s: 's-no', v: 'z', t: 'view', k: 'a', d: 8, on: 0, p: {} })).m, undefined, 'короткий визит');
});
test('«Хочу такой сайт»: заявка один раз, лишние дополнения отброшены', async () => {
  const { m } = await ev({ s: 's-press', v: 'own', t: 'want', ch: 'call', x: ['ai', 'maps', 'constructor', '<b>'], y: 'Премиум <x>' });
  assert.match(m.v.text, /Хотят такой сайт: «Кафе press»/); assert.match(m.v.text, /просит позвонить\. Дополнительно: ИИ-консультант, Оформление карточек на картах\. Вид сайта: Премиум &lt;x&gt;/);
  const again = await ev({ s: 's-press', v: 'own', t: 'want', ch: 'msg' }); assert.ok(again.j.ok); assert.equal(again.m, undefined);
  const live = async (s) => (await (await fetch(base + '/api/e?s=' + s)).json()).want;
  assert.equal(await live('s-press'), true); assert.equal(await live('s-sold'), false); assert.equal(await live('чужой'), false);
});
test('Правки клиента: одно сообщение, дальше дополняется; мусор отброшен; продано и отключено молчат', async () => {
  const e = [['services.0.price', '1 800 ₽', '2 000 ₽'], ['tagline', 'Кофе у дома', 'Кофе & <b>булки</b>'], ['__proto__', 'a', 'b'], ['theme.palette', 'a', 'b']];
  let { m } = await ev({ s: 's-wrote', v: 'anna', t: 'edit', e: e.slice(0, 1), c: '', ph: 0 });
  assert.equal(m.m, 'sendMessage'); assert.match(m.v.text, /Прямо сейчас меняет сайт: «Кафе wrote»/); assert.match(m.v.text, /<b>Цена<\/b>: 1 800 ₽ → <b>2 000 ₽<\/b>/);
  assert.equal((await ev({ s: 's-wrote', v: 'anna', t: 'edit', e: e.slice(0, 1), c: '', ph: 0 })).m, undefined, 'повтор без изменений');
  ({ m } = await ev({ s: 's-wrote', v: 'anna', t: 'edit', e, c: 'c_ink', ph: 1, end: 1 }));
  assert.equal(m.m, 'editMessageText'); assert.match(m.v.text, /Менял сайт под себя/); assert.match(m.v.text, /правок: 4/); assert.match(m.v.text, /Кофе &amp; &lt;b&gt;булки/);
  assert.match(m.v.text, /Поменял цвета/); assert.match(m.v.text, /Примерил свои фото: 1/); assert.ok(!/proto|palette/.test(m.v.text));
  assert.ok(kb(m.v).some((b) => /wa\.me\/79991112233/.test(b.url || '')));
  assert.equal((await ev({ s: 's-sold', v: 'q', t: 'edit', e, c: '', ph: 0 })).m, undefined);
  db.set('botcfg', '{"noinq":1}'); assert.equal((await ev({ s: 's-no', v: 'q', t: 'edit', e, c: '', ph: 0 })).m, undefined); db.delete('botcfg');
});
test('Программа забирает визиты и заявку: статус, время просмотра, без повторов', async () => {
  const r = await pullEvents();
  const w = store.getLead('wrote'), p = store.getLead('press'), f = store.getLead('fresh');
  assert.equal(w.demo.visits.length, 2); assert.equal(w.demo.visits[0].d, 100); assert.ok(w.demo.clientOpenAt);
  assert.equal(p.status, 'replied'); assert.equal(p.inquiries[0].want, 'call'); assert.equal(p.seenInquiry, false);
  assert.equal(w.demo.edits.length, 1); assert.equal(w.demo.edits[0].e.length, 2); assert.equal(w.demo.edits[0].e[0][3], 'Цена'); assert.ok(w.demo.edits[0].cn); assert.equal(r.news.filter((x) => x.t === 'edit' && x.id === 'wrote').length, 1);
  assert.ok(!f.demo.clientOpenAt, 'без нашего сообщения это не клиент');
  assert.equal(r.news.filter((x) => x.t === 'want').length, 1); assert.equal((await pullEvents()).events, 0);
});
test('Цена и срок: как в сделке и прайсе; продано или выключено: кнопки нет', () => {
  const s = { ...s0, priceFrom: 4990, devDays: 7, senderContact: '@timur_web, +7 999 123-45-67', senderName: 'Тимур' };
  const barber = wantOffer({ status: 'sent' }, s, { kind: 'barber', name: 'Бритва', address: 'Ленина 1', services: [{ name: 'Стрижка', price: 1800 }] });
  assert.match(barber.p, /^от 4\s990/); assert.equal(barber.d, 'до 7 рабочих дней'); assert.deepEqual(barber.x.map((x) => x.id), ['ai', 'book', 'maps', 'stat']);
  assert.deepEqual(barber.c.map((x) => x[1]), ['https://t.me/timur_web', 'tel:+79991234567']); assert.match(barber.q[0][1], /Стрижка: 1\s800/);
  const cafe = wantOffer({ status: 'sent' }, s, { kind: 'cafe', name: 'К' }); assert.match(cafe.p, /7\s990/); assert.ok(!cafe.x.some((x) => x.id === 'cart'));
  assert.match(wantOffer({ status: 'replied', deal: { price: 12000, days: 1 } }, s, { kind: 'auto', name: 'К' }).p, /^12\s000/);
  assert.equal(wantOffer({ status: 'deal' }, s, { name: 'К' }), null); assert.equal(wantOffer({ status: 'sent' }, { ...s, wantButton: false }, { name: 'К' }), null);
});
test('Название с тегами и знаком $ не ломает страницу', () => {
  const o = wantOffer({ status: 'sent' }, s0, { kind: 'barber', name: "</script><b>$& $'" });
  const h = withBeacon('<html><body><p>1</p></body></html>', base, 'x', o);
  assert.equal(h.match(/<\/script>/g).length, 2); assert.ok(h.endsWith('</body></html>'));
  for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
});
test('Дополнение показывается на самом демо: данные заведения, образец помечен, код живёт без внешних ссылок', () => {
  const s = { ...s0, priceFrom: 4990 };
  const o = wantOffer({ status: 'sent' }, s, { kind: 'barber', name: 'Бритва', city: 'Казань', address: 'Ленина 1', rating: 4.9, services: [{ name: 'Стрижка', price: 1800 }, { name: 'Уход', price: '' }, { name: 'Борода', price: 'от 1 200 ₽' }] });
  assert.equal(o.g.s[0][0], 'Стрижка'); assert.equal(o.g.s[0][2], 1800); assert.equal(o.g.s[1][1], ''); assert.equal(o.g.s[2][2], 1200); assert.ok(!/\d \d/.test(o.g.s[2][1]), 'цена не рвётся'); assert.equal(o.g.a, 'Казань, Ленина 1'); assert.equal(o.g.r, 4.9);
  // каждое дополнение из прайса умеет показаться, и на каждом написано, что это пример
  const src = samples.toString();
  for (const id of Object.keys(EXTRA_NAMES)) assert.match(src, new RegExp('\\n    ' + id + ': function'), id);
  assert.match(src, /Пример дополнения/); assert.match(src, /Пример с готовыми ответами/); assert.match(src, /Цифры придуманы для примера/);
  assert.ok(!/fetch\(|hub\.ask|sendBeacon/.test(src), 'образец ничего не отправляет');
  const free = vm.runInNewContext('(' + src + ')', { document: {}, addEventListener() {} })({ x: [], q: [], g: o.g }, { note() {} }, () => {}, () => {});
  assert.deepEqual(Object.keys(free), ['show', 'hide', 'draw']);
});
test('В боте видно, какие примеры смотрели, даже если разделов на сайте много', async () => {
  const p = { top: 5, services: 5, gallery: 5, about: 5, features: 5, steps: 5, rating: 5, booking: 5, contacts: 5, price: 1, more: 1, ai: 1, exai: 1, exmaps: 1, exstat: 1, exbook: 1 };
  db.delete('vis:s-wrote:anna');
  const { m } = await ev({ s: 's-wrote', v: 'ex', t: 'open' }).then(() => ev({ s: 's-wrote', v: 'ex', t: 'view', k: 'z', d: 40, on: 1, p }));
  assert.match(m.v.text, /Смотрят: /); assert.ok(H('sites'));
  const only = await ev({ s: 's-no', v: 'ex2', t: 'view', k: 'z', d: 95, on: 1, p: { exbook: 1, services: 40 } });
  assert.match(only.m.v.text, /Смотрят: пример онлайн-записи, услуги/);
});
