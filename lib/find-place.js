// Одно заведение на картах по номеру телефона или названию.
// Проверено 22.12.2026: и Яндекс, и 2ГИС находят по номеру в любом городе, но только цифрами подряд с семёрки
// (79274554558). На «+7 (927) 455-45-58» Яндекс не отвечает ничем, а 2ГИС показывает посторонние дома.
import { phoneFull, phoneHas } from '../public/js/phone-find.js';
import { nameKey } from './store.js';

const MAX_CITIES = 3, MAX_ITEMS = 8;

/** Название с карты похоже на то, что ввели: «Догма» = «Dogma», «ТвойБарбер» = «Твой Барбер». */
export function sameName(text, name) {
  const a = nameKey(text), b = nameKey(name);
  if (!a) return String(name || '').toLowerCase().includes(String(text || '').trim().toLowerCase());
  return b.includes(a) || (b.length >= 4 && a.includes(b));
}

/** mod: модуль карты (yandex или dgisweb). Отдаёт только карточки, которые точно подходят. */
export async function* findPlace({ mod, text, cities = [], signal, onStatus }) {
  const tel = phoneFull(text);
  for (const city of tel || !cities.length ? [''] : cities.slice(0, MAX_CITIES)) {
    for await (const d of mod.search({ city, query: tel || text, maxItems: MAX_ITEMS, onePage: true, signal, onStatus })) {
      if (signal?.aborted) return;
      if (!tel) { if (sameName(text, d.name)) yield d; continue; }
      const phones = d.contacts?.phones || [];
      if (phoneHas(tel, phones)) yield d;
      // карточка 2ГИС не раскрылась, но нашлась она именно по этому номеру
      else if (!phones.length && d.contactsKnown === false) yield { ...d, contacts: { ...d.contacts, phones: [tel] } };
    }
  }
}
