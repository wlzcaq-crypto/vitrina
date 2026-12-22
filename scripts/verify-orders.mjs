// Заказ после «да» и обслуживание. node --test scripts/verify-orders.mjs
// Временная база, без интернета и без отправки сообщений. PDF делает браузер, если он найден.
import { closeTestEdge } from './close-test-edge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { orderState, careInfo, orderTodos, addMonths, addWorkdays, defaultItems, stepMessage, careMessage, DAY } from '../public/js/order-math.js';
import { supportInfo } from '../public/js/deal-math.js';
import { buildToday } from '../public/js/today-rules.js';
import { createCare, probe } from '../lib/care.js';
import { cleanCare, cleanOrder, cleanClient } from '../lib/order.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const day = (t) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };

test('месяцы и рабочие дни', () => {
  assert.equal(day(addMonths(at(2027, 1, 31), 1)), '2027-2-28');
  assert.equal(day(addMonths(at(2026, 12, 31), 2)), '2027-2-28');
  assert.equal(day(addWorkdays(at(2026, 12, 18), 1)), '2026-12-21'); // пятница → понедельник
  assert.equal(day(addWorkdays(at(2026, 12, 30), 2)), '2027-1-11'); // 31 декабря, потом каникулы до 8-го и выходные
});

test('шаги заказа считаются по оплатам и отметкам', () => {
  const t = at(2026, 12, 21);
  const deal = { price: 10000, prepay: 50, days: 7, payments: [], order: { startedAt: t, items: defaultItems() } };
  const lead = { id: 'a', deal };
  const cur = (now = t) => orderState(lead, {}, now).current?.id;
  assert.equal(cur(), 'docs');
  deal.order.docsAt = t; assert.equal(cur(), 'signed');
  deal.order.signedAt = t; assert.equal(cur(), 'prepay');
  deal.payments.push({ at: t, amount: 3000, kind: 'prepay' }); assert.equal(cur(), 'prepay');
  assert.match(orderState(lead, {}, t).todo, /2\s000/);
  assert.equal(orderState(lead, {}, t + 3 * DAY).nudge, true);
  deal.payments.push({ at: t + DAY, amount: 2000, kind: 'prepay' }); assert.equal(cur(), 'materials');
  deal.order.items.forEach((x, i) => Object.assign(x, { state: i ? 'got' : 'skip', at: t + 2 * DAY }));
  const st = orderState(lead, {}, t + 2 * DAY);
  assert.equal(st.current.id, 'shown');
  assert.equal(day(st.startAt), '2026-12-23');
  assert.equal(day(st.deadline), '2027-1-11');
  assert.equal(orderState(lead, {}, at(2027, 1, 13)).late, true);
  deal.order.shownAt = deal.order.acceptedAt = t + 3 * DAY; assert.equal(cur(), 'final');
  deal.payments.push({ at: t, amount: 490, kind: 'support' }); assert.equal(cur(), 'final'); // обслуживание не закрывает остаток
  deal.payments.push({ at: t, amount: 5000, kind: 'final' }); assert.equal(cur(), 'handed');
  deal.order.handedAt = t + 4 * DAY;
  assert.equal(orderState(lead, {}, t).done, true);
  assert.deepEqual(orderTodos(lead, {}, t), []);
});

test('предоплата 0% и 100%, нулевая цена', () => {
  const mk = (d) => orderState({ deal: { payments: [], order: { startedAt: 1, items: [] }, ...d } }, {});
  assert.ok(!mk({ price: 100, prepay: 0 }).steps.some((x) => x.id === 'prepay'));
  assert.ok(!mk({ price: 100, prepay: 100 }).steps.some((x) => x.id === 'final'));
  assert.ok(mk({ price: 0, prepay: 50 }).steps.filter((x) => ['prepay', 'final'].includes(x.id)).every((x) => !x.done));
});

test('на каждом шаге есть текст клиенту без пропусков', () => {
  const t = Date.now();
  for (const pct of [0, 50, 100]) {
    const lead = { deal: { price: 9000, prepay: pct, days: 1, payments: [], order: { startedAt: t, items: defaultItems() } } };
    for (let i = 0; i < 12; i++) {
      const st = orderState(lead, {});
      if (!st.current) break;
      const m = stepMessage(lead, { bizBank: 'СБП' }, 'https://a.ru');
      assert.ok(m.length > 40 && !/undefined|NaN|null/.test(m), m);
      if (st.current.key) lead.deal.order[st.current.key] = t;
      else lead.deal.payments.push({ at: t, amount: st.current.sum, kind: 'final' });
    }
    assert.equal(orderState(lead, {}).done, true);
  }
});

test('обслуживание: оплата двигает срок, смена даты и снятие работают', () => {
  const t = at(2026, 12, 31);
  const deal = { support: 490, care: { on: true, from: t, since: t, url: 'https://a.ru/' }, payments: [{ at: t - 90 * DAY, amount: 490, kind: 'support' }] };
  assert.equal(careInfo(deal, t).state, 'today'); // старая оплата не считается
  deal.payments.push({ at: t + 1, amount: 490, kind: 'support', months: 1 });
  assert.equal(day(careInfo(deal, t).next), '2027-1-31');
  deal.payments.push({ at: t + 2, amount: 490, kind: 'support', months: 1 });
  assert.equal(day(careInfo(deal, t).next), '2027-2-28');
  deal.support = 990; // цена поменялась, оплаченные месяцы остались
  assert.equal(day(careInfo(deal, t).next), '2027-2-28');
  assert.equal(careInfo(deal, at(2027, 2, 25)).state, 'soon');
  assert.equal(careInfo(deal, at(2027, 3, 2)).days, -2);
  assert.equal(supportInfo(deal, at(2027, 3, 2)).overdue, true);
  assert.match(careMessage({ deal }, {}, at(2027, 3, 2)), /Напоминаю/);
  deal.care.on = false;
  assert.equal(careInfo(deal, t), null);
  assert.equal(supportInfo(deal, at(2027, 5, 2)), null);
});

test('экран «Сегодня»: заказ не путается с ответом, оплаты и поломки видны', () => {
  const now = at(2026, 12, 21), base = { name: 'x', touches: [{ at: now - 9 * DAY }], contacts: {} };
  const order = { startedAt: now - DAY, docsAt: now - DAY, items: defaultItems() };
  const a = { ...base, id: 'a', status: 'replied', statusAt: now - DAY, deal: { price: 100, order } };
  let t = buildToday([a], {}, now);
  assert.equal(t.urgent, 0); // клиент думает второй день, рано
  t = buildToday([a], {}, now + 3 * DAY);
  assert.deepEqual([t.order.length, t.reply.length], [1, 0]);
  t = buildToday([{ ...a, reply: { at: now, text: 'привет' } }], {}, now + 60e3);
  assert.equal(t.reply.length, 1); // написал уже после начала заказа
  const care = { on: true, from: now, since: 1, url: 'https://a.ru/' };
  const b = { ...base, id: 'b', status: 'deal', deal: { support: 490, care }, uptime: { url: care.url, ok: false, since: now, error: 'e' } };
  assert.deepEqual(buildToday([b], {}, now).order.map((x) => x.rule), ['down', 'care']);
});

test('чистка полей', () => {
  assert.equal(cleanCare({ on: 1, url: 'site.ru' }).url, 'https://site.ru/');
  assert.equal(cleanCare({ on: 1, url: 'javascript:alert(1)' }).url.startsWith('javascript'), false);
  assert.equal(cleanOrder({ startedAt: 5, site: 'klient.ru' }).site, 'https://klient.ru/');
  assert.equal(cleanOrder({ items: [] }), null);
  assert.equal(cleanOrder({ startedAt: 5, items: [{ id: 'a', label: 'x', state: 'zzz' }, { id: 'a', label: 'y' }] }).items.length, 1);
  assert.equal(cleanClient({ name: ' ' }), null);
});

test('проверка сайтов: одна тревога, одно «снова работает», без интернета молчим', async () => {
  const alive = setInterval(() => {}, 50);
  try {
    const lead = { id: 'a', name: 'Тест', deal: { support: 490, care: { on: true, from: Date.now(), since: 1, url: 'https://client.test/' } } };
    const store = { getLead: (id) => (id === 'a' ? lead : null), allLeads: () => [lead], save() {} };
    let site = 'ok', net = true, hears = true;
    const said = [];
    const fetchFn = async (u) => {
      if (!net) throw Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } });
      if (!String(u).includes('client.test')) return { status: 204 };
      if (site === 'dns') throw Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } });
      return { status: { ok: 200, bad: 500, bot: 403 }[site] };
    };
    const care = createCare({ store, fetchFn, retryMs: 0, notify: async (k) => hears && (said.push(k), true) });
    await care.check('a'); assert.equal(lead.uptime.ok, true); assert.deepEqual(said, []);
    net = false; assert.deepEqual(await care.check('a'), { offline: true }); assert.equal(lead.uptime.ok, true);
    net = true; site = 'bad'; hears = false; await care.check('a'); assert.equal(lead.uptime.ok, false); assert.deepEqual(said, []);
    hears = true; await care.check('a'); await care.check('a'); assert.deepEqual(said, ['down']); // бот не был на связи: скажет потом
    site = 'dns'; await care.check('a'); assert.match(lead.uptime.error, /домен/);
    site = 'ok'; await care.check('a'); await care.check('a'); assert.deepEqual(said, ['down', 'up']);
    site = 'bot'; assert.equal((await probe('https://client.test/', fetchFn)).ok, true);
    const noon = new Date().setHours(12, 0, 0, 0);
    assert.equal(await care.remindPay(noon), 1);
    assert.equal(await care.remindPay(noon), 0); // второй раз за тот же месяц не пишет
    assert.equal(await care.remindPay(new Date().setHours(3, 0, 0, 0)), 0);
  } finally { clearInterval(alive); }
});

test('сервер: одна кнопка собирает документы и не плодит номера', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-orders-'));
  const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port; await new Promise((r) => s.close(r));
  const base = `http://127.0.0.1:${port}`;
  const app = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_OFFLINE: '1', VITRINA_NO_UPDATES: '1', VITRINA_APP_DIR: root, VITRINA_DATA_DIR: path.join(dir, 'data') } });
  const call = async (p, body, method = body ? 'POST' : 'GET') => {
    const r = await fetch(base + p, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
    return { status: r.status, body: await r.json() };
  };
  try {
    for (let i = 0; ; i++) { try { await call('/api/state'); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 80)); } }
    const { body: made } = await call('/api/leads', { name: 'Барбер: "Лев" / тест', city: 'Москва', address: 'Тестовая, 1', kind: 'beauty', contacts: {} });
    const id = made.id || made.lead.id;
    await call(`/api/leads/${id}`, { deal: { price: 10000, prepay: 50, client: { name: 'ИП <b>Львов</b>', inn: '7700000000' } } }, 'PATCH');
    const [one, two] = await Promise.all([call(`/api/leads/${id}/order`, {}), call(`/api/leads/${id}/order`, {})]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    const first = (one.status === 200 ? one : two).body;
    assert.equal(first.lead.status, 'replied');
    assert.equal(first.lead.deal.invoices.length, 1);
    assert.equal(first.lead.deal.invoices[0].amount, 5000);
    assert.equal(first.folder, true);
    const again = (await call(`/api/leads/${id}/order`, {})).body.lead.deal;
    assert.equal(again.contractNo, first.lead.deal.contractNo);
    assert.equal(again.invoices.length, 1);
    const orders = path.join(dir, 'data', 'orders');
    const files = fs.readdirSync(path.join(orders, fs.readdirSync(orders)[0]));
    assert.equal(files.length, 3, files.join(', '));
    const inv = await (await fetch(`${base}/demo/_docs/invoice-${id}-${again.invoices[0].no}.html`)).text();
    assert.ok(inv.includes('ИП &lt;b&gt;Львов') && inv.includes('7700000000'));
    // старый вызов без новых полей ничего не стирает
    const kept = (await call(`/api/leads/${id}`, { deal: { price: 12000 } }, 'PATCH')).body.deal;
    assert.ok(kept.order && kept.client && kept.invoices.length === 1 && kept.contractNo);
    // другая сумма: новый счёт
    assert.equal((await call(`/api/leads/${id}/order`, {})).body.lead.deal.invoices.length, 2);
    assert.equal((await call(`/api/leads/${id}/care`, {})).status, 400);
    await call(`/api/leads/${id}`, null, 'DELETE');
    assert.deepEqual(fs.readdirSync(orders), []);
  } finally { app.kill(); closeTestEdge(dir); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(dir, { recursive: true, force: true }); }
});
