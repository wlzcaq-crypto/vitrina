// Список заведений с фильтрами, выделением и массовыми действиями.
// Используется в поиске (карточки и таблица) и в воронке (доска, карточки, таблица).
import { $, $$, esc, icon, toast, plural, syncList, debounce } from './util.js';
import { setNum } from './fx.js';
import { state, savePrefs, on, patch, upsert, bulkDelete, bulkStatus, hasMessenger, isDue, blockMany } from './state.js';
import { leadCard, leadRow, miniCard, leadSig } from './cards.js';
import { confirmModal, pickModal } from './modals.js';
import { openBulkDemo } from './bulkdemo.js';
import { phoneHas } from './phone-find.js';
import { flyerOut } from './raid-rules.js';

const BOOKING_CHIPS = [['online','Без любой онлайн-записи'],['yclients','Без YCLIENTS'],['dikidi','Без DIKIDI'],['maps','Без записи в Картах']];
const BOOKING_KEYS = BOOKING_CHIPS.map(([k]) => k);

export const PRES = [
  ['', 'Все', () => true],
  ['nosite', 'Нет сайта', (l) => ['nothing', 'phone', 'socials'].includes(l.presence)],
  ['socials', 'Только соцсети', (l) => l.presence === 'socials'],
  ['phone', 'Только телефон', (l) => l.presence === 'phone'],
  ['bad', 'Плохой сайт', (l) => ['site_bad', 'site_dead'].includes(l.presence)],
];
const presFn = (k) => (PRES.find((p) => p[0] === k) || PRES[0])[2];
const SORTS = [
  ['potential', 'По потенциалу'],
  ['rating', 'По рейтингу'],
  ['reviews', 'По отзывам'],
  ['new', 'Сначала новые'],
  ['name', 'По названию'],
];
const SORT_FN = {
  potential: (a, b) => b.potential - a.potential || b.reviews - a.reviews,
  rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
  reviews: (a, b) => b.reviews - a.reviews,
  new: (a, b) => b.createdAt - a.createdAt,
  name: (a, b) => a.name.localeCompare(b.name, 'ru'),
};
// закреплённые всегда сверху (последний закреплённый выше), дальше выбранная сортировка
const byPin = (fn) => (a, b) => (b.pinned || 0) - (a.pinned || 0) || fn(a, b);
const MODE_META = { board: ['board', 'Доска'], cards: ['grid', 'Карточки'], table: ['table', 'Таблица'], map: ['map', 'Карта'] };
// Сколько карточек рисовать сразу. Остальные дорисовываются, когда до конца списка остаётся около двух экранов.
const PAGE = { board: 20, cards: 24, table: 40 };
const filtersByView = {};
const n = (x, a, b, c) => `${x} ${plural(x, a, b, c)}`;

/**
 * opts: { name, pool: () => leads, modes: ['cards','table'] | ['board','cards','table'], modeKey, sortKey,
 *         tools: () => html (доп. кнопки слева в панели), empty: (kind) => html, initial: { status } }
 */
export function createLeadsView(opts) {
  const f = (filtersByView[opts.name] ||= { online: false, yclients: false, dikidi: false, maps: false, q: '', pres: '', msg: false, due: false, kind: '', status: '', minRating: 0 });
  const sel = new Set();
  let root = null, vis = [], lastPick = null, raf = 0, firstPaint = true, animateNext = false;
  const narrow = () => window.matchMedia('(max-width: 640px)').matches;
  const mode = () => {
    const m = opts.modes.includes(state.prefs[opts.modeKey]) ? state.prefs[opts.modeKey] : opts.modes[0];
    return m === 'table' && narrow() ? 'cards' : m; // на телефоне таблица не помещается
  };
  let fbOpen = false;
  const limits = new Map(); // контейнер списка -> сколько карточек в нём нарисовано
  let lists = []; // [{ box, scroller, items, opts }]: что показано сейчас и сколько всего
  const sortKey = () => state.prefs[opts.sortKey] || 'potential';

  function filtered(ignorePres = false) {
    const q = f.q.trim().toLowerCase();
    return opts.pool().filter(
      (l) =>
        (ignorePres || presFn(f.pres)(l)) &&
        BOOKING_KEYS.every((k) => !f[k] || l.availability?.[k] === false) &&
        (!f.msg || hasMessenger(l)) &&
        (!f.due || isDue(l)) &&
        (!f.kind || l.kind === f.kind) &&
        (!f.status || mode() === 'board' || l.status === f.status) &&
        (!f.minRating || (l.rating || 0) >= f.minRating) &&
        (!q || `${l.name} ${l.address || ''} ${l.city || ''} ${(l.rubrics || []).join(' ')} ${l.notes || ''}`.toLowerCase().includes(q) || phoneHas(q, l.contacts?.phones || [])),
    );
  }

  function mount(el) {
    closeMenu();
    root = el;
    firstPaint = true;
    sel.clear();
    lastPick = null;
    state.selection = () => (root?.isConnected ? [...sel] : []); // для чата-помощника
    root.classList.add('lv');
    root.innerHTML = `<div class="fbar" data-fbar></div><div class="lv-body" data-body></div><div class="selbar" data-selbar hidden></div>`;
    root.addEventListener('scroll', (e) => {
      const l = lists.find((x) => x.scroller === e.target);
      if (l) grow(l);
    }, { passive: true, capture: true });
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', debounce((e) => {
      if (e.target.matches('[data-f=q]')) {
        f.q = e.target.value;
        render(true);
      }
    }, 140));
    renderBar();
    render(true);
  }

  function renderBar() {
    const m = mode();
    const kinds = Object.entries(state.kinds);
    $('[data-fbar]', root).classList.toggle('open', fbOpen);
    $('[data-fbar]', root).innerHTML = `
<div class="fb-row">
${opts.tools ? opts.tools() : ''}
<label class="srch">${icon('search', 14)}<input class="inp" data-f="q" placeholder="Название, телефон, адрес" value="${esc(f.q)}" aria-label="Поиск по базе"><span class="kbd" title="Нажмите «/», чтобы перейти к поиску">/</span></label>
<div class="chips" data-pres>${PRES.map(([k, name]) => `<button class="chip ${f.pres === k ? 'on' : ''}" data-act="f-pres" data-v="${k}">${name}<span class="cnt" data-cnt="${k}"></span></button>`).join('')}
<button class="chip ${f.msg ? 'on' : ''}" data-act="f-msg" title="Есть Telegram, WhatsApp, MAX или VK">Есть мессенджер<span class="cnt" data-cnt="msg"></span></button>
${opts.name === 'crm' ? `<button class="chip due ${f.due ? 'on' : ''}" data-act="f-due" title="Не ответили на сообщение: пора написать ещё раз">${icon('bell', 12)}Пора напомнить<span class="cnt" data-cnt="due"></span></button>` : ''}</div>
<button class="btn sm fb-more" data-act="f-more" aria-expanded="${fbOpen}">${icon('filter', 14)}Ещё фильтры</button>
</div>
<div class="fb-row" role="group" aria-label="Онлайн-запись">
<span class="muted small">Запись:</span>
${BOOKING_CHIPS.map(([k,label]) => `<button type="button" class="chip ${f[k] ? 'on' : ''}" aria-pressed="${f[k]}" data-act="f-absent" data-v="${k}">${label}</button>`).join('')}
</div>
<div class="fb-row r2">
<select class="sel sm" data-f="kind" aria-label="Ниша"><option value="">Все ниши</option>${kinds.map(([k, v]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
${m === 'board' ? '' : `<select class="sel sm" data-f="status" aria-label="Статус"><option value="">Все статусы</option>${state.statuses.map((s) => `<option value="${s.id}" ${f.status === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`}
<select class="sel sm" data-f="minRating" aria-label="Рейтинг"><option value="0">Любой рейтинг</option>${[4, 4.3, 4.5, 4.7].map((v) => `<option value="${v}" ${f.minRating === v ? 'selected' : ''}>от ${String(v).replace('.', ',')}</option>`).join('')}</select>
<select class="sel sm" data-f="sort" aria-label="Сортировка">${SORTS.map(([v, name]) => `<option value="${v}" ${sortKey() === v ? 'selected' : ''}>${name}</option>`).join('')}</select>
${hasFilters() ? `<button class="btn ghost sm" data-act="f-reset">Сбросить</button>` : ''}
<span class="grow"></span>
<span class="muted shown" data-shown></span>
${m === 'board' ? '' : `<button class="btn ghost sm" data-act="sel-all" title="Отметить все карточки, которые сейчас видны под фильтрами">Выбрать все</button>`}
${opts.modes.length > 1 ? `<div class="seg icons" role="group" aria-label="Вид">${opts.modes.map((x) => `<button data-act="mode" data-v="${x}" class="${m === x ? 'on' : ''}" title="${MODE_META[x][1]}" aria-label="${MODE_META[x][1]}">${icon(MODE_META[x][0])}</button>`).join('')}</div>` : ''}
<a class="btn sm" href="/api/export.xlsx" download title="Скачать всю базу таблицей Excel: контакты, статусы, касания, оплаты">${icon('download', 14)}Excel</a>
<div class="menu-w"><button class="btn sm" data-act="clean-menu" aria-haspopup="menu" title="Удалить пачкой: по статусу, по нише, демо-данные или всё">${icon('trash', 14)}Очистить</button></div>
</div>`;
  }
  const hasFilters = () => !!(BOOKING_KEYS.some((k) => f[k]) || f.q || f.pres || f.msg || f.due || f.kind || (f.status && mode() !== 'board') || f.minRating);

  function updateCounts() {
    const base = filtered(true);
    for (const [k, , fn] of PRES) {
      const el = $(`[data-cnt="${k}"]`, root);
      if (el) setNum(el, base.filter(fn).length);
    }
    const m = $('[data-cnt="msg"]', root);
    if (m) setNum(m, base.filter((l) => presFn(f.pres)(l) && hasMessenger(l)).length);
    const dueEl = $('[data-cnt="due"]', root);
    if (dueEl) setNum(dueEl, opts.pool().filter(isDue).length);
    const total = opts.pool().length;
    const s = $('[data-shown]', root);
    if (s) s.textContent = vis.length === total ? n(total, 'заведение', 'заведения', 'заведений') : `${vis.length} из ${total}`;
  }

  function schedule() {
    if (!root?.isConnected) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => render(false));
  }

  // ── список по частям ──
  function show(box, scroller, items, o) {
    const l = { box, scroller, items, o };
    lists.push(l);
    syncList(box, items.slice(0, limits.get(box) || PAGE[mode()]), o);
  }
  function grow(l) {
    const { box, scroller, items, o } = l;
    let shown = limits.get(box) || PAGE[mode()];
    while (shown < items.length && scroller.isConnected && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < scroller.clientHeight * 2) {
      shown += PAGE[mode()];
      limits.set(box, shown);
      syncList(box, items.slice(0, shown), { ...o, animate: false, motion: false });
      if (sel.size) paintPicks();
    }
  }

  function render(reset) {
    if (!root?.isConnected) return;
    if (reset) limits.clear();
    lists = [];
    const m = mode();
    vis = filtered().sort(byPin(SORT_FN[sortKey()] || SORT_FN.potential));
    // Bulk actions apply only to the current visible result, also after a filter or live data change.
    if (sel.size) {
      const shown = new Set(vis.map(l => l.id));
      for (const id of sel) if (!shown.has(id)) sel.delete(id);
      if (!shown.has(lastPick)) lastPick = null;
    }
    updateCounts();
    const body = $('[data-body]', root);
    const total = opts.pool().length;
    $('[data-fbar]', root).hidden = !total;
    if (!total || (!vis.length && m !== 'board')) {
      body.dataset.mode = '';
      body.innerHTML = total ? `<div class="empty"><h2>Под фильтры ничего не подошло</h2><p>Уберите часть фильтров сверху.</p><button class="btn" data-act="f-reset">Сбросить фильтры</button></div>` : opts.empty();
      paintSel();
      return;
    }
    const animate = true;
    // перестраиваем только при смене вида: при фильтрах карточки переезжают, появляются и тают на месте
    if (body.dataset.mode !== m || !body.querySelector('[data-list],.board,[data-map]')) {
      body.dataset.mode = m;
      if (m === 'cards') body.innerHTML = '<div class="scroll"><div class="cards" data-list></div></div>';
      else if (m === 'map') body.innerHTML = '<div class="map-wrap"><div class="lmap" data-map></div><div class="map-legend"><span><i style="background:#e8a33d"></i>80+</span><span><i style="background:#b98a45"></i>65–79</span><span><i style="background:#85858b"></i>50–64</span><span><i style="background:#5b5b60"></i>ниже</span><span class="muted" data-map-note></span></div></div>';
      else if (m === 'table')
        body.innerHTML = `<div class="scroll"><table class="tbl"><thead><tr><th class="c-pick"><button class="pick" role="checkbox" aria-checked="false" aria-label="Выбрать все видимые" data-act="sel-all-t"></button></th><th><span data-tip="Потенциал из 100: нужен ли сайт, живой ли бизнес, можно ли написать">Потенциал</span></th><th>Название</th><th class="c-rub">Рубрика</th><th class="num">Рейтинг</th><th>Сайт</th><th>Контакты</th><th>Статус</th><th></th></tr></thead><tbody data-list></tbody></table></div>`;
      else {
        body.innerHTML = `<p class="board-note small muted" id="board-hint-${opts.name}">По горизонтали: полоса прокрутки, Shift + колесо или стрелки при фокусе на доске. Без перетаскивания: откройте карточку и выберите статус.</p><div class="board" tabindex="0" role="region" aria-label="Доска воронки" aria-describedby="board-hint-${opts.name}">${state.statuses.map((s) => `<section class="col" data-status="${s.id}" data-empty-text="Перетащите карточку сюда"><div class="col-h"><i class="dot ${s.id === 'deal' ? 'ok' : s.id === 'rejected' ? '' : s.id === 'new' ? '' : 'warn'}"></i><b>${s.name}</b><span class="n" data-n></span></div><div class="col-b" data-col></div></section>`).join('')}</div>`;
        bindDnD($('.board', body));
      }
    }
    if (m === 'map') {
      import('./map.js')
        .then(({ renderMap }) => renderMap($('[data-map]', body), vis, { onOpen: (lid) => import('./drawer.js').then((d) => d.openDrawer(lid)) }))
        .then((r) => {
          const note = $('[data-map-note]', body);
          if (note) note.textContent = r.without ? `без координат: ${r.without}` : '';
        })
        .catch((e) => toast(e.message, 'err'));
    } else if (m === 'board') {
      for (const col of body.querySelectorAll('.col')) {
        const items = vis.filter((l) => l.status === col.dataset.status);
        setNum(col.querySelector('[data-n]'), items.length);
        col.classList.toggle('is-empty', !items.length);
        show(col.querySelector('[data-col]'), col.querySelector('[data-col]'), items, { key: (l) => l.id, sig: leadSig, render: (l, o) => miniCard(l, o), animate });
      }
    } else {
      show($('[data-list]', body), $('.scroll', body), vis, {
        key: (l) => l.id,
        sig: leadSig,
        tag: m === 'cards' ? 'div' : 'tbody',
        render: (l, o) => (m === 'cards' ? leadCard(l, o) : leadRow(l, o)),
        animate,
      });
    }
    firstPaint = false;
    animateNext = false;
    lists.forEach(grow); // большой экран или прокрученный список: одной порции может не хватить
    paintSel();
  }

  // ── выделение ──
  function paintPicks() {
    for (const b of $$('[data-act=pick]', root)) {
      const on = sel.has(b.dataset.id);
      if (b.getAttribute('aria-checked') === String(on)) continue;
      b.setAttribute('aria-checked', on);
      b.closest('.lead,tr')?.classList.toggle('picked', on);
    }
  }
  function paintSel() {
    paintPicks();
    const allOn = vis.length > 0 && vis.every((l) => sel.has(l.id));
    const head = $('[data-act=sel-all-t]', root);
    if (head) head.setAttribute('aria-checked', allOn ? 'true' : sel.size ? 'mixed' : 'false');
    const sa = $('[data-act=sel-all]', root);
    if (sa) sa.textContent = allOn ? 'Снять все' : 'Выбрать все';
    const bar = $('[data-selbar]', root);
    if (!sel.size) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    const was = !bar.hidden;
    bar.hidden = false;
    bar.innerHTML = `<b>Выбрано ${sel.size}</b><span class="sep"></span>
<button class="btn sm pri" data-act="b-demo" title="Собрать каждому выбранному свой демо-сайт под его тему">${icon('play', 14)}Сделать демо всем</button>
<button class="btn sm" data-act="b-work">В работу</button>
<select class="sel sm" data-f="b-status" aria-label="Сменить статус"><option value="">Сменить статус…</option>${state.statuses.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
<button class="btn sm" data-act="b-msgr" title="Найти WhatsApp, Telegram, MAX и VK по номерам телефонов">${icon('search', 14)}Мессенджеры по номеру</button>
<button class="btn sm" data-act="b-autosend" title="Сделает демо-сайты, кому нет, и сама напишет через MAX, Telegram, WhatsApp или VK: кончился лимит в одном — пишет в следующий. Отмечает, кто ответил">${icon('send', 14)}Авторассылка</button>
<button class="btn sm" data-act="b-xlsx" title="Скачать выбранные таблицей Excel">${icon('download', 14)}В Excel</button>
<button class="btn sm" data-act="b-block" title="Больше не показывать в поиске. Заведения останутся в базе">${icon('ban', 14)}В чёрный список</button>
<button class="btn sm danger" data-act="b-del">${icon('trash', 14)}Удалить</button>
<span class="grow"></span><span class="muted hint">Shift+клик отмечает диапазон</span><button class="btn ghost sm" data-act="b-clear">Снять выделение</button>`;
    if (!was) bar.classList.add('in');
  }

  function togglePick(id, shift) {
    const want = !sel.has(id);
    const ids = vis.map((l) => l.id);
    const a = ids.indexOf(lastPick), b = ids.indexOf(id);
    if (shift && a >= 0 && b >= 0) {
      const [from, to] = a < b ? [a, b] : [b, a];
      for (let i = from; i <= to; i++) want ? sel.add(ids[i]) : sel.delete(ids[i]);
    } else want ? sel.add(id) : sel.delete(id);
    lastPick = id;
    paintSel();
  }

  // ── массовые действия ──
  async function deleteIds(ids, title) {
    if (!ids.length) return toast('Нечего удалять');
    const paper = ids.filter((id) => flyerOut(state.leads.get(id))).length;
    const ok = await confirmModal({ title: title || `Удалить ${n(ids.length, 'заведение', 'заведения', 'заведений')}?`, text: 'Заведения пропадут из базы вместе с их демо-сайтами: файлы на компьютере и опубликованные ссылки на Vercel.' + (paper ? ` Напечатаны листовки: ${paper}, код на них перестанет открываться.` : '') + ' Отменить это нельзя.', ok: `Удалить ${ids.length}`, check: 'И больше не показывать их в поиске' });
    if (!ok) return;
    const d = await bulkDelete({ ids, block: ok === 'checked' });
    ids.forEach((id) => sel.delete(id));
    toast(`Удалено: ${d}`);
  }

  async function cleanMenu(btn) {
    const w = btn.parentElement;
    if ($('.menu', w)) return closeMenu();
    const all = [...state.leads.values()];
    const demo = all.filter((l) => l.source === 'demo').length;
    w.insertAdjacentHTML(
      'beforeend',
      `<div class="menu" role="menu">
<button role="menuitem" data-act="m-status">Удалить все в статусе…</button>
<button role="menuitem" data-act="m-kind">Удалить все в нише…</button>
${demo ? `<button role="menuitem" data-act="m-demo">Удалить демо-данные<span class="mono muted">${demo}</span></button>` : ''}
<div class="menu-sep"></div>
<button role="menuitem" class="danger" data-act="m-all">Удалить всё<span class="mono muted">${all.length}</span></button></div>`,
    );
    setTimeout(() => document.addEventListener('click', outside, true), 0);
  }
  function outside(e) {
    if (!e.target.closest('.menu-w')) closeMenu();
  }
  function closeMenu() {
    root && $$('.menu', root).forEach((m) => m.remove());
    document.removeEventListener('click', outside, true);
  }
  const countBy = (k) => {
    const c = {};
    for (const l of state.leads.values()) c[l[k]] = (c[l[k]] || 0) + 1;
    return c;
  };
  async function menuAction(act) {
    closeMenu();
    const all = [...state.leads.values()];
    if (act === 'm-status') {
      const c = countBy('status');
      const v = await pickModal({ title: 'Удалить все в статусе', text: 'Выберите статус. Удалятся все заведения в нём по всей базе.', options: state.statuses.map((s) => ({ value: s.id, label: s.name, count: c[s.id] || 0, disabled: !c[s.id] })) });
      if (!v) return;
      const name = state.statuses.find((s) => s.id === v).name;
      const ok = await confirmModal({ title: `Удалить ${n(c[v], 'заведение', 'заведения', 'заведений')} в статусе «${name}»?`, text: 'Вместе с их демо-сайтами. Отменить это нельзя.', ok: `Удалить ${c[v]}`, check: ['sent', 'replied', 'rejected', 'deal'].includes(v) ? 'И больше не показывать их в поиске' : '' });
      if (!ok) return;
      toast(`Удалено: ${await bulkDelete({ ids: all.filter(l => l.status === v).map(l => l.id), block: ok === 'checked' })}`);
    } else if (act === 'm-kind') {
      const c = countBy('kind');
      const v = await pickModal({ title: 'Удалить все в нише', text: 'Выберите нишу. Удалятся все заведения этой ниши по всей базе.', options: Object.entries(state.kinds).map(([k, name]) => ({ value: k, label: name, count: c[k] || 0, disabled: !c[k] })) });
      if (!v) return;
      if (!(await confirmModal({ title: `Удалить ${n(c[v], 'заведение', 'заведения', 'заведений')} в нише «${state.kinds[v]}»?`, text: 'Вместе с их демо-сайтами. Отменить это нельзя.', ok: `Удалить ${c[v]}` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids: all.filter(l => l.kind === v).map(l => l.id) })}`);
    } else if (act === 'm-demo') {
      const k = all.filter((l) => l.source === 'demo').length;
      if (!(await confirmModal({ title: `Удалить ${n(k, 'вымышленное заведение', 'вымышленных заведения', 'вымышленных заведений')}?`, text: 'Это демо-данные, писать по ним некому.', ok: `Удалить ${k}` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids: all.filter(l => l.source === 'demo').map(l => l.id) })}`);
    } else if (act === 'm-all') {
      if (!all.length) return toast('База уже пустая');
      if (!(await confirmModal({ title: `Удалить всю базу: ${n(all.length, 'заведение', 'заведения', 'заведений')}?`, text: 'Все заведения, заметки, статусы и демо-сайты. Ключи и настройки останутся. Отменить это нельзя.', ok: `Удалить всё (${all.length})` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids: all.map(l => l.id) })}`);
    }
    sel.clear();
  }

  async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || !root.contains(b)) return;
    const act = b.dataset.act, v = b.dataset.v;
    try {
      switch (act) {
        case 'pick':
          e.preventDefault();
          e.stopPropagation();
          return togglePick(b.dataset.id, e.shiftKey);
        case 'sel-all':
        case 'sel-all-t': {
          const allOn = vis.length && vis.every((l) => sel.has(l.id));
          vis.forEach((l) => (allOn ? sel.delete(l.id) : sel.add(l.id)));
          return paintSel();
        }
        case 'f-absent':
          f[v] = !f[v];
          sel.clear();
          renderBar();
          render(true);
          root.querySelector('[data-act="f-absent"][data-v="' + v + '"]')?.focus();
          return;
        case 'f-pres': f.pres = f.pres === v ? '' : v; break;
        case 'f-msg': f.msg = !f.msg; break;
        case 'f-due': f.due = !f.due; break;
        case 'f-more': fbOpen = !fbOpen; return renderBar();
        case 'f-reset': Object.assign(f, { online: false, yclients: false, dikidi: false, maps: false, q: '', pres: '', msg: false, due: false, kind: '', status: '', minRating: 0 }); break;
        case 'mode': state.prefs[opts.modeKey] = v; savePrefs(); animateNext = true; break;
        case 'clean-menu': return cleanMenu(b);
        case 'b-xlsx': {
          const ids = [...sel];
          if (!ids.length) return toast('Сначала выберите заведения');
          const response = await fetch('/api/export.xlsx', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }),
          });
          if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Не удалось выгрузить таблицу');
          const href = URL.createObjectURL(await response.blob());
          const a = document.createElement('a');
          a.href = href;
          a.download = response.headers.get('content-disposition')?.match(/filename="(vitrina-[0-9-]+\.xlsx)"/)?.[1] || 'vitrina.xlsx';
          document.body.append(a);
          try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(href), 60000); }
          return;
        }
        case 'm-status': case 'm-kind': case 'm-demo': case 'm-all': return menuAction(act);
        case 'b-clear': sel.clear(); return paintSel();
        case 'b-work': {
          const d = await bulkStatus([...sel], 'work');
          toast(`В работе: ${d}`);
          sel.clear();
          return paintSel();
        }
        case 'b-del': return deleteIds([...sel]);
        case 'b-demo': return openBulkDemo([...sel]);
        case 'b-msgr': return (await import('./outreach.js')).bulkCheck([...sel]);
        case 'b-autosend': return (await import('./outreach.js')).bulkSend([...sel]);
        case 'b-block': {
          const ids = [...sel];
          if (!(await confirmModal({ title: `В чёрный список: ${n(ids.length, 'заведение', 'заведения', 'заведений')}?`, text: 'В новых поисках они больше не появятся. Новые без статуса уйдут в «Отказ». Убрать из списка можно в настройках.', ok: 'В чёрный список', danger: false }))) return;
          const d = await blockMany(ids);
          sel.clear();
          paintSel();
          return toast(`В чёрном списке: ${d}`);
        }
        default: return;
      }
      renderBar();
      render(true);
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  async function onChange(e) {
    const k = e.target.dataset.f;
    if (!k || k === 'q') return;
    const v = e.target.value;
    try {
      if (k === 'b-status') {
        if (!v) return;
        const d = await bulkStatus([...sel], v);
        toast(`Статус «${state.statuses.find((s) => s.id === v)?.name}»: ${d}`);
        sel.clear();
        return paintSel();
      }
      if (k === 'sort') {
        state.prefs[opts.sortKey] = v;
        savePrefs();
      } else if (k === 'minRating') f.minRating = Number(v);
      else f[k] = v;
      renderBar();
      render(true);
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  function bindDnD(view) {
    const cardType = 'application/x-vitrina-board-card';
    const pendingMoves = new Set();
    let drag = null, edgeFrame = 0, pointer = null;
    const stopEdge = () => {
      cancelAnimationFrame(edgeFrame);
      edgeFrame = 0;
      pointer = null;
    };
    const clearOver = (except) => {
      for (const col of view.querySelectorAll('.col.over')) if (col !== except) col.classList.remove('over');
    };
    const clearDrag = () => {
      drag?.card.classList.remove('drag');
      document.body.classList.remove('board-drag');
      drag = null;
      stopEdge();
      clearOver();
    };
    const columnFor = (node) => {
      const col = node?.closest?.('.col');
      return col?.parentElement === view ? col : null;
    };
    const columnAt = (e) => columnFor(e.target);
    const highlight = (col) => {
      clearOver(col);
      col?.classList.add('over');
    };
    const scrollEdge = () => {
      edgeFrame = 0;
      if (!drag || !pointer || !view.isConnected) return;
      const r = view.getBoundingClientRect();
      if (pointer.y < r.top || pointer.y >= r.bottom || pointer.x < r.left || pointer.x >= r.right) return;
      const zone = 30;
      const start = r.left + zone, end = r.right - zone;
      const speed = pointer.x < start ? -Math.ceil((start - pointer.x) / 3)
        : pointer.x > end ? Math.ceil((pointer.x - end) / 3) : 0;
      if (!speed) return;
      const before = view.scrollLeft;
      view.scrollLeft += speed;
      if (before === view.scrollLeft) return;
      highlight(columnFor(document.elementFromPoint(pointer.x, pointer.y)));
      edgeFrame = requestAnimationFrame(scrollEdge);
    };
    view.addEventListener('wheel', (e) => {
      // Preserve the vertical wheel over cards, and native horizontal trackpad input.
      if (!e.shiftKey || e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.clientWidth : 1;
      const x = view.scrollLeft;
      view.scrollLeft += e.deltaY * unit;
      if (x !== view.scrollLeft) e.preventDefault();
    }, { passive: false });
    view.addEventListener('keydown', (e) => {
      if (e.target.matches?.('.mini[draggable="true"]') &&
          e.key === 'Enter' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        e.target.click();
        return;
      }
      if (e.target !== view || e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const col = view.querySelector('.col');
      if (!col || view.scrollWidth <= view.clientWidth) return;
      e.preventDefault();
      view.scrollLeft += (e.key === 'ArrowLeft' ? -1 : 1) * (col.offsetWidth + 10);
    });
    const isCardDrag = (e) => drag && Array.from(e.dataTransfer?.types || []).includes(cardType);

    view.addEventListener('dragstart', (e) => {
      clearDrag();
      const card = e.target.closest?.('.mini[draggable="true"]');
      const id = card?.dataset.id;
      if (!id || !view.contains(card) || !e.dataTransfer) return;
      if (pendingMoves.has(id)) { e.preventDefault(); return; }
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(cardType, id);
      drag = { card, id };
      card.classList.add('drag');
      document.body.classList.add('board-drag');
    });
    view.addEventListener('dragend', clearDrag);
    view.addEventListener('dragleave', (e) => {
      const col = columnAt(e);
      const next = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (col && !col.contains(next)) col.classList.remove('over');
      if (next && !view.contains(next)) stopEdge();
    });
    view.addEventListener('dragover', (e) => {
      if (!isCardDrag(e)) { stopEdge(); clearOver(); return; }
      pointer = { x: e.clientX, y: e.clientY };
      if (!edgeFrame) edgeFrame = requestAnimationFrame(scrollEdge);
      const col = columnAt(e);
      highlight(col);
      if (col) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }
    });
    view.addEventListener('drop', async (e) => {
      const col = columnAt(e);
      const currentDrag = isCardDrag(e) && e.dataTransfer.getData(cardType) === drag.id ? drag : null;
      clearDrag();
      if (!col || !currentDrag) return;
      e.preventDefault();
      const { id, card } = currentDrag;
      const lead = state.leads.get(id);
      const nextStatus = col.dataset.status;
      if (!lead || lead.status === nextStatus || pendingMoves.has(id)) return;

      // Keep the existing status endpoint and confirm before visually moving the card.
      pendingMoves.add(id);
      card.setAttribute('aria-busy', 'true');
      try {
        await patch(id, { status: nextStatus });
        requestAnimationFrame(() => {
          [...col.querySelectorAll('.mini')].find((item) => item.dataset.id === id)?.classList.add('dropped');
        });
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        pendingMoves.delete(id);
        card.removeAttribute('aria-busy');
      }
    });
  }

  const unsub = [on('lead', schedule), on('leads', schedule)];
  return {
    mount,
    render,
    renderBar,
    filters: f,
    selection: sel,
    reset() {
      firstPaint = true;
    },
    animateNew() {
      animateNext = true;
    },
    get mounted() {
      return !!root?.isConnected;
    },
    _unsub: unsub,
  };
}
