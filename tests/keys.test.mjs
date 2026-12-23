import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeHub, SECRET } from './fake-hub.mjs';

const id = (c) => c.repeat(24), ME = id('a'), BOB = id('b'), EVE = id('c');
const ping = (h, i, k, o = {}) => h.call('u', { i, k, v: '0.5.7', o: 'win32', h: 'PC-' + i[0], ...o }, { ip: '1.1.1.' + i.charCodeAt(0) });
const act = (h, d) => h.call('u', { do: d }, { key: SECRET, headers: { host: 'hub-x.vercel.app' } });
const up = (h, i, k, f) => h.call('up', { i, k, v: '0.5.7', ...(f ? { f } : {}) });
const asset = (n, name) => ({ id: n, name, size: 5, digest: 'sha256:' + 'a'.repeat(64), download_count: 0 });
const buttons = (r) => r.kb.flat().map((b) => b.callback_data);

async function rig() {
  const h = fakeHub();
  h.H('cfg').set('tgToken', 'fake').set('tgChat', '42');
  await h.call('sync', { author: ME }, { key: SECRET, headers: { host: 'hub-x.vercel.app' } });
  await ping(h, ME);
  h.gh.releases = [{ tag_name: 'v0.9.0', name: 'Витрина 0.9.0', body: 'новое', assets: [asset(1, 'Vitrina-Setup.exe'), asset(2, 'Vitrina-Setup-0.9.0.exe'), asset(3, 'Vitrina-mac-arm64.dmg')] }];
  h.gh.token = 'gh-secret';
  h.setEnv({ GH_TOKEN: 'gh-secret' });
  h.newKey = async () => { const r = await act(h, 'uk:n'); return { key: /VT-[A-Z0-9-]{19}/.exec(r.text)[0], kid: buttons(r).find((b) => b.startsWith('uk:off:')).slice(7), text: r.text }; };
  return h;
}

test('ключ: создан, введён, занят, добавлен компьютер', async () => {
  const h = await rig(), { key, kid, text } = await h.newKey();
  assert.match(text, /https:\/\/hub-x\.vercel\.app\/api\/up\?k=VT-/);
  assert.equal((await ping(h, BOB)).key, '');
  assert.equal((await ping(h, BOB, 'VT-AAAA-AAAA-AAAA-AAAA')).key, 'bad');
  assert.equal((await ping(h, BOB, ' ' + key.toLowerCase().replaceAll('-', ' '))).key, 'ok', 'регистр и пробелы не мешают');
  assert.equal((await ping(h, EVE, key)).key, 'full');
  assert.match((await act(h, 'uk:c:' + kid)).text, /PC-b<\/b> \(1 из 1\)/);
  assert.match((await act(h, 'uc:' + BOB)).text, /Ключ: …/);
  await act(h, 'uk:p:' + kid + ':2');
  assert.equal((await ping(h, EVE, key)).key, 'ok');
  await act(h, 'uk:p:' + kid + ':1');
  assert.match((await act(h, 'uk:c:' + kid)).text, /2 из 2/, 'меньше занятых сделать нельзя');
  assert.match((await act(h, 'uk:d:' + kid)).toast, /только отключить/);
});

test('отключить и включить; закрытый компьютер не переходит на новый с тем же ключом', async () => {
  const h = await rig(), { key, kid } = await h.newKey();
  await act(h, 'uk:p:' + kid + ':3');
  await ping(h, BOB, key);
  await act(h, 'uk:off:' + kid);
  assert.equal((await ping(h, BOB, key)).key, 'off');
  assert.equal((await up(h, BOB, key)).reason, 'off');
  await act(h, 'uk:on:' + kid);
  assert.equal((await ping(h, BOB, key)).key, 'ok');
  await act(h, 'uB:' + BOB);
  assert.equal((await ping(h, EVE, key)).key, 'off');
  assert.equal((await up(h, BOB, key)).reason, 'blocked');
  h.H('ub').set(BOB, JSON.stringify({ at: 1, until: Date.now() - 1 }));
  assert.notEqual((await up(h, BOB, key)).reason, 'blocked', 'срок бана вышел: обновления приходят');
  h.H('ub').set(BOB, JSON.stringify({ at: 1, until: Date.now() + 9e5 }));
  assert.equal((await up(h, BOB, key)).reason, 'blocked');
});

test('режим: по умолчанию выключен, автору ключ не нужен, видно, кого заденет', async () => {
  const h = await rig();
  assert.equal((await ping(h, BOB)).need, '');
  assert.match((await act(h, 'uk:m')).text, /Без ключа за неделю заходили: <b>1<\/b> \(PC-b\)/);
  await act(h, 'uk:M:all');
  assert.equal((await ping(h, EVE)).need, 'all', 'пришла уже после включения');
  assert.equal((await ping(h, ME)).key, 'ok');
  await act(h, 'uk:M:мусор');
  assert.equal((await ping(h, EVE)).need, 'all');
  await act(h, 'uk:M:no');
  assert.equal((await ping(h, EVE)).need, '');
  assert.equal((await h.call('u', { do: 'uk:n' })).code, 401, 'без ключа сборщика ключи не создать');
});

test('обновление: только с ключом, ссылка короткая, токен наружу не выходит', async () => {
  const h = await rig(), { key } = await h.newKey();
  assert.equal((await up(h, BOB)).reason, 'bad');
  assert.equal((await up(h, BOB, key)).reason, 'bad', 'ключ ещё не введён на этом компьютере');
  await ping(h, BOB, key);
  const r = await up(h, BOB, key);
  assert.equal(r.rel.version, '0.9.0');
  assert.equal((await up(h, BOB, key, 1)).url, h.gh.link);
  assert.equal((await up(h, BOB, key, 777)).reason, 'gone', 'только файлы последнего релиза');
  assert.equal((await up(h, ME)).ok, true);
  assert.ok(!JSON.stringify([r, h.sent]).includes('gh-secret'));
  h.gh.link = 'https://evil.example/x';
  assert.equal((await up(h, BOB, key, 1)).reason, 'github');
});

test('токен GitHub протух: прежний ответ остаётся, автору одно сообщение', async () => {
  const h = await rig();
  await up(h, ME);
  h.db.set('rel', JSON.stringify({ ...JSON.parse(h.db.get('rel')), at: 0 }));
  h.setEnv({ GH_TOKEN: 'old' });
  assert.equal((await up(h, ME)).rel.version, '0.9.0');
  await up(h, ME);
  assert.equal(h.sent.filter((x) => /не принял токен/.test(x.text)).length, 1);
});

test('страница скачивания: по ключу, без него нет', async () => {
  const h = await rig(), { key, kid } = await h.newKey();
  const get = (q) => h.call('up', undefined, { method: 'GET', query: q });
  const r = await get('?k=' + key);
  assert.match(r.html, /Витрина 0\.9\.0[\s\S]*Windows[\s\S]*Mac на M1/);
  assert.ok(!/Linux/.test(r.html), 'чего нет в релизе, не предлагаем');
  const f = await get('?k=' + key + '&f=win');
  assert.deepEqual([f.code, f.location], [302, h.gh.link]);
  assert.equal((await get('?k=<script>')).code, 403);
  await act(h, 'uk:off:' + kid);
  assert.equal((await get('?k=' + key + '&f=win')).code, 403);
});

test('отзыв согласия освобождает место, новый ключ тоже', async () => {
  const h = await rig(), a = await h.newKey(), b = await h.newKey();
  await ping(h, BOB, a.key);
  await h.call('u', { i: BOB, del: 1 });
  assert.equal((await ping(h, EVE, a.key)).key, 'ok');
  await ping(h, EVE, b.key);
  assert.equal((await ping(h, BOB, a.key)).key, 'ok');
});

const want = (h, i, t) => h.call('u', { i, want: t, h: 'PC-' + i[0] }, { ip: '1.1.1.9' });

test('вход по запросу: одобрили, отказали, доступ держится и после обновления', async () => {
  const h = await rig();
  await act(h, 'uk:M:all');
  assert.deepEqual([(await ping(h, BOB, '', { q: 1 })).need, (await ping(h, BOB, '', { q: 1 })).ask], ['all', '']);
  assert.equal((await want(h, BOB, '  ')).reason, 'empty');
  assert.equal((await want(h, BOB, 'Боб <друг>')).want, true);
  const m = h.sent.at(-1);
  assert.match(m.text, /Просит доступ[\s\S]*Боб <друг>/);
  assert.deepEqual(m.reply_markup.inline_keyboard[0].map((b) => b.callback_data), ['uk:y:' + BOB, 'uk:x:' + BOB]);
  assert.equal((await ping(h, BOB, '', { q: 1 })).ask, 'wait');
  assert.ok(buttons(await act(h, 'us:0')).includes('uk:q:0'));
  assert.match((await act(h, 'uc:' + BOB)).text, /Просит доступ[\s\S]*Боб &lt;друг&gt;/);
  await act(h, 'uk:x:' + BOB);
  assert.equal((await ping(h, BOB, '', { q: 1 })).ask, 'no');
  assert.ok(!buttons(await act(h, 'us:0')).includes('uk:q:0'), 'отказ из очереди уходит');
  assert.equal((await act(h, 'uk:y:' + BOB)).toast, 'Одобрено');
  const r = await ping(h, BOB, '', { q: 1 });
  assert.equal(r.key, 'ok');
  assert.match(r.k, /^VT-/);
  assert.equal((await ping(h, BOB, r.k, { q: 1, v: '0.9.0' })).key, 'ok');
  assert.equal((await ping(h, EVE, r.k, { q: 1 })).key, 'full', 'чужому компьютеру выданный ключ не подходит');
  assert.equal((await act(h, 'uk:y:' + BOB)).toast, 'На этот запрос уже ответили');
});

test('вход по запросу: кто уже пользуется, остаётся; забаненному и лишним запросам отказ', async () => {
  const h = await rig(), DAN = id('d');
  await ping(h, BOB); await ping(h, EVE);
  await act(h, 'uB:' + EVE);
  assert.match((await act(h, 'uk:M:all')).toast, /уже пользуется: 1$/);
  assert.equal((await ping(h, BOB, '', { q: 1 })).key, 'ok');
  assert.equal((await ping(h, BOB)).need, '', 'версия без запросов: ключ от неё не требуем');
  assert.equal((await ping(h, EVE, '', { q: 1 })).key, '');
  assert.equal((await want(h, EVE, 'пустите')).reason, 'blocked');
  assert.equal((await ping(h, ME)).key, 'ok');
  await ping(h, DAN);
  for (let i = 0; i < 5; i++) assert.equal((await want(h, DAN, 'я')).want, true);
  assert.equal((await want(h, DAN, 'я')).reason, 'many');
  // отключили выданный ключ: доступ закрыт, новое одобрение возвращает
  const { k } = await ping(h, BOB, '', { q: 1 }), kid = buttons(await act(h, 'uc:' + BOB)).find((b) => b.startsWith('uk:c:')).slice(5);
  await act(h, 'uk:off:' + kid);
  assert.equal((await ping(h, BOB, k, { q: 1 })).key, 'off');
  await want(h, BOB, 'верните'); await act(h, 'uk:y:' + BOB);
  const again = await ping(h, BOB, k, { q: 1 });
  assert.ok(again.key === 'ok' && again.k && again.k !== k);
});
