import { $, $$, esc, icon, api, toast } from './util.js';
import { state, emit, bulkDelete } from './state.js';
import { openAddLead, openImport, confirmModal } from './modals.js';
import { botCardHtml, mountBotCard } from './tgbot.js';
import { outreachCardHtml, mountOutreachCard } from './outreach.js';
import { pricelistCardHtml, mountPricelistCard } from './pricelist.js';

let root;

export function mountSettings(el) {
  root = el;
  const s = state.settings;
  const keyField = (id, label, set, masked, ph) => `<div class="field"><label for="${id}">${label}</label><div class="key-row"><input class="inp" id="${id}" type="password" autocomplete="off" placeholder="${set ? masked + ' (сохранён)' : ph}"><button class="btn" data-act="test" data-k="${id}">Проверить</button>${set ? `<button class="btn ghost danger" data-act="clear" data-k="${id}" title="Удалить ключ">${icon('trash')}</button>` : ''}</div><div class="res" id="${id}-res"></div></div>`;
  root.innerHTML = `<div class="head"><h1>Настройки</h1></div>
<div class="settings"><div class="set-grid">
<section class="set-card"><h2>Где искать заведения</h2>
<p class="hint">Источник по умолчанию для поиска. В самом поиске его можно поменять для одного запуска.</p>
<div class="radios" role="radiogroup" aria-label="Источник по умолчанию">${state.providers.map((p) => `<button role="radio" aria-checked="${s.provider === p.id}" class="radio ${s.provider === p.id ? 'on' : ''} ${p.available ? '' : 'off'}" data-act="provider" data-v="${p.id}"><i></i><span><b>${esc(p.name)}</b><small>${esc(p.hint)}</small></span>${p.available ? '' : '<em>скоро</em>'}</button>`).join('')}</div>
<div class="row"><button class="btn" data-act="test-prov">Проверить источник</button><span class="res" id="prov-res"></span></div></section>

<section class="set-card"><h2>Браузер для отчётов</h2>
<p class="hint">Для снимков, проверки сайтов и PDF используется отдельный профиль. Ссылки на карты открываются только по вашему нажатию.</p>
<div class="field"><label for="browser">Движок для снимков</label><select class="sel" id="browser">${[['auto', 'Автоматически: Edge, если нет, то Chrome'], ['edge', 'Microsoft Edge'], ['chrome', 'Google Chrome']].map(([v, n]) => `<option value="${v}" ${s.browser === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
<div class="row"><button class="btn" data-act="br-show">${icon('monitor', 16)}Показать окно браузера</button><button class="btn ghost" data-act="br-close">Закрыть браузер</button></div></section>

<section class="set-card"><h2>2ГИС API</h2>
<p class="hint">Нужен только для источника «2ГИС API». Ключ берётся в <a href="https://platform.2gis.ru/" target="_blank" rel="noopener">кабинете платформы 2ГИС</a>. Если контакты закрыты, ищите с фильтром «Все» и проверяйте сайт вручную.</p>
${keyField('dgisKey', 'Ключ API', s.has.dgisKey, s.masked.dgisKey, 'Вставьте ключ')}
<div class="field"><label for="dgisTier">Тариф ключа</label><select class="sel" id="dgisTier"><option value="demo" ${s.dgisTier === 'demo' ? 'selected' : ''}>Демо: по 10 на страницу, до 5 страниц</option><option value="full" ${s.dgisTier === 'full' ? 'selected' : ''}>Платный: по 50 на страницу</option></select></div></section>

<section class="set-card" id="ai-card">${aiCard(s, s.aiProvider || 'deepseek')}</section>

<section class="set-card"><h2>Публикация демо</h2>
<p class="hint">Для публикации нужен <a href="https://vercel.com/account/tokens" target="_blank" rel="noopener">токен Vercel</a>. Перед публикацией проверьте содержимое сайта и условия своего тарифа. Удаление из базы не снимает опубликованный сайт.</p>
${keyField('vercelToken', 'Токен Vercel', s.has.vercelToken, s.masked.vercelToken, 'Вставьте токен')}
<label class="tog"><input type="checkbox" id="autoPublish" ${s.autoPublish === true ? 'checked' : ''}><span class="sw"></span>Публиковать демо при нажатии «Сохранить»: ссылка сама попадёт в сообщение</label></section>

${botCardHtml()}

${outreachCardHtml()}

${hubCard(s)}

<section class="set-card"><h2>Повторные касания</h2>
<p class="hint">Когда вы отмечаете сообщение отправленным, программа ждёт ответа. Если ответа нет, заведение появится в «Напомнить» с готовым текстом. Третье касание идёт через удвоенный срок.</p>
<div class="row2"><div class="field"><label for="followupDays">Напомнить через, дней</label><input class="inp mono" id="followupDays" type="number" min="1" max="30" value="${s.followupDays ?? 3}"></div><div class="field"><label for="followupMax">Сколько напоминаний</label><select class="sel" id="followupMax">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${Number(s.followupMax ?? 2) === n ? 'selected' : ''}>${n === 0 ? 'Не напоминать' : n}</option>`).join('')}</select></div></div>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>

<section class="set-card"><h2>Реквизиты для счёта и договора</h2>
<p class="hint">Попадают в счёт и договор. Договор это шаблон под самозанятого или ИП: прочитайте его перед первой отправкой.</p>
<div class="row2"><div class="field"><label for="bizName">ФИО или название</label><input class="inp" id="bizName" value="${esc(s.bizName || '')}" placeholder="Иванов Иван Иванович"></div><div class="field"><label for="bizStatus">Статус</label><select class="sel" id="bizStatus">${['Самозанятый', 'ИП', 'ООО'].map((x) => `<option ${s.bizStatus === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
<div class="row2"><div class="field"><label for="bizInn">ИНН</label><input class="inp mono" id="bizInn" value="${esc(s.bizInn || '')}" inputmode="numeric"></div><div class="field"><label for="bizCity">Город в договоре</label><input class="inp" id="bizCity" value="${esc(s.bizCity || '')}" placeholder="г. Москва"></div></div>
<div class="field"><label for="bizBank">Реквизиты для оплаты</label><textarea class="txt" id="bizBank" rows="3" placeholder="Банк, БИК, счёт или номер карты и телефон для СБП">${esc(s.bizBank || '')}</textarea></div>
<div class="row2"><div class="field"><label for="prepayPercent">Предоплата по умолчанию, %</label><input class="inp mono" id="prepayPercent" type="number" min="0" max="100" step="10" value="${s.prepayPercent ?? 50}"></div><div class="field"><label for="devDays">Срок по умолчанию, дней</label><input class="inp mono" id="devDays" type="number" min="1" max="90" value="${s.devDays ?? 7}"></div></div>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>

<section class="set-card"><h2>Чёрный список</h2>
<p class="hint">Кому уже писали, кто отказал или с кем не хотите работать. Такие заведения больше не появляются в поиске, даже из другого источника. Повторы тех, с кем уже идёт переписка, в поиск тоже не попадают.</p>
<div id="bl-list" class="bl-list"><p class="muted small">Загружаю…</p></div></section>

<section class="set-card"><h2>Вы и ваши цены</h2>
<p class="hint">Эти данные попадают в текст сообщения и в плашку на демо-сайте.</p>
<div class="row2"><div class="field"><label for="senderName">Как вас зовут</label><input class="inp" id="senderName" value="${esc(s.senderName)}"></div><div class="field"><label for="senderContact">Как с вами связаться</label><input class="inp" id="senderContact" value="${esc(s.senderContact)}" placeholder="@telegram или телефон"></div></div>
<div class="row2"><div class="field"><label for="priceFrom">Цена сайта от, ₽</label><input class="inp mono" id="priceFrom" type="number" min="0" step="500" value="${s.priceFrom}"></div><div class="field"><label for="priceSupport">Поддержка в месяц, ₽</label><input class="inp mono" id="priceSupport" type="number" min="0" step="100" value="${s.priceSupport}"></div></div>
<label class="tog"><input type="checkbox" id="showRibbon" ${s.showRibbon ? 'checked' : ''}><span class="sw"></span>Плашка «Демо-версия» на новых демо</label>
<label class="tog"><input type="checkbox" id="wantButton" ${s.wantButton !== false ? 'checked' : ''}><span class="sw"></span>Кнопка «Хочу такой сайт» на опубликованных демо: цена, срок и заявка вам в бот. Появляется после публикации, нужен сборщик заявок</label>
<label class="tog"><input type="checkbox" id="linkFirst" ${s.linkFirst ? 'checked' : ''}><span class="sw"></span>Ссылка на демо сразу в первом сообщении (по умолчанию выключено: сначала спрашиваем «Могу скинуть скрин, посмотрите?», так отвечают чаще)</label>
<label class="tog"><input type="checkbox" id="shortMsg" ${s.shortMsg ? 'checked' : ''}><span class="sw"></span>Короткие сообщения и ответы на возражения: одна-две фразы (то же переключается кнопкой «Коротко» в карточке)</label>
<div class="row2"><div class="field"><label for="caseWork">Ваша похожая работа, для подхода «Опыт»</label><input class="inp" id="caseWork" value="${esc(s.caseWork || '')}" placeholder="например: сайт с онлайн-записью для барбершопа «Бритва»"></div><div class="field"><label for="caseUrl">Ссылка на эту работу</label><input class="inp" id="caseUrl" value="${esc(s.caseUrl || '')}" placeholder="https://…"></div></div>
<p class="hint">Пустое поле: кнопки «Опыт» в сообщении не будет. Пишите только настоящую работу, придуманный опыт быстро всплывает.</p>
<div><button class="btn pri" data-act="save-me">Сохранить</button></div></section>

${pricelistCardHtml()}

<section class="set-card"><h2>Discord: «Играет в Storefront Tycoon»</h2>
<p class="hint">Пока Витрина открыта, у вас в Discord висит «Играет в Storefront Tycoon» с припиской «Делает деньги прямо сейчас» и счётчиком воронки. Один раз, минута: откройте <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">Discord Developer Portal</a>, нажмите New Application, назовите <b>Storefront Tycoon</b>, загрузите иконку, затем в Rich Presence → Art Assets добавьте ту же картинку с именем <b>logo</b>. Скопируйте Application ID со страницы General Information и вставьте сюда. Discord на компьютере должен быть запущен, в его настройках «Активность» → «Показывать текущую активность» включено.</p>
<div class="field"><label for="discordAppId">Application ID</label><div class="key-row"><input class="inp mono" id="discordAppId" inputmode="numeric" autocomplete="off" value="${esc(s.discordAppId || '')}" placeholder="например 1318512345678901234"><button class="btn" data-act="discord-save">Сохранить</button></div><div class="res" id="discord-res"></div></div>
<label class="tog"><input type="checkbox" id="discordRpc" ${s.discordRpc !== false ? 'checked' : ''}><span class="sw"></span>Показывать статус в Discord</label>
<label class="tog"><input type="checkbox" id="discordStats" ${s.discordStats !== false ? 'checked' : ''}><span class="sw"></span>Показывать цифры: сколько заведений в воронке, демо, ответов и сделок (без названий)</label></section>

<section class="set-card"><h2>Режим для TikTok</h2>
<p class="hint">В «Статистике» появится кнопка «TikTok». В этом режиме вы сами вписываете цифры: заведения, сообщения, ответы, сделки, деньги, ниши, и страница красиво показывает их для записи видео, с «набегающими» числами и кадром без лишних кнопок. Настоящая база не меняется, Discord и Telegram продолжают показывать настоящие цифры.</p>
<label class="tog"><input type="checkbox" id="tiktokMode" ${s.tiktokMode ? 'checked' : ''}><span class="sw"></span>Показывать кнопку «TikTok» в статистике</label></section>

<section class="set-card"><h2>Excel и резервная копия</h2>
<p class="hint">Таблица Excel со всеми заведениями: контакты, статусы, касания, оплаты. Копия базы сама сохраняется раз в сутки в папку data\\backups рядом с программой, там лежат последние 20.</p>
<div class="row"><a class="btn" href="/api/export.xlsx" download>${icon('download')}Скачать Excel</a><a class="btn" id="bk-dl" href="/api/backup" download>${icon('download')}Скачать копию базы</a><button class="btn" data-act="bk-now">${icon('check')}Сделать копию сейчас</button></div>
<label class="tog"><input type="checkbox" id="bk-keys"><span class="sw"></span>Вместе с ключами нейросетей, 2ГИС и Vercel (храните такой файл только у себя)</label>
<div id="bk-list" class="bl-list"><p class="muted small">Загружаю…</p></div>
<div class="row"><label class="btn ghost">${icon('upload')}Восстановить из файла<input type="file" id="bk-file" accept=".json,application/json" hidden></label></div></section>

<section class="set-card"><h2>База</h2>
<p class="hint">Сейчас в базе: ${state.leads.size}. Демо-данные придуманы, писать по ним некому. Удалить по статусу или нише можно в воронке: кнопка «Очистить».</p>
<div class="row"><button class="btn" data-act="add">${icon('plus')}Добавить вручную</button><button class="btn" data-act="import">${icon('upload')}Импорт списком</button><button class="btn danger" data-act="drop-demo">${icon('trash')}Удалить демо-данные</button><button class="btn danger" data-act="drop-all">${icon('trash')}Удалить всё</button></div></section>
</div></div>`;
  root.addEventListener('click', onClick);
  loadBlacklist();
  loadBackups();
  loadDiscord();
  mountBotCard(root, s);
  mountOutreachCard(root);
  mountPricelistCard(root);
  root.addEventListener('input', (e) => { if (e.target.id === 'aiModelSearch') renderModels(); });
  root.addEventListener('change', async (e) => {
    if (e.target.id === 'aiProvider') { aiModels = []; return void ($('#ai-card', root).innerHTML = aiCard(state.settings, e.target.value)); }
    if (e.target.id === 'aiFormat') return void ($('#aiUrl', root).placeholder = e.target.value === 'anthropic' ? 'https://api.example.com' : 'https://api.example.com/v1');
    if (e.target.id === 'bk-keys') return void ($('#bk-dl', root).href = '/api/backup' + (e.target.checked ? '?keys=1' : ''));
    if (e.target.id === 'bk-file') return restoreFromFile(e.target);
    if (e.target.id === 'discordRpc' || e.target.id === 'discordStats') return saveDiscord();
    if (e.target.id === 'tiktokMode') {
      try {
        await api('/api/settings', { method: 'PUT', body: { tiktokMode: e.target.checked } });
        state.settings.tiktokMode = e.target.checked;
        toast(e.target.checked ? 'Кнопка «TikTok» появилась в статистике' : 'Кнопка «TikTok» скрыта');
      } catch (err) {
        toast(err.message, 'err');
      }
      return;
    }
    if (e.target.id !== 'browser') return;
    try {
      const r = await api('/api/settings', { method: 'PUT', body: { browser: e.target.value } });
      state.settings.browser = e.target.value;
      toast(r.browserRestart ? 'Сохранено. Новый браузер включится после перезапуска программы' : 'Сохранено');
    } catch (err) {
      toast(err.message, 'err');
    }
  });
}

// ───────── нейросеть ─────────
// Провайдер из списка (DeepSeek, ChatGPT, Claude, Gemini) или свой: адрес, формат (OpenAI или Anthropic), ключ и любая модель.
function aiCard(s, pid) {
  const ai = s.ai || {}, list = ai.providers || [];
  const p = list.find((x) => x.id === pid) || list[0] || { id: 'deepseek', name: 'DeepSeek', keyField: 'deepseekKey', model: 'deepseek-chat', ph: 'sk-…' };
  const custom = p.id === 'custom', set = s.has[p.keyField], active = (s.aiProvider || 'deepseek') === p.id;
  const model = (s.aiModels || {})[p.id] || '';
  const fmt = s.aiFormat === 'anthropic' ? 'anthropic' : 'openai';
  return `<h2>Нейросеть: сообщения и тексты сайта</h2>
<p class="hint">ИИ пишет сообщение под конкретное заведение и тексты для демо-сайта. Без нейросети работают шаблонные тексты. Можно выбрать DeepSeek, ChatGPT, Claude, Gemini или подключить любой свой сервис: вставьте его адрес, ключ и название модели.</p>
<div class="field"><label for="aiProvider">Нейросеть</label><select class="sel" id="aiProvider">${list.map((x) => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}${x.id === (s.aiProvider || 'deepseek') ? ' (сейчас работает)' : s.has[x.keyField] ? ' (ключ есть)' : ''}</option>`).join('')}</select></div>
${custom ? `<div class="row2"><div class="field"><label for="aiUrl">Адрес (base_url)</label><input class="inp mono" id="aiUrl" autocomplete="off" value="${esc(s.aiUrl || '')}" placeholder="${fmt === 'anthropic' ? 'https://api.example.com' : 'https://api.example.com/v1'}"></div>
<div class="field"><label for="aiFormat">Формат запросов</label><select class="sel" id="aiFormat"><option value="openai" ${fmt === 'openai' ? 'selected' : ''}>OpenAI-совместимый (/v1/chat/completions)</option><option value="anthropic" ${fmt === 'anthropic' ? 'selected' : ''}>Anthropic-совместимый (/v1/messages)</option></select></div></div>
<p class="hint">Адрес копируйте из кабинета сервиса: для OpenAI-формата обычно с /v1 на конце, для Anthropic-формата без него. Подойдёт и локальная модель (Ollama, LM Studio): там ключ можно не вводить.</p>` : ''}
<div class="field"><label for="aiKey">Ключ API${p.keyUrl ? ` · <a href="${p.keyUrl}" target="_blank" rel="noopener">где взять ключ</a>` : ''}</label><div class="key-row"><input class="inp" id="aiKey" type="password" autocomplete="off" placeholder="${set ? s.masked[p.keyField] + ' (сохранён)' : esc(p.ph || 'Вставьте ключ')}">${set ? `<button class="btn ghost danger" data-act="clear" data-k="${p.keyField}" title="Удалить ключ">${icon('trash')}</button>` : ''}</div></div>
<div class="field"><label for="aiModel">Модель</label><div class="key-row"><input class="inp mono" id="aiModel" autocomplete="off" value="${esc(model)}" placeholder="${custom ? 'например gpt-4o-mini или claude-sonnet-5-5' : 'по умолчанию ' + esc(p.model)}"><button class="btn" data-act="ai-models" title="Спросить у сервиса, какие модели есть">Список моделей</button></div><div id="aiModelPick" class="model-pick" hidden><input class="inp" id="aiModelSearch" type="search" autocomplete="off" placeholder="Поиск модели"><div class="model-list" id="aiModelListBox"></div></div>
<p class="hint">Впишите любое название модели, как оно указано у сервиса.${custom ? '' : ' Пусто: ' + esc(p.model) + '.'}</p></div>
<div class="row"><button class="btn" data-act="ai-test">Проверить</button><button class="btn pri" data-act="ai-save">${active ? 'Сохранить' : 'Сохранить и включить'}</button></div>
<div class="res" id="ai-res"></div>`;
}

let aiModels = [];
function renderModels() {
  const box = $('#aiModelListBox', root);
  if (!box) return;
  const q = ($('#aiModelSearch', root)?.value || '').trim().toLowerCase();
  const cur = $('#aiModel', root)?.value.trim();
  const list = aiModels.filter((m) => !q || m.toLowerCase().includes(q));
  box.innerHTML = list.length ? list.map((m) => `<button type="button" class="model-opt ${m === cur ? 'on' : ''}" data-act="ai-pick" data-v="${esc(m)}">${esc(m)}</button>`).join('') : '<p class="muted small">Ничего не нашлось. Название можно вписать в поле «Модель» вручную.</p>';
}

function aiForm() {
  const v = (id) => $('#' + id, root)?.value.trim() ?? '';
  const provider = v('aiProvider');
  const f = { provider, model: v('aiModel'), key: v('aiKey') };
  if (provider === 'custom') { f.url = v('aiUrl'); f.format = v('aiFormat'); }
  return f;
}

async function aiAction(act, btn) {
  const f = aiForm(), out = $('#ai-res', root);
  const p = (state.settings.ai?.providers || []).find((x) => x.id === f.provider);
  if (f.provider === 'custom' && !f.url) { out.className = 'res err'; out.textContent = 'Вставьте адрес сервиса'; return; }
  if (act === 'ai-models') {
    out.className = 'res'; out.textContent = 'Спрашиваю список моделей…';
    const r = await api('/api/ai/models', { body: f });
    if (!out.isConnected || out !== $('#ai-res', root) || f.provider !== $('#aiProvider', root)?.value) return;
    if (!r.ok) { out.className = 'res err'; out.textContent = 'Список не получен: ' + r.message + '. Название модели можно вписать вручную.'; return; }
    aiModels = r.models;
    out.className = 'res ' + (r.models.length ? 'ok' : 'err');
    out.textContent = r.models.length ? `Моделей у сервиса: ${r.models.length}. Выберите нажатием или найдите поиском.` : 'Сервис не вернул ни одной модели, впишите название вручную';
    const pick = $('#aiModelPick', root);
    pick.hidden = !r.models.length;
    $('#aiModelSearch', root).value = '';
    renderModels();
    if (r.models.length) $('#aiModelSearch', root).focus();
    return;
  }
  if (act === 'ai-test') {
    out.className = 'res'; out.textContent = 'Проверяю…';
    btn.disabled = true;
    const r = await api('/api/test/ai', { body: f }).finally(() => (btn.disabled = false));
    out.className = 'res ' + (r.ok ? 'ok' : 'err');
    out.textContent = r.ok ? `Работает: ${r.name}, модель ${r.model}, ответ «${r.reply}»` : r.message;
    return;
  }
  const body = { aiProvider: f.provider, aiModels: { [f.provider]: f.model } };
  if (f.provider === 'custom') { body.aiUrl = f.url; body.aiFormat = f.format; if (!f.model) { out.className = 'res err'; out.textContent = 'Впишите название модели'; return; } }
  if (f.key && p) body[p.keyField] = f.key;
  await api('/api/settings', { method: 'PUT', body });
  toast(`Сохранено: тексты пишет ${p?.name || 'нейросеть'}`);
  await refresh();
}

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, k = b.dataset.k;
  try {
    if (act === 'ai-pick') { $('#aiModel', root).value = b.dataset.v; renderModels(); $('#ai-res', root).className = 'res'; $('#ai-res', root).textContent = `Выбрана ${b.dataset.v}. Нажмите «Проверить», потом «Сохранить».`; return; }
    if (act === 'ai-test' || act === 'ai-save' || act === 'ai-models') return await aiAction(act, b);
    if (act === 'test') {
      const out = $('#' + k + '-res', root);
      out.className = 'res';
      out.textContent = 'Проверяю…';
      const key = $('#' + k, root).value.trim();
      const ep = { dgisKey: 'dgis', deepseekKey: 'deepseek', vercelToken: 'vercel' }[k];
      if (key) await api('/api/settings', { method: 'PUT', body: { [k]: key } }); // чтобы после проверки ключ не потерялся
      const r = await api('/api/test/' + ep, { body: key ? { key } : {} });
      out.className = 'res ' + (r.ok ? 'ok' : 'err');
      out.textContent = r.ok ? (r.region ? `Работает, найден город ${r.region}` : r.user ? `Работает, аккаунт ${r.user}` : 'Работает') : r.message;
      if (key) await refresh();
    } else if (act === 'clear') {
      await api('/api/settings', { method: 'PUT', body: { clear: [k] } });
      toast('Ключ удалён');
      await refresh();
    } else if (act === 'discord-save') {
      await saveDiscord();
    } else if (act === 'save-me') {
      const v = (id) => $('#' + id, root).value;
      const body = { browser: v('browser'), senderName: v('senderName').trim(), senderContact: v('senderContact').trim(), priceFrom: v('priceFrom'), priceSupport: v('priceSupport'), showRibbon: $('#showRibbon', root).checked, wantButton: $('#wantButton', root).checked, linkFirst: $('#linkFirst', root).checked, shortMsg: $('#shortMsg', root).checked, caseWork: v('caseWork').trim().slice(0, 200), caseUrl: v('caseUrl').trim().slice(0, 300), dgisTier: v('dgisTier'),
        autoPublish: $('#autoPublish', root).checked, followupDays: v('followupDays'), followupMax: v('followupMax'),
        bizName: v('bizName').trim(), bizStatus: v('bizStatus'), bizInn: v('bizInn').trim(), bizCity: v('bizCity').trim(), bizBank: v('bizBank').trim(), prepayPercent: v('prepayPercent'), devDays: v('devDays') };
      const key = $('#dgisKey', root).value.trim(), vt = $('#vercelToken', root).value.trim();
      if (key) body.dgisKey = key;
      if (vt) body.vercelToken = vt;
      await api('/api/settings', { method: 'PUT', body });
      toast('Сохранено');
      await refresh();
    } else if (act === 'hub-setup' || act === 'hub-check') {
      const out = $('#hub-res', root);
      const tok = $('#tgToken', root)?.value.trim();
      if (tok) await api('/api/settings', { method: 'PUT', body: { tgToken: tok } });
      b.disabled = true;
      out.className = 'res';
      out.textContent = act === 'hub-setup' ? 'Создаю сборщик в вашем Vercel, это около минуты…' : 'Пересобираю сборщик и проверяю связь, до минуты…';
      const r = await api('/api/hub/' + (act === 'hub-setup' ? 'setup' : 'check'), { body: {} });
      b.disabled = false;
      if (!r.ok) {
        out.className = 'res err';
        out.textContent = r.message;
        return;
      }
      const st = r.state || {};
      out.className = 'res ' + (st.redis && st.tg ? 'ok' : '');
      out.textContent = !st.redis ? 'Сборщик готов. Осталось подключить базу в Vercel (шаг 2) и нажать «Проверить»' : st.tg ? `Всё работает, бот @${st.bot || ''} прислал сообщение` : st.tgError || 'База подключена. Добавьте бота Telegram (шаг 3)';
      await refresh();
      const o2 = $('#hub-res', root);
      if (o2) { o2.className = out.className; o2.textContent = out.textContent; }
    } else if (act === 'hub-test') {
      const r = await api('/api/hub/test', { body: {} });
      toast(r.ok ? 'Отправил, посмотрите Telegram' : r.message || 'Бот не ответил', r.ok ? '' : 'err');
    } else if (act === 'hub-pull') {
      const r = await api('/api/hub/pull', { body: {} });
      if (!r.ok) return toast(r.message, 'err');
      if (r.leads) for (const l of r.leads) state.leads.set(l.id, l);
      emit('leads');
      toast(r.events ? `Новых событий: ${r.events}. Открытий ${r.opens}, заявок ${r.inq}` : 'Новых событий нет');
    } else if (act === 'bk-now') {
      const r = await api('/api/backups', { method: 'POST', body: {} });
      toast('Копия сохранена: ' + r.name);
      renderBackups(r.items);
    } else if (act === 'bk-restore') {
      const name = b.dataset.v;
      if (!(await confirmModal({ title: 'Восстановить базу из копии?', text: `Сейчас в базе ${state.leads.size}. Текущая база сначала сохранится отдельной копией, так что вернуть её можно.`, ok: 'Восстановить', danger: false }))) return;
      const r = await api('/api/restore?name=' + encodeURIComponent(name), { method: 'POST', body: {} });
      toast(`Восстановлено заведений: ${r.leads}`);
      location.reload();
    } else if (act === 'unblock') {
      const r = await api('/api/blacklist/' + b.dataset.v, { method: 'DELETE' });
      state.blacklist = r.total;
      b.closest('li')?.remove();
      toast('Убрано из чёрного списка');
      await refresh();
    } else if (act === 'add') openAddLead();
    else if (act === 'import') openImport();
    else if (act === 'drop-demo') {
      const ids = [...state.leads.values()].filter(l => l.source === 'demo').map(l => l.id);
      const n = ids.length;
      if (!n) return toast('Демо-данных нет');
      if (!(await confirmModal({ title: `Удалить демо-данные: ${n}?`, text: 'Это вымышленные заведения, писать по ним некому.', ok: `Удалить ${n}` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids })}`);
      await refresh();
    } else if (act === 'drop-all') {
      const ids = [...state.leads.keys()], n = ids.length;
      if (!n) return toast('База уже пустая');
      if (!(await confirmModal({ title: `Удалить всю базу: ${n}?`, text: 'Все заведения, заметки, статусы и локальные демо. Публикации, ключи и настройки останутся. Отменить это нельзя.', ok: `Удалить всё (${n})` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids })}`);
      await refresh();
    } else if (act === 'provider') {
      const p = state.providers.find((x) => x.id === b.dataset.v);
      if (!p?.available) return toast(`«${p?.name}» ещё не установлен в этой версии программы`, 'err');
      await api('/api/settings', { method: 'PUT', body: { provider: p.id } });
      state.prefs.provider = '';
      toast(`Источник по умолчанию: ${p.name}`);
      await refresh();
    } else if (act === 'test-prov') {
      const out = $('#prov-res', root);
      out.className = 'res';
      out.textContent = 'Проверяю, это может занять до минуты…';
      const r = await api('/api/test/provider', { body: { provider: state.settings.provider } });
      out.className = 'res ' + (r.ok ? 'ok' : 'err');
      out.textContent = r.message || (r.ok ? 'Работает' : 'Не работает');
    } else if (act === 'br-show' || act === 'br-close') {
      const r = await api('/api/browser/' + (act === 'br-show' ? 'show' : 'close'), { body: {} });
      if (!r.ok) toast(r.message || 'Не получилось', 'err');
      else if (act === 'br-close') toast('Браузер закрыт');
    }
  } catch (err) {
    toast(err.message, 'err');
  }
}

async function loadBackups() {
  try {
    const { items } = await api('/api/backups');
    renderBackups(items);
  } catch (e) {
    const box = $('#bk-list', root);
    if (box) box.innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
  }
}
function renderBackups(items = []) {
  const box = $('#bk-list', root);
  if (!box) return;
  const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' МБ' : Math.max(1, Math.round(n / 1e3)) + ' КБ');
  const tag = (n) => (/-before-restore/.test(n) ? 'перед восстановлением' : /-manual/.test(n) ? 'вручную' : 'автоматически');
  box.innerHTML = items.length
    ? `<ul class="docs">${items.slice(0, 6).map((x) => `<li><span><b class="mono">${new Date(x.at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</b><small class="muted">${tag(x.name)} · ${kb(x.size)}</small></span><button class="btn sm ghost" data-act="bk-restore" data-v="${esc(x.name)}">Восстановить</button></li>`).join('')}</ul>`
    : '<p class="muted small">Копий пока нет. Первая появится сама при следующем запуске или по кнопке.</p>';
}
async function restoreFromFile(input) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    const n = Object.keys(obj.leads || {}).length;
    if (!obj.leads) throw new Error('В файле нет базы Витрины');
    if (!(await confirmModal({ title: `Восстановить базу из файла: ${n} заведений?`, text: `Сейчас в базе ${state.leads.size}. Текущая база сначала сохранится отдельной копией.`, ok: 'Восстановить', danger: false }))) return;
    const r = await api('/api/restore', { method: 'POST', body: obj });
    toast(`Восстановлено заведений: ${r.leads}`);
    location.reload();
  } catch (e) {
    toast(e.message, 'err');
  }
}

async function loadBlacklist() {
  const box = $('#bl-list', root);
  if (!box) return;
  try {
    const { items } = await api('/api/blacklist');
    box.innerHTML = items.length
      ? `<ul class="docs">${items.map((x) => `<li><span><b>${esc(x.name)}</b><small class="muted">${esc([x.city, x.address].filter(Boolean).join(', '))}${x.reason ? ` · ${esc(x.reason)}` : ''}</small></span><span class="muted">${new Date(x.at).toLocaleDateString('ru-RU')}</span><button class="btn sm ghost" data-act="unblock" data-v="${x.id}">Убрать</button></li>`).join('')}</ul>`
      : '<p class="muted small">Пусто. Добавить можно кнопкой с перечёркнутым кругом в карточке заведения или пачкой: отметьте карточки и нажмите «В чёрный список».</p>';
  } catch (e) {
    box.innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
  }
}

let latestSettingsRefresh = 0;
async function refresh() {
  const view = root, seq = ++latestSettingsRefresh;
  const s = await api('/api/state');
  if (seq !== latestSettingsRefresh) return;
  state.settings = s.settings;
  state.leads = new Map(s.leads.map(l => [l.id, l]));
  emit('leads');
  emit('settings');
  // Refresh shared settings after saving, but never replace the user's new screen.
  if (view !== root || !view.isConnected) return;
  const y = $('.settings', root)?.scrollTop || 0;
  root.replaceWith(root.cloneNode(false));
  const fresh = $('#main-view');
  mountSettings(fresh);
  $('.settings', fresh).scrollTop = y;
}

// Заявки с демо-сайтов, отметки «открыл демо» и Telegram-бот: всё в вашем Vercel
function hubCard(s) {
  const st = s.hubState || {};
  const has = s.has || {};
  const step = (done, n, title, body) => `<li class="hub-step ${done ? 'done' : ''}"><i>${done ? icon('check', 14) : n}</i><div><b>${title}</b>${body}</div></li>`;
  const when = st.pulledAt ? new Date(st.pulledAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<section class="set-card"><h2>Заявки и уведомления</h2>
<p class="hint">Демо-сайты сообщают, когда их открыли и когда оставили заявку. Бот в Telegram пишет об этом сразу, а утром присылает, кому пора написать повторно. Всё работает в вашем бесплатном Vercel, своего хостинга не нужно.</p>
<ol class="hub-steps">
${step(has.hub, 1, 'Сборщик в Vercel', has.hub ? `<small class="muted">${esc(s.hubUrl || '')}</small>` : `<small class="muted">${has.vercelToken ? 'Программа сама создаст проект vitrina-hub в вашем аккаунте.' : 'Сначала добавьте токен Vercel в «Публикация демо».'}</small>`)}
${step(st.redis, 2, 'База для событий', st.redis ? '<small class="muted">Upstash Redis подключена</small>' : `<small class="muted">На <a href="https://vercel.com/dashboard" target="_blank" rel="noopener">vercel.com</a> откройте проект vitrina-hub, вкладка Storage, Create Database, Upstash for Redis, тариф Free, Connect. Потом нажмите «Проверить».</small>`)}
${step(st.tg, 3, 'Бот в Telegram', st.tg ? `<small class="muted">Пишет вам${st.bot ? ' от @' + esc(st.bot) : ''}</small>` : '<small class="muted">Подключите бота в блоке «Пульт в Telegram» и нажмите «Проверить».</small>')}
</ol>
<p class="hint">Токен бота вставляется в блоке «Пульт в Telegram» выше. Один бот и пульт, и уведомления.</p>
<div class="row">${has.hub ? `<button class="btn pri" data-act="hub-check">Проверить</button>` : `<button class="btn pri" data-act="hub-setup" ${has.vercelToken ? '' : 'disabled'}>Создать сборщик</button>`}
${st.tg ? '<button class="btn" data-act="hub-test">Тестовое сообщение</button>' : ''}${st.redis ? '<button class="btn ghost" data-act="hub-pull">Забрать сейчас</button>' : ''}${has.hub ? '<button class="btn ghost" data-act="hub-setup" title="Выложить сборщик заново">Пересоздать</button>' : ''}</div>
<div class="res" id="hub-res">${st.redis && when ? 'Последняя проверка в ' + when + '. Программа сама забирает события раз в 3 минуты.' : ''}</div>
<p class="hint">Отметки работают на демо, опубликованных после подключения. Старые демо достаточно опубликовать ещё раз.</p></section>`;
}

// ───────── Discord ─────────

async function saveDiscord() {
  const body = { discordAppId: $('#discordAppId', root).value.trim(), discordRpc: $('#discordRpc', root).checked, discordStats: $('#discordStats', root).checked };
  try {
    await api('/api/settings', { method: 'PUT', body });
    Object.assign(state.settings, body);
    toast('Сохранено');
  } catch (err) {
    toast(err.message, 'err');
  }
  setTimeout(loadDiscord, 2500); // подключение к Discord занимает секунду-две
}

async function loadDiscord() {
  const out = root && $('#discord-res', root);
  if (!out) return;
  try {
    const r = await api('/api/discord');
    if (!r.on) [out.className, out.textContent] = ['res', 'Выключено'];
    else if (!r.hasId) [out.className, out.textContent] = ['res', 'Вставьте Application ID, и статус появится'];
    else if (r.connected) [out.className, out.textContent] = ['res ok', `Работает: в Discord видно «Играет в ${r.name}»`];
    else [out.className, out.textContent] = ['res err', r.error];
  } catch {}
}
