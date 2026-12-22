// «Демо всем»: выбрать несколько заведений и одной кнопкой собрать каждому демо-сайт.
// Сервер собирает по несколько сразу в фоне (можно закрыть окно и работать дальше), здесь окно с настройками
// и плашка с ходом работы в углу экрана.
import { $, esc, icon, api, toast, plural } from './util.js';
import { state, upsert } from './state.js';
import { openDrawer } from './drawer.js';

const n = (k, a, b, c) => `${k} ${plural(k, a, b, c)}`;
let timer = null;
let seen = new Set();
let open = false;

// Окно с настройками перед запуском
export function openBulkDemo(ids, { publish = false } = {}) {
  const leads = ids.map((id) => state.leads.get(id)).filter(Boolean);
  if (!leads.length) return toast('Не выбрано ни одного заведения', 'err');
  const has = state.settings?.has || {};
  const withDemo = leads.filter((l) => l.demo?.slug).length;
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-w on"><div class="modal bd-modal" role="dialog" aria-modal="true">
<h2>Сделать демо: ${n(leads.length, 'заведение', 'заведения', 'заведений')}</h2>
<p class="sec m-text">Каждому соберу свой сайт: шаблон, палитра, шрифт и цвет подбираются под характер заведения (название, рубрики, описание, цены), прайс и фото берутся с карт. Собираю по несколько сразу в фоне, окно можно закрыть.</p>
<div class="bd-opts">
<label class="tog"><input type="checkbox" id="bd-ai" ${has.ai ? 'checked' : 'disabled'}><span class="sw"></span>Тексты через нейросеть${has.ai ? '' : ' <span class="muted">(подключите в настройках)</span>'}</label>
<label class="tog"><input type="checkbox" id="bd-pub" ${has.vercelToken ? (publish || state.settings?.autoPublish ? 'checked' : '') : 'disabled'}><span class="sw"></span>Сразу опубликовать и получить ссылки${has.vercelToken ? '' : ' <span class="muted">(нужен токен Vercel)</span>'}</label>
<label class="tog"><input type="checkbox" id="bd-video"><span class="sw"></span>Записать видео: телефон и компьютер <span class="muted">(пара минут на каждое, пишется по одному)</span></label>
${withDemo ? `<label class="tog"><input type="checkbox" id="bd-rebuild"><span class="sw"></span>Пересобрать и те ${withDemo}, где демо уже есть</label>` : ''}
<label class="bd-par"><span>Сколько сразу</span><select class="sel sm" id="bd-par">${[0, 1, 2, 3, 4, 5].map((k) => `<option value="${k}" ${k === (state.settings?.demoParallel || 0) ? 'selected' : ''}>${k || `Авто: ${state.settings?.demoParallelAuto || 2}`}</option>`).join('')}</select></label>
<p class="muted small">Чем больше, тем быстрее, но сильнее нагружаются компьютер и нейросеть.</p>
</div>
<div class="row m-actions"><button class="btn" data-close>Отмена</button><button class="btn pri" id="bd-go">${icon('play', 14)}Сделать демо</button></div></div></div>`;
  const w = root.firstElementChild;
  const close = () => (root.innerHTML = '');
  w.addEventListener('mousedown', (e) => e.target === w && close());
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  $('#bd-go', root).onclick = async () => {
    const body = {
      ids: leads.map((l) => l.id),
      ai: !!$('#bd-ai', root)?.checked,
      publish: !!$('#bd-pub', root)?.checked,
      video: !!$('#bd-video', root)?.checked,
      rebuild: !!$('#bd-rebuild', root)?.checked,
      parallel: Number($('#bd-par', root)?.value) || 0,
    };
    try {
      const st = await api('/api/demo/bulk?verifyPublic=1', { body });
      close();
      if (state.settings) state.settings.demoParallel = body.parallel;
      seen = new Set();
      open = true;
      paint(st);
      watch();
      toast(!st.added ? 'Эти заведения уже собираются' : st.added < st.total ? `Добавил к тем, что уже собираются: ${st.added}` : `Собираю демо: ${n(st.total, 'заведение', 'заведения', 'заведений')}`);
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  setTimeout(() => $('#bd-go', root)?.focus(), 0);
}

// Плашка с ходом работы
function box() {
  let el = $('#bulk-demo');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bulk-demo';
    el.className = 'bd-box';
    document.body.append(el);
    el.addEventListener('click', onClick);
  }
  return el;
}

const STATE_ICON = { ok: 'check', err: 'info', skip: 'check', work: 'refresh', wait: 'clock' };
function paint(st) {
  if (!st || !st.total) return;
  const el = box();
  const work = st.items.filter((x) => x.state === 'work');
  const pct = Math.round((st.done / st.total) * 100);
  const vid = (x) => st.video?.id === x.id ? ` · видео ${st.video.mode === 'phone' ? 'телефон' : 'компьютер'} ${st.video.p}%` : '';
  const errs = st.items.filter((x) => x.state === 'err').length;
  const ok = st.items.filter((x) => x.state === 'ok').length;
  const skip = st.items.filter((x) => x.state === 'skip').length;
  const head = st.running ? `Демо: ${st.done} из ${st.total}` : ok ? `Демо готовы: ${ok} из ${st.total}` : skip === st.total ? 'Демо уже были у всех' : `Не получилось: ${errs} из ${st.total}`;
  el.innerHTML = `<div class="bd-h"><b>${head}</b><span class="grow"></span>
${st.stopping ? '<span class="muted small">Останавливаю</span>' : st.running ? `<button class="btn sm ghost" data-bd="stop" title="Доделать начатые и остановиться">Остановить</button>` : `<button class="ibtn" data-bd="close" title="Закрыть">${icon('x', 14)}</button>`}</div>
<div class="bd-bar"><i style="width:${st.running ? Math.max(4, pct) : 100}%"></i></div>
${st.running && work.length ? `<ul class="bd-now">${work.slice(0, 5).map((x) => `<li><b>${esc(x.name)}</b><span>${esc(x.step)}${vid(x)}</span></li>`).join('')}</ul>${work.length > 5 ? `<p class="muted small">И ещё ${work.length - 5}</p>` : ''}` : ''}
<p class="muted small">${st.running ? (work.length ? '' : 'Готовлюсь') : errs ? `С ошибками: ${errs}. Нажмите на строку, чтобы открыть карточку.` : 'Все сайты собраны. Нажмите на строку, чтобы открыть карточку.'}</p>
<details ${open && !st.running ? 'open' : ''}><summary class="small">Список</summary><ul class="bd-list">${st.items
    .map((x) => `<li class="bd-${x.state}" data-bd="lead" data-id="${esc(x.id)}" title="${esc(x.error || x.step)}">${icon(STATE_ICON[x.state] || 'clock', 12)}<span>${esc(x.name)}</span><small>${esc(x.error && x.state !== 'ok' ? x.error : x.step)}</small></li>`)
    .join('')}</ul></details>`;
}

async function poll() {
  try {
    const fresh = [];
    const st0 = await api('/api/demo/bulk');
    for (const x of st0.items || []) if ((x.state === 'ok' || x.state === 'err') && !seen.has(x.id)) fresh.push(x.id);
    const st = fresh.length ? await api('/api/demo/bulk?leads=' + fresh.join(',')) : st0;
    fresh.forEach((id) => seen.add(id));
    for (const l of st.leads || []) upsert(l);
    if (st.total) paint(st);
    if (!st.running) {
      stop();
      if (fresh.length || st.finishedAt > Date.now() - 4000) {
        const ok = st.items.filter((x) => x.state === 'ok').length;
        toast(ok ? `Демо готовы: ${ok} из ${st.total}` : 'Новых демо нет: у выбранных они уже были');
      }
    }
  } catch {
    /* сервер занят: спросим ещё раз */
  }
}
function watch() {
  stop();
  timer = setInterval(poll, 1500);
  poll();
}
function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

async function onClick(e) {
  const b = e.target.closest('[data-bd]');
  if (!b) return;
  const act = b.dataset.bd;
  if (act === 'close') { $('#bulk-demo')?.remove(); open = false; return; }
  if (act === 'stop') {
    try { paint(await api('/api/demo/bulk', { method: 'DELETE' })); toast('Доделаю начатые и остановлюсь'); } catch (err) { toast(err.message, 'err'); }
    return;
  }
  if (act === 'lead' && state.leads.has(b.dataset.id)) openDrawer(b.dataset.id);
}

// После перезапуска окна: если сборка ещё идёт, показываем её ход
export async function initBulkDemo() {
  try {
    const st = await api('/api/demo/bulk');
    if (st.running) {
      st.items.filter((x) => x.state === 'ok' || x.state === 'err').forEach((x) => seen.add(x.id));
      paint(st);
      watch();
    }
  } catch {}
}
