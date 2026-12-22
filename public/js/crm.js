import { $, icon, plural } from './util.js';
import { state, on } from './state.js';
import { createLeadsView } from './leadsview.js';
import { openAddLead, openImport } from './modals.js';

let root;

const view = createLeadsView({
  name: 'crm',
  modes: ['board', 'cards', 'table', 'map'],
  modeKey: 'crmMode',
  sortKey: 'crmSort',
  pool: () => [...state.leads.values()],
  empty: () => `<div class="empty wide"><h2>В воронке пока пусто</h2>
<ol class="steps3">
<li><span class="step-n">1</span><div><b>Найти</b><p>Во вкладке «Поиск» выберите город и нишу. Найденные заведения сразу попадают сюда в колонку «Новые».</p></div></li>
<li><span class="step-n">2</span><div><b>Выбрать</b><p>Перетаскивайте карточки по колонкам или отмечайте галочками и меняйте статус пачкой.</p></div></li>
<li><span class="step-n">3</span><div><b>Сделать демо и написать</b><p>В карточке заведения: «Сделать демо», потом вкладка «Сообщение».</p></div></li>
</ol>
<div class="row"><a class="btn pri" href="#/search">${icon('search')}К поиску</a><button class="btn" data-act="c-add">Добавить вручную</button><button class="btn ghost" data-act="c-import">Импорт списком</button></div></div>`,
});

export function mountCrm(el, initial = {}) {
  root = el;
  if ('status' in initial) view.filters.status = initial.status || '';
  if ('due' in initial) view.filters.due = !!initial.due;
  root.innerHTML = `<div class="head"><h1>Воронка</h1><span class="sub" id="c-sub"></span>
<a class="btn" href="#/raid" title="Маршрут по заведениям одной улицы и листовки с кодом на их демо">${icon('map')}Рейд по улице</a><button class="btn" data-act="c-import">${icon('upload')}Импорт</button><button class="btn pri" data-act="c-add">${icon('plus')}Добавить</button></div>
<div class="lv-host" id="c-lv"></div>`;
  root.addEventListener('click', onClick);
  if ((initial.status || initial.due) && state.prefs.crmMode === 'board') state.prefs.crmMode = 'table';
  view.mount($('#c-lv', root));
  sub();
}
function sub() {
  const s = root?.isConnected && $('#c-sub', root);
  if (s) s.textContent = `${state.leads.size} ${plural(state.leads.size, 'заведение', 'заведения', 'заведений')} в базе`;
}
on('lead', sub);
on('leads', sub);

function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b || !root.contains(b)) return;
  if (b.dataset.act === 'c-add') openAddLead();
  else if (b.dataset.act === 'c-import') openImport();
}
