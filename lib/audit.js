// PDF-разбор для клиента: подробная пара к личному видео (lib/promo.js), в том же тоне и по тем же правилам.
// Каждое утверждение берётся из карточки или из свежей проверки сайта. Хороший сайт так и называем хорошим.
// Чего программа не знает точно, о том в документе молчим. Здесь только текст и вёрстка, снимки и PDF делает server.js.
import { sanitizeContacts, presenceOf } from './analyze.js';
import { resolveTheme } from './sitegen/themes.js';
import { siteKind } from './sitegen/defaults.js';
import { CHECK_FRESH_MS, RUDE, WEAK_FIX, WEAK_LINES, hostOf, mapsName, needsCheck, plural, siteHidden } from './promo.js';
import { esc, rub, seller, dateRu } from './docs.js';

// Что показываем из проверки телефона. big: 3 мешает пользоваться сайтом, 2 заметно клиенту, 1 мелочь.
// Скорость, ошибки кода, «мёртвые» и перекрытые кнопки не берём: проверка в них ошибается или зависит от сети.
const SITE = {
  notAdaptive: [3, 'Нет версии для телефона', 'На телефоне открывается уменьшенная копия сайта для компьютера. Чтобы прочитать текст, его приходится увеличивать пальцами.', 'Переделать вёрстку так, чтобы блоки перестраивались под ширину экрана.'],
  overflow: [3, 'Страница не помещается в экран телефона', 'При прокрутке она ездит вбок, часть текста и кнопок остаётся за краем.', 'Найти блоки, которые шире экрана, и вписать их в его ширину.'],
  menuDead: [3, 'Меню на телефоне не открывается', 'Перейти из меню к услугам, ценам или контактам не получится.', 'Починить кнопку меню.'],
  badTel: [3, 'Кнопка звонка набирает неправильный номер', 'Человек нажимает «Позвонить», а дозвониться по этому номеру не может.', 'Исправить номер в ссылке.'],
  badMessenger: [3, 'Ссылка на мессенджер сломана', 'Человек хочет написать, а чат с вами не открывается.', 'Исправить ссылку на чат.'],
  brokenLinks: [2, 'Часть страниц сайта не открывается', 'Человек нажимает на ссылку и видит страницу с ошибкой.', 'Вернуть страницы или убрать ссылки на них.'],
  menuMissing: [2, 'На телефоне пропадает меню', 'На компьютере разделы видны, а на телефоне до них остаётся только листать.', 'Добавить кнопку меню для маленьких экранов.'],
  overlay: [2, 'Первый экран закрывает окно', 'Первым человек видит это окно, а уже потом ваше заведение.', 'Уменьшить окно или показывать его позже.'],
  clipped: [2, 'Часть страницы обрезана краем экрана', 'Конец строк или кнопок на телефоне не виден.', 'Вписать эти блоки в ширину экрана.'],
  brokenImages: [2, 'Часть картинок не загружается', 'Вместо фотографий пустые места.', 'Загрузить картинки заново.'],
  noCta: [2, 'На первом экране нет кнопки записи или звонка', 'Чтобы связаться с вами, человеку нужно листать и искать.', 'Поставить кнопку сразу под названием.'],
  phoneText: [2, 'На номер телефона нельзя нажать', 'Номер написан обычным текстом, для звонка его надо скопировать или запомнить.', 'Сделать номер ссылкой: это правка на пять минут.'],
  noPhone: [2, 'На главной странице не нашлось телефона', 'Позвонить прямо с сайта не получится.', 'Добавить номер в шапку и в контакты.'],
  noBooking: [2, 'Нельзя записаться или оставить заявку на сайте', 'Остаётся звонить, а это удобно только в ваши рабочие часы.', 'Добавить форму, заявки из которой приходят вам в мессенджер.'],
  smallText: [2, 'Мелкий текст', 'С телефона его трудно читать без увеличения.', 'Поднять размер шрифта на телефоне.'],
  pagesBad: [2, 'Внутренние страницы не помещаются в экран телефона', 'Главная выглядит нормально, а дальше страница ездит вбок.', 'Поправить вёрстку этих страниц.'],
  smallTaps: [1, 'Мелкие кнопки и ссылки', 'Пальцем легко попасть в соседнюю.', 'Увеличить кнопки и расстояние между ними.'],
  noMessenger: [1, 'Нет кнопки мессенджера', 'Те, кому удобнее написать, ищут вас отдельно.', 'Добавить ссылку на чат, которым вы пользуетесь.'],
  noZoom: [1, 'Страницу нельзя увеличить пальцами', 'Людям со слабым зрением неудобно.', 'Убрать запрет на увеличение.'],
  deadAnchors: [1, 'Часть пунктов меню никуда не ведёт', 'Человек нажимает, и на экране ничего не меняется.', 'Привязать пункты к разделам или убрать.'],
  formNoLabel: [1, 'В форме есть поля без подписей', 'Непонятно, что туда вводить.', 'Подписать поля.'],
};
// Находки по адресу сайта: lib/analyze.js, checkSite
const BASE = [
  [/Сертификат .*просрочен/i, 'cert', 3, 'Просрочен сертификат безопасности', 'Браузер показывает предупреждение, что сайт небезопасен, и только потом саму страницу.', 'Продлить сертификат. Обычно это бесплатно.'],
  [/Нет HTTPS/i, 'https', 2, 'Нет защищённого соединения', 'Рядом с адресом браузер пишет «Не защищено», а данные из форм идут без шифрования.', 'Поставить сертификат. Обычно это бесплатно.'],
  [/Бесплатная визитка от карт/i, 'card', 2, 'По ссылке открывается визитка от карт', 'Своего сайта с вашим адресом по сути нет: вид страницы и её возможности решает сервис.', 'Сделать свой сайт, а визитку оставить как запасную.'],
  [/В подвале старый год: (\d{4})/i, 'year', 1, 'Внизу страницы старый год', 'Можно подумать, что сайт давно не обновляли.', 'Поменять дату.'],
  [/Нет заголовка страницы/i, 'title', 1, 'У страницы нет заголовка', 'В поиске и в закладках вместо названия будет адрес.', 'Добавить название и чем вы занимаетесь.'],
  [/Нет описания для поиска/i, 'desc', 1, 'Нет описания для поиска', 'Поисковик сам выбирает, какой кусок текста показать под ссылкой.', 'Написать описание в две строки.'],
];

const cut = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…');
const num = (n) => Number(n).toLocaleString('ru-RU');
const count = (n, a, b, c) => `${num(n)} ${plural(n, a, b, c)}`;

// подробность к находке словами: адрес страницы, номер, текст окна. Технические подробности не показываем
function detailOf(i) {
  const d = (i.detail || []).map(String).filter(Boolean);
  if (!d.length) return '';
  if (i.id === 'brokenLinks') return 'Не открылись: ' + d.slice(0, 3).map((x) => cut(x.replace(/^[^:]*:\s*/, ''), 60)).join(', ');
  if (i.id === 'badTel') return 'Сейчас набирается: ' + d[0].replace(/^tel:/i, '');
  if (i.id === 'overlay') return 'Текст окна: ' + cut(d[0], 90);
  if (i.id === 'smallText' && /^например/.test(d[0])) return 'Н' + d[0].slice(1);
  return '';
}

/** Что с нынешним сайтом: { state, issues, good, at }. state: none | nocontacts | unknown | dead | bad | good */
export function siteState(lead, now = Date.now()) {
  const url = sanitizeContacts(lead.contacts).website;
  if (!url) return { state: lead.contactsKnown !== false && presenceOf(lead) !== 'unknown' ? 'none' : 'nocontacts', issues: [], good: [] };
  const host = hostOf(url);
  const m = lead.mobile;
  const base = lead.site && now - (lead.site.checkedAt || 0) <= CHECK_FRESH_MS ? lead.site : null;
  const res = (state, x = {}) => ({ state, url, host, at: m?.checkedAt || 0, issues: [], good: [], ...x });
  if (!m || needsCheck(lead, now) || m.status === 'unknown' || siteHidden(lead)) return res('unknown');
  if (m.status === 'dead') {
    // отказ сервера бывает защитой от роботов: «не открывается» говорим, только если нет адреса или ошибка подтвердилась дважды
    const gone = (m.issues || []).some((i) => i.id === 'dead' && (i.detail || []).some((d) => /NAME_NOT_RESOLVED|CONNECTION_REFUSED/.test(d)));
    const code = base?.status === 'dead' ? ((base.issues || []).map((i) => /отвечает ошибкой (\d{3})/.exec(i.t || '')).find(Boolean) || [])[1] : '';
    return gone || code ? res('dead', { code: code || '' }) : res('unknown');
  }
  if (!(m.viewports || []).length) return res('unknown');

  const issues = [];
  for (const i of m.issues || []) {
    const d = i.w > 0 && SITE[i.id];
    // кусочки карты грузятся с чужого сервера и часто не доходят из-за сети: это не картинки сайта
    if (!d || (i.id === 'brokenImages' && i.detail?.length && i.detail.every((x) => /tile|maps?\./i.test(x)))) continue;
    // ломается только на старых узких телефонах: мелочь, и так и пишем
    const narrow = i.where?.length && !i.where.some((k) => Number(k) >= 360);
    issues.push({ id: i.id, big: narrow ? 1 : d[0], t: d[1], why: d[2], fix: d[3], detail: narrow ? 'Только на самых узких экранах, это старые небольшие телефоны' : detailOf(i) });
  }
  for (const i of base?.issues || [])
    for (const [re, id, big, t, why, fix] of BASE) {
      const hit = i.w > 0 && re.exec(i.t || '');
      if (hit && !issues.some((x) => x.id === id)) issues.push({ id, big, t, why, fix, detail: id === 'year' ? `Сейчас стоит ${hit[1]}` : '' });
    }
  issues.sort((a, b) => b.big - a.big);

  const has = (...ids) => (m.issues || []).some((i) => ids.includes(i.id)) || issues.some((i) => ids.includes(i.id));
  const good = [];
  if (!has('notAdaptive', 'overflow', 'clipped')) good.push('Страница помещается в экран телефона');
  if (m.clicks?.menu === 'открывается') good.push('Меню на телефоне открывается');
  if (m.contacts?.tel?.length && !has('badTel')) good.push('На номер можно нажать и позвонить');
  if (m.contacts?.booking) good.push('Есть кнопка записи');
  if (m.contacts?.messengers?.length && !has('badMessenger')) good.push('Есть ссылка на мессенджер');
  if (base?.https && !has('cert', 'https')) good.push('Соединение защищено');
  if ((m.pages || []).length > 1 && !has('brokenLinks')) good.push(`Внутренние страницы открываются, проверил ${m.pages.length}`);

  // одна заметная мелочь хороший сайт плохим не делает
  const serious = issues.some((i) => i.big === 3) || issues.filter((i) => i.big === 2).length > 1 || has('card');
  return res(serious ? 'bad' : 'good', { issues, good });
}

// Вопросы клиента по виду бизнеса: [вопрос, чем отвечает сайт, чем отвечают сейчас]
const FOOD = new Set(['cafe', 'bakery']);
const HOME = new Set(['ceiling', 'furniture', 'repair', 'windows', 'interior', 'master', 'clean', 'floor', 'garden']);
function questions(kind, lead, c) {
  const ask = c.phones.length ? (c.whatsapp || c.telegram || c.max || c.vk ? 'Позвонить или написать и ждать ответа' : 'Позвонить, когда у вас есть время ответить') : c.whatsapp || c.telegram || c.max || c.vk ? 'Написать и ждать ответа' : 'Прийти и спросить';
  const priced = (lead.goods || []).filter((g) => g && g.price).length;
  const price = priced ? `В карточке ${count(priced, 'позиция', 'позиции', 'позиций')} с ценой` : ask;
  const photos = (lead.photos || []).length ? 'Фотографии есть в карточке' : 'Искать фотографии в карточке';
  const where = lead.address && lead.hours ? 'Адрес и часы есть в карточке' : lead.address ? 'Адрес есть в карточке' : ask;
  if (FOOD.has(kind)) return [
    ['Что в меню и сколько стоит?', price, 'Всё меню на одной странице, с ценами. Меняете его вы'],
    ['Можно заказать или забронировать?', ask, 'Человек собирает заказ сам, он приходит вам в мессенджер'],
    ['Как у вас внутри?', photos, 'Лучшие снимки, которые выбрали вы'],
    ['Как доехать и до скольких открыто?', where, 'То же самое, рядом с меню и заказом'],
  ];
  if (HOME.has(kind)) return [
    ['Сколько это будет стоить у меня?', price, 'Цены «от» и форма: человек описывает задачу, вы отвечаете расчётом'],
    ['Покажите, что уже делали', photos, 'Ваши работы отдельным разделом'],
    ['Когда сможете приехать?', ask, 'Человек оставляет заявку в любое время и называет удобный день'],
    ['Как всё проходит?', ask, 'Работа по шагам: от первого звонка до сдачи'],
  ];
  return [
    ['Сколько стоит?', price, 'Услуги и цены на одной странице. Меняете их вы'],
    ['Можно прийти сегодня или завтра?', ask, 'Человек выбирает услугу, день и время, а вы подтверждаете'],
    ['Как выглядит результат?', photos, 'Ваши работы отдельным разделом'],
    ['Где вы и до скольких открыто?', where, 'То же самое, рядом с ценами и записью'],
  ];
}

const REASONS = [
  ['На сайте только вы', 'Карты показывают вас в списке с другими заведениями, а вид карточки решает сервис. На своём сайте порядок, фото и слова выбираете вы.'],
  ['Заявка не теряется', 'Пока вы заняты с клиентом или уже закрылись, человек оставляет заявку сам. Вы отвечаете, когда освободитесь.'],
  ['Одна ссылка на всё', 'Её можно поставить в карточку на картах, в соцсети, в объявление и на визитку. По ней сразу цены, фото и запись.'],
  ['Ещё одно место, где вас находят', 'Сайт может появиться в поиске по названию и услугам. Это занимает время, и первое место никто честно не пообещает, но без сайта такой возможности нет вообще.'],
];

const lum = (hex) => {
  const v = [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Содержание разбора. opts.price: назвать цену */
export function auditPlan(lead, settings = {}, { price = false, now = Date.now() } = {}) {
  const cfg = lead.demo?.config || {};
  const kind = siteKind(lead);
  const T = resolveTheme(cfg.theme || {}, kind);
  const c = sanitizeContacts(lead.contacts);
  const name = String(cfg.name || lead.name || '').trim();
  const maps = mapsName(lead);
  const site = siteState(lead, now);
  const rating = Number(lead.rating) || 0, reviews = Number(lead.reviews) || 0;
  const praised = rating >= 4.5 && reviews >= 10;
  const demo = !!lead.demo?.slug;
  const good = site.state === 'good';

  // на обложке главный вывод: сколько нашли или что всё в порядке
  const n = site.issues.length, main = site.issues.filter((i) => i.big > 1).length;
  const title = {
    none: praised ? 'Вас находят и хвалят. А сайта в карточке нет' : 'Вас находят на картах. А сайта в карточке нет',
    nocontacts: praised ? 'Вас находят и хвалят на картах' : 'Как вас видит клиент на картах',
    unknown: 'Как вас видит клиент на картах',
    dead: 'Сайт из вашей карточки не открывается',
    bad: main > 1 ? `На сайте ${count(main, 'место', 'места', 'мест')}, где клиенту неудобно` : `${site.issues[0]?.t}: это мешает клиентам`,
    good: main ? 'Сайт у вас рабочий, поправить нужно одну вещь' : 'С вашим сайтом всё в порядке',
  }[site.state];

  const short = [];
  if (praised) short.push(`${String(rating).replace('.', ',')} и ${count(reviews, 'отзыв', 'отзыва', 'отзывов')} ${maps}. Это сильная сторона, и её стоит показывать.`);
  if (site.state === 'none') short.push('В карточке нет ссылки на сайт. Всё, чего нет в карточке, человек узнаёт только у вас лично.');
  if (site.state === 'dead') short.push(`Адрес ${site.host} указан в карточке, но ${site.code ? `отвечает ошибкой ${site.code}` : 'страница по нему не открывается'}. Человек нажимает «Сайт» и попадает в никуда.`);
  if (site.state === 'bad') short.push(`Сайт ${site.host} работает, но с телефона пользоваться им неудобно. Главное: ${site.issues.slice(0, 2).map((i) => i.t.charAt(0).toLowerCase() + i.t.slice(1)).join('; ')}.`);
  if (good) short.push(n ? `Сайт ${site.host} открывается и работает с телефона. Нашёл ${n === 1 ? 'одну вещь, которую' : 'несколько вещей, которые'} можно поправить, новый сайт для этого не нужен.` : `Сайт ${site.host} открывается и работает с телефона. Проблем, которые заметил бы клиент, проверка не нашла.`);
  if (site.state === 'unknown') short.push(`У вас есть сайт ${site.host}. Проверить его автоматически не получилось, поэтому про него здесь ничего не утверждаю.`);
  if (demo) short.push(good ? 'Для сравнения собрал свой вариант сайта. Менять ваш или нет, решать вам.' : site.state === 'unknown' ? 'Собрал для вас вариант нового сайта, он показан дальше.' : 'Чтобы было на что посмотреть, собрал для вас демо нового сайта. Оно показано дальше.');

  // карточка на картах: пишем только то, что программа видела
  const facts = [];
  if (rating >= 4) facts.push(['Оценка', `${String(rating).replace('.', ',')}${reviews ? `, ${count(reviews, 'отзыв', 'отзыва', 'отзывов')}` : ''}`]);
  if (lead.address) facts.push(['Адрес', [lead.city, lead.address].filter(Boolean).join(', ')]);
  if (c.phones.length) facts.push(['Телефон', c.phones.length > 1 ? count(c.phones.length, 'номер', 'номера', 'номеров') : 'есть']);
  if (lead.hours) facts.push(['Часы работы', 'есть']);
  if (site.host) facts.push(['Сайт', site.state === 'dead' ? `${site.host}, не открывается` : site.host, site.state === 'dead']);
  else if (site.state === 'none') facts.push(['Сайт', 'нет', true]);

  const weak = good ? [] : (lead.weak || []).filter((x) => WEAK_LINES[x.id]).slice(0, 3).map((x) => {
    const q = String(x.quote || '').trim();
    return { t: WEAK_LINES[x.id], fix: WEAK_FIX[x.id], quote: q && q.length <= 200 && !RUDE.test(q) ? q : '' };
  });
  const from = Number(settings.priceFrom) || 0, days = Number(settings.devDays) || 7;
  const p = T.pal;
  const ownPrices = !!cfg.meta?.goodsFromMaps, ownPhotos = !!cfg.meta?.photosFromMaps;
  return {
    name, title, short, facts, weak, site, good, demo, maps,
    place: [lead.city, cut(String(lead.address || ''), 60)].filter(Boolean).join(', '),
    date: dateRu(now),
    questions: ['none', 'dead'].includes(site.state) ? questions(kind, lead, c) : [],
    reasons: ['none', 'dead'].includes(site.state) ? REASONS : [],
    offer: demo
      ? {
          title: good ? 'Мой вариант, для сравнения' : 'Какой сайт я для вас собрал',
          text: good ? 'Ваш сайт можно не менять. Показываю, как те же сведения выглядели бы в другом виде.' : 'Это рабочее демо: его можно открыть с телефона и полистать.', form: good ? '' : ' Пробную заявку тоже можно оставить.',
          list: [
            FOOD.has(kind) ? (ownPrices ? 'Ваше меню и цены из карточки' : 'Меню на одной странице, позиции впишем ваши') : ownPrices ? 'Ваши услуги и цены из карточки' : 'Услуги на одной странице, цены впишем ваши',
            ...(ownPhotos ? ['Ваши фотографии с карт'] : []),
            'Контакты, адрес и карта',
            'Заявки будут приходить в удобный вам мессенджер: WhatsApp, Telegram, MAX или ВКонтакте',
          ],
          // слова под снимками страницы
          caps: { top: 'Первый экран', services: FOOD.has(kind) ? 'Меню' : 'Услуги', booking: FOOD.has(kind) ? 'Бронь и заказ' : 'Заявка' },
        }
      : null,
    next: good ? [n ? 'Покажите разбор тому, кто делал ваш сайт: правки небольшие.' : 'С сайтом делать ничего не нужно.', ...(demo ? ['Если захотите сравнить, напишите мне в ответ, и я пришлю ссылку на демо.'] : ['Если нужна помощь с правками, напишите мне в ответ.'])] : demo ? ['Напишите в ответ, и я пришлю ссылку на демо.', 'Полистайте его с телефона и скажите, что поменять: тексты, фото, цены.', 'Если всё нравится, договоримся о сроках, и я сделаю настоящий сайт.'] : ['Напишите в ответ, и я соберу для вас демо сайта.', 'Посмотрите его с телефона и скажите, что поменять.', 'Если всё нравится, договоримся о сроках, и я сделаю настоящий сайт.'],
    price: price && from && !good ? `Такой сайт от ${rub(from)}, срок ${count(days, 'день', 'дня', 'дней')}.` : '',
    photo: (lead.photos || cfg.photos || []).find((x) => /^https?:/i.test(x)) || '',
    // бумага всегда белая, цвет берём с демо: тот, который на белом читается
    theme: { band: p.bg, ink: p.ink, muted: p.muted, accent: [p.accent, p.bg, p.ink].find((x) => /^#[0-9a-f]{6}$/i.test(x) && contrast(x, '#ffffff') >= 4.5) || '#1b1b1d' },
  };
}

/** Короткий текст, с которым отправляют разбор */
export function auditMessage(plan, pages = 0) {
  const size = pages ? ` на ${pages} ${plural(pages, 'страницу', 'страницы', 'страниц')}` : '';
  const about = {
    none: 'что клиент видит на картах и что ему даст сайт',
    nocontacts: 'что клиент видит на картах',
    unknown: 'что клиент видит на картах',
    dead: 'сайт из вашей карточки не открывается, внутри написано подробнее',
    bad: 'что на вашем сайте неудобно с телефона и как это исправить',
    good: 'сайт у вас в порядке' + (plan.site.issues.length ? ', внутри написал, что можно поправить' : ''),
  }[plan.site.state];
  const end = plan.good ? 'Может пригодиться.' : plan.demo ? 'В конце показал сайт, который собрал для вас. Если понравится, пришлю ссылку.' : 'Если будет интересно, соберу для вас демо сайта.';
  return `Здравствуйте! Сделал для «${plan.name}» короткий разбор${size}: ${about}.\n\n${end}`;
}

const SANS = `'Golos Text','Segoe UI',system-ui,sans-serif`;
const CSS = (t) => `
@page{size:A4;margin:15mm 0 14mm}
@page:first{margin-top:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 10.5pt/1.5 ${SANS};color:#1b1b1d;background:#fff}
.in,.band{padding-left:17mm;padding-right:17mm}
.band{background:${t.band};color:${t.ink};padding-top:13mm;padding-bottom:12mm}
.top{display:flex;justify-content:space-between;font-size:9.5pt;color:${t.muted}}
.lead{display:flex;gap:10mm;align-items:flex-end;justify-content:space-between;margin-top:17mm}
.lead p{font-size:12pt;font-weight:500}
h1{font:700 27pt/1.1 ${SANS};letter-spacing:-.02em;margin-top:5pt;max-width:118mm;text-wrap:balance}
.lead small{display:block;margin-top:9pt;font-size:10pt;color:${t.muted}}
.lead img{flex:none;width:46mm;height:46mm;object-fit:cover;display:block}
h2{font:700 16pt/1.2 ${SANS};letter-spacing:-.01em;margin:26pt 0 8pt;break-after:avoid;text-wrap:balance}
h2+p{max-width:140mm;margin-bottom:10pt;break-after:avoid}
.muted{color:#5f5f66}
.short{margin-top:20pt}
.short p{font-size:12.5pt;line-height:1.45;max-width:155mm}
.short p+p{margin-top:8pt}
table{width:100%;border-collapse:collapse}
tr{break-inside:avoid}
td,th{padding:7pt 12pt 7pt 0;border-bottom:.75pt solid #dcdce0;vertical-align:top;text-align:left}
th{font-weight:500;font-size:9.5pt;color:#5f5f66}
.facts td:first-child{width:42mm;color:#5f5f66}
.facts .no td:last-child{font-weight:700;color:${t.accent}}
.q td{width:31%}.q td:first-child{font-weight:500;width:32%}.q td:last-child,.q th:last-child{width:37%;padding-right:0}
.now{display:flex;gap:8mm;align-items:flex-start}
.now>div{flex:1;min-width:0}
figure{break-inside:avoid}
figure img{display:block;width:100%;border:.75pt solid #c9c9cf}
figcaption{font-size:9pt;color:#5f5f66;margin-top:4pt}
.now figure{flex:none;width:47mm}
.iss{list-style:none}
.iss li{break-inside:avoid;padding:9pt 0;border-top:.75pt solid #dcdce0}
.iss li:first-child{border-top:0;padding-top:0}
.iss b{font-weight:700;font-size:11.5pt}
.iss p{margin-top:2pt}
.iss .fix,.list .fix{color:${t.accent};font-weight:500}
.iss small{display:block;font-size:9pt;color:#5f5f66;margin-top:2pt;overflow-wrap:anywhere}
.ok{columns:2;column-gap:10mm;padding-left:12pt}
.ok li{break-inside:avoid;margin-bottom:4pt}
.why{display:grid;grid-template-columns:1fr 1fr;gap:12pt 10mm}
.why div{break-inside:avoid}
.why b{font-size:11.5pt}
.weak{break-inside:avoid;margin-bottom:10pt}
.weak q{display:block;quotes:none;color:#5f5f66;margin:2pt 0}
.weak b{font-size:11.5pt}
.shots{display:flex;gap:7mm;break-inside:avoid;margin:12pt 0}
.shots figure{flex:0 0 54mm}
.list{padding-left:13pt}.list li{margin-bottom:5pt;break-inside:avoid}
.q{break-inside:avoid}
.next{break-inside:avoid}
.next ol{padding-left:16pt}.next li{margin-bottom:5pt;font-size:11.5pt}
.next .price{margin-top:8pt;font-weight:700}
footer{break-inside:avoid;display:flex;justify-content:space-between;gap:10mm;margin-top:18pt;padding-top:9pt;border-top:1.5pt solid #1b1b1d}
footer b{white-space:nowrap}
.how{font-size:9pt;color:#5f5f66;margin-top:14pt;max-width:150mm}
@media screen{body{max-width:210mm;margin:0 auto}}
`;

/** Страница для печати. shots: { photo, old, top, services, booking } картинками data: */
export function auditHtml(plan, shots = {}, settings = {}, fonts = '') {
  const { site } = plan;
  const me = seller(settings);
  const pic = (src, cap) => (src ? `<figure><img src="${src}" alt=""><figcaption>${esc(cap)}</figcaption></figure>` : '');
  const day = site.at ? dateRu(site.at).replace(/ \d{4} г\.$/, '') : '';
  const out = [];

  out.push(`<h2>Что видно ${esc(plan.maps)}</h2><table class="facts">${plan.facts.map(([k, v, no]) => `<tr${no ? ' class="no"' : ''}><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`);

  if (site.good.length) out.push(`<h2>Что на сайте уже хорошо</h2><ul class="ok">${site.good.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
  if (site.issues.length) {
    // мелочи идут отдельно и короче, чтобы главное не терялось
    const top = plan.good ? site.issues : site.issues.filter((i) => i.big > 1), minor = plan.good ? [] : site.issues.filter((i) => i.big < 2);
    const list = `<ol class="iss">${top.map((i) => `<li><b>${esc(i.t)}</b><p>${esc(i.why)}</p>${i.detail ? `<small>${esc(i.detail)}</small>` : ''}<p class="fix">${esc(i.fix)}</p></li>`).join('')}</ol>`;
    out.push(`<h2>${plan.good ? 'Что можно поправить' : 'Что мешает на сайте'}</h2><p class="muted">Открывал ${esc(site.host)} с экраном телефона${day ? `, ${esc(day)}` : ''}. Цветом написано, как это исправить.</p>
<div class="now"><div>${list}</div>${pic(shots.old, 'Ваш сайт на телефоне')}</div>${minor.length ? `<h2>Мелочи</h2><ul class="list">${minor.map((i) => `<li><b>${esc(i.t)}.</b> ${esc(i.why)}${i.detail ? ` ${esc(i.detail)}.` : ''} <span class="fix">${esc(i.fix)}</span></li>`).join('')}</ul>` : ''}`);
  } else if (plan.good && shots.old) out.push(`<h2>Ваш сайт на телефоне</h2><div class="now">${pic(shots.old, `${site.host}${day ? ', ' + day : ''}`)}<div><p>Проверил вёрстку на разных экранах, меню, номер телефона, ссылки и запись. Проблем, которые заметил бы клиент, не нашлось.</p></div></div>`);

  if (plan.questions.length)
    out.push(`<h2>Что спрашивает клиент, прежде чем обратиться</h2><table class="q"><thead><tr><th>Вопрос</th><th>Как узнать сейчас</th><th>Как на сайте</th></tr></thead><tbody>${plan.questions.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  if (plan.weak.length) out.push(`<h2>Что пишут в отзывах</h2>${plan.weak.map((w) => `<div class="weak"><b>${esc(w.t)}</b>${w.quote ? `<q>«${esc(w.quote)}»</q>` : ''}<p>${esc(w.fix)}.</p></div>`).join('')}`);
  if (plan.reasons.length) out.push(`<h2>Зачем сайт, если есть карточка на картах</h2><div class="why">${plan.reasons.map(([t, d]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>`);

  if (plan.offer) {
    const o = plan.offer;
    out.push(`<h2>${esc(o.title)}</h2><p>${esc(o.text)}${shots.booking ? esc(o.form) : ''}</p>${shots.top ? `<div class="shots">${['top', 'services', 'booking'].map((k) => pic(shots[k], o.caps[k])).join('')}</div>` : ''}<ul class="list">${o.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
  }
  out.push(`<div class="next"><h2>Что дальше</h2><ol>${plan.next.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${plan.price ? `<p class="price">${esc(plan.price)}</p>` : ''}</div>`);

  const how = `Как собран разбор: данные из карточки ${plan.maps}${site.at && site.state !== 'unknown' ? `, сайт проверен ${day}: главная страница на экранах телефонов разного размера` : ''}${plan.weak.length ? ', цитаты из открытых отзывов' : ''}. Если что-то уже поменялось, напишите, поправлю.`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(plan.name)}: разбор</title><style>${fonts}${CSS(plan.theme)}</style></head><body>
<header class="band"><div class="top"><span>Разбор для владельца</span><span>${esc(plan.date)}</span></div>
<div class="lead"><div><p>${esc(plan.name)}</p><h1>${esc(plan.title)}</h1>${plan.place ? `<small>${esc(plan.place)}</small>` : ''}</div>${shots.photo ? `<img src="${shots.photo}" alt="">` : ''}</div></header>
<main class="in"><div class="short">${plan.short.map((x) => `<p>${esc(x)}</p>`).join('')}</div>
${out.join('\n')}
<p class="how">${esc(how)}</p>
${settings.senderName || settings.bizName ? `<footer><span>${esc(me.name)}</span>${me.contact ? `<b>${esc(me.contact)}</b>` : ''}</footer>` : ''}</main></body></html>`;
}
