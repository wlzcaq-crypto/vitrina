// Поиск из бота от кнопки до итога: настоящая программа, Telegram, карты и поиск сайтов в Яндексе подменены (интернет не нужен).
// Запуск: node --test scripts/verify-bot-search.mjs
import { tgBody, tgResult, SCREEN } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bots-')), hook = path.join(dir, 'maps.mjs'), now = Date.now();
// на картах по 60 заведений на каждый запрос в каждом городе; у каждого пятого есть сайт
fs.writeFileSync(hook, `import { registerHooks } from 'node:module';
const src = (id) => \`export const available = async () => true; export const fetchDetails = async () => ({});
export async function* search({ city, query, maxItems = 30, accept, maxScan = 500, onePage }) {
  if (onePage) return;
  let n = 0;
  for (let i = 0; i < Math.min(60, maxScan); i++) {
    await new Promise((r) => setTimeout(r, 2));
    const key = city + query + i, tel = '79' + String([...key].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1e9, 7)).padStart(9, '0');
    const d = { source: '\${id}', extId: '\${id}:' + key, name: query + ' ' + city + ' ' + 'бвгдлмнп'[i >> 3] + 'а' + 'ртфкзжшс'[i & 7], city, address: 'ул. ' + key, point: null, rating: 4.9, reviews: 50, rubrics: [query], branchCount: 1, links: { dgis: '', yandex: '' }, contacts: { phones: [tel], website: i % 5 ? '' : 'http://site' + i + '.invalid/', other: [] }, contactsKnown: true, photos: [], goods: [], features: [], description: '' };
    if (accept && !accept(d)) continue;
    yield d;
    if (++n >= maxItems) return;
  }
}\`;
const SITES = \`export * from './findsite.js?real'; export const createSiteFinder = () => ({ blocked: false, find: async () => { await new Promise((r) => setTimeout(r, 8)); return {}; }, close: async () => {} });\`;
registerHooks({ load(url, ctx, next) { if (url.endsWith('/lib/findsite.js')) return { format: 'module', source: SITES, shortCircuit: true }; const m = /providers\\/(yandex|dgisweb)\\.js/.exec(url); return m ? { format: 'module', source: src(m[1] === 'yandex' ? 'yandex' : '2gis-web'), shortCircuit: true } : next(url, ctx); } });`);
const DB = path.join(dir, 'db.json');
const sent = [], queue = []; let uid = 1, mid = 100;
const tg = http.createServer((req, res) => {
  const b = []; req.on('data', (d) => b.push(d)); req.on('end', async () => {
    const m = req.url.split('/').pop().split('?')[0]; const j = await tgBody(Buffer.concat(b), req.headers['content-type']).catch(() => ({}));
    let result = true;
    if (m === 'getMe') result = { id: 1, username: 'test_bot' };
    else if (m === 'getUpdates') { for (let i = 0; i < 20 && !queue.length; i++) await new Promise((r) => setTimeout(r, 50)); result = queue.splice(0); }
    else if (SCREEN.includes(m)) { result = tgResult(m, Number(j.message_id) || ++mid); sent.push({ m, ...j, id: result.message_id }); }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, result }));
  });
}).listen(0); await new Promise((r) => tg.once('listening', r));
fs.writeFileSync(DB, JSON.stringify({ leads: { aaaa0001: { id: 'aaaa0001', name: 'кофейня Казань бат', status: 'new', source: 'yandex', extId: 'yandex:Казанькофейня1', city: 'Казань', address: 'ул. Казанькофейня1', contacts: { phones: [] }, touches: [], goods: [], createdAt: now, updatedAt: now } },
  settings: { tgToken: 'x', tgOwner: '27', tgEnabled: true, tgApi: 'http://127.0.0.1:' + tg.address().port, tgSearch: { city: 'Казань', queries: ['кофейня'], limit: 100, siteFilter: 'none', providers: ['yandex'] }, discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', 'file://' + hook, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, TG_API: 'http://127.0.0.1:' + tg.address().port, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_SITESEARCH: '1', VITRINA_NO_TERMS: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
after(() => { pc.kill('SIGTERM'); tg.close(); tg.closeAllConnections(); });
const until = async (f, what, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 50))) { const x = await f(); if (x) return x; } throw Error(`не дождались: ${what}\n${JSON.stringify(sent.slice(-3), null, 1)}\n${log.slice(-1500)}`); };
const wait = async (from, re, what = String(re)) => until(() => sent.slice(from).findLast((x) => re.test(x.text || '')), what);
const from = { id: 27 }, chat = { id: 27, type: 'private' };
const say = (text, re) => { const n = sent.length; queue.push({ update_id: uid++, message: { message_id: ++mid, chat, from, text } }); return wait(n, re); };
const tap = (m, label, re) => { const b = m.reply_markup.inline_keyboard.flat().find((x) => label.test(x.text)); assert(b, `нет кнопки ${label} в: ${m.reply_markup.inline_keyboard.flat().map((x) => x.text).join(' | ')}`); const n = sent.length; queue.push({ update_id: uid++, callback_query: { id: 'q' + uid, from, message: { message_id: m.id, chat }, data: b.callback_data } }); return wait(n, re); };
const leads = async () => { const r = await fetch(URL_ + '/api/state').then((x) => x.json()); return Object.values(r.leads); };

test('100 значит 100: два города, две категории, поровну, те, что в базе, не считаются', async () => {
  await until(() => fetch(URL_).then((r) => r.ok, () => 0), 'программа');
  let m = await say('🔍 Поиск', /Новый поиск/);
  assert.match(m.text, /до 100 новых заведений на весь поиск/); // прежние настройки подхватились
  m = await tap(m, /Города/, /В каких городах/); m = await say('самара', /Выбрано: Казань, Самара/);
  m = await tap(m, /Готово/, /Новый поиск/); m = await tap(m, /Кого ищем/, /Кого ищем<\/b>\nОткройте/);
  m = await tap(m, /^Красота/, /Красота/); m = await tap(m, /^барбершоп/, /кофейня, барбершоп/); m = await tap(m, /Готово/, /Новый поиск/);
  m = await tap(m, /Найти до 100/, /Поиск закончен/);
  assert.match(m.text, /Найдено новых: <b>100<\/b> из 100/); assert.match(m.text, /Уже были в базе: 1/);
  const all = (await leads()).filter((l) => l.id !== 'aaaa0001'); assert.equal(all.length, 100);
  const by = {}; for (const l of all) { const k = l.city + (/кофейня/.test(l.name) ? ' кофе' : ' барбер'); by[k] = (by[k] || 0) + 1; }
  assert.equal(Object.keys(by).length, 4); assert(Object.values(by).every((n) => n >= 10 && n <= 40), JSON.stringify(by)); // сайты проверяются вдогонку, поэтому не ровно по 25
});
test('не хватает: берёт всё, что есть, и объясняет; второй поиск встаёт следом и начинается сам', async () => {
  let m = await say('/search', /Новый поиск/); assert.match(m.text, /Казань, Самара/);
  m = await tap(m, /Сколько/, /Сколько заведений найти/); m = await say('200', /до 200 новых/);
  const n = sent.length; await tap(m, /Найти до 200/, /Идёт поиск/);
  m = await say('/search', /уже идёт поиск/); m = await tap(m, /Сколько/, /Сколько заведений/); m = await tap(m, /^10$/, /до 10 новых/);
  await tap(m, /Найти до 10/, /сразу после текущего/);
  m = await wait(n, /Поиск закончен[\s\S]*из 200/); assert.match(m.text, /Найдено новых: <b>91<\/b> из 200/); assert.match(m.text, /Не подошли: .*уже в базе/); // 4 × 48 без сайта, 100 уже взяли, одна была в базе
  m = await wait(n, /Поиск закончен[\s\S]*из 10\b/); assert.match(m.text, /<b>0<\/b> из 10/);
});
