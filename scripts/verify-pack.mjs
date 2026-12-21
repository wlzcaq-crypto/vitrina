// Выгрузка карточки для сайта. node --test scripts/verify-pack.mjs
// Без интернета: ответы карт повторяют живые, фото подставные.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPack, packData, photoVariants, imageExt, packName } from '../lib/leadpack.js';
import { goodsFromState, cleanGoods, photosFromApi } from '../lib/providers/yandex.js';
import { photosFromApi as dgisPhotos } from '../lib/providers/dgisweb.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]);
const ya = (n) => `https://avatars.mds.yandex.net/get-altay/1/2a${n}/XXL`;
const lead = {
  id: 'a1', name: 'Барбер: "Лев" | тест', city: 'Казань', address: 'ул. Мира, 1', rubrics: ['Барбершоп'], rating: 4.9, reviews: 10,
  contacts: { phones: ['79990000000'], telegram: 'lev' }, notes: 'СЕКРЕТ', deal: { price: 77777 }, potential: 88, weak: [{ label: 'ЖАЛОБА' }],
  schedule: { Mon: { working_hours: [{ from: '10:00', to: '21:00' }] } }, photos: [ya(1)], goods: [{ name: 'Старая', price: '1 ₽' }],
};

test('ответы Яндекса: весь прайс и подписи к фото', () => {
  const it = { fullObjects: { categories: ['Барбер', 'Топ'].map((categoryName) => ({ categoryName, categoryItems: [{ title: 'Стрижка', price: '1300', currency: '₽', description: 'x'.repeat(900), photoLink: 'https://avatars.mds.yandex.net/get-sprav-products/5/2a0/{size}' }, { title: 'Бритьё' }] })) } };
  const g = cleanGoods(goodsFromState(it), { max: 500, text: 1500 });
  assert.equal(g.length, 4); // та же услуга и цена у другого мастера не повтор
  assert.deepEqual([g[0].price, g[0].category, g[0].description.length], ['1300 ₽', 'Барбер', 900]);
  assert.equal(g[0].photo, 'https://avatars.mds.yandex.net/get-sprav-products/5/2a0/XXL');
  assert.equal(cleanGoods(goodsFromState(it)).length, 2); // обычная загрузка работает как раньше
  assert.deepEqual(goodsFromState(null), []);
  assert.deepEqual(photosFromApi(JSON.stringify({ data: [{ url: ya(1).replace('XXL', 'XXXL'), tags: [{ name: 'Интерьер' }] }, { url: 'http://evil/x' }] })), [{ url: ya(1), tag: 'Интерьер' }]);
  assert.deepEqual(photosFromApi('<html>'), []);
  assert.deepEqual(dgisPhotos(JSON.stringify({ items: [{ url: 'https://i1.photo.2gis.com/images/branch/1.jpg' }, { url: 'https://i1.photo.2gis.com/images/profile/2.jpg' }] })), ['https://i1.photo.2gis.com/images/branch/1.jpg']);
});

test('адреса фото: большой размер, в локальную сеть не ходим', () => {
  assert.deepEqual(photoVariants(ya(1)), [ya(1).replace('XXL', 'orig'), ya(1)]);
  for (const u of ['http://127.0.0.1/a', 'http://localhost/a', 'http://[::1]/a', 'http://nas.local/a', 'file:///c:/a', '', null]) assert.deepEqual(photoVariants(u), [], String(u));
  assert.equal(imageExt(Buffer.from('<!DOCTYPE html><html>')), '');
});

test('архив: фото, прайс и данные, без внутренних заметок', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-pack-'));
  try {
    let calls = 0;
    const fetchFn = async (u) => {
      calls++;
      if (u.includes('2a3/')) return { ok: false };
      if (u.includes('2a2/orig')) return { ok: true, arrayBuffer: async () => Buffer.from('<html>нет такого размера</html>') };
      return { ok: true, arrayBuffer: async () => jpg };
    };
    const svc = 'https://avatars.mds.yandex.net/get-sprav-products/5/2a9/XXL';
    const full = { photos: [ya(1), ya(2), ya(3)], photoTags: { [ya(2)]: 'Интерьер' }, goods: [{ name: 'Стрижка | топ', price: '1300 ₽', category: 'Топ', photo: svc }, { name: 'Борода', price: null, category: 'Топ', photo: svc }], reviewTexts: [{ rating: 5, text: 'Отличный барбершоп, хожу второй год и всем советую' }, { rating: 1, text: 'Ужасно, никогда больше сюда не приду, не советую' }] };
    const r = await buildPack({ lead, full, dir, fetchFn });
    assert.deepEqual([r.photos, r.goods, r.lost], [2, 2, 1]);
    assert.equal(calls, 1 + 2 + 2 + 1); // общее фото двух услуг скачано один раз
    const at = (...p) => path.join(dir, packName, ...p);
    const info = fs.readFileSync(at('info.md'), 'utf8'), raw = fs.readFileSync(at('data.json'), 'utf8'), data = JSON.parse(raw);
    for (const t of [info, raw]) assert.ok(!/СЕКРЕТ|77777|ЖАЛОБА|potential|Ужасно|undefined|NaN/.test(t));
    assert.match(info, /\| Стрижка \/ топ \| 1300 ₽ \|.*services\/service-001\.jpg/);
    assert.match(info, /Борода \| не указана/);
    assert.match(info, /photo-002\.jpg: Интерьер/);
    assert.match(info, /Пн: 10:00–21:00/);
    assert.equal(data.contacts.phones[0], '+79990000000');
    for (const x of [...data.photos.map((p) => p.file), ...data.services.map((s) => s.photo)].filter(Boolean)) assert.ok(fs.existsSync(at(x)), x);
    const list = JSON.parse(execFileSync('python3', ['-I', '-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps(z.namelist()))', path.join(dir, `${packName}.zip`)]));
    assert.deepEqual(list.sort(), ['data.json', 'info.md', 'photos/photo-001.jpg', 'photos/photo-002.jpg', 'prices.xlsx', 'services/service-001.jpg']);
    // повторная выгрузка убирает старые файлы
    await buildPack({ lead, full: { ...full, photos: [ya(1)] }, dir, fetchFn });
    assert.equal(fs.readdirSync(at('photos')).length, 1);
    assert.deepEqual(fs.readdirSync(dir).sort(), [packName, `${packName}.zip`]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('карты не ответили: берём то, что в карточке', () => {
  assert.equal(packData(lead).services[0].name, 'Старая');
  const empty = packData({ name: 'Пусто', contacts: null });
  assert.deepEqual([empty.photos, empty.services, empty.hours], [[], [], []]);
});

test('сервер: выгрузка, архив и удаление вместе с карточкой', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-pack-'));
  const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port; await new Promise((r) => s.close(r));
  const base = `http://127.0.0.1:${port}`;
  const app = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(port), NO_OPEN: '1', VITRINA_REVIEW: '1', VITRINA_OFFLINE: '1', VITRINA_NO_UPDATES: '1', VITRINA_APP_DIR: root, VITRINA_DATA_DIR: path.join(dir, 'data') } });
  const call = async (p, body, method = body ? 'POST' : 'GET') => fetch(base + p, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
  try {
    for (let i = 0; ; i++) { try { await call('/api/state'); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 80)); } }
    const made = await (await call('/api/leads', { name: 'Лев', city: 'Казань', kind: 'beauty', contacts: { phones: ['79990000000'] } })).json();
    const id = made.id || made.lead.id;
    assert.equal((await call(`/api/leads/${id}/pack/file`)).status, 404);
    await call(`/api/leads/${id}`, { goods: [{ name: 'Стрижка', price: '1500 ₽' }] }, 'PATCH');
    const r = await call(`/api/leads/${id}/pack`, {});
    const out = await r.json();
    assert.equal(r.status, 200, JSON.stringify(out));
    assert.equal(out.goods, 1);
    assert.ok(out.lead.packAt);
    const z = await call(`/api/leads/${id}/pack/file`);
    assert.match(z.headers.get('content-disposition'), /filename\*=UTF-8''%D0%9B%D0%B5%D0%B2\.zip/);
    assert.equal(Buffer.from(await z.arrayBuffer()).toString('latin1', 0, 2), 'PK');
    await call(`/api/leads/${id}`, null, 'DELETE');
    assert.deepEqual(fs.readdirSync(path.join(dir, 'data', 'orders')), []);
  } finally { app.kill(); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(dir, { recursive: true, force: true }); }
});
