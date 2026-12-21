// Условия пользования: окно согласия при первом запуске и после каждого обновления.
// Текст один на всё: public/terms.md (он же виден на GitHub). Поменяли текст: поднимите номер и дату в строке «Редакция N от …».
// Окно закрывает только экран. Сервер его не ждёт: рассылка, бот и проверка ответов идут дальше,
// иначе после ночного обновления всё встало бы до утра.
import { $, api, esc } from './util.js';
import { state } from './state.js';

const PAGE = 'https://github.com/wlzcaq-crypto/vitrina/blob/main/public/terms.md';

export const editionOf = (md) => (String(md || '').match(/^Редакция\s+(\d+)/m) || [])[1] || '';

/** Зачем показать окно: first (ещё не соглашались) | text (условия изменились) | update (вышла версия) | '' (не надо) */
export function termsReason(accepted, app, edition) {
  if (!accepted?.at) return 'first';
  if (edition && accepted.edition !== edition) return 'text';
  return accepted.app !== app ? 'update' : '';
}

const line = (s) => esc(s).replace(/https:\/\/[\w./-]*[\w/-]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);

export function termsHtml(md) {
  let html = '', list = false;
  for (const raw of String(md || '').split(/\r?\n/)) {
    const s = raw.trim();
    const item = s.startsWith('- ');
    if (!s || s.startsWith('# ')) continue;
    if (item !== list) html += item ? '<ul>' : '</ul>';
    list = item;
    if (item) html += `<li>${line(s.slice(2))}</li>`;
    else if (s.startsWith('## ')) html += `<h3>${esc(s.slice(3))}</h3>`;
    else html += `<p>${line(s)}</p>`;
  }
  return html + (list ? '</ul>' : '');
}

async function loadTerms() {
  try {
    const r = await fetch('/terms.md', { cache: 'no-store' });
    const md = r.ok ? await r.text() : '';
    if (editionOf(md)) return md;
  } catch {}
  return '';
}

const WHY = {
  first: 'Прочитайте условия, прежде чем начать.',
  text: 'Условия изменились. Прочитайте новую редакцию.',
  update: 'Витрина обновилась. Условия прежние, подтвердите согласие ещё раз.',
};

function openDialog(md, reason) {
  $('#terms')?.remove();
  const d = document.createElement('dialog');
  d.id = 'terms';
  d.className = 'modal terms';
  d.setAttribute('aria-labelledby', 'terms-h');
  d.innerHTML = `<div class="terms-h"><h2 id="terms-h">Условия пользования</h2>${reason ? `<p class="sec">${WHY[reason]}</p>` : ''}</div>
<div class="terms-t" tabindex="0" role="region" aria-label="Текст условий">${md ? termsHtml(md) : `<p>Текст не загрузился. Он есть на GitHub: <a href="${PAGE}" target="_blank" rel="noopener">открыть условия</a>.</p>`}</div>
${reason
    ? `<label class="tog"><input type="checkbox" id="terms-ok"><span class="sw"></span>Я прочитал(а) условия и согласен(на) с ними</label>
<p class="terms-no sec" id="terms-no" role="status" hidden>Без согласия пользоваться Витриной нельзя. Закройте программу.</p>
<div class="row m-actions"><button class="btn" data-t="no">Не согласен</button><button class="btn acc" data-t="yes" disabled>Согласен, продолжить</button></div>`
    : '<div class="row m-actions"><button class="btn" data-t="close">Закрыть</button></div>'}`;
  document.body.append(d);
  // клавиши окна не доходят до программы под ним (Esc, Ctrl+J)
  d.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (reason && e.key === 'Escape') e.preventDefault();
  });
  let done = !reason;
  d.addEventListener('cancel', (e) => reason && e.preventDefault());
  d.addEventListener('close', () => (done ? d.remove() : d.showModal()));
  const yes = $('[data-t=yes]', d);
  $('#terms-ok', d)?.addEventListener('change', (e) => {
    yes.disabled = !e.target.checked;
    $('#terms-no', d).hidden = true;
  });
  d.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-t]')?.dataset.t;
    if (act === 'close') d.close();
    if (act === 'no') $('#terms-no', d).hidden = false;
    if (act !== 'yes') return;
    yes.disabled = true;
    try {
      state.terms.accepted = await api('/api/terms/accept', { body: { edition: editionOf(md) } });
      done = true;
      d.close();
    } catch (err) {
      yes.disabled = false;
      const no = $('#terms-no', d);
      no.textContent = `Не удалось сохранить согласие: ${err.message}`;
      no.hidden = false;
    }
  });
  d.showModal();
  $('.terms-t', d).focus();
}

/** Просто почитать: настройки и плашка обновления */
export async function openTerms() {
  const md = await loadTerms();
  if (!$('#terms')) openDialog(md, '');
}

export async function initTerms() {
  if (!state.terms || state.terms.skip) return;
  const md = await loadTerms();
  const reason = termsReason(state.terms.accepted, state.terms.app, editionOf(md));
  if (reason) openDialog(md, reason);
}

export function termsCard() {
  const a = state.terms?.accepted;
  return `<section class="set-card"><h2>Условия пользования</h2>
<p class="sec">${a?.at ? `Вы согласились ${new Date(a.at).toLocaleDateString('ru-RU')}, версия программы ${esc(a.app)}.` : 'Согласие ещё не дано.'}</p>
<div class="row"><button class="btn" data-act="terms">Открыть условия</button></div></section>`;
}
