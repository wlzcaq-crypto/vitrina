// Автор программы закрыл доступ этой установке (lib/usage.js). База и файлы на месте, их можно забрать.
import { $, api } from './util.js';

export function showLocked() {
  $('#app').innerHTML = `<div class="empty"><h2>Доступ к Витрине закрыт</h2>
<p>Автор программы закрыл доступ для этого компьютера. Рассылка и бот остановлены.</p>
<p>Ваша база и файлы на месте. Если доступ вернут, всё останется как было, а рассылку можно будет продолжить.</p>
<div class="row"><button class="btn acc" id="lock-check">Проверить снова</button><a class="btn" href="/api/export.xlsx" download>Скачать базу в Excel</a><a class="btn ghost" href="/api/backup" download>Резервная копия</a></div>
<p class="res" id="lock-res" role="status"></p>
<p>Считаете, что это ошибка? <a class="lnk" href="https://github.com/wlzcaq-crypto/vitrina/issues" target="_blank" rel="noopener">Напишите автору</a>. Страница открыта для всех, не пишите там личные данные.</p></div>`;
  const btn = $('#lock-check');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const res = $('#lock-res');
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
  setInterval(() => api('/api/access').then((r) => !r.blocked && location.reload()).catch(() => {}), 30e3);
}
