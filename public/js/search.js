import { $, esc, icon, toast, plural, api, fmtPhone } from './util.js';
import { state, savePrefs, on, upsert, currentProvider, providerInfo, providersOf } from './state.js';
import { createLeadsView } from './leadsview.js';
import { setNum } from './fx.js';
import { suggestCities } from './cities.js';
import { phoneFull, phoneHas } from './phone-find.js';

const CATEGORY_PRESETS_KEY = 'vitrina.artpole.search.category-presets.v1';
const RECOMMENDED_QUERIES = {
  beauty: ['барбершоп', 'салон красоты', 'маникюр'],
  food: ['кафе', 'пекарня', 'кофейня'],
  auto: ['автосервис', 'детейлинг'],
  home: ['ремонт квартир', 'мебель на заказ'],
  health: ['стоматология'],
  interiors: ['дизайн интерьера', 'декоративная штукатурка'],
};

function readCategoryPresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(CATEGORY_PRESETS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((item) => item && typeof item.name === 'string' &&
      Array.isArray(item.queries) && item.queries.length && item.queries.every((q) => typeof q === 'string')) : [];
  } catch {
    return [];
  }
}

function writeCategoryPresets(presets) {
  try {
    localStorage.setItem(CATEGORY_PRESETS_KEY, JSON.stringify(presets));
    return true;
  } catch {
    toast('Не удалось записать наборы в браузере', 'err');
    return false;
  }
}

function applyCategoryQueries(p, queries) {
  p.queries = [...new Set(queries)];
  const group = state.groups.find((group) => group.queries.some((query) => p.queries.includes(query)));
  if (group) p.activeGroup = group.id;
}

const SITE_HINT = {
  none: 'Только заведения, у которых в карточке нет сайта. Соцсети, таплинк и страницы на картах сайтом не считаются',
  none_or_bad: 'Плюс те, у кого сайт не открывается или устарел. Сайты проверяются, поиск идёт дольше',
  all: 'Все подходящие заведения, включая тех, у кого нормальный сайт',
};
// Фильтры онлайн-записи: можно включить несколько, должны выполняться все сразу
const BOOKING = [
  ['online', 'Без любой онлайн-записи', 'Нет ни кнопки записи на картах, ни ссылок на YCLIENTS, DIKIDI и похожие сервисы'],
  ['yclients', 'Без YCLIENTS', 'Нет ссылки на запись через YCLIENTS'],
  ['dikidi', 'Без DIKIDI', 'Нет ссылки на запись через DIKIDI'],
  ['maps', 'Без записи в Картах', 'Нет кнопки «Записаться» прямо в карточке на картах'],
];
const noBooking = (p) => {
  if (!Array.isArray(p.noBooking)) p.noBooking = [p.noYclients && 'yclients', p.noMaps && 'maps'].filter(Boolean);
  return p.noBooking;
};

let root, running = false, abortCtl = null;
let findText = ''; // что ввели в «Найти одно заведение»: поле перерисовывается вместе с параметрами
let run$ = { line: '', status: '', captcha: '', notice: '', last: null, found: 0 };

const view = createLeadsView({
  name: 'search',
  modes: ['cards', 'table'],
  modeKey: 'mode',
  sortKey: 'sort',
  pool: () => {
    const src = state.prefs.scope === 'all' ? [...state.leads.values()] : state.session.map((id) => state.leads.get(id)).filter(Boolean);
    // искали одно заведение: показываем и отказавших, иначе кажется, что его нет
    return src.filter((l) => l.status !== 'rejected' || (run$.find && state.prefs.scope !== 'all'));
  },
  animate: () => running,
  tools: () =>
    `<div class="seg" role="group" aria-label="Что показывать"><button data-act="p-scope" data-v="session" class="${state.prefs.scope === 'session' ? 'on' : ''}">Этот поиск</button><button data-act="p-scope" data-v="all" class="${state.prefs.scope === 'all' ? 'on' : ''}">Вся база</button></div>`,
  empty: () => (running ? `<div class="empty"><h2>Ищу заведения</h2><p>Карточки появятся здесь по мере находок. ${['yandex', 'both'].includes(currentProvider()) ? 'Программа открыла окно браузера и листает Яндекс Карты, его можно не трогать.' : ''}</p></div><div class="skel-grid" aria-hidden="true">${'<div class="skel"><i></i><i></i><i></i></div>'.repeat(6)}</div>` : firstRun()),
});

function firstRun() {
  const fresh = !state.leads.size;
  return `<div class="empty wide">
<h2>${fresh ? 'Как найти клиентов' : state.prefs.scope === 'session' ? 'Новый поиск' : 'База пустая'}</h2>
<ol class="steps3">
<li><span class="step-n">1</span><div><b>Найти</b><p>Слева выберите город и кого ищем. Программа пройдёт по картам и оставит заведения без сайта или с плохим сайтом.</p></div></li>
<li><span class="step-n">2</span><div><b>Выбрать</b><p>Сверху в карточке потенциал: чем выше, тем нужнее заведению сайт и тем проще с ним связаться. Лучших отправьте «В работу».</p></div></li>
<li><span class="step-n">3</span><div><b>Сделать демо и написать</b><p>Программа соберёт демо-сайт с их услугами и ценами и подготовит сообщение. Отправляете вы сами, по несколько штук в день.</p></div></li>
</ol>
<div class="row">${!fresh && state.prefs.scope === 'session' ? `<button class="btn" data-act="p-scope" data-v="all">Показать всю базу (${state.leads.size})</button>` : ''}<button class="btn ghost" data-act="p-try-demo">Попробовать на демо-данных</button></div></div>`;
}

export function mountSearch(el) {
  root = el;
  root.innerHTML = `<div class="head"><h1>Поиск</h1><span class="sub" id="s-sub"></span></div>
<div class="search"><div class="params" id="params"></div>
<div class="results"><div id="s-banner"></div><div class="lv-host" id="s-lv"></div></div></div>`;
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  root.addEventListener('input', onInput);
  root.addEventListener('mousedown', onAcDown);
  root.addEventListener('focusout', (e) => e.target.id === 'city-in' && setTimeout(paintAc, 0));
  root.addEventListener('change', onChange);
  renderParams();
  renderBanner();
  view.mount($('#s-lv', root));
}
on('settings', () => root?.isConnected && renderParams());

// ───────── помощник: настроить и запустить поиск ─────────
const SEARCH_KEYS = { site: 'siteFilter', target: 'target', minRating: 'minRating', minReviews: 'minReviews', needMessenger: 'needMessenger' };
export function applySearch(o = {}) {
  const p = state.prefs;
  if (o.cities?.length) p.cities = [...new Set(o.cities)];
  if (o.queries?.length) applyCategoryQueries(p, o.queries);
  for (const [k, pk] of Object.entries(SEARCH_KEYS)) if (o[k] !== undefined) p[pk] = o[k];
  savePrefs();
  if (root?.isConnected) renderParams();
}
export const searchRunning = () => running;
export const searchFound = () => run$.found || state.session.length;
export function startSearch() {
  if (running || !root?.isConnected) return false;
  if (!state.prefs.cities.length || !state.prefs.queries.length) { toast('Для поиска нужен город и хотя бы один запрос', 'err'); return false; }
  run();
  return true;
}

// ───────── параметры ─────────
export function renderParams() {
  const p = state.prefs;
  const g = state.groups.find((x) => x.id === p.activeGroup) || state.groups.find((x) => x.queries.some((q) => p.queries.includes(q))) || state.groups[0];
  const presets = readCategoryPresets();
  const nq = p.queries.length, nc = p.cities.length;
  const prov = currentProvider();
  const custom = p.queries.filter((q) => !state.groups.some((x) => x.queries.includes(q)));
  const provNote = (x) => {
    if (!x.available) return '<em>скоро</em>';
    if (x.id === '2gis' && !state.settings.has.dgisKey) return '<em>нужен ключ</em>';
    return '';
  };
  $('#params', root).innerHTML = `
<div class="step find-one"><div class="step-h"><b>Найти одно заведение</b></div>
<div class="row" style="flex-wrap:nowrap"><input class="inp" id="find-in" style="flex:1;min-width:0" placeholder="Телефон или название" value="${esc(findText)}" autocomplete="off" spellcheck="false" aria-label="Телефон или название заведения" aria-describedby="find-hint"><button type="button" class="btn" data-act="p-find" ${running ? 'disabled' : ''}>${icon('search', 14)}Найти</button></div>
<small class="muted" id="find-hint">Номер можно вводить в любом виде, город для него не важен. Сначала ищу в базе, потом на картах.</small></div>
<div class="step"><div class="step-h"><span class="step-n">1</span><b>Где искать</b></div>
<div class="chips">${p.cities.map((c) => `<span class="chip on">${esc(c)}<button class="x" data-act="p-city-del" data-v="${esc(c)}" aria-label="Убрать ${esc(c)}">${icon('x', 12)}</button></span>`).join('')}</div>
<div class="ac-w"><input class="inp" id="city-in" placeholder="Начните вводить город" autocomplete="off" aria-label="Добавить город" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="city-ac" spellcheck="false"><span class="ac-ghost" aria-hidden="true"></span><div class="ac" id="city-ac" role="listbox" hidden></div></div>
<div class="field"><span class="lbl">Источник</span><div class="radios" role="radiogroup" aria-label="Источник">${[providerInfo('both'), ...state.providers]
    .map((x) => `<button role="radio" aria-checked="${prov === x.id}" class="radio ${prov === x.id ? 'on' : ''} ${x.available ? '' : 'off'}" data-act="p-prov" data-v="${x.id}"><i></i><span><b>${esc(x.name)}</b><small>${esc(x.hint)}</small></span>${provNote(x)}</button>`)
    .join('')}</div></div></div>

<div class="step"><div class="step-h"><span class="step-n">2</span><b>Кого ищем</b><span class="muted">${nq ? `выбрано ${nq}` : ''}</span></div>
<div class="chips group-chips">${state.groups.map((x) => `<button class="chip ${g.id === x.id ? 'cur' : ''}" data-act="p-grp" data-v="${x.id}">${x.name}${x.queries.some((q) => p.queries.includes(q)) ? `<span class="cnt">${x.queries.filter((q) => p.queries.includes(q)).length}</span>` : ''}</button>`).join('')}</div>
<div class="field">
<div class="row" style="flex-wrap:wrap">
<button type="button" class="btn ghost sm" data-act="p-recommended" title="Стартовый выбор: Красота, Еда, Авто, Дом и ремонт, Интерьеры">Рекомендуемые</button>
<button type="button" class="btn ghost sm" data-act="p-preset-save" ${nq ? '' : 'disabled'}>Сохранить набор</button>
</div>
${presets.length ? `<div class="row" style="flex-wrap:wrap">
<select class="sel" id="category-preset" aria-label="Сохранённый набор категорий">${presets.map(({ name }, index) => `<option value="${index}">${esc(name)}</option>`).join('')}</select>
<button type="button" class="btn ghost sm" data-act="p-preset-apply">Применить</button>
<button type="button" class="btn ghost sm" data-act="p-preset-delete">Удалить набор</button>
</div>` : ''}
</div>
<div class="q-box"><div class="row" style="justify-content:space-between"><span class="lbl">${g.name}</span><button class="btn ghost sm" data-act="p-grp-all" data-v="${g.id}">${g.queries.every((q) => p.queries.includes(q)) ? 'Снять все' : 'Выбрать все'}</button></div>
<div class="chips">${g.queries.map((q) => `<button class="chip ${p.queries.includes(q) ? 'on' : ''}" data-act="p-q" data-v="${esc(q)}" aria-pressed="${p.queries.includes(q)}">${p.queries.includes(q) ? icon('check', 12) : ''}${esc(q)}</button>`).join('')}</div></div>
<input class="inp" id="q-in" placeholder="Свой запрос, например «груминг кошек»" autocomplete="off" aria-label="Свой запрос">
${custom.length ? `<div class="chips">${custom.map((q) => `<span class="chip on">${esc(q)}<button class="x" data-act="p-q" data-v="${esc(q)}" aria-label="Убрать">${icon('x', 12)}</button></span>`).join('')}</div>` : ''}</div>

<div class="step"><div class="step-h"><span class="step-n">3</span><b>Кого оставить</b>${noBooking(p).length || p.needMessenger ? `<button class="btn ghost sm" data-act="p-f-reset">Сбросить</button>` : ''}</div>
<div class="field"><span class="lbl">Сайт</span><div class="radios" role="radiogroup" aria-label="Сайт">${state.siteFilters.map((x) => `<button role="radio" aria-checked="${p.siteFilter === x.id}" class="radio ${p.siteFilter === x.id ? 'on' : ''}" data-act="p-site" data-v="${x.id}"><i></i><span><b>${esc(x.name)}</b><small>${esc(SITE_HINT[x.id] || '')}</small></span></button>`).join('')}</div></div>
<div class="field"><span class="lbl">Онлайн-запись</span><div class="chips" role="group" aria-label="Онлайн-запись">${BOOKING.map(([k, name, hint]) => `<button class="chip ${noBooking(p).includes(k) ? 'on' : ''}" aria-pressed="${noBooking(p).includes(k)}" data-act="p-book" data-v="${k}" title="${esc(hint)}">${noBooking(p).includes(k) ? icon('check', 12) : ''}${name}</button>`).join('')}</div><small class="muted">Можно выбрать несколько: останутся заведения, у которых нет ничего из выбранного. Им особенно нужен сайт с записью.</small></div>
<div class="field"><span class="lbl">Связь</span><div class="chips"><button class="chip ${p.needMessenger ? 'on' : ''}" aria-pressed="${!!p.needMessenger}" data-act="p-msg" title="Есть Telegram, WhatsApp, MAX или VK: можно сразу написать">${p.needMessenger ? icon('check', 12) : ''}Есть мессенджер</button></div></div>
<div class="field"><span class="lbl">Сколько найти всего</span><div class="seg">${[0, 10, 25, 50, 100].map((n) => `<button data-act="p-target" data-v="${n}" class="${(p.target || 0) === n ? 'on' : ''}">${n || 'Без предела'}</button>`).join('')}</div><small class="muted">Поиск остановится, когда наберётся столько подходящих заведений</small></div>
<div class="field"><span class="lbl">Сколько оставить на каждый запрос</span><div class="seg">${[20, 50, 100, 200].map((n) => `<button data-act="p-limit" data-v="${n}" class="${p.limit === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
<div class="row2"><div class="field"><label for="f-rat">Рейтинг от</label><select class="sel" id="f-rat">${[0, 4, 4.2, 4.5, 4.7].map((v) => `<option value="${v}" ${p.minRating === v ? 'selected' : ''}>${v ? String(v).replace('.', ',') : 'любой'}</option>`).join('')}</select></div>
<div class="field"><label for="f-rev">Отзывов от</label><select class="sel" id="f-rev">${[0, 5, 10, 20, 50, 100].map((v) => `<option value="${v}" ${p.minReviews === v ? 'selected' : ''}>${v || 'любое число'}</option>`).join('')}</select></div></div>
<label class="tog"><input type="checkbox" id="f-chain" ${p.excludeChains ? 'checked' : ''}><span class="sw"></span>Пропускать сети и филиалы (проверяю по картам, сколько точек с таким названием)</label>
${p.siteFilter === 'all' ? `<label class="tog"><input type="checkbox" id="f-site" ${p.checkSites ? 'checked' : ''}><span class="sw"></span>Проверять сайты и оценивать качество</label>` : ''}</div>

<div class="go">${running ? `<div class="progress"><i></i></div><small id="go-line">${esc(run$.line)}</small><button class="btn lg block" data-act="p-stop">${icon('stop')}Остановить</button>` : `<button class="btn pri lg block" data-act="p-run" ${!nq || !nc ? 'disabled' : ''}>${icon('search')}Найти заведения</button><small>${nc ? nc + ' ' + plural(nc, 'город', 'города', 'городов') : 'Укажите город'} · ${nq ? nq + ' ' + plural(nq, 'запрос', 'запроса', 'запросов') : 'выберите, кого ищем'} · ${esc(providerInfo(prov).name)}. Клиники, банки и госструктуры отсеиваются сами.</small>`}</div>`;
}

// ───────── баннеры: проверка «я не робот», ход поиска, итог ─────────
function renderBanner() {
  const el = $('#s-banner', root);
  if (!el) return;
  const parts = [];
  if (run$.captcha)
    parts.push(`<div class="captcha" role="alert">${icon('shield', 20)}<div><b>Пройдите проверку в окне браузера</b><p>${esc(run$.captcha !== true ? run$.captcha : '')}${run$.captcha !== true ? ' ' : ''}Карты спросили, не робот ли вы. Переключитесь в окно браузера и пройдите проверку, поиск продолжится сам.</p></div><button class="btn acc" data-act="p-show-browser">Показать окно браузера</button></div>`);
  if (running && !run$.captcha) parts.push(`<div class="runline"><span class="live" aria-hidden="true"></span><span class="rl-text">${esc(run$.status || 'Ищу заведения на картах')}</span><span class="rl-n">Найдено <b class="mono" id="live-n">${run$.found}</b></span><div class="progress"><i></i></div></div>`);
  if (run$.notice) parts.push(`<div class="notice">${icon('info')}<div>${esc(run$.notice)}</div><button class="btn ghost sm" data-act="p-notice-x">Понятно</button></div>`);
  if (!running && run$.last) parts.push(`<div class="summary">${summary(run$.last)}<button class="ibtn" data-act="p-sum-x" aria-label="Скрыть">${icon('x', 14)}</button></div>`);
  el.innerHTML = parts.join('');
}

// Что и сколько отсеяли: в итоге поиска и в строке хода поиска
function skippedList(sb = {}) {
  return [
    [sb.site, 'с сайтом'],
    [sb.site_ok, 'с нормальным сайтом'],
    [sb.site_unk, 'сайт не удалось проверить'],
    [sb.hidden, 'контакты скрыты'],
    [sb.booking, 'есть запись'],
    [sb.bookingUnknown, 'запись не проверена'],
    [sb.nomsg, 'без мессенджеров'],
    [sb.chain, 'сети'],
    [sb.rating, 'низкий рейтинг'],
    [sb.reviews, 'мало отзывов'],
    [sb.excluded, 'больницы и госструктуры'],
    [sb.blocked, 'из чёрного списка'],
    [sb.contacted, 'уже в переписке'],
    [sb.dup, 'повторы из второго источника'],
  ].filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]);
}

const findLabel = (t) => (phoneFull(t) ? `по номеру ${fmtPhone(phoneFull(t))}` : `по названию «${t}»`);
function findSummary(d) {
  const what = esc(findLabel(d.find));
  if (d.inBase) return `<span>В базе ${what}: <b class="mono">${d.inBase}</b>.</span><button class="btn ghost sm" data-act="p-find-maps">Поискать ещё и на картах</button>`;
  if (d.kept) return `<span>На картах ${what}: <b class="mono">${d.kept}</b>, новых в базе <b class="mono">${d.added}</b>.</span>`;
  if (d.aborted) return `<span>Поиск ${what} остановлен.</span>`;
  if (d.skippedBy?.blocked) return `<span>Нашлось ${what}, но заведение у вас в чёрном списке, поэтому не добавлено.</span>`;
  if (d.failed || !('failed' in d)) return `<span>Поиск ${what} прервался, проверить удалось не всё.</span><button class="btn ghost sm" data-act="p-find-maps">Попробовать ещё раз</button>`;
  return `<span>На картах ${what} ничего не нашлось.</span><span class="muted">${phoneFull(d.find) ? 'Проверьте цифры. Бывает, что заведение не указало этот номер на картах.' : 'Проверьте название и город в шаге 1 или введите номер телефона.'}</span>`;
}

function summary(d) {
  if (d.find) return findSummary(d);
  const skipped = skippedList(d.skippedBy);
  const top = skipped[0];
  // фильтр, который отсеял больше всех: подсказываем, что ослабить
  const tip = d.kept < Math.max(5, (d.target || 0) / 2) && top && d.seen > 30 ? TIPS[top[1]] : '';
  const cities = d.byCity ? Object.entries(d.byCity) : [];
  return `<span>${d.aborted ? 'Остановлено' : 'Готово'}: просмотрено <b class="mono">${d.seen}</b>, подошло <b class="mono">${d.kept}</b>, новых в базе <b class="mono">${d.added}</b>.</span>${cities.length > 1 ? `<span class="muted">По городам: ${cities.map(([c, x]) => `${esc(c)} ${x.kept}`).join(', ')}.</span>` : ''}${skipped.length ? `<span class="muted">Пропущено: ${skipped.map(([v, t]) => `${t} ${v}`).join(', ')}.</span>` : ''}${tip ? `<span class="muted">${esc(tip)}</span>` : ''}`;
}

const TIPS = {
  'есть запись': 'Больше всего отсеяли фильтры онлайн-записи: в красоте почти у всех есть YCLIENTS или запись в Картах. Оставьте один фильтр записи или добавьте рубрики из других разделов (еда, авто, дом).',
  'запись не проверена': 'Многие отсеяны, потому что запись не удалось проверить. Уберите часть фильтров записи.',
  'с сайтом': 'Больше всего отсеяно с сайтом. Выберите «Без сайта или с плохим» или добавьте рубрики.',
  'с нормальным сайтом': 'У большинства нормальный сайт. Попробуйте другие рубрики или города поменьше.',
  'сети': 'Много сетей. Добавьте рубрики, где больше частных мастеров и небольших заведений.',
  'без мессенджеров': 'Многие без мессенджеров. Снимите «Есть мессенджер», телефон тоже подойдёт.',
};

function setLine(text) {
  run$.line = text;
  const g = $('#go-line', root);
  if (g) g.textContent = text;
  const s = $('#s-sub', root);
  if (s) s.textContent = text;
}

// ───────── события ─────────
// ───────── подсказка городов ─────────
let ac = { items: [], i: 0 };
function addCity(v) {
  const p = state.prefs;
  if (!v) return;
  if (!p.cities.some((c) => c.toLowerCase() === v.toLowerCase())) p.cities.push(v);
  savePrefs();
  renderParams();
  $('#city-in', root)?.focus();
}
function paintAc() {
  const inp = $('#city-in', root), box = $('#city-ac', root), ghost = $('.ac-ghost', root);
  if (!inp || !box) return;
  const v = inp.value;
  ac.items = suggestCities(v, 8, state.prefs.cities);
  ac.i = Math.min(ac.i, Math.max(0, ac.items.length - 1));
  const open = !!(v.trim() && ac.items.length && document.activeElement === inp);
  box.hidden = !open;
  inp.setAttribute('aria-expanded', open);
  if (open) inp.setAttribute('aria-activedescendant', 'city-opt-' + ac.i);
  else inp.removeAttribute('aria-activedescendant');
  // серая подсказка прямо в поле: «санкт» → «санкт-петербург», Tab или → дописывает
  const top = ac.items[ac.i] || '';
  const fits = open && top.toLowerCase().replace(/ё/g, 'е').startsWith(v.toLowerCase().replace(/ё/g, 'е'));
  if (ghost) ghost.innerHTML = fits ? `<span>${esc(v)}</span>${esc(top.slice(v.length))}` : '';
  if (!open) return;
  const q = v.trim().toLowerCase();
  box.innerHTML = ac.items
    .map((c, i) => {
      const k = c.toLowerCase().replace(/ё/g, 'е').indexOf(q.replace(/ё/g, 'е'));
      const label = k >= 0 ? `${esc(c.slice(0, k))}<b>${esc(c.slice(k, k + q.length))}</b>${esc(c.slice(k + q.length))}` : esc(c);
      return `<button type="button" role="option" tabindex="-1" id="city-opt-${i}" class="${i === ac.i ? 'on' : ''}" aria-selected="${i === ac.i}" data-city="${esc(c)}">${label}</button>`;
    })
    .join('');
}
function onInput(e) {
  if (e.target.id === 'find-in') findText = e.target.value;
  if (e.target.id !== 'city-in') return;
  ac.i = 0;
  paintAc();
}
function onAcDown(e) {
  const b = e.target.closest('[data-city]');
  if (!b) return;
  e.preventDefault(); // фокус остаётся в поле
  addCity(b.dataset.city);
}

function onKey(e) {
  if (e.target.id === 'city-in') {
    const open = !$('#city-ac', root)?.hidden;
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      ac.i = (ac.i + (e.key === 'ArrowDown' ? 1 : -1) + ac.items.length) % ac.items.length;
      return paintAc();
    }
    if (open && ((e.key === 'Tab' && !e.shiftKey && e.target.value !== ac.items[ac.i]) || (e.key === 'ArrowRight' && e.target.selectionStart === e.target.value.length)) && ac.items[ac.i]) {
      e.preventDefault();
      e.target.value = ac.items[ac.i];
      return paintAc();
    }
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      $('#city-ac', root).hidden = true;
      e.target.setAttribute('aria-expanded', 'false');
      e.target.removeAttribute('aria-activedescendant');
      $('.ac-ghost', root).innerHTML = '';
      return;
    }
  }
  if (e.key !== 'Enter') return;
  const p = state.prefs;
  if (e.target.id === 'find-in') return void findOne(e.target.value);
  if (e.target.id === 'city-in' && e.target.value.trim()) {
    // Enter берёт выделенную подсказку, если она есть: «санкт» + Enter = Санкт-Петербург
    const pick = !$('#city-ac', root)?.hidden && ac.items[ac.i];
    return addCity(pick || e.target.value.trim());
  }
  if (e.target.id === 'q-in' && e.target.value.trim()) {
    const v = e.target.value.trim().toLowerCase();
    if (phoneFull(v)) { findText = e.target.value.trim(); return void findOne(findText); } // номер ввели как запрос
    if (!p.queries.includes(v)) p.queries.push(v);
    savePrefs();
    renderParams();
    $('#q-in', root).focus();
  }
}

function onChange(e) {
  const p = state.prefs;
  const id = e.target.id;
  if (id === 'f-rat') p.minRating = Number(e.target.value);
  else if (id === 'f-rev') p.minReviews = Number(e.target.value);
  else if (id === 'f-chain') p.excludeChains = e.target.checked;
  else if (id === 'f-site') p.checkSites = e.target.checked;
  else return;
  savePrefs();
}

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b || !root.contains(b) || !b.dataset.act.startsWith('p-')) return;
  const act = b.dataset.act.slice(2), v = b.dataset.v, p = state.prefs;
  switch (act) {
    case 'site': p.siteFilter = v; break;
    case 'book': { const nb = noBooking(p); p.noBooking = nb.includes(v) ? nb.filter((k) => k !== v) : [...nb, v]; break; }
    case 'msg': p.needMessenger = !p.needMessenger; break;
    case 'f-reset': p.noBooking = []; p.needMessenger = false; break;
    case 'city-del': p.cities = p.cities.filter((c) => c !== v); break;
    case 'prov': {
      const x = providerInfo(v);
      if (!x.available) return toast(`«${x.name}» ещё не установлен в этой версии программы`, 'err');
      p.provider = v;
      if (v === '2gis' && !state.settings.has.dgisKey) toast('Для 2ГИС API нужен ключ: Настройки');
      break;
    }
    case 'recommended':
      applyCategoryQueries(p, state.groups.flatMap(({ id, queries }) =>
        queries.filter((q) => RECOMMENDED_QUERIES[id]?.includes(q))));
      break;
    case 'preset-save': {
      if (!p.queries.length) return;
      const name = prompt('Название набора категорий')?.trim();
      if (name === undefined) return;
      if (!name || name.length > 60) return toast('Введите название от 1 до 60 символов', 'err');
      const presets = readCategoryPresets();
      if (presets.some((item) => item.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) {
        return toast('Набор с таким названием уже есть', 'err');
      }
      if (writeCategoryPresets([...presets, { name, queries: [...p.queries] }])) renderParams();
      return;
    }
    case 'preset-apply':
    case 'preset-delete': {
      const selected = $('#category-preset', root)?.value;
      const presets = readCategoryPresets();
      const item = selected === undefined ? null : presets[Number(selected)];
      if (!item) return;
      if (act === 'preset-delete') {
        if (writeCategoryPresets(presets.filter((entry) => entry !== item))) renderParams();
        return;
      }
      applyCategoryQueries(p, item.queries);
      break;
    }
    case 'grp': p.activeGroup = v; break;
    case 'grp-all': {
      const g = state.groups.find((x) => x.id === v);
      const all = g.queries.every((q) => p.queries.includes(q));
      p.queries = all ? p.queries.filter((q) => !g.queries.includes(q)) : [...new Set([...p.queries, ...g.queries])];
      break;
    }
    case 'q': p.queries = p.queries.includes(v) ? p.queries.filter((q) => q !== v) : [...p.queries, v]; break;
    case 'limit': p.limit = Number(v); break;
    case 'target': p.target = Number(v) || 0; break;
    case 'run': return run();
    case 'find': return findOne(findText);
    case 'find-maps': return run(run$.find);
    case 'stop': abortCtl?.abort(); return;
    case 'try-demo': p.provider = 'demo'; savePrefs(); renderParams(); return run();
    case 'scope': p.scope = v; savePrefs(); view.renderBar(); view.render(true); return;
    case 'notice-x': run$.notice = ''; return renderBanner();
    case 'sum-x': run$.last = null; return renderBanner();
    case 'show-browser': {
      const r = await api('/api/browser/show', { method: 'POST', body: {} }).catch((err) => ({ ok: false, message: err.message }));
      if (!r.ok) toast(r.message || 'Окно браузера не открылось', 'err');
      return;
    }
    default: return;
  }
  savePrefs();
  renderParams();
}

// Одно заведение по телефону или названию: база отвечает сразу, на карты идём, если в ней нет
function findOne(raw) {
  const text = String(raw || '').trim();
  if (running) return toast('Дождитесь конца поиска или остановите его', 'err');
  const tel = phoneFull(text);
  if (!tel && /^[\d\s()+.-]+$/.test(text) && text.replace(/\D/g, '').length < 5) return toast('Введите номер телефона или название', 'err');
  if (text.length < 2) return toast('Введите номер телефона или название', 'err');
  const low = text.toLowerCase().replace(/ё/g, 'е');
  const base = [...state.leads.values()].filter((l) => phoneHas(text, l.contacts?.phones || []) || (!tel && String(l.name || '').toLowerCase().replace(/ё/g, 'е').includes(low)));
  if (!base.length) return run(text);
  state.session = base.map((l) => l.id);
  state.prefs.scope = 'session';
  savePrefs();
  run$ = { line: '', status: '', captcha: '', notice: '', last: { find: text, inBase: base.length }, found: base.length, find: text };
  renderParams();
  renderBanner();
  view.renderBar();
  view.render(true);
  $('#s-sub', root).textContent = `${base.length} в базе`;
}

async function run(find = '') {
  const p = state.prefs;
  if (running) return;
  const prov = currentProvider();
  if (!providerInfo(prov).available) return toast(`Источник «${providerInfo(prov).name}» пока недоступен, выберите другой`, 'err');
  running = true;
  abortCtl = new AbortController();
  if (!(find && run$.last?.inBase && run$.last.find === find)) state.session = []; // найденное в базе остаётся на экране, пока смотрим карты
  p.scope = 'session';
  savePrefs();
  run$ = { line: 'Запускаю поиск', status: prov === 'yandex' || prov === 'both' ? 'Открываю Яндекс Карты в браузере' : 'Запускаю поиск', captcha: '', notice: '', last: null, found: 0, find };
  renderParams();
  renderBanner();
  view.renderBar();
  view.render(true);
  let kept = 0, added = 0, done = null;
  try {
    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: abortCtl.signal,
      body: JSON.stringify({ cities: p.cities, queries: p.queries, limit: p.limit, minRating: p.minRating, minReviews: p.minReviews, excludeChains: p.excludeChains, checkSites: p.checkSites, provider: providersOf(prov)[0], providers: providersOf(prov), target: p.target || 0, siteFilter: p.siteFilter, noBooking: noBooking(p), needMessenger: !!p.needMessenger, ...(find ? { find } : {}) }),
    });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) handle(JSON.parse(line));
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast(e.message, 'err');
  }
  function handle(m) {
    if (m.type === 'lead') {
      if (!state.session.includes(m.lead.id)) state.session.push(m.lead.id);
      kept++;
      if (m.fresh) added++;
      run$.found = kept;
      setNum($('#live-n', root), kept);
      if (run$.captcha) {
        run$.captcha = '';
        renderBanner();
      }
      upsert(m.lead);
    } else if (m.type === 'update') upsert(m.lead);
    else if (m.type === 'progress') {
      const top = skippedList(m.skippedBy).slice(0, 3).map(([v, t]) => `${t} ${v}`).join(', ');
      const bc = m.byCity ? Object.entries(m.byCity) : [];
      const per = bc.length > 1 ? `. По городам: ${bc.map(([c, x]) => `${c} ${x.kept}`).join(', ')}` : '';
      setLine(`${m.query} · ${m.city}: просмотрено ${m.seen}, подошло ${m.kept}${per}${top ? `. Отсеяно: ${top}` : ''}`);
    } else if (m.type === 'status') {
      run$.status = m.message;
      renderBanner();
    } else if (m.type === 'captcha') {
      run$.captcha = m.message && !/пройдите проверку/i.test(m.message) ? m.message : true;
      renderBanner();
    } else if (m.type === 'captcha-solved') {
      run$.captcha = '';
      run$.status = 'Проверка пройдена, продолжаю';
      renderBanner();
    } else if (m.type === 'notice') {
      run$.notice = m.message;
      renderBanner();
    } else if (m.type === 'error') toast(m.message, 'err');
    else if (m.type === 'done') done = m;
  }
  const aborted = abortCtl.signal.aborted;
  running = false;
  run$.captcha = '';
  run$.status = '';
  run$.last = done || (kept || aborted ? { seen: kept, kept, added, skippedBy: {}, aborted } : null);
  if (run$.last) run$.last.aborted ||= aborted;
  setLine('');
  if (find) { if (run$.last) run$.last.find = find; }
  else if (done && !aborted) toast(`Готово: подошло ${done.kept}, новых ${done.added}`);
  else if (aborted) toast(`Остановлено: найдено ${kept}`);
  if (!root?.isConnected) return;
  renderParams();
  renderBanner();
  view.render(false);
  $('#s-sub', root).textContent = state.session.length ? `${state.session.length} в этом поиске` : '';
}
