// Наблюдение за картами целиком: настоящая программа и настоящий браузер, а Яндекс Карты, 2ГИС и Telegram поддельные, наружу ничего не уходит.
// Linux: xvfb-run -a node scripts/verify-scout.mjs. Снимки экранов: SHOTS=папка. Нужен openssl.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import https from 'node:https';
import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-scout-')), data = path.join(dir, 'data');
fs.mkdirSync(data);
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=maps'], { stdio: 'ignore' });

const DAY = 864e5, iso = (d) => new Date(Date.now() - d * DAY).toISOString();
const firm = (id, name, days, o = {}) => ({ id: `${id}_x`, type: 'branch', name, name_ex: { primary: name }, org: { branch_count: 1 }, city_alias: 'kazan', address_name: 'Тестовая, ' + id, rubrics: [{ name: 'Барбершопы' }], point: { lat: 55 + id / 1000, lon: 49 }, reviews: { general_review_count: 1, general_rating: 5 }, dates: { created_at: iso(days) }, ...o });
const FIRMS = [firm(701, 'Борода и точка', 3), firm(702, 'С сайтом', 5), firm(703, 'Сеть усов', 6, { org: { branch_count: 9 } }), firm(704, 'Давний', 400)];
const groups = (id) => [{ contacts: [{ type: 'phone', value: '+7900000' + id, text: '+7 900 000-0' + id }, ...(id === 702 ? [{ type: 'website', url: 'https://usy-kazan.ru', value: 'https://usy-kazan.ru', text: 'usy-kazan.ru' }] : [])] }];
const asked = [];
const page = (body) => `<!doctype html><meta charset="utf-8"><title>Карты</title>${body}`;
const js = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const ya = (list) => list.map(([reviewId, text, rating, d]) => ({ reviewId, text, rating, updatedTime: iso(d) }));
const old50 = Array.from({ length: 50 }, (_, i) => ['o' + i, 'Хороший мастер, всё понравилось, приду ещё', 5, 200 + i]);
const maps = https.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (q, r) => {
  const u = decodeURIComponent(q.url), host = q.headers.host;
  if (!/favicon/.test(u)) asked.push(host + u);
  const send = (t, type = 'text/html; charset=utf-8') => { r.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*' }); r.end(t); };
  if (/byid/.test(u)) { const id = Number(u.match(/id=(\d+)/)[1]); return send(js({ result: { items: [{ ...FIRMS.find((f) => f.id.startsWith(id)), contact_groups: groups(id) }] } }), 'application/json'); }
  if (host === '2gis.ru' && /\/search\//.test(u)) {
    const sorted = /sort=opened_time/.test(u) ? FIRMS : [];
    const ent = Object.fromEntries(sorted.map((f) => [f.id, { data: f }]));
    return send(page(`<script>window.initialState=${js({ data: { search: { pagination: { k: { 1: { data: Object.keys(ent) } } }, profile: { k: { data: { total: 4, pages: 1 } } } }, entity: { profile: ent } } })}</script>
${sorted.map((f) => `<p><a href="/kazan/firm/${parseInt(f.id)}" onclick="event.preventDefault();fetch('https://catalog.api.2gis.ru/3.0/items/byid?id=${parseInt(f.id)}')">${f.name}</a></p>`).join('')}`));
  }
  if (host === '2gis.ru' && /801\/tab\/reviews/.test(u)) return send(page(`<script>window.initialState={};window.__REACT_QUERY_STATE__=${js({ queries: [{ queryKey: ['fetchEntityReviews', ['801']], state: { data: { pages: [{ items: [{ id: '55', text: 'Записаться невозможно, не смог записаться два дня подряд', rating: 2, date_created: iso(4) }, { id: '56', text: 'Не дозвониться, трубку не берут', rating: 1, date_created: iso(300) }] }] } } }] })}</script>`));
  if (host === '2gis.ru') return send(page('<script>window.initialState={}</script>'));
  if (host === 'yandex.ru' && /fetchReviews/.test(u)) return send(js({ data: { reviews: ya([['fresh', 'Хотела записать сына. Три дня звоню, невозможно дозвониться, трубку не берут.', 1, 1], ...old50.slice(0, 49)]) } }), 'application/json');
  if (host === 'yandex.ru' && /\/reviews\//.test(u)) return send(page(`<div class="business-reviews-card-view"><div class="rating-ranking-view" style="width:200px;height:30px" onclick="document.querySelector('#m').hidden=false">По умолчанию</div><div id="m" hidden><div class="rating-ranking-view__popup-line" onclick="fetch('/maps/api/business/fetchReviews?ajax=1&ranking=by_time')">По новизне</div></div></div><script type="application/json" class="state-view">${js({ stack: [{ results: { items: [{ type: 'business', reviewResults: { reviews: ya(old50) } }] } }] })}</script>`));
  send(page('<p>Ничего не нашлось</p>'));
});
await new Promise((r) => maps.listen(0, '127.0.0.1', r));

const tgSent = [];
const tg = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
    const m = q.url.split('/').pop(), p = b ? JSON.parse(b) : {};
    if (m === 'sendMessage') tgSent.push(p);
    const out = () => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ ok: true, result: m === 'getMe' ? { id: 1, username: 'x_bot', first_name: 'x' } : m === 'getUpdates' ? [] : { message_id: tgSent.length } })); };
    m === 'getUpdates' ? setTimeout(out, 1000) : out();
  });
});
await new Promise((r) => tg.listen(0, '127.0.0.1', r));

const real = process.env.VITRINA_BROWSER || (process.platform === 'linux' ? chromium.executablePath() : '');
assert.ok(real, 'укажите VITRINA_BROWSER');
const wrap = path.join(dir, 'browser');
fs.writeFileSync(wrap, `#!/bin/sh\nexec "${real}" --no-sandbox --no-proxy-server --ignore-certificate-errors --host-resolver-rules="MAP *:443 127.0.0.1:${maps.address().port}" "$@"\n`, { mode: 0o755 });

const base = { status: 'new', city: 'Казань', address: 'Мира, 1', rubrics: ['Барбершопы'], kind: 'barber', rating: 4.8, reviews: 60, contactsKnown: true, touches: [], goods: [], photos: [], createdAt: Date.now(), updatedAt: Date.now(), webSearch: { at: Date.now() } };
const leads = {
  ya1: { ...base, id: 'ya1', name: 'Локон', source: 'yandex', extId: 'ya:123', links: { yandex: 'https://yandex.ru/maps/org/lokon/123/' }, contacts: { phones: ['+79001112233'], whatsapp: '79001112233', other: [] } },
  gis1: { ...base, id: 'gis1', name: 'Усач', source: '2gis-web', extId: '2gis:801', address: 'Мира, 2', links: { dgis: 'https://2gis.ru/kazan/firm/801' }, contacts: { phones: ['+79001112244'], other: [] } },
  sent1: { ...base, id: 'sent1', name: 'Уже писали', source: 'yandex', extId: 'ya:9', address: 'Мира, 3', status: 'sent', touches: [{ at: Date.now() }], contacts: { phones: ['+79001112255'], other: [] } },
};
fs.writeFileSync(path.join(data, 'db.json'), JSON.stringify({ leads, searches: [{ at: 1, cities: ['Казань'], queries: ['барбершоп'] }], settings: { discordRpc: false, tgToken: '1:x', tgOwner: '5', tgVercel: false, tgApi: `http://127.0.0.1:${tg.address().port}`, outreach: { watch: false, autoCheck: false } } }));
const port = 21000 + (process.pid % 20000), U = `http://127.0.0.1:${port}`;
// день: ночью находки ждут утра
const clock = path.join(dir, 'clock.mjs');
fs.writeFileSync(clock, 'Date.prototype.getHours = () => 12;');
let log = '';
const app = spawn(process.execPath, ['--import', 'file://' + clock, 'server.js'], { cwd: root, env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1', VITRINA_DATA_DIR: data, VITRINA_APP_DIR: root, VITRINA_BROWSER: wrap } });
app.stdout.on('data', (d) => (log += d)); app.stderr.on('data', (d) => (log += d));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (p, body) => { const r = await fetch(U + p, body ? { method: 'POST', headers: { 'content-type': 'application/json', origin: U }, body: JSON.stringify(body) } : {}); return { status: r.status, body: await r.json() }; };
const done = async () => { for (let i = 0; i < 200; i++) { const v = (await call('/api/scout')).body; if (!v.manual) return v; await sleep(500); } throw new Error('слишком долго\n' + log); };
let ui;
try {
  for (let i = 0; ; i++) { try { await call('/api/state'); break; } catch (e) { if (i > 100) throw new Error(log); await sleep(100); } }
  let v = (await call('/api/scout')).body;
  assert.equal(v.on, false); assert.deepEqual(v.suggest, { cities: ['Казань'], queries: ['барбершоп'] });
  await call('/api/scout', { on: true, ...v.suggest });
  assert.equal((await call('/api/scout/run', {})).status, 200);
  v = await done();
  assert.equal(v.error, '', log); assert.equal(v.burst.done, 4, 'и отзывы самого новичка'); assert.equal(v.burst.found, 3);
  const all = (await call('/api/state')).body.leads, by = (n) => all.find((l) => l.name === n);
  assert.equal(all.length, 4, all.map((l) => l.name).join());
  assert.ok(by('Борода и точка').fresh.openedAt); assert.equal(by('Борода и точка').contacts.phones.length, 1);
  assert.equal(by('Локон').badReview.id, 'fresh'); assert.equal(by('Локон').badReview.theme, 'phone');
  assert.equal(by('Усач').badReview.id, '55'); assert.equal(by('Усач').badReview.theme, 'booking');
  assert.ok(!asked.some((x) => /byid\?id=70[34]/.test(x)), 'лишние карточки не открываем');
  for (let i = 0; i < 40 && tgSent.length < 3; i++) await sleep(250);
  const texts = tgSent.map((m) => m.text);
  assert.equal(texts.filter((t) => /Есть повод написать/.test(t)).length, 2, texts.join('\n---\n'));
  assert.match(texts.find((t) => /Локон/.test(t)), /невозможно дозвониться[\s\S]*<code>Здравствуйте![\s\S]*не смог до вас дозвониться/);
  assert.match(texts.find((t) => /Новые заведения/.test(t)), /Борода и точка/);
  assert.equal((await call('/api/state')).body.leads.find((l) => l.name === 'Локон').touches.length, 0, 'клиенту ничего не отправлено');

  ui = await chromium.launch({ executablePath: real, args: ['--no-sandbox'] });
  const pg = await ui.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => process.env.SHOTS && (await sleep(500), await pg.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }));
  await pg.goto(U + '/#/today');
  await pg.waitForSelector('.td-g.occasion .td-row');
  assert.equal(await pg.locator('.td-g.occasion .td-row').count(), 3); await shot('today');
  await pg.locator('.td-row', { hasText: 'Локон' }).locator('[data-act="td-go"]').click();
  await pg.waitForFunction(() => [...document.querySelectorAll('#drawer textarea')].some((x) => /в свежем отзыве/.test(x.value)), null, { timeout: 15000 }); await shot('message');
  await pg.goto(U + '/#/settings?s=search'); await pg.reload();
  await pg.waitForSelector('#sc-on'); await pg.locator('#scout-card').scrollIntoViewIfNeeded(); await shot('settings');
  await pg.fill('#sc-city', 'Сам'); await pg.press('#sc-city', 'Enter');
  await pg.waitForFunction(() => /Самара/.test(document.querySelector('#scout-card').textContent));
  await pg.selectOption('#sc-q', 'кафе');
  await pg.waitForFunction(() => /кафе/.test(document.querySelector('#scout-card .chips:nth-of-type(1)')?.parentElement.nextElementSibling?.textContent || ''));
  v = (await call('/api/scout')).body;
  assert.deepEqual([v.cities, v.queries], [['Казань', 'Самара'], ['барбершоп', 'кафе']]);
  await pg.click('#scout-card [data-sc="city-del"][data-v="Казань"]'); await sleep(300);
  assert.deepEqual((await call('/api/scout')).body.cities, ['Самара']);
  assert.deepEqual(errs, []);
  console.log('OK: новые заведения, отзывы Яндекса и 2ГИС, Telegram, «Сегодня», сообщение, настройки');
} finally {
  await ui?.close(); app.kill('SIGTERM'); maps.close(); maps.closeAllConnections?.(); tg.close(); tg.closeAllConnections?.();
}
process.exit(0);
