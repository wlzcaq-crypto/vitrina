// Лучшее время: в какие часы салоны, кафе и сервисы отвечают на первое сообщение. Без DOM (tests/best-time.test.mjs).
// Часы везде местные, по городу заведения. Сравниваем долю ответов, а не число: иначе «лучшим» вышло бы время, когда вы чаще пишете.
import { CITIES } from './cities.js';
import { ENOUGH, isTouched, isReplied, chance } from './reply-stats.js';

const HOUR = 36e5, DAY = 864e5;
const RIPE = 3 * DAY; // свежие сообщения не считаем: на них ещё могут ответить
const PART = 50; // меньше отправок в промежутке: сравнивать его рано

export const SLOTS = [[9, 12], [12, 15], [15, 18], [18, 21]];
export const slotText = ([a, b]) => `${a}:00–${b}:00`;

// guess: общий совет, пока своих ответов мало. Это предположение по распорядку дня, а не статистика, и в окне так и подписано
export const TYPES = [
  { id: 'beauty', name: 'Салоны', kinds: ['barber', 'nails', 'beauty'], guess: 0, why: 'утром записей обычно меньше' },
  { id: 'food', name: 'Кафе', kinds: ['cafe', 'bakery'], guess: 2, why: 'обед уже прошёл, а вечер не начался' },
  { id: 'auto', name: 'Автосервисы', kinds: ['auto'], guess: 1, why: 'утренняя приёмка машин закончилась' },
  { id: 'sport', name: 'Спорт', kinds: ['fitness', 'yoga'], guess: 1, why: 'между утренними и вечерними занятиями' },
  { id: 'other', name: 'Услуги и остальные', kinds: [], guess: 0, why: 'начало рабочего дня' },
];
export const typeOf = (l) => TYPES.find((t) => t.kinds.includes(l?.kind)) || TYPES.at(-1);

// ───────── местное время ─────────
// Города из подсказки поиска (cities.js), которые живут не по Москве. Остальные города подсказки: UTC+3
const ZONES = {
  2: 'Калининград',
  4: 'Самара|Тольятти|Сызрань|Саратов|Энгельс|Балаково|Ижевск|Глазов|Воткинск|Сарапул|Ульяновск|Димитровград|Астрахань',
  5: 'Екатеринбург|Челябинск|Уфа|Пермь|Тюмень|Оренбург|Магнитогорск|Сургут|Нижний Тагил|Курган|Стерлитамак|Нижневартовск|Орск|Каменск-Уральский|Златоуст|Салават|Миасс|Копейск|Березники|Нефтекамск|Нефтеюганск|Октябрьский|Первоуральск|Ноябрьск|Новый Уренгой|Тобольск|Ханты-Мансийск|Чайковский|Соликамск',
  6: 'Омск',
  7: 'Новосибирск|Красноярск|Барнаул|Томск|Кемерово|Новокузнецк|Абакан|Бийск|Прокопьевск|Норильск|Рубцовск|Кызыл|Северск|Ачинск|Бердск',
  8: 'Иркутск|Улан-Удэ|Братск|Ангарск',
  9: 'Якутск|Чита|Благовещенск',
  10: 'Хабаровск|Владивосток|Комсомольск-на-Амуре|Уссурийск|Находка|Артём',
  11: 'Южно-Сахалинск|Магадан',
  12: 'Петропавловск-Камчатский',
};
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/^г\.?\s+/, '').trim();
const OFFSET = new Map(Object.entries(ZONES).flatMap(([h, list]) => list.split('|').map((c) => [norm(c), Number(h)])));
const pcOffset = (t) => -new Date(t).getTimezoneOffset() / 60;
const KNOWN = new Set(CITIES.map(norm));
/** Часов от UTC. Незнакомый город: считаем, что он рядом с вами */
export const offsetOf = (l, t = Date.now()) => OFFSET.get(norm(l?.city)) ?? (KNOWN.has(norm(l?.city)) ? 3 : pcOffset(t));
export const hourAt = (l, t) => new Date(t + offsetOf(l, t) * HOUR).getUTCHours();
/** «14:20» у заведения */
export const localClock = (l, now = Date.now()) => new Date(now + offsetOf(l, now) * HOUR).toISOString().slice(11, 16);

/** Час, когда клиент написал. null: мессенджер времени не показал. reply.at не годится, это момент, когда ответ прочитала программа */
export function replyHour(l) {
  const r = l.firstReply ?? l.reply;
  if (r?.wroteAt) return hourAt(l, r.wroteAt);
  const m = /^(\d{1,2}):\d{2}$/.exec(r?.clock || '');
  if (!m || +m[1] > 23) return null;
  const t = r.at || Date.now();
  return (((+m[1] + Math.floor(offsetOf(l, t) - pcOffset(t))) % 24) + 24) % 24;
}

const slotOf = (h) => SLOTS.findIndex(([a, b]) => h >= a && h < b);

/**
 * Лучшее время для каждого типа заведений.
 * state: 'best' — разница настоящая; 'same' — данных хватает, но время не влияет; 'few' — мало данных, slot это общий совет
 */
export function bestTimes(leads, now = Date.now()) {
  const m = new Map(TYPES.map((t) => [t.id, { ...t, sent: 0, replied: 0, slots: SLOTS.map(() => ({ sent: 0, replied: 0 })), hours: Array(24).fill(0), timed: 0 }]));
  for (const l of leads) {
    if (l.source === 'demo' || !isTouched(l)) continue;
    const g = m.get(typeOf(l).id);
    const h = isReplied(l) ? replyHour(l) : null;
    if (h !== null) { g.hours[h]++; g.timed++; }
    const [first, second] = l.touches || [];
    if (!first?.at || now - first.at < RIPE) continue;
    const i = slotOf(hourAt(l, first.at));
    if (i < 0) continue;
    // ответ после напоминания заслуга напоминания, а не часа первого сообщения
    const r = l.firstReply ?? l.reply;
    const at = r?.wroteAt || r?.at || l.statusAt || 0;
    const hit = isReplied(l) && (!second || at < second.at);
    g.sent++; g.slots[i].sent++;
    if (hit) { g.replied++; g.slots[i].replied++; }
  }
  return [...m.values()].map(judge);
}

const rate = (x) => (x.sent ? x.replied / x.sent : 0);
function judge(g) {
  const ready = g.slots.map((x, i) => ({ ...x, i })).filter((x) => x.sent >= PART);
  const out = { ...g, need: Math.max(0, ENOUGH - g.sent), state: 'few', slot: g.guess };
  if (out.need || ready.length < 2) return out;
  const top = [...ready].sort((a, b) => rate(b) - rate(a))[0];
  const rest = ready.filter((x) => x !== top).reduce((a, x) => ({ sent: a.sent + x.sent, replied: a.replied + x.replied }), { sent: 0, replied: 0 });
  // промежутков несколько, и лучший выбран уже по результату: порог строже
  if (rate(top) > rate(rest) && chance(top.replied, top.sent, rest.replied, rest.sent) < 0.05 / ready.length) return { ...out, state: 'best', slot: top.i };
  return { ...out, state: 'same', slot: -1 };
}

/** Когда писать этому заведению: { state, slot, local, now: сейчас подходящее время } */
export function timeFor(l, times, now = Date.now()) {
  const g = times.find((x) => x.id === typeOf(l).id);
  if (!g) return null;
  return { ...g, local: localClock(l, now), now: g.slot >= 0 && slotOf(hourAt(l, now)) === g.slot };
}

/** Строка для окна рассылки: по каждому типу заведений из списка */
export function timesText(list, times) {
  const ids = new Set(list.map((l) => typeOf(l).id));
  const part = (state) => times.filter((g) => ids.has(g.id) && g.state === state).map((g) => `${g.name.toLowerCase()} ${slotText(SLOTS[g.slot])}`).join(', ');
  const best = part('best'), few = part('few');
  return [best && `По вашим ответам лучше писать: ${best}.`, few && `Мало данных, общий совет: ${few}.`, (best || few) && 'Время местное для заведения.'].filter(Boolean).join(' ');
}

/** Одна строка для карточки */
export function timeLine(l, times, now = Date.now()) {
  const t = timeFor(l, times, now);
  if (!t) return '';
  const here = `Сейчас у них ${t.local}`;
  if (t.state === 'same') return `${here}. По вашим ответам час отправки ни на что не влияет`;
  const when = `${here}${t.now ? ', подходящее время' : `, лучше писать в ${slotText(SLOTS[t.slot])}`}`;
  return t.state === 'best' ? `${when}: так чаще отвечают вам` : `${when}. Мало данных, это общий совет: ${t.why}`;
}
