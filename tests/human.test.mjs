import test from 'node:test';
import assert from 'node:assert/strict';
import { robotic, plainText, rewrite, pick, HUMAN_CHAT } from '../lib/human.js';
import { pitchMessage, followupText } from '../lib/pitch.js';
import { writeMessage } from '../lib/ai.js';
import { draftMessages, writeDraft } from '../lib/reply-prompt.js';
import { hotText } from '../public/js/hot.js';
import { OBJECTIONS, objectionText } from '../public/js/objections.js';

const link = 'https://vitrina-test.vercel.app';
const goods = Array.from({ length: 8 }, (_, i) => ({ name: 'Услуга ' + i, price: 1000 }));
const photos = Array.from({ length: 8 }, (_, i) => `https://img.test/${i}.jpg`);
const lead = (id, o = {}) => ({ id, name: 'Дом', kind: 'barber', group: 'beauty', rating: 5, reviews: 193, contacts: {}, presence: 'socials', detailsAt: 1, goods, photos, demo: { slug: 'dom', publishedUrl: link, config: { photos, services: [], meta: { goodsFromMaps: true } } }, ...o });
const ISSUES = ['Вместо сайта визитка от карт', 'Нет HTTPS: не защищено', 'Не подходит для мобильных', 'Сайт открывается медленно: 6.2 с', 'Битые ссылки', 'Сайт устаревший'];

test('робота узнаём, живую речь не трогаем', () => {
  for (const t of ['Данное решение поможет', 'Наш сайт является витриной', 'Благодарю за ваш интерес!', 'Это не просто сайт, а продавец', 'Стоит отметить, что', 'Отличный вопрос', 'Если появятся вопросы, смело обращайтесь', 'Понимаю ваши опасения']) assert.ok(robotic(t).length, t);
  for (const t of ['Не увидел у вас онлайн-записи.', 'Понимаю. Если не нужно, больше не напишу.', 'Обычно 7 дней, демо уже готово.', 'Дизайн делаю сам', 'Спасибо, посмотрите, как будет время', 'Поправлю данные в карточке', 'Все данные с карт']) assert.deepEqual(robotic(t), [], t);
});

test('править демо клиента не просим, а в начатом заказе можно', () => {
  for (const t of ['Посмотрите и скажите, что поправить', 'Что бы вы поменяли?', 'Если хочется что-то поменять, напишите', 'Что нужно изменить?']) { assert.ok(robotic(t).length, t); assert.deepEqual(robotic(t, { order: true }), [], t); }
  for (const h of [{ edited: 1 }, {}]) for (const n of [1, 2]) for (const shortMsg of [false, true]) assert.deepEqual(robotic(hotText({ name: 'Дом', touches: Array(n).fill({}) }, { shortMsg }, h)), []);
  const m = draftMessages(lead('a', { reply: { text: 'Скиньте' } }), {});
  assert.match(m[0].content, /Демо только показывает/);
});

test('чистка не меняет смысл', () => {
  assert.equal(plainText('**Сайт** — это просто.\n- цены\n- фото'), 'Сайт, это просто.\nцены\nфото');
  assert.equal(plainText('Работаем 10 – 17, +7 900-000-00-00, 10:00–17:00'), 'Работаем 10–17, +7 900-000-00-00, 10:00–17:00');
  assert.equal(plainText(link), link);
});

test('готовые тексты программы звучат живо', () => {
  const all = [lead('a'), lead('b', { group: 'food', kind: 'cafe' }), lead('c', { presence: 'nothing', rivals: [{ name: 'Точка' }] }), lead('d', { presence: 'nothing', booking: { via: 'DIKIDI' } }), lead('e', { presence: 'site_dead', contacts: { website: 'x.ru' } }), lead('w', { weak: [{ id: 'phone', count: 3 }] }),
    ...ISSUES.map((t, i) => lead('i' + i, { presence: 'site_bad', contacts: { website: 'x.ru' }, site: { status: 'bad', issues: [{ t, w: 20 }] } }))];
  for (const l of all) for (const shortMsg of [false, true]) for (const linkFirst of [false, true]) {
    const s = { shortMsg, linkFirst, senderName: 'Имя', caseWork: 'сайт для кафе', priceFrom: 4990, priceSupport: 1000 };
    for (const v of ['mix', 'demo', 'problem', 'auto', 'case']) {
      const t = pitchMessage(l, s, v, link);
      assert.deepEqual(robotic(t), [], t);
      assert.doesNotMatch(t, /undefined|\.\.|,,|\s,|[Ии]з-за этого|что похоже|видно, что|—/, t);
      assert.equal(t, pitchMessage(l, s, v, link), 'у одного заведения текст не прыгает');
    }
    assert.deepEqual(robotic(followupText(l, s, link, 2)), []);
    for (const { id } of OBJECTIONS) { const t = objectionText(id, l, s, link); assert.ok(t, id); assert.deepEqual(robotic(t), [], t); }
  }
});

test('разным заведениям разные слова', () => {
  const seen = new Set(Array.from({ length: 40 }, (_, i) => pitchMessage(lead('x' + i), { linkFirst: true }, 'mix', link)));
  assert.ok(seen.size >= 8, String(seen.size));
  assert.equal(pick({ id: 'x' }, 'k', ['а']), 'а');
});

test('«Опыт» со случайной цифрой в настройках не отправляется', () => {
  assert.doesNotMatch(pitchMessage(lead('a'), { caseWork: '4' }, 'case', link), /Недавно делал/);
});

test('rewrite: просит переписать один раз и не теряет первый вариант', async () => {
  const bad = 'Данное решение является эффективным', msgs = [{ role: 'user', content: 'x' }];
  let calls = 0;
  assert.equal(await rewrite(msgs, bad, bad, async (m) => { calls++; assert.match(m.at(-1).content, /канцелярит/); return 'Сайт приводит людей из поиска'; }), 'Сайт приводит людей из поиска');
  assert.equal(await rewrite(msgs, bad, bad, async () => { throw new Error('сеть'); }), bad);
  assert.equal(await rewrite(msgs, bad, bad, () => new Promise(() => {}), { ms: 10 }), bad);
  assert.equal(await rewrite(msgs, 'Да', 'Да', async () => { calls++; }), 'Да');
  assert.equal(calls, 1);
});

test('ответ клиенту: правила в запросе, робот переписан, чистый текст с первого раза', async () => {
  const m = draftMessages({ ...lead('a'), chat: { items: [{ side: 'in', text: 'У меня запись через Дикиди' }] } }, {});
  assert.ok(m[0].content.includes(HUMAN_CHAT));
  assert.match(m[0].content, /признай это сразу/);
  assert.match(m[1].content, /"онлайн_запись": "не нашли, но/);
  const out = ['{"text":"Благодарю за ваш ответ! Данный сайт — решение","note":"проверь"}', '{"text":"Извините, не увидел. Запись оставляем","note":""}'];
  assert.deepEqual(await writeDraft(m, async () => out.shift()), { text: 'Извините, не увидел. Запись оставляем', note: 'проверь' });
  assert.deepEqual(await writeDraft(m, async () => '{"text":"Да, пришлю вечером","note":""}'), { text: 'Да, пришлю вечером', note: '' });
});

test('первое сообщение: робот дважды подряд, берём готовый текст', async () => {
  const real = globalThis.fetch, replies = [];
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: replies.shift() } }] }) });
  const ai = { deepseekKey: 'x' }, bad = 'Здравствуйте!\n\nСделал демо-сайт, это эффективное решение. Скинуть?', good = 'Здравствуйте!\n\nСделал вам демо-сайт. Скинуть скрин?';
  try {
    replies.push(bad, good);
    const a = await writeMessage(lead('a'), ai, 'mix', link);
    assert.ok(a.ai && a.text.startsWith(good), a.text);
    replies.push(bad, bad);
    const b = await writeMessage(lead('a'), ai, 'mix', link);
    assert.equal(b.ai, false);
    assert.equal(b.text, pitchMessage(lead('a'), ai, 'mix', link));
  } finally { globalThis.fetch = real; }
});
