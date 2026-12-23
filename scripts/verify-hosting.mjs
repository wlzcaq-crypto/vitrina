// «Сайт для хостинга» из карточки: настоящая программа, временная база, окно в браузере. node scripts/verify-hosting.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v-host-')), PORT = 21000 + (process.pid % 9000), U = `http://localhost:${PORT}`;
const pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), stdio: 'ignore', env: { ...process.env, PORT: String(PORT), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_OFFLINE: '1', VITRINA_NO_UPDATES: '1', VITRINA_NO_TERMS: '1', VITRINA_DATA_DIR: dir } });
let br;
try {
  for (let i = 0; i < 80; i++) { try { await fetch(U + '/api/leads'); break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  const call = async (p, body, method = body ? 'POST' : 'GET') => { const r = await fetch(U + p, { method, headers: { 'content-type': 'application/json', origin: U }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() }; };
  const { body: l } = await call('/api/leads', { name: 'Барбер "Лев"', city: 'Казань', kind: 'barber', contacts: { phones: ['79000000000'] } });
  const id = (l.lead || l).id;
  assert.equal((await call(`/api/leads/${id}/hosting`, {})).status, 400);
  const { buildConfig } = await import('../lib/sitegen/content.js');
  const save = await call(`/api/leads/${id}/demo`, { config: buildConfig(l.lead || l, {}) });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  br = await chromium.launch();
  const page = await br.newPage({ viewport: { width: 1280, height: 1000 } }), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route(/^https:/, (r) => r.abort());
  await page.goto(`${U}/#/crm?lead=${id}`);
  const b = page.locator('#drawer [data-act=hosting]');
  await b.waitFor({ timeout: 15000 });
  await b.evaluate((e) => e.click());
  await page.locator('#drawer', { hasText: 'Код первого входа' }).waitFor({ timeout: 15000 });
  if (process.env.SHOTS) { await b.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(process.env.SHOTS, 'hosting.png') }); }
  const z = await fetch(`${U}/api/leads/${id}/hosting/file`);
  assert.equal(z.status, 200);
  assert.equal(Buffer.from(await z.arrayBuffer()).readUInt32LE(0), 0x04034b50);
  assert.deepEqual(errs, []);
  console.log('Сайт для хостинга: всё хорошо');
} finally { await br?.close(); pc.kill(); await new Promise((r) => setTimeout(r, 500)); fs.rmSync(dir, { recursive: true, force: true }); }
