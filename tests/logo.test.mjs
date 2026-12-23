// Логотип с сайта заведения: берём только настоящий, без фона, иначе в шапке остаётся название.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLogo } from '../lib/sitegen/logo-pixels.js';
import { applyBrand, brandColor, brandTheme, cleanLogoConfig, logoMode, brandHtml } from '../lib/sitegen/logo.js';
import { resolveTheme } from '../lib/sitegen/themes.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';
import { siteBrand } from '../lib/logo.js';

// холст: bg [r,g,b,a], paint(x, y) → цвет или null
const sheet = (w, h, bg, paint) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(paint(x, y) || bg, (y * w + x) * 4);
  return { d, w, h };
};
const WHITE = [255, 255, 255, 255], RED = [181, 18, 43, 255], NONE = [0, 0, 0, 0];
const alpha = (s, x, y) => s.d[(y * s.w + x) * 4 + 3];
// «буквы»: кольца с просветом внутри
const rings = (x, y) => { for (const cx of [40, 100, 160, 220]) { const r = Math.hypot(x - cx, y - 40); if (r < 24 && r > 14) return RED; } return null; };

test('белый фон убирается вместе с просветами в буквах, поля обрезаются', () => {
  const s = sheet(260, 80, WHITE, rings), r = cleanLogo(s);
  assert.equal(r.ok, true, r.why);
  assert.equal(alpha(s, 2, 2), 0); assert.equal(alpha(s, 40, 40), 0); assert.equal(alpha(s, 40, 21), 255);
  assert.ok(r.box.x >= 14 && r.box.w < 235 && r.box.h < 52);
  assert.equal(r.colors[0].hex, '#B5122B'); assert.equal(r.mono, true);
});
test('у цельной плашки белый рисунок внутри остаётся, одноцветной она не считается', () => {
  const s = sheet(200, 200, WHITE, (x, y) => { const r = Math.hypot(x - 100, y - 100); return r < 80 ? (Math.abs(x - 100) < 30 && Math.abs(y - 100) < 12 ? WHITE : RED) : null; });
  const r = cleanLogo(s);
  assert.equal(r.ok, true, r.why); assert.equal(alpha(s, 100, 100), 255); assert.equal(alpha(s, 3, 3), 0); assert.equal(r.mono, false);
});
test('прозрачный логотип не трогаем', () => {
  const s = sheet(260, 80, NONE, rings);
  assert.equal(cleanLogo(s).ok, true); assert.equal(alpha(s, 40, 21), 255);
});
test('фото, баннер, мелочь и пустота отбрасываются', () => {
  const noise = (x, y) => [(x * 7 + y * 3) % 256, (x * 3 + y * 11) % 256, (x * y) % 256, 255];
  assert.equal(cleanLogo(sheet(300, 120, WHITE, noise)).why, 'background');
  assert.equal(cleanLogo(sheet(300, 120, NONE, (x, y) => (x > 10 && x < 290 && y > 10 && y < 110 && (x + y) % 9 ? noise(x, y) : null))).why, 'photo');
  assert.equal(cleanLogo(sheet(30, 14, WHITE, rings)).why, 'small');
  assert.equal(cleanLogo(sheet(300, 80, WHITE, () => null)).ok, false);
  assert.equal(cleanLogo(sheet(900, 60, WHITE, (x, y) => (y > 15 && y < 45 && x > 10 && x < 890 && x % 4 ? RED : null))).why, 'shape');
});

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const logo = (hex, more = {}) => ({ src: PNG, w: 300, h: 75, mono: true, colors: [{ hex, share: 1 }], ...more });
const lead = { id: '1', name: 'Мята', kind: 'cafe', rubrics: [], city: 'Казань', contacts: { phones: ['79000001234'] } };

test('в настройки сайта попадает только наша очищенная картинка', () => {
  for (const src of ['https://a.test/l.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA") onload="x', '', null]) assert.equal(cleanLogoConfig({ ...logo('#000000'), src }), null);
  assert.ok(cleanLogoConfig(logo('#000000')));
});
test('логотип показываем, только если он читается на фоне', () => {
  assert.equal(logoMode(logo('#7A1F3D'), '#FFFFFF'), 'img');
  assert.equal(logoMode(logo('#FFFFFF'), '#FFFFFF'), 'ink');
  const two = logo('#FFFFFF', { mono: false, colors: [{ hex: '#FFFFFF', share: 0.7 }, { hex: '#F2B705', share: 0.3 }] });
  assert.equal(logoMode(two, '#FFFFFF'), ''); assert.equal(logoMode(two, '#14283F'), 'img');
  assert.match(brandHtml({ name: 'Мята', logo: two }, '#FFFFFF'), />Мята</);
  assert.match(brandHtml({ name: 'Мята', logo: logo('#7A1F3D') }, '#FFFFFF'), /<img[^>]+alt="Мята"/);
});
test('логотип виден на готовом сайте, без логотипа страница прежняя', () => {
  const cfg = buildConfig(lead, {});
  assert.ok(!/lg-i/.test(renderSite(cfg)));
  const html = renderSite(applyBrand(cfg, { logo: logo('#7A1F3D') }));
  assert.match(html, /class="lg-i"/); assert.ok(html.includes(PNG));
});
test('фирменный цвет: серый и чёрный не берём, спорящий фон заменяем светлым оттенком', () => {
  assert.equal(brandColor(logo('#222222')), ''); assert.equal(brandColor(logo('#B5122B')), '#B5122B');
  assert.equal(brandColor(logo('#222222'), '#0B6E99'), '#0B6E99');
  assert.ok(!brandTheme({}, '#FFFFFF', '#B5122B').bg);
  assert.match(brandTheme({}, '#CDEBE3', '#B5122B').bg, /^#F/i);
});

const tab = (scan) => (fn) => fn({ send: async () => ({}), navigate: async () => {}, waitFor: async () => 1, evaluate: async (src) => (String(src).includes('scanSite') ? scan : src.includes('BAD!') ? { ok: false, why: 'photo' } : { ok: true, logo: logo('#B5122B') }) });
const scan = (logos) => ({ url: 'https://www.myata.test/', logos, theme: '', photos: [] });
test('с сайта берём первого кандидата, который прошёл проверку, иначе честно говорим почему нет', async () => {
  const load = async (s) => s;
  let r = await siteBrand('https://myata.test', 'Мята', { page: tab(scan([{ src: 'BAD!', score: 12, why: [] }, { src: 'ok', score: 9, why: [] }])), load });
  assert.equal(r.logo.from, 'myata.test'); assert.equal(r.color, '#B5122B'); assert.equal(r.tried.length, 2);
  r = await siteBrand('https://myata.test', 'Мята', { page: tab(scan([{ src: 'BAD!', score: 12, why: [] }])), load });
  assert.equal(r.logo, null); assert.equal(r.why, 'photo');
  r = await siteBrand('https://myata.test', 'Мята', { page: tab(scan([])), load });
  assert.equal(r.logo, null); assert.equal(r.why, 'none');
});

test('плохо видный логотип: фон подбирается под него', () => {
  const kinds = ['repair', 'windows', 'furniture', 'dental', 'barber'];
  const real = [
    [['#17161C', 0.69], ['#F9F9F9', 0.19], ['#B6B6B8', 0.04]], // тёмные буквы со светлой каймой
    [['#DAB166', 0.59], ['#FFFFFF', 0.24], ['#3C5561', 0.17]], // золото с белой подписью, сделан для тёмного сайта
    [['#E97426', 0.52], ['#000000', 0.23], ['#FBF9F9', 0.08], ['#EE9679', 0.07]],
  ];
  for (const kind of kinds) for (const colors of real) {
    const l = logo('#000000', { mono: false, colors: colors.map(([hex, share]) => ({ hex, share })) });
    const cfg = applyBrand(buildConfig({ ...lead, kind }, {}), { logo: l, color: brandColor(l) });
    const { bg } = resolveTheme(cfg.theme, cfg.kind).pal;
    assert.equal(logoMode(l, bg), 'img', `${kind} ${colors[0][0]} на ${bg}`);
  }
});
