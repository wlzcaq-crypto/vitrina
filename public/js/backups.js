// «Настройки → База и копии»: ежедневная копия и возврат из неё одной кнопкой (lib/backup.js, lib/backup-merge.js).
import { $, api, esc, icon, toast } from './util.js';
import { state } from './state.js';
import { confirmModal } from './modals.js';

const two = (n) => String(n).padStart(2, '0');
const dayKey = (t) => new Date(t).toDateString();
const clock = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export function whenText(t, now = Date.now()) {
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const d = dayKey(t) === dayKey(now) ? 'сегодня' : dayKey(t) === dayKey(y) ? 'вчера' : new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
  return `${d} в ${clock(t)}`;
}
const size = (n) => (n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' МБ' : Math.max(1, Math.round(n / 1e3)) + ' КБ');
const isUndo = (n) => /-before-restore/.test(n);
const label = (x) => (isUndo(x.name) ? 'перед возвратом' : x.daily ? 'ежедневная' : /-manual/.test(x.name) ? 'вручную' : /-bot/.test(x.name) ? 'из бота' : /-restored/.test(x.name) ? 'после возврата' : 'перед изменением ответов');

export const backupCardHtml = () => `<section class="set-card" id="bk-card"><h2>Копия раз в день</h2>
<p class="hint">Витрина сама сохраняет карточки и переписку каждый день, когда запущена. Хранятся последние 14 дней.</p>
<p class="res" id="bk-state">Загружаю…</p>
<div class="row"><button class="btn pri" id="bk-back" disabled>${icon('refresh')}Вернуть из последней копии</button><button class="btn" id="bk-now">${icon('check')}Сделать копию сейчас</button></div>
<div id="bk-list" class="bl-list"></div>
<p class="hint" id="bk-where"></p></section>`;

export const moveCardHtml = () => `<section class="set-card" id="mv-card"><h2>Перенос на другой компьютер</h2>
<p class="hint">Скачайте файл здесь и откройте его в Витрине на другом компьютере. Файл заменит там всю базу вместе с настройками.</p>
<label class="tog"><input type="checkbox" id="bk-keys"><span class="sw"></span>Вместе с ключами нейросетей, 2ГИС и Vercel (храните такой файл только у себя)</label>
<div class="row"><a class="btn" id="bk-dl" href="/api/backup" download>${icon('download')}Скачать базу файлом</a><label class="btn ghost">${icon('upload')}Заменить базу файлом<input type="file" id="bk-file" accept=".json,application/json" hidden></label></div></section>`;

export async function mountBackupCard(el) {
  const card = $('#bk-card', el);
  let items = [];
  const draw = (r) => {
    items = r.items;
    const last = items.find((x) => !isUndo(x.name)), st = $('#bk-state', card);
    const bad = r.error || '';
    st.className = 'res ' + (bad ? 'err' : last ? 'ok' : '');
    st.textContent = bad ? `Сегодняшняя копия не записалась: ${bad}` : last ? `Последняя копия: ${whenText(last.at)}` : 'Копий пока нет. Первая появится, когда в базе будут карточки';
    $('#bk-back', card).disabled = !last;
    $('#bk-back', card).dataset.v = last?.name || '';
    $('#bk-list', card).innerHTML = items.length ? `<ul class="docs">${items.map((x) => `<li><span><b>${esc(whenText(x.at))}</b><small class="muted">${label(x)} · ${size(x.size)}</small></span><button class="btn sm ghost" data-back="${esc(x.name)}">${isUndo(x.name) ? 'Отменить возврат' : 'Вернуть'}</button></li>`).join('')}</ul>` : '';
    $('#bk-where', card).textContent = r.outer ? `Вторая такая же копия, без ключей, лежит отдельно от программы: ${r.outer}${r.outerError ? `. Сейчас записать туда не получилось: ${r.outerError}` : ''}` : `Папка с копиями: ${r.dir}`;
  };
  card.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    b.disabled = true;
    try {
      if (b.id === 'bk-now') {
        draw(await api('/api/backups', { method: 'POST', body: {} }));
        toast('Копия сохранена');
      } else await bringBack(b.dataset.back || b.dataset.v);
    } catch (err) {
      toast(err.message, 'err');
    }
    b.disabled = false;
  };
  try { draw(await api('/api/backups')); } catch (e) { $('#bk-state', card).textContent = e.message; }
}

/** Что покажем перед возвратом: сначала итог, потом чего он не тронет. */
export function backText(p) {
  if (p.fresh) return { title: `Вернуть базу: ${p.total}?`, text: 'Вернутся карточки, переписка и настройки из копии.', ok: 'Вернуть' };
  const some = p.returned + p.talk + p.dropped;
  const lines = [];
  if (p.undo) {
    lines.push(`Прошлый возврат отменится. ${p.dropped ? `Уйдут карточки, которые он вернул: ${p.dropped}. ` : ''}${p.changed ? `Станут прежними изменённые карточки: ${p.changed}. ` : ''}${p.returned ? `Вернутся удалённые: ${p.returned}. ` : ''}`.trim());
  } else {
    lines.push(p.returned ? `Вернутся удалённые карточки с перепиской: ${p.returned}.` : 'Удалённых после этой копии карточек нет.');
    if (p.talk) lines.push(`Вернётся пропавшая переписка: ${p.talk}.`);
    if (p.blocked) lines.push(`Не вернутся те, кого вы убрали в чёрный список: ${p.blocked}.`);
    if (p.twins) lines.push(`Уже найдены заново, второй раз не добавятся: ${p.twins}.`);
  }
  lines.push('Новые карточки, отправленные сообщения, ответы и оплаты останутся. Текущая база перед этим сохранится, возврат можно отменить.');
  return { title: p.undo ? 'Отменить возврат?' : 'Вернуть из копии?', text: lines.join(' '), ok: p.undo ? 'Отменить возврат' : 'Вернуть', check: !p.undo && p.changed ? `Ещё вернуть прежний вид изменённым карточкам: ${p.changed}` : '', nothing: !some && !p.changed };
}

async function bringBack(name) {
  const p = await api('/api/backups/preview', { body: { name } });
  const t = backText(p);
  if (t.nothing) return toast(p.undo ? 'Отменять нечего' : 'Возвращать нечего: всё из этой копии на месте. Если карточки пропали раньше, выберите в списке копию постарше');
  const yes = await confirmModal({ ...t, danger: false });
  if (!yes) return;
  const r = await api(`/api/restore?name=${encodeURIComponent(name)}${yes === 'checked' ? '&full=1' : ''}`, { method: 'POST', body: {} });
  sessionStorage.setItem('bk-done', p.undo ? 'Возврат отменён' : r.returned ? `Вернулось карточек: ${r.returned}` : 'Готово, база возвращена');
  location.reload();
}

export function mountMoveCard(el) {
  const card = $('#mv-card', el);
  card.onchange = async (e) => {
    const t = e.target;
    if (t.id === 'bk-keys') return void ($('#bk-dl', card).href = '/api/backup' + (t.checked ? '?keys=1' : ''));
    const f = t.id === 'bk-file' && t.files?.[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text().finally(() => (t.value = '')));
      if (!obj.leads) throw new Error('В файле нет базы Витрины');
      if (!(await confirmModal({ title: `Заменить базу файлом: ${Object.keys(obj.leads).length} заведений?`, text: `Сейчас в базе ${state.leads.size}. Всё, чего нет в файле, из базы уйдёт. Текущая база сначала сохранится отдельной копией.`, ok: 'Заменить', danger: false }))) return;
      const r = await api('/api/restore', { method: 'POST', body: obj });
      sessionStorage.setItem('bk-done', `Заведений в базе: ${r.leads}`);
      location.reload();
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Это не файл базы Витрины' : err.message, 'err');
    }
  };
}

/** После перезапуска: чем кончился возврат, и предупреждение, если базу пришлось открыть из копии. */
export async function showRecovered() {
  const done = sessionStorage.getItem('bk-done');
  if (done) { sessionStorage.removeItem('bk-done'); toast(done); }
  const r = state.recovered;
  if (!r || localStorage.getItem('bk-recovered') === String(r.at)) return;
  await confirmModal({ title: 'База открыта из копии', text: `Файл базы испортился, поэтому Витрина открыла копию: ${whenText(r.copyAt)}. Сообщения, отправленные позже, в ней могут не значиться. Прежде чем запускать рассылку, сверьте последние чаты в мессенджерах. Испорченный файл сохранён в папке data: ${r.broken}.`, ok: 'Понятно', danger: false, cancel: false });
  localStorage.setItem('bk-recovered', String(r.at));
}
