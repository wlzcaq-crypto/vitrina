// «Цель по продажам»: карточка в «Статистике» и строка на экране «Сегодня». Расчёт: sales-goal.js.
import { esc, api, toast, icon, plural } from './util.js';
import { state, emit } from './state.js';
import { ost, bulkSend, refreshOutreach } from './outreach.js';
import { planGoal, whoFirst, START } from './sales-goal.js';
import { CH_LABEL } from './reply-stats.js';

const goalOf = () => Math.max(0, Number(state.settings?.salesGoal) || 0);
const sales = (n) => `${n} ${plural(n, 'продажа', 'продажи', 'продаж')}`;
const msg = (n) => `${n} ${plural(n, 'сообщение', 'сообщения', 'сообщений')}`;
const ten = (n) => (n < 30 ? n : Math.round(n / 10) * 10);
let open = false; // список «кому писать» раскрыт

/** Сколько новых сообщений в день пропустят лимиты рассылки. 0: ещё не знаем */
function dayLimit() {
  const c = ost?.settings;
  if (!c) return 0;
  const on = Object.keys(CH_LABEL).filter((k) => c.logged?.[k]);
  return on.length ? Math.min(c.daily, on.reduce((n, k) => n + (c.perDay?.[k] || 0), 0)) : c.daily;
}
function data() {
  const list = [...state.leads.values()];
  const p = planGoal(list, goalOf(), { limit: dayLimit() });
  // с порядком мессенджеров рассылки: первым тот, куда программа правда напишет
  const on = ost?.settings?.order?.filter((k) => ost.settings.logged?.[k]);
  const who = whoFirst(list, { order: on?.length ? on : undefined, kinds: state.kinds });
  const batch = Math.max(0, Math.min((p.tooMuch ? p.limit : p.perDay) - p.today, who.length));
  return { p, who, batch };
}

const input = (v) => `<label class="goal-in"><span>Хочу</span><input class="inp mono" type="number" min="1" max="50" step="1" inputmode="numeric" data-goal value="${v || ''}" placeholder="3" aria-label="Продаж в месяц"><span>${v ? plural(v, 'продажу', 'продажи', 'продаж') : 'продажи'} в месяц</span></label>`;

export function goalCard() {
  const g = goalOf();
  if (!g) return `<section class="st-card goal"><h2>Цель по продажам</h2><p class="sec">Впишите, сколько продаж хотите в месяц. Программа посчитает по вашим ответам и отказам, сколько писать в день и кому сначала.</p><div class="row">${input(0)}<button class="btn pri" data-goal-act="save">Посчитать</button></div></section>`;
  const { p, who, batch } = data();
  const f = p.funnel;
  const spread = `Скорее всего, понадобится от ${ten(p.low)} до ${ten(p.high)}.`;
  const basis = f.sent || f.closed
    ? `Учтено: ${msg(f.sent)} старше 3 дней, ${f.replied} ${plural(f.replied, 'ответ', 'ответа', 'ответов')}, ${f.refused} ${plural(f.refused, 'отказ', 'отказа', 'отказов')}, ${sales(f.won)}.`
    : 'Своих ответов пока нет.';
  const how = p.own
    ? `${basis} ${spread}`
    : `<b>Расчёт приблизительный, данных мало.</b> ${basis} Пока программа добавляет осторожный ориентир: ${START.replied} ответов на ${START.sent} сообщений и 1 продажа из ${START.closed / START.won} ответов. Чем больше отправите, тем точнее станет. ${spread}`;
  const list = who.slice(0, Math.max(batch, 5));
  return `<section class="st-card goal"><div class="goal-h"><h2>Цель по продажам</h2>${input(g)}</div>
<div class="goal-n"><div><b class="mono">${p.perDay}</b><span>${plural(p.perDay, 'новое сообщение', 'новых сообщения', 'новых сообщений')} в день</span></div>
<div><b class="mono">${p.today}</b><span>отправлено сегодня</span></div>
<div><b class="mono">${p.done} из ${g}</b><span>продаж за 30 дней</span></div>
<div><b class="mono">${who.length}</b><span>${plural(who.length, 'заведение', 'заведения', 'заведений')} в базе, кому ещё не писали</span></div></div>
${f.talking ? `<p class="sec">Уже отвечают и ждут вас: ${f.talking}. До продажи им ближе всего, <a href="#/crm?status=replied">начните с них</a>.</p>` : ''}
${p.tooMuch ? `<p class="small warn">Лимиты рассылки пропустят только ${p.limit} в день, это примерно ${p.reach < 1 ? 'меньше одной продажи' : `${Math.round(p.reach * 10) / 10} продажи`.replace('.', ',')} в месяц. Поднимать лимиты опасно: мессенджер может ограничить номер. Надёжнее звонить тем, кто открыл демо, и отвечать быстрее.</p>` : ''}
${who.length < p.perDay * 7 ? `<p class="small warn">Заведений в базе хватит ${who.length < p.perDay ? 'меньше чем на день' : `примерно на ${Math.floor(who.length / p.perDay)} дн.`} <a href="#/search">Найти ещё</a></p>` : ''}
${who.length ? `<div class="row">${batch ? `<button class="btn pri" data-goal-act="send">${icon('send', 16)}Написать ${batch} ${plural(batch, 'лучшему', 'лучшим', 'лучшим')}</button>` : '<span class="ok">На сегодня хватит</span>'}<button class="btn" data-goal-act="who" aria-expanded="${open}">${open ? 'Скрыть список' : 'Кому писать сначала'}</button></div>
${open ? `<ol class="goal-who">${list.slice(0, 30).map((x) => { const l = state.leads.get(x.id); return `<li><a href="#" data-goal-open="${esc(x.id)}">${esc(l.name)}</a><span class="muted small">${esc(CH_LABEL[x.ch])} · ${esc(x.why.join(' · '))}</span></li>`; }).join('')}</ol>` : ''}` : ''}
<p class="muted small">${how} Напоминания сюда не входят, но лимит рассылки тоже тратят.</p></section>`;
}

/** Одна строка для «Сегодня» */
export function goalLine() {
  if (!state.leads.size) return '';
  const g = goalOf();
  if (!g) return `<div class="td-goal"><span>Задайте цель по продажам, и программа посчитает, сколько писать в день.</span><a class="btn sm" href="#/stats">Задать цель</a></div>`;
  const { p, batch } = data();
  return `<div class="td-goal"><span><b>Цель: ${sales(g)} в месяц.</b> За 30 дней ${p.done}. Сегодня написано ${p.today} из ${p.perDay}${p.own ? '' : ' (приблизительно)'}.</span>${batch ? `<button class="btn sm" data-goal-act="send">${icon('send', 14)}Написать ${batch}</button>` : ''}<a class="btn sm ghost" href="#/stats">Расчёт</a></div>`;
}

async function save(v) {
  const n = Math.min(50, Math.max(0, Math.round(Number(v) || 0)));
  if (n === goalOf()) return;
  try {
    const r = await api('/api/settings', { method: 'PUT', body: { salesGoal: n } });
    state.settings.salesGoal = r.salesGoal ?? n;
    emit('settings');
  } catch (e) { toast(e.message, 'err'); }
}

/** Клики и ввод внутри root. redraw: перерисовать экран */
export function bindGoal(root, redraw) {
  if (!ost) refreshOutreach().then(redraw);
  root.addEventListener('change', async (e) => { if (e.target.matches('[data-goal]')) { await save(e.target.value); redraw(); } });
  root.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-goal-open]');
    if (o) { e.preventDefault(); return (await import('./drawer.js')).openDrawer(o.dataset.goalOpen, 'msg'); }
    const b = e.target.closest('[data-goal-act]');
    if (!b) return;
    if (b.dataset.goalAct === 'save') {
      const v = Number(root.querySelector('[data-goal]').value);
      if (!(v >= 1)) return toast('Впишите число продаж, например 3', 'err');
      await save(v); return redraw();
    }
    if (b.dataset.goalAct === 'who') { open = !open; return redraw(); }
    // окно авторассылки со списком: ничего не уйдёт, пока человек не нажмёт «Запустить»
    if (b.dataset.goalAct === 'send') { const { who, batch } = data(); return bulkSend(who.slice(0, batch).map((x) => x.id)); }
  });
}
