// Рейд по улице в настоящей программе: временная база, настоящий браузер собирает PDF, Vercel подменён, наружу ничего не уходит.
// Windows: node scripts/verify-raid.mjs. Linux: VITRINA_BROWSER=<обёртка chromium --no-sandbox>. OUT=<папка>: сохранить PDF. HOLD=<мс>: подержать программу открытой.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import net from 'node:net'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-raid-')), data = path.join(dir, 'data'), fake = path.join(dir, 'fake.mjs');
fs.mkdirSync(data);
fs.writeFileSync(fake, `const real = globalThis.fetch, sites = new Map();
globalThis.fetch = async (input, o = {}) => {
  const u = new URL(String(input.url || input));
  if (u.hostname === '127.0.0.1') return real(input, o);
  if (u.hostname === 'api.vercel.com') {
    if (u.pathname === '/v13/deployments') { const b = JSON.parse(o.body), id = 'dpl_' + (sites.size + 1); sites.set(id, { name: b.name, host: b.name + '.vercel.app', html: b.files[0].data }); return Response.json({ id, url: 'x' + sites.size + '.vercel.app', target: 'production', projectId: 'prj_' + b.name }); }
    const last = decodeURIComponent(u.pathname.split('/').pop());
    if (u.pathname.startsWith('/v13/')) return Response.json({ id: last, readyState: 'READY', target: 'production', alias: [sites.get(last).host], aliasAssigned: true });
    const s = [...sites].reverse().find(([, x]) => last === 'prj_' + x.name || last === x.name);
    // «Пропавшее» снесли с Vercel руками
    if (u.pathname.startsWith('/v9/projects/')) return s && !/propavshee/.test(s[1].name) ? Response.json({ id: 'prj_' + s[1].name, name: s[1].name, alias: [s[1].host], targets: { production: { id: s[0], alias: [s[1].host] } } }) : new Response('{}', { status: 404 });
    return Response.json({ user: {} });
  }
  const s = [...sites.values()].reverse().find((x) => x.host === u.hostname);
  if (s) return new Response(s.html, { headers: { 'content-type': 'text/html' } });
  throw new Error('Сеть в проверке выключена: ' + u.hostname);
};`);
const NAMES = [['Усач', 'barber'], ['Студия маникюра «Лак и Бархат»', 'nails'], ['Пекарня «Тёплый хлеб»', 'bakery'], ['Кофейня «Угол»', 'cafe'], ['Салон красоты «Аврора»', 'beauty'], ['Пропавшее', 'barber'], ['Без демо', 'cafe']];
const leads = Object.fromEntries(NAMES.map(([name, kind], i) => ['raid' + i, {
  id: 'raid' + i, name, kind, status: 'new', source: 'yandex', city: 'Казань', address: `ул. Баумана, ${[44, 12, 58, 27, 9, 70, 33][i]}`, rating: 4.8, reviews: 120, createdAt: 1, updatedAt: 1, notes: '',
  rubrics: [], photos: [], goods: [], contacts: { phones: ['7999000000' + i] }, contactsKnown: true, point: { lat: 55.7945 - [44, 12, 58, 27, 9, 70, 33][i] * 0.00011, lon: 49.108 + [44, 12, 58, 27, 9, 70, 33][i] * 0.00016 },
}]));
fs.writeFileSync(path.join(data, 'db.json'), JSON.stringify({ settings: {}, leads }));
const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r));
const port = s.address().port; await new Promise((r) => s.close(r));
const app = spawn(process.execPath, ['--import', pathToFileURL(fake).href, 'server.js'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1', VITRINA_APP_DIR: root, VITRINA_DATA_DIR: data } });
const url = (p) => `http://127.0.0.1:${port}${p}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (p, body, method = body ? 'POST' : 'GET') => {
  const r = await fetch(url(p), body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
  return { status: r.status, body: await r.json() };
};
const wait = async (p) => { for (let t = Date.now(); ; ) { const r = (await call(p)).body; if (!r.running) return r; assert.ok(Date.now() - t < 180000, 'слишком долго: ' + p); await sleep(200); } };
try {
  for (let i = 0; ; i++) { try { await call('/api/state'); break; } catch (e) { if (i > 100) throw e; await sleep(80); } }
  await call('/api/settings', { vercelToken: 'fixture', senderName: 'Тимур', senderContact: '+7 900 000-00-00' }, 'PUT');
  const ids = Object.keys(leads);
  await call('/api/demo/bulk', { ids: ids.slice(0, 6), ai: false, publish: true });
  assert.deepEqual((await wait('/api/demo/bulk')).items.map((x) => x.state), Array(6).fill('ok'));
  assert.equal((await call('/api/raid/flyers', { ids: ['нет такого'] })).status, 400);
  for (const [color, per] of [[true, 2], [false, 2], [true, 4], [false, 4]]) {
    assert.equal((await call('/api/raid/flyers', { ids, color, per, title: 'Рейд: ул. Баумана, Казань' })).status, 200);
    assert.equal((await call('/api/raid/flyers', { ids })).status, 409);
    const r = await wait('/api/raid/flyers');
    assert.equal(r.error, '');
    if (r.result.count !== 5) console.log(r.result.skipped);
    assert.deepEqual([r.result.count, r.result.skipped.map((x) => x.name)], [5, ['Пропавшее', 'Без демо']]);
    for (const k of ['flyers', 'route']) {
      const buf = Buffer.from(await (await fetch(url(r.result[k]))).arrayBuffer());
      assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
      const pages = (buf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
      assert.equal(pages, k === 'route' ? 1 : r.result.sheets, `${k}: страниц ${pages}`);
      if (process.env.OUT) fs.writeFileSync(path.join(process.env.OUT, `${k}-${color ? 'color' : 'bw'}-${per}.pdf`), buf);
    }
  }
  const all = Object.fromEntries((await call('/api/state')).body.leads.map((l) => [l.id, l]));
  assert.ok(ids.slice(0, 5).every((id) => all[id].flyer.until > Date.now() + 29 * 864e5) && !all.raid5.flyer && !all.raid6.flyer);
  assert.ok((await call('/api/raid/given', { id: 'raid0' })).body.flyer.given);
  assert.equal((await call('/api/raid/given', { id: 'raid6' })).status, 400);
  console.log('PASS листовки: 5 из 7, цветные и чёрно-белые, по 2 и по 4 на листе; маршрутный лист; демо держатся');
  if (process.env.HOLD) { console.log('PORT', port); await sleep(Number(process.env.HOLD)); }
} finally {
  app.kill(); await sleep(400);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
