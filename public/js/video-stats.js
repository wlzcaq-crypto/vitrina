// Режим TikTok в «Статистике»: панель подготовки и чистый кадр для записи.
// Два вида: настоящие цифры и пример, посчитанный от суммы. Пример в кадре подписан «Пример расчёта».
import { esc, icon, api, toast } from './util.js';
import { state } from './state.js';
import { isTouched, isReplied } from './reply-stats.js';
import { KINDS, calcVideo, cleanVideo, ownRates } from './video-math.js';

const START = 60000;
const rub = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
let root = null, draw = () => {};
let open = false; // панель подготовки на экране
let source = 'real'; // real | calc
let rec = false; // идёт запись: на экране только статистика
let cur = null; // введённое человеком
let saveT = 0, drawT = 0;

export const isRec = () => rec;
export const isCalc = () => source === 'calc' && (open || rec);

function rates() {
  const sent = [...state.leads.values()].filter(isTouched);
  const replied = sent.filter(isReplied);
  return ownRates({ sent: sent.length, replied: replied.length, won: replied.filter((l) => l.status === 'deal').length });
}
const input = () => (cur ||= cleanVideo(state.settings?.tiktokStats) || cleanVideo({ earned: START }));
function filled() {
  const t = input(), r = rates();
  return { earned: t.earned, price: t.price || Number(state.settings?.priceFrom) || 15000, reply: t.reply || r.reply, close: t.close || r.close, own: r.own, kinds: t.kinds.length ? t.kinds : KINDS, support: Number(state.settings?.priceSupport) || 0 };
}
export const videoData = () => calcVideo(filled());

export const videoButton = () => (state.settings?.tiktokMode ? `<button class="btn tt-btn" data-tt aria-expanded="false">${icon('play', 14)}TikTok</button>` : '');
export const videoNote = '<span class="tt-note" data-tt-note hidden>Пример расчёта</span>';
export const videoPanel = '<section class="st-card tt-panel" data-tt-panel aria-label="Подготовка к записи" hidden></section>';

function sumText() {
  const f = filled(), d = calcVideo(f);
  if (!d.won) return 'Впишите сумму, и статистика посчитается.';
  const odd = d.won * f.price !== d.money ? ` Сумма не делится на цену ровно, поэтому средний чек ${rub(d.check)}.` : '';
  return `Сделок ${d.won}, ответов ${d.replied}, сообщений ${d.sent}.${odd}`;
}

const field = (k, label, value, attrs, hint = '') => `<label class="field"><span>${label}</span><input class="inp mono" data-tt-in="${k}" type="number" inputmode="decimal" ${attrs} value="${value}">${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;

function panelHtml() {
  const f = filled();
  const from = (k) => (input()[k] ? '' : f.own[k] ? 'из вашей статистики' : 'осторожный ориентир');
  return `<div class="tt-top"><div class="seg" role="group" aria-label="Какие цифры показать">${[['real', 'Мои настоящие'], ['calc', 'Пример от суммы']].map(([v, n]) => `<button data-tt-src="${v}" class="${source === v ? 'on' : ''}" aria-pressed="${source === v}">${n}</button>`).join('')}</div>
<div class="tt-acts"><button class="btn" data-tt-act="replay">${icon('refresh', 14)}Анимация заново</button><button class="btn pri" data-tt-act="rec">${icon('play', 14)}Начать запись</button></div></div>
${source === 'calc'
    ? `<div class="tt-nums">${field('earned', 'Заработано, ₽', f.earned, 'min="0" step="1000"')}${field('price', 'Цена сайта, ₽', f.price, 'min="100" step="500"')}${field('reply', 'Отвечают, %', f.reply, 'min="0.5" max="100" step="0.5"', from('reply'))}${field('close', 'Покупают из ответивших, %', f.close, 'min="0.5" max="100" step="0.5"', from('close'))}</div>
<label class="field tt-kinds"><span>Ниши через запятую</span><input class="inp" data-tt-in="kinds" value="${esc(f.kinds.join(', '))}" maxlength="340"></label>
<p class="tt-sum" data-tt-sum role="status">${sumText()}</p><p class="muted small">В кадре будет подпись «Пример расчёта». Настоящая база не меняется.</p>`
    : '<p class="muted small">Ваша настоящая статистика за выбранный период. На записи не будет меню, этой панели, кнопки «TikTok» и названий заведений.</p>'}`;
}

function sync(full = true) {
  if (!root?.isConnected) return;
  const p = root.querySelector('[data-tt-panel]');
  p.hidden = !open;
  if (open && full) p.innerHTML = panelHtml();
  const b = root.querySelector('[data-tt]');
  b?.classList.toggle('on', open);
  b?.setAttribute('aria-expanded', String(open));
  root.querySelector('[data-tt-note]').hidden = !isCalc();
  root.querySelector('[data-period]').hidden = isCalc(); // пример от периода не зависит
}

function setRec(v) {
  rec = v;
  document.body.classList.toggle('tt-rec', v);
  root?.querySelector('[data-tt-hint]')?.remove();
  sync();
  if (!root?.isConnected) return;
  if (v) {
    document.activeElement?.blur();
    root.insertAdjacentHTML('beforeend', '<div class="tt-hint" data-tt-hint>Пробел: анимация заново. Esc: выйти. Подсказка сейчас исчезнет.</div>');
  }
  draw(v);
}

function save() {
  clearTimeout(saveT);
  const body = { tiktokStats: cur };
  saveT = setTimeout(() => api('/api/settings', { method: 'PUT', body }).then((r) => { state.settings.tiktokStats = r.tiktokStats; }).catch((e) => toast(e.message, 'err')), 600);
}

function onInput(e) {
  const k = e.target.dataset.ttIn;
  if (!k) return;
  const v = e.target.value;
  cur = cleanVideo({ ...input(), [k]: k === 'kinds' ? v.split(',') : v });
  root.querySelector('[data-tt-sum]').textContent = sumText();
  if (k === 'reply' || k === 'close') e.target.parentElement.querySelector('small')?.remove(); // теперь это своё число, не ориентир
  save();
  clearTimeout(drawT);
  drawT = setTimeout(() => draw(false), 200);
}

function onClick(e) {
  if (e.target.closest('[data-tt]')) {
    open = !open;
    sync();
    return draw(open);
  }
  const src = e.target.closest('[data-tt-src]')?.dataset.ttSrc;
  if (src) {
    source = src;
    sync();
    root.querySelector(`[data-tt-src="${src}"]`)?.focus();
    return draw(true);
  }
  const act = e.target.closest('[data-tt-act]')?.dataset.ttAct;
  if (act === 'replay') draw(true);
  if (act === 'rec') setRec(true);
}

document.addEventListener('keydown', (e) => {
  if (!rec) return;
  if (!root?.isConnected || e.key === 'Escape') return setRec(false);
  if (e.key === ' ') {
    e.preventDefault();
    draw(true);
  }
});
window.addEventListener('hashchange', () => rec && setRec(false));

/** Подключить режим к странице статистики. redraw(replay) перерисовывает цифры. */
export function bindVideo(el, redraw) {
  root = el;
  draw = redraw;
  open = false;
  cur = null;
  root.addEventListener('input', onInput);
  root.addEventListener('click', onClick);
}
