import test from 'node:test';
import assert from 'node:assert/strict';
import { clip, masterOf, pickQuotes, quotesHtml, shortAuthor } from '../lib/sitegen/quotes.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';

const staff = [{ name: 'Артём Волков' }, { name: 'Марина' }, { name: 'Павел' }];
const T = {
  artem: 'Стригусь у Артёма второй год, всегда ровно и без спешки, рекомендую друзьям.',
  common: 'Приятное место, вовремя приняли и сделали ровно то, что просил показать на фото.',
  low: 'Ждал сорок минут, хотя записывался заранее, больше сюда не приду никогда.',
};

test('мастер находится по имени в любом падеже, но не по похожему слову', () => {
  assert.equal(masterOf(T.artem, staff), 'Артём Волков');
  assert.equal(masterOf('Спасибо Марине за цвет', staff), 'Марина');
  assert.equal(masterOf('Были у Павла, всё отлично', staff), 'Павел');
  assert.equal(masterOf('Маринованные огурцы и артемида', staff), '');
  assert.equal(masterOf('Артём и Марина молодцы', staff), '', 'назвали двоих: не приписываем никому');
  assert.equal(masterOf('Спасибо Анне', [{ name: 'Анна К.' }, { name: 'Анна П.' }]), '', 'две Анны: непонятно, о ком');
  assert.equal(masterOf('Стриглась у Александра', [{ name: 'Александра' }]), '', 'мужское имя в падеже не равно женскому');
});

test('на сайт идут только хорошие отзывы без оговорок и контактов', () => {
  const q = pickQuotes([
    { text: T.low, rating: 1 }, { text: T.common, rating: 5, author: 'Иван Петров' }, { text: T.common, rating: 5 },
    { text: T.artem, rating: 5, author: 'Олег Сидоров' }, { text: 'Хорошо', rating: 5 },
    { text: 'Мастер отличный, но администратор грубила и не извинилась за это.', rating: 4 },
    { text: 'Отличный салон, пишите мне на почту test@example.com, расскажу подробнее.', rating: 5 },
  ], staff);
  assert.deepEqual(q.map((x) => x.text), [T.artem, T.common]);
  assert.deepEqual(q.map((x) => x.author), ['Олег С.', 'Иван П.']);
});

test('автор без фамилии, длинный текст обрывается с многоточием', () => {
  assert.equal(shortAuthor('Анна Кузнецова'), 'Анна К.');
  assert.equal(shortAuthor('user-7781'), '');
  const long = clip('Очень понравилось. '.repeat(30));
  assert.ok(long.length <= 263 && long.endsWith('…'));
  const [q] = pickQuotes([{ text: 'Хожу сюда третий год. Мастер всегда слышит, что я прошу. В последний раз к…Ещё', rating: 5 }]);
  assert.equal(q.text, 'Хожу сюда третий год. Мастер всегда слышит, что я прошу. …');
});

test('без настоящих отзывов цитат на демо нет', () => {
  const lead = { id: 'q', name: 'Бритва', kind: 'barber', rating: 4.9, reviews: 80, source: 'yandex', contacts: { phones: ['79000000000'], whatsapp: '79000000000' }, staff };
  assert.equal(quotesHtml(buildConfig(lead, {})), '');
  assert.doesNotMatch(renderSite(buildConfig(lead, {})), /<blockquote/);
  const html = renderSite(buildConfig({ ...lead, quotes: [{ text: T.artem, author: 'Олег С.', rating: 5 }, { text: '<script>x</script> ' + T.common, author: '', rating: 5 }] }, {}));
  assert.match(html, /data-ms="Артём Волков" data-q="Стригусь у Артёма/);
  assert.match(html, /о мастере: Артём Волков/);
  assert.doesNotMatch(html, /<script>x/);
});
