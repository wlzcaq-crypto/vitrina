// Экран «Сегодня»: список дел по заведениям, у каждого видна причина. Отбор: today-rules.js, отметки: /api/leads/:id/duty.
import { $, esc, icon, api, toast, toastAction, plural, copyText } from './util.js';
import { state, on, upsert } from './state.js';
import { phoneButtons } from './cards.js';
import { openDrawer } from './drawer.js';
import { goalLine, bindGoal } from './goal.js';
import { hotText } from './hot.js';
import { offerText } from './chat.js';
import { bestTimes, timeLine } from './best-time.js';
import { buildToday, doneToday, hotOf, AUTO_OPENS } from './today-rules.js';

const LIMIT = 6;
const GROUPS = [
  ['reply', 'Ответить', 'Ждут вашего ответа. Сначала заявки и те, кому интересно'],
  ['hot', 'Горячие: смотрят демо и молчат', 'Открывали не один раз, но не ответили. Сообщение готово'],
  ['order', 'Заказы', 'Следующий шаг, оплаты и сайты клиентов'],
  ['occasion', 'Есть повод написать', 'Свежая жалоба, которую решает сайт, или только что открылись'],
  ['call', 'Позвонить', 'Сначала те, кто недавно открывал демо'],
  ['write', 'Напомнить', 'Сначала те, кто ждёт дольше'],
  ['start', 'Довести начатое', 'Не срочно: взяли в работу, но не написали. Сначала с большим потенциалом'],
];
const CALLS = [['noanswer', 'Не взяли трубку', 'завтра снова'], ['think', 'Подумают', 'через 3 дня'], ['yes', 'Интересно', 'в «Ответили»'], ['no', 'Отказ', 'в «Отказали»']];
const LATER = [[1, 'На завтра'], [3, 'На 3 дня'], [7, 'На неделю']];

let root = null, raf = 0;
const open = new Set(); // раскрытые группы
const busy = new Set();
let rulesOpen = false;
let times = []; // «Когда лучше писать», считается один раз на перерисовку

const list = () => [...state.leads.values()];
const compute = () => buildToday(list(), state.settings || {});
export const todayCount = () => compute().urgent;

export function mountToday(el) {
  root = el;
  root.innerHTML = '<div class="head"><h1>Сегодня</h1><span class="sub" id="td-sub"></span></div><div class="td-page" id="td"></div>';
  root.addEventListener('click', onClick);
  bindGoal(root, schedule);
  paint();
}

function schedule() {
  if (!root?.isConnected) return;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(paint);
}
on('lead', schedule);
on('leads', schedule);
on('settings', schedule);
setInterval(schedule, 60e3);
document.addEventListener('click', (e) => { if (!e.target.closest('.td-page .menu-w')) closeMenus(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !root?.isConnected) return;
  const m = $('.menu', root);
  if (!m) return;
  const b = m.parentElement.querySelector('button');
  closeMenus();
  b.focus();
});
function closeMenus() {
  if (!root?.isConnected) return;
  root.querySelectorAll('.td-page .menu').forEach((m) => {
    m.parentElement.querySelector('button')?.setAttribute('aria-expanded', 'false');
    m.remove();
  });
}

const dateText = (t) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

function paint() {
  if (!root?.isConnected) return;
  // открытое меню не закрываем из-за фонового обновления
  if ($('.td-page .menu', root)) return void setTimeout(schedule, 1500);
  const t = compute();
  times = t.hot.length ? bestTimes(list()) : [];
  const done = doneToday(list());
  $('#td-sub', root).textContent = [dateText(Date.now()), t.urgent ? `${t.urgent} ${plural(t.urgent, 'дело', 'дела', 'дел')}` : '', done ? `сделано ${done}` : ''].filter(Boolean).join(' · ');
  const act = document.activeElement;
  const focus = root.contains(act) && act.dataset.act ? [act.dataset.act, act.closest('[data-id]')?.dataset.id || ''] : null;
  $('#td', root).innerHTML = goalLine() + (t.urgent ? '' : calm(t, done)) + GROUPS.map((g) => group(g, t[g[0]])).join('') + rules();
  if (focus) {
    const [a, id] = focus;
    const same = id ? root.querySelector(`[data-id="${CSS.escape(id)}"] [data-act="${a}"]`) : root.querySelector(`[data-act="${a}"]`);
    // дело закрыто и ушло: фокус на следующее, а не в начало страницы
    (same || root.querySelector('.td-row [data-act="td-open"]'))?.focus({ preventScroll: true });
  }
}

function calm(t, done) {
  if (!state.leads.size)
    return `<div class="empty"><h2>Дел пока нет</h2><p>Найдите заведения и напишите первым. Здесь появятся те, кому пора ответить, позвонить или напомнить.</p><a class="btn pri" href="#/search">${icon('search')}К поиску</a></div>`;
  const next = t.next ? `Следующее дело появится ${dateText(t.next)}.` : 'Новые дела появятся, когда вы кому-нибудь напишете или вам ответят.';
  return `<div class="td-calm">${icon('check', 20)}<div><b>${done ? 'Срочных дел больше нет' : 'Срочных дел нет'}</b><p>${next}</p></div><a class="btn sm" href="#/crm?status=new">Новые заведения</a></div>`;
}

function group([k, name, hint], items) {
  if (!items.length) return '';
  const all = open.has(k) || items.length <= LIMIT + 1;
  const shown = all ? items : items.slice(0, LIMIT);
  return `<section class="td-g ${k}" aria-labelledby="td-h-${k}"><header><h2 id="td-h-${k}">${name}</h2><span class="mono">${items.length}</span><small>${hint}</small></header>
<ul>${shown.map((x) => row(k, x)).join('')}</ul>
${items.length > LIMIT + 1 ? `<button class="btn ghost sm" data-act="td-more" data-v="${k}" aria-expanded="${all}">${all ? 'Свернуть' : `Показать ещё ${items.length - LIMIT}`}</button>` : ''}</section>`;
}

function row(k, x) {
  const l = state.leads.get(x.id);
  if (k === 'order')
    return `<li class="td-row${x.hot ? ' hot' : ''}" data-id="${l.id}" data-kind="order"><div class="td-t"><button type="button" class="lead-open" data-act="td-open" data-tab="deal">${esc(l.name)}</button>${l.city ? `<span class="muted">${esc(l.city)}</span>` : ''}<p class="td-why">${esc(x.why)}</p></div>
<div class="td-a"><button class="btn sm pri" data-act="td-go" data-tab="deal">${icon('wallet', 14)}Открыть заказ</button></div></li>`;
  const call = k === 'call' || x.call;
  const meta = [(l.rubrics || [])[0] || state.kinds[l.kind], l.city].filter(Boolean).join(', ');
  const off = busy.has(l.id) ? 'disabled' : '';
  const text = k === 'hot' && !call ? hotText(l, state.settings || {}, x) : '';
  const main = k === 'reply' ? ['msg', 'send', 'Ответить'] : call ? ['call', 'phone', 'Скрипт звонка'] : ['msg', 'send', 'Написать'];
  const did = call
    ? menuBtn('td-call', 'Позвонил', off)
    : `<button class="btn sm" data-act="${k === 'reply' ? 'td-answered' : 'td-written'}" ${off} title="${k === 'reply' ? 'Вы уже ответили: убрать из списка' : 'Сообщение отправлено: записать и убрать из списка'}">${icon('check', 14)}${k === 'reply' ? 'Ответил' : 'Написал'}</button>`;
  return `<li class="td-row${x.hot ? ' hot' : ''}" data-id="${l.id}" data-kind="${k}">
<div class="td-t"><button type="button" class="lead-open" data-act="td-open">${esc(l.name)}</button>${meta ? `<span class="muted">${esc(meta)}</span>` : ''}
<p class="td-why">${esc(x.why)}</p>${k === 'hot' ? `<p class="td-time">${esc(timeLine(l, times))}</p>` : ''}${text ? `<p class="td-msg">${esc(text.replace(/\n+/g, '\n'))}</p>` : ''}${x.quote ? `<p class="td-q">«${esc(x.quote.length > 220 ? x.quote.slice(0, 220).trim() + '…' : x.quote)}»</p>` : ''}
${call ? `<div class="td-ph">${phoneButtons(l.contacts || {})}</div>` : ''}</div>
<div class="td-a"><button class="btn sm pri" data-act="td-go" data-tab="${main[0]}">${icon(main[1], 14)}${main[2]}</button>${text ? `<button class="btn sm" data-act="td-copy">${icon('copy', 14)}Копировать</button>` : ''}${did}${menuBtn('td-later', 'Отложить', off, true)}</div></li>`;
}
const menuBtn = (act, name, off, ghost) => `<div class="menu-w"><button class="btn sm${ghost ? ' ghost' : ''}" data-act="${act}" aria-haspopup="menu" aria-expanded="false" ${off}>${icon(ghost ? 'clock' : 'check', 14)}${name}</button></div>`;

function rules() {
  const s = state.settings || {};
  const d = Number(s.followupDays) || 3;
  const days = `${d} ${plural(d, 'день', 'дня', 'дней')}`;
  return `<details class="td-rules" ${rulesOpen ? 'open' : ''}><summary data-act="td-rules">Откуда берутся дела</summary><dl>
<dt>Ответить</dt><dd>Заведение ответило или оставило заявку на демо, а вы ещё не отметили свой ответ.</dd>
<dt>Заказы</dt><dd>Клиент согласился, и следующий шаг за вами, или он молчит 3 дня. Ещё подошла оплата за обслуживание или не открывается сайт клиента.</dd>
<dt>Горячие</dt><dd>После вашего сообщения демо открывали хотя бы два раза или меняли на нём сайт под себя, но за 3 часа не ответили. Напишете или позвоните, и заведение уйдёт из списка, пока демо не откроют снова. Кто именно открывал, программа не знает: это мог быть сотрудник или вы сами с другого телефона.</dd>
<dt>Есть повод написать</dt><dd>Программа следит за картами и нашла свежий отзыв, где не смогли дозвониться или записаться, либо заведение недавно появилось в 2ГИС. Включается в <a href="#/settings?s=search">настройках поиска</a>. Повод держится две недели.</dd>
<dt>Позвонить</dt><dd>Демо открыли после вашего сообщения, но за 3 часа не ответили. Или напоминания кончились, а ответа нет. Или вы сами отложили звонок.</dd>
<dt>Напомнить</dt><dd>После сообщения прошло ${days}, ответа нет. Второе напоминание через вдвое больший срок. Срок и число напоминаний меняются в <a href="#/settings?s=messages">настройках</a>.</dd>
<dt>Довести начатое</dt><dd>Больше суток назад взяли в работу или сделали демо, но не написали.</dd>
<dt>Не считается</dt><dd>Первые ${AUTO_OPENS} открытия демо и открытия сразу после публикации: сайт проверяют автоматы, это не клиент. Отказы и чёрный список сюда не попадают.</dd></dl></details>`;
}

async function mark(id, body, msg) {
  if (busy.has(id)) return;
  busy.add(id);
  try {
    upsert(await api(`/api/leads/${id}/duty`, { body }));
    toastAction(msg, 'Вернуть', async () => {
      try { upsert(await api(`/api/leads/${id}/duty`, { body: { act: 'undo' } })); } catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    busy.delete(id);
    schedule();
  }
}

function toggleMenu(b, items) {
  const w = b.parentElement;
  const was = !!$('.menu', w);
  closeMenus();
  if (was) return;
  b.setAttribute('aria-expanded', 'true');
  w.insertAdjacentHTML('beforeend', `<div class="menu" role="menu">${items.map(([v, name, note]) => `<button role="menuitem" data-act="${b.dataset.act}-pick" data-v="${v}">${name}${note ? `<span class="muted">${note}</span>` : ''}</button>`).join('')}</div>`);
  const m = $('.menu', w);
  // у нижнего края окна меню открывается вверх
  if (m.getBoundingClientRect().bottom > innerHeight - 8) m.classList.add('up');
  m.querySelector('button').focus();
}

function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b || !root.contains(b)) return;
  const act = b.dataset.act, v = b.dataset.v;
  const li = b.closest('.td-row');
  const id = li?.dataset.id, kind = li?.dataset.kind;
  switch (act) {
    case 'td-more': open.has(v) ? open.delete(v) : open.add(v); return paint();
    case 'td-rules': rulesOpen = !b.parentElement.open; return;
    case 'td-open': return openDrawer(id, b.dataset.tab);
    case 'td-go': {
      const l = state.leads.get(id), h = kind === 'hot' && b.dataset.tab === 'msg' && hotOf(l);
      // готовый текст сразу в поле, уходит только по кнопке «Отправить»
      if (h) offerText(l, hotText(l, state.settings || {}, h));
      return openDrawer(id, b.dataset.tab);
    }
    case 'td-copy': return copyText(hotText(state.leads.get(id), state.settings || {}));
    case 'td-answered': return mark(id, { act: 'answered' }, 'Отмечено: вы ответили');
    case 'td-written': {
      const l = state.leads.get(id);
      return mark(id, { act: 'written', variant: (l?.touches || []).length ? 'followup' : l?.lastVariant || '' }, 'Отмечено: вы написали');
    }
    case 'td-call': return toggleMenu(b, CALLS);
    case 'td-later': return toggleMenu(b, LATER);
    case 'td-call-pick': closeMenus(); return mark(id, { act: 'called', result: v }, `Звонок записан: ${CALLS.find((x) => x[0] === v)[1].toLowerCase()}`);
    case 'td-later-pick': closeMenus(); return mark(id, { act: 'later', days: Number(v), kind }, `Отложено ${LATER.find((x) => x[0] === Number(v))[1].toLowerCase()}`);
  }
}
