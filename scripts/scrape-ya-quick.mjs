// Быстрая проверка Яндекса: node scripts/scrape-ya-quick.mjs "кафе" "Казань" 8 [details]
import * as ya from '../lib/providers/yandex.js';
import { closeBrowser } from '../lib/browser/cdp.js';
const [q = 'кафе', city = 'Казань', n = '8', det = ''] = process.argv.slice(2);
const list = [];
for await (const d of ya.search({ query: q, city, maxItems: +n, onStatus: (s) => console.log('#', s.type, s.message) })) {
  list.push(d);
  const c = d.contacts;
  console.log([d.name, d.rating, d.reviews, d.branchCount, c.website || '-', c.telegram || '-', c.whatsapp || '-', c.vk ? 'vk' : '-', c.max ? 'max' : '-', c.instagram ? 'ig' : '-', 'ph' + c.phones.length, 'ot' + c.other.length, 'img' + d.photos.length, d.hours].join(' | '));
}
if (det) {
  for (const d of list.slice(0, +det)) {
    const p = await ya.fetchDetails(d);
    console.log('DETAILS', d.name, 'goods', p.goods?.length, 'photos', p.photos?.length, 'desc', (p.description || '').slice(0, 80));
    console.log(JSON.stringify((p.goods || []).slice(0, 3)));
  }
}
console.log(JSON.stringify(list[0], null, 1).slice(0, 1500));
await closeBrowser();
