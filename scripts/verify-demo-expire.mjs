// Автоудаление демо целиком: настоящие программа и сборщик, а Telegram, Redis и Vercel имитируются на этом же компьютере.
// Живой Vercel не вызывается: scripts/fake-vercel.mjs подменяет все запросы к api.vercel.com внутри программы.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { hubFiles, HUB_VERSION } from '../lib/hubsrc.js';

const SECRET = 'fixture-hub', DAY = 864e5, now = Date.now();
const hub = Object.fromEntries(hubFiles().map((f) => [f.file, f.data]));
// ── Redis ──
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length,
  INCR: (k) => { const n = Number(db.get(k) || 0) + 1; db.set(k, String(n)); return n; }, EXPIRE: () => 1,
  HGET: (k, f) => H(k).get(f) ?? null, HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size, HINCRBY: (k, f, n) => { const v = Number(H(k).get(f) || 0) + n; H(k).set(f, String(v)); return v; },
  RPUSH: (k, ...v) => L(k).push(...v), LPUSH: (k, ...v) => L(k).unshift(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; }, EVAL: () => 0,
};
const run = (cs) => cs.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return REDIS[c](...a); });
// ── Telegram и сборщик ──
const calls = [];
let base = '', failUrl = false;
const mods = {};
function load(file) {
  if (mods[file]) return mods[file].exports;
  const m = (mods[file] = { exports: {} });
  const req = (n) => (n.startsWith('.') ? load(path.posix.join(path.posix.dirname(file), n)) : createRequire(import.meta.url)(n));
  vm.runInNewContext(hub[file], { module: m, require: req, process: { env: { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg' } }, Buffer, URL, fetch, console: { error: (...a) => errors.push(a.join(' ')) } });
  return m.exports;
}
const errors = [];
const srv = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) return load(p.slice(1) + '.js')(req, res);
  let s = ''; for await (const c of req) s += c;
  const v = JSON.parse(s || '{}'), out = (j) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP' && !L('upd').length) await new Promise((r) => setTimeout(r, 300)); return out(run(v).map((result) => ({ result }))); }
  const m = p.split('/').pop(); calls.push({ m, v });
  if (m === 'sendMessage' || m === 'editMessageText') {
    if (v.text.length > 9000) return out({ ok: false, error_code: 400, description: 'too long' });
    for (const b of (v.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.copy_text || Buffer.byteLength(b.callback_data) <= 64, JSON.stringify(b));
  }
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : { message_id: calls.length } });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-expire-')), vlog = path.join(dir, 'vercel.log');
const FILE = path.join(dir, 'db.json'), PORT = 20000 + (process.pid % 20000);
// срок тот же, что посчитает программа: последнее сообщение + 3 дня; предупредили больше суток назад
const warned = (last) => ({ at: now - 25 * 36e5, due: last + 3 * DAY, batch: 'oldbatch' });
const lead = (id, name, o = {}) => { const { demo, ...x } = o; return [id, { id, name, status: 'sent', source: 'manual', city: 'Казань', contacts: {}, notes: '', createdAt: now - 40 * DAY, updatedAt: now - 40 * DAY,
  touches: [{ at: now - 30 * DAY }, { at: now - 20 * DAY }], ...x, demo: { slug: 'demo-' + id, project: 'prj_' + id, publishedUrl: `https://vitrina-demo-${id}.vercel.app`, publishedAt: now - 31 * DAY, config: {}, ...demo } }]; };
const W = { warned: warned(now - 20 * DAY) };
const seed = { leads: Object.fromEntries([
  lead('aaaa0001', 'Молчит <А>', { demo: W }),
  lead('aaaa0002', 'Оставлен без компьютера', { demo: W }),
  lead('aaaa0003', 'Новое в списке'), lead('aaaa0004', 'Второе в списке', { status: 'rejected', statusAt: now - 9 * DAY }),
  lead('aaaa0005', 'Купил', { status: 'deal', demo: W }),
  lead('aaaa0006', 'Платил и отказался', { status: 'rejected', statusAt: now - 9 * DAY, deal: { payments: [{ amount: 5000, at: now }] }, demo: W }),
  lead('aaaa0007', 'Ответил', { status: 'replied', demo: W }),
  lead('aaaa0008', 'Прислал заявку без компьютера', { demo: W }),
  lead('aaaa0009', 'Доставка не подтверждена', { demo: W, touches: [{ at: now - 30 * DAY, auto: true, ch: 'tg' }, { at: now - 20 * DAY, auto: true, ch: 'tg' }], replyCheck: { at: now, ch: 'tg', status: 'ok', mine: false } }),
]), settings: { vercelToken: 'fake', tgToken: 'fixture', tgOwner: '42', tgApi: base + '/tg', hubUrl: base, hubSecret: SECRET, hubState: { redis: true, tg: true }, hubVersion: HUB_VERSION, tgDigestHour: (new Date().getHours() + 5) % 24, tgVercel: true, discordRpc: false } };
fs.writeFileSync(FILE, JSON.stringify(seed));

let pc = null, log = '';
async function wait(what, fn) { for (let i = 0; i < 150; i++) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw Error('не дождались: ' + what + '\n' + log.slice(-1500)); }
async function on(delay) {
  pc = spawn(process.execPath, ['--import', './scripts/fake-vercel.mjs', 'server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_EXPIRE_DELAY: String(delay), FAKE_VERCEL_LOG: vlog } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  const t = Date.now(); await wait('синхронизация', () => Number(db.get('draftSnapshotAt')) > t);
}
async function off() { const p = pc; await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); }); db.delete('pc'); pc = null; }
after(() => { pc?.kill('SIGKILL'); srv.closeAllConnections(); srv.close(); });
const removed = () => (fs.existsSync(vlog) ? fs.readFileSync(vlog, 'utf8').trim().split('\n').filter((x) => !x.startsWith('GET ')) : []); // чтение адресов демо (lib/demo-links.js) ничего не снимает
const leads = async () => Object.fromEntries((await (await fetch(`http://127.0.0.1:${PORT}/api/state`)).json()).leads.map((l) => [l.id, l]));

const chat = { id: 42, type: 'private' }, sig = crypto.createHash('sha256').update(SECRET + ':tg').digest('hex');
let uid = 1;
async function tap(data) {
  const from = calls.length;
  await fetch(base + '/api/tg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': sig }, body: JSON.stringify({ update_id: uid++, callback_query: { id: 'q', data, from: { id: 42 }, message: { message_id: 7, chat } } }) });
  assert.deepEqual(errors, []);
  return wait('ответ на ' + data, () => calls.slice(from).find((c) => c.m === 'answerCallbackQuery'));
}
const btn = (v, re) => (v.reply_markup?.inline_keyboard || []).flat().find((b) => re.test(b.text));
const said = (re) => calls.findLast((c) => re.test(c.v.text || ''))?.v;

test('Без компьютера: «Оставить» и заявка с демо ждут программу', async () => {
  await on(9e6); await off();
  assert.match((await tap('xk:aaaa0002:oldbatch:0')).v.text, /Оставил/);
  H('sites').set('demo-aaaa0008', 'Прислал заявку');
  await fetch(base + '/api/e', { method: 'POST', body: JSON.stringify({ s: 'demo-aaaa0008', v: 'x', t: 'lead', text: 'Хочу сайт', f: { name: 'Анна' } }) });
  assert.deepEqual(removed(), []);
});
test('Включился: снят только молчащий, остальным предупреждение', async () => {
  await on(1500);
  const w = await wait('предупреждение', () => said(/Скоро сниму/));
  assert.match(w.text, /Новое в списке.*молчит/); assert.match(w.text, /Второе в списке.*отказ/);
  const d = await wait('снято', () => said(/Демо снято с Vercel/));
  assert.match(d.text, /Молчит &lt;А&gt;/); assert.doesNotMatch(d.text, /Оставлен|Купил|Платил|Ответил|Прислал|Доставка/);
  await new Promise((r) => setTimeout(r, 4000)); // ещё пара проверок подряд ничего не добавляет
  assert.deepEqual(removed(), ['DELETE /v9/projects/prj_aaaa0001']);
  assert.equal(calls.filter((c) => /Скоро сниму/.test(c.v.text || '')).length, 1);
  const l = await leads();
  assert.equal(l.aaaa0001.demo.publishedUrl, ''); assert.equal(l.aaaa0001.demo.slug, 'demo-aaaa0001');
  for (const id of ['aaaa0002', 'aaaa0003', 'aaaa0005', 'aaaa0006', 'aaaa0007', 'aaaa0008', 'aaaa0009']) assert.ok(l[id].demo.publishedUrl, l[id].name);
  assert.ok(l.aaaa0002.demo.keep);
});
test('Кнопки: оставить одного, оставить всех, срок в настройках', async () => {
  const w = said(/Скоро сниму/);
  await tap(btn(w, /Оставить «Новое/).callback_data); assert.ok((await leads()).aaaa0003.demo.keep);
  assert.equal((await leads()).aaaa0003.demoExpire, null);
  await tap(btn(w, /Оставить все/).callback_data); assert.ok((await leads()).aaaa0004.demo.keep);
  await wait('пустой список', () => said(/удалять больше нечего/));
  await tap('cD'); const s = await wait('настройки', () => said(/Демо-сайты/)); assert.match(s.text, /Снимать через: <b>3/);
  await tap(btn(s, /Снимать, если/).callback_data); await wait('выключено', () => btn(said(/Демо-сайты/) || {}, /▫️ Снимать, если/));
});
