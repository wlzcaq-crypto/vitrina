import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createQueuePause } from '../lib/queue-pause.js';

test('Отключение рассылки во время подготовки сохраняет очередь и останавливает пробные отправки', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-pause-'));
  const before = process.env.VITRINA_DATA_DIR;
  process.env.VITRINA_DATA_DIR = dir;
  const sent = [], tested = [];
  let off = false, blocked = false;
  const opening = Promise.withResolvers(), proceed = Promise.withResolvers();
  const hooks = registerHooks({
    load(url, ctx, next) {
      if (url.endsWith('/lib/usage.js')) return { format: 'module', shortCircuit: true,
        source: 'export const { isBlocked, isOff, offText } = globalThis.__pauseFixture;' };
      if (url.endsWith('/lib/messengers.js')) return { format: 'module', shortCircuit: true,
        source: 'export const { setVisible, sendMessage, selfTest } = globalThis.__pauseFixture;' };
      return next(url, ctx);
    },
  });
  globalThis.__pauseFixture = {
    isBlocked: () => blocked,
    isOff: (code) => off && code === 'send',
    offText: () => 'Рассылка отключена',
    async setVisible(show) { if (show) { opening.resolve(); await proceed.promise; } },
    async sendMessage(ch, target) { sent.push([ch, target]); return { ok: true }; },
    async selfTest(ch, { signal }) {
      tested.push(ch);
      await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
      return { status: 'ok', sent: false };
    },
  };
  t.after(() => {
    hooks.deregister();
    delete globalThis.__pauseFixture;
    if (before === undefined) delete process.env.VITRINA_DATA_DIR;
    else process.env.VITRINA_DATA_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const store = await import('../lib/store.js');
  const { createOutreachApi, pauseSending } = await import('../lib/outreach.js');
  store.updateSettings({ outreach: { watch: false, autoCheck: false, trial: false, show: true, from: 0, to: 24, logged: { tg: 1, wa: 1 }, order: ['tg', 'wa'] } });
  store.addLead({ id: 'one', name: 'Проверка', status: 'new', contacts: { telegram: 'https://t.me/fixtureOnlyOne', phones: [] } });
  const api = createOutreachApi({
    json: (res, code, data) => ({ code, data }),
    readBody: async (req) => req.body,
    readyMessage: async () => ({ text: 'Тест', variant: 'demo' }),
    withDemoInfo: (lead) => lead,
  });
  const call = (action, body = {}) => api({ method: action ? 'POST' : 'GET', body }, {}, new URL('http://localhost/api/outreach' + action));
  const status = async () => (await call('')).data;
  const wait = async (condition) => {
    for (let i = 0; i < 200; i++) { if (await condition()) return; await sleep(10); }
    assert.fail('Состояние очереди не изменилось');
  };
  try {
    const r = await call('/send/start', { ids: ['one'], confirm: true, opts: { trial: false, check: false } });
    assert.equal(r.data.added, 1);
    await opening.promise;
    off = true;
    pauseSending();
    proceed.resolve();
    await wait(async () => !(await status()).send.inFlight);
    const snapshot = {}, journal = createQueuePause(dir);
    assert.ok(journal.restore(snapshot));
    assert.deepEqual(snapshot.queue, ['one']);
    assert.equal(journal.uncertain, null);
    assert.deepEqual(sent, []);
    for (const route of ['/send/resume', '/send/one', '/file', '/chat/send', '/reply/send', '/test']) {
      assert.equal((await call(route, { confirm: true, force: true })).code, 403, route);
    }
    assert.deepEqual(tested, []);
    off = false;
    assert.ok((await status()).send.manuallyPaused);
    assert.equal((await call('/send/resume', { confirm: true })).code, 200);
    await wait(async () => !(await status()).send.running);
    assert.equal(sent.length, 1);
    assert.equal(store.getLead('one').touches.length, 1);
    assert.equal((await call('/test', { force: true })).code, 200);
    await wait(() => tested.length === 1);
    blocked = true;
    pauseSending();
    await wait(async () => !(await status()).test.running);
    assert.deepEqual(tested, ['tg']);
    assert.equal((await call('/test', { force: true })).code, 423);
    assert.equal((await call('/test/cancel')).code, 200);
  } finally {
    proceed.resolve();
    await call('/test/cancel');
    await call('/send/stop');
    store.flushNow();
  }
});
