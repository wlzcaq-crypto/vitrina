import test from 'node:test';
import assert from 'node:assert/strict';
import { WORK_NICHE, WORK_NAMES } from '../lib/sitegen/work-niches.js';
import { siteKind } from '../lib/sitegen/defaults.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { TEMPLATES } from '../lib/sitegen/themes.js';

const lead = (name, rubrics = [], more = {}) => ({ id: '1', name, kind: 'generic', rubrics, city: 'Казань', contacts: { phones: ['79000001234'], whatsapp: '79000001234' }, ...more });
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '');

const EXAMPLES = {
  master: ['Муж на час', ['Услуги сантехника']], clean: ['Блеск', ['Клининговые услуги']], floor: ['Дока', ['Укладка напольных покрытий']],
  garden: ['Лето', ['Ландшафтный дизайн']], flowers: ['Мята', ['Доставка цветов и букетов']], pets: ['Лапа', ['Зоосалон, зоопарикмахерская']],
  photo: ['Кадр', ['Фотостудия']], sauna: ['Пар', ['Баня, сауна']],
};

test('у каждой новой ниши узнаётся карточка и ставится свой шаблон', () => {
  assert.deepEqual(Object.keys(EXAMPLES).sort(), Object.keys(WORK_NICHE).sort());
  for (const [kind, [name, rubrics]] of Object.entries(EXAMPLES)) {
    assert.equal(siteKind(lead(name, rubrics)), kind, name);
    assert.equal(buildConfig(lead(name, rubrics)).theme.layout, kind, name);
    assert.ok(WORK_NAMES[kind] && TEMPLATES.some((t) => t.id === kind && t.kind === kind), kind);
  }
});

test('первый экран можно потрогать, выбор уходит в заявку', () => {
  for (const [kind, [name, rubrics]] of Object.entries(EXAMPLES)) {
    for (const photos of [[], ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg']]) {
      const html = renderSite(buildConfig(lead(name, rubrics, { photos })));
      assert.match(html, /data-optbox/, kind);
      assert.match(html, /name="extra"/, kind);
      assert.ok(!/undefined|NaN|\[object/.test(plain(html)), kind);
    }
  }
});

test('цены по умолчанию на сайт не попадают, тексты без длинных тире и чужих слов', () => {
  for (const [kind, [name, rubrics]] of Object.entries(EXAMPLES)) assert.ok(buildConfig(lead(name, rubrics)).services.every((x) => !x.price), kind);
  assert.ok(!/—/.test(JSON.stringify(WORK_NICHE)));
});

test('похожие названия не путаются', () => {
  assert.equal(siteKind({ kind: 'barber', name: 'Барбершоп у бани' }), 'barber');
  assert.equal(siteKind(lead('Цветной', [])), 'generic');
  assert.equal(siteKind(lead('Сервис', ['Ремонт телефонов'])), 'generic');
});
