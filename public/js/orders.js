// Страница «Заказы»: на каком шаге каждый заказ, пришли ли деньги, и клиенты на обслуживании.
import { esc, icon, toast, plural } from './util.js';
import { state, on } from './state.js';
import { ordersList, orderAction, money, careDue, siteLine } from './order.js';
import { openDrawer } from './drawer.js';

let root = null, showDone = false;

const name = (l) => `<button type="button" class="or-n" data-open="${l.id}">${esc(l.name)}</button>`;

function orderRow({ l, st }) {
  const m = st.money, cur = st.current;
  const hot = st.late || st.nudge;
  const btn = !cur ? '' : ['prepay', 'final'].includes(cur.id)
    ? `<button class="btn sm" data-act="ord-paid" data-v="${cur.id}" data-lead="${l.id}">${icon('check', 14)}Деньги пришли</button>`
    : cur.id === 'materials' ? `<button class="btn sm" data-open="${l.id}">Список</button>`
    : `<button class="btn sm" data-act="ord-mark" data-key="${cur.key}" data-lead="${l.id}">${icon('check', 14)}${esc(cur.act)}</button>`;
  return `<li><div class="or-who">${name(l)}<span class="muted small">${esc(l.city || '')}</span></div>
<div class="or-step"><div class="or-bar" role="img" aria-label="Шагов пройдено: ${st.doneCount} из ${st.steps.length}">${st.steps.map((x) => `<i class="${x.done ? 'done' : x === cur ? 'cur' : ''}" title="${esc(x.name)}"></i>`).join('')}</div>
<span class="${hot ? 'or-hot' : 'sec'}">${st.done ? 'Заказ закрыт' : esc(st.todo)}${st.nudge ? `, ждёте ${st.waitDays} ${plural(st.waitDays, 'день', 'дня', 'дней')}` : ''}</span></div>
<div class="or-sum"><b class="mono ${m.price && !m.left ? 'good' : ''}">${money(m.paid)}</b><span class="muted small">из ${money(m.price)}</span></div>
<div class="or-act">${btn}</div></li>`;
}

function careRow({ l, c }) {
  const site = siteLine(l, c);
  return `<li><div class="or-who">${name(l)}<span class="muted small">${esc(c.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span></div>
<div class="or-step"><span class="${c.state === 'ok' ? 'sec' : 'or-hot'}">${careDue(c)}</span><span class="small or-site ${site.cls}"><i class="dot ${site.cls}"></i>${esc(site.text)}</span></div>
<div class="or-sum"><b class="mono">${money(c.rate)}</b><span class="muted small">в месяц</span></div>
<div class="or-act"><button class="btn sm" data-act="care-paid" data-lead="${l.id}">${icon('check', 14)}Оплатил месяц</button></div></li>`;
}

function render() {
  if (!root?.isConnected) return;
  const { orders, care } = ordersList();
  const active = orders.filter((x) => !x.st.done), done = orders.filter((x) => x.st.done);
  // сверху то, что горит, дальше по давности
  const heat = (x) => (x.st.late ? 3 : x.st.nudge ? 2 : x.st.current.mine ? 1 : 0);
  active.sort((a, b) => heat(b) - heat(a) || a.st.since - b.st.since);
  done.sort((a, b) => b.st.since - a.st.since);
  const down = (x) => (x.l.uptime?.ok === false && x.l.uptime.url === x.c.url ? 1 : 0);
  care.sort((a, b) => down(b) - down(a) || a.c.next - b.c.next);
  const wait = active.reduce((a, x) => a + x.st.money.left, 0), monthly = care.reduce((a, x) => a + x.c.rate, 0);
  const body = root.querySelector('[data-orders]');
  body.innerHTML = `
<section><div class="or-h"><h2>В работе</h2>${active.length ? `<span class="muted small">осталось получить <b class="mono">${money(wait)}</b></span>` : ''}</div>
${active.length ? `<ul class="or">${active.map(orderRow).join('')}</ul>` : `<div class="box or-empty"><p class="sec">Клиент сказал «да»? Откройте его карточку, вкладка «Сделка», и нажмите «Клиент согласен, собрать документы». Заказ появится здесь.</p><div><a class="btn" href="#/crm">${icon('board')}К воронке</a></div></div>`}
${done.length ? `<button class="btn sm ghost" data-done aria-expanded="${showDone}">${showDone ? 'Скрыть закрытые' : `Закрытые заказы: ${done.length}`}</button>${showDone ? `<ul class="or">${done.map(orderRow).join('')}</ul>` : ''}` : ''}</section>
<section><div class="or-h"><h2>На обслуживании</h2>${care.length ? `<span class="muted small">в месяц <b class="mono">${money(monthly)}</b></span>` : ''}</div>
${care.length ? `<ul class="or">${care.map(careRow).join('')}</ul>` : '<div class="box or-empty"><p class="sec">Здесь будут клиенты, которые платят каждый месяц. Отметьте клиента кнопкой «На обслуживании» в карточке, вкладка «Сделка».</p></div>'}</section>`;
}

export function mountOrders(el) {
  root = el;
  root.innerHTML = '<div class="head"><h1>Заказы</h1></div><div class="or-page" data-orders></div>';
  root.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]');
    if (o) return openDrawer(o.dataset.open, 'deal', o);
    if (e.target.closest('[data-done]')) { showDone = !showDone; return render(); }
    const b = e.target.closest('[data-act][data-lead]');
    if (!b) return;
    try {
      await orderAction(b, b.dataset.lead);
    } catch (err) {
      b.disabled = false;
      toast(err.message, 'err');
    }
  });
  render();
}
on('lead', render);
on('leads', render);
on('settings', render);
