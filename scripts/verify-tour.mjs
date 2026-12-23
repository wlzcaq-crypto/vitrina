// «Показ» на демо: настоящая страница в браузере, маячок и сборщик подставные. Телефон и компьютер, все шаблоны.
//   node scripts/verify-tour.mjs            проверка
//   SHOTS=папка node scripts/verify-tour.mjs  ещё и снимки каждого шага
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { TEMPLATES } from '../lib/sitegen/themes.js';
import { withBeacon } from '../lib/hubsrc.js';
import { wantOffer } from '../lib/want.js';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('Нет Playwright, проверка пропущена'); process.exit(0); }
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const pages = new Map(), got = [];
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/e') {
    let s = ''; for await (const c of req) s += c;
    if (s) got.push(JSON.parse(s));
    res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ok: true, want: u.searchParams.get('s') !== 'sold' }));
  }
  if (u.pathname.startsWith('/ph')) { res.setHeader('content-type', 'image/svg+xml'); return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="hsl(${u.pathname.length * 40 + Number(u.pathname.slice(3)) * 50},25%,45%)"/></svg>`); }
  const h = pages.get(u.pathname.slice(1)); res.writeHead(h ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(h || '');
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + srv.address().port;
const S = { senderName: 'Тимур', senderContact: '@fixture_web', priceFrom: 4990 };
const LEAD = {
  name: 'Борода и Ножницы', city: 'Казань', address: 'улица Баумана, 1', kind: 'barber', source: 'yandex', status: 'sent', rating: 4.9, reviews: 212, point: { lat: 55.79, lon: 49.11 },
  contacts: { phones: ['79991112233'], telegram: 'https://t.me/fixture', whatsapp: 'https://wa.me/79991112233' },
  goods: [['Стрижка', 1800], ['Фейд', 2000], ['Борода', 1200], ['Детская стрижка', 1300]].map(([name, price]) => ({ name, price: String(price), category: 'Стрижки' })),
  photos: [1, 2, 3, 4, 5].map((i) => base + '/ph' + i), quotes: [{ text: 'Хожу второй год, всегда ровно и без спешки.', author: 'Марат', rating: 5 }],
};
function put(slug, over = {}, edit, s = S) {
  const lead = { ...LEAD, ...over }, config = buildConfig(lead, s);
  if (edit) edit(config);
  pages.set(slug, withBeacon(renderSite(config), base, slug, wantOffer(lead, s, config)));
}
const browser = await chromium.launch();
after(async () => { await browser.close(); srv.closeAllConnections(); srv.close(); });
const PHONE = { viewport: { width: 360, height: 720 }, hasTouch: true, isMobile: true }, PC = { viewport: { width: 1366, height: 768 } };
async function open(slug, view = PC, o = {}) {
  const ctx = await browser.newContext({ ...view, ...o }), p = await ctx.newPage();
  // чужая сеть (шрифты, карта) в проверке не нужна; обычный человек не webdriver
  await p.route((u) => !u.href.startsWith(base), (r) => r.abort());
  if (!o.bot) await p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(base + '/' + slug, { waitUntil: 'load' });
  return p;
}
const text = (p) => p.locator('.vto p').innerText({ timeout: 500 }).catch(() => '');
const running = (p) => p.locator('.vto button', { hasText: 'Остановить' });
/** Идёт за показом до конца и на каждом шаге проверяет, что кнопка видна и ничего важного не закрыто. */
async function follow(p, name) {
  const said = [], t0 = Date.now();
  await running(p).waitFor({ timeout: 6000 });
  for (;;) {
    const t = await text(p);
    if (/может быть вашим/.test(t) || !t) break;
    if (Date.now() - t0 > 60000) throw Error('показ не кончается: ' + said.join(' | '));
    if (said.at(-1) !== t) {
      said.push(t); await p.waitForTimeout(2300);
      if ((await text(p)) !== t) continue;
      const g = await p.evaluate(() => {
        const R = (e) => { const r = e?.getBoundingClientRect(); return r && r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
        const stop = [...document.querySelectorAll('.vto button')].find((b) => /Остановить/.test(b.textContent)), s = stop.getBoundingClientRect();
        return { box: R(document.querySelector('.vto')), want: R(document.querySelector('.vw')), dbar: R(document.querySelector('.dbar')), dot: document.querySelector('.vto-p.on') && R(document.querySelector('.vto-p')), hit: document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2) === stop, h: s.height, W: innerWidth, H: innerHeight, sw: document.documentElement.scrollWidth };
      });
      assert.ok(g.hit && g.h >= 44, `${name}: «Остановить» видна и нажимается: ${t}`);
      assert.ok(g.box.l >= 0 && g.box.r <= g.W && g.box.b <= g.H, `${name}: панель целиком на экране`);
      const cross = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      assert.ok(!cross(g.box, g.want) && !cross(g.box, g.dbar), `${name}: панель не закрывает кнопки и виды`);
      if (g.dot) assert.ok(!cross({ l: g.dot.l + 20, r: g.dot.r - 20, t: g.dot.t + 20, b: g.dot.b - 20 }, g.box), `${name}: показываем не под панелью: ${t}`);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}-${said.length}.png`) });
    }
    await p.waitForTimeout(120);
  }
  return { said, ms: Date.now() - t0 };
}

test('Показ сам идёт до конца, около 20 секунд, и предлагает «Хочу такой сайт»', async () => {
  put('rich'); got.length = 0;
  const p = await open('rich', PHONE), { said, ms } = await follow(p, 'телефон');
  assert.ok(ms > 15000 && ms < 30000, 'длится ' + ms); assert.equal(said.length, 5, said.join(' | '));
  assert.match(said[0], /Борода и Ножницы.*\d+ секунд/); assert.ok(said.some((x) => /взяли из вашей карточки на Яндекс Картах/.test(x))); assert.ok(said.some((x) => /запишутся/.test(x))); assert.ok(said.some((x) => /настоящие отзывы/.test(x)));
  for (const width of [320, 360, 390]) { await p.setViewportSize({ width, height: 720 }); assert.ok(await p.evaluate(() => { const b = document.querySelector('.vto').getBoundingClientRect(); return [...document.querySelectorAll('.vto button')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= b.left + 8 && r.right <= b.right - 8 && x.scrollWidth <= x.clientWidth; }); }), 'кнопки в конце помещаются, ширина ' + width); }
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'телефон-конец.png') });
  await p.locator('.vto button', { hasText: 'Хочу такой сайт' }).click();
  await p.locator('.vwd[open] h3', { hasText: 'Такой сайт для' }).waitFor(); assert.equal(await p.locator('.vto').count(), 0);
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('vto-on')), false);
  await p.reload(); await p.waitForTimeout(2500); assert.equal(await p.locator('.vto').count(), 0, 'второй раз сам не начинается');
  await p.goto(base + '/rich?tour'); await running(p).waitFor({ timeout: 5000 });
  assert.ok(!got.some((e) => e.t === 'lead' || e.t === 'want' || e.t === 'act'), 'показ сам ничего не отправляет'); assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('«Остановить» сразу отдаёт сайт человеку, страница больше не двигается', async () => {
  const p = await open('rich', PC); await running(p).waitFor(); await p.waitForTimeout(4200);
  await running(p).click(); assert.equal(await p.locator('.vto,.vto-p').count(), 0);
  const y = await p.evaluate(() => scrollY); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => scrollY), y);
  await p.context().close();
});
test('Человек сам начал листать: показ уступает и предлагает продолжить с того же места', async () => {
  const p = await open('rich', PC); await running(p).waitFor(); await p.waitForTimeout(4500); const was = await text(p);
  await p.mouse.move(600, 300); await p.mouse.wheel(0, 300);
  await p.locator('.vto', { hasText: 'Показ остановлен' }).waitFor({ timeout: 1000 });
  const y = await p.evaluate(() => scrollY); await p.waitForTimeout(1200); assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 320);
  await p.locator('.vto button', { hasText: 'Продолжить' }).click(); await running(p).waitFor(); assert.equal(await text(p), was);
  // смена вида во время показа тоже останавливает
  await p.locator('[data-style-i="1"]').click(); await p.locator('.vto', { hasText: 'Показ остановлен' }).waitFor({ timeout: 2000 });
  await p.waitForTimeout(1500); await p.locator('.vto button', { hasText: 'Продолжить' }).click(); await running(p).waitFor(); await p.waitForTimeout(6000); assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('Начал листать до показа или отключил анимацию в системе: только предлагаем', async () => {
  let p = await open('rich', PC); await p.mouse.move(600, 300); await p.mouse.wheel(0, 200); await p.locator('.vto', { hasText: 'Показать сайт по шагам?' }).waitFor({ timeout: 4000 }); await p.context().close();
  p = await open('rich', PC, { reducedMotion: 'reduce' }); await p.locator('.vto', { hasText: 'Показать сайт по шагам?' }).waitFor({ timeout: 4000 });
  await p.locator('.vto button').click(); await running(p).waitFor(); await p.context().close();
});
test('Примеры не выдаём за настоящие, несуществующее не показываем', async () => {
  put('bare', { goods: [], photos: [], quotes: [], rating: 0, reviews: 0, address: '', point: null, contacts: { phones: ['79991112233'] } });
  const p = await open('bare', PHONE), { said } = await follow(p, 'голый'), all = said.join(' ');
  assert.match(all, /Сейчас стоят примеры/); assert.match(all, /отправляет заявку вам/); assert.ok(!/взяли|оценка|отзывы|фотографии|карта|Адрес/i.test(all), all); await p.context().close();
});
test('Не начинается на снимках и видео, у проданного сайта, без кнопок, у роботов и если выключен', async () => {
  put('sold'); put('off', {}, null, { ...S, demoTour: false }); put('nobtn', {}, null, { ...S, wantButton: false });
  assert.ok(!pages.get('off').includes('vto-on')); assert.ok(!pages.get('nobtn').includes('vto-on'));
  for (const [s, o] of [['rich?clean'], ['rich?still'], ['sold'], ['off'], ['nobtn'], ['rich', { bot: true }]]) { const p = await open(s, PC, o); await p.waitForTimeout(2600); assert.equal(await p.locator('.vto').count(), 0, s); assert.deepEqual(p.errors, [], s); await p.context().close(); }
  const plain = renderSite(buildConfig(LEAD, S)); assert.ok(!/vto-on|vto-p/.test(plain), 'в самом сайте показа нет');
});
test('Все шаблоны, телефон и компьютер', { skip: process.env.FAST === '1' }, async () => {
  const list = TEMPLATES.map((t) => t.id);
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let id; (id = list.shift()); ) {
      put('t-' + id, { kind: id }, (c) => { c.theme = { ...c.theme, layout: id }; if (id.charCodeAt(1) % 2) c.meta.styles = false; });
      for (const [v, view] of [['тел', PHONE], ['пк', PC]]) { const p = await open('t-' + id, view), { said } = await follow(p, id + '-' + v); assert.ok(said.length >= 4, id + ': ' + said.join(' | ')); assert.deepEqual(p.errors, [], id); await p.context().close(); }
    }
  }));
});
