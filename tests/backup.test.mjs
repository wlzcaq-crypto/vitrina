import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createBackups, DAILY_KEEP, OTHER_KEEP } from '../lib/backup.js';
import { mergeBack } from '../lib/backup-merge.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-bk-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return { inner: path.join(d, 'in'), outer: path.join(d, 'out') }; };
const snap = (n = 2) => ({ withKeys }) => ({ at: 5, leads: Object.fromEntries(Array.from({ length: n }, (_, i) => ['l' + i, { id: 'l' + i }])), settings: { tgToken: withKeys ? 'секрет' : '' } });
const T = 1000; // копия снята в 1000
const L = (id, x = {}) => ({ id, name: id, status: 'new', createdAt: 1, updatedAt: 1, notes: '', ...x });
const base = (...l) => ({ at: T, leads: Object.fromEntries(l.map((x) => [x.id, x])), blacklist: [], docSeq: 0 });

test('восстановление не подменяет согласие этой установки', async (t) => {
  const prev = process.env.VITRINA_DATA_DIR;
  process.env.VITRINA_DATA_DIR = tmp(t).inner;
  t.after(() => { if (prev === undefined) delete process.env.VITRINA_DATA_DIR; else process.env.VITRINA_DATA_DIR = prev; });
  const store = await import('../lib/store.js');
  const mine = { at: 1, data: true, device: false };
  store.updateSettings({ terms: mine });
  for (const terms of [null, { at: 2, data: true, device: true }]) {
    store.restore({ leads: {}, settings: { terms } });
    assert.deepEqual(store.settings().terms, mine);
  }
  store.updateSettings({ terms: null });
  store.restore({ leads: {}, settings: { terms: mine } });
  assert.equal(store.settings().terms, null);
});
test('одна копия на календарный день, ручные её не заменяют', (t) => {
  const b = createBackups(tmp(t));
  b.write(snap(), 'manual', new Date(2026, 11, 22, 9, 0));
  assert.match(b.daily(snap(), 2, new Date(2026, 11, 22, 23, 50)), /^db-2026-12-22_23-50-auto\.json$/);
  assert.equal(b.daily(snap(), 2, new Date(2026, 11, 22, 23, 59)), '');
  assert.ok(b.daily(snap(), 2, new Date(2026, 11, 23, 0, 5)));
  assert.equal(b.daily(snap(0), 0, new Date(2026, 11, 24)), '', 'пустую базу не копируем');
});
test('ежедневные и остальные хранятся отдельно, ключи наружу не уходят', (t) => {
  const d = tmp(t), b = createBackups(d);
  for (let i = 1; i <= 20; i++) b.daily(snap(), 2, new Date(2026, 10, i, 12));
  for (let i = 0; i < 15; i++) b.write(snap(), 'manual', new Date(2026, 11, 1, 12, 0)); // все за одну минуту
  const all = b.list();
  assert.equal(all.filter((x) => x.daily).length, DAILY_KEEP);
  assert.equal(all.filter((x) => !x.daily).length, OTHER_KEEP);
  assert.equal(fs.readdirSync(d.outer).length, DAILY_KEEP + OTHER_KEEP);
  for (const f of fs.readdirSync(d.outer)) assert.ok(!fs.readFileSync(path.join(d.outer, f), 'utf8').includes('секрет'));
  assert.ok(fs.readFileSync(path.join(d.inner, all[0].name), 'utf8').includes('секрет'));
});
test('папку программы удалили: копии видны из второй папки; битая пропускается', (t) => {
  const d = tmp(t), b = createBackups(d);
  b.write(snap(3), 'auto', new Date(2026, 11, 1)); b.write(snap(4), 'auto', new Date(2026, 11, 2));
  fs.rmSync(d.inner, { recursive: true });
  assert.deepEqual(b.list().map((x) => x.out), [true, true]);
  fs.writeFileSync(path.join(d.outer, b.list()[0].name), '{"leads":{"a"');
  assert.equal(Object.keys(b.latest().data.leads).length, 3);
  assert.throws(() => b.read(b.list()[0].name), /повреждена/);
  assert.throws(() => b.read('../db.json'), /Неверное имя/);
});
test('ошибка записи видна, следующая попытка пройдёт', (t) => {
  const d = tmp(t), b = createBackups(d);
  fs.writeFileSync(d.inner, 'файл вместо папки');
  assert.equal(b.daily(snap(), 2), ''); assert.ok(b.last.error);
  fs.rmSync(d.inner); assert.ok(b.daily(snap(), 2)); assert.equal(b.last.error, '');
});

test('удалённые возвращаются с перепиской, новые и правки остаются', () => {
  const chat = { ch: 'tg', items: [{ side: 'in', text: 'да' }] };
  const r = mergeBack(base(L('a', { notes: 'новая', updatedAt: 9 }), L('n', { createdAt: 2000 })), base(L('a'), L('b', { chat, touches: [{ at: 5 }] })));
  assert.deepEqual(Object.keys(r.leads).sort(), ['a', 'b', 'n']);
  assert.equal(r.leads.a.notes, 'новая'); assert.deepEqual(r.leads.b.chat, chat);
  assert.deepEqual([r.count.returned, r.count.changed], [1, 1]);
});
test('прежний вид: заметка и статус как в копии, но отправленное после неё не забывается', () => {
  const sent = [{ at: 1500, ch: 'tg' }], cur = base(L('a', { notes: 'x', status: 'rejected', updatedAt: 9 }), L('s', { notes: 'x', status: 'sent', touches: sent, updatedAt: 9 }), L('d', { status: 'deal', deal: { pays: [1] }, updatedAt: 9 }));
  const { leads } = mergeBack(cur, base(L('a'), L('s'), L('d')), { full: true });
  assert.deepEqual([leads.a.notes, leads.a.status], ['', 'new']);
  assert.deepEqual([leads.s.notes, leads.s.status, leads.s.touches], ['', 'sent', sent]);
  assert.deepEqual([leads.d.status, leads.d.deal], ['deal', { pays: [1] }]);
});
test('чёрный список: убранные туда не возвращаются, снятые не попадают снова', () => {
  const cur = { ...base(L('free')), blacklist: [{ id: 'x', leadId: 'gone', keys: [] }], docSeq: 7 };
  const copy = { ...base(L('free', { blocked: true }), L('gone')), blacklist: [{ id: 'y', leadId: 'free', keys: [] }, { id: 'z', leadId: 'old', keys: [] }], docSeq: 3 };
  const r = mergeBack(cur, copy);
  assert.ok(!r.leads.gone); assert.equal(r.count.blocked, 1); assert.equal(r.docSeq, 7);
  assert.deepEqual(r.blacklist.map((b) => b.id), ['x', 'z']);
});
test('карточка с грубым отказом удалена вместе со всеми: возвращается и остаётся под запретом', () => {
  const black = [{ id: 'x', leadId: 'rude', keys: ['tel:1'], auto: true }], rude = L('rude', { blocked: true, status: 'rejected' });
  const r = mergeBack({ ...base(), blacklist: black }, { ...base(rude), blacklist: black });
  assert.equal(r.leads.rude.blocked, true); assert.deepEqual(r.blacklist, black);
  assert.deepEqual(mergeBack(base(), { ...base(), blacklist: black }, { freed: () => true }).blacklist, []);
});
test('заведение нашли заново: дубля нет, переписка переходит к новой карточке', () => {
  const twin = L('new', { createdAt: 2000 });
  const r = mergeBack(base(twin), base(L('old', { status: 'sent', touches: [{ at: 5 }] })), { findDup: () => twin });
  assert.deepEqual(Object.keys(r.leads), ['new']);
  assert.deepEqual([r.leads.new.status, r.leads.new.touches.length], ['sent', 1]);
});
test('демо: ждущее снятия живо, снятое помечено', () => {
  const demo = (slug) => ({ slug, publishedUrl: 'https://' + slug, videoAt: 5 });
  const { leads } = mergeBack(base(), base(L('a', { demo: demo('live') }), L('b', { demo: demo('dead') })), { trash: [{ slug: 'live' }] });
  assert.equal(leads.a.demo.publishedUrl, 'https://live'); assert.equal(leads.a.demo.videoAt, null);
  assert.equal(leads.b.demo.publishedUrl, ''); assert.equal(leads.b.demo.takenDown.why, 'deleted');
});
test('отмена возврата: вернувшиеся уходят, кроме тех, кому уже написали', () => {
  const r = mergeBack(base(L('a'), L('b'), L('c', { touches: [{ at: 1500 }] }), L('n', { createdAt: 2000 })), base(L('a')), { undo: true });
  assert.deepEqual(Object.keys(r.leads).sort(), ['a', 'c', 'n']); assert.equal(r.dropped[0].id, 'b');
});
