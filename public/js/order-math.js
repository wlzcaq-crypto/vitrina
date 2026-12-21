// Путь заказа после «да» и обслуживание: чистый расчёт без интерфейса.
// Один и тот же код берут карточка, страница «Заказы» и сервер (lib/care.js).
export const DAY = 864e5;
export const WAIT_DAYS = 3; // сколько ждём клиента, прежде чем советовать напомнить
export const SOON_DAYS = 3; // за сколько дней предупреждать об оплате обслуживания

const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
export const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
// календарные дни между датами (переход на летнее время не сбивает счёт)
export const daysBetween = (from, to) => Math.round((dayStart(to) - dayStart(from)) / DAY);

/** Прибавить месяцы: 31 января + 1 месяц = 28 февраля, а не 3 марта. */
export function addMonths(t, n) {
  const d = new Date(t), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
}

// Праздники из статьи 112 ТК РФ. Переносы выходных каждый год свои, их здесь нет.
const HOLIDAYS = new Set(['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '1-7', '1-8', '2-23', '3-8', '5-1', '5-9', '6-12', '11-4']);
/** Конец n-го рабочего дня после даты t. */
export function addWorkdays(t, n) {
  const d = new Date(dayStart(t));
  for (let left = Math.max(1, Math.round(num(n))); left > 0; ) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() % 6 && !HOLIDAYS.has(`${d.getMonth() + 1}-${d.getDate()}`)) left--;
  }
  return d.setHours(23, 59, 59, 999);
}

// ───────── что взять у клиента ─────────
export function defaultItems(lead = {}) {
  const c = lead.contacts || {};
  const goods = (lead.goods || []).length, photos = (lead.photos || []).length;
  return [
    { id: 'client', label: 'Данные для договора: ФИО или название, ИНН, телефон, почта' },
    { id: 'photos', label: photos ? 'Фото: 5–10 своих, или разрешение взять фото с карт' : 'Фото: 5–10 штук, работы и помещение' },
    { id: 'prices', label: goods ? 'Услуги и цены: проверить список, собранный с карт' : 'Услуги и цены списком' },
    { id: 'logo', label: 'Логотип, если есть' },
    { id: 'about', label: 'Пара предложений о себе: чем отличаетесь, сколько лет работаете' },
    { id: 'contacts', label: 'Адрес, часы работы, телефон и мессенджеры для сайта' },
    { id: 'domain', label: c.website ? 'Домен: оставляем нынешний адрес или берём новый, доступ к регистратору' : 'Домен: какое имя сайта хотите, на кого оформить' },
    { id: 'booking', label: 'Куда приходят заявки: мессенджер, телефон или ссылка на онлайн-запись' },
  ].map((x) => ({ ...x, state: '', at: 0 }));
}

// ───────── деньги ─────────
export function dealMoney(deal = {}, s = {}) {
  const price = num(deal.price ?? s.priceFrom);
  const pct = Math.min(100, num(deal.prepay ?? s.prepayPercent ?? 50));
  const pays = (deal.payments || []).filter((p) => p.kind !== 'support' && num(p.amount) > 0).sort((a, b) => a.at - b.at);
  const paid = pays.reduce((a, p) => a + num(p.amount), 0);
  const prepay = Math.round((price * pct) / 100);
  // когда накопленная сумма дошла до нужной
  const reachedAt = (sum) => {
    let acc = 0;
    for (const p of pays) if ((acc += num(p.amount)) >= sum) return p.at;
    return 0;
  };
  return { price, pct, prepay, paid, left: Math.max(0, price - paid), prepaidAt: price ? reachedAt(prepay) : 0, paidAt: price ? reachedAt(price) : 0 };
}

// ───────── шаги заказа ─────────
const rub = (n) => `${Math.round(num(n)).toLocaleString('ru-RU')} ₽`;
// mine: шаг за мной; иначе ждём клиента. key: отметка в deal.order; без неё шаг считается сам
const STEPS = [
  { id: 'docs', key: 'docsAt', mine: true, name: 'Документы отправлены клиенту', act: 'Отправил' },
  { id: 'signed', key: 'signedAt', name: 'Договор подписан', act: 'Подписан' },
  { id: 'prepay', name: 'Предоплата' },
  { id: 'materials', key: 'materialsAt', name: 'Материалы от клиента', act: 'Всё получил' },
  { id: 'shown', key: 'shownAt', mine: true, name: 'Сайт готов и показан', act: 'Показал клиенту' },
  { id: 'accepted', key: 'acceptedAt', name: 'Клиент принял сайт', act: 'Принял' },
  { id: 'final', name: 'Остаток' },
  { id: 'handed', key: 'handedAt', mine: true, name: 'Сайт и доступы переданы', act: 'Передал' },
];
export const STEP_KEYS = STEPS.map((x) => x.key).filter(Boolean);

/** Где сейчас заказ. null: заказ не начат. */
export function orderState(lead, s = {}, now = Date.now()) {
  const deal = lead?.deal || {}, o = deal.order;
  if (!o?.startedAt) return null;
  const m = dealMoney(deal, s);
  const items = o.items || [];
  const waiting = items.filter((x) => !x.state);
  const itemsAt = items.length && !waiting.length ? Math.max(...items.map((x) => x.at || 0), o.startedAt) : 0;
  const materialsAt = o.materialsAt || itemsAt;
  const doneAt = { prepay: m.prepaidAt, final: m.paidAt, materials: materialsAt };
  const steps = STEPS.filter((x) => (x.id === 'prepay' ? m.pct > 0 : x.id === 'final' ? m.pct < 100 : true)).map((x) => {
    const at = x.id in doneAt ? doneAt[x.id] : o[x.key] || 0;
    const out = { ...x, at, done: !!at, auto: !x.key || (x.id === 'materials' && !o.materialsAt) };
    if (x.id === 'prepay') Object.assign(out, m.pct >= 100 ? { name: 'Оплата', sum: m.price } : { sum: m.prepay });
    if (x.id === 'final') out.sum = m.pct ? m.price - m.prepay : m.price;
    if (x.id === 'final' && !m.pct) out.name = 'Оплата';
    return out;
  });
  // срок по договору идёт, когда есть и предоплата, и материалы
  const startAt = materialsAt && (m.pct === 0 || m.prepaidAt) ? Math.max(materialsAt, m.prepaidAt || 0) : 0;
  const deadline = startAt ? addWorkdays(startAt, deal.days || s.devDays || 7) : 0;
  const current = steps.find((x) => !x.done) || null;
  const since = Math.max(o.startedAt, ...steps.filter((x) => x.done).map((x) => x.at));
  const out = { money: m, steps, current, done: !current, doneCount: steps.filter((x) => x.done).length, waiting, startAt, deadline, since, waitDays: Math.max(0, daysBetween(since, now)) };
  out.late = !!(current?.id === 'shown' && deadline && deadline < now);
  // клиент молчит дольше трёх дней: пора напомнить
  out.nudge = !!(current && !current.mine && out.waitDays >= WAIT_DAYS);
  out.todo = current ? todoText(current, out, now) : '';
  return out;
}

function todoText(step, st, now) {
  const m = st.money;
  switch (step.id) {
    case 'docs': return 'Отправить клиенту договор, счёт и список материалов';
    case 'signed': return 'Получить подписанный договор';
    case 'prepay': return m.price ? `Получить ${m.pct >= 100 ? 'оплату' : 'предоплату'}: ${rub(Math.max(0, step.sum - m.paid))}` : 'Указать цену сайта';
    case 'materials': return st.waiting.length ? `Получить материалы, осталось ${st.waiting.length}` : 'Получить материалы';
    case 'shown': {
      if (!st.deadline) return 'Доделать сайт и показать клиенту';
      const d = daysBetween(now, st.deadline);
      return d < 0 ? 'Срок сдачи прошёл: показать сайт клиенту' : d === 0 ? 'Показать сайт сегодня: последний день срока' : `Сделать сайт до ${new Date(st.deadline).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`;
    }
    case 'accepted': return 'Узнать, принял ли клиент сайт';
    case 'final': return m.price ? `Получить ${m.pct ? 'остаток' : 'оплату'}: ${rub(m.left)}` : 'Указать цену сайта';
    default: return 'Передать клиенту сайт и доступы';
  }
}

// ───────── обслуживание ─────────
const paidMonths = (p, rate) => Math.max(1, Math.round(num(p.months)) || (rate ? Math.round(num(p.amount) / rate) : 1));

/** Старый счёт поддержки: от первой оплаты, пока обслуживание не отмечено. */
export function paidUntil(deal = {}) {
  const rate = num(deal.support);
  const pays = (deal.payments || []).filter((p) => p.kind === 'support' && num(p.amount) > 0);
  if (!rate || !pays.length) return 0;
  return addMonths(Math.min(...pays.map((p) => p.at)), pays.reduce((a, p) => a + paidMonths(p, rate), 0));
}

/** Обслуживание клиента. null: не отмечен. from: первая дата оплаты, since: с какого момента считаем оплаты. */
export function careInfo(deal = {}, now = Date.now()) {
  const c = deal.care;
  if (!c?.on || !c.from) return null;
  const rate = num(deal.support);
  const months = (deal.payments || []).filter((p) => p.kind === 'support' && p.at >= (c.since || 0)).reduce((a, p) => a + paidMonths(p, rate), 0);
  const next = addMonths(c.from, months);
  const days = daysBetween(now, next);
  return { rate, next, days, months, url: c.url || '', state: days < 0 ? 'late' : days === 0 ? 'today' : days <= SOON_DAYS ? 'soon' : 'ok' };
}

/** Дела по клиенту для экрана «Сегодня»: { kind, text, at, urgent, tab }. at: когда этим заняться. */
export function orderTodos(lead, s = {}, now = Date.now()) {
  if (!lead || lead.status === 'rejected') return [];
  const out = [];
  const st = orderState(lead, s, now);
  if (st?.current) {
    const mine = st.current.mine;
    const at = st.current.id === 'shown' && st.deadline ? st.deadline : mine ? st.since : st.since + WAIT_DAYS * DAY;
    out.push({ kind: 'order', step: st.current.id, text: st.nudge ? `Напомнить клиенту. ${st.todo}` : st.todo, at, urgent: st.late || st.nudge || (mine && st.current.id !== 'shown'), tab: 'deal' });
  }
  const care = careInfo(lead.deal, now);
  if (care) {
    if (lead.uptime?.ok === false && lead.uptime.url === care.url) out.push({ kind: 'down', text: `Сайт клиента не открывается: ${lead.uptime.error || 'нет ответа'}`, at: lead.uptime.since || now, urgent: true, tab: 'deal' });
    if (care.state !== 'ok') out.push({ kind: 'care', text: `${care.state === 'soon' ? 'Скоро оплата' : 'Взять оплату'} за обслуживание: ${rub(care.rate)}`, at: care.next, urgent: care.state !== 'soon', tab: 'deal' });
  }
  return out;
}

// ───────── тексты клиенту ─────────
const dm = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const list = (items) => items.map((x, i) => `${i + 1}. ${x.label}`).join('\n');
const plural = (n, a, b, c) => (n % 100 > 10 && n % 100 < 20 ? c : n % 10 === 1 ? a : n % 10 > 1 && n % 10 < 5 ? b : c);

/** Что написать клиенту на текущем шаге. link: проверенная ссылка на сайт. */
export function stepMessage(lead, s = {}, link = '', now = Date.now()) {
  const st = orderState(lead, s, now);
  if (!st?.current) return '';
  const m = st.money, days = num(lead.deal.days || s.devDays) || 7;
  const bank = s.bizBank ? `\n\nРеквизиты:\n${s.bizBank}` : '';
  const need = st.waiting.length ? `\n\nЧтобы сделать сайт, мне нужно от вас:\n${list(st.waiting)}\n\nМожно присылать по частям, прямо сюда.` : '';
  const term = `${days} рабочих ${plural(days, 'день', 'дня', 'дней')}`;
  switch (st.current.id) {
    case 'docs': return `Здравствуйте! Отправляю договор, счёт${m.pct > 0 && m.pct < 100 ? ` на предоплату ${rub(m.prepay)}` : ` на ${rub(m.price)}`} и список того, что понадобится для сайта.\n\nПосмотрите договор и пришлите подписанный, можно скан или фото.${need}\n\nСрок: ${term}${m.pct > 0 ? ' после оплаты и получения материалов' : ' после получения материалов'}.`;
    case 'signed': return 'Здравствуйте! Получилось посмотреть договор? Если всё устраивает, пришлите подписанный, можно скан или фото.\n\nЕсли есть вопросы по пунктам, напишите, отвечу.';
    case 'prepay': return `Здравствуйте! Чтобы начать работу над сайтом, жду ${m.pct >= 100 ? 'оплату' : 'предоплату'} ${rub(Math.max(0, st.current.sum - m.paid))}.${bank}\n\nКак переведёте, напишите мне, пожалуйста.`;
    case 'materials': return `Здравствуйте! По сайту всё в силе, не хватает только материалов.${need}\n\nКак только всё получу, начну. Срок: ${term}.`;
    case 'shown': return `Здравствуйте! Сайт готов${link ? `, вот ссылка: ${link}` : ', отправляю ссылку'}\n\nПосмотрите с телефона и с компьютера. Если всё хорошо, напишите «принимаю». Если нужны правки, пришлите их одним списком.`;
    case 'accepted': return `Здравствуйте! Получилось посмотреть сайт?${link ? ` Ссылка: ${link}` : ''}\n\nЕсли всё хорошо, напишите «принимаю». Если нужны правки, пришлите их одним списком.`;
    case 'final': return `Здравствуйте! Сайт готов и принят, осталась оплата: ${rub(m.left)}.${bank}\n\nПосле оплаты передам все доступы.`;
    default: return `Здравствуйте! Оплату получил, спасибо!\n\nПередаю сайт${link ? `: ${link}` : ''} и доступы к нему. Если что-то понадобится поменять, пишите.`;
  }
}

export function careMessage(lead, s = {}, now = Date.now()) {
  const c = careInfo(lead?.deal, now);
  if (!c) return '';
  const site = c.url ? ` ${c.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : '';
  return `Здравствуйте! ${c.days < 0 ? 'Напоминаю про оплату' : 'Подходит оплата'} за обслуживание сайта${site}: ${rub(c.rate)} за месяц, с ${dm(c.next)} по ${dm(addMonths(c.next, 1) - DAY)}.${s.bizBank ? `\n\nРеквизиты:\n${s.bizBank}` : ''}\n\nКак переведёте, напишите мне, пожалуйста.`;
}
