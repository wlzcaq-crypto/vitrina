// Рейд по улице: улица из адреса, список улиц, порядок обхода. Без экрана и сервера, проверка в tests/raid.test.mjs.

// как пишут тип улицы в Яндексе и 2ГИС → один вид
const TYPES = {
  улица: ['улица', 'ул'], проспект: ['проспект', 'просп', 'пр-кт', 'пр-т', 'пр'], переулок: ['переулок', 'пер'], бульвар: ['бульвар', 'бул', 'б-р'],
  набережная: ['набережная', 'наб'], шоссе: ['шоссе', 'ш'], площадь: ['площадь', 'пл'], проезд: ['проезд', 'пр-д'], аллея: ['аллея', 'ал'],
  тракт: ['тракт'], тупик: ['тупик', 'туп'], линия: ['линия'], микрорайон: ['микрорайон', 'мкр', 'мкрн', 'мкр-н'], квартал: ['квартал', 'кв-л'],
};
const TYPE_OF = new Map(Object.entries(TYPES).flatMap(([k, list]) => list.map((x) => [x, k])));
const low = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
const HOUSE = /^(?:д\.?|дом|вл\.?|владение)?\s*(\d+[а-яa-z]?(?:\s*[/-]\s*\d+[а-яa-z]?)?(?:\s*(?:к|корп|корпус|с|стр|строение|лит|литера)\.?\s*[\dа-яa-z]+)*)$/i;
// страна, область, индекс, этаж: улицей не бывают
const NOT_STREET = /^\d{6}$|^россия$|(^|\s)(область|обл|край|республика|респ|район|р-н|округ|этаж|эт|подъезд|офис|оф|помещение|пом|кабинет|каб|вход|тц|трц|бц|тк)(\s|\.|$)|^(г|город|пос|поселок|пгт|село|с|деревня|дер)(\s|\.)/;

const words = (part) => low(part).replace(/\./g, ' ').split(/\s+/).filter(Boolean);
const typeOf = (part) => words(part).map((w) => TYPE_OF.get(w)).find(Boolean) || '';

/** «ул. Баумана, 36/9, 1 этаж» → { key, name, house }. Улицы нет (торговый центр, село): null */
export function parseStreet(address, city = '') {
  const parts = String(address || '').split(',').map((x) => x.trim()).filter((x) => x && !NOT_STREET.test(low(x)) && low(x) !== low(city));
  let i = parts.findIndex((x) => typeOf(x));
  // типа нет («Баумана, 36»): улица стоит прямо перед номером дома
  if (i < 0) i = parts.findIndex((x, k) => !HOUSE.test(x) && HOUSE.test(parts[k + 1] || ''));
  let name = parts[i], house = '';
  const glued = (s) => { const m = s?.match(/^(.*[а-яёa-z.)]\S*)\s+(?:д\.?\s*|дом\s+)?(\d+\S*)$/i); return m && HOUSE.test(m[2]) ? m : null; };
  if (i < 0) {
    // «Баумана 36» без запятой
    i = parts.findIndex((x) => glued(x));
    if (i < 0) return null;
    name = parts[i];
  }
  const next = parts.slice(i + 1).find((x) => HOUSE.test(x));
  if (next) house = next.match(HOUSE)[1];
  else { const g = glued(name); if (g) [, name, house] = g; }
  const type = typeOf(name) || 'улица';
  const own = words(name).filter((w) => !TYPE_OF.has(w));
  if (!own.length) return null;
  return { key: `${own.join(' ')}|${type}`, name: name.trim(), house: house.trim() };
}

const houseNum = (h) => Number(String(h || '').match(/\d+/)?.[0]) || 1e6;
export const hasPoint = (l) => Number.isFinite(l.point?.lat) && Number.isFinite(l.point?.lon);

/** Кому нести листовку можно: не чёрный список, не отказ, не клиент и не вымышленные примеры */
export const canVisit = (l) => !l.blocked && !['rejected', 'deal'].includes(l.status) && l.source !== 'demo';

/** Листовка с кодом на руках: удалить карточку значит погасить код */
export const flyerOut = (l) => (l?.flyer?.until || 0) > Date.now();

/** Улицы с заведениями, где их больше, те первыми: [{ key, city, name, ids }] */
export function streetsOf(leads) {
  const map = new Map();
  for (const l of leads) {
    if (!canVisit(l)) continue;
    const s = parseStreet(l.address, l.city);
    if (!s) continue;
    const key = `${low(l.city)}|${s.key}`;
    let g = map.get(key);
    if (!g) map.set(key, (g = { key, city: l.city || '', names: new Map(), ids: [] }));
    g.names.set(s.name, (g.names.get(s.name) || 0) + 1);
    g.ids.push(l.id);
  }
  return [...map.values()]
    .map(({ names, ...g }) => ({ ...g, name: [...names].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0] }))
    .sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name, 'ru'));
}

export function meters(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), y = (b.lat - a.lat) * rad;
  return R * Math.hypot(x, y);
}
const lengthOf = (list) => list.reduce((s, l, i) => s + (i ? meters(list[i - 1].point, l.point) : 0), 0);

/** Порядок обхода покороче. Заведения без точки на карте идут в конце, по номеру дома. */
export function routeOrder(leads) {
  const num = (l) => houseNum(parseStreet(l.address, l.city)?.house);
  const pts = leads.filter(hasPoint), rest = leads.filter((l) => !hasPoint(l)).sort((a, b) => num(a) - num(b));
  let best = pts, len = Infinity;
  for (const start of pts) {
    const left = new Set(pts), path = [start];
    left.delete(start);
    while (left.size) {
      let near = null, d = Infinity;
      for (const l of left) { const m = meters(path.at(-1).point, l.point); if (m < d) { d = m; near = l; } }
      path.push(near);
      left.delete(near);
    }
    const m = lengthOf(path);
    if (m < len) { len = m; best = path; }
  }
  // убираем петли: разворачиваем кусок пути, если так короче
  const step = (a, b) => (a && b ? meters(a.point, b.point) : 0);
  for (let again = true, guard = 0; again && guard < 50; guard++) {
    again = false;
    for (let i = 0; i < best.length - 1; i++) for (let j = i + 1; j < best.length; j++) {
      const was = step(best[i - 1], best[i]) + step(best[j], best[j + 1]), now = step(best[i - 1], best[j]) + step(best[i], best[j + 1]);
      if (now < was - 0.5) { best = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)]; again = true; }
    }
  }
  // начинаем с того конца, где номера домов меньше
  if (best.length > 1 && num(best[0]) > num(best.at(-1))) best = [...best].reverse();
  return [...best, ...rest];
}

/** Сколько идти: по прямой между точками плюс треть на повороты и переходы */
export function walk(list) {
  const m = lengthOf(list.filter(hasPoint)) * 1.3;
  return { m: Math.round(m / 50) * 50, min: Math.max(1, Math.round(m / 75)) };
}

/** Пешие маршруты в Яндекс Картах, до 10 точек в каждом; следующий начинается там, где кончился прошлый */
export function mapRoutes(list, size = 10) {
  const pts = list.filter(hasPoint), out = [];
  for (let i = 0; i < pts.length - 1; i += size - 1) {
    const part = pts.slice(i, i + size);
    out.push({ from: list.indexOf(part[0]) + 1, to: list.indexOf(part.at(-1)) + 1, url: `https://yandex.ru/maps/?rtext=${part.map((l) => `${l.point.lat.toFixed(5)},${l.point.lon.toFixed(5)}`).join('~')}&rtt=pd` });
  }
  return out;
}
