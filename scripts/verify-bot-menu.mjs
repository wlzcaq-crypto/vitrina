// Обход бота: нажимаем каждую кнопку, до которой можно дойти из меню, с включённым и с выключенным компьютером.
// Telegram имитируется строго: картинку нельзя править как текст, подпись не длиннее 1024 знаков, разметка закрыта.
// Проверяем, что ни одна кнопка не молчит и не падает, а картинки приходят и сменяются на том же месте.
// Питание компьютера не трогаем: VITRINA_POWER_LOG только записывает команду. Сеть закрыта, живым заведениям ничего не уходит.
import { tgBody, tgResult, SCREEN } from './fake-tg.mjs';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { hubFiles, HUB_VERSION } from '../lib/hubsrc.js';
import { cloudFiles } from '../lib/cloud-files.js';

const SECRET = 'fixture-hub', now = Date.now(), DAY = 864e5, OUT = process.env.OUT || '';
const db = new Map();
const H = (k) => db.get(k) || db.set(k, new Map()).get(k), L = (k) => db.get(k) || db.set(k, []).get(k);
const range = (a, s, e) => a.slice(+s < 0 ? Math.max(0, a.length + +s) : +s, +e < 0 ? a.length + +e + 1 : +e + 1);
const REDIS = {
  GET: (k) => db.get(k) ?? null, SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')), DEL: (...ks) => ks.filter((k) => db.delete(k)).length, EXISTS: (k) => (db.has(k) ? 1 : 0),
  INCR: (k) => { const n = Number(db.get(k) || 0) + 1; db.set(k, String(n)); return n; }, EXPIRE: () => 1,
  HGET: (k, f) => H(k).get(f) ?? null, HMGET: (k, ...f) => f.map((x) => H(k).get(x) ?? null), HEXISTS: (k, f) => (H(k).has(f) ? 1 : 0), HSET: (k, ...kv) => { for (let i = 0; i < kv.length; i += 2) H(k).set(String(kv[i]), String(kv[i + 1])); return 1; },
  HDEL: (k, ...fs) => fs.filter((f) => H(k).delete(f)).length, HGETALL: (k) => [...H(k)].flat(), HKEYS: (k) => [...H(k).keys()], HLEN: (k) => H(k).size,
  RPUSH: (k, ...v) => L(k).push(...v), LPUSH: (k, ...v) => L(k).unshift(...v), LLEN: (k) => L(k).length, LRANGE: (k, s, e) => range(L(k), s, e), LTRIM: (k, s, e) => (db.set(k, range(L(k), s, e)), 'OK'),
  BLPOP: (k) => { const x = L(k).shift(); return x ? [k, x] : null; },
  EVAL: (lua, n, key, was, val) => { if ((db.get(key) ?? '') !== was) return 0; db.set(key, val); return 1; },
};

// ── сборщик: те же файлы, что уходят в Vercel ──
const hubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-menu-hub-'));
for (const f of [...hubFiles(), ...cloudFiles((x) => fs.readFileSync(path.join(import.meta.dirname, '..', x)))]) { const p = path.join(hubDir, f.file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(f.data, f.encoding || 'utf8')); }

// ── Telegram ──
const calls = [], chatLog = new Map(), pics = [], bad = [];
let base = '', busy = 0, lastAt = 0, pressing = '';
const strip = (t) => t.replace(/<[^>]*>/g, '').replace(/&(lt|gt|amp|quot);/g, '.');
function badHtml(t) {
  const st = [];
  for (const [, end, tag] of t.matchAll(/<(\/?)([a-z]+)[^>]*>/g)) { if (!end) st.push(tag); else if (st.pop() !== tag) return 'теги перепутаны'; }
  if (st.length) return 'тег не закрыт: ' + st;
  return /&(?!(lt|gt|amp|quot|#\d+);)/.test(t) ? 'голый &' : /<(?!\/?(b|i|u|s|a|code|pre|blockquote|tg-spoiler)\b)/.test(t) ? 'голый <' : '';
}
/** Что ответил бы настоящий Telegram: текст ошибки или ''. */
function refuse(m, v) {
  const was = chatLog.get(Number(v.message_id)), kb = v.reply_markup?.inline_keyboard;
  if (/^(edit|deleteMessage)/.test(m) && !was) return 'Bad Request: message to edit not found';
  if (m === 'editMessageText' && was.photo) return 'Bad Request: there is no text in the message to edit';
  if (m === 'editMessageCaption' && !was.photo) return 'Bad Request: there is no caption in the message to edit';
  if (!SCREEN.includes(m)) return '';
  const cap = !/Text$|^sendMessage$/.test(m);
  if (!strip(v.text || '').trim() && !cap) return 'Bad Request: message text is empty';
  if (strip(v.text || '').length > (cap ? 1024 : 4096)) return 'Bad Request: message is too long';
  if (badHtml(v.text || '')) return "Bad Request: can't parse entities: " + badHtml(v.text);
  for (const b of (kb || []).flat()) if (!b.text || !(b.url || b.copy_text || (b.callback_data && Buffer.byteLength(b.callback_data) <= 64))) return 'Bad Request: BUTTON_DATA_INVALID ' + JSON.stringify(b);
  if (/^edit/.test(m) && was.key === JSON.stringify([v.text, kb, v.media?.media || ''])) return 'Bad Request: message is not modified';
  return '';
}
const srv = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) {
    const f = hubDir + p + '.js';
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    return createRequire(hubDir + '/x.js')(f)(req, res);
  }
  const chunks = []; for await (const c of req) chunks.push(c);
  const v = await tgBody(Buffer.concat(chunks), req.headers['content-type']);
  const out = (j) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
  if (p === '/pipeline') { if (v[0]?.[0] === 'BLPOP') for (let i = 0; i < 25 && !L('upd').length; i++) await new Promise((r) => setTimeout(r, 12)); return out(v.map(([c, ...a]) => { if (!REDIS[c]) throw Error('нет команды ' + c); return { result: REDIS[c](...a) }; })); }
  if (p.startsWith('/ai/')) { await new Promise((r) => setTimeout(r, 400)); return out({ choices: [{ message: { content: JSON.stringify({ tagline: 'Стрижём', sub: 'Заходите', about: ['Работаем с утра.'], text: 'Здравствуйте! Сайт стоит 4 990 ₽.' }) } }] }); }
  const m = p.split('/').pop(), no = refuse(m, v);
  calls.push({ m, v, no }); lastAt = Date.now();
  if (no) { if (!/not modified/.test(no)) bad.push(`${pressing}: ${m} ${no}`); return out({ ok: false, error_code: 400, description: no }); }
  let id = Number(v.message_id) || 0;
  if (/^send/.test(m)) id = 1000 + calls.length + chatLog.size;
  if (m === 'deleteMessage') chatLog.delete(id);
  else if (SCREEN.includes(m)) chatLog.set(id, { photo: /Photo|Media|Caption/.test(m), key: JSON.stringify([v.text, v.reply_markup?.inline_keyboard, v.media?.media || '']), kb: v.reply_markup?.inline_keyboard || [], text: v.text || '' });
  if (v.pic) { const b = Buffer.from(await v.pic.arrayBuffer()); pics.push(b); if (OUT) fs.writeFileSync(path.join(OUT, `${mode}-${pressing.replace(/\W+/g, '_')}.png`), b); }
  if (m === 'sendMediaGroup') return out({ ok: true, result: [{ message_id: id, photo: [{ file_id: 'F1' }] }, { message_id: id + 1, photo: [{ file_id: 'F2' }] }] });
  out({ ok: true, result: m === 'getMe' ? { username: 'fixture_bot' } : tgResult(m, id) });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
base = 'http://127.0.0.1:' + srv.address().port;
Object.assign(process.env, { HUB_SECRET: SECRET, KV_REST_API_URL: base, KV_REST_API_TOKEN: 't', TG_API: base + '/tg', HUB_BASE: base });

// ── программа ──
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-menu-')), POWER = path.join(dir, 'power.log');
const lead = (id, o) => [id, { id, name: id, status: 'new', source: 'manual', city: 'Казань', kind: 'cafe', group: 'food', contacts: { phones: ['7999' + String(1000000 + Number(id.slice(-4)))], telegram: '@name_' + id }, touches: [], goods: [], notes: '', createdAt: now - DAY, updatedAt: now - DAY, ...o }];
const touch = (days, o) => [{ at: now - days * DAY, variant: 'demo', ch: 'tg', auto: true, ...o }];
const seed = { leads: Object.fromEntries([
  lead('dddd0001', { name: 'Кофейня <Пар> & Ко' }), lead('dddd0002', { name: 'Пора напомнить', status: 'sent', touches: touch(5) }),
  lead('dddd0003', { name: 'Ответили нам', status: 'replied', touches: touch(2) }), lead('dddd0004', { name: 'Сделка', status: 'deal', touches: touch(9), deal: { price: 15000 } }),
  lead('dddd0005', { name: 'С сайтом', contacts: { phones: ['79991112233'], website: 'http://site.invalid' } }),
  lead('dddd0006', { name: 'С демо', status: 'sent', touches: touch(1), demo: { slug: 'fixture', url: '/s/fixture/', publishedUrl: 'https://fixture-demo.vercel.app', publishedAt: now - DAY, opens: 5, lastOpenAt: now - 3600e3, config: {} } }),
]),
settings: { tgToken: 'fixture', tgOwner: '42', tgApi: base + '/tg', hubUrl: base, hubSecret: SECRET, hubState: { redis: true, tg: true }, hubVersion: HUB_VERSION, tgDigestHour: (new Date().getHours() + 5) % 24, discordRpc: false, aiProvider: 'custom', aiUrl: base + '/ai', aiModels: { custom: 'fixture' }, customAiKey: 'fixture', outreach: { logged: {}, watch: false, autoCheck: false, from: 0, to: 24 } } };
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(seed));
const PORT = 20000 + ((process.pid * 7 + 3) % 20000);
let pc = null, log = '', mode = 'on';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(what, fn, sec = 30) { for (let i = 0; i < sec * 20; i++) { const x = await fn(); if (x) return x; await sleep(50); } throw Error('не дождались: ' + what + '\n' + log.slice(-1500)); }
async function on() {
  pc = spawn(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(PORT), VITRINA_DATA_DIR: dir, NO_OPEN: '1', VITRINA_OFFLINE: '1', VITRINA_POWER_LOG: POWER } });
  pc.stdout.on('data', (d) => (log += d)); pc.stderr.on('data', (d) => (log += d));
  const t = Date.now(); await wait('синхронизация', () => db.has('pc') && Number(db.get('draftSnapshotAt')) > t);
}
async function off() { const p = pc; pc = null; await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); }); db.delete('pc'); }
after(() => { pc?.kill('SIGTERM'); srv.closeAllConnections(); srv.close(); });

// ── нажатия ──
const chat = { id: 42, type: 'private' }, sig = crypto.createHash('sha256').update(SECRET + ':tg').digest('hex');
let uid = 1;
const post = (u) => fetch(base + '/api/tg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': sig }, body: JSON.stringify({ update_id: uid++, ...u }) });
/** Дождаться, пока бот ответит и замолчит. */
async function settle(done, sec = 12) { for (let t = Date.now(); Date.now() - t < sec * 1000; await sleep(15)) if (done() && Date.now() - lastAt > 70) return true; return false; }
async function press(data, mid) {
  calls.length = 0; pressing = data; lastAt = Date.now();
  const src = chatLog.get(mid);
  await post({ callback_query: { id: 'q' + uid, data, from: { id: 42 }, message: { message_id: mid, chat, ...(src?.photo ? { photo: [{ file_id: 'x' }] } : {}) } } });
  const ok = await settle(() => calls.some((c) => c.m === 'answerCallbackQuery'));
  return { ok, screens: calls.filter((c) => SCREEN.includes(c.m) && !c.no), toast: calls.find((c) => c.m === 'answerCallbackQuery')?.v.text || '', same: calls.some((c) => /not modified/.test(c.no)), acks: calls.filter((c) => c.m === 'answerCallbackQuery').length, all: calls.slice() };
}
const say = async (text, until = (c) => SCREEN.includes(c.m)) => { calls.length = 0; pressing = text; lastAt = Date.now(); await post({ message: { message_id: uid, text, chat, from: { id: 42 } } }); await settle(() => calls.some(until)); return calls.filter((c) => SCREEN.includes(c.m) && !c.no); };
const kbOf = (s) => (s.v.reply_markup?.inline_keyboard || []).flat();

// не нажимаем: удаление карточек (кончится база), подтверждение питания, закрытия, отвязки и установки, живой поиск
const SKIP = /^(DL|pW|pU|PZ|pQ|qp:.*:(confirm|cancel))/;
const kindOf = (d) => d.replace(/\b(dddd\d+|n[a-z0-9]{8,})\b/g, 'ID').replace(/[a-z0-9]{8}(?=:|$)/g, (x) => (/\d/.test(x) ? '#' : x)).replace(/\d+/g, '#');

async function crawl(start, budget) {
  const seen = new Set(), queue = [start], silent = [], fails = [], labels = new Map(), t = Date.now();
  let n = 0;
  while (queue.length && Date.now() - t < budget) {
    const { data, from } = queue.shift(), k = kindOf(data);
    if (seen.has(k) || SKIP.test(data)) continue;
    seen.add(k); n++;
    // нажимаем на том экране, где кнопка и лежит
    const mid = 500 + n, src = from || { photo: false, kb: [], text: '' };
    chatLog.set(mid, { ...src, key: '' });
    const r = await press(data, mid);
    if (!r.ok) silent.push(data + ': нет ответа на нажатие');
    else if (!r.screens.length && !r.toast && !r.same && !r.all.some((c) => /^(sendMediaGroup|sendDocument|deleteMessage)$/.test(c.m))) silent.push(data + ': ничего не произошло');
    if (/undefined|Это личный бот|\[object|NaN|TypeError|is not|Cannot/.test(r.toast + r.screens.map((s) => s.v.text).join())) fails.push(data + ': ' + (r.toast || r.screens.map((s) => s.v.text).join(' | ')).slice(0, 300));
    if (r.acks > 1) fails.push(data + ': на нажатие ответили ' + r.acks + ' раза');
    for (const s of r.screens) for (const b of kbOf(s)) if (b.callback_data) {
      labels.set(b.text, (labels.get(b.text) || new Set()).add(kindOf(b.callback_data)));
      queue.push({ data: b.callback_data, from: { photo: /Photo|Media|Caption/.test(s.m), kb: [], text: s.v.text } });
    }
  }
  return { n, left: queue.filter((q) => !seen.has(kindOf(q.data)) && !SKIP.test(q.data)).map((q) => q.data), silent, fails, seen, labels };
}

const tour = (m) => async () => {
  mode = m; if (!pc) await on(); if (m === 'off') { await sleep(1500); await off(); }
  const first = await say('/menu', (c) => c.m === 'sendPhoto');
  assert.ok(first.some((s) => s.m === 'sendPhoto'), 'меню пришло с картинкой');
  bad.length = 0;
  const r = await crawl({ data: 'm' }, 100000);
  if (process.env.SHOW) console.log(m, r.n, [...r.seen].join(' '), '\nне успели', r.left);
  assert.deepEqual({ silent: r.silent, fails: r.fails, bad: [...new Set(bad)], left: r.left }, { silent: [], fails: [], bad: [], left: [] });
  assert.ok(r.n > 60, 'обошли мало: ' + r.n);
};

test('Компьютер включён: каждая кнопка что-то делает', { skip: process.env.MODE === 'off' }, tour('on'));
test('«Что запущено»: видно работу и её можно остановить', { skip: process.env.MODE === 'off' }, async () => {
  mode = 'on'; pressing = ''; if (!pc) await on();
  const text = (r) => r.screens.map((s) => s.v.text).join('\n');
  let mid = 9000;
  const tap = (data) => { chatLog.set(++mid, { photo: false, kb: [], text: '', key: '' }); return press(data, mid); };
  // выключение по таймеру: команда только пишется в файл
  let r = await tap('pw:off'); await tap(r.screens.flatMap(kbOf).find((b) => /Да/.test(b.text)).callback_data);
  r = await tap('rn'); assert.match(text(r), /скоро выключится/);
  await tap(r.screens.flatMap(kbOf).find((b) => /Отменить/.test(b.text)).callback_data);
  r = await tap('rn'); assert.doesNotMatch(text(r), /скоро выключится/);
  assert.deepEqual(fs.readFileSync(POWER, 'utf8').trim().split('\n').slice(-2), ['off', 'cancel']);
  // много демо сразу
  const api = (u, body) => fetch(`http://127.0.0.1:${PORT}${u}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}).then((x) => x.json());
  const ids = [];
  for (let i = 0; i < 12; i++) ids.push((await api('/api/leads', { name: 'Барбершоп ' + i, city: 'Казань', address: 'Тестовая, ' + i, kind: 'barber', contacts: { phones: ['+7900000' + (1000 + i)] } })).id);
  await api('/api/demo/bulk', { ids, ai: true, publish: false, parallel: 1 });
  r = await tap('rn'); assert.match(text(r), /Демо-сайты: готово \d+ из 12/);
  assert.match(text(await tap('m')), /Сейчас: Демо-сайты/);
  await tap(r.screens.flatMap(kbOf).find((b) => /Остановить/.test(b.text)).callback_data);
  await wait('остановка', async () => !(await api('/api/demo/bulk')).running);
  assert.ok((await api('/api/demo/bulk')).items.filter((x) => x.state === 'ok').length < 12, 'остановлено до конца');
  assert.doesNotMatch(text(await tap('rn')), /Демо-сайты/);
});
test('Компьютер выключен: каждая кнопка что-то делает', { skip: process.env.MODE === 'on' }, tour('off'));
