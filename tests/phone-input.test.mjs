import { test } from 'node:test';
import assert from 'node:assert/strict';
import { telParts } from '../lib/sitegen/phone.js';
import { withWantPreview, wantOffer } from '../lib/want.js';

test('Российский номер в любом виде приходит к одному формату', () => {
  for (const x of ['89001234567', '79001234567', '+79001234567', '9001234567', '8 (900) 123-45-67', '+7 89001234567', '+7 79001234567', '+7 +7 900 123 45 67', '+89001234567', '+7900123456799'])
    assert.deepEqual([telParts(x).s, telParts(x).ok], ['+7 (900) 123-45-67', true], x);
  assert.equal(telParts('8432101010').s, '+7 (843) 210-10-10');
  assert.equal(telParts('+7 (843) 210-10-10').s, '+7 (843) 210-10-10');
  assert.equal(telParts('+77071234567').s, '+7 (707) 123-45-67');
});
test('Недописанный номер не считается полным', () => {
  assert.equal(telParts('+7 (900) 12').ok, false); assert.equal(telParts('+7 9').s, '+7 (9'); assert.equal(telParts('+7').s, '+7 '); assert.equal(telParts('').s, '');
});
test('Другая страна: без нашей разметки, не длиннее 15 цифр', () => {
  assert.equal(telParts('+375 29 123-45-67').s, '+375291234567'); assert.equal(telParts('375291234567').s, '+375291234567');
  assert.equal(telParts('+49' + '1'.repeat(30)).n.length, 15);
});
test('Кнопки «Хочу такой сайт» в предпросмотре: проданному сайту не нужны, заявка никуда не уходит', () => {
  const c = { kind: 'cafe', name: 'К' }, page = '<body>x</body>';
  assert.equal(withWantPreview(page, wantOffer({ status: 'deal' }, {}, c), true), page);
  const h = withWantPreview(page, wantOffer({ status: 'demo' }, {}, c), false);
  assert.match(h, /Хочу такой сайт/); assert.match(h, /подключите сборщик/); assert.ok(!/fetch\(|sendBeacon/.test(h));
});
