// Правки сайта обычными словами: проверка ответа нейросети и применение (lib/sitegen/words.js, lib/sitewords.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanChanges, applyChanges, describeChange, bumpPrice } from '../lib/sitegen/words.js';
import { planWords, siteFacts } from '../lib/sitewords.js';
import { normalizeConfig, sectionOrder, fmtPrice } from '../lib/sitegen/defaults.js';
import { renderSite } from '../lib/sitegen/render.js';
import { PALETTES, TEMPLATES, contrast, resolveTheme } from '../lib/sitegen/themes.js';
import { styleVariants } from '../lib/sitegen/styles.js';

const base = () => normalizeConfig({ v: 2, kind: 'barber', name: 'Бритва', tagline: 'Стрижём ровно', sub: 'По записи', phone: '+7 (999) 111-22-33', address: 'Ленина, 1', about: ['Первый', 'Второй'],
  hours: [{ d: 'Пн–Пт', t: '10:00–20:00' }, { d: 'Сб', t: '11:00–18:00' }], photos: ['https://x.test/1.jpg', 'https://x.test/2.jpg'],
  services: [{ cat: 'Стрижки', name: 'Мужская', price: 'от 1 800 ₽', desc: '30 мин' }, { cat: 'Стрижки', name: 'Детская', price: 1200, desc: '' }, { cat: 'Борода', name: 'Борода', price: '1 000–1 500 ₽', desc: '' }],
  quotes: [{ text: 'Хорошо', author: 'Анна' }], theme: { layout: 'barber', palette: 'c_brass_l', font: 'c_alumni' } });
const run = (raw, asked = '', c = base()) => { const l = cleanChanges(c, raw, asked); return { l, ...applyChanges(c, l) }; };
const names = (c) => c.services.map((x) => x.name);

test('Телефон, фон и цена меняются, исходник остаётся прежним', () => {
  const c = base(), r = run([{ set: 'phone', to: '8 900 123-45-67' }, { theme: 'bg', to: '#c9d0d2' }, { set: 'services.0.price', to: '2000' }], 'телефон 8 900 123-45-67', c);
  assert.equal(r.l.length, 3); assert.equal(r.l[0].warn, undefined);
  assert.equal(r.config.phone, '8 900 123-45-67'); assert.equal(r.config.theme.bg, '#C9D0D2'); assert.match(fmtPrice(r.config.services[0].price), /2.000 ₽/);
  assert.equal(c.phone, '+7 (999) 111-22-33'); assert.equal(c.theme.bg, undefined);
  assert.match(renderSite(r.config), /900/);
});
test('Номер, которого не было в просьбе, приходит с предупреждением', () => {
  assert.match(cleanChanges(base(), [{ set: 'phone', to: '+7 495 000-00-00' }], 'поменяй телефон')[0].warn, /Проверьте/);
  assert.equal(cleanChanges(base(), [{ set: 'phone', to: '+7 900 123-45-67' }], 'новый номер 89001234567')[0].warn, undefined);
  assert.match(cleanChanges(base(), [{ set: 'socials.telegram', to: '@someone' }], 'добавь телеграм')[0].warn, /Проверьте/);
});
test('Мусор, чужие пути, пустые и ничего не меняющие правки отбрасываются', () => {
  const bad = [null, 5, 'x', { set: '__proto__.x', to: '1' }, { set: 'theme.heroImage', to: 'x' }, { set: 'quotes.0.text', to: 'Супер' }, { set: 'services.9.name', to: 'x' }, { set: 'name', to: '' }, { set: 'name', to: 'Бритва' },
    { set: 'socials.vk', to: 'javascript:alert(1)' }, { add: 'quotes', item: { text: 'x' } }, { add: 'constructor', item: {} }, { add: 'photos', item: 'https://evil.test/a.jpg' }, { del: 'services.77' }, { del: 'name' }, { theme: 'bg', to: 'red;}' },
    { theme: 'palette', to: 'c_brass_l' }, { theme: 'palette', to: 'tobacco' }, { theme: 'constructor', to: 'x' }, { show: 'services', on: true }, { show: 'toString', on: true }, { prices: { pct: 0 } }, { move: 'services.0', to: 0 }];
  assert.deepEqual(cleanChanges(base(), bad, ''), []);
  assert.deepEqual(cleanChanges(base(), 'нет'), []);
});
test('Номера строк не съезжают: удалить, поправить, добавить и переставить вместе', () => {
  const r = run([{ del: 'services.0' }, { set: 'services.1.name', to: 'Детям' }, { add: 'services', item: { cat: 'Стрижки', name: 'Машинкой', price: '900' } }, { move: 'services.2', to: 0 }]);
  assert.deepEqual(names(r.config), ['Борода', 'Детям', 'Машинкой']);
  assert.deepEqual(run([{ move: 'photos.1', to: 0 }]).config.photos, ['https://x.test/2.jpg', 'https://x.test/1.jpg']);
});
test('Все цены на процент: деньги меняются, минуты и выключенная категория нет', () => {
  const r = run([{ prices: { pct: 10, cat: 'стрижки' } }]), p = r.config.services.map((x) => fmtPrice(x.price).replace(/\s/g, ' '));
  assert.deepEqual(p, ['от 1 980 ₽', '1 320 ₽', '1 000–1 500 ₽']); assert.equal(r.config.services[0].desc, '30 мин');
  assert.equal(bumpPrice('1 000–1 500 ₽', { pct: 10 }).replace(/\s/g, ' '), '1 100–1 650 ₽');
  assert.equal(bumpPrice('500 ₽ за 30 мин', { plus: 100 }).replace(/\s/g, ' '), '600 ₽ за 30 мин');
  assert.equal(bumpPrice('по запросу', { pct: 10 }), 'по запросу'); assert.equal(bumpPrice('12,50 ₽', { pct: 10 }), '12,50 ₽');
  assert.match(describeChange(base(), r.l[0]).t, /\+10%, позиций 2/);
});
test('Блоки: скрыть, переставить, переименовать', () => {
  const r = run([{ show: 'gallery', on: false }, { move: 'contacts', to: 0 }, { set: 'titles.services', to: 'Прайс' }]);
  assert.equal(r.config.sections.gallery, false); assert.equal(sectionOrder(r.config)[0], 'contacts'); assert.equal(r.config.titles.services, 'Прайс');
});
test('Убрали все часы: старые остаются, а не подставляются выдуманные; все шаги: блок скрыт', () => {
  const c = base();
  assert.deepEqual(run(c.hours.map((_, i) => ({ del: `hours.${i}` }))).config.hours, c.hours);
  assert.equal(run(c.steps.map((_, i) => ({ del: `steps.${i}` }))).config.sections.steps, false);
});
test('Место уже поправили руками: такая правка не применяется', () => {
  const l = cleanChanges(base(), [{ set: 'tagline', to: 'Новое' }, { set: 'sub', to: 'Без записи' }]), now = { ...base(), tagline: 'Моё' }, r = applyChanges(now, l);
  assert.deepEqual(r.skipped, [0]); assert.equal(r.config.tagline, 'Моё'); assert.equal(r.config.sub, 'Без записи');
});
test('Свой фон: текст читается на любом цвете во всех шаблонах, соседние виды его не наследуют', () => {
  for (const t of TEMPLATES) for (const bg of ['#000000', '#FFFFFF', '#777777', '#FFC400', '#1E2FD0', '#8A3420', '#C9DC76']) {
    const T = resolveTheme({ layout: t.id, palette: '', bg }, t.kind), p = T.pal;
    assert.equal(p.bg, bg);
    for (const k of ['ink', 'muted', 'text']) assert.ok(contrast(p[k], bg) >= 4.3, `${t.id} ${bg} ${k} ${p[k]} ${contrast(p[k], bg)}`);
    assert.ok(contrast(p.ink, p.surface) >= 4.3, `${t.id} ${bg} surface`); assert.ok(contrast(p.on, p.accent) >= 3, `${t.id} ${bg} on`);
  }
  const v = styleVariants({ ...base(), theme: { ...base().theme, bg: '#101010' } });
  assert.equal(v[0].theme.bg, '#101010'); assert.ok(v.slice(1).every((x) => !x.theme.bg));
  assert.equal(run([{ theme: 'palette', to: 'c_ink' }], '', { ...base(), theme: { ...base().theme, bg: '#101010' } }).config.theme.bg, '');
});
test('Без своего фона цвета прежние у каждой палитры', () => {
  for (const p of PALETTES) { const T = resolveTheme({ layout: 'generic', palette: p.id, mood: p.calm ? 'calm' : 'bright' }); assert.equal(T.pal.bg, p.bg); assert.equal(T.pal.ink, p.ink); }
});
test('Каждую правку можно назвать словами', () => {
  const l = cleanChanges(base(), [{ set: 'hours.1.t', to: '12:00–16:00' }, { del: 'photos.0' }, { del: 'quotes.0' }, { add: 'hours', item: { d: 'Вс', t: 'выходной' } }, { add: 'about', item: 'Третий' }, { theme: 'accent', to: '#aa0000' }, { theme: 'layout', to: 'generic' }, { theme: 'mood', to: 'bright' }, { theme: 'radius', to: 'round' }, { show: 'steps', on: !base().sections.steps }, { move: 'about', to: 0 }, { set: 'marquee', to: 'а, б' }]);
  assert.equal(l.length, 12);
  for (const x of l) { const d = describeChange(base(), x); assert.ok(d.t && !/undefined|null|\[object/.test(JSON.stringify(d)), JSON.stringify(d)); assert.equal(typeof d.sec, 'string'); }
  renderSite(applyChanges(base(), l).config);
});
test('Запрос к нейросети: повтор при непонятном ответе, история, вопрос', async () => {
  let n = 0, seen;
  const r = await planWords({}, base(), 'поменяй телефон', [{ q: 'фон темнее', ask: '', made: [{ theme: 'bg', to: '#222222' }] }], async (s, m) => { seen = m; return n++ ? '```json\n{"changes":[],"ask":"Какой номер поставить?"}\n```' : 'не знаю'; });
  assert.equal(n, 2); assert.equal(r.ask, 'Какой номер поставить?'); assert.deepEqual(r.changes, []); assert.match(seen[1].content, /#222222/);
  await assert.rejects(planWords({}, base(), 'x', [], async () => 'нет'), /непонятно/);
  await assert.rejects(planWords({}, base(), '  '), /Напишите/);
  assert.match(JSON.stringify(siteFacts(base())), /0: Мужская \| от 1.800 ₽/);
});
