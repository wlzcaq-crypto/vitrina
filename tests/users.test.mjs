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

test('карточка: только добровольные сведения о системе, смена выбора и отсутствие истории адресов', async () => {
  const h = await rig();
  const s = { os: 'Windows 11', cpu: 'Test <CPU>', mem: 16, up: 125, extra: 'private' };
  await ping(h, BOB, '5.5.5.5', { s });
  assert.equal(stored(h, BOB).s, undefined);
  await ping(h, BOB, '7.7.7.7', { device: true, s });
  const u = stored(h, BOB);
  assert.deepEqual(u.s, { os: s.os, cpu: s.cpu, mem: 16, up: 125 });
  assert.equal(u.n, undefined);
  const t = (await act(h, 'uc:' + BOB)).text;
  assert.match(t, /Windows 11[\s\S]*Test &lt;CPU&gt;[\s\S]*16 ГБ[\s\S]*125 мин/);
  assert.ok(!t.includes('5.5.5.5'));
  await ping(h, BOB, '7.7.7.7');
  assert.equal(stored(h, BOB).s, undefined);
});

test('функции, сообщение, сброс ключа; себе и чужому сборщику нельзя', async () => {
  const h = await rig();
  await ping(h, BOB, '1.1.1.1');
  assert.deepEqual((await ping(h, BOB, '1.1.1.1')).off, []);
  await act(h, 'uF:' + BOB + ':send'); await act(h, 'uF:' + BOB + ':чужое');
  assert.deepEqual((await ping(h, BOB, '1.1.1.1')).off, ['send']);
  assert.match((await act(h, 'uc:' + BOB)).text, /Отключено: Рассылка/);
  await act(h, 'uF:' + BOB + ':send');
  assert.deepEqual((await ping(h, BOB, '1.1.1.1')).off, []);
  await act(h, 'uF:' + ME + ':send');
  assert.deepEqual((await ping(h, ME, '9.9.9.9')).off, []);
  assert.equal((await act(h, 'uw:' + BOB)).wait, BOB);
  await act(h, 'um:' + BOB + ':Привет: обновись <b>');
  const { msg } = await ping(h, BOB, '1.1.1.1');
  assert.equal(msg.t, 'Привет: обновись <b>');
  assert.match((await act(h, 'uc:' + BOB)).text, /ещё не прочитано[\s\S]*&lt;b&gt;/);
  assert.equal((await ping(h, BOB, '1.1.1.1', { seen: msg.id })).msg, undefined);
  assert.match((await act(h, 'uc:' + BOB)).text, /, прочитано/);
  const made = await act(h, 'uk:n'), key = made.text.match(/VT-[A-Z0-9-]+/)[0];
  assert.equal((await ping(h, BOB, '1.1.1.1', { k: key })).key, 'ok');
  assert.match((await act(h, 'uR:' + BOB)).toast, /сброшен/);
  assert.equal((await ping(h, BOB, '1.1.1.1', { k: key })).key, 'off');
  assert.equal((await ping(h, EVE, '2.2.2.2', { k: key })).key, 'ok', 'на другом компьютере ключ работает');
});

test('отзыв удаляет сведения, запреты остаются до снятия автором даже без карточки с данными', async () => {
  const h = await rig(), made = await act(h, 'uk:n'), key = made.text.match(/VT-[A-Z0-9-]+/)[0];
  await ping(h, BOB, '1.1.1.1', { k: key, device: true, s: { mem: 16 } });
  await act(h, 'uF:' + BOB + ':bot');
  await act(h, 'um:' + BOB + ':Проверка');
  await act(h, 'uR:' + BOB);
  await act(h, 'uB:' + BOB + ':7:ip');
  assert.ok((await h.call('u', { i: BOB, del: 1 })).ok);
  for (const table of ['us', 'umsg', 'ukq']) assert.equal(h.H(table).has(BOB), false, table);
  for (const table of ['ub', 'ubi', 'uk']) assert.doesNotMatch(JSON.stringify([...h.H(table).values()]), /PC-b/);
  assert.deepEqual(JSON.parse(h.H('ufn').get(BOB)), ['bot']);
  const card = await act(h, 'uc:' + BOB);
  assert.match(card.text, /Сведения об установке удалены/);
  assert.ok(buttons(card).includes('uf:' + BOB));
  assert.ok(buttons(card).includes('ur:' + BOB + ':allow:0'));
  await act(h, 'uU:' + BOB);
  h.db.set('un:1.1.1.1', 10);
  const again = await ping(h, BOB, '1.1.1.1', { k: key });
  assert.equal(again.key, 'off');
  assert.deepEqual(again.off, ['bot'], 'даже при лимите новых установок');
  assert.equal(h.H('us').has(BOB), false);
  const reset = await act(h, 'ur:' + BOB + ':allow:0');
  assert.match((await act(h, buttons(reset)[0])).toast, /можно снова ввести/);
  await act(h, 'uF:' + BOB + ':bot');
  assert.equal(h.H('ufn').has(BOB), false);
  assert.ok(!JSON.stringify([...h.H('uk').values()]).includes(BOB));
  assert.ok(!buttons(await act(h, 'us:0')).includes('uc:' + BOB));
  assert.equal((await ping(h, BOB, '1.1.1.1', { k: key })).key, 'ok');
});

const buttons = (screen) => screen.kb.flat().map((b) => b.callback_data);

test('IP по умолчанию выключены, ввод без частичных изменений, нормализация и точное сравнение', async () => {
  const h = await rig();
  assert.ok(buttons(await act(h, 'us:0')).includes('ui:l:0'));
  assert.match((await act(h, 'ui:l:0')).text, /выключен/);
  for (const invalid of ['192.0.2.0/24', 'vpn.example', '2001:db8::1%25', '[::1]:8080', '192.0.2.*', '999.99.99.99', '1.2.3', '2001:db8:::1']) {
    assert.match((await act(h, 'ui:save:192.0.2.1 ' + invalid)).toast, /неверный адрес/);
    assert.equal(h.H('udeny').size, 0);
  }
  const result = await act(h, 'ui:save:192.0.2.1, 2001:0DB8:0000::A\n::ffff:192.0.2.1;2001:db8::a');
  assert.match(result.toast, /Добавлено адресов: 2/);
  assert.deepEqual([...h.H('udeny').keys()], ['192.0.2.1', '2001:db8::a']);
  assert.equal((await ping(h, BOB, '192.0.2.1')).blocked, false);
  await act(h, 'ui:on');
  const n = h.sent.length;
  assert.equal((await ping(h, BOB, '::ffff:c000:201')).blocked, true);
  assert.equal((await ping(h, BOB, '192.0.2.1')).until, 0);
  assert.equal(h.sent.length, n + 1, 'об одном совпадении пишем один раз');
  assert.match(h.sent.at(-1).text, /списке запрещённых IP/);
  assert.equal((await ping(h, BOB, '192.0.2.10', { ip: '192.0.2.1' })).blocked, false);
  assert.equal((await ping(h, BOB, '', { ip: '192.0.2.1' })).blocked, false);
  assert.equal((await h.call('u', { i: BOB }, { ip: '', headers: { 'x-forwarded-for': '2001:DB8::A, 192.0.2.33' } })).blocked, true);
  assert.equal((await h.call('u', { i: BOB }, { ip: '192.0.2.33', headers: { 'x-forwarded-for': '192.0.2.1' } })).blocked, false);
  assert.equal((await ping(h, EVE, '2001:db8::A')).blocked, true);
  assert.equal((await ping(h, EVE, '2001:db8::a0')).blocked, false);
  await act(h, 'ui:off');
  assert.equal((await ping(h, EVE, '2001:db8::A')).blocked, false);
  assert.equal(h.H('udeny').size, 2);
});

test('только автор управляет списком и не может закрыть собственный адрес', async () => {
  const h = await rig(), other = fakeHub();
  assert.equal((await h.call('u', { do: 'ui:save:192.0.2.10' })).code, 401);
  assert.match((await act(other, 'ui:save:192.0.2.10')).text, /только у автора/);
  assert.match((await act(h, 'ui:save:192.0.2.10 ::ffff:9.9.9.9')).toast, /Ваш текущий IP/);
  assert.equal(h.H('udeny').size + other.H('udeny').size, 0);
  await act(h, 'ui:save:2001:db8::1');
  await ping(h, ME, '2001:0db8::1');
  assert.match((await act(h, 'ui:on')).toast, /Ваш текущий IP/);
  await ping(h, ME, '192.0.2.11');
  await act(h, 'ui:on');
  assert.equal((await ping(h, ME, '2001:db8::1')).blocked, false, 'автор перешёл на закрытый IP');
  assert.equal((await h.call('u', { i: ME, want: 'я' }, { ip: '2001:db8::1' })).open, true);
  assert.equal((await ping(h, BOB, '2001:db8::1')).blocked, true);
});

test('апелляция из списка, ручной запрет и срок не заменяют друг друга', async () => {
  const h = await rig(), ip = '2001:db8::f';
  await ping(h, BOB, ip);
  await act(h, 'uB:' + BOB + ':7:ip');
  await act(h, 'ui:save:' + ip);
  await act(h, 'ui:on');
  assert.equal((await ping(h, BOB, ip)).until, 0);
  assert.equal((await h.call('u', { i: BOB, appeal: 'Разрешите вход' }, { ip })).appeal, true);
  assert.match(h.sent.at(-1).text, /Запрещённый IP: 2001:db8::f/);
  assert.equal(h.sent.at(-1).reply_markup.inline_keyboard[0][1].callback_data, 'ui:d:' + ip);
  assert.match((await act(h, 'uU:' + BOB)).toast, /остаётся/);
  assert.equal((await ping(h, BOB, ip)).blocked, true);
  assert.match((await act(h, 'uc:' + BOB)).text, /списку запрещённых IP[\s\S]*Разрешите вход/);
  const confirm = await act(h, 'ui:d:' + ip);
  assert.equal(h.H('udeny').size, 1, 'сначала подтверждение');
  assert.ok(buttons(confirm).includes('ui:remove:' + ip));
  await act(h, 'ui:remove:' + ip);
  assert.equal(h.db.has('uap:' + BOB), false);
  assert.equal((await ping(h, BOB, ip)).blocked, false);
  await act(h, 'uB:' + BOB + ':7:ip');
  await act(h, 'ui:save:' + ip);
  await act(h, 'ui:off');
  assert.ok((await ping(h, BOB, ip)).until > Date.now());
  assert.equal((await ping(h, EVE, ip)).blocked, true);
});

test('ключ, запрос, установщик и обновление проверяют запрет, уже выданный ключ остаётся', async () => {
  const h = await rig(), ip = '192.0.2.4';
  await act(h, 'uk:M:all');
  const key = (await act(h, 'uk:n')).text.match(/VT-[A-Z0-9-]+/)[0];
  assert.equal((await ping(h, BOB, ip, { k: key })).key, 'ok');
  await ping(h, EVE, ip);
  await h.call('u', { i: EVE, want: 'Вход' }, { ip });
  await act(h, 'ui:save:' + ip);
  await act(h, 'ui:on');
  assert.equal((await ping(h, BOB, ip, { k: key })).blocked, true);
  assert.equal((await h.call('u', { i: EVE, want: 'Вход' }, { ip })).reason, 'blocked');
  assert.match((await act(h, 'uk:y:' + EVE)).toast, /снимите запрет/);
  assert.equal((await h.call('up', { i: BOB, k: key }, { ip })).reason, 'blocked');
  assert.equal((await h.call('up', {}, { method: 'GET', query: '?k=' + key, ip })).code, 403);
  assert.equal(h.gh.asked, 0);
  await act(h, 'ui:off');
  assert.equal((await ping(h, BOB, ip, { k: key })).key, 'ok');
  assert.equal((await act(h, 'uk:y:' + EVE)).toast, 'Одобрено');
  assert.equal((await ping(h, EVE, ip, { q: 1 })).key, 'ok');
});

test('включение входа по ключу не одобряет запрещённые установки и не отменяет сброс', async () => {
  const h = await rig(), ip = '192.0.2.33', made = await act(h, 'uk:n');
  const key = made.text.match(/VT-[A-Z0-9-]+/)[0], keyId = buttons(made).find((b) => b.startsWith('uk:off:')).slice(7);
  await ping(h, BOB, ip);
  await ping(h, EVE, '192.0.2.44', { k: key });
  await act(h, 'uR:' + EVE);
  await act(h, 'ui:save:' + ip);
  await act(h, 'ui:on');
  await act(h, 'uk:M:all');
  await act(h, 'ui:off');
  await act(h, 'uk:M:all');
  assert.equal((await ping(h, BOB, ip, { q: 1 })).key, '');
  assert.equal((await ping(h, EVE, ip, { q: 1, k: key })).key, 'off');
  await act(h, 'uk:d:' + keyId);
  assert.equal(h.H('uk').size, 0);
  assert.equal((await ping(h, EVE, ip, { q: 1, k: key })).key, 'off');
  assert.equal((await ping(h, EVE, ip, { q: 1, k: 'VT-AAAA-AAAA-AAAA-AAAA' })).key, 'bad');
});

test('бот без компьютера принимает список только от владельца и умеет отменять ввод', async () => {
  const h = await rig();
  const headers = { 'x-telegram-bot-api-secret-token': crypto.createHash('sha256').update(SECRET + ':tg').digest('hex') };
  let update = 0;
  const send = (u) => h.call('tg', { update_id: ++update, ...u }, { headers });
  const chat = { id: 42, type: 'private' };
  const tap = (data, id = 42) => send({ callback_query: { id: 'q', from: { id }, data, message: { message_id: 3, chat } } });
  const say = (text, id = 42) => send({ message: { from: { id }, chat, text } });
  await tap('ui:add', 77);
  assert.equal(h.db.has('wait'), false);
  await tap('ui:add');
  await say('192.0.2.3', 77);
  assert.equal(h.H('udeny').size, 0);
  await say('192.0.2.3\n2001:DB8::20');
  assert.deepEqual([...h.H('udeny').keys()], ['192.0.2.3', '2001:db8::20']);
  await tap('ui:on');
  assert.equal((await ping(h, BOB, '192.0.2.3')).blocked, true);
  await tap('ui:add');
  await tap('ui:l:0');
  assert.equal(h.db.has('wait'), false);
});
