// Большая база: 900 карточек в воронке. База временная, сети нет.
// Проверяет, что рисуется только видимая часть, при прокрутке доходят все карточки,
// «Выбрать все» берёт всю базу, а смена статуса, поиск и плашки над списком работают.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-big-'));
const base = 'http://127.0.0.1:4397', N = 900;
const leads = {};
for (let i = 0; i < N; i++) {
  const id = 'big' + String(i).padStart(4, '0');
  leads[id] = {
    id, name: `Заведение ${i}`, status: i < 700 ? 'new' : 'work', notes: '', createdAt: 1e12 + i, updatedAt: 1e12 + i, source: 'yandex', kind: 'beauty', group: 'beauty',
    rubrics: ['Салон красоты'], city: 'Москва', address: `Улица, ${i}`, rating: 4.5, reviews: i, potential: i % 100, branchCount: 1, links: { yandex: '', dgis: '' },
    contacts: { phones: ['7999' + String(1000000 + i)], telegram: i % 2 ? 'user' + i : '' }, contactsKnown: true,
  };
}
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ leads, settings: {} }));
const app = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: '4397', NO_OPEN: '1', VITRINA_DATA_DIR: dir, VITRINA_REVIEW: '1', VITRINA_OFFLINE: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1' } });
const browser = await chromium.launch();
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/api/state')).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const count = (s) => page.locator(s).count();
  // прокрутить список до конца, пока он растёт
  const toEnd = (box, item) => page.evaluate(async ([b, it]) => {
    const el = document.querySelector(b);
    for (let i = 0, same = 0, last = 0; i < 400 && same < 5; i++) {
      el.scrollTop = el.scrollHeight;
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      const n = el.querySelectorAll(it).length;
      same = n === last ? same + 1 : 0;
      last = n;
    }
    return new Set([...el.querySelectorAll(it)].map((x) => x.dataset.id)).size;
  }, [box, item]);

  await page.goto(base + '/#/crm');
  await page.locator('.mini').first().waitFor();
  const col = '.col[data-status=new] .col-b';
  assert.ok((await count('.mini')) < 150, 'доска рисует все карточки сразу');
  assert.equal(await page.locator('.col[data-status=new] [data-n]').innerText(), '700');

  // карточка из глубины списка сменила статус: ушла в другую колонку, счётчики верные
  await page.evaluate(async () => {
    const s = await import('/js/state.js');
    await s.patch('big0099', { status: 'demo' });
  });
  await page.locator('.col[data-status=demo] .mini[data-id=big0099]').waitFor();
  await page.waitForFunction(() => document.querySelector('.col[data-status=new] [data-n]').textContent === '699');

  assert.equal(await toEnd(col, '.mini'), 699, 'доска: до конца дошли не все');
  // поиск находит то, что ещё не было нарисовано, и сбрасывает список к началу
  await page.fill('[data-f=q]', 'Заведение 650');
  await page.waitForFunction(() => document.querySelectorAll('.mini').length === 1);
  await page.fill('[data-f=q]', '');
  await page.waitForFunction(() => document.querySelectorAll('.mini').length > 20);
  assert.ok((await count('.mini')) < 150, 'после поиска рисуется всё сразу');

  for (const [mode, item] of [['cards', '.lead'], ['table', '.tbl tbody tr']]) {
    await page.click(`[data-act=mode][data-v=${mode}]`);
    await page.locator(item).first().waitFor();
    assert.ok((await count(item)) < 150, mode + ': рисуется всё сразу');
    await page.click('[data-act=sel-all]');
    assert.match(await page.locator('.selbar').innerText(), /Выбрано 900/);
    assert.equal(await toEnd('.lv .scroll', item), N, mode + ': до конца дошли не все');
    assert.equal(await count('.lv [data-act=pick][aria-checked=true]'), N, mode + ': дорисованные карточки не отмечены');
    await page.click('[data-act=b-clear]');
    assert.equal(await count('.lv [data-act=pick][aria-checked=true]'), 0);
  }

  // то, что раньше держалось на body:has(...): чат сдвигается от открытой карточки и возвращается
  const right = () => page.locator('.ai-fab').evaluate((e) => Math.round(innerWidth - e.getBoundingClientRect().right));
  const r0 = await right();
  await page.locator('.tbl [data-act=open-detail]').first().click();
  await page.waitForFunction(() => document.querySelector('#drawer.on'));
  await page.waitForTimeout(500);
  assert.ok((await right()) > r0 + 300, 'чат перекрыт карточкой');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  assert.equal(await right(), r0);
  assert.equal(await page.evaluate(() => document.body.dataset.route), 'crm');

  // body:has(...) заставляет пересчитывать стили всей страницы при каждой правке списка
  for (const f of fs.readdirSync(path.join(root, 'public/css')))
    assert.ok(!/(^|[\s,}])(body|html|:root|\.app)[^\s,{]*:has\(/m.test(fs.readFileSync(path.join(root, 'public/css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), f + ': body:has(...) тормозит большую воронку');
  assert.deepEqual(errors, []);
  console.log('PASS большая воронка: 900 карточек, доска, карточки и таблица');
} finally {
  await browser.close();
  app.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
