// Личное видео для клиента: что говорим в ролике и почему.
// Здесь только сценарий, без браузера: каждая фраза берётся из карточки или из проверки сайта.
// Чего программа не знает точно, о том в ролике молчим. Съёмка: lib/promo-record.js, рисование: public/js/promo-stage.js.
import { presenceOf, sanitizeContacts } from './analyze.js';
import { resolveTheme, fontsHref } from './sitegen/themes.js';
import { siteKind } from './sitegen/defaults.js';

// Проверка сайта старше трёх дней: владелец мог всё починить, перед съёмкой проверяем заново
export const CHECK_FRESH_MS = 3 * 864e5;

// Что показываем из проверки сайта: только то, что владелец сам увидит, открыв свой сайт с телефона.
// Скорость, коды ошибок и заголовки сервера не берём: они зависят от сети или владельцу ничего не говорят.
const SITE_LINES = {
  notAdaptive: 'Нет версии для телефона, текст приходится увеличивать',
  overflow: 'Страница не помещается в экран и ездит вбок',
  menuDead: 'Меню не открывается',
  menuMissing: 'На телефоне пропало меню',
  overlay: 'Первый экран закрывает всплывающее окно',
  clipped: 'Часть страницы обрезана краем экрана',
  noCta: 'На первом экране нет кнопки записи или звонка',
  phoneText: 'На номер нельзя нажать, чтобы позвонить',
  noBooking: 'Записаться или оставить заявку онлайн нельзя',
  smallText: 'Текст мелкий, с телефона читать трудно',
  brokenImages: 'Часть картинок не загружается',
};
const BASE_LINES = [
  [/Нет HTTPS/i, 'Браузер пишет, что сайт не защищён'],
  [/Сертификат безопасности просрочен/i, 'Браузер предупреждает, что сайт небезопасен'],
];

export const WEAK_LINES = {
  phone: 'К вам не всегда получается дозвониться',
  booking: 'Записаться бывает неудобно',
  reply: 'Ответа в сообщениях приходится ждать',
  price: 'Цены оказались не такими, как ждали',
  find: 'Вас бывает непросто найти',
  hours: 'Приходили, а было закрыто',
};
export const WEAK_FIX = {
  phone: 'На сайте человек запишется сам, даже если вы заняты',
  booking: 'На сайте запись занимает меньше минуты',
  reply: 'На сайте цены, адрес и запись видны сразу',
  price: 'На сайте цены видны заранее',
  find: 'На сайте есть карта и адрес',
  hours: 'На сайте часы работы вы меняете сами',
};
export const RUDE = /(ху[йеяию]|п[ие]зд|бля[дт]|[её]бан|[её]бат|муд[аи]к|говн|дерьм|сук[аи]\b|мраз|уб[ою]д)/i;

export const plural = (n, a, b, c) => {
  const x = Math.abs(n) % 100, y = x % 10;
  return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c;
};
export const mapsName = (lead) => (lead.source === 'yandex' ? 'на Яндекс Картах' : /^2gis/.test(lead.source || '') ? 'в 2ГИС' : 'на картах');
const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
// О чём спрашивает клиент, прежде чем обратиться: три коротких вопроса по виду бизнеса
const HOME = ['ceiling', 'furniture', 'repair', 'windows', 'interior'];
const asks = (kind) => (['cafe', 'bakery'].includes(kind) ? ['Что у вас в меню?', 'Сколько это стоит?', 'Можно заказать заранее?'] : HOME.includes(kind) ? ['Сколько это будет стоить?', 'Покажете, что уже делали?', 'Когда сможете приехать?'] : ['Сколько это стоит?', 'Можно записаться на завтра?', 'Как к вам доехать?']);
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…');

/** Нужно ли перед съёмкой заново проверить сайт заведения */
export function needsCheck(lead, now = Date.now()) {
  if (!sanitizeContacts(lead.contacts).website) return false;
  return !lead.mobile || now - (lead.mobile.checkedAt || 0) > CHECK_FRESH_MS;
}

/** Вместо сайта программа увидела заглушку: защита от роботов, VPN, сбой сети. Находки по такой странице не про сайт */
export const siteHidden = (lead) => (lead.site?.issues || []).some((i) => /^Не открылся |защит(ой|а) от роботов|не показал содержимое|Проверьте сайт вручную/.test(i.t || ''));

/** Настоящая проблема заведения для ролика или null. Ничего не придумываем. */
export function promoProblem(lead, now = Date.now()) {
  const site = sanitizeContacts(lead.contacts).website;
  if (site) {
    const m = lead.mobile;
    if (!m || needsCheck(lead, now) || m.status === 'unknown' || siteHidden(lead)) return null;
    const issues = (m.issues || []).filter((i) => i.w > 0);
    if (m.status === 'dead') {
      // «не открывается» говорим, только если нет самого адреса или сервер не отвечает: отказ 403 бывает защитой от роботов
      const sure = issues.some((i) => i.id === 'dead' && (i.detail || []).some((d) => /NAME_NOT_RESOLVED|CONNECTION_REFUSED/.test(d)));
      return sure ? { type: 'dead', site, at: m.checkedAt, lines: ['Сайт из карточки не открывается'] } : null;
    }
    const lines = issues.filter((i) => SITE_LINES[i.id]).sort((a, b) => b.w - a.w).map((i) => SITE_LINES[i.id]);
    // проблемы безопасности берём из свежей проверки адреса
    if (lead.site && now - (lead.site.checkedAt || 0) <= CHECK_FRESH_MS)
      for (const [re, t] of BASE_LINES) if ((lead.site.issues || []).some((i) => i.w > 0 && re.test(i.t))) lines.push(t);
    if (!lines.length) return null;
    const shot = ((m.viewports || []).find((v) => v.key === '390' && v.shot) || (m.viewports || []).find((v) => v.shot) || {}).shot || '';
    return { type: 'site', site, at: m.checkedAt, shot, lines: lines.slice(0, 3) };
  }
  const w = (lead.weak || []).find((x) => WEAK_LINES[x.id]);
  if (!w) return null;
  const quote = String(w.quote || '').trim();
  return { type: 'weak', count: w.count || 1, lines: [WEAK_LINES[w.id]], fix: WEAK_FIX[w.id], quote: quote && quote.length <= 180 && !RUDE.test(quote) ? quote : '' };
}

export const hostOf = (u) => {
  try { return new URL(/^https?:/i.test(u) ? u : 'http://' + u).hostname.replace(/^www\./, ''); } catch { return String(u); }
};

/**
 * Сценарий ролика. opts.problem: показывать проблему, opts.price: назвать цену в конце.
 * Возвращает данные для рисования и lines: тот же сценарий словами для карточки.
 */
export function promoPlan(lead, settings = {}, { problem: wantProblem = true, price: wantPrice = false, now = Date.now() } = {}) {
  const cfg = lead.demo?.config || {};
  const T = resolveTheme(cfg.theme || {}, lead.kind);
  const name = String(cfg.name || lead.name || '').trim();
  const c = sanitizeContacts(lead.contacts);
  const presence = presenceOf(lead);
  const problem = wantProblem ? promoProblem(lead, now) : null;
  const rating = Number(lead.rating) || 0, reviews = Number(lead.reviews) || 0;
  const maps = mapsName(lead);
  const reviewsText = reviews ? `${reviews.toLocaleString('ru-RU')} ${plural(reviews, 'отзыв', 'отзыва', 'отзывов')} ${maps}` : '';

  const intro = {
    place: [lead.city, cut(String(lead.address || ''), 46)].filter(Boolean).join(', '),
    hook: problem?.type === 'site' ? 'Открыл ваш сайт с телефона' : problem?.type === 'dead' ? 'Попробовал открыть ваш сайт' : problem?.type === 'weak' ? 'Прочитал отзывы о вас на картах' : 'Посмотрел на вас глазами клиента',
  };

  // Что нашлось на картах. «Сайта нет» говорим, только если контакты прочитаны
  const known = lead.contactsKnown !== false && presence !== 'unknown';
  const facts = [];
  if (lead.address) facts.push(['Адрес', 'есть']);
  if (c.phones.length) facts.push(['Телефон', 'есть']);
  if (lead.hours) facts.push(['Часы работы', 'есть']);
  if (c.website) facts.push(['Сайт', cut(hostOf(c.website), 22)]);
  else if (known) facts.push(['Сайт', 'нет', true]);
  const praised = rating >= 4.5 && reviews >= 10;
  const found = {
    // низкую оценку владельцу не показываем, она в разговоре только мешает
    rating: rating >= 4 ? rating : 0,
    reviewsText,
    facts: facts.slice(-4),
    title: !c.website && known ? (praised ? 'Вас находят и хвалят. А сайта в карточке нет' : 'Вас находят на картах. А сайта в карточке нет') : praised ? 'Вас находят и хвалят' : 'Вас находят на картах',
  };

  const prices = !!cfg.meta?.goodsFromMaps;
  const food = ['cafe', 'bakery'].includes(T.tpl.id);
  const n = (cfg.services || []).length;
  const ask = !c.website && known && !problem ? { title: 'Что спрашивает клиент', list: asks(siteKind(lead)), answer: 'Сайт отвечает сам, даже когда вы заняты' } : null;
  const site = {
    hero: c.website ? 'Собрал для вас новый сайт' : 'Поэтому собрал вам сайт',
    services: food ? (prices ? 'Ваше меню и цены на месте' : 'Меню на одной странице') : prices ? 'Ваши услуги и цены на месте' : 'Услуги на одной странице',
    gallery: cfg.meta?.photosFromMaps ? 'Ваши фото с карт' : 'Фотографии заведения',
    booking: 'Клиент записывается сам',
    cart: 'Клиент собирает заказ сам',
    sent: 'Заявка придёт в удобный вам мессенджер',
    via: ['WhatsApp', 'Telegram', 'MAX', 'ВКонтакте'],
    // вторая строка под подписью: подробность, которую видно в кадре
    sub: {
      hero: 'Так он откроется на телефоне',
      services: prices && n ? `${n} ${plural(n, 'позиция', 'позиции', 'позиций')} из вашей карточки` : 'Названия и цены впишем ваши',
      gallery: 'Лучшие выберете сами',
      booking: 'Услуга, день и время, без звонка',
      cart: 'Блюда, день и время, без звонка',
    },
  };
  // «поэтому» уместно, только когда до этого сказали, что сайта нет или что не так
  if (!c.website && !known && !problem) site.hero = 'Собрал вам сайт';

  const priceFrom = Number(settings.priceFrom) || 0;
  const finale = {
    title: 'Демо сайта уже готово',
    text: 'Напишите в ответ, и я пришлю ссылку',
    price: wantPrice && priceFrom ? `Такой сайт от ${priceFrom.toLocaleString('ru-RU')} ₽` : '',
    inside: [food ? 'Меню' : 'Услуги', (cfg.photos || []).length > 1 ? 'фото' : '', food ? 'заказ' : 'запись', lead.address ? 'карта' : '', 'контакты'].filter(Boolean).join(', '),
    author: String(settings.senderName || '').trim(),
  };

  const lines = [
    ['Начало', `${name}. ${intro.hook}`],
    ['Карты', [found.rating ? String(rating).replace('.', ',') : '', reviewsText, found.title].filter(Boolean).join('. ')],
    ...(problem ? [[problem.type === 'weak' ? 'Отзывы' : 'Сайт сейчас', problem.lines.join('. ') + (problem.quote ? `: «${problem.quote}»` : '')]] : []),
    ...(ask ? [['Вопросы', `${ask.list.join(' ')} ${ask.answer}`]] : []),
    ['Новый сайт', site.hero],
    ['Конец', [finale.title, finale.text, finale.price].filter(Boolean).join('. ')],
  ];

  const p = T.pal, f = T.font;
  return {
    name, intro, found, ask, site, finale, lines,
    problem: problem && { ...problem, date: problem.at ? day(problem.at) : '', host: problem.site ? hostOf(problem.site) : '' },
    photo: (lead.photos || cfg.photos || []).find((x) => /^https?:/i.test(x)) || '',
    theme: { dark: T.dark, bg: p.bg, surface: p.surface, ink: p.ink, muted: p.muted, accent: p.accent, on: p.on, text: p.text, line: p.line },
    font: { display: f.display, body: f.body, weight: f.dw, upper: !!f.upper, scale: f.scale || 1, href: fontsHref(f) },
  };
}

/** Что в ролике на самом деле: после съёмки известно, какие блоки сайта в него попали */
export function promoLines(plan, { marks = [], order = false } = {}) {
  const shown = [...new Set(marks)].map((id) => plan.site[id]).filter(Boolean);
  if (order) shown.push(plan.site.sent);
  return plan.lines.map(([k, v]) => (k === 'Новый сайт' && shown.length ? [k, shown.join('. ')] : [k, v]));
}

/** Короткий текст, с которым отправляют ролик */
export function promoMessage(lead, seconds, plan) {
  const s = Math.round(seconds || 0);
  const about = plan.problem ? (plan.problem.type === 'weak' ? 'что пишут о вас в отзывах' : 'как ваш сайт выглядит с телефона') : 'как вас видит клиент на картах';
  return `Здравствуйте! Сделал для «${plan.name}» короткое видео${s ? `, ${s} ${plural(s, 'секунда', 'секунды', 'секунд')}` : ''}: ${about} и какой сайт я для вас собрал. Заявки с него будут приходить в удобный вам мессенджер.\n\nПосмотрите, а если понравится, пришлю ссылку на сам сайт.`;
}

/** Готовый ролик ещё про это заведение: сайт с тех пор не нашли и не сменили, а проверка сайта не устарела */
export function promoFresh(lead, now = Date.now()) {
  const d = lead?.demo, site = lead?.contacts?.website || '';
  if (!d?.slug || !d.promoAt || d.promoInfo?.website !== site) return false;
  return !site || now - d.promoAt < 3 * 864e5;
}
