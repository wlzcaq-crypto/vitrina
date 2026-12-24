// Условия пользования: окно согласия при первом запуске и после каждого обновления.
// Текст один на всё: public/terms.md (он же виден на GitHub). Поменяли текст: поднимите номер и дату в строке «Редакция N от …».
// Окно закрывает только экран. Сервер его не ждёт: рассылка, бот и проверка ответов идут дальше,
// иначе после ночного обновления всё встало бы до утра.
import { $, api, esc } from './util.js';
import { state } from './state.js';

const PAGE = 'https://github.com/wlzcaq-crypto/vitrina/blob/main/public/terms.md';

const PRIVACY = PAGE.replace('terms.md', 'privacy.md');

export const editionOf = (md) => (String(md || '').match(/^Редакция\s+(\d+)/m) || [])[1] || '';

/** Зачем показать окно: first (ещё не соглашались) | text (условия изменились) | update (вышла версия) | '' (не надо) */
export function termsReason(accepted, app, edition) {
  if (!accepted?.at) return 'first';
  if ((edition && accepted.edition !== edition) || !accepted.data) return 'text';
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
    else html += `<p>${line(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`;
  }
  return html + (list ? '</ul>' : '');
}

async function loadText(file) {
  try {
    const r = await fetch(file, { cache: 'no-store' });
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

function openDialog(md, privacy, reason, title = 'Условия пользования') {
  $('#terms')?.remove();
  const d = document.createElement('dialog');
  d.id = 'terms';
  d.className = 'modal terms';
  d.setAttribute('aria-labelledby', 'terms-h');
  d.innerHTML = `<div class="terms-h"><h2 id="terms-h">${title}</h2>${reason ? `<p class="sec">${WHY[reason]}</p>` : ''}</div>
<div class="terms-t" tabindex="0" role="region" aria-label="Текст условий">${md ? termsHtml(md) : `<p>Текст не загрузился. Он есть на GitHub: <a href="${PAGE}" target="_blank" rel="noopener">открыть условия</a>.</p>`}</div>
${reason
    ? `<label class="tog"><input type="checkbox" id="terms-ok"><span class="sw"></span>Я прочитал(а) условия и согласен(на) с ними</label>
<label class="tog"><input type="checkbox" id="terms-data"><span class="sw"></span>Согласен(на) передавать автору название компьютера, систему, IP-адрес, город и версию программы</label>
${editionOf(privacy) === '5' && editionOf(md) === '5' ? '<label class="tog"><input type="checkbox" id="terms-device"><span class="sw"></span>Дополнительно передавать версию ОС, модель процессора, объём памяти и минуты текущего сеанса (по желанию)</label>' : ''}
<details class="terms-d"><summary>Что именно отправляется и как отозвать согласие</summary><div class="terms-t" tabindex="0">${privacy ? termsHtml(privacy) : `<p>Текст не загрузился. Он есть на GitHub: <a href="${PRIVACY}" target="_blank" rel="noopener">открыть согласие</a>.</p>`}</div></details>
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
  const both = ['#terms-ok', '#terms-data'].map((x) => $(x, d)).filter(Boolean);
  for (const x of both) x.addEventListener('change', () => {
    yes.disabled = !both.every((y) => y.checked);
    $('#terms-no', d).hidden = true;
  });
  d.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-t]')?.dataset.t;
    if (act === 'close') d.close();
    if (act === 'no') $('#terms-no', d).hidden = false;
    if (act !== 'yes') return;
    yes.disabled = true;
    try {
      state.terms.accepted = await api('/api/terms/accept', { body: { edition: editionOf(md), data: $('#terms-data', d).checked, device: !!$('#terms-device', d)?.checked, privacy: editionOf(privacy) } });
      done = true;
      if (state.terms.accepted.locked || $('.lock')) return location.reload(); // вход по ключу или запросу (locked.js)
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
  const md = await loadText('/terms.md');
  if (!$('#terms')) openDialog(md, '', '');
}

export async function openPrivacy() {
  const md = await loadText('/privacy.md');
  if (!$('#terms')) openDialog(md, '', '', 'Какие сведения видит автор');
}

/** Отозвать согласие на сведения об установке: запись у автора удаляется, окно условий спросит заново */
export async function revokeData() {
  await api('/api/access/forget', { method: 'POST' });
  location.reload();
}

export async function initTerms() {
  if (!state.terms || state.terms.skip) return;
  const [md, privacy] = await Promise.all([loadText('/terms.md'), loadText('/privacy.md')]);
  const reason = termsReason(state.terms.accepted, state.terms.app, editionOf(md));
  if (reason) {
    openDialog(md, privacy, reason);
    if (state.terms.deletionPending) $('#terms .terms-h .sec').textContent = 'Согласие отозвано. Сервер ещё не подтвердил удаление записи. Витрина повторит запрос автоматически при подключении. Чтобы снова пользоваться программой, прочитайте условия.';
  }
}

export function termsCard() {
  const a = state.terms?.accepted;
  return `<section class="set-card"><h2>Условия пользования</h2>
<p class="sec">${a?.at ? `Вы согласились ${new Date(a.at).toLocaleDateString('ru-RU')}, версия программы ${esc(a.app)}.` : 'Согласие ещё не дано.'}</p>
<div class="row"><button class="btn" data-act="terms">Открыть условия</button></div>
${a?.data ? `<p class="hint">Автор программы видит название этого компьютера, IP-адрес, примерный город, версию и ключ доступа. ${a.device ? 'По вашему выбору он также видит версию ОС, модель процессора, объём памяти и длительность текущего сеанса. Чтобы изменить выбор, отзовите согласие и при повторном входе оставьте дополнительный пункт пустым.' : 'Дополнительные сведения об устройстве не передаются.'}</p>
<div class="row"><button class="btn" data-act="privacy">Что именно видно</button><button class="btn ghost" data-act="revoke-data">Отозвать согласие</button></div>` : ''}</section>`;
}
