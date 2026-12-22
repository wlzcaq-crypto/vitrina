// «Рейд по улице»: выбрать улицу или место на карте, получить порядок обхода, листовки с кодом на демо и маршрутный лист.
// Правила: raid-rules.js. PDF собирает сервер (lib/raid.js), демо с листовкой не снимается до напечатанной даты.
import { $, esc, icon, api, toast, plural } from './util.js';
import { state, on, savePrefs, upsert, PRES_LABEL } from './state.js';
import { loadLeaflet, baseMap } from './map.js';
import { openDrawer } from './drawer.js';
import { openBulkDemo } from './bulkdemo.js';
import { canVisit, hasPoint, routeOrder, streetsOf, walk } from './raid-rules.js';

const MAX = 60;
const places = (n) => `${n} ${plural(n, 'заведение', 'заведения', 'заведений')}`;
const dayRu = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

// выбор живёт, пока открыта программа: из карточки возвращаются на тот же маршрут
const f = { mode: 'street', street: '', area: [], picks: new Map(), flip: false };
let root = null, map = null, layer = null, fitted = '', job = null, timer = null, order = [], orderKey = '';

const pool = () => [...state.leads.values()].filter(canVisit);
// нормальный сайт и сети по умолчанию не берём, но отметить можно
const picked = (l) => f.picks.get(l.id) ?? (l.presence !== 'site_ok' && !l.chain);
const ready = (l) => !!l.demo?.publishedUrl;

function current() {
  const list = streetsOf(pool());
  if (!list.some((s) => s.key === f.street)) f.street = list[0]?.key || '';
  const ids = new Set(f.mode === 'area' ? f.area : list.find((s) => s.key === f.street)?.ids || []);
  const leads = pool().filter((l) => ids.has(l.id));
  const take = leads.filter(picked).slice(0, MAX), rest = leads.filter((l) => !take.includes(l));
  // порядок считаем заново, только когда сменились точки: карточки обновляются часто
  const key = take.map((l) => l.id + (hasPoint(l) ? `${l.point.lat},${l.point.lon}` : '')).join() + f.flip;
  if (key !== orderKey) {
    orderKey = key;
    order = routeOrder(take).map((l) => l.id);
    if (f.flip) order.reverse();
  }
  return { list, take: order.map((id) => state.leads.get(id)).filter(Boolean), rest };
}
const title = (list) => {
  if (f.mode === 'area') return 'Рейд: выбранный район';
  const s = list.find((x) => x.key === f.street);
  return s ? `Рейд: ${s.name}${s.city ? `, ${s.city}` : ''}` : 'Рейд';
};

function row(l, i) {
  const given = l.flyer?.given;
  const demo = ready(l) ? 'демо опубликовано' : l.demo?.slug ? 'демо не опубликовано' : 'демо нет';
  return `<li class="${i < 0 ? 'off' : ''}"><label class="rd-pick"><input type="checkbox" data-pick="${esc(l.id)}" ${i < 0 ? '' : 'checked'} aria-label="${esc(l.name)}"><span class="rd-n mono">${i < 0 ? '' : i + 1}</span></label>
<div class="rd-who"><button type="button" class="or-n" data-open="${esc(l.id)}">${esc(l.name)}</button><span class="muted small">${esc(l.address || 'без адреса')}${hasPoint(l) ? '' : ', нет точки на карте'}</span>
<span class="small ${ready(l) ? 'rd-ok' : 'muted'}">${demo}${l.presence === 'site_ok' ? `, ${PRES_LABEL.site_ok.toLowerCase()}` : ''}</span></div>
${l.flyer ? `<button type="button" class="btn sm ${given ? 'on' : ''}" data-given="${esc(l.id)}" aria-pressed="${!!given}" title="${given ? `Отдали ${dayRu(given)}` : 'Отметить, что листовку отдали'}">${given ? 'Отдано' : 'Отдал'}</button>` : ''}</li>`;
}

function jobHtml() {
  if (job?.running) return `<p class="small" role="status">${esc(job.step)}${job.done ? `, ${job.done} из ${job.total}` : ''}</p>`;
  if (job?.error) return `<p class="small rd-bad" role="alert">Не получилось: ${esc(job.error)}</p>`;
  const r = job?.result;
  if (!r) return '';
  return `<div class="rd-res"><div class="row">${r.flyers ? `<a class="btn sm" href="${esc(r.flyers)}" target="_blank" rel="noopener">${icon('file', 14)}Открыть листовки</a>` : ''}<a class="btn sm" href="${esc(r.route)}" target="_blank" rel="noopener">${icon('map', 14)}Маршрутный лист</a></div>
<p class="muted small">${r.count ? `Листовок: ${r.count}, ${r.color ? 'цветные' : 'чёрно-белые'}, листов А4: ${r.sheets}. Печатайте в масштабе 100% и разрежьте по пунктиру. Демо на них не снимутся до ${dayRu(r.until)}.` : 'Листовок нет: ни одно демо не открывается.'}${r.count && !r.color ? ' В окне печати выберите «Чёрно-белая».' : ''}</p>
${r.skipped.length ? `<details><summary class="small">Без листовки: ${r.skipped.length}</summary><ul class="small muted">${r.skipped.map((x) => `<li>${esc(x.name)}: ${esc(x.why)}</li>`).join('')}</ul></details>` : ''}</div>`;
}

function render() {
  if (!root?.isConnected) return;
  const { list, take, rest } = current();
  const s = state.settings, color = state.prefs.raidColor !== false, per = state.prefs.raidPer === 4 ? 4 : 2;
  const no = take.filter((l) => !ready(l)), w = walk(take);
  const box = $('[data-side]', root), y = $('.rd-list', box)?.scrollTop || 0;
  const focus = document.activeElement?.closest?.('[data-side]') ? document.activeElement : null;
  const back = focus && ['pick', 'given', 'open', 'rd', 'f'].filter((k) => focus.dataset[k]).map((k) => `[data-${k}="${CSS.escape(focus.dataset[k])}"]${focus.dataset.v ? `[data-v="${focus.dataset.v}"]` : ''}`)[0];
  const seg = (name, val, opts) => `<div class="seg" role="group" aria-label="${name}">${opts.map(([k, v, t]) => `<button type="button" data-rd="${k}" data-v="${v}" class="${String(val) === String(v) ? 'on' : ''}" aria-pressed="${String(val) === String(v)}">${t}</button>`).join('')}</div>`;
  box.innerHTML = `<div class="rd-top">${seg('Где идём', f.mode, [['mode', 'street', 'Улица'], ['mode', 'area', 'Место на карте']])}
${f.mode === 'street'
    ? list.length ? `<select class="sel" data-f="street" aria-label="Улица">${list.slice(0, 300).map((x) => `<option value="${esc(x.key)}" ${x.key === f.street ? 'selected' : ''}>${esc(x.name)}${x.city ? `, ${esc(x.city)}` : ''} (${x.ids.length})</option>`).join('')}</select>` : ''
    : `<p class="muted small">Подвиньте карту так, чтобы было видно только нужное место, и нажмите кнопку.</p><button type="button" class="btn" data-rd="grab">${icon('map', 14)}Взять всё, что видно</button>`}
${take.length ? `<div class="row rd-sum"><span class="small">${places(take.length)}${take.filter(hasPoint).length > 1 ? `, ${w.m >= 1000 ? `${(w.m / 1000).toFixed(1).replace('.', ',')} км` : `${w.m} м`}, ${w.min} мин пешком` : ''}</span><span class="grow"></span><button type="button" class="btn sm ghost" data-rd="flip">С другого конца</button></div>` : ''}</div>
${take.length || rest.length ? `<ol class="rd-list">${take.map(row).join('')}${rest.map((l) => row(l, -1)).join('')}</ol>` : `<div class="rd-none"><p class="sec">${f.mode === 'area' ? 'Пока ничего не выбрано.' : 'В базе нет заведений с адресом. Найдите их в поиске, улицы появятся здесь сами.'}</p></div>`}
<div class="rd-foot">${rest.length && take.length >= MAX ? `<p class="small rd-bad">За один раз не больше ${MAX}.</p>` : ''}
${no.length ? `<div class="row"><span class="small">Без демо: ${no.length}, листовки им не будет.</span><span class="grow"></span>${s.has?.vercelToken ? '<button type="button" class="btn sm" data-rd="demo">Сделать демо</button>' : '<a class="btn sm" href="#/settings?s=sites">Подключить Vercel</a>'}</div>` : ''}
${s.senderContact ? '' : '<div class="row"><span class="small rd-bad">На листовке не будет вашего контакта.</span><span class="grow"></span><a class="btn sm" href="#/settings?s=me">Вписать</a></div>'}
<div class="row">${seg('Цвет', color, [['color', 'true', 'Цветные'], ['color', 'false', 'Чёрно-белые']])}${seg('Размер', per, [['per', '2', '2 на листе'], ['per', '4', '4 на листе']])}</div>
<button type="button" class="btn pri" data-rd="go" ${!take.length || job?.running ? 'disabled' : ''}>${icon('file', 14)}${job?.running ? 'Собираю…' : take.length > no.length ? `Собрать листовки: ${take.length - no.length}` : 'Собрать маршрутный лист'}</button>
<div data-job>${jobHtml()}</div></div>`;
  const ol = $('.rd-list', box);
  if (ol) ol.scrollTop = y;
  if (back) $(back, box)?.focus({ preventScroll: true });
  drawMap(take, rest);
}

async function drawMap(take, rest) {
  let L;
  try { L = await loadLeaflet(); } catch (e) { return toast(e.message, 'err'); }
  const host = $('[data-map]', root);
  if (!host?.isConnected) return;
  if (!map || map.getContainer() !== host) { map = baseMap(L, host); layer = L.layerGroup().addTo(map); fitted = ''; }
  layer.clearLayers();
  const at = (l) => [l.point.lat, l.point.lon];
  const tip = (m, l) => m.bindTooltip(`<b>${esc(l.name)}</b><span>${esc(l.address || '')}</span>`, { direction: 'top', offset: [0, -8], className: 'map-tt' }).on('click', () => openDrawer(l.id)).addTo(layer);
  const others = f.mode === 'area' ? pool().filter((l) => !take.includes(l)) : rest;
  for (const l of others.filter(hasPoint)) tip(L.circleMarker(at(l), { radius: 5, color: '#141415', weight: 2, fillColor: '#85858b', fillOpacity: 0.8 }), l);
  const pts = take.filter(hasPoint);
  if (pts.length > 1) L.polyline(pts.map(at), { color: '#e8a33d', weight: 3, opacity: 0.75 }).addTo(layer);
  for (const l of pts) tip(L.marker(at(l), { icon: L.divIcon({ className: `rd-pin${ready(l) ? '' : ' no'}`, html: String(take.indexOf(l) + 1), iconSize: [24, 24] }), keyboard: false }), l);
  // в режиме карты вид выбирает человек: двигаем сами только в первый раз
  const key = f.mode === 'area' ? 'area' : `s:${f.street}`;
  const show = f.mode === 'area' ? busiest() : [...take, ...rest].filter(hasPoint);
  if (key !== fitted && show.length) { fitted = key; map.fitBounds(L.latLngBounds(show.map(at)).pad(0.15), { maxZoom: 17 }); }
}
// город, где заведений больше всего: вся страна на одной карте не нужна
function busiest() {
  const by = new Map();
  for (const l of pool().filter(hasPoint)) by.set(l.city || '', [...(by.get(l.city || '') || []), l]);
  return [...by.values()].sort((a, b) => b.length - a.length)[0] || [];
}

async function poll() {
  try {
    const was = job?.running;
    job = await api('/api/raid/flyers');
    if (!job.running) {
      clearInterval(timer);
      timer = null;
      for (const l of job.leads || []) state.leads.set(l.id, l);
      if (was) {
        toast(job.error || (job.result?.count ? `Листовки готовы: ${job.result.count}` : 'Маршрутный лист готов'), job.error ? 'err' : '');
        return render();
      }
    }
    const box = root?.isConnected && $('[data-job]', root);
    if (box) box.innerHTML = jobHtml();
  } catch { /* сервер занят: спросим ещё раз */ }
}
const watch = () => { clearInterval(timer); timer = setInterval(poll, 1200); };

async function act(k, v) {
  const { list, take } = current();
  if (k === 'mode') { f.mode = v; f.flip = false; }
  else if (k === 'flip') f.flip = !f.flip;
  else if (k === 'color') { state.prefs.raidColor = v === 'true'; savePrefs(); }
  else if (k === 'per') { state.prefs.raidPer = Number(v); savePrefs(); }
  else if (k === 'grab') {
    if (!map) return;
    const b = map.getBounds(), ids = pool().filter((l) => hasPoint(l) && b.contains([l.point.lat, l.point.lon])).map((l) => l.id);
    if (!ids.length) return toast('Здесь нет заведений из базы', 'err');
    if (ids.length > MAX * 2) return toast(`Здесь ${places(ids.length)}, это слишком много. Приблизьте карту`, 'err');
    f.area = ids;
  } else if (k === 'demo') return openBulkDemo(take.filter((l) => !ready(l)).map((l) => l.id), { publish: true });
  else if (k === 'go') {
    job = await api('/api/raid/flyers', { body: { ids: take.map((l) => l.id), color: state.prefs.raidColor !== false, per: state.prefs.raidPer === 4 ? 4 : 2, title: title(list) } });
    watch();
  }
  render();
}

export function mountRaid(el) {
  root = el;
  root.innerHTML = `<div class="head"><h1>Рейд по улице</h1><a class="btn" href="#/crm">${icon('back')}К воронке</a></div>
<div class="rd"><div class="rd-side" data-side></div><div class="map-wrap rd-map"><div class="lmap" data-map></div></div></div>`;
  root.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]'), g = e.target.closest('[data-given]'), b = e.target.closest('[data-rd]');
    try {
      if (o) openDrawer(o.dataset.open, 'overview', o);
      else if (g) upsert(await api('/api/raid/given', { body: { id: g.dataset.given, on: g.getAttribute('aria-pressed') !== 'true' } }));
      else if (b) await act(b.dataset.rd, b.dataset.v);
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.dataset.pick) f.picks.set(e.target.dataset.pick, e.target.checked);
    else if (e.target.dataset.f === 'street') { f.street = e.target.value; f.flip = false; }
    else return;
    render();
  });
  render();
  poll().then(() => job?.running && watch());
}
let raf = 0;
const later = () => { if (root?.isConnected) { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); } };
on('lead', later);
on('leads', later);
on('settings', later);
