// Демо в трёх видах: переключатель есть только на демо, данные видов целые, сайт без плашки остаётся чистым
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { styleVariants } from '../lib/sitegen/styles.js';
import { designOptions } from '../lib/sitegen/autodesign.js';
import { TEMPLATES } from '../lib/sitegen/themes.js';

const photos = [1, 2, 3, 4, 5].map((n) => `https://example.com/${n}.jpg`);
const lead = (over = {}) => ({ name: 'Борода и Ножницы', kind: 'barber', city: 'Казань', address: 'ул. Баумана, 24', rating: 4.8, reviews: 12, photos, contacts: { phones: ['79000001234'], whatsapp: '79000001234' }, ...over });
const data = (html) => JSON.parse(/id="site-styles">([\s\S]*?)<\/script>/.exec(html)[1]);

test('у каждого шаблона три разных вида, и все собираются', () => {
  for (const t of TEMPLATES)
    for (const ph of [photos, []]) {
      const c = buildConfig(lead({ kind: ['relief', 'showroom'].includes(t.id) ? 'generic' : t.id, photos: ph }));
      c.theme.layout = t.id;
      assert.equal(new Set(styleVariants(c).map((v) => v.theme.layout)).size, 3, t.id);
      const html = renderSite(c);
      const rest = data(html);
      assert.equal(rest.length, 2);
      for (const v of rest) assert.ok(v.html.includes('<main>') && v.css.includes(':root') && /^t-/.test(v.c));
      assert.ok(!/undefined|\[object/.test(html.replace(/<script>[\s\S]*<\/script>/, '')), t.id);
    }
});

test('без плашки «Демо-версия» или с выключенной настройкой переключателя нет', () => {
  for (const meta of [{ ribbon: false }, { ribbon: true, styles: false }]) {
    const c = buildConfig(lead());
    c.meta = { ...c.meta, ...meta };
    assert.ok(!renderSite(c).includes('class="dbar"'));
  }
});

test('разметка в названии не обрывает страницу', () => {
  const html = renderSite(buildConfig(lead({ name: 'A </script><script>alert(1)</script>' })));
  assert.ok(!html.includes('<script>alert(1)'));
  assert.equal(data(html).length, 2);
});

test('«Шоурум» предлагается только при достаточном числе фотографий', () => {
  const has = (l) => designOptions(l).some((o) => o.layout === 'showroom');
  assert.ok(has(lead()));
  assert.ok(!has(lead({ photos: photos.slice(0, 2) })));
  assert.equal(designOptions(lead({ name: 'Премиум Мебель', kind: 'generic', rubrics: ['Мебель на заказ'] }))[0].layout, 'showroom');
});

test('в тексте «О нас» ниша не повторяется дважды', () => {
  assert.match(buildConfig(lead({ name: 'Кафе Огород', kind: 'cafe' })).about[0], /^Кафе Огород, Казань\./);
  assert.match(buildConfig(lead()).about[0], /^Барбершоп «Борода и Ножницы», Казань\./);
});
