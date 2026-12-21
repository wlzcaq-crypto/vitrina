import test from 'node:test';
import assert from 'node:assert/strict';
import { promoPlan, promoProblem, promoLines, promoMessage, needsCheck } from '../lib/promo.js';

const now = new Date(2026, 11, 22, 12).getTime();
const L = (x = {}) => ({ id: 'a', name: 'Усач', kind: 'barber', source: 'yandex', city: 'Казань', address: 'Баумана, 1', rating: 4.8, reviews: 151, contactsKnown: true, contacts: { phones: ['79990000000'] }, demo: { slug: 'a', config: { name: 'Усач', theme: {}, meta: { goodsFromMaps: true } } }, ...x });
const SITE = { phones: ['79990000000'], website: 'https://usach.example' };
const checked = (issues, x = {}) => L({ contacts: SITE, mobile: { status: 'bad', checkedAt: now - 3600e3, issues, viewports: [{ key: '390', shot: '/demo/_checks/a/390.jpg' }] }, ...x });
const all = (p) => JSON.stringify([p.intro, p.found, p.problem, p.site, p.lines]);

test('без проблемы ничего не придумываем', () => {
  assert.equal(promoProblem(L(), now), null);
  assert.equal(promoPlan(L(), {}, { now }).problem, null);
  assert.equal(promoProblem(checked([]), now), null);
});

test('сайта нет: говорим, только если контакты прочитаны', () => {
  assert.match(promoPlan(L(), {}, { now }).found.title, /сайта в карточке нет/);
  const p = promoPlan(L({ contactsKnown: false, contacts: { phones: [] } }), {}, { now });
  assert.doesNotMatch(all(p), /сайта в карточке нет|"нет"|Поэтому/);
});

test('проблемы сайта: видимые владельцу, не больше двух, по важности', () => {
  const p = promoProblem(checked([{ id: 'jsErrors', w: 6 }, { id: 'slow', w: 14 }, { id: 'phoneText', w: 10 }, { id: 'notAdaptive', w: 32 }, { id: 'noBooking', w: 8 }]), now);
  assert.equal(p.type, 'site');
  assert.equal(p.lines.length, 2);
  assert.match(p.lines[0], /Нет версии для телефона/);
  assert.match(p.lines[1], /номер/);
  assert.equal(promoProblem(checked([{ id: 'jsErrors', w: 6 }, { id: 'slow', w: 14 }]), now), null);
});

test('старую проверку сайта не показываем, просим проверить заново', () => {
  const old = checked([{ id: 'notAdaptive', w: 32 }]);
  old.mobile.checkedAt = now - 4 * 864e5;
  assert.ok(needsCheck(old, now));
  assert.equal(promoProblem(old, now), null);
  assert.ok(!needsCheck(L(), now));
});

test('«сайт не открывается» только при мёртвом адресе, не при защите от роботов', () => {
  const dead = (detail) => { const l = checked([{ id: 'dead', w: 100, detail: [detail] }]); l.mobile.status = 'dead'; return promoProblem(l, now); };
  assert.equal(dead('net::ERR_NAME_NOT_RESOLVED').type, 'dead');
  assert.equal(dead('net::ERR_HTTP_RESPONSE_CODE_FAILURE'), null);
});

test('отзывы: цитата без ругани, выключатель убирает проблему', () => {
  const w = L({ weak: [{ id: 'phone', count: 2, quote: 'три дня не мог дозвониться' }] });
  assert.equal(promoProblem(w, now).quote, 'три дня не мог дозвониться');
  assert.equal(promoProblem(L({ weak: [{ id: 'phone', count: 1, quote: 'дерьмо, не дозвониться' }] }), now).quote, '');
  const off = promoPlan(w, {}, { problem: false, now });
  assert.equal(off.problem, null);
  assert.doesNotMatch(all(off), /отзывы о вас|дозвон/);
});

test('низкую оценку не показываем, цена только по галочке', () => {
  const p = promoPlan(L({ rating: 3.7 }), { priceFrom: 4990 }, { now });
  assert.equal(p.found.rating, 0);
  assert.doesNotMatch(p.found.title, /хвалят/);
  assert.equal(p.finale.price, '');
  assert.match(promoPlan(L(), { priceFrom: 4990 }, { price: true, now }).finale.price, /4\s990 ₽/);
});

test('список «Что в ролике» и текст к видео', () => {
  const p = promoPlan(L(), {}, { now });
  const site = (r) => promoLines(p, r).find(([k]) => k === 'Новый сайт')[1];
  assert.doesNotMatch(site({ marks: ['hero', 'services'] }), /заявка/i);
  assert.match(site({ marks: ['hero', 'booking'], order: true }), /записывается сам.*Заявка придёт в удобный вам мессенджер/);
  assert.match(promoMessage(L(), 31.4, p), /«Усач» короткое видео, 31 секунда/);
});
