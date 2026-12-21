// Подходы к первому сообщению. Проценты — доля ответов из разбора холодных сообщений
// (показать готовое 20%, указать на проблему 15%, автоматизация 12%, опыт 8%), по ним же порядок кнопок.
// «Готовое + проблема» (mix) — смешанный подход, своей доли в разборе у него нет (rate: 0).
// Файл общий: его читают и страница, и сервер.

export const DEMO_NOTE = 'Это демо-шаблон, чтобы показать, как может выглядеть ваш сайт и что в нём можно разместить.';
export const hasDemo = (lead, link) => !!(link || lead.demo?.slug);
export function explainDemo(text) {
  return text.includes(DEMO_NOTE) ? text : text + '\n\n' + DEMO_NOTE;
}

export const VARIANTS = [
  { id: 'demo', label: 'Покажу готовое', rate: 20, hint: 'Сделал демо-сайт, предлагаю скинуть скрин. Ссылку шлёте вторым сообщением, когда ответят.' },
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
