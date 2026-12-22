import test from 'node:test';
import assert from 'node:assert/strict';
import { canVisit, flyerOut, mapRoutes, meters, parseStreet, routeOrder, streetsOf, walk } from '../public/js/raid-rules.js';
import { expireInfo } from '../lib/demo-expire.js';
import { createRaid, flyerLink } from '../lib/raid.js';
import { flyerPlan, flyersHtml, flyerUntil, routeHtml } from '../lib/flyers.js';
import { qrMatrix } from '../lib/qr.js';

const DAY = 864e5, now = Date.now();
const key = (a, c) => parseStreet(a, c)?.key, house = (a) => parseStreet(a)?.house;

test('одна улица при любой записи адреса', () => {
  for (const a of ['ул. Баумана, 36/9', 'Баумана, 36/9', 'улица Баумана, д. 36/9, этаж 1', 'Россия, Казань, ул.Баумана, 36/9', 'Баумана 36/9', '420111, Республика Татарстан, Казань, улица Баумана, 36/9'])
    assert.deepEqual([key(a, 'Казань'), house(a)], ['баумана|улица', '36/9'], a);
  assert.equal(key('Победы проспект, 5'), key('просп. Победы, 100к2'));
  assert.equal(key('Королёва, 1'), key('ул. Королева, 1'));
});
test('разные улицы не слипаются, номера в названии не дом', () => {
  assert.notEqual(key('проспект Ленина, 5'), key('улица Ленина, 5'));
  assert.deepEqual([key('ул. 8 Марта, 12А'), house('ул. 8 Марта, 12А')], ['8 марта|улица', '12А']);
  assert.equal(house('Тверская ул., 7 стр. 2'), '7 стр. 2');
  assert.equal(key('5-я линия, 3'), '5-я|линия');
  for (const a of ['', 'ТЦ Мега, 2 этаж', 'Казань']) assert.equal(parseStreet(a, 'Казань'), null, a);
});

const L = (id, x = {}) => ({ id, name: 'Заведение ' + id, city: 'Казань', status: 'new', source: 'yandex', contacts: { phones: ['79990000000'] }, address: `ул. Баумана, ${id}`, point: { lat: 55.79, lon: 49.1 + Number(id) / 1000 }, ...x });
test('список улиц: города отдельно, отказы, клиенты и чёрный список не попадают', () => {
  const s = streetsOf([L('1'), L('2', { address: 'Баумана, 2' }), L('3', { city: 'Уфа' }), L('4', { status: 'rejected' }), L('5', { blocked: true }), L('6', { status: 'deal' })]);
  assert.deepEqual(s.map((x) => [x.city, x.ids]), [['Казань', ['1', '2']], ['Уфа', ['3']]]);
  assert.equal(canVisit(L('7', { source: 'demo' })), false);
});
test('маршрут без петель, с меньшего дома, без точки в конец', () => {
  const r = routeOrder([L('5'), L('1'), L('9', { point: null }), L('3'), L('4'), L('2')]);
  assert.deepEqual(r.map((l) => l.id), ['1', '2', '3', '4', '5', '9']);
  assert.ok(Math.abs(meters(r[0].point, r[4].point) - 250) < 5);
  assert.deepEqual(walk(r), { m: 350, min: 4 });
  assert.deepEqual(routeOrder([]), []);
});
test('пешие маршруты до 10 точек, следующий с последней точки', () => {
  const m = mapRoutes(Array.from({ length: 12 }, (_, i) => L(String(i + 1))));
  assert.deepEqual(m.map((x) => [x.from, x.to]), [[1, 10], [10, 12]]);
  assert.match(m[0].url, /rtext=55\.79000,49\.10100~.*&rtt=pd$/);
});

const demo = { slug: 'a-1', publishedUrl: 'https://vitrina-a-1.vercel.app', project: 'prj_1', publishedAt: now - 40 * DAY };
test('демо с листовкой держим до напечатанной даты', () => {
  const S = { demoExpireDays: 3, followupMax: 0 }, until = flyerUntil(now);
  const l = L('1', { status: 'sent', touches: [{ at: now - 10 * DAY }], demo });
  assert.ok(expireInfo(l, S).due < now);
  assert.equal(expireInfo({ ...l, flyer: { at: now, until } }, S).due, until);
  assert.equal(expireInfo({ ...l, status: 'rejected', statusAt: now - 9 * DAY, flyer: { at: now, until } }, S).due, until);
  // отказали уже с листовкой на руках: обычный срок
  assert.ok(expireInfo({ ...l, status: 'rejected', statusAt: now, flyer: { at: now - DAY, until } }, S).due < until);
  assert.ok(flyerOut({ flyer: { until } }) && !flyerOut({}) && until - now > 29 * DAY);
});
test('код только на открытую ссылку', async () => {
  const v = (over, token = 't') => flyerLink({ ...demo, ...over.demo }, token, { find: over.find, probe: over.probe });
  assert.deepEqual(await v({ find: async () => ({ url: 'https://x.vercel.app', verified: false }) }), { url: 'https://x.vercel.app' });
  for (const r of [null, { url: '', open: true }]) assert.match((await v({ find: async () => r })).why, /опубликуйте заново/);
  const down = async () => { throw new Error('нет сети'); };
  assert.deepEqual(await v({ find: down, probe: async () => 'verified' }), { url: demo.publishedUrl });
  for (const st of ['pending', 'protected']) assert.ok((await v({ find: down, probe: async () => st })).why);
  assert.match((await v({ demo: { publishedUrl: '', takenDown: { at: 1 } } })).why, /снято/);
});

function rig(over = {}) {
  const db = { 1: L('1', { demo }), 2: L('2', { demo: { ...demo, slug: 'b' } }), 3: L('3') }, html = {};
  const r = createRaid({ store: { getLead: (id) => db[id], save() {}, settings: () => ({ senderName: 'Тимур', senderContact: '@t' }) }, fonts: () => '', shot: async () => 'data:,', link: async (d) => (d?.slug === 'a-1' ? { url: d.publishedUrl } : { why: 'нет' }), pdf: async (h, n) => { html[n] = h; return n; }, ...over });
  return { db, html, async go(o) { r.start(['1', '2', '3'], { color: true, per: 2, title: 'Т', ...o }); while (r.view().running) await new Promise((s) => setTimeout(s, 1)); return r.view(); } };
}
test('листовка только у проверенных, остальные с причиной и без удержания', async () => {
  const r = rig(), v = await r.go();
  assert.equal(v.error, '');
  assert.deepEqual([v.result.count, v.result.ids, v.result.skipped.map((x) => x.id)], [1, ['1'], ['2', '3']]);
  assert.ok(flyerOut(r.db[1]));
  assert.ok(!r.db[2].flyer && !r.db[3].flyer);
  assert.equal(r.html['raid-flyers'].match(/<article/g).length, 1);
  assert.equal(r.html['raid-route'].match(/без листовки/g).length, 2);
});
test('PDF не собрался: демо не держим', async () => {
  const r = rig({ pdf: async () => { throw new Error('браузер'); } }), v = await r.go();
  assert.equal(v.error, 'браузер');
  assert.ok(!r.db[1].flyer);
});
test('листовка: чужой текст экранирован, чёрно-белая без цвета', () => {
  const plan = flyerPlan(L('1', { name: '<b>Усач</b>', demo }), { url: demo.publishedUrl, until: flyerUntil() });
  const h = (color) => flyersHtml([{ plan, shot: 'data:,' }], { senderContact: '@t' }, { color });
  assert.match(h(true), /&lt;b&gt;Усач/);
  assert.match(h(true), /background:var\(--band\)/);
  assert.doesNotMatch(h(false), /background:var\(--band\)|color:var\(--acc\)/);
  assert.match(h(false), /grayscale\(1\)/);
  assert.match(flyerPlan(L('1', { contacts: { website: 'https://a.ru' }, site: { status: 'ok' } }), { url: demo.publishedUrl, until: now }).title, /нового сайта/);
  assert.match(routeHtml([L('1')]), /\+7 999 000-00-00/);
});
test('QR: размер и три угловых квадрата', () => {
  const m = qrMatrix(demo.publishedUrl), n = m.length;
  assert.equal((n - 17) % 4, 0);
  for (const [y, x] of [[0, 0], [0, n - 7], [n - 7, 0]]) assert.ok(m[y].slice(x, x + 7).every(Boolean) && m[y + 3][x + 3] && !m[y + 1][x + 1]);
});
