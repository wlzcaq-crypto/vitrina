// Блок настроек «Пульт в Telegram»: токен бота, привязка телефона, уведомления.
// Сам бот живёт на сервере (lib/tgbot.js) и работает, пока программа открыта.
import { $, esc, icon, api, toast } from './util.js';
import { rareBlock } from './rare.js';

let box = null;

const NOTES = [
  ['search', 'Поиск закончен'],
  ['captcha', 'Картам нужна проверка (капча)'],
  ['guard', 'Рассылка: риск для аккаунта, сбавил темп или поставил на паузу'],
  ['outreach', 'Рассылка закончилась или ждёт'],
  ['scout', 'Новые заведения и свежие жалобы на картах'],
  ['opens', 'Открыли демо'],
  ['inquiries', 'Заявка с демо-сайта'],
  ['replies', 'Заведение ответило или отказало (авторассылка)'],
  ['digest', 'Утренняя сводка'],
  ['update', 'Вышла новая версия'],
];

export function botCardHtml() {
  return '<section class="set-card" id="bot-card"><h2>Пульт в Telegram</h2><p class="muted small">Загружаю…</p></section>';
}

export async function mountBotCard(root, settings) {
  box = $('#bot-card', root);
  if (!box) return;
  box.addEventListener('click', onClick);
  box.addEventListener('change', onChange);
  await render(settings);
}

async function render(settings, st) {
  if (!box) return;
  try {
    st = st || (await api('/api/tgbot'));
  } catch (e) {
    box.innerHTML = `<h2>Пульт в Telegram</h2><p class="hint">${esc(e.message)}</p>`;
    return;
  }
  const s = settings || {};
  const has = s.has || {};
  const step = (done, n, title, body) => `<li class="hub-step ${done ? 'done' : ''}"><i>${done ? icon('check', 14) : n}</i><div><b>${title}</b>${body}</div></li>`;
  const state = !st.token ? '' : st.error ? `<span class="res err">${esc(st.error)}</span>` : st.running ? `<span class="res ok">Бот @${esc(st.username)} работает</span>` : st.enabled ? '<span class="res">Запускаю…</span>' : '<span class="res">Выключен</span>';
  box.innerHTML = `<h2>Пульт в Telegram</h2>
<p class="hint">Ведите Витрину с телефона: поиск заведений, база и статусы, готовые сообщения с отправкой в WhatsApp и Telegram, демо-сайты, настройки и уведомления. ${st.mode === 'vercel' ? 'Бот живёт в вашем Vercel и отвечает всегда: когда компьютер выключен, в нём видна база клиентов, статусы, заметки, напоминания, открытия демо и заявки. Поиск и демо он делает, как только программа откроется.' : has.hub ? 'Бот работает, пока программа открыта на компьютере. Включите «Бот на Vercel», чтобы база и статусы были видны и с выключенным компьютером.' : 'Бот работает, пока программа открыта на компьютере. Создайте сборщик в Vercel (блок «Заявки и уведомления» ниже), и бот станет отвечать даже с выключенным компьютером.'}</p>
<ol class="hub-steps">
${step(st.token, 1, 'Свой бот', st.token ? `<small class="muted">${st.username ? '@' + esc(st.username) : 'Токен сохранён'}</small>` : '<small class="muted">В Telegram откройте @BotFather, отправьте /newbot, придумайте имя и вставьте сюда токен.</small>')}
${step(!!st.owner, 2, 'Привязать телефон', st.owner ? `<small class="muted">Слушается: ${esc(st.owner)}</small>` : st.link ? `<small class="muted">Откройте ссылку на телефоне или в Telegram на компьютере и нажмите «Старт»: <a href="${esc(st.link)}" target="_blank" rel="noopener">${esc(st.link)}</a></small>` : '<small class="muted">Нажмите «Привязать телефон», появится ссылка на вашего бота.</small>')}
${step(!!st.owner && st.running, 3, 'Готово', '<small class="muted">Напишите боту /menu. Кнопки внизу чата всегда под рукой.</small>')}
</ol>
<div class="field"><label for="tgToken">Токен бота</label><div class="key-row"><input class="inp" id="tgToken" type="password" autocomplete="off" placeholder="${has.tgToken ? esc(s.masked?.tgToken || '') + ' (сохранён)' : '123456789:AA…'}"><button class="btn" data-bot="token">Сохранить</button></div></div>
<div class="row">${st.token && !st.owner ? '<button class="btn pri" data-bot="pair">Привязать телефон</button>' : ''}${st.owner ? '<button class="btn" data-bot="test">Проверить</button><button class="btn ghost" data-bot="unlink">Отвязать</button>' : ''}${st.token ? '<button class="btn ghost" data-bot="restart">Перезапустить</button>' : ''} ${state}</div>
<label class="tog"><input type="checkbox" id="bot-enabled" ${st.enabled ? 'checked' : ''}><span class="sw"></span>Включить пульт</label>
${st.mode==='vercel' ? `<p class="hint">${st.offlineDrafts ? 'Тексты и ответы доступны из синхронизированной копии. Чтобы оставить свой вариант, нажмите «В мои черновики бота» в карточке.' : 'Для офлайн-черновиков один раз обновите сборщик в блоке «Заявки и уведомления» ниже: «Проверить» пересобирает ваш сборщик на Vercel. Затем перезапустите бота. До обновления работает прежний режим.'}</p>` : ''}
${has.hub ? `<label class="tog"><input type="checkbox" id="bot-vercel" ${st.vercel ? 'checked' : ''}><span class="sw"></span>Бот на Vercel: отвечает и с выключенным компьютером${st.mode === 'vercel' ? ' <small class="muted">· работает</small>' : st.vercel && st.running ? ' <small class="muted">· сборщику нужна база (Storage → Upstash), потом «Проверить» в «Заявках и уведомлениях»</small>' : ''}</label>` : ''}
${rareBlock('bot', 'что присылать в Telegram и во сколько сводка', `${NOTES.map(([k, t]) => `<label class="tog"><input type="checkbox" data-note="${k}" ${st.notify[k] !== false ? 'checked' : ''}><span class="sw"></span>${t}${k === 'digest' ? ` в <select class="sel" id="bot-hour" style="width:auto;height:28px;display:inline-flex;margin-left:4px">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === st.digestHour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select>` : ''}</label>`).join('')}
<p class="hint">Если сборщик заявок в Vercel уже шлёт открытия демо и заявки, бот их не дублирует. Всё это можно поменять и в самом боте: ⚙️ Настройки → 🔔 Уведомления.</p>`)}`;
}

async function refresh(st) {
  const r = await api('/api/state');
  await render(r.settings, st);
}

async function onClick(e) {
  const b = e.target.closest('[data-bot]');
  if (!b) return;
  const act = b.dataset.bot;
  try {
    b.disabled = true;
    if (act === 'token') {
      const tok = $('#tgToken', box).value.trim();
      if (!tok) return toast('Вставьте токен от @BotFather', 'err');
      await api('/api/settings', { method: 'PUT', body: { tgToken: tok } });
      await new Promise((r) => setTimeout(r, 1500));
      const st = await api('/api/tgbot/pair', { body: {} });
      toast(st.error ? st.error : 'Токен сохранён. Теперь привяжите телефон', st.error ? 'err' : '');
      await refresh(st);
    } else if (act === 'pair') {
      const st = await api('/api/tgbot/pair', { body: {} });
      if (st.link) window.open(st.link, '_blank');
      await refresh(st);
    } else if (act === 'test') {
      const r = await api('/api/tgbot/test', { body: {} });
      toast(r.ok ? 'Отправил, посмотрите Telegram' : 'Не отправилось', r.ok ? '' : 'err');
    } else if (act === 'unlink') {
      await refresh(await api('/api/tgbot/unlink', { body: {} }));
      toast('Бот отвязан');
    } else if (act === 'restart') {
      await refresh(await api('/api/tgbot/restart', { body: {} }));
    }
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    b.disabled = false;
  }
}

async function onChange(e) {
  const t = e.target;
  try {
    if (t.id === 'bot-enabled') return void (await refresh(await api('/api/tgbot/settings', { body: { enabled: t.checked } })));
    if (t.id === 'bot-vercel') return void (await refresh(await api('/api/tgbot/settings', { body: { vercel: t.checked } })), toast(t.checked ? 'Бот переезжает в Vercel' : 'Бот снова работает только с компьютера'));
    if (t.id === 'bot-hour') return void (await api('/api/tgbot/settings', { body: { digestHour: Number(t.value) } }), toast('Сохранено'));
    if (t.dataset.note) {
      const notify = {};
      for (const el of box.querySelectorAll('[data-note]')) notify[el.dataset.note] = el.checked;
      await api('/api/tgbot/settings', { body: { notify } });
      toast('Сохранено');
    }
  } catch (err) {
    toast(err.message, 'err');
  }
}
