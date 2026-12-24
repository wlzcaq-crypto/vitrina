// Автор программы закрыл доступ этой установке (lib/usage.js). База и файлы на месте, их можно забрать.
import { $, api } from './util.js';
import { bindKeyForm, keyForm } from './access-key.js';
import { confirmModal } from './modals.js';
import { revokeData, initTerms } from './terms.js';
import { state } from './state.js';

const SAVE = '<a class="btn" href="/api/export.xlsx" download>Скачать базу в Excel</a><a class="btn ghost" href="/api/backup" download>Резервная копия</a>';
/** Доступ закрыли, пока программа открыта: показать экран сразу, а не при следующем нажатии. */
export function watchLock() {
  const look = () => api('/api/access').then((r) => { if (r.blocked) location.reload(); else notice(r); }).catch(() => {});
  look();
  setInterval(look, 15e3);
}
let shown = 0;
/** Автор отключил часть функций или прислал сообщение: человек видит и то и другое. */
async function notice(r) {
  const el = $('#side-off');
  if (el) {
    el.hidden = !r.off?.length;
    el.textContent = r.off?.length ? 'Автор Витрины отключил: ' + r.off.join(', ') : '';
  }
  // окно условий важнее: сообщение подождёт
  if (!r.msg || shown === r.msg.id || $('#terms') || $('#modal-root')?.firstElementChild) return;
  shown = r.msg.id;
  const confirmed = await confirmModal({ title: 'Сообщение от автора Витрины', text: r.msg.t, ok: 'Подтвердить прочтение', danger: false });
  if (!confirmed) return;
  await api('/api/access/read', { body: { id: r.msg.id } }).catch(() => { shown = 0; });
}
function watch(a) {
  const box = $('.lock');
  if (a.agreed) {
    box.insertAdjacentHTML('beforeend', '<button class="btn ghost" id="lock-revoke">Отозвать согласие</button><p role="status" id="revoke-error"></p>');
    $('#lock-revoke').onclick = async (e) => {
      const btn = e.currentTarget;
      if (!await confirmModal({ title: 'Отозвать согласие?', text: 'Витрина прекратит отправку сведений и запросит удаление записи. Ваша база останется на компьютере. Запрет на вход сохранится.', ok: 'Отозвать' })) return;
      btn.disabled = true;
      try { await revokeData(); } catch (err) { $('#revoke-error').textContent = err.message; btn.disabled = false; }
    };
  }
  notice(a);
  setInterval(() => api('/api/access').then((r) => {
    if (!r.blocked || r.agreed !== a.agreed || r.deletionPending !== a.deletionPending) return location.reload();
    return notice(r);
  }).catch(() => {}), 10e3);
}

export async function showLocked() {
  const a = await api('/api/access').catch(() => ({}));
  if (a.agreed === false) {
    $('#app').innerHTML = `<div class="empty lock"><h2>Доступ к Витрине закрыт</h2>
<p>Согласие на передачу сведений отозвано. ${a.deletionPending ? 'Сервер ещё не подтвердил удаление записи. Витрина повторит запрос автоматически.' : ''}</p>
<div class="row">${SAVE}</div><button class="btn" id="lock-terms">Открыть условия и проверить доступ</button></div>`;
    $('#lock-terms').onclick = async () => {
      state.terms = { accepted: null, deletionPending: a.deletionPending };
      await initTerms();
    };
    return watch(a);
  }
  if (a.why === 'key') return showNeedKey(a);
  document.querySelectorAll('dialog[open]').forEach((d) => d.remove());
  $('#app').innerHTML = `<div class="empty lock"><h2>Доступ к Витрине закрыт</h2>
<p>Автор программы закрыл доступ для этого компьютера${a.until ? ` до ${new Date(a.until).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Потом Витрина откроется сама` : ''}. Поиск, рассылка и бот остановлены. Ваша база на месте: если доступ вернут, всё будет как было.</p>
<form class="field" id="appeal"><label for="appeal-t">Считаете, что это ошибка? Напишите автору</label>
<textarea class="txt" id="appeal-t" rows="5" maxlength="1000" placeholder="Кто вы и почему доступ нужно вернуть"></textarea>
<p class="small muted">Сообщение придёт автору в Telegram вместе с названием этого компьютера и городом. Чтобы вам ответили, оставьте контакт.</p>
<div class="row"><button class="btn acc">Отправить автору</button><button type="button" class="btn" id="lock-check">Проверить снова</button></div></form>
<p class="res" id="lock-res" role="status"></p>
<p class="small muted">Свои данные можно забрать: <a class="lnk" href="/api/export.xlsx" download>база в Excel</a>, <a class="lnk" href="/api/backup" download>резервная копия</a>.</p></div>`;
  $('#appeal').addEventListener('submit', async (e) => {
    e.preventDefault();
    const send = $('#appeal .acc'), t = $('#appeal-t'), res = $('#lock-res');
    send.disabled = true;
    res.className = 'res';
    res.textContent = 'Отправляю…';
    try {
      await api('/api/access/appeal', { body: { text: t.value } });
      t.value = '';
      res.className = 'res ok';
      res.textContent = 'Отправлено. Если автор вернёт доступ, Витрина откроется сама.';
    } catch (err) {
      res.className = 'res err';
      res.textContent = err.message;
    }
    send.disabled = false;
  });
  const btn = $('#lock-check');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const res = $('#lock-res');
    res.className = 'res';
    try {
      const r = await api('/api/access/check', { method: 'POST' });
      if (!r.blocked) return location.reload();
      res.textContent = r.ok ? 'Доступ пока закрыт.' : 'Нет связи с сервером автора. Попробуйте позже.';
    } catch (e) {
      res.textContent = e.message;
    }
    btn.disabled = false;
  });
  // доступ вернули, пока окно открыто
  watch(a);
}

const ASKED = {
  wait: ['ok', 'Запрос отправлен. Когда автор его одобрит, Витрина откроется сама, окно можно не закрывать.'],
  no: ['err', 'Автор отклонил запрос. Можно написать ещё раз или ввести ключ.'],
};
function showNeedKey(a) {
  const [cls, note] = ASKED[a.asked] || ['', ''];
  $('#app').innerHTML = `<div class="empty lock"><h2>Вход в Витрину</h2>
<p>Введите ключ, который вам дал автор, или попросите у него доступ. Это нужно один раз: после обновлений вход останется.</p>
${keyForm(a)}
<form class="field" id="ask"><label for="ask-t">Нет ключа? Отправьте запрос</label>
<textarea class="txt" id="ask-t" rows="3" maxlength="300" placeholder="Как вас зовут и откуда узнали о Витрине"></textarea>
<p class="small muted">Автор получит его в Telegram вместе с названием этого компьютера и городом.</p>
<div class="row"><button class="btn">${a.asked ? 'Отправить ещё раз' : 'Отправить запрос'}</button><button type="button" class="btn ghost" id="lock-check">Проверить ответ</button></div>
<p class="res ${cls}" id="ask-res" role="status">${note}</p></form>
<p class="small muted">Свои данные можно забрать: <a class="lnk" href="/api/export.xlsx" download>база в Excel</a>, <a class="lnk" href="/api/backup" download>резервная копия</a>.</p></div>`;
  const opened = (r) => !r.blocked && location.reload();
  bindKeyForm($('#app'), opened);
  const res = $('#ask-res'), say = (c, t) => { res.className = 'res ' + c; res.textContent = t; };
  $('#ask').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('#ask .btn');
    b.disabled = true;
    say('', 'Отправляю…');
    try {
      const r = await api('/api/access/request', { body: { text: $('#ask-t').value } });
      if (opened(r)) return;
      say(...ASKED.wait);
      $('#ask-t').value = '';
      b.textContent = 'Отправить ещё раз';
    } catch (err) {
      say('err', err.message);
    }
    b.disabled = false;
  });
  $('#lock-check').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const c = await api('/api/access/check', { method: 'POST' }).catch(() => ({})), r = await api('/api/access').catch(() => ({ blocked: true }));
    if (!r.blocked) return location.reload();
    say(...(!c.ok ? ['err', 'Нет связи с сервером автора. Попробуйте позже.'] : ASKED[r.asked] || ['', 'Доступ пока не выдан.']));
    e.target.disabled = false;
  });
  $('#akey').focus();
  watch(a);
}
