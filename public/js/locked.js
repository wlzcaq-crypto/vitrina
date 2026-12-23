// Автор программы закрыл доступ этой установке (lib/usage.js). База и файлы на месте, их можно забрать.
import { $, api } from './util.js';
import { bindKeyForm, keyForm } from './access-key.js';

const SAVE = '<a class="btn" href="/api/export.xlsx" download>Скачать базу в Excel</a><a class="btn ghost" href="/api/backup" download>Резервная копия</a>';
/** Доступ закрыли, пока программа открыта: показать экран сразу, а не при следующем нажатии. */
export const watchLock = () => setInterval(() => api('/api/access').then((r) => r.blocked && location.reload()).catch(() => {}), 15e3);
const watch = () => setInterval(() => api('/api/access').then((r) => !r.blocked && location.reload()).catch(() => {}), 30e3);

export async function showLocked() {
  const a = await api('/api/access').catch(() => ({}));
  if (a.why === 'key') return showNeedKey(a);
  document.querySelectorAll('dialog[open]').forEach((d) => d.remove());
  $('#app').innerHTML = `<div class="empty lock"><h2>Доступ к Витрине закрыт</h2>
<p>Автор программы закрыл доступ для этого компьютера. Поиск, рассылка и бот остановлены. Ваша база на месте: если доступ вернут, всё будет как было.</p>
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
  watch();
}

function showNeedKey(a) {
  $('#app').innerHTML = `<div class="empty"><h2>Введите ключ Витрины</h2>
<p>Витрина работает по ключу. Его даёт автор программы, вводится он один раз.</p>
${keyForm(a)}
<p>Ваша база и файлы на месте.</p>
<div class="row">${SAVE}</div></div>`;
  bindKeyForm($('#app'), (r) => !r.blocked && location.reload());
  $('#akey').focus();
  watch();
}
