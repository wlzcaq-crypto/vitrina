// Настоящие отзывы с карт на демо-сайте. Ничего не сочиняем и не переписываем:
// нет подходящих отзывов, значит, блока с цитатами нет. Мастеру отдаём только отзыв, где названо его имя.
import { esc } from './html.js';

const line = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const norm = (s) => line(s).toLowerCase().replace(/ё/g, 'е');

// «Анна Кузнецова» → «Анна К.»: фамилию клиента на чужом сайте не показываем
export function shortAuthor(name) {
  const [a, b] = line(name).split(' ');
  if (!a || !/^\p{L}[\p{L}-]*$/u.test(a)) return '';
  return (b && /^\p{L}/u.test(b) ? `${a} ${b[0].toUpperCase()}.` : a).slice(0, 30);
}

// Длинный отзыв обрываем по предложению, иначе по слову, и всегда ставим многоточие
export function clip(text, max = 260) {
  const t = line(text);
  if (t.length <= max && !t.endsWith('…')) return t;
  const cut = t.slice(0, max).replace(/…$/, '');
  const dot = Math.max(...['.', '!', '?'].map((x) => Math.max(cut.lastIndexOf(x + ' '), cut.endsWith(x) ? cut.length - 1 : -1)));
  return dot > cut.length * 0.45 ? `${cut.slice(0, dot + 1)} …` : `${(cut.length < max ? cut : cut.slice(0, cut.lastIndexOf(' '))).replace(/[,;:–-]+$/, '')}…`;
}

// ── имя мастера в тексте с учётом падежей ──
const ENDS = new Set(['', 'а', 'я', 'у', 'ю', 'е', 'и', 'ы', 'й', 'ь', 'ой', 'ей', 'ом', 'ем', 'ою', 'ею']);
const FLEETING = { павел: 'павл', лев: 'льв' };
// «Александра» это и женское имя, и «у Александра»: для таких имён берём только однозначные формы
const TWINS = { александр: ['', 'ом'], александра: ['ой', 'ы'], валентин: ['', 'ом'], валентина: ['ой', 'ы'], евгений: ['й', 'ем'], евгения: ['ей', 'и'] };

function nameTest(name) {
  const first = norm(name).split(' ')[0];
  if (!/^[а-я]{2,}$/.test(first)) return null;
  const base = /[аяйь]$/.test(first) ? first.slice(0, -1) : first;
  if (base.length < 2) return null;
  const ends = TWINS[first] ? new Set(TWINS[first]) : ENDS;
  const alt = FLEETING[first];
  return (w) => (w.startsWith(base) && ends.has(w.slice(base.length))) || (!!alt && w.startsWith(alt) && ENDS.has(w.slice(alt.length)));
}

/** О ком отзыв: имя мастера или '' (никого не назвали, назвали нескольких или имя подходит двоим). */
export function masterOf(text, staff = []) {
  const words = [...new Set((line(text).match(/[А-ЯЁ][а-яё]+/g) || []).map(norm))];
  const hits = staff.filter((m) => { const t = nameTest(m?.name); return t && words.some(t); });
  return hits.length === 1 ? hits[0].name : '';
}

/** Сколько отзывов называют мастера и какая у них средняя оценка. Считаем все отзывы, и плохие тоже. */
export function rateStaff(staff = [], reviews = []) {
  const by = new Map();
  for (const r of reviews) {
    const stars = Number(r?.rating), who = stars >= 1 && stars <= 5 ? masterOf(r.text, staff) : '';
    if (who) by.set(who, [...(by.get(who) || []), stars]);
  }
  return staff.map(({ said, stars, ...m }) => { const a = by.get(m.name); return a ? { ...m, said: a.length, stars: Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 } : m; });
}

const PRIVATE = /https?:|www\.|@|\+?\d[\d\s()-]{8,}\d/i;
const BUT = /(^|[\s,.])(но|однако|минус|жаль|к сожалению|единственн\S*|не понравил\S*|ужас\S*|хамств\S*|разочаров\S*)(?=[\s,.!]|$)/i;

/** Отзывы для сайта: 4–5 звёзд, без оговорок, контактов и ссылок. Сначала те, где назван мастер. */
export function pickQuotes(reviews = [], staff = [], max = 12) {
  const seen = new Set();
  const good = [];
  for (const r of reviews) {
    // Яндекс прячет хвост длинного отзыва под кнопку «Ещё», её подпись попадает в текст
    const text = line(r?.text).replace(/\s*(…|\.{3})\s*(ещё|еще)$/i, '…');
    const key = norm(text).slice(0, 80);
    if (!(Number(r?.rating) >= 4) || text.length < 40 || PRIVATE.test(text) || BUT.test(text) || seen.has(key)) continue;
    seen.add(key);
    good.push({ text: clip(text), author: shortAuthor(r.author), rating: Math.min(5, Number(r.rating)), master: masterOf(clip(text), staff) });
  }
  const score = (q) => q.rating * 10 + (q.text.length >= 70 && q.text.length <= 220 ? 5 : 0) + (q.author ? 1 : 0);
  good.sort((a, b) => score(b) - score(a));
  const per = {};
  const named = good.filter((q) => q.master && (per[q.master] = (per[q.master] || 0) + 1) <= 2);
  // часть мест оставляем общим отзывам о заведении
  const pick = named.slice(0, Math.max(max - 4, 1));
  return [...pick, ...good.filter((q) => !q.master)].slice(0, max).map(({ text, author, rating }) => ({ text, author, rating }));
}

/** Отзывы из настроек сайта вместе с мастером. Имя ищем заново: мастеров могли поправить. */
export const siteQuotes = (c) => (c.quotes || []).map((q) => ({ ...q, master: masterOf(q.text, c.staff) }));

// Три отзыва в блоке «Отзывы»: про разных мастеров, остальное общие
export function quotesHtml(c, max = 3) {
  const all = siteQuotes(c);
  const used = new Set();
  const named = all.filter((q) => q.master && !used.has(q.master) && used.add(q.master));
  const list = [...named, ...all.filter((q) => !q.master)].slice(0, max);
  if (!list.length) return '';
  const by = (q) => esc(q.author || `Отзыв на ${c.sourceLabel || 'картах'}`);
  return `<ul class="rv-l n${list.length}">${list.map((q) => `<li class="rv"><blockquote>${esc(q.text)}</blockquote><p><b>${by(q)}</b>${q.master ? `<span>о мастере: ${esc(q.master)}</span>` : ''}</p></li>`).join('')}</ul>`;
}
