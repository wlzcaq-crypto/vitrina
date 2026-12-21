// Чередование подходов в авторассылке, чтобы честно сравнить, на какой отвечают чаще.
// Заведение попадает в сравнение, только если ему подходит любой из подходов: есть демо-сайт и есть что назвать
// проблемой. Иначе «Готовое» доставалось бы одним заведениям, а «Проблема» другим, и разница была бы от этого.
// Следующему заведению идёт подход, который реже получали похожие: та же ниша, тот же мессенджер, есть ли сайт.
import { variantsFor, ROTATE } from '../public/js/pitch.js';
import { problemsOf } from './pitch.js';

export { ROTATE };
const FIRST_OK = ['new', 'work', 'demo'];
const siteClass = (l) => (['site_bad', 'site_ok', 'site_dead'].includes(l.presence) ? 'site' : 'none');
const levels = (l, ch) => ({ kind: l.kind || 'generic', ch: ch || '', site: siteClass(l) });

/** Подходы для сравнения или пустой список, если заведение в нём не участвует. willHaveDemo: демо сделаем перед отправкой */
export function rotationSet(lead, s = {}, { willHaveDemo = false } = {}) {
  if ((lead.touches || []).length || !FIRST_OK.includes(lead.status || 'new')) return [];
  if (!lead.demo?.slug && !willHaveDemo) return [];
  if (!problemsOf(lead).length) return [];
  return variantsFor(s).map((v) => v.id);
}

/** Кому какой подход уже достался по очереди. Считаем только отправки с тем же набором подходов:
 *  иначе добавленный позже «Опыт» забирал бы все сообщения подряд, пока не догонит остальные. */
export function assigned(leads, set) {
  const key = set.join(',');
  const out = [];
  for (const l of leads) {
    const t = (l.touches || [])[0];
    if (t?.ab === key) out.push({ variant: t.variant, ...levels(l, String(t.ch || '').split('+')[0]) });
  }
  return out;
}

/** Выбрать подход: { variant, ab, row } — ab пишем в касание, row нужен плану, чтобы посчитать следующих */
export function pickVariant(lead, ch, set, past, random = Math.random) {
  const me = levels(lead, ch);
  const score = Object.fromEntries(set.map((v) => [v, 0]));
  const total = { ...score };
  for (const p of past) {
    if (!(p.variant in score)) continue;
    total[p.variant]++;
    for (const f of Object.keys(me)) if (p[f] === me[f]) score[p.variant]++;
  }
  const low = (list, by) => { const min = Math.min(...list.map((v) => by[v])); return list.filter((v) => by[v] === min); };
  const best = low(low(set, score), total);
  const variant = best[Math.floor(random() * best.length)];
  return { variant, ab: set.join(','), row: { variant, ...me } };
}
