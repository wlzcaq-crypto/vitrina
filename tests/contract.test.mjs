import test from 'node:test';
import assert from 'node:assert/strict';
import { contractHtml } from '../lib/docs.js';

const lead = { name: 'Кафе «Утро»', city: 'Казань', address: 'ул. Баумана, 1', demo: { publishedUrl: 'https://utro.example' } };
const s = { bizName: 'Иванов Иван Иванович', bizInn: '123456789012', bizStatus: 'Самозанятый', bizCity: 'г. Казань' };
const deal = { price: 4990, prepay: 50, days: 7, support: 990, contractNo: 12, contractAt: Date.UTC(2026, 11, 21, 9) };

// пункты договора: номер → текст
const points = (html) => new Map([...html.matchAll(/<p><b>(\d+\.\d+)\.<\/b> ([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2]]));

test('каждая ссылка на пункт и раздел ведёт на существующий', () => {
  for (const support of [0, 990, 777]) for (const prepay of [0, 50, 100]) for (const bizStatus of ['Самозанятый', 'ИП', 'ООО']) for (const editsFree of [0, 2]) {
    const html = contractHtml(lead, { ...deal, support, prepay }, { ...s, bizStatus, pricelist: { editsFree, edits: [], plans: [] } });
    assert.doesNotMatch(html, /undefined|NaN|\{[a-zA-Z]+\}(?=[ .,)])/, 'незаполненная метка');
    const p = points(html);
    const secs = new Set([...html.matchAll(/<h2>(\d+)\. /g)].map((m) => m[1]));
    // ссылки на свои пункты; «п. 3 ст. 421» это закон, там номер без точки
    for (const [, n] of html.matchAll(/п\. (\d+\.\d+)/g)) assert.ok(p.has(n), `нет п. ${n}`);
    for (const [, n] of html.matchAll(/раздел[аеу]? (\d+)/g)) assert.ok(secs.has(n), `нет раздела ${n}`);
  }
});

test('ссылки попадают в нужные по смыслу пункты', () => {
  const html = contractHtml(lead, deal, s);
  const p = points(html);
  const [, n] = html.match(/Если в срок п\. (\d+\.\d+)/);
  assert.match(p.get(n), /в течение 3 рабочих дней проверяет Сайт/);
  const [, sides] = html.match(/по реквизитам Исполнителя из раздела (\d+)/);
  assert.match(html, new RegExp(`<h2>${sides}\\. Реквизиты`));
});

test('суммы: предоплата и остаток дают цену', () => {
  const html = contractHtml(lead, { ...deal, price: 4991 }, s).replace(/\u00a0/g, ' ');
  assert.match(html, /предоплату 50%, то есть 2 496 ₽/);
  assert.match(html, /Остаток 2 495 ₽/);
});

test('тариф поддержки берётся из прайса и раскрывается', () => {
  const html = contractHtml(lead, deal, s);
  assert.match(html, /по тарифу «Стандарт», в который по прайсу Исполнителя входит: Хостинг[^<]*До 4 правок в месяц/);
  assert.doesNotMatch(html, /Всё из|1 мелкая правка/);
  assert.match(contractHtml(lead, { ...deal, support: 777 }, s), /до 2 раз в месяц/);
  assert.match(contractHtml(lead, { ...deal, support: 0 }, s), /в стоимость не входит и оформляется отдельно/);
});

test('реквизиты заказчика подставляются и экранируются, пустые остаются прочерками', () => {
  const client = { name: 'ООО «Утро <b>»', inn: '1655000000', ogrn: '1021600000000', person: 'Петров П. П.', basis: 'Устава', address: 'Казань', email: 'a@b.example', phone: '+7 900 000-00-00' };
  const html = contractHtml(lead, { ...deal, client }, s);
  assert.match(html, /ООО «Утро &lt;b&gt;», ИНН 1655000000, ОГРН 1021600000000, представитель: Петров П\. П\., действует на основании: Устава/);
  assert.match(html, /\+7 900 000-00-00/);
  assert.match(contractHtml({ name: 'Кафе {end}x{zzz}' }, {}, {}), /ИНН _{12}/);
  // у ИП нет «действует на основании»
  assert.doesNotMatch(contractHtml(lead, { ...deal, client: { name: 'ИП Петров П. П.' } }, s), /действует на основании/);
});

test('самозанятый и ООО получают свои нормы', () => {
  assert.match(contractHtml(lead, deal, s), /ст\. 1288 ГК РФ[\s\S]*Мой налог[\s\S]*1290 ГК РФ/);
  const ooo = contractHtml(lead, deal, { ...s, bizStatus: 'ООО' });
  assert.match(ooo, /ст\. 1296 ГК РФ/);
  assert.doesNotMatch(ooo, /1288|1290|Мой налог/);
});

test('адрес демо стоит только в определении черновика, в составе работ и акте его нет', () => {
  const html = contractHtml(lead, deal, s);
  assert.equal(html.split('https://utro.example').length, 2);
  assert.match(points(html).get('1.2'), /https:\/\/utro\.example/);
  assert.match(html, /Адрес сайта: _+\./);
});
