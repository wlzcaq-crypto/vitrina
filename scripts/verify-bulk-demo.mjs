// «Демо всем» по несколько сразу в настоящей программе: временная база, настоящая проверка вида в браузере,
// а Vercel и нейросеть подменены внутри программы, наружу ничего не уходит.
// Windows: node scripts/verify-bulk-demo.mjs. Linux: VITRINA_BROWSER=<обёртка chromium --no-sandbox>
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import net from 'node:net'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bulk-'));
const log = path.join(dir, 'net.log'), fake = path.join(dir, 'fake.mjs'), tmp = path.join(dir, 'tmp');
fs.mkdirSync(tmp);
fs.writeFileSync(fake, `import fs from 'node:fs';
const real = globalThis.fetch, sites = new Map(), n = { ai: 0, aiMax: 0, limited: 0 }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (x) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(x) + '\\n');
globalThis.fetch = async (input, o = {}) => {
  const u = new URL(String(input.url || input));
  if (u.hostname === '127.0.0.1') return real(input, o);
  if (u.hostname === 'ai.test') {
    n.ai++; n.aiMax = Math.max(n.aiMax, n.ai); await sleep(900); n.ai--; put({ ai: n.aiMax });
    return Response.json({ choices: [{ message: { content: JSON.stringify({ tagline: 'Стрижём за сорок минут' }) }, finish_reason: 'stop' }] });
  }
  if (u.hostname === 'api.vercel.com' && u.pathname === '/v13/deployments') {
    const b = JSON.parse(o.body), id = 'dpl_' + (sites.size + 1), host = b.name + '.vercel.app';
    sites.set(id, { host, html: b.files[0].data }); put({ deploy: host });
    return Response.json({ id, url: 'x' + id.toLowerCase().replace('_', '') + '.vercel.app', target: 'production', projectId: 'prj_' + b.name });
  }
  if (u.hostname === 'api.vercel.com' && u.pathname.startsWith('/v13/deployments/')) { const id = u.pathname.split('/').pop(); return Response.json({ id, readyState: 'READY', target: 'production', alias: [sites.get(id).host], aliasAssigned: true }); }
  const s = [...sites.values()].find((x) => x.host === u.hostname);
  if (s) return new Response(s.html, { headers: { 'content-type': 'text/html' } });
  throw new Error('Сеть в проверке выключена: ' + u.hostname);
};`);
const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r));
const port = s.address().port; await new Promise((r) => s.close(r));
const app = spawn(process.execPath, ['--import', pathToFileURL(fake).href, 'server.js'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp, PORT: String(port), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1', VITRINA_APP_DIR: root, VITRINA_DATA_DIR: path.join(dir, 'data') } });
const call = async (p, body, method = body ? 'POST' : 'GET') => {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
  return { status: r.status, body: await r.json() };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (let i = 0; ; i++) { try { await call('/api/state'); break; } catch (e) { if (i > 100) throw e; await sleep(80); } }
  await call('/api/settings', { vercelToken: 'fixture', aiProvider: 'custom', aiUrl: 'https://ai.test/v1', aiModels: { custom: 'm' }, customKey: 'k' }, 'PUT');
  const ids = [];
  for (let i = 0; i < 6; i++) { const { body } = await call('/api/leads', { name: 'Барбершоп ' + (i + 1), city: 'Казань', address: 'Тестовая, ' + i, kind: 'barber', contacts: { phones: ['+7900000000' + i] } }); ids.push(body.id || body.lead.id); }
  if (process.env.HOLD) { console.log('PORT', port); await sleep(Number(process.env.HOLD)); }
  const t0 = Date.now();
  const first = (await call('/api/demo/bulk?verifyPublic=1', { ids: ids.slice(0, 4), ai: true, publish: true, parallel: 3 })).body;
  assert.equal(first.added, 4); assert.equal(first.parallel, 3);
  const more = (await call('/api/demo/bulk?verifyPublic=1', { ids, ai: true, publish: true, parallel: 3 })).body;
  assert.equal(more.added, 2); assert.equal(more.total, 6);
  let st, work = 0, checks = 0;
  do {
    await sleep(60);
    st = (await call('/api/demo/bulk')).body;
    work = Math.max(work, st.items.filter((x) => x.state === 'work').length);
    checks = Math.max(checks, fs.readdirSync(tmp).filter((x) => x.startsWith('vitrina-preflight-')).length);
    assert.ok(Date.now() - t0 < 120000, 'слишком долго');
  } while (st.running);
  const net0 = fs.readFileSync(log, 'utf8').trim().split('\n').map((x) => JSON.parse(x));
  assert.deepEqual(st.items.map((x) => x.state), Array(6).fill('ok'), JSON.stringify(st.items));
  assert.equal(new Set(st.items.map((x) => x.url)).size, 6); assert.ok(st.items.every((x) => /^https:\/\/.+\.vercel\.app$/.test(x.url)));
  assert.equal(net0.filter((x) => x.deploy).length, 6);
  assert.equal(Math.max(...net0.map((x) => x.ai || 0)), 3); assert.equal(work, 3); assert.ok(checks <= 2, 'браузеров проверки: ' + checks);
  assert.equal(fs.readdirSync(tmp).filter((x) => x.startsWith('vitrina-preflight-')).length, 0);
  const leads = (await call('/api/demo/bulk?leads=' + ids.join(','))).body.leads;
  assert.ok(leads.every((l) => l.status === 'demo' && l.demo.config.tagline === 'Стрижём за сорок минут'));
  console.log(`PASS 6 демо за ${((Date.now() - t0) / 1000).toFixed(1)} с: сразу ${work}, браузеров проверки не больше ${checks}, у каждого своя ссылка`);
} finally {
  app.kill(); await sleep(300);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
