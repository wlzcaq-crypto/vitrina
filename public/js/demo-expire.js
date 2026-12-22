// Автоудаление демо: блок в настройках и строка в карточке. Правила: lib/demo-expire.js.
import { $, esc, api, toast } from './util.js';
import { state, upsert, emit } from './state.js';

const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const WHY = { silent: 'клиент молчит', rejected: 'клиент отказал', deleted: 'карточку удаляли' };

export function expireCardHtml(s) {
  return `<section class="set-card" id="expire-card"><h2>Автоудаление демо</h2>
<p class="hint">Если клиент молчит или отказал, его демо само снимается с Vercel. Срок идёт от вашего последнего сообщения, напоминания тоже считаются. За сутки бот предупредит и даст кнопку «Оставить». Карточка остаётся в базе, демо можно вернуть. Сайты с оплатой, счётом или договором не удаляются.</p>
<label class="tog"><input type="checkbox" id="demoExpire" ${s.demoExpire ? 'checked' : ''}><span class="sw"></span>Удалять демо автоматически</label>
<div class="field"><label for="demoExpireDays">Через сколько дней</label><input class="inp mono" id="demoExpireDays" type="number" min="1" max="60" value="${esc(s.demoExpireDays ?? 3)}"></div>
<div id="expire-list" class="bl-list"></div><p class="muted small" id="expire-unsure"></p></section>`;
}

export function mountExpireCard(root) {
  const box = $('#expire-card', root);
  if (!box) return;
  const load = async () => {
    const list = $('#expire-list', box), note = $('#expire-unsure', box);
    note.textContent = '';
    if (!state.settings.has?.vercelToken) return void (list.innerHTML = '<p class="muted small">Заработает, когда добавите токен Vercel.</p>');
    try {
      const { items, unsure } = await api('/api/demo-expire');
      if (!state.settings.demoExpire) return void (list.innerHTML = '');
      list.innerHTML = items.length
        ? `<ul class="docs">${items.slice(0, 30).map((x) => `<li><span><b>${esc(x.name)}</b><small class="muted">${WHY[x.why]}, снимется ${when(x.at)}${x.error ? `. Не получилось: ${esc(x.error)}` : ''}</small></span><button class="btn sm" data-keep="${esc(x.id)}">Оставить</button></li>`).join('')}</ul>`
        : '<p class="muted small">Сейчас удалять нечего.</p>';
      note.textContent = unsure ? `Не удаляются, пока программа не увидит ваше сообщение в чате: ${unsure}` : '';
    } catch (e) {
      list.innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
    }
  };
  box.addEventListener('change', async (e) => {
    if (!['demoExpire', 'demoExpireDays'].includes(e.target.id)) return;
    try {
      const r = await api('/api/settings', { method: 'PUT', body: { demoExpire: $('#demoExpire', box).checked, demoExpireDays: $('#demoExpireDays', box).value } });
      Object.assign(state.settings, { demoExpire: r.demoExpire, demoExpireDays: r.demoExpireDays });
      $('#demoExpireDays', box).value = r.demoExpireDays;
      toast('Сохранено');
      load();
      // у карточек сменились даты удаления
      for (const l of (await api('/api/state')).leads) state.leads.set(l.id, l);
      emit('leads');
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-keep]');
    if (!b) return;
    b.disabled = true;
    try {
      upsert(await api(`/api/leads/${b.dataset.keep}/demo/keep`, { body: {} }));
      toast('Оставлено, само не удалится');
      load();
    } catch (err) {
      b.disabled = false;
      toast(err.message, 'err');
    }
  });
  load();
}

/** Строка в карточке заведения под демо */
export function expireLine(l) {
  const d = l.demo || {}, x = l.demoExpire;
  const row = (text, act, label) => `<div class="row" style="justify-content:space-between"><span class="muted small">${text}</span>${act ? `<button class="btn sm" data-act="${act}">${label}</button>` : ''}</div>`;
  if (!x && !d.keep && d.publishedUrl && l.flyer?.until > Date.now()) return row(`Напечатана листовка: демо не снимется до ${when(l.flyer.until)}`);
  if (x) return row(`Снимется с Vercel ${when(x.at)}: ${WHY[x.why]}`, 'demo-keep', 'Оставить');
  if (d.publishedUrl && d.keep) return row('Автоудаление для этого демо выключено', 'demo-unkeep', 'Включить');
  if (!d.publishedUrl && d.takenDown) return row(`Снято с Vercel ${when(d.takenDown.at)}: ${WHY[d.takenDown.why]}. Чтобы вернуть, опубликуйте заново.`);
  return '';
}
