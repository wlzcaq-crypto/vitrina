// Экраны бота, которые раньше умела только программа: демо, ответ клиенту, счёт и договор, заказы, статистика,
// реквизиты, цены и данные заведений. Один и тот же код работает в двух местах:
// в программе (lib/tgbot.js) и в боте на Vercel, когда компьютер выключен (lib/cloud/edge.js).
//
// D (что даёт место работы): items() строки списка бота; lead(id), leads(ids) полные карточки; settings() настройки вместе
// с ключом нейросети; op(id, ops) и set(ops) записать правку → { skipped }; publish(lead, config) → { url };
// docs(id, [{ kind, part }]) собрать и прислать файлы; show, say, edit сообщения; ask(id, what, text) спросить текстом;
// tmp(key, value?) короткая память; lock(key), unlock(key); hasToken, note() приписка внизу.
import { hasAi, aiName, chat } from '../aiprov.js';
import { phoneHas } from '../../public/js/phone-find.js';
import { decorate, sanitizeContacts, emptyContacts } from '../analyze.js';
import { designOptions } from '../sitegen/autodesign.js';
import { priceLevel } from '../sitegen/content.js';
import { defaultSections } from '../sitegen/defaults.js';
import { templateFor } from '../sitegen/themes.js';
import { composeDemo } from '../demo-compose.js';
import { cleanDeal } from '../docspec.js';
import { draftMessages, draftWarnings, readDraft } from '../reply-prompt.js';
import { pricelistOf } from '../pricelist.js';
import { orderState, dealMoney, careInfo, orderTodos, stepMessage, careMessage } from '../../public/js/order-math.js';
import { compareVariants, byChannel, isTouched, isReplied, ENOUGH } from '../../public/js/reply-stats.js';
import { bankProblems, transferProblem, cleanPay, showValue, BANKS } from '../../public/js/pay.js';
import { getPath } from './ops.js';

const DAY = 864e5, PAGE = 8;
const B = (text, data) => ({ text, callback_data: data });
const U = (text, url) => ({ text, url });
const HOME = [B('🏠 Меню', 'm')];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => { const a = Array.from(String(s ?? '')); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
const rub = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ₽`;
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; };
const date = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const parseSum = (t) => { const n = Number(String(t).replace(/[\s\u00a0₽]|руб\.?|р\.?$/gi, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= 1e8 ? Math.round(n) : null; };

/** Эти кнопки показывает cloudBot. */
export const isCloud = (data) => /^c[daose](:|$)/.test(String(data || ''));

/** Текст ошибки без ключей: сервисы иногда повторяют присланный ключ в ответе. */
export function safeError(e, s = {}) {
  let t = String(e?.message || e || 'ошибка');
  for (const [k, v] of Object.entries(s)) if (/Key$|Token$|Secret$/.test(k) && typeof v === 'string' && v.length > 5) t = t.split(v).join('•••');
  return cut(t.replace(/\b(?:sk-|AIza|Bearer\s+)[\w*.-]{4,}/gi, '•••').replace(/\s+/g, ' '), 220);
}

// ───────── что можно поменять ─────────
const bool = (p, label, def = false) => ({ p, label, t: 'bool', def });
const num = (p, label, min, max, unit = '') => ({ p, label, t: 'num', min, max, unit });
const money = (p, label) => num(p, label, 0, 1e7, '₽');
const text = (p, label, max = 160, hint = '') => ({ p, label, t: 'text', max, hint });
const GROUPS = [
  { name: '👤 Обо мне', note: 'Подставляется в сообщения, счета и договоры.', f: [text('senderName', 'Имя', 80), text('senderContact', 'Контакт', 120, 'телефон или ник'), text('caseWork', 'Мой опыт', 400), text('caseUrl', 'Ссылка на мою работу', 200)] },
  { name: '🧾 Реквизиты', note: 'Для счёта и договора.', pay: true, f: [
    text('bizName', 'ФИО или название', 200), text('bizInn', 'ИНН', 12), { p: 'bizStatus', label: 'Статус', t: 'pick', of: ['Самозанятый', 'ИП', 'ООО'] }, text('bizCity', 'Город договора', 60),
    text('pay.bank.recipient', 'Получатель'), text('pay.bank.account', 'Номер счёта', 30), text('pay.bank.bank', 'Банк'), text('pay.bank.bik', 'БИК', 12), text('pay.bank.corr', 'Корр. счёт', 30), text('bizBank', 'Ещё об оплате', 600)] },
  { name: '💰 Цены и сроки', prices: true, f: [money('priceFrom', 'Сайт от'), money('priceSupport', 'Поддержка в месяц'), num('prepayPercent', 'Предоплата', 0, 100, '%'), num('devDays', 'Срок', 1, 120, 'раб. дн.')] },
  { name: '✉️ Сообщения', f: [bool('linkFirst', 'Ссылка сразу'), bool('shortMsg', 'Коротко'), num('followupDays', 'Повтор через', 1, 30, 'дн.'), num('followupMax', 'Повторов не больше', 0, 5)] },
  { name: '🎨 Демо-сайты', f: [bool('showRibbon', 'Плашка «это демо»', true), bool('wantButton', 'Кнопка «Хочу такой сайт»', true), bool('autoPublish', 'Публиковать сразу', true), bool('demoExpire', 'Снимать, если клиент молчит', true), num('demoExpireDays', 'Снимать через', 1, 60, 'дн.')] },
  { name: '🔔 Уведомления', f: [bool('tgNotify.opens', 'Открыли демо', true), bool('tgNotify.inquiries', 'Заявка с сайта', true), bool('tgNotify.replies', 'Клиент ответил', true), bool('tgNotify.digest', 'Утренняя сводка', true), bool('tgNotify.search', 'Поиск закончен', true), bool('tgNotify.captcha', 'Картам нужна проверка', true), bool('tgNotify.care', 'Обслуживание', true), bool('tgNotify.guard', 'Риск для аккаунта', true), bool('tgNotify.update', 'Новая версия', true), num('tgDigestHour', 'Час сводки', 0, 23, 'ч')] },
  { name: '🔍 Поиск', f: [text('defaultCity', 'Город', 60), { ...num('minRating', 'Рейтинг от', 0, 5), frac: true }, num('minReviews', 'Отзывов от', 0, 500)] },
];
const LEAD_F = [
  text('name', 'Название', 80), text('city', 'Город', 40), text('address', 'Адрес', 200), text('hours', 'Часы работы', 200), text('description', 'Описание', 1000),
  { ...text('contacts.phones', 'Телефоны', 200, 'несколько можно через запятую'), list: true }, text('contacts.telegram', 'Telegram', 100), text('contacts.whatsapp', 'WhatsApp', 40), text('contacts.vk', 'ВКонтакте', 120), text('contacts.max', 'MAX', 120), text('contacts.email', 'Почта', 120), text('contacts.instagram', 'Instagram', 120), text('contacts.website', 'Сайт', 200),
  money('deal.price', 'Цена сайта'), num('deal.prepay', 'Предоплата', 0, 100, '%'), num('deal.days', 'Срок', 1, 120, 'раб. дн.'), money('deal.support', 'Обслуживание в месяц'),
  text('deal.client.name', 'ФИО или название', 200), text('deal.client.inn', 'ИНН', 20), text('deal.client.ogrn', 'ОГРН', 20), text('deal.client.person', 'Кто подписывает', 200), text('deal.client.basis', 'На основании чего', 200), text('deal.client.address', 'Адрес', 300), text('deal.client.email', 'Почта', 120), text('deal.client.phone', 'Телефон', 60),
];
const LEAD_TABS = { c: ['Карточка и контакты', 0, 13], d: ['Условия сделки', 13, 17], k: ['Реквизиты клиента', 17, 25] };
// чего не хватает, чтобы документ было не стыдно отправить
const needMine = (s) => [!s.bizName && !s.senderName && 'ваше имя', !s.bizInn && 'ваш ИНН', !cleanPay(s.pay).transfers.length && !cleanPay(s.pay).bank.account && !s.bizBank && 'как вам платить'].filter(Boolean);

export function cloudBot(D) {
  const foot = () => (D.note() ? '\n\n' + D.note() : '');
  const gone = () => D.show('Этого заведения уже нет в базе.', [HOME]);
  const back = (id) => [B('📇 Карточка', 'l:' + id), ...HOME];
  const byNew = (a, b) => (b.u || 0) - (a.u || 0);
  const demoOf = (l) => l.demo?.publishedUrl || '';

  /** Выбор заведения: список со страницами. cmd: 'cd' или 'ca'. */
  async function pick(cmd, page, title, list) {
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    page = Math.min(Math.max(0, Number(page) || 0), pages - 1);
    const kb = list.slice(page * PAGE, page * PAGE + PAGE).map((x) => [B(cut(x.n, 34) + (x.c ? ' · ' + cut(x.c, 14) : ''), `${cmd}:${x.i}`)]);
    const nav = [];
    if (page) nav.push(B('◀️', `${cmd}::${page - 1}`));
    if (page + 1 < pages) nav.push(B('▶️', `${cmd}::${page + 1}`));
    if (nav.length) kb.push(nav);
    kb.push([B('🔎 Найти по названию', `${cmd}::f`)], HOME);
    return D.show(title + (list.length ? '' : '\n\nПока никого нет, найдите заведение по названию.') + foot(), kb);
  }
  const findIn = async (q) => {
    const n = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е'), s = n(q).trim();
    return (await D.items()).filter((x) => n(x.n).includes(s) || phoneHas(q, x.q)).sort(byNew);
  };

  // ───────── демо ─────────
  function looks(l) {
    const d = decorate(l), lvl = priceLevel(l.goods, l.kind);
    const calm = designOptions(d, lvl, { limit: 12, mood: 'calm' }), bright = designOptions(d, lvl, { limit: 2, mood: 'bright' });
    // одна и та же палитра с другим шрифтом для выбора с телефона неотличима
    const seen = new Set(), uniq = calm.filter((o) => !seen.has(o.layout + o.palette) && seen.add(o.layout + o.palette));
    return [...uniq.slice(0, 4), ...bright].map((o) => ({ ...o, title: `${templateFor(o.layout).name} · ${o.paletteName}` }));
  }
  async function demoScreen(id) {
    const l = await D.lead(id);
    if (!l) return gone();
    if (l.demo?.heavy) return D.show(`🎨 <b>${esc(l.name)}</b>\n\nВ этом демо ваши собственные картинки, его обновляет только программа на компьютере.`, [[B('🕓 Обновить, когда включится', 'pb:' + id)], back(id)]);
    if (!D.hasToken) return D.show(`🎨 <b>${esc(l.name)}</b>\n\nБоту не хватает токена Vercel, чтобы выложить демо самому. Он попадёт сюда после «Проверить» в программе: Настройки → «Telegram и заявки».`, [[B('🕓 Сделать, когда включится компьютер', 'dm:' + id)], back(id)]);
    const has = !!l.demo?.config, cur = l.demo?.config?.theme || {};
    const lines = [`🎨 <b>Демо для «${esc(l.name)}»</b>`, ''];
    if (demoOf(l)) lines.push('Сейчас: ' + esc(demoOf(l)), '');
    lines.push(has ? 'Выберите другой вид, тексты останутся прежними. «Собрать заново» возьмёт свежие данные карточки и новые тексты.' : 'Выберите вид сайта. Через минуту пришлю готовую ссылку.');
    const kb = looks(l).map((o, i) => B((has && o.layout === cur.layout && o.palette === cur.palette ? '✓ ' : '') + o.title, `cd:${id}:${i}`));
    const rows = [[B(has ? '🔄 Собрать заново' : '✨ Подобрать самому', `cd:${id}:a`)]];
    for (let i = 0; i < kb.length; i += 2) rows.push(kb.slice(i, i + 2));
    rows.push(back(id));
    return D.show(lines.join('\n') + foot(), rows);
  }
  async function demoBuild(id, which) {
    const l = await D.lead(id);
    if (!l) return gone();
    if (l.demo?.heavy || !D.hasToken) return demoScreen(id);
    if (!(await D.lock('demo:' + id))) return 'Уже делаю это демо, подождите минуту';
    const s = await D.settings();
    const kb = [[B('🎨 Другой вид', 'cd:' + id)], back(id)];
    try {
      const look = which === 'a' ? null : looks(l)[Number(which)];
      const keep = look && l.demo?.config;
      await D.show(`⏳ <b>${esc(l.name)}</b>\n\n${keep ? 'Меняю вид и публикую' : hasAi(s) ? 'Нейросеть пишет тексты, потом публикую' : 'Собираю сайт и публикую'}. Обычно до минуты.`, []);
      const { config, aiError } = keep ? { config: structuredClone(l.demo.config), aiError: null } : await composeDemo(l, s);
      if (look) {
        const { score, reason, paletteName, fontName, title, ...theme } = look;
        // фото первого экрана выбирал человек: при смене вида оно остаётся
        config.theme = { ...theme, ...(keep && config.theme?.heroImage ? { heroImage: config.theme.heroImage } : {}) };
        // блоки сайта, которые человек не трогал, берём от нового шаблона
        const old = l.demo?.config?.theme?.layout;
        if (keep && config.theme.layout !== old && JSON.stringify(config.sections) === JSON.stringify(defaultSections(old))) config.sections = defaultSections(config.theme.layout);
      }
      const r = await D.publish(l, config);
      const why = aiError ? `\n\n<i>Тексты взяты из шаблона, нейросеть не ответила: ${esc(safeError(aiError, s))}</i>` : '';
      await D.edit(`✅ <b>Демо готово: ${esc(l.name)}</b>\n${esc(r.url)}${why}`, [[U('🖥 Открыть', r.url + '#v-owner'), B('🔗 Скопировать', 'bu:' + id)], [B('✍️ Тексты и ответы', 'bm:' + id), B('🎨 Другой вид', 'cd:' + id)], back(id)]);
    } catch (e) {
      await D.edit(`⚠️ <b>${esc(l.name)}</b>\n\nДемо не получилось: ${esc(safeError(e, s))}`, [[B('🔄 Ещё раз', `cd:${id}:${which}`)], ...kb]);
    } finally {
      await D.unlock('demo:' + id);
    }
    return '';
  }

  // ───────── ответ клиенту ─────────
  const unanswered = (l) => l.reply?.text && (l.duty?.answeredAt || 0) < (l.reply.at || 0);
  async function replyScreen(id) {
    const l = await D.lead(id);
    if (!l) return gone();
    const s = await D.settings();
    if (!hasAi(s)) return D.show('🤖 Нейросеть боту пока недоступна.\n\nВыберите её и впишите ключ в программе: Настройки → «Нейросеть», потом «Проверить» в «Telegram и заявки». Сюда, в чат, ключ не присылайте.', [back(id)]);
    const paste = await D.tmp('paste');
    if (paste) { await D.tmp('paste', ''); return take(l, paste); }
    const kb = [];
    if (unanswered(l)) kb.push([B('✨ Ответить на последнее', `ca:${id}:g`)]);
    kb.push(back(id));
    return D.ask(id, 'reply', `🤖 <b>${esc(l.name)}</b>\n\nВставьте сюда ответ клиента, предложу, что написать.${unanswered(l) ? `\n\nПоследнее от клиента:\n<i>${esc(cut(l.reply.text, 500))}</i>` : ''}`, kb);
  }
  async function take(l, t) {
    const r = await D.op(l.id, [{ k: 'reply', text: cut(t, 3000) }]);
    if (r.error) return D.say('⚠️ ' + esc(r.error), [back(l.id)]);
    return writeReply(l.id, {});
  }
  async function writeReply(id, { hint = '', again = false } = {}) {
    const l = await D.lead(id);
    if (!l) return gone();
    if (!l.reply?.text) return replyScreen(id);
    if (!(await D.lock('ai:' + id))) return 'Уже пишу ответ';
    const s = await D.settings();
    const last = [...(l.chat?.items || [])].reverse().find((x) => x.side === 'in')?.text || l.reply.text;
    try {
      await D.say(`🤖 Пишу ответ для «${esc(l.name)}»…`, []);
      const prev = again ? (await D.tmp('draft:' + id)) || '' : '';
      let timer;
      const raw = await Promise.race([
        chat(s, draftMessages(l, s, { decorate, hint, previous: hint ? '' : prev }), { json: true, temperature: again ? 0.8 : 0.4, max: 2048 }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('нейросеть не ответила за полторы минуты')), 90e3); }),
      ]).finally(() => clearTimeout(timer));
      const { text: t, note } = readDraft(raw);
      const lines = [`🤖 <b>${esc(l.name)}</b>`, `Клиент: <i>${esc(cut(last, 400))}</i>`, ''];
      if (t) lines.push('Нажмите на текст, чтобы скопировать:', `<code>${esc(cut(t, 2500))}</code>`);
      else lines.push('Отвечать тут не на что.');
      const warn = [...(t ? draftWarnings(t, l, s, hint) : []), note].filter(Boolean);
      if (warn.length) lines.push('', ...warn.map((x) => '⚠️ ' + esc(x)));
      await D.tmp('draft:' + id, t);
      const c = l.contacts || {}, q = '?text=' + encodeURIComponent(t), ways = [];
      const wa = String(c.whatsapp || '').replace(/\D/g, ''), tg = String(c.telegram || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
      const link = (base) => (base.length + q.length < 2000 && t ? base + q : base);
      if (wa) ways.push(U('💬 WhatsApp', link('https://wa.me/' + wa)));
      if (tg) ways.push(U('✈️ Telegram', /^\+?\d{10,}$/.test(tg) ? 'https://t.me/+' + tg.replace(/\D/g, '') : link('https://t.me/' + tg)));
      const own = t && D.sendButton?.(id, t, { warn });
      await D.edit(lines.join('\n'), [...(own ? [[own]] : []), ...(ways.length ? [ways] : []), ...(t ? [[B('✅ Отправил', `ca:${id}:s`)]] : []), [B('🔄 Другой вариант', `ca:${id}:n`), B('✏️ Пожелание', `ca:${id}:h`)], [B('➕ Клиент написал ещё', 'ca:' + id)], back(id)]);
    } catch (e) {
      await D.edit(`⚠️ <b>${esc(l.name)}</b>\n\nОтвет не получился: ${esc(safeError(e, s))}\n\nТекст клиента сохранён в карточке.`, [[B('🔄 Ещё раз', `ca:${id}:g`)], back(id)]);
    } finally {
      await D.unlock('ai:' + id);
    }
    return '';
  }

  // ───────── заказы ─────────
  const orderIds = async () => (await D.items()).filter((x) => x.or || x.s === 'deal' || x.s === 'replied').sort(byNew).slice(0, 60);
  async function ordersScreen() {
    const s = await D.settings(), rows = [], maybe = [];
    for (const l of await D.leads((await orderIds()).map((x) => x.i))) {
      const st = orderState(l, s), todo = orderTodos(l, s)[0];
      if ((st && !st.done) || careInfo(l.deal)) rows.push({ l, todo, at: todo ? (todo.urgent ? 0 : todo.at) : Infinity, st });
      else if (!st && ['replied', 'deal'].includes(l.status)) maybe.push(l);
    }
    rows.sort((a, b) => a.at - b.at);
    const lines = ['📦 <b>Заказы</b>'];
    for (const r of rows.slice(0, 12)) lines.push('', `${r.todo?.urgent ? '🔴' : '▫️'} <b>${esc(cut(r.l.name, 50))}</b>\n${esc(r.todo?.text || (r.st && !r.st.done ? r.st.todo : 'Всё по плану'))}`);
    if (!rows.length) lines.push('', 'Начатых заказов нет. Клиент согласился? Выберите его ниже, соберу договор и счёт.');
    const kb = rows.slice(0, 12).map((r) => [B('📦 ' + cut(r.l.name, 40), 'co:' + r.l.id)]);
    if (maybe.length) { lines.push('', 'Ответили, заказ не начат:'); for (const l of maybe.slice(0, 8)) kb.push([B('▶️ ' + cut(l.name, 40), 'co:' + l.id)]); }
    return D.show(lines.join('\n') + foot(), [...kb, HOME]);
  }
  async function orderScreen(id) {
    const l = await D.lead(id);
    if (!l) return gone();
    const s = await D.settings(), d = cleanDeal(l.deal || {}, l.deal, s), st = orderState({ ...l, deal: d }, s), m = dealMoney(d, s), care = careInfo(d);
    const lines = [`📦 <b>${esc(l.name)}</b>`, '', `Цена <b>${rub(m.price)}</b>, предоплата ${m.pct}%${m.paid ? `, получено <b>${rub(m.paid)}</b>` : ''}${m.paid && m.left ? `, осталось ${rub(m.left)}` : ''}`];
    if (d.contractNo) lines.push(`Договор № ${d.contractNo}`);
    if (d.invoices.length) lines.push('Счета: ' + d.invoices.slice(-4).map((x) => `№ ${x.no} на ${rub(x.amount)}`).join(', '));
    const kb = [];
    if (st) {
      lines.push('', ...st.steps.map((x) => `${x.done ? '✅' : x === st.current ? '👉' : '▫️'} ${esc(x.name)}${x.done ? ', ' + date(x.at) : x.sum ? ' · ' + rub(x.sum) : ''}`), '', st.done ? 'Заказ закрыт 🎉' : `<b>Сейчас:</b> ${esc(st.todo)}`);
      if (st.deadline && !st.done) lines.push('Срок сдачи: ' + date(st.deadline));
      if (st.current?.key) kb.push([B('✅ ' + st.current.act, `co:${id}:k:${st.current.key}`)]);
      if (st.current) kb.push([B('✉️ Что написать клиенту', `co:${id}:t`)]);
    } else {
      lines.push('', 'Заказ ещё не начат.');
      kb.push([B('▶️ Клиент согласен: договор и счёт', `co:${id}:b`)]);
    }
    if (care) lines.push('', `🛠 Обслуживание ${rub(care.rate)} в месяц, оплата ${date(care.next)}`);
    kb.push([B('📄 Документы', `co:${id}:d`), B('💳 Пришла оплата', `co:${id}:p`)]);
    const row = [B('💰 Условия', `ce:l:${id}:d`), B('🧾 Реквизиты клиента', `ce:l:${id}:k`)];
    kb.push(row);
    if (st) kb.push([B(`📋 Материалы${st.waiting.length ? ' · ждём ' + st.waiting.length : ''}`, `co:${id}:m`), ...(st.steps.some((x) => x.key && d.order[x.key]) ? [B('↩️ Снять отметку', `co:${id}:u`)] : [])]);
    kb.push([B(care ? '🛠 Снять с обслуживания' : '🛠 На обслуживание', `co:${id}:c`), ...(care ? [B('✉️ Про оплату', `co:${id}:tc`)] : [])]);
    kb.push([B('⬅️ Заказы', 'co'), B('📇 Карточка', 'l:' + id)]);
    return D.show(lines.join('\n') + foot(), kb);
  }
  const said = async (r, ok = '') => (r.error || r.skipped?.length ? r.error || cut('Не вышло: ' + r.skipped[0].why, 180) : ok);
  async function docsScreen(id) {
    const l = await D.lead(id);
    if (!l) return gone();
    const s = await D.settings(), m = dealMoney(cleanDeal(l.deal || {}, l.deal, s), s), miss = needMine(s);
    const inv = [];
    if (m.pct > 0 && m.pct < 100) inv.push(B('Счёт: предоплата ' + rub(m.prepay), `co:${id}:d:p`), B('Счёт: остаток ' + rub(m.price - m.prepay), `co:${id}:d:f`));
    inv.push(B('Счёт: вся сумма', `co:${id}:d:a`), B('Счёт: обслуживание', `co:${id}:d:s`));
    const kb = [[B('📦 Всё сразу: договор, счёт, список', `co:${id}:d:o`)], [B('📄 Договор', `co:${id}:d:c`), B('📋 Что прислать', `co:${id}:d:m`)]];
    for (let i = 0; i < inv.length; i += 2) kb.push(inv.slice(i, i + 2));
    if (miss.length) kb.push([B('🧾 Мои реквизиты', 'ce:g:1')]);
    kb.push([B('⬅️ Заказ', 'co:' + id), ...HOME]);
    return D.show(`📄 <b>Документы: ${esc(l.name)}</b>\n\nЦена ${rub(m.price)}. Пришлю файлами прямо сюда.${miss.length ? `\n\n⚠️ Не заполнено: ${miss.join(', ')}. В документе будет пропуск.` : ''}${foot()}`, kb);
  }
  const DOCS = { c: [{ kind: 'contract' }], m: [{ kind: 'materials' }], p: [{ kind: 'invoice', part: 'prepay' }], f: [{ kind: 'invoice', part: 'final' }], a: [{ kind: 'invoice', part: 'full' }], s: [{ kind: 'invoice', part: 'support' }], o: [{ kind: 'contract' }, { kind: 'invoice' }, { kind: 'materials' }] };
  async function makeDocs(id, what) {
    const l = await D.lead(id), list = DOCS[what];
    if (!l) return gone();
    if (!list) return docsScreen(id);
    if (!(await D.lock('doc:' + id))) return 'Документы уже собираются';
    const s = await D.settings();
    try {
      await D.show(`⏳ Собираю документы: ${esc(l.name)}…`, []);
      if ((what === 'o' || what === 'm') && !l.deal?.order?.startedAt) await D.op(id, [{ k: 'order' }]);
      const r = await D.docs(id, list.map((x) => ({ ...x, reuse: true })));
      await D.edit(`✅ <b>${esc(l.name)}</b>\n${esc(r.names.join('\n'))}${r.pdf ? '' : '\n\n<i>PDF не получился, прислал страницами: откройте файл и сохраните в PDF.</i>'}`, [[B('✉️ Что написать клиенту', `co:${id}:t`)], [B('⬅️ Заказ', 'co:' + id), ...HOME]]);
    } catch (e) {
      await D.edit(`⚠️ <b>${esc(l.name)}</b>\n\nДокументы не получились: ${esc(safeError(e, s))}`, [[B('🔄 Ещё раз', `co:${id}:d:${what}`)], [B('⬅️ Заказ', 'co:' + id)]]);
    } finally {
      await D.unlock('doc:' + id);
    }
    return '';
  }
  async function payScreen(id) {
    const l = await D.lead(id);
    if (!l) return gone();
    const s = await D.settings(), d = cleanDeal(l.deal || {}, l.deal, s), m = dealMoney(d, s), sup = d.support || Number(s.priceSupport) || 0, kb = [];
    if (m.paid < m.prepay && m.pct < 100) kb.push([B('Предоплата ' + rub(m.prepay - m.paid), `co:${id}:p:prepay:${m.prepay - m.paid}`)]);
    if (m.left) kb.push([B((m.paid ? 'Остаток ' : 'Вся сумма ') + rub(m.left), `co:${id}:p:${m.paid ? 'final' : 'full'}:${m.left}`)]);
    if (sup) kb.push([B('Обслуживание ' + rub(sup), `co:${id}:p:support:${sup}`)]);
    kb.push([B('✏️ Другая сумма', `co:${id}:p:x`)]);
    const last = d.payments.at(-1);
    if (last) kb.push([B(`↩️ Убрать последнюю: ${rub(last.amount)}`, `co:${id}:px:${cut(last.id, 20)}`)]);
    kb.push([B('⬅️ Заказ', 'co:' + id)]);
    return D.show(`💳 <b>${esc(l.name)}</b>\n\nСколько пришло? Получено ${rub(m.paid)} из ${rub(m.price)}.${foot()}`, kb);
  }
  async function itemsScreen(id) {
    const l = await D.lead(id), items = l?.deal?.order?.items;
    if (!items) return orderScreen(id);
    return D.show(`📋 <b>Материалы: ${esc(l.name)}</b>\n\nНажмите на то, что клиент прислал. Ещё раз: не нужно, и снова: ждём.${foot()}`, [...items.map((x) => [B(({ got: '✅ ', skip: '➖ ' })[x.state] ? ({ got: '✅ ', skip: '➖ ' })[x.state] + cut(x.label, 44) : '▫️ ' + cut(x.label, 44), `co:${id}:i:${x.id}`)]), [B('⬅️ Заказ', 'co:' + id)]]);
  }
  async function order(id, act, a, b) {
    if (!act) return orderScreen(id);
    const l = await D.lead(id);
    if (!l) return gone();
    const s = await D.settings();
    let r = null, ok = '';
    switch (act) {
      case 'b': {
        r = await D.op(id, [{ k: 'order' }]);
        if (!r.error) return makeDocs(id, 'o');
        break;
      }
      case 'k': r = await D.op(id, [{ k: 'step', key: a, on: 1 }]); ok = 'Отметил'; break;
      case 'u': {
        const done = orderState(l, s)?.steps.filter((x) => x.key && l.deal.order[x.key]).at(-1);
        if (done) { r = await D.op(id, [{ k: 'step', key: done.key, on: 0 }]); ok = 'Снял: ' + done.name; }
        break;
      }
      case 'm': return itemsScreen(id);
      case 'i': {
        const x = (l.deal?.order?.items || []).find((y) => y.id === a);
        if (x) await D.op(id, [{ k: 'item', id: a, state: { '': 'got', got: 'skip', skip: '' }[x.state || ''] }]);
        return itemsScreen(id);
      }
      case 'c': {
        const on = !careInfo(l.deal);
        const sup = Number(l.deal?.support) || 0;
        r = await D.op(id, [...(on && !sup && s.priceSupport ? [{ k: 'set', p: 'deal.support', was: l.deal?.support, v: Number(s.priceSupport) }] : []), { k: 'care', on }]);
        ok = on ? 'Поставил на обслуживание' : 'Снял с обслуживания';
        break;
      }
      case 't': case 'tc': {
        const t = act === 'tc' ? careMessage(l, s) : stepMessage(l, s, l.deal?.care?.url || '');
        return D.say(t ? `✉️ <b>${esc(l.name)}</b>\nНажмите на текст, чтобы скопировать:\n\n<code>${esc(t)}</code>` : 'Сейчас клиенту писать нечего.', [[B('⬅️ Заказ', 'co:' + id)]]);
      }
      case 'd': return a ? makeDocs(id, a) : docsScreen(id);
      case 'p': {
        if (!a) return payScreen(id);
        if (a === 'x') return D.ask(id, 'pay', `💳 Напишите, сколько пришло от «${esc(l.name)}», в рублях.`);
        // двойное нажатие: та же сумма только что записана
        const twin = (l.deal?.payments || []).some((p) => p.kind === a && p.amount === Number(b) && Date.now() - p.at < 60e3);
        r = twin ? {} : await D.op(id, [{ k: 'pay', id: 'b' + Date.now().toString(36), amount: Number(b), kind: a }]);
        ok = 'Записал оплату ' + rub(b);
        break;
      }
      case 'px': {
        const full = (l.deal?.payments || []).find((p) => String(p.id).startsWith(a));
        r = full ? await D.op(id, [{ k: 'unpay', id: full.id }]) : null; ok = 'Убрал оплату';
        break;
      }
      default:
    }
    const toast = r ? await said(r, ok) : '';
    await orderScreen(id);
    return toast;
  }

  // ───────── статистика ─────────
  async function statsScreen() {
    const s = await D.settings(), all = await D.leads(null), now = Date.now();
    const sent = all.filter(isTouched), rep = sent.filter(isReplied), deals = all.filter((l) => l.status === 'deal');
    const pct = (a, b) => (b ? ` (${Math.round((a / b) * 100)}%)` : '');
    const pays = all.flatMap((l) => (l.deal?.payments || []).map((p) => ({ ...p, n: l.name })));
    const sum = (t) => pays.filter((p) => p.at >= t).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const wait = all.filter((l) => l.deal?.order?.startedAt && l.status !== 'rejected').reduce((a, l) => a + dealMoney(l.deal, s).left, 0);
    const mrr = all.reduce((a, l) => a + (careInfo(l.deal)?.rate || 0), 0), active = all.filter((l) => { const st = orderState(l, s); return st && !st.done && l.status !== 'rejected'; }).length;
    const week = all.flatMap((l) => l.touches || []).filter((t) => now - t.at < 7 * DAY).length;
    const lines = ['📊 <b>Статистика</b>', '',
      `В базе <b>${all.length}</b>, новых за неделю ${all.filter((l) => now - (l.createdAt || 0) < 7 * DAY).length}`,
      `📨 Написали: <b>${sent.length}</b> ${plural(sent.length, 'заведению', 'заведениям', 'заведениям')}, за неделю сообщений ${week}`,
      `💬 Ответили: <b>${rep.length}</b>${pct(rep.length, sent.length)}`,
      `👀 Открывали демо: <b>${all.filter((l) => (l.demo?.opens || 0) > 3 || l.demo?.clientOpenAt).length}</b>`,
      `🤝 Сделок: <b>${deals.length}</b>${pct(deals.length, sent.length)}`, '',
      `💰 Получено за месяц: <b>${rub(sum(m0.getTime()))}</b>, всего ${rub(sum(0))}`,
      ...(active ? [`📦 Заказов в работе: <b>${active}</b>, ждём ${rub(wait)}`] : []), ...(mrr ? [`🛠 Обслуживание: ${rub(mrr)} в месяц`] : [])];
    const row = (r) => `${esc(r.label)}: ${r.replied} из ${r.sent}${pct(r.replied, r.sent)}${r.won ? `, сделок ${r.won}` : ''}`;
    const ch = byChannel(sent).filter((r) => r.key), cmp = compareVariants(all);
    if (ch.length) lines.push('', '<b>Где отвечают</b>', ...ch.map(row));
    if (cmp.sent) lines.push('', '<b>Какой текст лучше</b>', ...cmp.rows.map(row), cmp.state === 'best' ? `Лучше всех: ${esc(cmp.rows.find((r) => r.key === cmp.best).label)}` : cmp.state === 'few' ? `<i>Мало данных: для честного сравнения нужно около ${ENOUGH} отправок на каждый текст.</i>` : '<i>Разница пока в пределах случайности.</i>');
    return D.show(lines.join('\n') + foot(), [[B('📦 Заказы', 'co'), B('🔄 Обновить', 'cs')], HOME]);
  }

  // ───────── настройки и данные ─────────
  const val = (o, f) => { const v = getPath(o, f.p); return v === undefined || v === null ? (f.t === 'bool' ? f.def : '') : v; };
  const shown = (f, v) => (f.t === 'bool' ? (v ? '✅' : '▫️') : Array.isArray(v) ? v.join(', ') : v === '' ? '—' : f.t === 'num' ? `${Number(v).toLocaleString('ru-RU')} ${f.unit}`.trim() : String(v));
  const fieldRows = (list, o, data) => {
    const rows = [];
    let row = [];
    for (const [f, i] of list) {
      row.push(B(f.t === 'bool' ? `${shown(f, val(o, f))} ${f.label}` : '✏️ ' + f.label, data(i)));
      if (row.length === 2) { rows.push(row); row = []; }
    }
    if (row.length) rows.push(row);
    return rows;
  };
  async function groupsScreen() {
    const kb = [];
    for (let i = 0; i < GROUPS.length; i += 2) kb.push(GROUPS.slice(i, i + 2).map((g, k) => B(g.name, 'ce:g:' + (i + k))));
    return D.show('⚙️ <b>Настройки и данные</b>\n\nЧто поменять? Данные заведения меняются в его карточке, кнопка «Изменить».\n\n<i>Ключи и токены меняются только в программе: из чата их видно в истории Telegram.</i>' + foot(), [...kb, HOME]);
  }
  async function groupScreen(gi, head = '') {
    const g = GROUPS[gi];
    if (!g) return groupsScreen();
    const s = await D.settings();
    const lines = [...(head ? [head, ''] : []), `<b>${g.name}</b>`, ...(g.note ? [g.note] : []), ''];
    for (const f of g.f) if (f.t !== 'bool') lines.push(`${esc(f.label)}: <b>${esc(cut(shown(f, val(s, f)), 200))}</b>`);
    const kb = fieldRows(g.f.map((f, i) => [f, i]), s, (i) => `ce:f:${gi}:${i}`);
    if (g.pay) {
      const pay = cleanPay(s.pay), bad = Object.values(bankProblems(pay.bank));
      if (bad.length) lines.push('', ...bad.map((x) => '⚠️ ' + esc(x)));
      lines.push('', '<b>Переводы</b>', ...(pay.transfers.length ? pay.transfers.map((t) => `${t.type === 'card' ? '💳' : '📱'} ${esc(showValue(t))}${t.banks.length ? ' · ' + esc(t.banks.join(', ')) : ''}${t.name ? ' · ' + esc(t.name) : ''}${transferProblem(t) ? '\n⚠️ ' + esc(transferProblem(t)) : ''}`) : ['пока нет']));
      pay.transfers.forEach((t, i) => kb.push([B('🗑 ' + cut(showValue(t), 40), 'ce:td:' + i)]));
      kb.push([B('➕ Телефон или карта', 'ce:ta')]);
    }
    if (g.prices) kb.push([B('📋 Прайс', 'ce:pl')]);
    kb.push([B('⬅️ Настройки', 'ce'), ...HOME]);
    return D.show(lines.join('\n') + foot(), kb);
  }
  const PL = [['services', 'Сайты'], ['plans', 'Обслуживание'], ['edits', 'Правки'], ['extras', 'Дополнительно']];
  async function priceScreen(head = '') {
    const p = pricelistOf(await D.settings()), kb = [], lines = [...(head ? [head, ''] : []), '📋 <b>Прайс</b>\nНажмите на строку, чтобы поменять цену.'];
    for (const [k, name] of PL) {
      if (!p[k]?.length) continue;
      lines.push('', `<b>${name}</b>`, ...p[k].map((r) => `${esc(r.name)}: ${r.price ? `${r.from ? 'от ' : ''}${rub(r.price)}` : esc(r.unit || 'бесплатно')}`));
      p[k].forEach((r, i) => kb.push([B('✏️ ' + cut(r.name, 40), `ce:pr:${k}:${i}`)]));
    }
    return D.show(cut(lines.join('\n'), 3500) + foot(), [...kb.slice(0, 60), [B('⬅️ Назад', 'ce:g:2'), ...HOME]]);
  }
  async function leadScreen(id, tab = 'c', head = '') {
    const l = await D.lead(id);
    if (!l) return gone();
    const [name, from, to] = LEAD_TABS[tab] || LEAD_TABS.c, list = LEAD_F.map((f, i) => [f, i]).slice(from, to);
    // условия сделки показываем с учётом общих настроек: ровно то, что попадёт в договор
    const s = await D.settings(), o = tab === 'd' ? { deal: cleanDeal(l.deal || {}, l.deal, s) } : l;
    const lines = [...(head ? [head, ''] : []), `✏️ <b>${esc(l.name)}</b>\n${name}`, '', ...list.map(([f]) => `${esc(f.label)}: <b>${esc(cut(shown(f, val(o, f)), 200))}</b>`)];
    const kb = fieldRows(list, l, (i) => `ce:e:${id}:${i}`);
    kb.push(Object.entries(LEAD_TABS).filter(([k]) => k !== tab).map(([k, [n]]) => B(n, `ce:l:${id}:${k}`)));
    if (l.demo?.config && tab === 'c') lines.push('', '<i>На уже готовом демо данные обновятся после «Собрать заново».</i>');
    kb.push([B('📇 Карточка', 'l:' + id), ...(tab === 'c' ? HOME : [B('📦 Заказ', 'co:' + id)])]);
    return D.show(lines.join('\n') + foot(), kb);
  }
  const tabOf = (i) => Object.keys(LEAD_TABS).find((k) => i >= LEAD_TABS[k][1] && i < LEAD_TABS[k][2]) || 'c';
  const askField = (id, what, f, v, name) => D.ask(id, what, `✏️ <b>${esc(name ? name + ': ' : '')}${esc(f.label)}</b>\nНапишите новое значение${f.hint ? ` (${f.hint})` : f.t === 'num' ? ' числом' : ''}. Чтобы очистить, пришлите минус.\n\nСейчас: ${esc(cut(shown(f, v), 600))}`);

  /** Разобрать присланное значение → { v } или { bad }. */
  function parseField(f, t) {
    t = String(t).trim();
    if (t === '-' || t === '—' || t === '–') return f.t === 'num' && !['deal.price', 'deal.support', 'priceSupport'].includes(f.p) ? { bad: 'Здесь нужно число.' } : { v: f.t === 'num' ? 0 : f.list ? [] : '' };
    if (f.t === 'num') {
      const n = f.frac ? Number(t.replace(',', '.')) : parseSum(t);
      return n === null || !Number.isFinite(n) || n < f.min || n > f.max ? { bad: `Нужно число от ${f.min} до ${f.max.toLocaleString('ru-RU')}.` } : { v: f.frac ? Math.round(n * 10) / 10 : n };
    }
    if (f.p === 'name' && !t) return { bad: 'Нужно название.' };
    if (/^pay\.bank\.(account|bik|corr)$|^bizInn$/.test(f.p)) t = t.replace(/\D/g, '');
    if (f.p === 'bizInn' && t.length !== 10 && t.length !== 12) return { bad: `В ИНН 10 или 12 цифр, сейчас ${t.length}.` };
    if (f.list) return { v: t.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 6) };
    return { v: t.slice(0, f.max) };
  }
  const setOne = async (p, v, s, row) => said(await D.set([{ p, was: row ? getPath({ pricelist: pricelistOf(s) }, p) : getPath(s, p), v, ...(row ? { row } : {}) }]), 'Записал');

  async function edit(a, b, c) {
    const s = a && a !== 'l' ? await D.settings() : null;
    switch (a) {
      case 'g': return groupScreen(Number(b));
      case 'f': {
        const f = GROUPS[b]?.f[c];
        if (!f) return groupsScreen();
        const v = val(s, f);
        if (f.t === 'bool') { const t = await setOne(f.p, !v, s); await groupScreen(Number(b)); return t; }
        if (f.t === 'pick') { const t = await setOne(f.p, f.of[(f.of.indexOf(v) + 1) % f.of.length], s); await groupScreen(Number(b)); return t; }
        return askField('', `s:${b}:${c}`, f, v);
      }
      case 'ta': return D.ask('', 'ta', `➕ Напишите номер телефона или карты, а через запятую банки и имя получателя.\n\nНапример:\n<code>+7 900 000-00-00, ${BANKS[0]}, ${BANKS[1]}, Иван И.</code>`);
      case 'td': {
        const list = getPath(s, 'pay.transfers') || [], t = await said(await D.set([{ p: 'pay.transfers', was: list, v: list.filter((_, i) => i !== Number(b)) }]), 'Убрал');
        await groupScreen(1);
        return t;
      }
      case 'pl': return priceScreen();
      case 'pr': {
        const r = pricelistOf(s)[b]?.[c];
        return r ? D.ask('', `p:${b}:${c}`, `✏️ <b>${esc(r.name)}</b>\nНапишите новую цену в рублях.\n\nСейчас: ${rub(r.price)}`) : priceScreen();
      }
      case 'l': return leadScreen(b, c || 'c');
      case 'e': {
        const l = await D.lead(b), f = LEAD_F[c];
        if (!l || !f) return gone();
        return askField(b, 'l:' + c, f, val(f.p.startsWith('deal.') && !f.p.includes('client') ? { deal: cleanDeal(l.deal || {}, l.deal, s) } : l, f), l.name);
      }
      default: return groupsScreen();
    }
  }

  /** Нажали нашу кнопку. Возвращает подпись (toast). */
  async function handle(data) {
    const [cmd, a, b, c, d] = String(data).split(':');
    let r;
    if ((cmd === 'cd' || cmd === 'ca') && !a) {
      if (b === 'f') r = await D.ask('', 'find:' + cmd, '🔎 Напишите название заведения (или его часть) или телефон.');
      else {
        const items = (await D.items()).filter((x) => x.m !== 0 || cmd === 'cd');
        const list = cmd === 'cd' ? items.filter((x) => !x.d && ['new', 'work', 'demo'].includes(x.s)).sort((x, y) => (y.ca || 0) - (x.ca || 0)) : items.filter((x) => ['replied', 'sent', 'deal'].includes(x.s)).sort((x, y) => (y.s === 'replied') - (x.s === 'replied') || byNew(x, y));
        r = await pick(cmd, b, cmd === 'cd' ? '🎨 <b>Сделать демо</b>\nВыберите заведение. Здесь те, у кого демо ещё не выложено.' : '🤖 <b>Ответ клиенту</b>\nКто вам написал?', list);
      }
    } else if (cmd === 'cd') r = b ? await demoBuild(a, b) : await demoScreen(a);
    else if (cmd === 'ca') {
      if (b === 's') {
        const t = await D.tmp('draft:' + a);
        r = await said(await D.op(a, [{ k: 'answered', text: t || '' }]), 'Отметил: ответили');
        await D.show(`✅ Записал ответ в переписку.${t ? `\n\n<i>${esc(cut(t, 600))}</i>` : ''}`, [[B('➕ Клиент написал ещё', 'ca:' + a), B('📦 Заказ', 'co:' + a)], back(a)]);
      } else if (b === 'h') r = await D.ask(a, 'hint', '✏️ Что учесть в ответе? Например: «предложи созвониться», «скажи, что скидки нет».');
      else r = b ? await writeReply(a, { again: b === 'n' }) : await replyScreen(a);
    } else if (cmd === 'co') r = a ? await order(a, b, c, d) : await ordersScreen();
    else if (cmd === 'cs') r = await statsScreen();
    else r = await edit(a, b, c);
    return typeof r === 'string' ? r : '';
  }

  /** Ответ текстом на наш вопрос. */
  async function answer(wait, t) {
    const [w, a, b] = String(wait.what).split(':'), id = wait.id;
    const again = (bad) => D.ask(id, wait.what, '⚠️ ' + esc(bad) + ' Попробуйте ещё раз.');
    if (w === 'find') {
      const list = await findIn(t);
      if (list.length === 1) return a === 'cd' ? demoScreen(list[0].i) : replyScreen(list[0].i);
      return D.show(list.length ? `🔎 Нашёл: ${list.length}` : `Не нашёл «${esc(cut(t, 60))}».`, [...list.slice(0, 10).map((x) => [B(cut(x.n, 34) + (x.c ? ' · ' + cut(x.c, 14) : ''), `${a}:${x.i}`)]), [B('🔎 Ещё раз', a + '::f'), ...HOME]]);
    }
    if (w === 'reply') { const l = await D.lead(id); return l ? take(l, t) : gone(); }
    if (w === 'hint') return writeReply(id, { hint: cut(t, 500) });
    if (w === 'pay') {
      const n = parseSum(t), l = await D.lead(id);
      if (!n) return again('Нужно число в рублях, например 5000.');
      if (!l) return gone();
      const s = await D.settings(), m = dealMoney(cleanDeal(l.deal || {}, l.deal, s), s);
      await D.op(id, [{ k: 'pay', id: 'b' + Date.now().toString(36), amount: n, kind: n >= m.left ? (m.paid ? 'final' : 'full') : m.paid ? 'other' : 'prepay' }]);
      return orderScreen(id);
    }
    const s = await D.settings();
    if (w === 's') {
      const f = GROUPS[a]?.f[b], r = f && parseField(f, t);
      if (!f) return groupsScreen();
      return r.bad ? again(r.bad) : groupScreen(Number(a), '💾 ' + esc(await setOne(f.p, r.v, s)));
    }
    if (w === 'p') {
      const r = pricelistOf(s)[a]?.[b], n = parseSum(t);
      if (n === null) return again('Нужно число в рублях.');
      return priceScreen(r ? '💾 ' + esc(await setOne(`pricelist.${a}.${b}.price`, n, s, r.name)) : '');
    }
    if (w === 'ta') {
      const parts = String(t).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean), value = parts.shift() || '', dg = value.replace(/\D/g, '');
      const isBank = (x) => /банк|bank|втб|сбер|тинь|альфа|озон|яндекс/i.test(x);
      const x = { type: dg.length >= 16 ? 'card' : 'phone', value, banks: parts.filter(isBank), name: parts.filter((y) => !isBank(y)).join(' ') };
      const bad = dg ? transferProblem(x) : 'Не вижу номера';
      if (bad) return again(bad + '.');
      const list = getPath(s, 'pay.transfers') || [];
      return groupScreen(1, '💾 ' + esc(await said(await D.set([{ p: 'pay.transfers', was: list, v: cleanPay({ transfers: [...list, x] }).transfers }]), 'Записал')));
    }
    if (w === 'l') {
      const l = await D.lead(id), f = LEAD_F[a];
      if (!l || !f) return gone();
      const r = parseField(f, t);
      if (r.bad) return again(r.bad);
      let v = r.v;
      const key = f.p.startsWith('contacts.') && f.p.slice(9);
      if (key) {
        v = sanitizeContacts({ ...emptyContacts(), ...(l.contacts || {}), [key]: v })[key];
        if (r.v.length && !(v?.length ?? v)) return again('Не похоже на ' + f.label.toLowerCase() + '.');
      }
      const toast = await said(await D.op(id, [{ k: 'set', p: f.p, was: getPath(l, f.p), v }]), 'Записал');
      return leadScreen(id, tabOf(Number(a)), '💾 ' + esc(toast));
    }
    return null;
  }

  /** Непонятный длинный текст: возможно, это ответ клиента, который просто переслали боту. */
  async function pasted(t) {
    await D.tmp('paste', cut(t, 3000));
    return D.say('Не нашёл такого в базе. Если это ответ клиента, выберите, от кого он, и я предложу, что написать.', [[B('🤖 Это ответ клиента', 'ca')], HOME]);
  }
  return { handle, answer, pasted };
}

