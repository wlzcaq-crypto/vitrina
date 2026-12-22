// Поводы написать первым: недавно открылись (2ГИС) и свежая жалоба «не дозвониться, не записаться» (отзывы на картах).
// Без DOM и без сети: одни и те же сроки читают программа, экран «Сегодня» и тексты сообщений. Находит поводы lib/scout.js.
const DAY = 864e5;

export const OPEN_DAYS = 60; // новичок: появился в 2ГИС не раньше
export const REVIEW_DAYS = 30; // отзыв старше уже не повод «на днях»
export const SHOW_DAYS = 14; // сколько повод держится в «Сегодня»

export const BAD_THEMES = {
  phone: 'не смогли дозвониться',
  booking: 'не смогли записаться',
  reply: 'не дождались ответа в сообщениях',
};

const untouched = (l) => !l.touches?.length;

/** Свежая жалоба, о которой ещё уместно написать. Нет повода: null */
export function badOf(l, now = Date.now()) {
  const b = l?.badReview;
  return b && BAD_THEMES[b.theme] && now - b.date < (REVIEW_DAYS + SHOW_DAYS) * DAY ? b : null;
}
/** Заведение недавно появилось в 2ГИС. Нет: null */
export function newOf(l, now = Date.now()) {
  const f = l?.fresh;
  return f?.openedAt && now - f.openedAt < (OPEN_DAYS + SHOW_DAYS) * DAY ? f : null;
}
/** Повод для первого сообщения: ещё не писали и нашли недавно */
export function occasionOf(l, now = Date.now()) {
  if (!l || !untouched(l)) return null;
  const b = badOf(l, now);
  if (b && now - b.at < SHOW_DAYS * DAY) return { kind: 'bad', at: b.at, bad: b };
  const f = newOf(l, now);
  if (f && now - f.at < SHOW_DAYS * DAY) return { kind: 'new', at: f.at, fresh: f };
  return null;
}
