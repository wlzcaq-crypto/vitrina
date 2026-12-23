import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fakeHub, SECRET } from './fake-hub.mjs';

const id = (c) => c.repeat(24);
const ME = id('a'), BOB = id('b'), EVE = id('c');
const ping = (h, i, ip, o = {}) => h.call('u', { i, v: '0.5.4', o: 'win32', h: 'PC-' + i[0], ...o }, { ip, headers: { 'x-vercel-ip-city': encodeURIComponent('Казань'), 'x-vercel-ip-country': 'RU' } });
const act = (h, d) => h.call('u', { do: d }, { key: SECRET });
async function rig() {
  const h = fakeHub();
  h.H('cfg').set('tgToken', 'fake').set('tgChat', '42');
  assert.equal((await h.call('sync', { author: ME }, { key: SECRET })).author, true);
  await ping(h, ME, '9.9.9.9');
  return h;
}
const stored = (h, i) => JSON.parse(h.H('us').get(i));

test('чужой сборщик: отметки не принимает, список не показывает', async () => {
  const h = fakeHub();
  assert.deepEqual(await ping(h, BOB, '1.1.1.1'), { code: 200, ok: false, reason: 'off' });
  assert.equal(h.H('us').size, 0);
  assert.match((await act(h, 'us:0')).text, /только у автора/);
});

test('отметка: сведения, одно уведомление, без ключа список закрыт', async () => {
  const h = await rig();
  assert.equal(h.sent.length, 0, 'о себе не пишем');
  assert.equal((await ping(h, BOB, '1.1.1.1', { h: '<b>Боб</b>' })).blocked, false);
  await ping(h, BOB, '1.1.1.2', { h: '<b>Боб</b>' });
  assert.equal(h.sent.length, 1);
  assert.match(h.sent[0].text, /Казань, RU[\s\S]*1\.1\.1\.1/);
  const u = stored(h, BOB);
  assert.deepEqual([u.ip, u.c, u.o, u.v], ['1.1.1.2', 'Казань', 'win32', '0.5.4']);
  assert.match((await act(h, 'us:0')).text, /всего: <b>2<\/b>/);
  assert.match((await act(h, 'uc:' + BOB)).text, /&lt;b&gt;Боб/);
  assert.equal((await h.call('u', { do: 'us:0' })).code, 401);
  assert.equal((await h.call('u', { do: 'uB:' + BOB })).code, 401);
  assert.equal((await ping(h, 'плохой', '1.1.1.1')).code, 400);
});

test('скачивания: сумма по системам, раз в час, без ответа GitHub список работает', async () => {
  const h = await rig();
  const files = (o) => Object.entries(o).map(([name, download_count]) => ({ name, download_count }));
  assert.doesNotMatch((await act(h, 'us:0')).text, /Скачали/);
  h.gh.releases = [
    { tag_name: 'v0.6.0', draft: true, assets: files({ 'Vitrina-Setup.exe': 99 }) },
    { tag_name: 'v0.5.5', assets: files({ 'Vitrina-Setup.exe': 6, 'Vitrina-Setup-0.5.5.exe': 2, 'Vitrina-mac-x64.dmg': 1, 'Vitrina-linux-amd64.deb': 1, 'Vitrina-linux-x86_64.AppImage': 3 }) },
    { tag_name: 'v0.5.4', assets: files({ 'Vitrina-Setup.exe': 10 }) },
  ];
  const { text } = await act(h, 'us:0');
  assert.match(text, /Скачали 0\.5\.5: Windows 8, Mac 1, Linux 4\nЗа всё время: Windows 18, Mac 1, Linux 4/);
  const n = h.gh.asked;
  await act(h, 'us:0');
  assert.equal(h.gh.asked, n);
});

test('сообщение от закрытого: в бот, в карточку, до 5 в сутки, пропадает при возврате', async () => {
  const h = await rig();
  await ping(h, BOB, '1.1.1.1'); await ping(h, EVE, '2.2.2.2');
  const write = (i, ip, appeal) => h.call('u', { i, appeal }, { ip });
  assert.equal((await write(BOB, '1.1.1.1', 'пустите')).reason, 'open', 'доступ открыт: писать не о чем');
  await act(h, 'uB:' + BOB + ':ip');
  const n = h.sent.length;
  assert.equal((await write(BOB, '1.1.1.1', '  Это <b>Боб</b>  ')).appeal, true);
  assert.equal(h.sent.length, n + 1);
  assert.match(h.sent[n].text, /PC-b, Казань, RU\n\nЭто <b>Боб<\/b>$/);
  assert.deepEqual(h.sent[n].reply_markup.inline_keyboard[0].map((b) => b.callback_data), ['uc:' + BOB, 'uU:' + BOB]);
  assert.match((await act(h, 'uc:' + BOB)).text, /Написал[\s\S]*Это &lt;b&gt;Боб/);
  assert.equal((await write(EVE, '1.1.1.1', 'и я')).appeal, true, 'закрыт по IP: тоже может написать');
  assert.equal((await write(BOB, '1.1.1.1', '   ')).reason, 'empty');
  for (let i = 0; i < 4; i++) await write(BOB, '1.1.1.1', 'ещё');
  assert.equal((await write(BOB, '1.1.1.1', 'шестое')).reason, 'many');
  await act(h, 'uU:' + BOB);
  await act(h, 'uB:' + BOB);
  assert.doesNotMatch((await act(h, 'uc:' + BOB)).text, /Написал/);
});

test('закрыть и вернуть: только компьютер', async () => {
  const h = await rig();
  await ping(h, BOB, '1.1.1.1'); await ping(h, EVE, '1.1.1.1');
  assert.match((await act(h, 'uq:' + BOB)).text, /заходят ещё: 1/);
  assert.equal((await act(h, 'uB:' + BOB)).toast, 'Доступ закрыт');
  assert.equal((await ping(h, BOB, '5.5.5.5')).blocked, true, 'смена IP не помогает');
  assert.equal((await ping(h, EVE, '1.1.1.1')).blocked, false);
  assert.equal((await act(h, 'uU:' + BOB)).toast, 'Доступ открыт');
  assert.equal((await ping(h, BOB, '1.1.1.1')).blocked, false);
});

test('бан на срок: дата видна, сам снимается, насовсем без даты', async () => {
  const h = await rig(), day = 864e5;
  await ping(h, BOB, '1.1.1.1');
  assert.deepEqual((await act(h, 'uq:' + BOB)).kb.flat().map((b) => b.callback_data).filter((x) => x.startsWith('uB')).map((x) => x.slice(28)), ['1', '1:ip', '7', '7:ip', '30', '30:ip', '0', '0:ip']);
  assert.match((await act(h, 'uB:' + BOB + ':7:ip')).text, /откроется сам/);
  const r = await ping(h, BOB, '1.1.1.1');
  assert.ok(r.blocked && Math.abs(r.until - Date.now() - 7 * day) < 5000);
  assert.ok(Math.abs(JSON.parse(h.H('ubi').get('1.1.1.1')).until - Date.now() - 7 * day) < 5000);
  // срок вышел
  h.H('ub').set(BOB, JSON.stringify({ at: 1, until: Date.now() - 1 })); h.H('ubi').clear();
  assert.equal((await ping(h, BOB, '1.1.1.1')).blocked, false);
  assert.doesNotMatch((await act(h, 'uc:' + BOB)).text, /Доступ закрыт/);
  assert.equal(h.H('ub').size, 0);
  assert.match((await act(h, 'uB:' + BOB + ':0')).text, /насовсем/);
  assert.equal((await ping(h, BOB, '1.1.1.1')).until, 0);
});

test('закрыть с IP: новая установка тоже закрыта, срок 30 дней, возврат снимает всё', async () => {
  const h = await rig();
  await ping(h, BOB, '1.1.1.1');
  await act(h, 'uB:' + BOB + ':ip');
  assert.equal((await ping(h, EVE, '1.1.1.1')).blocked, true);
  assert.match((await act(h, 'uc:' + EVE)).text, /такой же IP/);
  const ban = JSON.parse(h.H('ubi').get('1.1.1.1'));
  h.H('ubi').set('1.1.1.1', JSON.stringify({ ...ban, until: Date.now() - 1 }));
  assert.equal((await ping(h, EVE, '1.1.1.1')).blocked, false, 'срок вышел');
  h.H('ubi').set('1.1.1.1', JSON.stringify(ban));
  await ping(h, BOB, '7.7.7.7');
  await act(h, 'uU:' + BOB);
  assert.equal(h.H('ubi').size + h.H('ub').size, 0);
});

test('себя закрыть нельзя: ни по номеру, ни по IP', async () => {
  const h = await rig();
  assert.match((await act(h, 'uB:' + ME + ':ip')).toast, /Себе/);
  await ping(h, BOB, '9.9.9.9');
  assert.match((await act(h, 'uq:' + BOB)).text, /По IP закрыть нельзя/);
  await act(h, 'uB:' + BOB + ':ip');
  assert.equal(h.H('ubi').size, 0);
  h.H('ubi').set('9.9.9.9', JSON.stringify({ until: Date.now() + 1e9 })); h.H('ub').set(ME, '{}');
  assert.equal((await ping(h, ME, '9.9.9.9')).blocked, false);
});

test('накрутка, срок хранения, отзыв согласия', async () => {
  const h = await rig();
  for (let i = 0; i < 20; i++) await ping(h, (i + 16).toString(16).padStart(24, '0'), '3.3.3.3');
  assert.equal(h.H('us').size, 11);
  for (let i = 0; i < 60; i++) await ping(h, BOB, '3.3.3.3');
  assert.equal((await ping(h, BOB, '3.3.3.3')).code, 429);

  await ping(h, BOB, '4.4.4.4');
  await act(h, 'uB:' + BOB);
  h.H('us').set(BOB, JSON.stringify({ ...stored(h, BOB), l: Date.now() - 91 * 864e5 }));
  await h.call('cron', {}, { key: SECRET });
  assert.ok(!h.H('us').has(BOB), 'через 90 дней сведения удалены');
  assert.ok((await act(h, 'uc:' + BOB)).kb.flat().some((b) => b.callback_data === 'uU:' + BOB), 'вернуть доступ всё ещё можно');

  await ping(h, EVE, '4.4.4.4');
  assert.equal((await h.call('u', { i: EVE, del: 1 })).ok, true);
  assert.ok(!h.H('us').has(EVE));
});

test('бот без компьютера: кнопка и список только в сборщике автора', async () => {
  const headers = { 'x-telegram-bot-api-secret-token': crypto.createHash('sha256').update(SECRET + ':tg').digest('hex') };
  const press = (h, data) => h.call('tg', { update_id: 1, callback_query: { id: 'q', from: { id: 42 }, data, message: { message_id: 3, chat: { id: 42, type: 'private' } } } }, { headers });
  const h = await rig();
  await press(h, 'cfg');
  assert.ok(JSON.stringify(h.sent).includes('us:0'));
  h.sent.length = 0;
  await press(h, 'us:0');
  assert.match(h.sent[0].text, /Пользователи Витрины/);
  const other = fakeHub();
  other.H('cfg').set('tgToken', 'fake').set('tgChat', '42');
  await press(other, 'cfg');
  assert.ok(other.sent.length && !JSON.stringify(other.sent).includes('us:0'));
});
