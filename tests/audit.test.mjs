import test from 'node:test';
import assert from 'node:assert/strict';
import { auditPlan, auditHtml, auditMessage, contrast, siteState } from '../lib/audit.js';
import { PALETTES } from '../lib/sitegen/themes.js';

const now = new Date(2026, 11, 22, 12).getTime();
const L = (x = {}) => ({ id: 'a', name: 'Усач', kind: 'barber', source: 'yandex', city: 'Казань', address: 'Баумана, 1', hours: 'ежедневно', rating: 4.8, reviews: 151, contactsKnown: true, contacts: { phones: ['79990000000'] }, demo: { slug: 'a', config: { name: 'Усач', theme: {}, meta: {} } }, ...x });
const SITE = { phones: ['79990000000'], website: 'https://usach.example' };
const checked = (issues = [], x = {}, site = {}) => L({
  contacts: SITE,
  mobile: { status: 'meh', checkedAt: now - 3600e3, issues, viewports: [{ key: '390', shot: '/x/390.jpg' }], contacts: { tel: ['tel:+79990000000'], messengers: [], booking: true }, clicks: {}, pages: [] },
  site: { checkedAt: now - 3600e3, status: 'ok', https: true, issues: [], ...site },
  ...x,
});
const html = (l, s = {}) => auditHtml(auditPlan(l, s, { now }), {}, s);

test('хороший сайт называем хорошим и новый не навязываем', () => {
  const p = auditPlan(checked(), { priceFrom: 4990 }, { price: true, now });
  assert.equal(p.site.state, 'good');
  assert.match(p.title, /всё в порядке/);
  assert.deepEqual([p.questions, p.reasons, p.price], [[], [], '']);
  assert.match(auditMessage(p, 2), /сайт у вас в порядке/);
  assert.doesNotMatch(html(checked()), /Что мешает|Зачем сайт|настоящий сайт/);
});

test('одна заметная вещь или мелочи не делают сайт плохим', () => {
  assert.equal(siteState(checked([{ id: 'phoneText', w: 10 }, { id: 'smallTaps', w: 10 }]), now).state, 'good');
  assert.equal(siteState(checked([{ id: 'overflow', w: 14, where: ['320'] }]), now).state, 'good');
  assert.equal(siteState(checked([{ id: 'overflow', w: 22, where: ['320', '390'] }]), now).state, 'bad');
});

test('плохой сайт: проблема, чем мешает и как исправить, без кода и скорости', () => {
  const l = checked([{ id: 'notAdaptive', w: 32 }, { id: 'noBooking', w: 8 }, { id: 'jsErrors', w: 6 }, { id: 'slow', w: 14 }, { id: 'deadButtons', w: 14 }], {}, { https: false, issues: [{ w: 20, t: 'Нет HTTPS, браузер пишет «не защищено»' }, { w: 14, t: 'В подвале старый год: 2014' }] });
  const p = auditPlan(l, {}, { now });
  assert.deepEqual(p.site.issues.map((i) => i.id), ['notAdaptive', 'noBooking', 'https', 'year']);
  assert.match(p.title, /3 места/);
  assert.ok(p.site.issues.every((i) => i.t && i.why && i.fix));
  assert.ok(!p.site.good.includes('Соединение защищено'));
});

test('старую проверку и заглушку вместо сайта за проблему не выдаём', () => {
  const old = checked([{ id: 'notAdaptive', w: 32 }]);
  old.mobile.checkedAt = now - 4 * 864e5;
  const wall = checked([{ id: 'notAdaptive', w: 32 }], {}, { status: 'bad', issues: [{ w: 0, t: 'Сайт закрыт защитой от роботов, автоматически не проверить: откройте вручную' }] });
  for (const l of [old, wall]) {
    const p = auditPlan(l, {}, { now });
    assert.equal(p.site.state, 'unknown');
    assert.deepEqual(p.site.issues, []);
    assert.match(p.short.join(' '), /ничего не утверждаю/);
  }
});

test('«не открывается» только при мёртвом адресе или подтверждённой ошибке', () => {
  const dead = (d, site) => { const l = checked([{ id: 'dead', w: 100, detail: [d] }], {}, site); l.mobile.status = 'dead'; return siteState(l, now).state; };
  assert.equal(dead('net::ERR_NAME_NOT_RESOLVED'), 'dead');
  assert.equal(dead('net::ERR_HTTP_RESPONSE_CODE_FAILURE'), 'unknown');
  assert.equal(dead('net::ERR_HTTP_RESPONSE_CODE_FAILURE', { status: 'dead', issues: [{ w: 100, t: 'Сайт отвечает ошибкой 404' }] }), 'dead');
});

test('сайта нет: доводы есть; контакты не читали, об этом молчим', () => {
  const p = auditPlan(L(), {}, { now });
  assert.match(p.title, /сайта в карточке нет/);
  assert.equal(p.questions.length, 4);
  const u = auditPlan(L({ contactsKnown: false, contacts: { phones: [] } }), {}, { now });
  assert.equal(u.site.state, 'nocontacts');
  assert.doesNotMatch(JSON.stringify([u.title, u.short, u.facts]), /сайта в карточке нет|нет ссылки|"нет"/);
});

test('низкая оценка и ругань не попадают, проценты не выдумываем, разметка из данных экранируется', () => {
  const h = html(L({ rating: 3.7, name: 'А<b>', demo: null, weak: [{ id: 'phone', count: 1, quote: 'дерьмо, не дозвониться' }] }));
  assert.doesNotMatch(h, /3,7|дерьмо|А<b>|undefined|\d+\s?% (людей|клиентов|посетителей)|—/);
  assert.match(h, /дозвониться/);
});

test('цвет текста читается на белой бумаге с любой палитрой', () => {
  for (const x of PALETTES) {
    const { accent } = auditPlan(L({ demo: { slug: 'a', config: { theme: { palette: x.id } } } }), {}, { now }).theme;
    assert.ok(contrast(accent, '#ffffff') >= 4.5, x.id);
  }
});
