import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { pack, unpack, replay, settingOp, sharedSettings, cloudSecrets } from '../lib/cloud/ops.js';
import { cloudFiles } from '../lib/cloud-files.js';
import { hubFiles, HUB_VERSION } from '../lib/hubsrc.js';

const read = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', f), 'utf8');
const lead = () => ({ id: 'a', status: 'demo', touches: [], updatedAt: 1, demo: { slug: 's', config: { tagline: 'x' }, warned: { batch: 'b' } } });

test('карточка упаковывается и возвращается прежней', () => assert.deepEqual(unpack(pack(lead())), lead()));

test('replay: отметки с телефона поверх полной карточки, исходная не меняется', () => {
  const l = lead();
  assert.equal(replay(l, { at: 5, touch: 1 }).status, 'sent');
  assert.equal(replay(l, { at: 5, keep: 1 }).demo.keep, 5);
  assert.equal(replay(l, { at: 5, keep: 1 }).demo.warned, null);
  assert.equal(replay(l, { del: 1 }), null);
  assert.deepEqual(l, lead());
});

test('настройка: чужое поле и ключи менять нельзя, более свежее в программе не затирается', () => {
  assert.equal(settingOp({ priceFrom: 100 }, { p: 'priceFrom', was: 100, v: 200 }).s.priceFrom, 200);
  assert.ok(settingOp({ priceFrom: 300 }, { p: 'priceFrom', was: 100, v: 200 }).skip);
  for (const p of ['vercelToken', 'tgToken', 'hubSecret', 'deepseekKey', '__proto__.x', 'terms']) assert.ok(settingOp({}, { p, was: undefined, v: 'x' }).skip, p);
});

test('в базу сборщика уходят настройки без ключей; выключатель убирает и секреты', () => {
  const keys = { vercelToken: 'FIXT-1', tgToken: 'FIXT-2', hubSecret: 'FIXT-3', deepseekKey: 'FIXT-4', customAiKey: 'FIXT-5', dgisKey: 'FIXT-6' };
  assert.doesNotMatch(JSON.stringify(sharedSettings({ ...keys, priceFrom: 1 }, 1)), /FIXT/);
  assert.doesNotMatch(JSON.stringify(cloudSecrets({ ...keys, cloudKeys: false })), /FIXT/);
});

test('в файлах для Vercel есть всё, что импортируется', () => {
  const files = cloudFiles(read), names = new Set(files.map((f) => f.file));
  for (const f of files.filter((x) => x.file.endsWith('.mjs'))) for (const m of f.data.matchAll(/^(?:import|export)[^'"\n]*from\s+['"](\.[^'"]+)['"]/gm)) assert.ok(names.has(path.posix.join(path.posix.dirname(f.file), m[1])), f.file + ' → ' + m[1]);
  assert.ok(hubFiles().filter((f) => f.file.startsWith('api/')).length <= 12); // бесплатный Vercel: до 12 функций
});

test('номер сборщика один и тот же во всех местах', () => {
  assert.ok(read('lib/hub.js').includes(`|| 0) < ${HUB_VERSION}) return`));
  assert.ok(read('lib/tgbot.js').includes(`Number(c.version)>=${HUB_VERSION}`));
  assert.ok(read('public/js/settings.js').includes(`CLOUD_HUB = ${HUB_VERSION}`));
});
