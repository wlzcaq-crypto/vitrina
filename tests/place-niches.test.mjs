import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_NICHE, PLACE_NAMES, PLACE_WHOM } from '../lib/sitegen/place-niches.js';
import { siteKind } from '../lib/sitegen/defaults.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { TEMPLATES } from '../lib/sitegen/themes.js';
import { GROUPS, EXCLUDE_RE, detectKind } from '../lib/taxonomy.js';
import { callScript } from '../lib/callscript.js';

const lead = (name, rubrics = [], more = {}) => ({ id: '1', name, kind: 'generic', rubrics, city: 'Казань', contacts: { phones: ['79000001234'], whatsapp: '79000001234' }, ...more });
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '');

const EXAMPLES = {
  dental: ['Улыбка', ['Стоматологическая клиника']], vet: ['Айболит', ['Ветеринарная клиника']], gaming: ['Арена', ['Компьютерный клуб']],
  cowork: ['Точка', ['Коворкинг']], hotel: ['Волга', ['Гостиница', 'Ресторан']], law: ['Право', ['Юридические услуги']],
  realty: ['Адрес', ['Агентство недвижимости']], edu: ['Пятёрка', ['Курсы иностранных языков']], expert: ['Рост', ['Бизнес-тренинги']],
  kidsclub: ['Капитошка', ['Центр развития ребёнка']], shop: ['Полка', ['Магазин подарков и сувениров']],
};

test('у каждой ниши узнаётся карточка и ставится свой шаблон', () => {
  assert.deepEqual(Object.keys(EXAMPLES).sort(), Object.keys(PLACE_NICHE).sort());
  for (const [kind, [name, rubrics]] of Object.entries(EXAMPLES)) {
    assert.equal(siteKind(lead(name, rubrics)), kind, name);
    assert.equal(buildConfig(lead(name, rubrics)).theme.layout, kind, name);
    assert.ok(PLACE_NAMES[kind] && PLACE_WHOM[kind] && TEMPLATES.some((t) => t.id === kind && t.kind === kind), kind);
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

test('цены по умолчанию на сайт не попадают, тексты без длинных тире', () => {
  for (const [kind, [name, rubrics]] of Object.entries(EXAMPLES)) assert.ok(buildConfig(lead(name, rubrics)).services.every((x) => !x.price), kind);
  assert.ok(!/—/.test(JSON.stringify(PLACE_NICHE)));
});

test('у стоматологии внизу есть предупреждение о противопоказаниях', () => {
  assert.match(renderSite(buildConfig(lead(...EXAMPLES.dental))), /противопоказан/i);
});

test('рубрика важнее угаданного вида, похожие слова не путаются', () => {
  assert.equal(siteKind(lead('Волга', ['Гостиница', 'Ресторан'], { kind: 'cafe' })), 'hotel');
  assert.equal(siteKind(lead('Ресторан при отеле', ['Ресторан', 'Гостиница'], { kind: 'cafe' })), 'cafe');
  assert.notEqual(siteKind(lead('Хвост', ['Гостиница для животных'])), 'hotel');
  assert.notEqual(siteKind(lead('Тепло', ['Котельная'])), 'hotel');
  assert.equal(siteKind(lead('Букет', ['Магазин цветов'])), 'flowers');
  assert.equal(siteKind(lead('Сервис', ['Ремонт телефонов'])), 'generic');
  assert.notEqual(siteKind(lead('Авто', ['Магазин автозапчастей'], { kind: 'auto' })), 'shop');
});

test('поиск: частные стоматологии и ветклиники берём, больницы и госструктуры нет', () => {
  const out = (s) => EXCLUDE_RE.test(s);
  for (const s of ['Улыбка Стоматологическая клиника', 'Айболит Ветеринарная клиника Ветеринарная аптека', 'Дом Управление недвижимостью', 'Dental House клиника']) assert.equal(out(s), false, s);
  for (const s of ['Стоматологическая поликлиника № 3', 'Городская больница', 'Альфа Медицинский центр', 'Клиника кожи', 'Аптека 36,6', 'Управление образования']) assert.equal(out(s), true, s);
  assert.equal(detectKind(['Гостиница', 'Ресторан'], 'Волга'), 'generic');
  assert.equal(detectKind(['Ресторан', 'Гостиница'], 'Волга'), 'cafe');
});

test('для новых ниш есть запросы в поиске, и в одной группе они не повторяются', () => {
  const all = GROUPS.flatMap((g) => g.queries);
  assert.equal(new Set(all).size, all.length);
  for (const q of ['стоматология', 'ветеринарная клиника', 'компьютерный клуб', 'коворкинг', 'гостиница', 'адвокат', 'агентство недвижимости', 'учебный центр', 'бизнес-тренинги', 'детский клуб', 'магазин подарков']) assert.ok(all.includes(q), q);
});

test('в скрипте звонка ниша названа своим словом', () => {
  assert.match(JSON.stringify(callScript(lead('Волга', ['Гостиница']))), /отелей и гостиниц/);
});
