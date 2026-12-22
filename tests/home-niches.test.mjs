import test from 'node:test';
import assert from 'node:assert/strict';
import { homeKind, HOME_NICHE } from '../lib/sitegen/home-niches.js';
import { siteKind } from '../lib/sitegen/defaults.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';

const lead = (name, rubrics = [], more = {}) => ({ id: '1', name, kind: 'generic', rubrics, city: 'Казань', contacts: { phones: ['79000001234'], whatsapp: '79000001234' }, ...more });

test('ниша дома узнаётся по названию, потом по рубрикам', () => {
  const list = [
    ['Потолочкин', [], 'ceiling'], ['Небо', ['Натяжные и подвесные потолки'], 'ceiling'],
    ['Кухнимастер', [], 'furniture'], ['Лиля', ['Мягкая мебель'], 'furniture'],
    ['Топ окна', [], 'windows'], ['Комфорт', ['Остекление балконов и лоджий'], 'windows'],
    ['Студия ремонта квартир', ['Дизайн интерьеров'], 'repair'], ['Белый куб', ['Дизайн интерьеров'], 'interior'],
    ['Чистый дом', ['Клининговые услуги', 'Мойка окон'], 'clean'], ['Сервис', ['Ремонт телефонов'], ''], ['Волокно', [], ''],
  ];
  for (const [name, rubrics, kind] of list) assert.equal(homeKind({ name, rubrics }), kind, name);
});

test('у карточек со своей нишей ничего не меняется', () => {
  assert.equal(siteKind({ kind: 'barber', name: 'Барбершоп у окна' }), 'barber');
  assert.equal(siteKind({ kind: 'generic', name: 'Мастерская' }), 'generic');
});

test('на сайте выбор первого экрана ведёт в поле заявки', () => {
  for (const [name, layout] of [['Потолочкин', 'ceiling'], ['Кухни Лада', 'furniture'], ['Магия ремонта', 'repair'], ['Топ окна', 'windows']]) {
    const c = buildConfig(lead(name));
    assert.equal(c.theme.layout, layout);
    const html = renderSite(c);
    assert.match(html, /data-optbox/);
    assert.match(html, /name="extra"/);
    assert.ok(!/undefined|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), name);
  }
  assert.equal(buildConfig(lead('Студия Линия', ['Дизайн интерьеров'])).theme.layout, 'relief');
});

test('цены по умолчанию на сайт не попадают, тексты без длинных тире', () => {
  assert.ok(buildConfig(lead('Потолочкин')).services.every((x) => !x.price));
  assert.ok(!/—/.test(JSON.stringify(HOME_NICHE)));
});
