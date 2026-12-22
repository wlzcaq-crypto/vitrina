// Поиск одного заведения по телефону: настоящая программа и окно в браузере, карты подменены (интернет не нужен).
// Запуск: node --test scripts/verify-phone-find.mjs; снимок экрана: SHOT=файл.png
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-find-')), hook = path.join(dir, 'maps.mjs'), now = Date.now();
// вместо карт: Яндекс знает два заведения, 2ГИС то же первое; запросы пишем в файл
fs.writeFileSync(hook, `import { registerHooks } from 'node:module';
const src = (id) => \`import fs from 'node:fs';
export const available = async () => true; export const fetchDetails = async () => ({});
const P = [['Енот кофе', '79274554558', 'Казань', 55.8, ''], ['Гитара', '78432523452', 'Казань', 55.7, 'http://127.0.0.1:9/'], ['Чёрный список', '79990001122', 'Уфа', 54.7, '']];
export async function* search({ city, query }) {
  fs.appendFileSync(\${JSON.stringify(process.env.MAPS_LOG)}, JSON.stringify(['\${id}', city, query]) + '\\\\n');
  if (query === '79110000000') throw new Error('карта не открылась');
  for (const [name, tel, c, lat, website] of P) if (query === tel || (city === c && name.includes(query)))
    yield { source: '\${id}', extId: '\${id}:' + tel, name, city: c, address: 'ул. Мира, 1', point: { lat, lon: 49 }, rating: 4.9, reviews: 50, rubrics: ['Кофейня'], branchCount: 5, links: { dgis: '', yandex: '' }, contacts: { phones: [tel], website, telegram: '@x' + tel, other: [] }, contactsKnown: true, photos: [], goods: [], features: [], description: '' };
}\`;
registerHooks({ load(url, ctx, next) { const m = /providers\\/(yandex|dgisweb)\\.js/.exec(url); return m ? { format: 'module', source: src(m[1] === 'yandex' ? 'yandex' : '2gis-web'), shortCircuit: true } : next(url, ctx); } });`);
const lead = (id, name, tel, o) => [id, { id, name, status: 'new', source: 'manual', city: 'Казань', address: 'ул. ' + name, contacts: { phones: [tel] }, touches: [], goods: [], createdAt: now, updatedAt: now, ...o }];
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads: Object.fromEntries([lead('aaaa0001', 'Борода', '78432101010'), lead('aaaa0002', 'Отказник', '79171112233', { status: 'rejected' })]),
  blacklist: [{ id: 'b1', leadId: 'x', at: now, name: 'Чёрный список', keys: ['tel:9990001122'] }], settings: { provider: 'both', discordRpc: false, outreach: { watch: false, autoCheck: false } } }));
const LOG = path.join(dir, 'maps.log'); fs.writeFileSync(LOG, '');
const asked = () => fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map((x) => JSON.parse(x));
const PORT = 21000 + (process.pid % 20000), URL_ = 'http://127.0.0.1:' + PORT;
const pc = spawn(process.execPath, ['--import', 'file://' + hook, 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, MAPS_LOG: LOG, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_NO_TERMS: '1' } });
let log = ''; pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
const br = await chromium.launch({ args: ['--no-sandbox'] });
after(async () => { await br.close(); pc.kill('SIGTERM'); });
for (let i = 0; ; i++) { if (await fetch(URL_).then((r) => r.ok, () => 0)) break; if (i > 100) throw Error(log); await new Promise((r) => setTimeout(r, 200)); }
const page = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 });
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
await page.goto(URL_ + '/#/search'); await page.waitForSelector('#find-in', { timeout: 15000 });
const find = async (t, re) => { await page.fill('#find-in', t); await page.press('#find-in', 'Enter'); await page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#s-banner .summary')?.innerText || ''), re, { timeout: 45000 }).catch(async () => { throw Error(`«${t}»: ждали ${re}, а там: ${await page.innerText('#s-banner')}\n${log.slice(-800)}`); }); return page.innerText('#s-lv'); };

test('Из базы сразу, без карт, в любом виде; отказавшие тоже видны', async () => {
  for (const t of ['8 (843) 210-10-10', '+7 843 210 10 10', '210-10-10']) assert.match(await find(t, 'В базе .*1'), /Борода/, t);
  assert.match(await find('89171112233', 'В базе .*1'), /Отказник/);
  assert.deepEqual(asked(), []);
});
test('Нет в базе: ищет на обеих картах цифрами и без города, повтор из 2ГИС не двоит, сеть и сайт не мешают', async () => {
  assert.match(await find('+7 (927) 455-45-58', 'На картах .*: 1, новых в базе 1'), /Енот кофе/);
  assert.equal(await page.locator('#s-lv .lead').count(), 1); // от прошлого поиска ничего не осталось
  if (process.env.SHOT) await page.waitForTimeout(700);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.deepEqual(asked().slice(-2), [['yandex', '', '79274554558'], ['2gis-web', '', '79274554558']]);
  assert.match(await find('8 843 252 34 52', 'На картах .*новых в базе 1'), /Гитара/);
  await find('89274554558', 'В базе .*1');
  await page.click('[data-act=p-find-maps]');
  await page.waitForFunction(() => /На картах .*новых в базе 0/.test(document.querySelector('#s-banner .summary')?.innerText || ''));
});
test('Понятные ответы: нет такого, чёрный список, карта не открылась', async () => {
  await find('89991234567', 'ничего не нашлось'); await find('8 999 000 11 22', 'чёрном списке'); await find('8 911 000-00-00', 'прервался');
});
test('Строка поиска в «Воронке» понимает номер', async () => {
  await page.goto(URL_ + '/#/crm'); await page.waitForSelector('[data-f=q]'); await page.fill('[data-f=q]', '8 (843) 210-10-10');
  await page.waitForFunction(() => /^1 из/.test(document.querySelector('[data-shown]')?.textContent || ''));
  assert.deepEqual(bad, []);
});
