import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSite, matchPage, streetOf, hostLikeName, needsSiteSearch, sitePatch, queriesFor } from '../lib/findsite.js';
import { bookingFromButtons, toDraft } from '../lib/providers/dgisweb.js';
import { fillBooking, isNotSite } from '../lib/analyze.js';

const lead = { source: '2gis-web', name: 'Цацагрум', city: 'Казань', rubrics: ['Груминг'], address: 'проспект Ибрагимова, 24, 1 этаж', contacts: { phones: ['78432400420'], other: [] } };
const pages = (map) => async (u) => (map[u] ? { html: map[u], url: u } : null);

test('улица и дом из адресов Яндекса и 2ГИС', () => {
  assert.deepEqual(streetOf('проспект Ямашева, 36, 305 офис; 3 этаж', 'Казань'), { street: 'ямашева', house: '36' });
  assert.deepEqual(streetOf('Казань, ул. Марселя Салимжанова, 5', 'Казань'), { street: 'салимжанова', house: '5' });
  assert.deepEqual(streetOf('Гражданская ул., 13-15', 'Санкт-Петербург'), { street: 'гражданская', house: '13' });
  assert.equal(streetOf('Казань', 'Казань'), null);
});

test('свой сайт находится по телефону, каталоги, соцсети и наши демо пропускаются', async () => {
  const tel = '<title>x</title><a href="tel:+78432400420">+7 (843) 240-04-20</a>';
  const r = await pickSite(['https://zoon.ru/kazan/x', 'https://kazan.jsprav.ru/x', 'https://vk.com/x', 'https://vitrina-cacagrum-1.vercel.app/', 'https://tsatsagroom.ru/price'], lead, {
    fetchPage: pages({ 'https://tsatsagroom.ru/': tel, 'https://vitrina-cacagrum-1.vercel.app/': tel, 'https://kazan.jsprav.ru/': tel }),
  });
  assert.deepEqual(r, { site: 'https://tsatsagroom.ru', by: 'phone', booking: null });
});

test('чужой сайт и незнакомый каталог не принимаются', async () => {
  const many = Array.from({ length: 20 }, (_, i) => `+7 843 111-22-${10 + i}`).join(' ') + ' +7 843 240-04-20';
  const r = await pickSite(['https://newcatalog.ru/kazan/cacagrum', 'https://other.ru/'], lead, {
    fetchPage: pages({ 'https://newcatalog.ru/': many, 'https://newcatalog.ru/kazan/cacagrum': '+7 843 240-04-20', 'https://other.ru/': 'Груминг, +7 843 999-99-99, проспект Ибрагимова, 24' }),
  });
  assert.equal(r.site, '');
});

test('настоящий сайт важнее бесплатной страницы Яндекса', async () => {
  const t = '+7 843 240-04-20';
  const both = ['https://tsatsagrum-prospekt.clients.site/', 'https://tsatsagroom.ru/'];
  const get = pages({ 'https://tsatsagrum-prospekt.clients.site/': t, 'https://tsatsagroom.ru/': t });
  assert.equal((await pickSite(both, lead, { fetchPage: get })).site, 'https://tsatsagroom.ru');
  assert.equal((await pickSite(both.slice(0, 1), lead, { fetchPage: get })).site, 'https://tsatsagrum-prospekt.clients.site');
});

test('телефона нет, но название в заголовке и адрес совпали; другой дом не подходит', () => {
  const page = (h) => ({ url: 'https://grooming-kzn.ru/', html: `<title>Цацагрум, груминг</title><p>пр. Ибрагимова, д. ${h}</p>` });
  assert.equal(matchPage(page(24), lead), 'address');
  assert.equal(matchPage(page(241), lead), '');
  assert.equal(hostLikeName('avtodom.ru', 'Цацагрум'), false);
});

test('запись DIKIDI, найденная поиском, попадает в карточку', async () => {
  const r = await pickSite(['https://dikidi.net/555'], lead, { fetchPage: pages({ 'https://dikidi.net/555': '+7 843 240-04-20' }) });
  assert.equal(r.booking.via, 'DIKIDI');
  assert.equal(sitePatch(lead, r).booking.via, 'DIKIDI');
});

test('кого искать: без сайта, с карт, ещё не проверенных', () => {
  assert.equal(needsSiteSearch(lead), true);
  assert.equal(needsSiteSearch({ ...lead, contacts: { website: 'https://a.ru' } }), false);
  assert.equal(needsSiteSearch({ ...lead, webSearch: { at: Date.now() } }), false);
  assert.equal(needsSiteSearch({ ...lead, verification: { website: false } }), false);
  assert.equal(needsSiteSearch({ ...lead, source: 'demo' }), false);
  assert.deepEqual(queriesFor(lead), ['Цацагрум Груминг Казань ибрагимова 24', '+7 (843) 240-04-20']);
});

test('2ГИС: DIKIDI и YCLIENTS из ссылок становятся онлайн-записью, у старых карточек тоже', () => {
  const it = { id: '7_x', name: 'Cat Moon', contact_groups: [{ contacts: [{ type: 'website', value: 'http://dikidi.net/2141910' }] }] };
  assert.deepEqual(toDraft(it, { city: 'Санкт-Петербург' }).booking, { via: 'DIKIDI', url: 'http://dikidi.net/2141910' });
  assert.equal(fillBooking({ contacts: { other: ['https://n253249.yclients.ru'] } }).booking.via, 'YCLIENTS');
  assert.equal(fillBooking({ contacts: { other: ['https://ok.ru/x'] } }).booking, undefined);
});

test('2ГИС: кнопка «Записаться онлайн» своя, а реклама соседа не считается', () => {
  const href = (url, id, owner) => 'https://link.2gis.ru/4.2/AB12/' + encodeURIComponent(Buffer.from(`${url}\nhttps://s1.bss.2gis.com/bss/3\n[{"ownerName":"${owner}","placeItem":{"entity":{"id":"${id}"}}}]`).toString('base64'));
  assert.equal(bookingFromButtons([href('https://n806542.yclients.com/', '99', 'adsBanner'), href('https://n54621.yclients.ru/', '70', 'placeCardFull')], '70').via, 'YCLIENTS');
  assert.equal(bookingFromButtons([href('https://n806542.yclients.com/', '99', 'adsBanner')], '70'), null);
});

test('Google Сайты считаются сайтом', () => assert.equal(isNotSite('https://sites.google.com/view/x'), false));

test('2ГИС: сайт за прокладкой info2gis раскрывается', () => {
  const it = { id: '7_x', name: 'Прайм СПА', contact_groups: [{ contacts: [{ type: 'website', value: 'http://info2gis.tilda.ws/proxy18?target=https%3A%2F%2Fprime-spa.ru%2F&back=https%3A%2F%2Fgo.2gis.com' }] }] };
  assert.equal(toDraft(it, { city: 'Санкт-Петербург' }).contacts.website, 'https://prime-spa.ru');
});

test('город в адресе каталога не выдаёт его за сайт «Любимого города»', () => {
  assert.equal(hostLikeName('nizhniy-novgorod.oknatrade.ru', 'Любимый город'), false);
  assert.equal(hostLikeName('salon-krasoty.ru', 'Салон красоты'), false);
  for (const [h, n] of [['tsatsagroom.ru', 'Цацагрум'], ['krop-barbershop.clients.site', 'Кроп'], ['elunabeauty.ru', 'Элуна'], ['shilkinstudio.tilda.ws', 'Aleksei Shilkin Studio'], ['spa.prime-spa.ru', 'Prime SPA'], ['foot-hand.spb.ru', 'Foot Hand']]) assert.equal(hostLikeName(h, n), true, h);
  assert.equal(matchPage({ url: 'https://okna-market.ru/', html: '<h1>Оконный агрегатор</h1> +7 843 240-04-20' }, lead), '');
});
