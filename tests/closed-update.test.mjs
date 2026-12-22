// Обновление из закрытого репозитория: GitHub отвечает 404, версию и ссылку даёт сборщик автора по ключу.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { fakeHub, SECRET } from './fake-hub.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-closed-'));
const HUB = 'https://hub-x.vercel.app', FILE = Buffer.from('новый установщик');
Object.assign(process.env, { VITRINA_DATA_DIR: dir, VITRINA_SERVICE_URL: 'https://service.test/service.json' });
const store = await import('../lib/store.js');
const usage = await import('../lib/usage.js');
const upd = await import('../lib/updater.js');

test('закрытый репозиторий: ключ → версия → скачивание → отключение ключа', async (t) => {
  const h = fakeHub();
  await h.call('sync', { author: 'a'.repeat(24) }, { key: SECRET });
  h.gh.token = 'gh-secret'; h.setEnv({ GH_TOKEN: 'gh-secret' });
  const digest = 'sha256:' + crypto.createHash('sha256').update(FILE).digest('hex');
  h.gh.releases = [{ tag_name: 'v99.0.0', body: 'новое', assets: ['Vitrina-Setup.exe', 'Vitrina-linux-amd64.deb', 'Vitrina-mac-arm64.dmg', 'Vitrina-mac-x64.dmg'].map((name, i) => ({ id: i + 1, name, size: FILE.length, digest })) }];
  let closed = true, down = false, hubCalls = 0;
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u);
    if (u.includes('service.test')) return Response.json({ users: HUB });
    if (u.startsWith(HUB)) { hubCalls++; if (down) throw Error('нет связи'); const r = await h.call(u.split('/').pop(), JSON.parse(o.body)); return Response.json(r, { status: r.code }); }
    if (u.includes('github.com')) return closed ? new Response('{}', { status: 404 }) : Response.json({ tag_name: 'v0.0.1', assets: [] });
    throw Error(u);
  });
  const links = [];
  t.mock.method(https, 'get', (u, o, cb) => {
    links.push(u);
    const res = Object.assign(new PassThrough(), { statusCode: links.length === 1 ? 403 : 200, headers: {} }); // первая ссылка протухла
    setImmediate(() => { cb(res); res.end(links.length === 1 ? '' : FILE); });
    return { setTimeout() {}, on() {} };
  });

  store.updateSettings({ terms: { data: true, at: 1 } });
  await usage.check();
  let s = await upd.check();
  assert.deepEqual([s.needKey, s.available], [true, false]);
  await assert.rejects(usage.setKey('абв'), /выглядит так/);
  await assert.rejects(usage.setKey('VT-AAAA-AAAA-AAAA-AAAA'), /Такого ключа нет/);
  const r = await h.call('u', { do: 'uk:n' }, { key: SECRET });
  const key = /VT-[A-Z0-9-]{19}/.exec(r.text)[0], kid = r.kb.flat().find((b) => b.callback_data.startsWith('uk:off:')).callback_data.slice(7);
  await usage.setKey(key);
  assert.equal(usage.accessInfo().keyState, 'ok');
  assert.ok(!JSON.stringify(usage.accessInfo()).includes(key));

  s = await upd.check();
  assert.deepEqual([s.needKey, s.available, s.closed, s.latest.version, s.latest.asset.url], [false, true, true, '99.0.0', '']);
  await upd.download();
  for (let i = 0; i < 100 && upd.status().download.state === 'loading'; i++) await new Promise((x) => setTimeout(x, 50));
  assert.equal(upd.status().download.state, 'done', upd.status().download.error);
  assert.equal(links.length, 2, 'вторая попытка взяла новую ссылку');
  assert.ok(links.every((x) => x === h.gh.link));

  // минутная проверка закрытый репозиторий не дёргает
  const n = hubCalls;
  for (let i = 0; i < 5; i++) await upd.autoCheck();
  assert.equal(hubCalls, n);

  // сбой сервера и потерянная база ключ не отменяют
  await h.call('u', { do: 'uk:M:all' }, { key: SECRET });
  await usage.check();
  assert.equal(usage.isBlocked(), false);
  down = true; assert.equal(await usage.check(), false); assert.equal(usage.isBlocked(), false); down = false;
  const saved = [h.db.get('uk'), h.db.get('ukx')];
  h.db.delete('uk'); h.db.delete('ukx');
  await usage.check(); assert.equal(usage.isBlocked(), false);
  h.db.set('uk', saved[0]); h.db.set('ukx', saved[1]);

  await h.call('u', { do: 'uk:off:' + kid }, { key: SECRET });
  await usage.check();
  assert.equal(usage.accessInfo().why, 'key');
  assert.match((await upd.check()).error, /по ключу/);
  await assert.rejects(usage.setKey(key), /отключён/);
  await h.call('u', { do: 'uk:M:no' }, { key: SECRET });
  await usage.check();
  assert.equal(usage.isBlocked(), false);

  // репозиторий снова открыт: всё как раньше
  closed = false;
  s = await upd.check();
  assert.equal(s.closed, false);
});
