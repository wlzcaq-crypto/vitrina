// Заказ после «да» и обслуживание: блоки во вкладке «Сделка», отметки одной кнопкой и опрос сайтов клиентов.
// Расчёт шагов и сроков лежит в order-math.js, список всех заказов в orders.js.
import { $, esc, icon, api, toast, toastAction, copyText, plural } from './util.js';
import { state, patch, upsert, emit } from './state.js';
import { orderState, careInfo, orderTodos, stepMessage, careMessage, dealMoney, STEP_KEYS } from './order-math.js';
import { supportInfo } from './deal-math.js';
import { payReady } from './pay.js';

export const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ₽`;
export const dm = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const isoDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const days = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
// Настоящий сайт клиента. Демо на Vercel сюда не подставляем: это образец, рабочий сайт делается под заказ на своём хостинге
const siteOf = (l) => l.deal?.order?.site || l.deal?.care?.url || '';
const hostOf = (u) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).host; } catch { return ''; } };
const isDemo = (l, u) => !!l?.demo?.publishedUrl && hostOf(u) === hostOf(l.demo.publishedUrl);

// Правки сделки идут строго по очереди и берут свежую карточку: быстрые нажатия не затирают друг друга.
let chain = Promise.resolve();
export function changeDeal(id, fn, extra = {}) {
  const run = chain.then(() => {
    const l = state.leads.get(id);
    if (!l) throw new Error('Карточки нет в базе');
    const d = l.deal || {};
    const { status, quiet, ...rest } = extra;
    if (quiet) return saveQuiet(id, { deal: { ...d, ...fn(d, l) } });
    return patch(id, { deal: { ...d, ...fn(d, l) }, ...rest, ...(status && status !== l.status ? { status } : {}) });
  });
  chain = run.catch(() => {});
  return run;
}
// Поле сохраняется, когда из него вышли, то есть и в момент нажатия на кнопку. Перерисуй карточку сразу,
// и кнопка исчезнет из-под мыши, поэтому перерисовка чуть позже.
let laterT = 0;
async function saveQuiet(id, body) {
  const lead = await api(`/api/leads/${id}`, { method: 'PATCH', body });
  state.leads.set(id, lead);
  clearTimeout(laterT);
  laterT = setTimeout(() => state.leads.has(id) && emit('lead', state.leads.get(id)), 350);
  return lead;
}
const changeOrder = (id, fn) => changeDeal(id, (d, l) => (d.order ? { order: { ...d.order, ...fn(d.order, l) } } : {}));

/** Записать оплату одной кнопкой, с отменой. */
async function pay(id, make, extra) {
  let payId = '', sum = 0;
  await changeDeal(id, (d, l) => {
    const p = make(d, l);
    if (!p?.amount) throw new Error('Сумма не указана');
    payId = Math.random().toString(36).slice(2, 10);
    sum = p.amount;
    return { payments: [...(d.payments || []), { id: payId, at: Date.now(), ...p }] };
  }, extra);
  toastAction(`Оплата ${money(sum)} записана`, 'Отменить', () =>
    changeDeal(id, (d) => ({ payments: (d.payments || []).filter((p) => p.id !== payId) })).catch((e) => toast(e.message, 'err')));
}

// ───────── меню и страница «Заказы» ─────────
export function ordersList(now = Date.now()) {
  const s = state.settings, orders = [], care = [];
  for (const l of state.leads.values()) {
    if (l.status === 'rejected') continue;
    const st = orderState(l, s, now);
    if (st) orders.push({ l, st });
    const c = careInfo(l.deal, now);
    if (c) care.push({ l, c });
  }
  return { orders, care };
}
export function ordersCount() {
  const { orders, care } = ordersList();
  const ids = new Set([...orders.filter((x) => !x.st.done), ...care].map((x) => x.l.id));
  const urgent = [...ids].filter((id) => orderTodos(state.leads.get(id), state.settings).some((t) => t.urgent)).length;
  return { total: ids.size, urgent };
}

// ───────── путь заказа во вкладке «Сделка» ─────────
const CH = [['whatsapp', 'wa', 'WhatsApp'], ['telegram', 'tg', 'Telegram'], ['max', 'max', 'MAX'], ['vk', 'vk', 'VK']];
const textBtns = (l, kind) => `<div class="row ord-say"><button class="btn sm" data-act="ord-copy" data-kind="${kind}">${icon('copy', 14)}Текст клиенту</button>${CH.filter(([k]) => l.contacts?.[k]).map(([, ch, n]) => `<button class="btn sm ghost" data-act="ord-chat" data-kind="${kind}" data-ch="${ch}" title="Текст скопируется, останется вставить и отправить">${n}</button>`).join('')}</div>`;

export function orderBlock(l, busy) {
  const s = state.settings;
  const st = orderState(l, s);
  const noBiz = !s.bizName || !s.bizInn || !payReady(s);
  const warn = noBiz ? `<p class="ord-warn">${icon('info', 14)}<span>В договоре и счёте будут прочерки: не заполнены ваши имя, ИНН или реквизиты. <a class="link" href="#/settings?s=me">Заполнить в Настройках</a></span></p>` : '';
  if (!st)
    return `<div class="sect"><h3>Путь заказа</h3><div class="box ord-start"><b>Клиент согласен?</b>
<p class="sec small">Одна кнопка соберёт договор, счёт и список того, что взять у клиента. Цена, предоплата и срок берутся из условий ниже.</p>${warn}
<div><button class="btn pri" data-act="ord-start" ${busy ? 'disabled' : ''}>${icon(busy ? 'refresh' : 'file')}${busy ? 'Собираю документы…' : 'Клиент согласен, собрать документы'}</button></div></div></div>`;
  return `<div class="sect"><div class="sect-h"><h3>Путь заказа</h3><span class="grow"></span><span class="muted small mono">${st.doneCount} из ${st.steps.length}</span></div>
${st.done ? `<p class="ord-ok">${icon('check', 16)}<span>Заказ закрыт: сайт передан, деньги получены.${careInfo(l.deal) ? '' : ' Можно взять клиента на обслуживание, это ниже.'}</span></p>` : ''}
${!st.done && noBiz && st.current.id === 'docs' ? warn : ''}
<ol class="ord">${st.steps.map((x) => step(l, st, x, busy)).join('')}</ol></div>`;
}

function step(l, st, x, busy) {
  const cur = x === st.current;
  const cls = x.done ? 'done' : cur ? 'cur' : '';
  const sum = x.sum ? `, ${money(x.sum)}` : '';
  const right = x.done
    ? `<time class="muted small">${dm(x.at)}</time>${x.auto ? '' : `<button class="ibtn" data-act="ord-undo" data-key="${x.key}" title="Снять отметку" aria-label="Снять отметку: ${esc(x.name)}">${icon('x', 12)}</button>`}`
    : !cur && x.key && x.id !== 'materials' ? `<button class="btn sm ghost" data-act="ord-mark" data-key="${x.key}">${esc(x.act)}</button>` : '';
  let body = '';
  if (cur) {
    body = `<p class="ord-todo ${st.late ? 'bad' : ''}">${esc(st.todo)}</p>`;
    if (st.nudge) body += `<p class="ord-nudge">${icon('bell', 14)}<span>Ждёте уже ${days(st.waitDays)}. Можно напомнить.</span></p>`;
    if (x.id === 'docs') body += `<div class="row"><button class="btn sm" data-act="ord-folder">${icon('file', 14)}Открыть папку с файлами</button><button class="btn sm ghost" data-act="ord-start" ${busy ? 'disabled' : ''} title="После правки условий или данных клиента">${icon('refresh', 14)}${busy ? 'Собираю…' : 'Собрать заново'}</button></div>`;
    body += textBtns(l, 'step');
  }
  if (x.id === 'shown' && (cur || x.done))
    body += `<div class="field"><label for="ord-site">Адрес готового сайта</label><input class="inp" id="ord-site" value="${esc(l.deal.order.site || '')}" placeholder="site.ru"><small class="muted">Настоящий сайт на хостинге клиента, не демо. Он попадёт в тексты клиенту и в обслуживание.</small></div>`;
  if (x.id === 'materials' && (cur || !x.done || (l.deal.order.items || []).length)) body += checklist(l, x, cur);
  if (cur) {
    if (['prepay', 'final'].includes(x.id)) {
      const left = x.id === 'prepay' ? Math.max(0, x.sum - st.money.paid) : st.money.left;
      body += st.money.price ? `<div><button class="btn pri sm" data-act="ord-paid" data-v="${x.id}">${icon('check', 14)}Деньги пришли, ${money(left)}</button></div>` : '';
    } else body += `<div><button class="btn pri sm" data-act="ord-mark" data-key="${x.key}">${icon('check', 14)}${esc(x.act)}</button></div>`;
  }
  return `<li class="${cls}"><i>${x.done ? icon('check', 12) : ''}</i><div class="ord-b"><div class="ord-h"><b>${esc(x.name)}${sum}</b>${right}</div>${body}</div></li>`;
}

const opened = new Map(); // раскрыт ли список материалов: перерисовка карточки его не закрывает
function checklist(l, x, cur) {
  const items = l.deal.order.items || [];
  const got = items.filter((i) => i.state).length;
  const open = opened.get(l.id) ?? cur;
  return `<details class="need" data-need="${l.id}" ${open ? 'open' : ''}><summary>Что взять у клиента <span class="mono muted">${got} из ${items.length}</span></summary>
<ul>${items.map((i) => `<li class="${i.state}"><button class="need-c" role="checkbox" aria-checked="${i.state === 'got'}" data-act="ord-item" data-v="${esc(i.id)}" data-to="${i.state === 'got' ? '' : 'got'}"><i>${i.state === 'got' ? icon('check', 12) : ''}</i><span>${esc(i.label)}</span></button><button class="btn sm ghost" data-act="ord-item" data-v="${esc(i.id)}" data-to="${i.state === 'skip' ? '' : 'skip'}">${i.state === 'skip' ? 'Вернуть' : 'Не нужно'}</button></li>`).join('')}</ul>
<div class="need-add"><input class="inp" id="ord-new" maxlength="200" placeholder="Добавить своё" aria-label="Что ещё взять у клиента"><button class="btn sm" data-act="ord-add">${icon('plus', 14)}Добавить</button></div></details>`;
}
// запоминаем только то, что открыл или закрыл человек: сам список сворачивается, когда материалы собраны
document.addEventListener('click', (e) => {
  const d = e.target.closest?.('summary')?.parentElement;
  if (d?.dataset.need) opened.set(d.dataset.need, !d.open);
  if (d?.dataset.client) clientOpen.set(d.dataset.client, !d.open);
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'ord-new') { e.preventDefault(); e.target.parentElement.querySelector('[data-act="ord-add"]')?.click(); }
});

// ───────── данные клиента для договора и счёта ─────────
const clientOpen = new Map();
const CLIENT = [['name', 'Название или ФИО заказчика', 'ИП Иванов Иван Иванович'], ['inn', 'ИНН', ''], ['ogrn', 'ОГРН или ОГРНИП', ''], ['person', 'Кто подписывает', 'Иванов Иван Иванович, директор'], ['basis', 'На основании чего', 'Устава, свидетельства, доверенности'], ['address', 'Адрес', ''], ['phone', 'Телефон', ''], ['email', 'Почта', '']];
export function clientBlock(l) {
  const c = l.deal?.client || {};
  const n = CLIENT.filter(([k]) => c[k]).length;
  return `<details class="need cl" data-client="${l.id}" ${clientOpen.get(l.id) ? 'open' : ''}><summary>Данные клиента для договора <span class="muted">${n ? esc(c.name || `заполнено ${n} из ${CLIENT.length}`) : 'не заполнены, в договоре будут прочерки'}</span></summary>
<div class="cl-grid">${CLIENT.map(([k, lab, ph]) => `<div class="field"><label for="cl-${k}">${lab}</label><input class="inp" id="cl-${k}" data-client-field="${k}" value="${esc(c[k] || '')}" placeholder="${esc(ph)}"></div>`).join('')}</div>
<p class="muted small">Сохраняется само. После правок нажмите «Договор» ещё раз, номер останется прежним.</p></details>`;
}
/** Поля сохраняются, как только из них вышли. */
export async function orderChange(el, id) {
  const k = el.dataset?.clientField;
  if (k) {
    const v = el.value;
    await changeDeal(id, (d) => {
      const client = { ...(d.client || {}), [k]: v };
      const out = { client };
      // имя и ИНН есть: пункт «данные для договора» получен
      const it = d.order?.items?.find((x) => x.id === 'client');
      if (it && !it.state && client.name?.trim() && client.inn?.trim()) out.order = { ...d.order, items: d.order.items.map((x) => (x === it ? { ...x, state: 'got', at: Date.now() } : x)) };
      return out;
    }, { quiet: true }).catch((e) => toast(e.message, 'err'));
  } else if (['care-url', 'ord-site'].includes(el.id) && isDemo(state.leads.get(id), el.value.trim())) {
    toast('Это адрес демо. Укажите адрес настоящего сайта клиента', 'err');
    el.value = el.defaultValue;
  } else if (el.id === 'ord-site') {
    await changeDeal(id, (d) => ({
      order: { ...d.order, site: el.value },
      // обслуживание смотрело на прежний адрес или ещё ни на какой: переводим на новый
      ...(d.care && (!d.care.url || d.care.url === d.order?.site) ? { care: { ...d.care, url: el.value } } : {}),
    }), { quiet: true }).then((l) => {
      if (el.value.trim() && !l.deal.order.site) toast('Адрес сайта написан с ошибкой', 'err');
      else if (l.deal.care?.on && l.deal.care.url) checkSite(id, true);
    }).catch((e) => toast(e.message, 'err'));
  } else if (el.id === 'care-url') {
    await changeDeal(id, (d) => ({ care: { ...d.care, url: el.value } }), { quiet: true }).then((l) => {
      if (el.value.trim() && !l.deal.care.url) toast('Адрес сайта написан с ошибкой', 'err');
      else if (l.deal.care.url) checkSite(id, true);
    }).catch((e) => toast(e.message, 'err'));
  } else if (el.id === 'care-next') {
    const t = new Date(`${el.value}T12:00:00`).getTime();
    if (!Number.isFinite(t)) return;
    await changeDeal(id, (d) => ({ care: { ...d.care, from: t, since: Date.now() } }), { quiet: true }).then(() => toast(`Следующая оплата ${dm(t)}`)).catch((e) => toast(e.message, 'err'));
  }
}

// ───────── обслуживание ─────────
export function careDue(c) {
  if (c.state === 'late') return `Оплата просрочена на ${days(-c.days)}, ждали ${dm(c.next)}`;
  if (c.state === 'today') return 'Оплата сегодня';
  return `Следующая оплата ${dm(c.next)}, через ${days(c.days)}`;
}
export function siteLine(l, c) {
  if (!c.url) return { cls: '', text: 'Адрес сайта не указан, не проверяю' };
  const u = l.uptime?.url === c.url ? l.uptime : null;
  if (!u) return { cls: '', text: 'Ещё не проверял' };
  const at = new Date(u.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return u.ok ? { cls: 'ok', text: `Сайт открывается, проверил ${at}` } : { cls: 'bad', text: `Сайт не открывается: ${u.error || 'нет ответа'}. Проверил ${at}` };
}
export function careBlock(l) {
  const d = l.deal || {}, c = careInfo(d);
  if (!c) {
    const rate = Number(d.support) || Number(state.settings.priceSupport) || 0;
    return `<div class="sect"><h3>Обслуживание</h3><div class="box"><p class="sec small">Отметьте клиента, который платит каждый месяц. Программа напомнит об оплате и будет проверять, что его сайт открывается.</p>
<div><button class="btn" data-act="care-on">${icon('shield', 14)}На обслуживании${rate ? `, ${money(rate)} в месяц` : ''}</button></div></div></div>`;
  }
  const site = siteLine(l, c);
  return `<div class="sect"><div class="sect-h"><h3>Обслуживание</h3><span class="grow"></span><button class="btn sm ghost" data-act="care-off">Снять с обслуживания</button></div>
<div class="box care ${c.state}"><div class="care-top"><div><b>${money(c.rate)} в месяц</b><p class="small ${c.state === 'late' ? 'bad' : 'sec'}">${careDue(c)}</p></div><button class="btn ${c.state === 'ok' ? '' : 'pri'}" data-act="care-paid">${icon('check', 14)}Оплатил месяц</button></div>
${c.state === 'ok' ? '' : textBtns(l, 'care')}
<p class="care-site small"><i class="dot ${site.cls}"></i><span>${esc(site.text)}</span>${c.url ? `<button class="btn sm ghost" data-act="care-check">${icon('refresh', 14)}Проверить</button>` : ''}</p>
<div class="row2"><div class="field"><label for="care-url">Сайт клиента</label><input class="inp" id="care-url" value="${esc(c.url)}" placeholder="site.ru, не демо"></div><div class="field"><label for="care-next">Следующая оплата</label><input class="inp" id="care-next" type="date" value="${isoDay(c.next)}"></div></div>
<p class="muted small">Сумма берётся из поля «Абонплата за поддержку». Сайт проверяется раз в полчаса, пока программа открыта.</p></div></div>`;
}

async function checkSite(id, quiet) {
  try {
    const l = await api(`/api/leads/${id}/care`, { body: {} });
    upsert(l);
    if (!quiet || !l.uptime?.ok) toast(l.uptime?.ok ? 'Сайт открывается' : `Сайт не открывается: ${l.uptime?.error || 'нет ответа'}`, l.uptime?.ok ? '' : 'err');
  } catch (e) {
    if (!quiet) toast(e.message, 'err');
  }
}

// ───────── действия (и в карточке, и на странице «Заказы») ─────────
export async function orderAction(b, id, { busy = () => {} } = {}) {
  const act = b.dataset.act, v = b.dataset.v;
  const l = state.leads.get(id);
  if (!l) return;
  if (b.disabled) return;
  switch (act) {
    case 'ord-start': {
      const first = !l.deal?.order;
      busy(true);
      try {
        const out = await api(`/api/leads/${id}/order`, { body: {} });
        upsert(out.lead);
        if (!out.pdf) toast('PDF не получился, в папке страницы: откройте и сохраните через Ctrl+P', 'err');
        else if (!out.folder) toast('Файл открыт в другой программе. Закройте его и соберите ещё раз', 'err');
        else toast(first ? 'Договор, счёт и список готовы' : 'Документы обновлены');
      } finally {
        busy(false);
      }
      return;
    }
    case 'ord-folder': {
      const r = await api(`/api/leads/${id}/order/reveal`, { body: {} });
      if (!/Windows/i.test(navigator.userAgent)) toast('Папка: ' + r.path);
      return;
    }
    case 'ord-mark':
    case 'ord-undo': {
      const k = b.dataset.key;
      if (!STEP_KEYS.includes(k)) return;
      b.disabled = true;
      await changeOrder(id, () => ({ [k]: act === 'ord-mark' ? Date.now() : 0 }));
      return;
    }
    case 'ord-paid': {
      b.disabled = true;
      await pay(id, (d) => {
        const m = dealMoney(d, state.settings);
        return v === 'prepay' ? { amount: Math.max(0, m.prepay - m.paid), kind: m.pct >= 100 ? 'full' : 'prepay' } : { amount: m.left, kind: m.pct ? 'final' : 'full' };
      }, { status: 'deal' });
      return;
    }
    case 'ord-item':
      await changeOrder(id, (o) => ({ items: o.items.map((x) => (x.id === v ? { ...x, state: b.dataset.to, at: b.dataset.to ? Date.now() : 0 } : x)) }));
      return;
    case 'ord-add': {
      const label = b.dataset.text;
      if (!label) return $('#ord-new')?.focus();
      await changeOrder(id, (o) => ({ materialsAt: 0, items: [...o.items, { id: 'x' + Date.now().toString(36), label, state: '', at: 0 }] }));
      $('#ord-new')?.focus();
      return;
    }
    case 'ord-copy':
    case 'ord-chat': {
      const text = b.dataset.kind === 'care' ? careMessage(l, state.settings) : stepMessage(l, state.settings, siteOf(l));
      if (act === 'ord-copy') return void (await copyText(text));
      const c = l.contacts || {}, ch = b.dataset.ch;
      await copyText(text, { quiet: true });
      const url = ch === 'wa' ? `https://wa.me/${String(c.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
        : ch === 'tg' ? `https://t.me/${String(c.telegram).replace(/^@/, '').replace(/^.*t\.me\//, '')}?text=${encodeURIComponent(text)}`
        : /^https?:/i.test(c[ch]) ? c[ch] : `https://${ch === 'vk' ? 'vk.com' : 'max.ru'}/${c[ch]}`;
      window.open(url, '_blank');
      toast(ch === 'wa' ? 'Текст уже в чате, проверьте и отправьте' : 'Текст скопирован, вставьте в чат');
      return;
    }
    case 'care-on': {
      b.disabled = true;
      const up = await changeDeal(id, (d, x) => {
        const now = Date.now(), old = d.care;
        // раньше уже был на обслуживании: оплаченный вперёд срок сохраняем, старые долги не поднимаем
        const next = old?.from ? careInfo({ ...d, care: { ...old, on: true } }, now)?.next : supportInfo({ ...d, care: null }, now)?.until;
        return { support: Number(d.support) || Number(state.settings.priceSupport) || 0, care: { on: true, from: next && (!old || next > now) ? next : now, since: now, url: siteOf(x) } };
      });
      toast('Клиент на обслуживании');
      if (up.deal.care.url) checkSite(id, true);
      return;
    }
    case 'care-off':
      await changeDeal(id, (d) => ({ care: { ...d.care, on: false } }));
      toastAction('Снят с обслуживания', 'Вернуть', () => changeDeal(id, (d) => ({ care: { ...d.care, on: true } })).catch((e) => toast(e.message, 'err')));
      return;
    case 'care-paid':
      if (!careInfo(l.deal)?.rate) return toast('Укажите абонплату за поддержку в условиях', 'err');
      b.disabled = true;
      try { await pay(id, (d) => ({ amount: Number(d.support) || 0, kind: 'support', months: 1 })); } finally { b.disabled = false; }
      return;
    case 'care-check':
      b.disabled = true;
      try { await checkSite(id); } finally { b.disabled = false; }
  }
}

// ───────── опрос: сервер сам проверяет сайты, здесь подхватываем результат ─────────
let timer = null;
async function poll() {
  if (document.hidden || ![...state.leads.values()].some((l) => l.deal?.care?.on)) return;
  try {
    const { uptime } = await api('/api/care');
    for (const [id, u] of Object.entries(uptime || {})) {
      const l = state.leads.get(id);
      if (!l || l.uptime?.at === u.at) continue;
      const was = l.uptime;
      l.uptime = u;
      if (was?.ok === u.ok && was?.url === u.url) continue; // ничего не поменялось: карточку не перерисовываем
      emit('lead', l);
      if (!u.ok) toastAction(`Сайт клиента «${l.name}» не открывается`, 'Открыть', () => import('./drawer.js').then((m) => m.openDrawer(id, 'deal')), 15000);
    }
  } catch {
    /* программа закрывается или занята: спросим позже */
  }
}
export function initCare() {
  if (timer) return;
  setTimeout(poll, 6000);
  timer = setInterval(poll, 120e3);
}
