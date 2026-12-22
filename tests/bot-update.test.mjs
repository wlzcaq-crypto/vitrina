import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.VITRINA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bot-update-'));
const { botUpdate } = await import('../lib/bot-update.js');
const { updateHold } = await import('../lib/update-hold.js');
const upd = await import('../lib/updater.js');
const { VERSION } = await import('../lib/version.js');

const wait = async (fn) => { for (let i = 0; i < 400; i++) { const x = fn(); if (x) return x; await new Promise((r) => setTimeout(r, 5)); } throw Error('не дождались'); };
const buttons = (s) => (s[1] || []).flat().map((b) => b.callback_data || b.url);

function rig(o = {}) {
  const log = [], shown = [];
  const up = { current: '0.5.3', available: true, canInstall: true, installKind: 'auto', latest: { version: '0.5.4', notes: '', url: 'https://x/' }, download: { state: 'idle' }, checkedAt: 1, ...o.up };
  const out = { running: false, manuallyPaused: false, inFlight: false, ...o.out };
  const r = { log, shown, up, out, saved: o.saved || null, busy: '', old: false, version: '0.5.3', ...o.r };
  let polls = 0;
  const local = async (u, q = {}) => {
    if (u === '/api/update/install') return r.hold.around(async () => { log.push('update/install'); if (o.fail) throw new Error('не вышло'); }, { to: up.latest.version, bot: !!q.body?.bot });
    if (q.method) log.push(u.replace('/api/', ''));
    if (u === '/api/update/download') { up.download = { state: 'loading', got: 0, total: 10 }; return structuredClone(up); }
    if (u === '/api/update') { if (++polls > 1) up.download = o.broken ? { state: 'error', error: 'нет сети' } : { state: 'done' }; return structuredClone(up); }
    if (u === '/api/outreach/send/pause') { out.manuallyPaused = true; setTimeout(() => { log.push('дописано'); out.inFlight = false; }, 25); }
    if (u === '/api/outreach/send/resume') out.manuallyPaused = false;
    if (u === '/api/hub/check') return { ok: true };
    return { send: { ...out } };
  };
  r.hold = updateHold({ local, get: () => r.saved, set: (x) => (r.saved = x), version: r.version }, { every: 2, letterWait: o.letterWait || 1000 });
  r.bot = botUpdate({ local, show: async (id, t, kb) => shown.push([t, kb]), send: async (t, kb) => shown.push([t, kb]), status: () => up, version: r.version, busy: () => r.busy, leave: async () => log.push('копия базы'), get: () => r.saved, set: (x) => (r.saved = x), hubOld: () => r.old }, { every: 2 });
  return r;
}

test('Экран: последняя версия, есть новее, файл ещё собирается, сборщик устарел', () => {
  let r = rig(); let s = r.bot.screen(); assert.match(s[0], /0\.5\.3/); assert.match(s[0], /0\.5\.4/); assert.ok(buttons(s).includes('pU'));
  r = rig({ up: { available: false, latest: { version: '0.5.3' } } }); s = r.bot.screen(); assert.match(s[0], /последняя версия/); assert.ok(!buttons(s).includes('pU'));
  r = rig({ up: { available: false } }); assert.match(r.bot.screen()[0], /ещё собирается/);
  r = rig({ up: { canInstall: false } }); assert.ok(buttons(r.bot.screen()).includes('https://x/'));
  r = rig({ r: { old: true } }); assert.ok(buttons(r.bot.screen()).includes('pH'));
});
test('Установка ждёт скачивания и начатого сообщения, рассылка встаёт на паузу и потом продолжается', async () => {
  const r = rig({ out: { running: true, inFlight: true } });
  assert.match(await r.bot.install(7), /Начинаю/); assert.match(await r.bot.install(7), /Уже/);
  await wait(() => r.log.includes('update/install'));
  assert.deepEqual(r.log, ['update/download', 'копия базы', 'outreach/send/pause', 'дописано', 'update/install']);
  assert.equal(r.saved.resume, true); assert.equal(r.saved.to, '0.5.4');
  const n = rig({ saved: r.saved, r: { version: '0.5.4' }, out: { manuallyPaused: true } });
  assert.equal(await n.bot.news(), null, 'сначала возвращаем рассылку'); await n.hold.after();
  const msg = await n.bot.news(); assert.match(msg[0], /теперь стоит Витрина 0\.5\.4/); assert.match(msg[0], /продолжилась/); assert.deepEqual(n.log, ['outreach/send/resume']);
  assert.equal(await n.bot.news(), null, 'сообщаем один раз');
});
test('Паузу, которую поставил человек, обновление не снимает', async () => {
  const r = rig({ out: { running: true, manuallyPaused: true } });
  await r.bot.install(7); await wait(() => r.log.includes('update/install'));
  assert.equal(r.saved.resume, false); assert.ok(!r.log.includes('outreach/send/pause'));
});
test('Сбой скачивания или установки: рассылка идёт дальше, запись о ней стёрта', async () => {
  let r = rig({ broken: true, out: { running: true } }); await r.bot.install(7); await wait(() => /нет сети/.test(r.shown.at(-1)?.[0]));
  assert.ok(!r.log.includes('update/install') && !r.log.includes('outreach/send/pause'));
  r = rig({ fail: true, out: { running: true } }); await r.bot.install(7); await wait(() => /не вышло/.test(r.shown.at(-1)?.[0]));
  assert.equal(r.log.at(-1), 'outreach/send/resume'); assert.equal(r.saved, null);
  assert.match(await r.bot.install(7), /Начинаю/, 'можно попробовать ещё раз');
});
test('Не встало или вернулось через сутки: рассылка сама не продолжается', async () => {
  const r = rig({ saved: { from: '0.5.3', to: '0.5.4', at: Date.now() - 864e5, resume: true, bot: true } });
  await r.hold.after(); const m = await r.bot.news(); assert.match(m[0], /не встала/); assert.match(m[0], /на паузе/); assert.deepEqual(r.log, []);
});
test('Кнопка в программе, бота нет: рассылка тоже цела', async () => {
  const r = rig({ out: { running: true, inFlight: true } });
  await r.hold.around(async () => r.log.push('ставлю'), { to: '0.5.4' });
  assert.deepEqual(r.log, ['outreach/send/pause', 'дописано', 'ставлю']); assert.equal(await r.bot.news(), null);
  await r.hold.after(); assert.equal(r.log.at(-1), 'outreach/send/resume'); assert.equal(r.saved, null);
  const s = rig({ out: { running: true, inFlight: true }, letterWait: 5 }); await assert.rejects(s.hold.around(async () => s.log.push('ставлю')), /не дописала/); assert.ok(!s.log.includes('ставлю')); assert.equal(s.log.at(-1), 'outreach/send/resume');
});
test('Во время поиска сначала спрашиваем', async () => {
  const r = rig({ r: { busy: 'Идёт поиск' } }); await r.bot.install(7); assert.ok(buttons(r.shown.at(-1)).includes('pU:ok')); assert.deepEqual(r.log, []);
  await r.bot.install(7, true); await wait(() => r.log.includes('update/install'));
});

test('Проверка раз в минуту: API спрашиваем, только когда номер сменился', async (t) => {
  let tag = 'v' + VERSION, api = 0, web = 0, asset = true, now = 1e12;
  t.mock.method(Date, 'now', () => now);
  const assets = () => (asset ? ['Vitrina-Setup.exe', 'Vitrina-linux-amd64.deb', 'Vitrina-mac-arm64.dmg', 'Vitrina-mac-x64.dmg'] : []).map((name) => ({ name, size: 5, browser_download_url: `https://github.com/${upd.REPO}/releases/download/${tag}/${name}` }));
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    if (String(u).startsWith('https://api.')) { api++; return Response.json({ tag_name: tag, assets: assets() }); }
    web++; assert.equal(o.redirect, 'manual');
    return new Response(null, { status: 302, headers: { location: `https://github.com/${upd.REPO}/releases/tag/${tag}` } });
  });
  const minutes = async (n) => { for (let i = 0; i < n; i++) { now += 60e3; await upd.autoCheck(); } };
  await upd.check(); await minutes(60); assert.equal(api, 1); assert.equal(web, 60); assert.equal(upd.status().available, false);
  tag = 'v99.0.0'; asset = false; await minutes(1); assert.equal(api, 2); assert.equal(upd.status().available, false);
  await minutes(60); assert.ok(api <= 14, 'пока файла нет, не чаще раза в 5 минут: ' + api);
  asset = true; await minutes(7); assert.equal(upd.status().available, true); assert.equal(upd.status().latest.version, '99.0.0');
});
