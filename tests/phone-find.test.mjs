import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { phoneFull, phoneHas } from '../public/js/phone-find.js';
import { findPlace, sameName } from '../lib/find-place.js';
import { toDraft } from '../lib/providers/dgisweb.js';

const FORMS = ['79274554558', '89274554558', '9274554558', '+79274554558', '+7 (927) 455-45-58', '8 (927) 455-45-58', '8-927-455-45-58', '8 927 455 45 58', '+7 8 927 455 45 58', 'тел. 8 927 455-45-58', ' +7 927 455–45–58 '];
const all = async (g) => { const out = []; for await (const x of g) out.push(x); return out; };

test('Номер в любом виде приводится к одному', () => {
  for (const x of FORMS) assert.equal(phoneFull(x), '79274554558', x);
  assert.equal(phoneFull('8 (843) 252-34-52'), '78432523452');
  for (const x of ['', '12345', 'Кафе 24', '1000 мелочей', '252-34-52', 'ул. Ленина, 5', '1655123456', '+375 29 123-45-67', 'id79274554558']) assert.equal(phoneFull(x), '', x);
});

test('В базе номер находится в любом виде и по части', () => {
  for (const saved of ['79274554558', '89274554558', '+7 (927) 455-45-58', '9274554558']) for (const x of [...FORMS, '455-45-58', '8 927 455', '+7 927 455', '54558'])
    assert.ok(phoneHas(x, ['78432523452', saved]), `${x} в ${saved}`);
  for (const x of ['', '558', '8 927 455-45-59', 'Кафе 45455', 'Борода']) assert.equal(phoneHas(x, ['79274554558']), false, x);
});

test('В строке бота ищем по каждому номеру отдельно, а не по склейке', () => {
  const q = '+7 843 252-34-52 +7 927 455-45-58 boroda ул. Чистопольская, 81';
  assert.ok(phoneHas('8 (927) 455-45-58', q)); assert.ok(phoneHas('252-34-52', q));
  assert.equal(phoneHas('34527927', q), false); assert.equal(phoneHas('12345', ''), false);
});

test('Функция работает и текстом, без внешних имён: так её получает сборщик', () => {
  const f = vm.runInNewContext('(' + phoneHas.toString() + ')');
  assert.ok(f('8 927 455-45-58', '+7 927 455-45-58'));
});

test('На карты уходят только цифры, без города, и чужие карточки отсеиваются', async () => {
  const asked = [];
  const mod = { search: async function* (o) { asked.push([o.city, o.query]); yield { name: 'Чужой', contacts: { phones: ['74950000000'] } }; yield { name: 'Наш', contacts: { phones: ['79274554558'] } }; yield { name: 'Без телефона', contacts: { phones: [] }, contactsKnown: false }; } };
  const got = await all(findPlace({ mod, text: '+7 (927) 455-45-58', cities: ['Москва', 'Казань'] }));
  assert.deepEqual(asked, [['', '79274554558']]);
  assert.deepEqual(got.map((x) => [x.name, x.contacts.phones[0]]), [['Наш', '79274554558'], ['Без телефона', '79274554558']]);
});

test('По названию ищем в выбранных городах и берём только похожие', async () => {
  const asked = [];
  const mod = { search: async function* (o) { asked.push(o.city); yield { name: 'Dogma' }; yield { name: 'Другое' }; } };
  assert.deepEqual((await all(findPlace({ mod, text: 'Догма', cities: ['Казань', 'Уфа'] }))).map((x) => x.name), ['Dogma', 'Dogma']);
  assert.deepEqual(asked, ['Казань', 'Уфа']);
  assert.ok(sameName('Твой Барбер', 'ТвойБарбер')); assert.equal(sameName('Борода', 'Усы'), false);
});

test('Город заведения из 2ГИС берётся из его карточки, если в поиске города не было', () => {
  const it = { id: '1', name: 'Raccoon coffee', adm_div: [{ type: 'country', name: 'Россия' }, { type: 'city', name: 'Казань' }] };
  assert.equal(toDraft(it, { city: '' }).city, 'Казань'); assert.equal(toDraft(it, { city: 'Уфа' }).city, 'Уфа');
});
