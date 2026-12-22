// «Редактировать» на демо (lib/edit.js): какие тексты можно менять и как правки переносятся в сайт.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { editTexts, editPalettes, editOffer, editorSource, cleanEdit, applyEdit, editLabel } from '../lib/edit.js';
import { PALETTES } from '../lib/sitegen/themes.js';

const base = () => ({ kind: 'barber', name: 'Бритва', tagline: 'Стрижём ровно', phone: '+7 999 111-22-33', about: ['Первый абзац', 'Второй'],
  services: [{ cat: 'Стрижки', name: 'Мужская', price: 1800, desc: 'Час' }, { cat: 'Стрижки', name: 'Детская', price: 1200, desc: '' }], theme: { layout: 'barber', palette: 'c_ink' } });

test('Правки ложатся в данные демо: текст, цена, цвет; исходник не меняется', () => {
  const c = base(), t = editTexts(c);
  assert.equal(t.name, 'Бритва');
  const r = applyEdit(c, { e: [['name', 'Бритва', 'Бритва и К'], ['services.0.price', t['services.0.price'], '2 000 ₽'], ['about.1', 'Второй', '']], c: 'c_olive' });
  assert.equal(r.done, 4); assert.equal(r.skipped, 0);
  assert.equal(r.config.name, 'Бритва и К'); assert.match(editTexts(r.config)['services.0.price'], /2\s?000/);
  assert.deepEqual(r.config.about, ['Первый абзац']); assert.equal(r.config.theme.palette, 'c_olive'); assert.equal(c.name, 'Бритва');
});
test('Текст, который пользователь уже поменял сам, не затирается', () => {
  const r = applyEdit({ ...base(), name: 'Новая бритва' }, { e: [['name', 'Бритва', 'Моё']] });
  assert.equal(r.done, 0); assert.equal(r.skipped, 1); assert.equal(r.config.name, 'Новая бритва');
});
test('Стёртая услуга пропадает из прайса, соседняя остаётся на месте', () => {
  const r = applyEdit(base(), { e: [['services.0.name', 'Мужская', ''], ['services.1.name', 'Детская', 'Детям']] });
  assert.deepEqual(r.config.services.map((x) => x.name), ['Детям']);
});
test('Чужие пути, длинные тексты и выдуманные цвета отбрасываются', () => {
  const x = cleanEdit({ e: [['__proto__', 'a', 'b'], ['theme.palette', 'a', 'b'], ['name', 'a', 'я'.repeat(500)], 'мусор', null], c: 'url(x)', ph: -4 });
  assert.equal(x.e.length, 1); assert.equal(x.e[0][2].length, 80); assert.equal(x.c, ''); assert.equal(x.ph, 0);
  assert.equal(cleanEdit().e.length, 0); assert.equal(cleanEdit({ c: '#A1b2C3' }).c, '#A1b2C3');
});
test('Палитры настоящие и не повторяют нынешнюю; код редактора собирается', () => {
  const p = editPalettes(base());
  assert.ok(p.length >= 4 && p.length <= 7); assert.ok(p.every((x) => x.i !== 'c_ink' && PALETTES.some((y) => y.id === x.i)));
  new vm.Script('(' + editorSource() + ')'); assert.ok(editOffer(base()).t.tagline);
  assert.equal(editLabel('services.3.price'), 'Цена'); assert.equal(editLabel('about.0'), 'О заведении');
});
