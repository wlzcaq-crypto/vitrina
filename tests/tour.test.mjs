// Слова показа и правила вставки. Само движение проверяет scripts/verify-tour.mjs в браузере.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { tourData, tour } from '../lib/tour.js';
import { wantOffer, wantScript } from '../lib/want.js';
import { normalizeConfig } from '../lib/sitegen/defaults.js';

const say = (o, cart) => tourData(normalizeConfig(o), cart);
test('Услуги для примера названы примером, прайс с карт нет', () => {
  assert.match(say({ kind: 'barber', name: 'Б' }).services, /стоят примеры/);
  const t = say({ kind: 'barber', name: 'Б', sourceLabel: '2ГИС', meta: { goodsFromMaps: true } }).services;
  assert.match(t, /из вашей карточки на 2ГИС/); assert.ok(!/пример/.test(t));
});
test('Нет оценки, фото с карт, отзывов или адреса: таких слов нет', () => {
  assert.deepEqual(Object.keys(say({ kind: 'auto', name: 'А' })).sort(), ['booking', 'call', 'services', 'top']);
  const t = say({ kind: 'auto', name: 'А', rating: 4.8, address: 'Ленина 1' });
  assert.match(t.rating, /4,8/); assert.equal(t.quotes, undefined); assert.ok(!/карта/i.test(t.contacts));
});
test('Выключается вместе с кнопками и отдельно; скрипт целый и с опасным названием', () => {
  const s = { priceFrom: 4990 }, lead = { status: 'sent' }, c = { kind: 'cafe', name: '</script>$&' };
  assert.equal(wantOffer(lead, { ...s, wantButton: false }, c), null);
  const off = wantOffer(lead, { ...s, demoTour: false }, c); assert.equal(off.t, null); assert.ok(!wantScript(off).includes('vto-on'));
  const on = wantScript(wantOffer(lead, s, c)); assert.ok(on.includes('vto-on')); assert.equal(on.match(/<\/script>/g).length, 1);
  for (const h of [on, wantScript(off)]) new vm.Script(h.match(/<script>([\s\S]*)<\/script>/)[1]);
  assert.ok(!/fetch\(|hub\.ask|sendBeacon/.test(tour.toString()), 'показ ничего не отправляет');
});
