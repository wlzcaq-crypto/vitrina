// Подходы к первому сообщению. Проценты — доля ответов из разбора холодных сообщений
// (показать готовое 20%, указать на проблему 15%, автоматизация 12%, опыт 8%), по ним же порядок кнопок.
// «Готовое + проблема» (mix) — смешанный подход, своей доли в разборе у него нет (rate: 0).
// Файл общий: его читают и страница, и сервер.

export const DEMO_NOTE = 'Это демо-шаблон, чтобы показать, как может выглядеть ваш сайт и что в нём можно разместить.';
export const hasDemo = (lead, link) => !!(link || lead.demo?.slug);

const and = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1] : a[0] || '');
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const FEW_PHOTOS = 4, FEW_GOODS = 4; // меньше этого считаем «мало»
const hasPrice = (g) => /[1-9]/.test(String(g?.price ?? ''));

/**
 * Чего не хватает в данных с карт. Только то, что известно точно:
 * looked: карточку читали; photos: '' | 'none' | 'few' | 'broken' | 'part'; goods: '' | 'none' | 'few'; noPrices; sample: услуги в демо для примера.
 * lead.photosBad: адреса фото, которые не открылись при проверке (lib/photo-check.js).
 */
export function demoGaps(lead = {}) {
  const goods = lead.goods || [], cfg = lead.demo?.config;
  const all = [...new Set(lead.photos || [])];
  const bad = new Set(lead.photosBad || []);
  const live = all.filter((u) => !bad.has(u)).length;
  const own = (cfg?.photos || []).filter((u) => !bad.has(u)).length; // фото могли добавить в конструкторе
  const looked = !!(lead.detailsAt || goods.length || all.length);
  const enough = Math.max(live, own) >= FEW_PHOTOS;
  const photos = !looked || enough ? '' : !all.length ? 'none' : !live ? 'broken' : live < all.length ? 'part' : 'few';
  return {
    looked, photos,
    hasPhotos: live + own > 0,
    goods: !looked ? '' : !goods.length ? 'none' : goods.length < FEW_GOODS ? 'few' : '',
    noPrices: looked && goods.length > 0 && goods.filter(hasPrice).length * 2 < goods.length,
    sample: cfg?.meta ? !cfg.meta.goodsFromMaps : !goods.length,
    samplePrices: !!cfg?.meta && !cfg.meta.goodsFromMaps && (cfg.services || []).some(hasPrice),
  };
}

/** Пояснение к демо: если на картах мало данных, честно говорим, чего нет и что добавим при работе. */
export function demoNote(lead, short = false) {
  const g = demoGaps(lead);
  const food = lead?.group === 'food';
  const items = food ? 'блюд' : 'услуг';
  const none = [g.photos === 'none' && 'фото', g.goods === 'none' && items, (g.goods === 'none' || g.noPrices) && 'цен'].filter(Boolean);
  const few = [g.photos === 'few' && 'фото', g.goods === 'few' && items].filter(Boolean);
  const facts = [
    none.length && `${and(none)} я там не нашёл`,
    few.length && `${and(few)} там мало`,
    g.photos === 'broken' && 'фото оттуда не открываются',
    g.photos === 'part' && 'часть фото оттуда не открывается',
  ].filter(Boolean);
  if (!facts.length && !g.sample) return DEMO_NOTE;
  const sample = g.sample ? `${food ? 'меню' : 'услуги'}${g.samplePrices ? ' и цены' : ''} на сайте пока для примера` : '';
  const add = [g.photos && (g.photos === 'few' ? 'больше ваших фото' : 'ваши фото'), (g.goods || g.noPrices || g.sample) && (food ? 'всё меню с подробными ценами' : 'все услуги с подробными ценами')].filter(Boolean);
  if (short) return `Это демо-шаблон, данные берёт с карт. ${cap(facts.length ? and(facts) : sample)}. Если будем работать, добавлю ${and(add)}.`;
  return `Это демо-шаблон, он автоматически берёт данные с карт. ${cap(facts.length ? and(facts) + (sample ? `, поэтому ${sample}` : '') : sample)}. Если будем работать вместе, добавлю ${and(add)}.`;
}

export const hasNote = (text) => /Это демо-шаблон/.test(text);
/** Дописывает пояснение; вопрос, если есть, остаётся последним абзацем */
export function explainDemo(text, lead, { short = false, ask = '' } = {}) {
  if (hasNote(text)) return text;
  return [text, demoNote(lead, short), ask].filter(Boolean).join('\n\n');
}

export const VARIANTS = [
  { id: 'demo', label: 'Покажу готовое', rate: 20, hint: 'Сделал демо-сайт, предлагаю скинуть скрин. Ссылку шлёте вторым сообщением, когда ответят (или сразу, если включено в настройках).' },
  { id: 'mix', label: 'Готовое + проблема', rate: 0, hint: 'Одна конкретная проблема и демо-сайт, где она уже решена. Сильнее, когда у заведения есть явная проблема: сайт не открывается, мелко на телефоне, жалобы на запись.' },
  { id: 'problem', label: 'Проблема', rate: 15, hint: 'Одна конкретная проблема и чем она им мешает, предлагаю подсказать, как исправить.' },
  { id: 'auto', label: 'Автоматизация', rate: 12, hint: 'Заявки и запись сами собираются в одном месте, без ручного переноса.' },
  { id: 'case', label: 'Опыт', rate: 8, hint: 'Похожая работа из вашего портфолио (заполняется в настройках).' },
];

// Не подход, а выбор для авторассылки: программа раздаёт подходы по очереди, чтобы их сравнить (lib/rotation.js)
export const ROTATE = 'rotate';

// Старые названия (до 16.12): Тепло, Коротко, Деловой
const OLD = { warm: 'demo', short: 'problem', direct: 'demo' };

export function normVariant(v) {
  if (v === 'followup') return v;
  if (VARIANTS.some((x) => x.id === v)) return v;
  return OLD[v] || 'demo';
}

/** Какие подходы показать для заведения: «Опыт» только если в настройках есть своя работа. */
export function variantsFor(s = {}) {
  return VARIANTS.filter((v) => v.id !== 'case' || String(s.caseWork || '').trim());
}

export const VARIANT_LABEL = {
  ...Object.fromEntries(VARIANTS.map((v) => [v.id, v.label])),
  followup: 'Напоминание',
  warm: 'Тепло (старое)',
  short: 'Коротко (старое)',
  direct: 'Деловой (старое)',
};
