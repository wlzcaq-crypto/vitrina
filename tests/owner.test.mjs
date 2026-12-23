import test from 'node:test';
import assert from 'node:assert/strict';
import { ownerFromHtml, firstName, ownerOf, withName, madeWith } from '../public/js/owner.js';
import { pitchMessage, followupText } from '../lib/pitch.js';
import { hotText } from '../public/js/hot.js';

const lead = (x = {}) => ({ id: '1', name: 'Бритва', kind: 'barber', contacts: { website: 'https://b.ru' }, touches: [], goods: [], photos: [], ...x });

test('ИП с сайта: имя берём только по отчеству', () => {
  assert.deepEqual(ownerFromHtml('<p>ИП&nbsp;Иванов Павел <b>Сергеевич</b>, ИНН 1</p>'), { full: 'Иванов Павел Сергеевич', first: 'Павел' });
  assert.equal(ownerFromHtml('Индивидуальный предприниматель ПЕТРОВА АННА ИГОРЕВНА').first, 'Анна');
  assert.equal(ownerFromHtml('ИП Иванов П. С.'), null);
  assert.equal(ownerFromHtml('ИП Иванов Павел работает'), null);
  assert.equal(ownerFromHtml('Разработка сайта: ИП Иванов Павел Сергеевич'), null, 'студия, а не хозяин');
  assert.equal(ownerFromHtml('ИП Иванов Павел Сергеевич, ИП Петрова Анна Игоревна'), null, 'двое: непонятно, кто хозяин');
  assert.equal(ownerFromHtml('<script>ИП Иванов Павел Сергеевич</script>'), null);
});

test('вписанное человеком важнее найденного, пустое убирает имя', () => {
  assert.equal(firstName('Иванов Павел Сергеевич'), 'Павел');
  assert.equal(firstName('павел'), 'Павел');
  assert.equal(firstName('ИП Анна'), 'Анна');
  const site = { owner: { full: 'Иванов Павел Сергеевич', first: 'Павел' } };
  assert.equal(ownerOf(lead({ site })).first, 'Павел');
  assert.equal(ownerOf(lead({ site, owner: 'Анна' })).first, 'Анна');
  assert.equal(ownerOf(lead({ site, owner: '' })), null);
  assert.equal(ownerOf(lead({ site, contacts: {} })), null, 'сайт оказался чужим и убран');
});

test('сообщения начинаются с имени, без имени остаются прежними', () => {
  const l = lead({ owner: 'Павел' });
  assert.match(pitchMessage(l), /^Павел, здравствуйте!/);
  assert.match(pitchMessage(l, { shortMsg: true }), /^Павел, здравствуйте!/);
  assert.match(pitchMessage(lead()), /^Здравствуйте!/);
  assert.match(followupText(l), /^Павел, /);
  assert.match(hotText(l, {}, { edited: true }), /^Павел, здравствуйте!/);
  assert.equal(withName('Павел, здравствуйте! Текст', l), 'Павел, здравствуйте! Текст');
});

test('конструктор сайта узнаём по его файлам, а не по слову в тексте', () => {
  assert.equal(madeWith('<link href="https://static.tildacdn.com/css/x.css">'), 'Tilda');
  assert.equal(madeWith('<p>Мы знаем, что такое Tilda</p>'), '');
});
