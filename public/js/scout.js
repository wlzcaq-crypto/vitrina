// Наблюдение за картами: карточка в настройках поиска, строка в карточке заведения и находки, пока окно открыто.
// Правила и сама проверка: lib/scout.js, сроки: scout-rules.js.
import { $, esc, icon, api, toast, toastAction, plural } from './util.js';
import { state, emit } from './state.js';
import { suggestCities } from './cities.js';
import { badOf, newOf, BAD_THEMES } from './scout-rules.js';

let view = null, since = 0, timer = null, box = null, pick = []; // pick: подсказки городов
const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const time = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

export const scoutCardHtml = () => '<section class="set-card" id="scout-card"><h2>Следить за картами</h2><p class="muted small">Загружаю…</p></section>';

export async function mountScoutCard(root) {
  box = $('#scout-card', root);
  if (!box) return;
  box.addEventListener('click', onClick);
  box.addEventListener('change', onChange);
  box.addEventListener('input', (e) => { if (e.target.id === 'sc-city') paintCities(); });
  box.addEventListener('keydown', (e) => {
    if (e.target.id !== 'sc-city') return;
    if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); addCity(pick[0] || e.target.value.trim()); }
    if (e.key === 'Escape' && !$('#sc-ac', box).hidden) { e.stopPropagation(); $('#sc-ac', box).hidden = true; }
  });
  box.addEventListener('focusout', (e) => { if (e.target.id === 'sc-city') setTimeout(() => { const a = $('#sc-ac', box); if (a && !a.contains(document.activeElement)) a.hidden = true; }, 0); });
  try { take(await api(`/api/scout?since=${since || Date.now()}`)); draw(); } catch (e) { box.innerHTML = `<h2>Следить за картами</h2><p class="muted small">${esc(e.message)}</p>`; }
}

/** Что показать до первого включения: города и рубрики из последних поисков */
const chosen = (v) => ({ cities: v.saved ? v.cities : v.suggest.cities, queries: v.saved ? v.queries : v.suggest.queries });

function draw() {
  if (!box?.isConnected || !view) return;
  const v = view, c = chosen(v);
  const chip = (x, k) => `<span class="chip on">${esc(x)}<button class="x" data-sc="${k}" data-v="${esc(x)}" aria-label="Убрать ${esc(x)}">${icon('x', 12)}</button></span>`;
  const act = document.activeElement?.id === 'sc-city';
  box.innerHTML = `<h2>Следить за картами</h2>
<p class="hint">Пока Витрина запущена, она сама понемногу смотрит карты и ищет поводы написать первым. Находки появляются на экране «Сегодня», и их присылает бот. Клиенту само ничего не отправляется.</p>
<label class="tog"><input type="checkbox" id="sc-on" ${v.on ? 'checked' : ''}><span class="sw"></span>Следить</label>
<label class="tog"><input type="checkbox" id="sc-bad" ${v.bad ? 'checked' : ''}><span class="sw"></span>Свежие отзывы «не дозвонился», «не смог записаться»</label>
<p class="hint">Смотрит заведения из вашей базы, которым вы ещё не писали: Яндекс Карты и 2ГИС, отзывы за последние 30 дней.</p>
<label class="tog"><input type="checkbox" id="sc-fresh" ${v.fresh ? 'checked' : ''}><span class="sw"></span>Недавно открывшиеся заведения без сайта</label>
<p class="hint">Только 2ГИС: Яндекс не показывает, когда заведение появилось.</p>
<div id="sc-where" ${v.fresh ? '' : 'hidden'}><div class="field"><label for="sc-city">Города для новых заведений</label><div class="chips">${c.cities.map((x) => chip(x, 'city-del')).join('')}</div>
<div class="ac-w"><input class="inp" id="sc-city" placeholder="Добавить город" autocomplete="off" spellcheck="false"><div class="ac" id="sc-ac" hidden></div></div></div>
<div class="field"><label for="sc-q">Рубрики</label><div class="chips">${c.queries.map((x) => chip(x, 'q-del')).join('')}</div>
<select class="sel" id="sc-q"><option value="">Добавить рубрику</option>${(state.groups || []).map((g) => `<optgroup label="${esc(g.name)}">${g.queries.filter((q) => !c.queries.includes(q)).map((q) => `<option>${esc(q)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
<div class="field"><label for="sc-day">Сколько страниц карт смотреть в день</label><select class="sel" id="sc-day">${v.choices.map((n, i) => `<option value="${n}" ${n === v.perDay ? 'selected' : ''}>${n}: ${['бережно', 'обычно', 'быстрее, но карты чаще просят проверку'][i]}</option>`).join('')}</select></div>
<p class="muted small" id="sc-state" role="status">${esc(status(v))}</p>
<div class="row">${v.manual ? `<button class="btn sm" data-sc="stop">${icon('stop', 14)}Остановить</button>` : `<button class="btn sm" data-sc="run">${icon('search', 14)}Проверить сейчас</button>`}</div>`;
  if (act) $('#sc-city', box).focus();
}

function status(v) {
  const out = [];
  if (v.running) out.push(v.current ? `Смотрю сейчас: ${v.current}.` : 'Проверяю.');
  else if (v.restUntil) out.push(v.restWhy === 'captcha' ? 'Карты попросили подтвердить, что вы не робот. Нажмите «Проверить сейчас» и пройдите проверку в окне, или продолжу завтра.' : `Карты не открываются${v.error ? ` (${v.error})` : ''}. Попробую снова в ${time(v.restUntil)}.`);
  else if (!v.on) out.push('Сейчас выключено.');
  out.push(`Сегодня просмотрено страниц: ${v.used} из ${v.perDay}.`);
  if (v.bad && v.base) out.push(`Отзывы проверены у ${v.base - v.waiting} из ${v.base} ${plural(v.base, 'заведения', 'заведений', 'заведений')}, полный круг занимает около ${days(v)}.`);
  return out.join(' ');
}
function days(v) {
  const pages = v.perDay - Math.min(v.fresh ? v.jobs : 0, v.perDay / 2);
  const n = Math.max(1, Math.ceil(v.base / pages));
  return `${n} ${plural(n, 'дня', 'дней', 'дней')}`;
}

function paintCities() {
  const q = $('#sc-city', box).value, a = $('#sc-ac', box);
  pick = suggestCities(q, 6, chosen(view).cities);
  a.hidden = !q.trim() || !pick.length;
  a.innerHTML = pick.map((c) => `<button type="button" data-sc="city" data-v="${esc(c)}">${esc(c)}</button>`).join('');
}
const addCity = (c) => { pick = []; $('#sc-city', box).value = ''; return save({ cities: [...chosen(view).cities, c] }); };

// Правки копим на экране сразу и отправляем по очереди: быстрые нажатия не должны затирать друг друга
let saving = Promise.resolve(), pending = 0;
function save(patch) {
  const body = { ...chosen(view), ...patch };
  view = { ...view, ...body, saved: true };
  pending++;
  saving = saving.then(async () => {
    let v = null;
    try {
      v = await api(`/api/scout?since=${since}`, { body });
    } catch (e) {
      toast(e.message, 'err');
      v = await api(`/api/scout?since=${since}`).catch(() => null);
    }
    pending--;
    if (pending) return; // за этой правкой уже идёт следующая, на экране она есть
    if (v) take(v);
    draw();
  });
  return saving;
}
function onChange(e) {
  const t = e.target, on = { 'sc-on': 'on', 'sc-bad': 'bad', 'sc-fresh': 'fresh' }[t.id];
  if (on) return save({ [on]: t.checked });
  if (t.id === 'sc-day') return save({ perDay: Number(t.value) });
  if (t.id === 'sc-q' && t.value) return save({ queries: [...chosen(view).queries, t.value] });
}
async function onClick(e) {
  const b = e.target.closest('[data-sc]');
  if (!b) return;
  const v = b.dataset.v, c = chosen(view);
  if (b.dataset.sc === 'city') return addCity(v);
  if (b.dataset.sc === 'city-del') return save({ cities: c.cities.filter((x) => x !== v) });
  if (b.dataset.sc === 'q-del') return save({ queries: c.queries.filter((x) => x !== v) });
  b.disabled = true;
  try {
    if (b.dataset.sc === 'run') { await api('/api/scout', { body: chosen(view) }); take(await api(`/api/scout/run?since=${since}`, { body: {} })); }
    if (b.dataset.sc === 'stop') take(await api(`/api/scout/stop?since=${since}`, { body: {} }));
  } catch (err) {
    toast(err.message, 'err');
  }
  draw();
}

/** Принять ответ сервера: новые находки в базу на экране, раз в минуту спрашиваем снова */
function take(v) {
  const was = view?.manual;
  view = v;
  since = Math.max(since, v.now);
  for (const l of v.leads || []) state.leads.set(l.id, l);
  if (v.leads?.length) {
    emit('leads');
    const f = v.finds.find((x) => x.kind === 'bad') || v.finds[0], l = state.leads.get(f.id);
    if (l) toastAction(`${f.kind === 'bad' ? 'Свежая жалоба' : 'Новое заведение'}: «${l.name}»${v.finds.length > 1 ? ` и ещё ${v.finds.length - 1}` : ''}`, 'Открыть', async () => (await import('./drawer.js')).openDrawer(l.id, f.kind === 'bad' ? 'msg' : 'overview'), 12000);
  }
  if (was && !v.manual && v.burst) toast(v.restUntil ? 'Карты не пустили дальше, остальное проверю позже' : `Проверил страниц: ${v.burst.done}, нашлось поводов: ${v.burst.found}`);
  clearTimeout(timer);
  timer = setTimeout(poll, v.running ? 3000 : 60000);
}
async function poll() {
  try {
    const v = await api(`/api/scout?since=${since}`);
    if (pending) return void (timer = setTimeout(poll, 3000));
    take(v);
    // не перерисовываем под руками: человек вводит город или открыл список
    if (box?.isConnected && !box.querySelector('select:focus, input:focus')) draw();
  } catch {
    clearTimeout(timer);
    timer = setTimeout(poll, 60000);
  }
}
export function initScout() {
  since = Date.now();
  timer = setTimeout(poll, 5000);
}

/** Повод в карточке заведения */
export function occasionLine(l) {
  const b = badOf(l), f = newOf(l);
  if (b) return `<p class="sc-why"><b>Свежий отзыв: ${BAD_THEMES[b.theme]}</b><small class="muted">«${esc(b.quote)}» ${b.src === 'yandex' ? 'Яндекс Карты' : '2ГИС'}, ${day(b.date)}, оценка ${b.rating}</small></p>`;
  if (f) return `<p class="sc-why"><b>Новое заведение</b><small class="muted">Появилось в 2ГИС ${day(f.openedAt)}</small></p>`;
  return '';
}
