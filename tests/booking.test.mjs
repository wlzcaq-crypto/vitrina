// Запись на сайте: форма без мессенджера, честные оценки мастеров и приём заявок на хостинге (zayavka.php).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { spawn, spawnSync } from 'node:child_process';
import { renderSite } from '../lib/sitegen/render.js';
import { rateStaff } from '../lib/sitegen/quotes.js';
import { masterMark } from '../lib/sitegen/booking.js';
import { buildHosting } from '../lib/hosting.js';

const cfg = (x = {}) => ({ v: 2, kind: 'barber', name: "Борода 'и' Ко", city: 'Екатеринбург', phone: '+7 (900) 000-00-00', socials: { telegram: 'https://t.me/x', whatsapp: 'https://wa.me/79000000000' }, theme: { layout: 'barber' }, hours: [{ d: 'Ежедневно', t: '10:00–21:00' }], services: [{ name: 'Стрижка', price: '1500' }], staff: [{ name: 'Илья', role: 'Барбер' }, { name: 'Марк', role: 'Барбер' }], meta: { ribbon: true }, ...x });

test('на демо заявка не ведёт в мессенджер', () => {
  for (const mood of ['calm', 'bright']) {
    const h = renderSite(cfg({ theme: { layout: 'barber', mood }, meta: { ribbon: true, styles: false } })), form = h.match(/<form class="bf[\s\S]*?<\/form>/)[0];
    assert.match(form, /data-send="site"/);
    assert.doesNotMatch(form, /wa\.me|t\.me|data-live|soglasie/);
    assert.match(form, /data-busy/);
    assert.doesNotMatch(h, /открывает ваш мессенджер|Откроется чат/);
  }
  assert.doesNotMatch(renderSite(cfg({ kind: 'bakery', theme: { layout: 'bakery' } })).match(/<form class="bf[\s\S]*?>/)[0], /data-busy/);
});

test('оценка мастера считается по всем отзывам, где он назван', () => {
  const r = rateStaff([{ name: 'Илья' }, { name: 'Марк' }, { name: 'Олег' }], [
    { text: 'Стригся у Ильи', rating: 5 }, { text: 'Илья опоздал', rating: 2 }, { text: 'Илья молодец', rating: 5 }, { text: 'Марк хорош', rating: 5 }, { text: 'Илья и Марк', rating: 1 }, { text: 'Всё понравилось', rating: 5 },
  ]);
  assert.deepEqual(r, [{ name: 'Илья', said: 3, stars: 4 }, { name: 'Марк', said: 1, stars: 5 }, { name: 'Олег' }]);
  assert.deepEqual(masterMark(r[0]), ['4,0 из 5', '3 отзыва']);
  assert.deepEqual(masterMark(r[1]), ['', '1 отзыв']);
  assert.deepEqual(masterMark(r[2]), []);
});

const hasPhp = spawnSync('php', ['-v']).status === 0 && spawnSync('openssl', ['version']).status === 0;
test('настоящий сайт: заявка, занятость, доставка, оценка', { skip: !hasPhp && 'нет php' }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vhost-'));
  const { code } = await buildHosting({ lead: { city: 'Екатеринбург' }, config: cfg(), dir, fetchFn: async () => { throw new Error('net'); } });
  assert.equal((await buildHosting({ lead: {}, config: cfg(), dir, code })).code, code);
  const site = path.join(dir, 'Сайт для хостинга', 'сайт'), html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  assert.match(html, /data-live="zayavka.php"/);
  assert.doesNotMatch(html, /Демо-верс|vercel|__site_styles/);
  assert.match(fs.readFileSync(path.join(site, 'zayavka-config.php'), 'utf8'), /'name' => 'Борода \\'и\\' Ко'/);
  assert.ok(fs.statSync(path.join(dir, 'Сайт для хостинга.zip')).size > 5000);

  // поддельный Telegram по https и почта в файл
  const key = path.join(dir, 'k.pem'), crt = path.join(dir, 'c.pem'), mail = path.join(dir, 'mail.txt'), sent = [];
  spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost']);
  let say = '', down = false;
  const tg = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (q, s) => {
    let b = ''; q.on('data', (x) => (b += x)).on('end', () => {
      const m = q.url.split('/').pop(), p = new URLSearchParams(b);
      if (down) { s.statusCode = 500; return s.end('{}'); }
      if (m === 'sendMessage') sent.push([p.get('chat_id'), p.get('text')]);
      s.end(JSON.stringify({ ok: true, result: m === 'getMe' ? { username: 'my_bot' } : m === 'getUpdates' ? [{ message: { text: say, chat: { id: 777 }, from: { first_name: 'Анна' } } }] : {} }));
    });
  });
  await new Promise((ok) => tg.listen(0, ok));
  const port = 20000 + (process.pid % 20000), at = `http://localhost:${port}/zayavka.php`;
  const srv = spawn('php', ['-d', `sendmail_path=cat >> ${mail}`, '-S', `localhost:${port}`, '-t', site], { stdio: 'ignore', env: { ...process.env, https_proxy: '', HTTPS_PROXY: '' } });
  t.after(() => { srv.kill(); tg.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { await fetch(at + '?busy=1'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  fs.copyFileSync(crt, path.join(site, 'zayavka-data', 'ca.pem'));

  let jar = '';
  const page = async (q = '', form = null) => {
    const r = await fetch(at + q, { redirect: 'manual', headers: { cookie: jar, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, ...(form ? { method: 'POST', body: new URLSearchParams(form) } : {}) });
    for (const c of r.headers.getSetCookie()) jar = c.split(';')[0];
    return { code: r.status, html: await r.text() };
  };
  const token = async () => (await page()).html.match(/name="csrf" value="(\w+)"/)[1];
  const act = async (f) => page('', { csrf: await token(), ...f });
  const lead = async (f) => { const r = await fetch(at, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Пётр <b>', phone: '+7 (912) 000-11-22', svc: 'Стрижка', agree: 1, text: 'Услуга: Стрижка\nТелефон: +7 (912) 000-11-22', ...f }) }); return [r.status, await r.json()]; };
  const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const busy = async () => (await (await fetch(at + '?busy=1')).json());

  // ответ приходит раньше, чем сервер закончил рассылку: перед правкой файла ждём, пока он освободится
  const idle = () => page('?soglasie');

  // вход
  assert.match((await page('', { csrf: 'нет', code, pass: 'длинный-пароль' })).html, /устарела/);
  assert.match((await act({ code: 'XXXX', pass: 'длинный-пароль' })).html, /Код не подошёл/);
  assert.equal((await act({ code, pass: 'длинный-пароль' })).code, 303);
  assert.match((await page()).html, /Заявки пока никуда не приходят/);
  // подключаем Telegram и почту
  assert.equal((await act({ do: 'token', ch: 'tg', token: '1:abc', base: `https://localhost:${tg.address().port}` })).code, 303);
  let p = (await page()).html;
  assert.doesNotMatch(p, /1:abc/);
  say = p.match(/код <b>(\d{6})<\/b>/)[1];
  assert.match((await act({ do: 'find', ch: 'tg' })).html, /Подключено: Анна/);
  await act({ do: 'mail', mail: 'owner@example.ru' });

  // заявка и занятость
  assert.equal((await lead({ agree: 0 }))[0], 400);
  assert.equal((await lead({ phone: '123' }))[0], 400);
  assert.equal((await lead({ date: '2020-01-01', time: '10:00' }))[0], 400);
  assert.deepEqual(await lead({ date: day, time: '14:00', master: 'Илья' }), [200, { ok: true }]);
  assert.deepEqual(await lead({ date: day, time: '14:00', master: 'Илья' }), [409, { ok: false, error: 'busy' }]);
  assert.deepEqual(await lead({ site: 'http://spam' }), [200, { ok: true }]);
  assert.deepEqual((await busy()).busy, { [day]: { Илья: ['14:00'] } });
  assert.equal((await lead({ date: day, time: '14:00' }))[0], 200); // свободен Марк
  assert.deepEqual((await busy()).busy[day]['*'], ['14:00']);
  assert.equal((await lead({ date: day, time: '14:00', master: 'Марк' }))[0], 409);
  const got = sent.filter((x) => x[1].startsWith('Заявка'));
  assert.equal(got.length, 2); assert.equal(got[0][0], '777');
  assert.match(fs.readFileSync(mail, 'utf8'), /To: owner@example\.ru/);

  // ссылка из сообщения: открытие ничего не меняет, кнопка меняет
  const link = got[0][1].match(/zayavka\.php(\?z=\w+&k=\w+)/)[1];
  assert.match((await page(link)).html, /Новая заявка/);
  assert.equal((await page(link.slice(0, -1) + 'z')).code, 404);
  await page(link, { st: 'ok', h: '2' });
  assert.deepEqual((await busy()).busy[day]['Илья'], ['14:00', '15:00']);
  assert.match((await page(link.replace('?z', '?o'))).html, /после визита/);
  await page(link, { st: 'no' });
  assert.equal((await busy()).busy[day]?.['Илья'], undefined);

  // закрыть день и открыть снова
  await act({ do: 'close', date: day, time: '', master: 'Марк' });
  assert.equal((await busy()).busy[day]['Марк'].length, 24);
  await act({ do: 'open', o: `${day}||Марк` });
  assert.equal((await busy()).busy[day]?.['Марк'], undefined);

  // мессенджер лежит: заявка остаётся, повтор уходит позже и не дублируется
  down = true;
  assert.equal((await lead({ date: day, time: '18:00' }))[0], 200);
  await busy();
  assert.match((await page()).html, /Не всем дошло/);
  down = false;
  await idle();
  const base = path.join(site, 'zayavka-data', 'baza.php'), raw = fs.readFileSync(base, 'utf8');
  assert.ok(raw.startsWith('<?php exit; ?>\n') && !raw.slice(15).includes('<'));
  fs.writeFileSync(base, raw.replace(/"last":\d+/g, '"last":1'));
  await busy(); await busy(); await idle();
  assert.equal(sent.filter((x) => x[1].startsWith('Заявка')).length, 3);
  assert.equal((fs.readFileSync(mail, 'utf8').match(/^To:/gm) || []).length, 3);

  // оценка после визита, один раз на заявку
  fs.writeFileSync(base, fs.readFileSync(base, 'utf8').replace('"st":"no"', '"st":"ok"').replaceAll(day, '2026-01-02'));
  await page(link.replace('?z', '?o'), { n: '4', t: 'Хорошо' });
  await page(link.replace('?z', '?o'), { n: '5', t: '' });
  assert.deepEqual((await busy()).rate, { Илья: { a: 5, n: 1 } });

  // база закрыта от чтения, спам упирается в предел, испорченный файл не затирается
  assert.equal(await (await fetch(`http://localhost:${port}/zayavka-data/baza.php`)).text(), '');
  let last = 0; for (let i = 0; i < 12; i++) last = (await lead({}))[0];
  assert.equal(last, 429);
  assert.match(await (await fetch(at + '?soglasie')).text(), /Согласие на обработку/);
  fs.writeFileSync(base, '<?php exit; ?>\noops');
  assert.equal((await lead({}))[0], 500);
  assert.match(fs.readFileSync(base, 'utf8'), /oops/);
});
