// Раскладки шагов, доводов и рейтинга: у каждой ниши своя, линеек вне прайса нет, длинные данные не ломают сайт.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { TEMPLATES } from '../lib/sitegen/themes.js';
import { shapeOf, pathLine, LAYOUT_CSS } from '../lib/sitegen/layouts.js';

const site = (id, more = {}) => {
  const c = buildConfig({ id: 's', name: 'Проверка', kind: 'generic', rubrics: [], city: 'Казань', source: 'yandex', rating: 4.8, reviews: 12, links: {}, contacts: { phones: ['79000001234'] }, ...more });
  c.theme = { ...c.theme, layout: id, palette: '', font: '' };
  c.steps = [{ t: 'Раз', d: 'Первый' }, { t: 'Два', d: 'Второй' }, { t: 'Три', d: 'Третий' }];
  c.features = [{ t: 'Главное', d: 'Довод' }, { t: 'Ещё', d: 'Второй довод' }];
  c.sections = { ...c.sections, steps: true, features: true, rating: true };
  return renderSite(c);
};

test('у каждого шаблона раскладка задана, и для неё есть стили', () => {
  const seen = new Set();
  for (const t of TEMPLATES) {
    const s = shapeOf(t.id), html = site(t.id);
    seen.add(Object.values(s).join());
    assert.ok(html.includes(`class="steps st-${s.steps}"`), `${t.id}: шаги`);
    assert.ok(html.includes(`class="fe fv-${s.features}"`), `${t.id}: доводы`);
    assert.ok(html.includes(`class="ra ra-${s.rating}"`), `${t.id}: рейтинг`);
    for (const [v, base, css] of [[s.steps, 'row', `.st-${s.steps}`], [s.features, 'big', `.fv-${s.features}`], [s.rating, 'big', `.ra-${s.rating}`]]) if (v !== base) assert.ok(LAYOUT_CSS.includes(css), css);
  }
  assert.ok(seen.size >= 12, `разных сочетаний ${seen.size}`);
});

test('дорожка тянется ровно от первого шага до последнего', () => {
  assert.equal(pathLine(1), '');
  assert.match(pathLine(3), /viewBox="0 0 200 100"/);
  assert.equal((pathLine(4).match(/C/g) || []).length, 3);
});

test('длинное название услуги не обрывается посреди слова', () => {
  const name = 'Комплексная профессиональная услуга с выездом специалиста на дом в удобное для вас время, включая материалы и последующую консультацию по уходу';
  const c = buildConfig({ id: 's', name: 'Проверка', kind: 'generic', rubrics: [], links: {}, contacts: { phones: ['79000001234'] }, goods: [{ name, price: '1000' }] });
  const got = c.services[0].name;
  assert.ok(got.length <= 120 && name.startsWith(got));
  assert.match(name.slice(got.length), /^[\s,]/, 'режем по слову');
  assert.doesNotMatch(got, /\s[а-яё]{1,3}$/i, 'без висящего предлога');
});

test('цена не рвётся посреди числа', () => {
  const goods = [{ name: 'Работа', price: '1284500' }, { name: 'Другая', price: '2000' }];
  assert.match(site('auto', { goods }), /1&nbsp;284&nbsp;500&nbsp;₽/);
});
