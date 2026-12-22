// Ключ доступа к Витрине: поле в настройках и на экране «Нужен ключ» (locked.js). Сервер: lib/usage.js.
import { $, api, esc } from './util.js';

const STATE = {
  ok: ['ok', 'Ключ принят.'],
  off: ['err', 'Ключ отключён. Попросите новый у того, кто дал вам Витрину.'],
  full: ['err', 'Ключ занят другим компьютером. Попросите разрешить ещё один.'],
  bad: ['err', 'Ключ не подошёл. Введите его ещё раз.'],
};

export function keyForm(a) {
  const [cls, text] = a.key ? STATE[a.keyState] || ['', ''] : ['', ''];
  return `<form class="field" id="akey-form"><label for="akey">Ключ доступа</label><div class="key-row"><input class="inp mono" id="akey" style="min-width:290px" autocomplete="off" spellcheck="false" placeholder="${a.key ? esc(a.key) + ' (сохранён)' : 'VT-ABCD-EFGH-JKLM-NPQR'}"><button class="btn pri">Ввести ключ</button></div><div class="res ${cls}" id="akey-res" role="status">${text}</div></form>`;
}

export function bindKeyForm(root, done) {
  $('#akey-form', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button', e.target), out = $('#akey-res', root);
    btn.disabled = true;
    out.className = 'res';
    out.textContent = 'Проверяю ключ…';
    try {
      done(await api('/api/access/key', { body: { key: $('#akey', root).value } }));
    } catch (err) {
      out.className = 'res err';
      out.textContent = err.message;
    }
    btn.disabled = false;
  });
}

export const accessCard = (s) => `<section class="set-card" id="access-card"><h2>Доступ и обновления</h2><p class="hint">Загружаю…</p></section>
<section class="set-card" id="share-card" hidden><h2>Раздача обновлений</h2>
<p class="hint">Видно только вам как автору. Когда репозиторий на GitHub закрыт, ваш сборщик на Vercel отдаёт новые версии тем, у кого есть ключ. Для этого ему нужен токен GitHub с правом только читать.</p>
<ol class="hint"><li>Откройте <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">страницу нового токена</a>.</li><li>Repository access: Only select repositories, выберите vitrina.</li><li>Permissions: Contents, Read-only. Больше ничего не включайте.</li><li>Создайте токен, вставьте сюда и нажмите «Проверить».</li></ol>
${keyFieldFor(s)}
<p class="hint">Токен хранится на этом компьютере и в скрытой переменной вашего проекта vitrina-hub. Когда его срок выйдет, бот напишет вам. Ключи людям создаются в боте: «Пользователи Витрины» → «Ключи доступа».</p></section>`;

const keyFieldFor = (s) => `<div class="field"><label for="ghToken">Токен GitHub</label><div class="key-row"><input class="inp" id="ghToken" type="password" autocomplete="off" placeholder="${s.has.ghToken ? esc(s.masked.ghToken) + ' (сохранён)' : 'github_pat_…'}"><button class="btn" data-act="test" data-k="ghToken">Проверить</button>${s.has.ghToken ? '<button class="btn ghost danger" data-act="clear" data-k="ghToken">Удалить</button>' : ''}</div><div class="res" id="ghToken-res"></div></div>`;

export async function mountAccess(root) {
  const box = $('#access-card', root);
  if (!box) return;
  const draw = (a) => {
    const text = a.author
      ? 'Вы автор Витрины, ключ вам не нужен.'
      : a.need === 'all' ? 'Витрина работает по ключу. Он вводится один раз.'
        : a.need === 'upd' ? 'Обновления приходят по ключу. Он вводится один раз, без него программа работает, но не обновляется.'
          : 'Если вам дали ключ, введите его здесь. Сейчас Витрина работает и без него.';
    box.innerHTML = `<h2>Доступ и обновления</h2><p class="hint">${text}</p>${a.author ? '' : keyForm(a)}`;
    $('#share-card', root).hidden = !a.author;
    bindKeyForm(box, draw);
  };
  try {
    draw(await api('/api/access'));
  } catch (e) {
    box.innerHTML = `<h2>Доступ и обновления</h2><p class="res err">${esc(e.message)}</p>`;
  }
}
