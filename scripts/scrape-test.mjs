// Живая проверка парсеров: node scripts/scrape-test.mjs
// Яндекс: «барбершоп» и «кафе» в Казани, подробности (товары) у двух организаций,
// 2ГИС: «маникюр» в Казани, поиск мессенджеров на сайтах.
import * as ya from '../lib/providers/yandex.js';
import * as dg from '../lib/providers/dgisweb.js';
import { findMessengers } from '../lib/enrich.js';
import { closeBrowser } from '../lib/browser/cdp.js';

const onStatus = (s) => console.log(`  [${s.type}] ${s.message}`);
const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || '')).padEnd(n);

function table(list) {
  console.log(`  ${cut('Название', 26)} ${cut('★', 4)} ${cut('отз', 5)} ${cut('сайт', 26)} tg wa vk mx ig  тел фото часы`);
  for (const d of list) {
    const c = d.contacts;
    const f = (v) => (v ? '+ ' : '. ');
    console.log(
      `  ${cut(d.name, 26)} ${cut(d.rating, 4)} ${cut(d.reviews, 5)} ${cut(c.website ? c.website.replace(/^https?:\/\//, '') : '—', 26)} ${f(c.telegram)} ${f(c.whatsapp)} ${f(c.vk)} ${f(c.max)} ${f(c.instagram)}  ${String(c.phones.length).padEnd(3)} ${String(d.photos.length).padEnd(4)} ${d.hours}`,
    );
  }
  const n = list.length || 1;
  const pct = (k) => Math.round((100 * list.filter((d) => (k === 'phones' ? d.contacts.phones.length : d.contacts[k])).length) / n) + '%';
  console.log(`  Итого ${list.length}: сайт ${pct('website')}, tg ${pct('telegram')}, wa ${pct('whatsapp')}, vk ${pct('vk')}, max ${pct('max')}, телефоны ${pct('phones')}, без сайта ${list.filter((d) => !d.contacts.website).length}`);
}

async function collect(gen) {
  const out = [];
  for await (const d of gen) out.push(d);
  return out;
}

const t0 = Date.now();
try {
  console.log('\n== Яндекс: барбершоп, Казань (25)');
  const barbers = await collect(ya.search({ query: 'барбершоп', city: 'Казань', group: 'beauty', maxItems: 25, onStatus }));
  table(barbers);

  console.log('\n== Яндекс: кафе, Казань (15)');
  const cafes = await collect(ya.search({ query: 'кафе', city: 'Казань', group: 'food', maxItems: 15, onStatus }));
  table(cafes);

  console.log('\n== Яндекс: только без сайта (accept), барбершоп, Казань (8)');
  const noSite = await collect(ya.search({ query: 'барбершоп', city: 'Казань', maxItems: 8, accept: (d) => !d.contacts.website, onStatus }));
  table(noSite);

  console.log('\n== Яндекс: подробности (товары, фото, описание)');
  for (const d of [cafes[0], barbers[0]].filter(Boolean)) {
    const p = await ya.fetchDetails(d);
    console.log(`  ${d.name}: товаров ${p.goods?.length || 0}, фото ${p.photos?.length || 0}, описание ${p.description ? p.description.length + ' симв.' : 'нет'}`);
    for (const g of (p.goods || []).slice(0, 4)) console.log(`    - [${g.category}] ${g.name} — ${g.price || 'без цены'}${g.photo ? ' (фото)' : ''}`);
  }

  console.log('\n== 2ГИС (сайт): маникюр, Казань (15)');
  const nails = await collect(dg.search({ query: 'маникюр', city: 'Казань', group: 'beauty', maxItems: 15, onStatus }));
  table(nails);
  if (nails[0]) {
    const p = await dg.fetchDetails(nails[0]);
    console.log(`  подробности ${nails[0].name}: ключи ${Object.keys(p).join(', ')}; товаров ${p.goods?.length ?? '-'}`);
    for (const g of (p.goods || []).slice(0, 4)) console.log(`    - [${g.category}] ${g.name} — ${g.price || 'без цены'}${g.photo ? ' (фото)' : ''}`);
  }

  console.log('\n== Поиск мессенджеров на сайтах (передаём только сайт, чтобы видеть, что найдено на нём самом)');
  const withSite = [...barbers, ...cafes, ...nails].filter((d) => d.contacts.website);
  const uniq = [...new Map(withSite.map((d) => [d.contacts.website.replace(/^https?:\/\/(www\.)?/, ''), d])).values()];
  let hits = 0;
  for (const d of uniq.slice(0, 8)) {
    const found = await findMessengers({ website: d.contacts.website, phones: [], other: [] });
    if (found.telegram || found.whatsapp || found.vk || found.max) hits++;
    console.log(`  ${cut(d.name, 20)} ${cut(d.contacts.website, 30)} -> ${JSON.stringify(found)}`);
  }
  console.log(`  Мессенджеры найдены на ${hits} из ${Math.min(8, uniq.length)} сайтов`);
  const tap = { website: '', phones: [], other: ['https://taplink.cc/taplink'] };
  console.log(`  taplink -> ${JSON.stringify(await findMessengers(tap))}`);
} finally {
  await closeBrowser();
  console.log(`\nГотово за ${Math.round((Date.now() - t0) / 1000)} с`);
}
