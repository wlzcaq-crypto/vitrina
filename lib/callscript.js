// Скрипт звонка под конкретное заведение: приветствие, зачем звоню, проблема (с ошибками и уязвимостями
// сайта), конкуренты, что сделал и что предлагаю, как закрыть звонок, ответы на возражения вслух.
// Цель звонка не продать по телефону, а получить разрешение скинуть демо в мессенджер и договориться о следующем шаге.
import { hostOf, fmtPhone } from './analyze.js';
import { problemsOf, proofOf, demoInside } from './pitch.js';
import { siteKind } from './sitegen/defaults.js';
import { PLACE_WHOM } from './sitegen/place-niches.js';
import { vulnInfo } from '../public/js/vulns.js';

const plural = (n, a, b, c) => {
  const m = Math.abs(n) % 100, k = m % 10;
  return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c;
};
const list = (xs) => (xs.length <= 1 ? xs[0] || '' : xs.slice(0, -1).join(', ') + ' и ' + xs[xs.length - 1]);
const money = (n) => Number(n || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ₽';
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const km = (m) => (m < 1000 ? `в ${Math.round(m / 50) * 50 || 50} метрах` : `в ${(m / 1000).toFixed(1).replace('.', ',')} км`);

// кому я делаю сайты: «для барбершопов в Казани»
const FOR_WHOM = { barber: 'барбершопов', nails: 'студий маникюра', beauty: 'салонов красоты', cafe: 'кафе и ресторанов', bakery: 'пекарен', yoga: 'студий йоги', fitness: 'фитнес-клубов', auto: 'автосервисов', generic: 'местного бизнеса' };
const SEEK = { barber: 'барбершоп рядом', nails: 'маникюр рядом', beauty: 'салон красоты рядом', cafe: 'кафе рядом', bakery: 'пекарню рядом', yoga: 'йогу рядом', fitness: 'фитнес рядом', auto: 'автосервис рядом' };
const DAYS = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];

const KIND_NOTE = { sec: 'уязвимость', err: 'ошибка' };

/**
 * lead — заведение (с rivals, как для сообщения), s — настройки, link — опубликованное демо.
 * Возвращает { goal, facts[], sections[{ id, title, say[], tips[] }], objections[{ q, a }], text }
 */
export function callScript(lead = {}, s = {}, link = '') {
  const food = lead.group === 'food';
  const name = `«${lead.name || 'заведение'}»`;
  const me = s.senderName ? `Меня зовут ${s.senderName}` : 'Меня зовут …';
  const forWhom = PLACE_WHOM[siteKind(lead)] || FOR_WHOM[lead.kind] || FOR_WHOM.generic;
  const city = lead.city ? ` в городе ${lead.city}` : '';
  const proof = proofOf(lead);
  const ps = problemsOf(lead);
  const main = ps[0];
  const extra = ps.filter((p) => p !== main && (p.kind === 'sec' || p.kind === 'err')).slice(0, 2);
  const rv = (lead.rivals || []).slice(0, 2);
  const demo = !!(link || lead.demo?.slug);
  const inside = demoInside(lead);
  const price = Number(lead.deal?.price) || Number(s.priceFrom) || 0;
  const days = lead.deal?.days ?? s.devDays ?? 7;
  const prepay = lead.deal?.prepay ?? s.prepayPercent ?? 50;
  const sup = Number(s.priceSupport) || 0;
  const via = lead.booking?.via === 'YCLIENTS' || lead.booking?.via === 'DIKIDI' ? lead.booking.via : '';
  const ownSite = lead.presence === 'site_bad' || lead.presence === 'site_ok';
  const host = hostOf(lead.contacts?.website || '');
  const when = DAYS[new Date(Date.now() + 2 * 864e5).getDay()];
  const msgr = lead.contacts?.whatsapp ? 'в WhatsApp' : lead.contacts?.telegram ? 'в Telegram' : 'в WhatsApp или Telegram';

  // ── шпаргалка перед звонком ──
  const facts = [];
  const phones = (lead.contacts?.phones || []).map(fmtPhone).filter(Boolean);
  if (phones.length) facts.push({ k: 'Телефон', v: phones.join(', '), tel: lead.contacts.phones[0] });
  if (lead.hours) facts.push({ k: 'Часы', v: lead.hours });
  if (lead.rating) facts.push({ k: 'Рейтинг', v: `${String(lead.rating).replace('.', ',')}, ${lead.reviews || 0} ${plural(lead.reviews || 0, 'отзыв', 'отзыва', 'отзывов')}` });
  facts.push({ k: 'Сайт', v: lead.presence === 'site_dead' ? `${host || 'есть'}, не открывается` : ownSite ? `${host}${lead.site?.score != null ? `, плохих признаков ${lead.site.score} из 100` : ''}` : 'нет' });
  if (lead.booking) facts.push({ k: 'Запись', v: via ? `через ${via}` : 'в карточке на картах' });
  if (ps.length) {
    const top = ps.slice(0, 5).map((p) => ({ t: (KIND_NOTE[p.kind] ? `${cap(KIND_NOTE[p.kind])}: ` : '') + p.what, kind: p.kind || '' }));
    facts.push({ k: 'Проблемы', v: top.map((x) => x.t).join('; '), items: top });
  }
  if (rv.length) facts.push({ k: 'Конкуренты с сайтом', v: rv.map((r) => `${r.name}${r.dist ? ` (${r.dist < 1000 ? Math.round(r.dist / 10) * 10 + ' м' : (r.dist / 1000).toFixed(1).replace('.', ',') + ' км'})` : ''}`).join(', ') });
  facts.push({ k: 'Демо', v: link ? link : demo ? 'собрано, ещё не опубликовано' : 'ещё нет: лучше сделать до звонка' });

  const sections = [];
  const sec = (id, title, say, tips = []) => sections.push({ id, title, say: say.filter(Boolean), tips: tips.filter(Boolean) });

  sec('start', 'Начало', [
    `Здравствуйте! ${me}, я делаю сайты для ${forWhom}${city}.`,
    'Подскажите, я могу поговорить с владельцем или с тем, кто у вас отвечает за рекламу?',
  ], [
    'Если ответил администратор: «Подскажите, как зовут владельца и когда ему удобнее позвонить?» Или: «Могу скинуть пример в WhatsApp, а вы ему передадите?»',
    food ? 'Не звоните в обед и вечером: с 15 до 17 спокойнее всего.' : 'Лучше звонить в будни с 11 до 13 или с 15 до 17, не в час пик.',
  ]);

  sec('why', 'Зачем звоню', [
    `Я звоню по делу, займу буквально минуту. Посмотрел ${name} на картах${proof ? `: у вас ${proof}, видно, что работаете хорошо` : ''}.`,
    'Вам удобно сейчас минуту поговорить?',
  ], ['Если неудобно: «Когда лучше перезвонить?» Запишите время в заметки и перезвоните ровно тогда.']);

  if (main) {
    const say = [
      `Заметил одну вещь: ${main.what}. Из-за этого ${main.then}.`,
      ...extra.map((p, i) => { const v = vulnInfo({ t: String(p.key || '').replace(/^site:/, '') }); return `${i ? 'И ещё' : 'И ещё я проверил ваш сайт'}: ${v ? v.say.replace(/^\S/, (c) => c.toLowerCase()) : `${p.what}. ${cap(p.then)}.`}`; }),
      'Вы об этом знали?',
    ];
    const tips = ['Дайте ответить. Если «знаем, руки не доходят», это хороший знак: значит, проблема для них реальная.'];
    if (extra.some((p) => p.kind === 'sec') || main.kind === 'sec') tips.push('Про уязвимости говорите спокойно, без запугивания: «это не страшилка, просто такие сайты чаще ломают боты».');
    sec('problem', 'Проблема', say, tips);
  }

  if (rv.length) {
    const names = rv.map((r) => `«${r.name}»${r.dist ? ` ${km(r.dist)} от вас` : ''}`);
    sec('rivals', 'Конкуренты', [
      `Для сравнения: у ${list(names)} уже есть ${rv.length > 1 ? 'сайты' : 'сайт'}. Когда человек ищет «${SEEK[lead.kind] || 'рядом'}» в Яндексе, он сначала видит ${rv.length > 1 ? 'их' : 'его'}, а до карточки на картах доходит не всегда.`,
    ], ['Это довод, а не упрёк. Не ругайте конкурентов и не говорите, что они лучше.']);
  }

  const fixLine = main?.fix ? `${main.fix}` : '';
  sec('offer', 'Что предлагаю', demo
    ? [
        `Я уже сделал для вас демо-сайт${fixLine ? `, где это решено: ${fixLine}` : ''}. Там ${inside}.`,
        'Вам ничего делать не нужно, просто посмотреть с телефона. Это минута.',
      ]
    : [
        `Я могу бесплатно собрать пример сайта прямо на ваших данных с карт: ${inside}${fixLine ? `, и ${fixLine}` : ''}.`,
        'Вам ничего делать не нужно, просто посмотреть, когда будет готово.',
      ], [
    `Если спросят про условия: запуск за ${days} ${plural(days, 'день', 'дня', 'дней')}${price ? `, стоимость от ${money(price)}` : ''}${prepay > 0 && prepay < 100 ? `, ${prepay}% до начала, остальное после запуска` : ''}${sup ? `, поддержка ${money(sup)} в месяц по желанию` : ''}.`,
    demo ? '' : 'Демо лучше сделать до звонка: с готовым примером соглашаются чаще.',
  ]);

  sec('close', 'Закрыть звонок', [
    `Куда вам удобнее скинуть: ${msgr} на этот номер или ${lead.contacts?.whatsapp ? 'в Telegram' : 'на другой'}?`,
    `Отлично, отправлю в течение десяти минут. Посмотрите, а я наберу вам ${when}, хорошо? Скажете, что понравилось, а что поправить.`,
  ], [
    'Сразу после звонка: вкладка «Сообщение», ответ «Давайте, скидывайте», и отправьте ссылку или скрин.',
    'Запишите в заметки, с кем говорили и когда перезвонить.',
  ]);

  // ── возражения вслух ──
  const O = [];
  const o = (q, a) => O.push({ q, a });
  o('Нам не нужен сайт', `Понимаю, пока клиенты идут, сайт кажется лишним. Но он не вместо карт: часть людей ищет «${SEEK[lead.kind] || 'рядом'}» в обычном Яндексе, и сейчас они уходят к соседям с сайтами${rv[0] ? `, например в «${rv[0].name}»` : ''}. ${demo ? 'Демо уже готово, давайте я просто скину, посмотрите за минуту. Не понравится, больше не побеспокою.' : 'Давайте я бесплатно сделаю пример, посмотрите и решите сами.'}`);
  o('Все и так приходят с карт', `Карты оставляем, это правда хороший источник. Сайт добавляет ${food ? 'заказ' : 'запись'} даже ночью, когда никто не берёт трубку, а ссылку на него поставим прямо в карточку на картах.`);
  if (ownSite) o('У нас уже есть сайт', `Да, я его смотрел${host ? `, ${host}` : ''}, поэтому и звоню${main ? `: ${main.what}` : ''}. Менять всё не обязательно, просто посмотрите, как может выглядеть на телефоне.`);
  o(via ? `У нас ${via}, нас всё устраивает` : 'У нас уже есть запись', `${via || 'Запись'} оставляем, менять ничего не нужно. Я встрою её в сайт с ценами, работами и отзывами, а записи будут приходить туда же, куда и сейчас.`);
  o('Дорого / сколько стоит?', `${price ? `Сайт с ценами и записью от ${money(price)}.` : 'Зависит от того, что нужно.'} Можно начать с одной страницы: цены, фото, запись, остальное потом.${prepay > 0 && prepay < 100 ? ` Оплата частями: ${prepay}% вперёд, остальное после запуска.` : ''} Но сначала посмотрите демо: не понравится, платить не за что.`);
  o('Хватает Instagram / ВКонтакте', 'Соцсети оставляем, они работают. Но Instagram у многих без VPN не открывается, а сайт находят в поиске без всякого VPN. Ссылку поставим в шапку профиля.');
  o('Пришлите на почту / мы подумаем', `Конечно. Скину ${msgr}, там быстрее посмотреть с телефона. А я наберу ${when}, чтобы вопрос не потерялся, хорошо?`);
  o('Нет времени', `Понимаю, поэтому почти всё делаю сам. От вас минут десять: посмотреть пример и сказать, что поправить. Скинуть ${msgr}?`);
  o('Откуда у вас номер?', 'Номер из вашей карточки на Яндекс Картах, он там открыт для клиентов. Я звоню один раз: если неинтересно, больше не побеспокою.');
  o('Это развод? Вы кто вообще?', `Понимаю осторожность. ${s.senderName ? `Я ${s.senderName}, ` : 'Я '}частный разработчик, работаю по договору. Денег вперёд не прошу: сначала посмотрите готовое демо, понравится, тогда обсудим.`);
  o('Нам уже делают сайт', 'Отлично. Тогда просто сравните с моим демо, оно уже готово и бесплатно. Может, пригодятся идеи.');

  const text = [
    `Скрипт звонка: ${lead.name}`,
    '',
    'Цель: получить разрешение скинуть демо и договориться, когда перезвонить. Не продавать по телефону.',
    '',
    ...facts.map((f) => `${f.k}: ${f.v}`),
    '',
    ...sections.flatMap((x) => [`— ${x.title} —`, ...x.say, ...x.tips.map((t) => `(${t})`), '']),
    '— Возражения —',
    ...O.flatMap((x) => [`«${x.q}»`, x.a, '']),
  ].join('\n').trim();

  return { goal: 'Получить разрешение скинуть демо и договориться, когда перезвонить. Не продавать по телефону.', facts, sections, objections: O, text };
}
