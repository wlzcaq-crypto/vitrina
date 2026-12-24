import { $, icon, esc } from './util.js';
import { state, boot, on, providerInfo, isDue } from './state.js';
import { mountSearch } from './search.js';
import { mountCrm } from './crm.js';
import { mountSettings } from './settings.js';
import { bindGlobalActions, closeDrawer, openDrawer } from './drawer.js';
import { mountToday, todayCount } from './today.js';
import { initFx, setNum, enterView } from './fx.js';
import { initSend } from './send.js';
import { initHubPoll } from './hubpoll.js';
import { initScout } from './scout.js';
import { initBulkDemo } from './bulkdemo.js';
import { initUpdate } from './update.js';
import { initTerms } from './terms.js';
import { showLocked, watchLock } from './locked.js';
import { initAssistant } from './assistant.js';
import { initOutreach } from './outreach.js';
import { showRecovered } from './backups.js';
import { initCare, ordersCount } from './order.js';
const closeBuilder = () => import('./builder.js').then((m) => m.closeBuilder()).catch(() => {});

const ROUTES = { today: 'Сегодня', search: 'Поиск', crm: 'Воронка', orders: 'Заказы', stats: 'Статистика', phone: 'Сайты на телефоне', raid: 'Рейд по улице', settings: 'Настройки' };
const HINTS = { today: 'Кому ответить, позвонить и напомнить', search: 'Найти заведения без сайта', crm: 'Статусы, демо и переписка', orders: 'Путь от согласия до оплаты и клиенты на обслуживании', stats: 'Что продаёт лучше: ниши, тексты, деньги', phone: 'Как сайты заведений работают на телефоне: проблемы по всем', settings: 'Реквизиты, поиск, рассылка, бот, ключи' };

function shell() {
  $('#app').innerHTML = `<div class="app"><aside class="side">
<div class="brand"><svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#232325"/><path d="M6 10h20v4H6z" fill="#e8a33d"/><rect x="7" y="16" width="18" height="9" fill="none" stroke="#ededed" stroke-width="2"/></svg><span>Витрина</span></div>
<a class="nav-i" href="#/today" data-r="today" title="${HINTS.today}">${icon('today', 18)}<span>Сегодня</span><span class="n" id="n-today"></span></a>
<a class="nav-i" href="#/search" data-r="search" title="${HINTS.search}">${icon('search', 18)}<span>Поиск</span></a>
<a class="nav-i" href="#/crm" data-r="crm" title="${HINTS.crm}">${icon('board', 18)}<span>Воронка</span><span class="n" id="n-all"></span></a>
<a class="nav-i" href="#/orders" data-r="orders" title="${HINTS.orders}">${icon('wallet', 18)}<span>Заказы</span><span class="n" id="n-orders"></span></a>
<a class="nav-i" href="#/stats" data-r="stats" title="${HINTS.stats}">${icon('chart', 18)}<span>Статистика</span></a>
<a class="nav-i" href="#/phone" data-r="phone" title="${HINTS.phone}">${icon('phoneui', 18)}<span>Сайты на телефоне</span></a>
<a class="nav-i due-i" href="#/crm?due=1" data-r="due" title="Не ответили на сообщение: пора написать ещё раз" hidden>${icon('bell', 18)}<span>Напомнить</span><span class="n" id="n-due"></span></a>
<a class="nav-i" href="#/settings" data-r="settings" title="${HINTS.settings}">${icon('sliders', 18)}<span>Настройки</span></a>
<div class="side-h">Статусы</div><div id="funnel"></div>
<div class="side-foot" id="side-foot"></div></aside><div class="view-wrap"><p class="side-off" id="side-off" role="status" hidden></p><main class="main" id="main-view"></main></div></div>`;
  counts();
}

function counts() {
  const by = {};
  for (const l of state.leads.values()) by[l.status] = (by[l.status] || 0) + 1;
  const all = $('#n-all');
  if (all) setNum(all, state.leads.size || '');
  const td = $('#n-today');
  if (td) setNum(td, todayCount() || '');
  const f = $('#funnel');
  const list = state.statuses;
  if (f && f.children.length !== list.length)
    f.innerHTML = list.map((s) => `<a class="fun ${s.id}" href="#/crm?status=${s.id}" data-s="${s.id}"><i></i>${s.name}<span class="n"></span></a>`).join('');
  if (f) for (const a of f.children) setNum(a.querySelector('.n'), by[a.dataset.s] || 0);
  const due = [...state.leads.values()].filter(isDue).length;
  const di = $('.due-i');
  if (di) {
    di.hidden = !due;
    setNum($('#n-due'), due);
  }
  const no = $('#n-orders');
  if (no) {
    const o = ordersCount();
    setNum(no, o.urgent || o.total || '');
    no.classList.toggle('hot', !!o.urgent);
    no.title = o.urgent ? 'Требуют внимания' : 'Заказы и клиенты на обслуживании';
  }
  const s = state.settings;
  const foot = $('#side-foot');
  const prov = providerInfo(s.provider || 'yandex');
  if (foot) foot.innerHTML = `<div><i class="dot ${prov.available ? 'ok' : 'warn'}"></i>Поиск: ${prov.name}${prov.available ? '' : ', недоступен'}</div><div><i class="dot ${s.has.ai ? 'ok' : ''}"></i>${s.has.ai ? esc(s.ai?.name || 'ИИ') + ' подключён' : 'Нейросеть не подключена'}</div><div><i class="dot ${s.has.vercelToken ? 'ok' : ''}"></i>${s.has.vercelToken ? 'Vercel подключён' : 'Vercel не подключён'}</div>`;
}

function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  // открыли программу: сразу список дел, а пока база пустая, поиск
  const r = ROUTES[path] ? path : state.leads.size ? 'today' : 'search';
  const params = new URLSearchParams(qs || '');
  closeDrawer();
  if ($('#builder-root .builder')) closeBuilder();
  const old = $('#main-view');
  const fresh = document.createElement('main');
  fresh.className = 'main';
  old.replaceWith(fresh);
  fresh.id = 'main-view';
  document.body.dataset.route = r;
  const navR = r === 'crm' && params.get('due') ? 'due' : r === 'raid' ? 'crm' : r;
  document.querySelectorAll('.nav-i').forEach((a) => a.classList.toggle('on', a.dataset.r === navR));
  document.querySelectorAll('.fun').forEach((a) => a.classList.toggle('on', r === 'crm' && a.dataset.s === params.get('status')));
  if (r === 'today') mountToday(fresh);
  else if (r === 'search') mountSearch(fresh);
  else if (r === 'crm') mountCrm(fresh, { status: params.get('status') || '', due: params.get('due') === '1' });
  else if (r === 'orders') import('./orders.js').then((m) => m.mountOrders(fresh)).catch((e) => (fresh.innerHTML = `<div class="empty"><h2>Заказы не загрузились</h2><p>${esc(e.message)}</p></div>`));
  else if (r === 'stats') import('./stats.js').then((m) => m.mountStats(fresh)).catch((e) => (fresh.innerHTML = `<div class="empty"><h2>Статистика не загрузилась</h2><p>${esc(e.message)}</p></div>`));
  else if (r === 'phone') import('./sitecheck.js').then((m) => m.mountProblems(fresh)).catch((e) => (fresh.innerHTML = `<div class="empty"><h2>Страница не загрузилась</h2><p>${esc(e.message)}</p></div>`));
  else if (r === 'raid') import('./raid.js').then((m) => m.mountRaid(fresh)).catch((e) => (fresh.innerHTML = `<div class="empty"><h2>Страница не загрузилась</h2><p>${esc(e.message)}</p></div>`));
  else mountSettings(fresh, params.get('s') || '');
  enterView(fresh);
  document.title = `${ROUTES[r]}: Витрина`;
  // ссылка из расширения: #/crm?lead=<id>&tab=msg открывает карточку
  const lid = params.get('lead');
  if (lid && state.leads.has(lid)) setTimeout(() => openDrawer(lid, params.get('tab') || 'overview'), 60);
}

(async () => {
  try {
    await boot();
  } catch (e) {
    if (e.status === 423) return showLocked();
    $('#app').innerHTML = `<div class="empty"><h2>Не удалось загрузить данные</h2><p>${esc(e.message)}</p></div>`;
    return;
  }
  shell();
  initFx();
  initSend();
  initUpdate();
  initHubPoll();
  initScout();
  initAssistant();
  initBulkDemo();
  initOutreach();
  initCare();
  showRecovered();
  bindGlobalActions();
  on('lead', counts);
  on('leads', counts);
  on('settings', counts);
  window.addEventListener('hashchange', route);
  // WebView2 в окне программы иногда не перерисовывает часть окна после разворачивания на весь экран
  // (справа остаётся пустая полоса, меню «обрезано»). После изменения размера заставляем перерисовать всё.
  let rpT = 0;
  const repaint = () => {
    clearTimeout(rpT);
    rpT = setTimeout(() => {
      const a = document.querySelector('.app');
      if (!a) return;
      a.style.transform = 'translateZ(0)';
      void a.offsetWidth;
      requestAnimationFrame(() => requestAnimationFrame(() => { a.style.transform = ''; }));
    }, 150);
  };
  window.__vitrinaRepaint = repaint;
  window.addEventListener('resize', repaint);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && repaint());
  window.addEventListener('focus', repaint);
  // Esc при раскрытом списке закрывает только список, а не карточку или окно под ним (вид списков: css/select.css)
  const listOpen = CSS.supports('selector(select:open)') ? () => document.querySelector('select:open') : () => null;
  window.addEventListener('keydown', (e) => e.key === 'Escape' && listOpen() && e.stopImmediatePropagation(), true);
  route();
  await initTerms();
  watchLock();
  // напоминания наступают по часам, а не только от событий
  setInterval(counts, 60e3);
})();
