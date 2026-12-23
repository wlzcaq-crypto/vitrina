// Барбершоп, салон и маникюр: цены на первом экране, прядь только там, где работают с волосами, без полосатого столба
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { fontsHref, FONT_PAIRS } from '../lib/sitegen/themes.js';
import { worksWithHair } from '../lib/sitegen/defaults.js';

const photos = [1, 2, 3].map((n) => `https://example.com/${n}.jpg`);
const site = (over, theme = {}) => {
  const c = buildConfig({ name: 'Проба', city: 'Казань', photos, contacts: { phones: ['79000001234'], whatsapp: '79000001234' }, ...over }, { showRibbon: false });
  Object.assign(c.theme, theme);
  return renderSite(c);
};
const good = (name, price, category = '') => ({ name, price, category });
const strip = (html) => [.../<div class="skin bh-m">([\s\S]*?)<\/ul>/.exec(html)?.[1].matchAll(/<span>([^<]*)<\/span>/g) || []].map((m) => m[1]);

test('барбершоп: стрижка, борода и комплекс с ценами из прайса, детская не лезет вперёд', () => {
  const html = site({ kind: 'barber', goods: [good('Детская стрижка', '900'), good('Мужская стрижка', '1500'), good('Стрижка и борода', '2500'), good('Оформление бороды', '1100')] });
  assert.deepEqual(strip(html), ['Мужская стрижка', 'Стрижка и борода', 'Оформление бороды']);
  assert.ok(!/class="pole"|repeating-linear-gradient\(-38deg/.test(html));
});

test('барбершоп: без цен полосы нет, без фото рисунок инструментов', () => {
  const html = site({ kind: 'barber', photos: [] });
  assert.equal(strip(html).length, 0);
  assert.ok(html.includes('lk-barber no-ph') && html.includes('class="pt tools"'));
});

test('детская стрижка в прайсе не делает барбершоп светлым', () => {
  assert.equal(buildConfig({ name: 'Топор', kind: 'barber', goods: [good('Детская стрижка', '900')] }).theme.palette, 'c_brass');
});

test('салон: прядь и оттенки только там, где работают с волосами', () => {
  assert.ok(site({ kind: 'beauty', goods: [good('Окрашивание', '4500')] }, { layout: 'beauty' }).includes('data-hair='));
  const face = site({ kind: 'beauty', goods: [good('Чистка лица', '3500'), good('Окрашивание бровей', '900')] }, { layout: 'beauty' });
  assert.ok(!face.includes('data-hair=\'') && !face.includes('Стрижка и цвет'));
  assert.ok(!worksWithHair([{ name: 'Окрашивание бровей' }]) && worksWithHair([]) && worksWithHair([{ name: 'Маска' }], 'Парикмахерская №1'));
});

test('маникюр: девять типс, свой цвет сайта встаёт первым', () => {
  const html = site({ kind: 'nails' }, { layout: 'nails', palette: 'c_rose', accent: '#123456' });
  assert.equal(html.match(/<button type="button" data-lac=/g).length, 9);
  assert.ok(html.includes('data-name="Ваш цвет" aria-pressed="true"'));
});

test('шрифт со своей шириной попадает в ссылку', () => {
  assert.match(fontsHref(FONT_PAIRS.find((f) => f.id === 'c_notoc')), /family=Noto\+Serif\+Display:wdth,wght@62\.5,400&/);
});
