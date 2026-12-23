// Настоящий сайт: свои шрифты, поиск, страница 404, политика; демо в поиск не попадает.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { renderSite } from '../lib/sitegen/render.js';
import { buildHosting } from '../lib/hosting.js';
import { siteOrigin, placeData } from '../lib/hosting-search.js';

const cfg = (x = {}) => ({ v: 2, kind: 'barber', name: 'Борода </script>', city: 'Казань', address: 'Баумана, 1', phone: '+7 (900) 000-00-00', tagline: 'Стрижём с 2015 года', theme: { layout: 'barber', heroImage: 'https://img.example/a.jpg?x=1&y=2' }, hours: [{ d: 'Пн–Пт', t: '10:00–21:00' }], services: [{ name: 'Стрижка', price: '1500' }], meta: {}, ...x });
const face = (sub, n) => `/* ${sub} */\n@font-face {\n  font-family: 'Rubik';\n  src: url(https://fonts.gstatic.com/s/${n}.woff2) format('woff2');\n}\n`;
const net = (over = {}) => async (u) => {
  const css = String(u).startsWith('https://fonts.googleapis.com/');
  const body = css ? face('greek', 'g') + face('cyrillic', 'c') + face('cyrillic', 'c') + face('latin-ext', 'e') : /gstatic/.test(u) ? over.font ?? 'wOF2data' : null;
  if (body === null) return new Response(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]));
  return new Response(body);
};
const build = async (t, o = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsearch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = await buildHosting({ lead: { city: 'Казань', rubrics: ['Барбершоп'], hours: '10–21' }, config: cfg(), dir, fetchFn: net(), ...o });
  const site = path.join(dir, 'Сайт для хостинга', 'сайт');
  return { out, site, dir, read: (f) => fs.readFileSync(path.join(site, f), 'utf8') };
};

test('демо закрыто от поиска, настоящий сайт открыт', async (t) => {
  assert.match(renderSite(cfg()), /<meta name="robots" content="noindex">/);
  assert.doesNotMatch((await build(t)).read('index.html'), /noindex/);
});

test('шрифты лежат рядом, без серверов Google', async (t) => {
  const { out, read, site } = await build(t), css = read('fonts/fonts.css');
  assert.equal(out.fonts, true);
  assert.doesNotMatch(read('index.html') + css, /googleapis|gstatic/);
  assert.equal(css.match(/@font-face/g).length, 3); // повтор веса остаётся, файл один
  assert.deepEqual(fs.readdirSync(path.join(site, 'fonts')).length, 3);
  for (const [, f] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(site, 'fonts', f)));
});

test('шрифт не скачался: ссылка остаётся, и об этом сказано', async (t) => {
  const { out, read } = await build(t, { fetchFn: net({ font: '<html>' }) });
  assert.equal(out.fonts, false);
  assert.match(read('index.html'), /fonts\.googleapis\.com/);
  assert.match(read('zayavka-config.php'), /'gfonts' => true/);
});

test('с адресом сайта: карта сайта, канонический адрес, картинка для ссылки', async (t) => {
  const { read, dir } = await build(t, { site: 'борода.рф' }), h = read('index.html'), o = new URL('https://борода.рф').origin;
  assert.ok(read('sitemap.xml').includes(`<loc>${o}/</loc>`));
  assert.ok(read('robots.txt').includes(`Sitemap: ${o}/sitemap.xml`));
  assert.ok(h.includes(`<link rel="canonical" href="${o}/">`));
  assert.match(h, new RegExp(`og:image" content="${o}/photos/001\\.jpg"`));
  assert.match(h, /<title>Борода &lt;\/script&gt;, Барбершоп, Казань<\/title>/);
  const d = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(d['@type'], 'HairSalon');
  assert.equal(d.openingHoursSpecification.length, 5);
  assert.equal(d.aggregateRating, undefined);
  assert.ok(fs.readFileSync(path.join(dir, 'Сайт для хостинга', 'Как поставить.txt'), 'utf8').includes(`${o}/sitemap.xml`));
});

test('без адреса лишнего не выдумываем', async (t) => {
  const { read, site } = await build(t), h = read('index.html');
  assert.doesNotMatch(h, /canonical|og:image|og:url/);
  assert.ok(!fs.existsSync(path.join(site, 'sitemap.xml')));
  assert.doesNotMatch(read('robots.txt'), /Sitemap/);
  assert.match(read('404.html'), /На главную/);
  assert.match(read('.htaccess'), /ErrorDocument 404/);
  assert.equal(placeData({ lead: {}, c: cfg(), origin: '' }).openingHoursSpecification, undefined);
});

test('адрес сайта проверяется', () => {
  assert.equal(siteOrigin('http://www.Salon.ru/page?x=1'), 'https://www.salon.ru');
  for (const bad of ['', 'салон', 'localhost', 'a b.ru', '127.0.0.1', 'x.ru:8080', 'javascript:alert(1)', '"><b>.ru']) assert.equal(siteOrigin(bad), '', bad);
});

test('политика и согласие: две отдельные страницы', { skip: spawnSync('php', ['-v']).status !== 0 && 'нет php' }, async (t) => {
  const { site } = await build(t);
  const open = (q) => spawnSync('php', ['-r', `$_GET=['${q}'=>''];$_SERVER+=['REQUEST_METHOD'=>'GET'];include 'zayavka.php';`], { cwd: site, encoding: 'utf8' }).stdout;
  assert.match(open('politika'), /<h1>Политика обработки[\s\S]*Борода &lt;\/script&gt;[\s\S]*\+7 \(900\)/);
  assert.doesNotMatch(open('politika'), /OpenStreetMap|Google/);
  assert.match(open('soglasie'), /<h1>Согласие на обработку[\s\S]*\?politika/);
});
