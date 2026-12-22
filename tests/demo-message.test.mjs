import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_NOTE, demoNote, demoGaps, explainDemo } from '../public/js/pitch.js';
import { objectionText } from '../public/js/objections.js';
import { pitchMessage } from '../lib/pitch.js';
import { writeMessage, dropOffer } from '../lib/ai.js';
import { checkPhotos } from '../lib/photo-check.js';

const link = 'https://vitrina-test.vercel.app';
const goods = (n, price = 1000) => Array.from({ length: n }, (_, i) => ({ name: 'Услуга ' + i, price }));
const photos = (n) => Array.from({ length: n }, (_, i) => `https://img.test/${i}.jpg`);
const lead = (o = {}) => ({ name: 'Дом', kind: 'barber', group: 'beauty', rating: 5, reviews: 193, contacts: {}, presence: 'phone', booking: { via: 'YCLIENTS' }, detailsAt: 1, goods: goods(8), photos: photos(8), ...o,
  demo: { slug: 'dom', publishedUrl: link, config: { photos: o.photos || photos(8), services: [], meta: { goodsFromMaps: (o.goods || goods(8)).length > 0 } }, ...(o.demo || {}) } });
const s = { linkFirst: true };

test('ссылка подаётся, а не спрашивается', () => {
  for (const shortMsg of [false, true]) for (const v of ['demo', 'mix']) {
    const t = pitchMessage(lead(), { linkFirst: true, shortMsg }, v, link);
    assert.match(t, /Вот демо-сайт/);
    assert.doesNotMatch(t, /скин|скрин/i);
    assert.ok(t.endsWith('Как вам?'), t);
    assert.equal(t.split('?').length, 2, t);
  }
  assert.match(pitchMessage(lead(), {}, 'mix', link), /Могу скинуть скрин/);
  assert.ok(!pitchMessage(lead(), {}, 'mix', link).includes(link));
});

test('данных хватает: обычное пояснение, про нехватку молчим', () => {
  assert.equal(demoNote(lead()), DEMO_NOTE);
  assert.doesNotMatch(pitchMessage(lead(), s, 'mix', link), /не нашёл|мало|для примера/);
});

test('пояснение называет только то, чего нет', () => {
  assert.match(demoNote(lead({ photos: [] })), /Фото я там не нашёл\. .*добавлю ваши фото\.$/);
  assert.match(demoNote(lead({ photos: photos(2) })), /Фото там мало\./);
  assert.match(demoNote(lead({ goods: [] })), /Услуг и цен я там не нашёл, поэтому услуги на сайте пока для примера/);
  assert.match(demoNote(lead({ goods: goods(8, '') })), /Цен я там не нашёл\./);
  assert.match(demoNote(lead({ goods: goods(2), photos: [] })), /Фото я там не нашёл и услуг там мало/);
  assert.match(demoNote(lead({ photosBad: photos(8) })), /Фото оттуда не открываются/);
  assert.match(demoNote(lead({ photosBad: photos(6) })), /Часть фото оттуда не открывается/);
  // открылось достаточно: одно пропавшее фото не повод оправдываться
  assert.equal(demoNote(lead({ photosBad: photos(1) })), DEMO_NOTE);
});

test('карточку не читали: не утверждаем, что на картах пусто', () => {
  const n = demoNote(lead({ detailsAt: 0, goods: [], photos: [] }));
  assert.doesNotMatch(n, /не нашёл|мало/);
  assert.match(n, /Услуги на сайте пока для примера/);
});

test('цены от нейросети в демо названы примером, фото из конструктора засчитаны', () => {
  const l = lead({ goods: [], photos: [], demo: { config: { photos: photos(5), services: [{ name: 'Стрижка', price: 'от 1 500 ₽' }], meta: { goodsFromMaps: false } } } });
  assert.equal(demoGaps(l).photos, '');
  assert.match(demoNote(l), /услуги и цены на сайте пока для примера/);
});

test('текст не обещает того, чего в демо нет', () => {
  const l = lead({ goods: [], photos: [] });
  for (const shortMsg of [false, true]) for (const v of ['demo', 'mix']) {
    const before = pitchMessage(l, { linkFirst: true, shortMsg }, v, link).split('Вот демо-сайт')[0];
    assert.doesNotMatch(before, /фото|с ценами|и ценами|услуги, цены/, before);
  }
  assert.doesNotMatch(objectionText('yes', l, {}, link).split('Это демо-шаблон')[0], /фото|цены/);
  assert.equal(explainDemo(explainDemo('а', l), l), explainDemo('а', l));
});

test('нейросеть: вопрос «Скинуть посмотреть?» перед ссылкой убирается', async () => {
  const real = globalThis.fetch;
  let reply = '';
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: reply } }] }) });
  const ai = { linkFirst: true, deepseekKey: 'x' };
  try {
    reply = 'Здравствуйте!\n\nСмотрел «Дом» на картах.\n\nСделал демо-сайт, где это уже решено: услуги с ценами и фото.\n\nСкинуть посмотреть?';
    const r = await writeMessage(lead(), ai, 'mix', link);
    assert.equal(r.ai, true);
    assert.doesNotMatch(r.text, /Скинуть/);
    assert.match(r.text, /решено: услуги с ценами и фото\.\n\nВот демо-сайт, удобнее смотреть с телефона:\nhttps/);
    // без ссылки вопрос остаётся
    assert.match((await writeMessage(lead(), { deepseekKey: 'x' }, 'mix', link)).text, /Скинуть посмотреть\?/);
    // фото и цен нет, а нейросеть их обещает: берём шаблон
    const thin = lead({ goods: [], photos: [] });
    const t = await writeMessage(thin, ai, 'mix', link);
    assert.equal(t.ai, false);
    assert.equal(t.text, pitchMessage(thin, ai, 'mix', link));
  } finally { globalThis.fetch = real; }
  assert.equal(dropOffer('Сделал демо-сайт. Могу скинуть ссылку. Посмотрите?'), 'Сделал демо-сайт.');
});

test('проверка фото: нерабочим считается только явный отказ', async () => {
  const res = (status, type = 'image/jpeg') => ({ ok: status < 400, status, headers: { get: () => type } });
  const l = { photos: photos(4) };
  const map = [res(200), res(404), res(200, 'text/html; charset=utf-8'), null];
  const fetcher = async (u) => { const r = map[+u.match(/(\d)\.jpg/)[1]]; if (!r) throw new Error('timeout'); return r; };
  const p = await checkPhotos(l, { fetcher, now: 1e12 });
  assert.deepEqual(p.photosBad, [photos(4)[1], photos(4)[2]]);
  assert.equal(await checkPhotos({ ...l, ...p }, { fetcher, now: 1e12 + 1000 }), null);
  assert.equal(await checkPhotos(l, { fetcher: async () => { throw new Error('нет сети'); } }), null);
});
