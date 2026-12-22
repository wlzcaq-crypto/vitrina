import { $, $$, esc, icon, api, toast } from './util.js';
import { state, emit, bulkDelete, savePrefs } from './state.js';
import { openAddLead, openImport, confirmModal } from './modals.js';
import { botCardHtml, mountBotCard } from './tgbot.js';
import { outreachCardHtml, mountOutreachCard } from './outreach.js';
import { expireCardHtml, mountExpireCard } from './demo-expire.js';
import { pricelistCardHtml, mountPricelistCard } from './pricelist.js';
import { voiceCardHtml, mountVoiceCard } from './voicepack.js';
import { payCardHtml, mountPayCard } from './pay-settings.js';
import { scoutCardHtml, mountScoutCard } from './scout.js';
import { termsCard, openTerms, openPrivacy, revokeData } from './terms.js';
import { accessCard, mountAccess } from './access-key.js';
import { rareBlock, rareFound } from './rare.js';

// Разделы настроек. Новая настройка: добавьте карточку <section class="set-card"> в cards нужного раздела;
// если карточке нужно что-то загрузить, допишите функцию в mount. Поиск по настройкам найдёт её сам, по тексту.
// Простое поле, которое сохраняется само при изменении, достаточно вписать в FIELDS.
// Ссылка сразу на раздел: #/settings?s=<id>.
// Редкое: карточки в rare (внизу раздела, свёрнуты), внутри карточки rareBlock(). seldom: раздел стоит в конце списка.
const needDgis = (s) => s.provider === '2gis'; // выбран источник «2ГИС API»: без ключа он не работает
const SECTIONS = [
  { id: 'me', name: 'Вы и реквизиты', icon: 'user', hint: 'Имя, контакт, цены, данные для договора, куда вам платить', cards: (s) => [meCard(s), bizCard(s), payCardHtml()], mount: [mountPayCard] },
  { id: 'price', name: 'Прайс', icon: 'wallet', hint: 'Картинка с ценами и PDF для клиента', cards: () => [pricelistCardHtml()], mount: [mountPricelistCard] },
  { id: 'search', name: 'Поиск заведений', icon: 'search', hint: 'Откуда брать заведения и кого не показывать', cards: (s) => [sourceCard(s), scoutCardHtml(), ...(needDgis(s) ? [dgisCard(s)] : []), blacklistCard(s)], rare: (s) => (needDgis(s) ? ['браузер для отчётов', browserCard(s)] : ['ключ 2ГИС API, браузер для отчётов', dgisCard(s), browserCard(s)]), mount: [loadBlacklist, mountScoutCard] },
  { id: 'messages', name: 'Сообщения', icon: 'pen', hint: 'Как писать и когда напоминать о себе', cards: (s) => [writingCard(s), followupCard(s)] },
  { id: 'outreach', name: 'Мессенджеры и рассылка', icon: 'send', hint: 'Вход в мессенджеры, лимиты, паузы, ответы', cards: () => [outreachCardHtml()], mount: [mountOutreachCard] },
  { id: 'sites', name: 'Демо-сайты', icon: 'globe', hint: 'Публикация демо в интернете и автоудаление', cards: (s) => [publishCard(s), expireCardHtml(s)], mount: [mountExpireCard] },
  { id: 'bot', name: 'Telegram и заявки', icon: 'bell', hint: 'Бот-пульт, уведомления и заявки с демо', cards: (s) => [botCardHtml(), hubCard(s)], mount: [(el) => mountBotCard(el, state.settings)] },
  { id: 'ai', seldom: true, name: 'Нейросеть', icon: 'star', hint: 'Кто пишет сообщения и тексты сайтов, голосовой ввод', cards: (s) => [`<section class="set-card" id="ai-card">${aiCard(s, s.aiProvider || 'deepseek')}</section>`, voiceCardHtml()], mount: [mountVoiceCard] },
  { id: 'data', name: 'База и копии', icon: 'shield', hint: 'Excel, резервные копии, очистка', seldom: true, cards: (s) => [backupCard(s)], rare: (s) => ['добавить вручную, импорт, удалить всё', dataCard(s)], mount: [loadBackups] },
  { id: 'app', seldom: true, name: 'Программа', icon: 'monitor', hint: 'Запуск вместе с Windows, ключ доступа, условия пользования', cards: (s) => [autostartCard(), accessCard(s), termsCard()], mount: [loadAutostart, mountAccess] },
  { id: 'show', seldom: true, name: 'Discord и TikTok', icon: 'play', hint: 'Статус в Discord и цифры для видео', cards: (s) => [discordCard(s), tiktokCard(s)], mount: [loadDiscord] },
];

// Поля, которые сохраняются сразу при изменении
const FIELDS = ['browser', 'dgisTier', 'senderName', 'senderContact', 'priceFrom', 'priceSupport', 'showRibbon', 'wantButton', 'autoPublish', 'linkFirst', 'shortMsg', 'caseWork', 'caseUrl', 'followupDays', 'followupMax', 'bizName', 'bizStatus', 'bizInn', 'bizCity', 'bizBank', 'prepayPercent', 'devDays', 'tiktokMode', 'dgisKey', 'vercelToken', 'cloudKeys'];
const fieldValue = (el) => (el.type === 'checkbox' ? el.checked : el.value.trim());

let root;
let section = '';
let stamp = 0; // растёт после refresh: раздел со старым номером перерисуется, когда его откроют

const panel = (id) => $(`.set-sec[data-sec="${id}"]`, root);

export function mountSettings(el, wanted = '') {
  root = el;
  root.innerHTML = `<div class="head"><h1>Настройки</h1><span class="sub set-saved" id="set-saved" role="status"></span></div>
<div class="set-wrap"><nav class="set-nav" aria-label="Разделы настроек">
<div class="srch">${icon('search', 16)}<input class="inp" id="set-q" type="search" autocomplete="off" placeholder="Найти настройку" aria-label="Найти настройку"></div>
<div class="set-tabs">${SECTIONS.map((x, i) => `${x.seldom && !SECTIONS[i - 1].seldom ? '<p class="set-seldom">Нужно реже</p>' : ''}<button type="button" class="nav-i" data-act="section" data-v="${x.id}" title="${x.hint}">${icon(x.icon, 18)}<span>${x.name}</span></button>`).join('')}</div></nav>
<div class="settings"><p class="muted set-none" id="set-none" hidden></p>${SECTIONS.map((x) => `<div class="set-sec" data-sec="${x.id}" hidden><div class="set-sec-h"><h2>${x.name}</h2><p>${x.hint}</p></div><div class="set-grid"></div></div>`).join('')}</div></div>`;
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  const known = (id) => SECTIONS.some((x) => x.id === id);
  openSection(known(wanted) ? wanted : known(state.prefs.settingsSection) ? state.prefs.settingsSection : 'me');
}

/** Нарисовать раздел, если его ещё нет или он устарел. Начатый ввод не затираем. */
async function renderSection(id, force = false) {
  const p = panel(id), def = SECTIONS.find((x) => x.id === id);
  if (!p || (!force && p.dataset.stamp && (p.dataset.stamp === String(stamp) || p.dataset.dirty))) return;
  p.dataset.stamp = String(stamp);
  delete p.dataset.dirty;
  const grid = $('.set-grid', p);
  const [hint, ...rare] = def.rare?.(state.settings) || [];
  grid.innerHTML = def.cards(state.settings).join('') + (rare.length ? rareBlock('sec-' + id, hint, rare.join('')) : '');
  await Promise.all((def.mount || []).map((f) => f(grid)));
}

function openSection(id) {
  section = id;
  state.prefs.settingsSection = id;
  savePrefs();
  // адрес меняем без события hashchange: иначе весь экран соберётся заново
  history.replaceState(null, '', '#/settings?s=' + id);
  $('#set-q', root).value = '';
  renderSection(id);
  applySearch();
  $('.settings', root).scrollTop = 0;
}

// ───────── поиск по настройкам ─────────
const norm = (x) => x.toLowerCase().replace(/ё/g, 'е');
const textOf = (el) => norm([el.textContent, ...$$('[placeholder]', el).map((x) => x.placeholder)].join(' '));

function applySearch() {
  const words = norm($('#set-q', root).value).split(/\s+/).filter(Boolean);
  const has = (text) => words.every((w) => text.includes(w));
  let found = 0;
  $$('.hit', root).forEach((x) => x.classList.remove('hit'));
  for (const def of SECTIONS) {
    const p = panel(def.id);
    const whole = words.length > 0 && has(norm(def.name));
    let shown = 0;
    for (const card of $$('.set-card', p)) {
      const ok = !words.length || whole || has(textOf(card));
      card.hidden = !ok;
      if (!ok) continue;
      shown++;
      if (words.length) $$('.field, .tog, .msgr-svc', card).forEach((x) => !$('.field', x) && x.classList.toggle('hit', has(textOf(x))));
    }
    for (const d of $$('.set-rare', p)) {
      const cards = $$('.set-card', d); // пусто: блок внутри карточки
      const found = words.length > 0 && !whole && (cards.length ? cards.some((c) => !c.hidden) : has(textOf($('.set-rare-b', d))));
      d.hidden = words.length > 0 && !whole && cards.length > 0 && !found;
      rareFound(d, found);
    }
    p.hidden = words.length ? !shown : def.id !== section;
    found += shown;
  }
  $$('.set-tabs .nav-i', root).forEach((b) => {
    const on = !words.length && b.dataset.v === section;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  const none = $('#set-none', root);
  none.hidden = !words.length || found > 0;
  none.textContent = 'Ничего не нашлось. Попробуйте одно слово, например «лимит», «токен» или «ИНН».';
}

/** Найденная настройка может стоять внизу длинной карточки: прокрутить к ней. */
function showHit() {
  const box = $('.settings', root);
  const hit = $$('.hit', box).find((x) => x.offsetParent);
  if (hit && hit.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom) hit.scrollIntoView({ block: 'center' });
}

async function onInput(e) {
  const t = e.target;
  if (t.id === 'set-q') {
    const view = root;
    applySearch();
    $('.settings', root).scrollTop = 0;
    if (!t.value.trim()) return void renderSection(section);
    // часть карточек загружается с сервера: ищем и по ним, когда придут
    await Promise.all(SECTIONS.map((x) => renderSection(x.id)));
    if (view !== root || !view.isConnected) return;
    applySearch();
    showHit();
    return;
  }
  if (t.id === 'aiModelSearch') return renderModels();
  const p = t.closest('.set-sec');
  if (p && !FIELDS.includes(t.id)) p.dataset.dirty = '1';
}

let savedTimer = 0;
async function saveFields(els) {
  const view = root, body = {};
  for (const el of els) {
    const v = fieldValue(el);
    if (el.type === 'password' && !v) continue; // пустое поле не трогает сохранённый ключ
    body[el.id] = v;
  }
  const r = await api('/api/settings', { method: 'PUT', body });
  state.settings = r;
  emit('settings');
  const out = view === root && $('#set-saved', root);
  if (out) {
    out.textContent = 'Сохранено';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (out.textContent = ''), 2500);
  }
  if (body.dgisKey || body.vercelToken) {
    stamp++; // подсказки в других разделах зависят от ключей
    if (out && !panel(section).contains(els[0])) renderSection(section); // пока ключ сохранялся, открыли другой раздел
  }
  return r;
}

async function onChange(e) {
  const t = e.target;
  if (t.id === 'aiProvider') { aiModels = []; return void ($('#ai-card', root).innerHTML = aiCard(state.settings, t.value)); }
  if (t.id === 'aiFormat') return void ($('#aiUrl', root).placeholder = t.value === 'anthropic' ? 'https://api.example.com' : 'https://api.example.com/v1');
  if (t.id === 'bk-keys') return void ($('#bk-dl', root).href = '/api/backup' + (t.checked ? '?keys=1' : ''));
  if (t.id === 'bk-file') return restoreFromFile(t);
  if (t.id === 'discordRpc' || t.id === 'discordStats') return saveDiscord();
  if (t.id === 'autostart') return saveAutostart(t);
  if (!FIELDS.includes(t.id)) return;
  try {
    const r = await saveFields([t]);
    if (t.id === 'browser' && r.browserRestart) toast('Сохранено. Новый браузер включится после перезапуска программы');
    if (t.id === 'tiktokMode') toast(t.checked ? 'Кнопка «TikTok» появилась в статистике' : 'Кнопка «TikTok» скрыта');
  } catch (err) {
    toast(err.message, 'err');
  }
}

// ───────── карточки ─────────
const keyField = (id, label, set, masked, ph) => `<div class="field"><label for="${id}">${label}</label><div class="key-row"><input class="inp" id="${id}" type="password" autocomplete="off" placeholder="${set ? masked + ' (сохранён)' : ph}"><button class="btn" data-act="test" data-k="${id}">Проверить</button>${set ? `<button class="btn ghost danger" data-act="clear" data-k="${id}" title="Удалить ключ">${icon('trash')}</button>` : ''}</div><div class="res" id="${id}-res"></div></div>`;

const sourceCard = (s) => `<section class="set-card"><h2>Где искать заведения</h2>
<p class="hint">Источник по умолчанию для поиска. В самом поиске его можно поменять для одного запуска.</p>
<div class="radios" role="radiogroup" aria-label="Источник по умолчанию">${state.providers.map((p) => `<button role="radio" aria-checked="${s.provider === p.id}" class="radio ${s.provider === p.id ? 'on' : ''} ${p.available ? '' : 'off'}" data-act="provider" data-v="${p.id}"><i></i><span><b>${esc(p.name)}</b><small>${esc(p.hint)}</small></span>${p.available ? '' : '<em>скоро</em>'}</button>`).join('')}</div>
<div class="row"><button class="btn" data-act="test-prov">Проверить источник</button><span class="res" id="prov-res"></span></div></section>`;

const browserCard = (s) => `<section class="set-card"><h2>Браузер для отчётов</h2>
<p class="hint">Для снимков, проверки сайтов и PDF используется отдельный профиль. Ссылки на карты открываются только по вашему нажатию.</p>
<div class="field"><label for="browser">Движок для снимков</label><select class="sel" id="browser">${[['auto', 'Автоматически: Edge, если нет, то Chrome'], ['edge', 'Microsoft Edge'], ['chrome', 'Google Chrome']].map(([v, n]) => `<option value="${v}" ${s.browser === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
<div class="row"><button class="btn" data-act="br-show">${icon('monitor', 16)}Показать окно браузера</button><button class="btn ghost" data-act="br-close">Закрыть браузер</button></div></section>`;

const dgisCard = (s) => `<section class="set-card"><h2>2ГИС API</h2>
<p class="hint">Нужен только для источника «2ГИС API». Ключ берётся в <a href="https://platform.2gis.ru/" target="_blank" rel="noopener">кабинете платформы 2ГИС</a>. Если контакты закрыты, ищите с фильтром «Все» и проверяйте сайт вручную.</p>
${keyField('dgisKey', 'Ключ API', s.has.dgisKey, s.masked.dgisKey, 'Вставьте ключ')}
<div class="field"><label for="dgisTier">Тариф ключа</label><select class="sel" id="dgisTier"><option value="demo" ${s.dgisTier === 'demo' ? 'selected' : ''}>Демо: по 10 на страницу, до 5 страниц</option><option value="full" ${s.dgisTier === 'full' ? 'selected' : ''}>Платный: по 50 на страницу</option></select></div></section>`;

const publishCard = (s) => `<section class="set-card"><h2>Публикация демо</h2>
<p class="hint">Для публикации нужен <a href="https://vercel.com/account/tokens" target="_blank" rel="noopener">токен Vercel</a>. Перед публикацией проверьте содержимое сайта и условия своего тарифа. Если удалить карточку из базы, её демо тоже снимется с Vercel.</p>
${keyField('vercelToken', 'Токен Vercel', s.has.vercelToken, s.masked.vercelToken, 'Вставьте токен')}
<label class="tog"><input type="checkbox" id="autoPublish" ${s.autoPublish === true ? 'checked' : ''}><span class="sw"></span>Публиковать демо при нажатии «Сохранить»: ссылка сама попадёт в сообщение</label>
<label class="tog"><input type="checkbox" id="showRibbon" ${s.showRibbon ? 'checked' : ''}><span class="sw"></span>Плашка «Демо-версия» на новых демо</label>
<label class="tog"><input type="checkbox" id="wantButton" ${s.wantButton !== false ? 'checked' : ''}><span class="sw"></span>Кнопки «Хочу такой сайт», «Редактировать» и «Что ещё можно добавить» на опубликованных демо: заявка и правки клиента приходят вам в бот. Нужен сборщик заявок</label></section>`;

const followupCard = (s) => `<section class="set-card"><h2>Повторные касания</h2>
<p class="hint">Когда вы отмечаете сообщение отправленным, программа ждёт ответа. Если ответа нет, заведение появится в «Напомнить» с готовым текстом. Третье касание идёт через удвоенный срок.</p>
<div class="row2"><div class="field"><label for="followupDays">Напомнить через, дней</label><input class="inp mono" id="followupDays" type="number" min="1" max="30" value="${s.followupDays ?? 3}"></div><div class="field"><label for="followupMax">Сколько напоминаний</label><select class="sel" id="followupMax">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${Number(s.followupMax ?? 2) === n ? 'selected' : ''}>${n === 0 ? 'Не напоминать' : n}</option>`).join('')}</select></div></div>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>`;

const bizCard = (s) => `<section class="set-card"><h2>Данные для счёта и договора</h2>
<p class="hint">Попадают в счёт и договор. Договор это шаблон под самозанятого или ИП: прочитайте его перед первой отправкой.</p>
<div class="row2"><div class="field"><label for="bizName">ФИО или название</label><input class="inp" id="bizName" value="${esc(s.bizName || '')}" placeholder="Иванов Иван Иванович"></div><div class="field"><label for="bizStatus">Статус</label><select class="sel" id="bizStatus">${['Самозанятый', 'ИП', 'ООО'].map((x) => `<option ${s.bizStatus === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
<div class="row2"><div class="field"><label for="bizInn">ИНН</label><input class="inp mono" id="bizInn" value="${esc(s.bizInn || '')}" inputmode="numeric"></div><div class="field"><label for="bizCity">Город в договоре</label><input class="inp" id="bizCity" value="${esc(s.bizCity || '')}" placeholder="г. Москва"></div></div>
<div class="row2"><div class="field"><label for="prepayPercent">Предоплата по умолчанию, %</label><input class="inp mono" id="prepayPercent" type="number" min="0" max="100" step="10" value="${s.prepayPercent ?? 50}"></div><div class="field"><label for="devDays">Срок по умолчанию, дней</label><input class="inp mono" id="devDays" type="number" min="1" max="90" value="${s.devDays ?? 7}"></div></div>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>`;

const blacklistCard = (s) => `<section class="set-card"><h2>Чёрный список</h2>
<p class="hint">Этим заведениям программа не пишет ни в одном мессенджере и не показывает их в поиске, даже если найдёт заново под другим именем: узнаёт по телефону, адресу и контактам. Кто отказал грубо, попадает сюда сам: это решает нейросеть, без неё никто сам не добавляется. Обычный отказ сюда не идёт. Добавить вручную можно из карточки.</p>
<div id="bl-list" class="bl-list"><p class="muted small">Загружаю…</p></div></section>`;

const meCard = (s) => `<section class="set-card"><h2>Вы и ваши цены</h2>
<p class="hint">Эти данные попадают в текст сообщения и в плашку на демо-сайте.</p>
<div class="row2"><div class="field"><label for="senderName">Как вас зовут</label><input class="inp" id="senderName" value="${esc(s.senderName)}"></div><div class="field"><label for="senderContact">Как с вами связаться</label><input class="inp" id="senderContact" value="${esc(s.senderContact)}" placeholder="@telegram или телефон"></div></div>
<div class="row2"><div class="field"><label for="priceFrom">Цена сайта от, ₽</label><input class="inp mono" id="priceFrom" type="number" min="0" step="500" value="${s.priceFrom}"></div><div class="field"><label for="priceSupport">Поддержка в месяц, ₽</label><input class="inp mono" id="priceSupport" type="number" min="0" step="100" value="${s.priceSupport}"></div></div>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>`;

const writingCard = (s) => `<section class="set-card"><h2>Как писать клиентам</h2>
<p class="hint">Действует на все готовые тексты: в карточке, в боте и в авторассылке.</p>
<label class="tog"><input type="checkbox" id="linkFirst" ${s.linkFirst ? 'checked' : ''}><span class="sw"></span>Ссылка на демо сразу в первом сообщении (по умолчанию выключено: сначала спрашиваем «Могу скинуть скрин, посмотрите?», так отвечают чаще)</label>
<label class="tog"><input type="checkbox" id="shortMsg" ${s.shortMsg ? 'checked' : ''}><span class="sw"></span>Короткие сообщения и ответы на возражения: одна-две фразы (то же переключается кнопкой «Коротко» в карточке)</label>
<div class="row2"><div class="field"><label for="caseWork">Ваша похожая работа, для подхода «Опыт»</label><input class="inp" id="caseWork" value="${esc(s.caseWork || '')}" placeholder="например: сайт с онлайн-записью для барбершопа «Бритва»"></div><div class="field"><label for="caseUrl">Ссылка на эту работу</label><input class="inp" id="caseUrl" value="${esc(s.caseUrl || '')}" placeholder="https://…"></div></div>
<p class="hint">Пустое поле: кнопки «Опыт» в сообщении не будет. Пишите только настоящую работу, придуманный опыт быстро всплывает.</p>
<div><button class="btn" data-act="save-me">Сохранить</button></div></section>`;

const discordCard = (s) => `<section class="set-card"><h2>Discord: «Играет в Storefront Tycoon»</h2>
<p class="hint">Пока Витрина открыта, у вас в Discord висит «Играет в Storefront Tycoon» с припиской «Делает деньги прямо сейчас» и счётчиком воронки. Один раз, минута: откройте <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">Discord Developer Portal</a>, нажмите New Application, назовите <b>Storefront Tycoon</b>, загрузите иконку, затем в Rich Presence → Art Assets добавьте ту же картинку с именем <b>logo</b>. Скопируйте Application ID со страницы General Information и вставьте сюда. Discord на компьютере должен быть запущен, в его настройках «Активность» → «Показывать текущую активность» включено.</p>
<div class="field"><label for="discordAppId">Application ID</label><div class="key-row"><input class="inp mono" id="discordAppId" inputmode="numeric" autocomplete="off" value="${esc(s.discordAppId || '')}" placeholder="например 1318512345678901234"><button class="btn" data-act="discord-save">Сохранить</button></div><div class="res" id="discord-res"></div></div>
<label class="tog"><input type="checkbox" id="discordRpc" ${s.discordRpc !== false ? 'checked' : ''}><span class="sw"></span>Показывать статус в Discord</label>
<label class="tog"><input type="checkbox" id="discordStats" ${s.discordStats !== false ? 'checked' : ''}><span class="sw"></span>Показывать цифры: сколько заведений в воронке, демо, ответов и сделок (без названий)</label></section>`;

const tiktokCard = (s) => `<section class="set-card"><h2>Режим для TikTok</h2>
<p class="hint">В «Статистике» появится кнопка «TikTok». Она готовит чистый кадр для видео: без меню и лишних кнопок, с «набегающими» числами. Можно показать настоящую статистику или пример: вписываете сумму и цену сайта, остальное считается по формуле. Пример в кадре подписан, настоящая база не меняется.</p>
<label class="tog"><input type="checkbox" id="tiktokMode" ${s.tiktokMode ? 'checked' : ''}><span class="sw"></span>Показывать кнопку «TikTok» в статистике</label></section>`;

const autostartCard = () => `<section class="set-card"><h2>Запуск вместе с Windows</h2>
<p class="hint">Витрина откроется сама, когда вы войдёте в Windows, и будет ждать свёрнутой. Тогда бот, рассылка и проверка ответов работают без лишних нажатий.</p>
<label class="tog"><input type="checkbox" id="autostart" disabled><span class="sw"></span>Запускать Витрину вместе с Windows</label>
<div class="res" id="autostart-res"></div></section>`;

const backupCard = (s) => `<section class="set-card"><h2>Excel и резервная копия</h2>
<p class="hint">Таблица Excel со всеми заведениями: контакты, статусы, касания, оплаты. Копия базы сама сохраняется раз в сутки в папку data\\backups рядом с программой, там лежат последние 20.</p>
<div class="row"><a class="btn" href="/api/export.xlsx" download>${icon('download')}Скачать Excel</a><a class="btn" id="bk-dl" href="/api/backup" download>${icon('download')}Скачать копию базы</a><button class="btn" data-act="bk-now">${icon('check')}Сделать копию сейчас</button></div>
<label class="tog"><input type="checkbox" id="bk-keys"><span class="sw"></span>Вместе с ключами нейросетей, 2ГИС и Vercel (храните такой файл только у себя)</label>
<div id="bk-list" class="bl-list"><p class="muted small">Загружаю…</p></div>
<div class="row"><label class="btn ghost">${icon('upload')}Восстановить из файла<input type="file" id="bk-file" accept=".json,application/json" hidden></label></div></section>`;

const dataCard = (s) => `<section class="set-card"><h2>База</h2>
<p class="hint">Сейчас в базе: ${state.leads.size}. Демо-данные придуманы, писать по ним некому. Удалить по статусу или нише можно в воронке: кнопка «Очистить».</p>
<div class="row"><button class="btn" data-act="add">${icon('plus')}Добавить вручную</button><button class="btn" data-act="import">${icon('upload')}Импорт списком</button><button class="btn danger" data-act="drop-demo">${icon('trash')}Удалить демо-данные</button><button class="btn danger" data-act="drop-all">${icon('trash')}Удалить всё</button></div></section>`;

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
  await refresh('ai');
}

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, k = b.dataset.k, sec = b.closest('.set-sec')?.dataset.sec;
  if (act === 'section') return openSection(b.dataset.v);
  if (act === 'terms') return openTerms();
  if (act === 'privacy') return openPrivacy();
  if (act === 'revoke-data') return revokeData().catch((e) => toast(e.message, 'err'));
  try {
    if (act === 'ai-pick') { $('#aiModel', root).value = b.dataset.v; renderModels(); $('#ai-res', root).className = 'res'; $('#ai-res', root).textContent = `Выбрана ${b.dataset.v}. Нажмите «Проверить», потом «Сохранить».`; return; }
    if (act === 'ai-test' || act === 'ai-save' || act === 'ai-models') return await aiAction(act, b);
    if (act === 'test') {
      const out = $('#' + k + '-res', root);
      out.className = 'res';
      out.textContent = 'Проверяю…';
      const key = $('#' + k, root).value.trim();
      const ep = { dgisKey: 'dgis', deepseekKey: 'deepseek', vercelToken: 'vercel', ghToken: 'github' }[k];
      if (key) await api('/api/settings', { method: 'PUT', body: { [k]: key } }); // чтобы после проверки ключ не потерялся
      const r = await api('/api/test/' + ep, { body: key ? { key } : {} });
      out.className = 'res ' + (r.ok ? 'ok' : 'err');
      out.textContent = r.ok ? (r.region ? `Работает, найден город ${r.region}` : r.user ? `Работает, аккаунт ${r.user}` : 'Работает') : r.message;
      if (key) await refresh(sec);
    } else if (act === 'clear') {
      await api('/api/settings', { method: 'PUT', body: { clear: [k] } });
      toast('Ключ удалён');
      await refresh(sec);
    } else if (act === 'discord-save') {
      await saveDiscord();
    } else if (act === 'save-me') {
      // остальное уже сохранилось при изменении; кнопка сохраняет поля своего раздела ещё раз и говорит об этом
      await saveFields($$('input, select, textarea', panel(sec)).filter((x) => FIELDS.includes(x.id)));
      toast('Сохранено');
    } else if (act === 'hub-setup' || act === 'hub-check') {
      const out = $('#hub-res', root);
      const tok = $('#tgToken', root)?.value.trim();
      if (tok) await api('/api/settings', { method: 'PUT', body: { tgToken: tok } });
      b.disabled = true;
      out.className = 'res';
      out.textContent = act === 'hub-setup' ? 'Создаю сборщик в вашем Vercel, это пара минут…' : 'Обновляю сборщик и проверяю связь, это пара минут…';
      const r = await api('/api/hub/' + (act === 'hub-setup' ? 'setup' : 'check'), { body: {} });
      b.disabled = false;
      if (!r.ok) {
        out.className = 'res err';
        out.textContent = r.message;
        return;
      }
      const st = r.state || {};
      if (st.deployError) {
        out.className = 'res err';
        out.textContent = 'Сборщик не обновился, бот работает по-старому. ' + st.deployError;
        return;
      }
      out.className = 'res ' + (st.redis && st.tg ? 'ok' : '');
      out.textContent = !st.redis ? 'Сборщик готов. Осталось подключить базу в Vercel (шаг 2) и нажать «Проверить»' : st.tg ? `Всё работает, бот @${st.bot || ''} прислал сообщение` : st.tgError || 'База подключена. Добавьте бота Telegram (шаг 3)';
      await refresh(sec);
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
      await refresh(sec);
    } else if (act === 'add') openAddLead();
    else if (act === 'import') openImport();
    else if (act === 'drop-demo') {
      const ids = [...state.leads.values()].filter(l => l.source === 'demo').map(l => l.id);
      const n = ids.length;
      if (!n) return toast('Демо-данных нет');
      if (!(await confirmModal({ title: `Удалить демо-данные: ${n}?`, text: 'Это вымышленные заведения, писать по ним некому.', ok: `Удалить ${n}` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids })}`);
      await refresh(sec);
    } else if (act === 'drop-all') {
      const ids = [...state.leads.keys()], n = ids.length;
      if (!n) return toast('База уже пустая');
      if (!(await confirmModal({ title: `Удалить всю базу: ${n}?`, text: 'Все заведения, заметки, статусы и локальные демо. Публикации, ключи и настройки останутся. Отменить это нельзя.', ok: `Удалить всё (${n})` }))) return;
      toast(`Удалено: ${await bulkDelete({ ids })}`);
      await refresh(sec);
    } else if (act === 'provider') {
      const p = state.providers.find((x) => x.id === b.dataset.v);
      if (!p?.available) return toast(`«${p?.name}» ещё не установлен в этой версии программы`, 'err');
      await api('/api/settings', { method: 'PUT', body: { provider: p.id } });
      state.prefs.provider = '';
      toast(`Источник по умолчанию: ${p.name}`);
      await refresh(sec);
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
/** Взять свежие настройки и перерисовать раздел sec. Остальные разделы обновятся, когда их откроют. */
async function refresh(sec) {
  const view = root, seq = ++latestSettingsRefresh;
  const s = await api('/api/state');
  if (seq !== latestSettingsRefresh) return;
  state.settings = s.settings;
  state.leads = new Map(s.leads.map(l => [l.id, l]));
  emit('leads');
  emit('settings');
  // Refresh shared settings after saving, but never replace the user's new screen.
  if (view !== root || !view.isConnected) return;
  stamp++;
  const y = $('.settings', root).scrollTop;
  const ready = renderSection(sec, true);
  applySearch();
  $('.settings', root).scrollTop = y;
  await ready;
  if (view === root && view.isConnected) applySearch();
}

// Заявки с демо-сайтов, отметки «открыл демо» и Telegram-бот: всё в вашем Vercel
const CLOUD_HUB = 13; // с этой версии сборщика бот умеет всё это сам
function hubCard(s) {
  const st = s.hubState || {};
  const has = s.has || {};
  const step = (done, n, title, body) => `<li class="hub-step ${done ? 'done' : ''}"><i>${done ? icon('check', 14) : n}</i><div><b>${title}</b>${body}</div></li>`;
  const when = st.pulledAt ? new Date(st.pulledAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<section class="set-card"><h2>Заявки и уведомления</h2>
<p class="hint">Демо-сайты сообщают, когда их открыли и когда оставили заявку. Бот в Telegram пишет об этом сразу, а утром присылает, кому пора написать повторно. Всё работает в вашем бесплатном Vercel, своего хостинга не нужно.</p>
<ol class="hub-steps">
${step(has.hub, 1, 'Сборщик в Vercel', has.hub ? `<small class="muted">${esc(s.hubUrl || '')}</small>` : `<small class="muted">${has.vercelToken ? 'Программа сама создаст проект vitrina-hub в вашем аккаунте.' : 'Сначала добавьте токен Vercel в разделе «Демо-сайты».'}</small>`)}
${step(st.redis, 2, 'База для событий', st.redis ? '<small class="muted">Upstash Redis подключена</small>' : `<small class="muted">На <a href="https://vercel.com/dashboard" target="_blank" rel="noopener">vercel.com</a> откройте проект vitrina-hub, вкладка Storage, Create Database, Upstash for Redis, тариф Free, Connect. Потом нажмите «Проверить».</small>`)}
${step(st.tg, 3, 'Бот в Telegram', st.tg ? `<small class="muted">Пишет вам${st.bot ? ' от @' + esc(st.bot) : ''}</small>` : '<small class="muted">Подключите бота в блоке «Пульт в Telegram» и нажмите «Проверить».</small>')}
</ol>
<p class="hint">Токен бота вставляется в блоке «Пульт в Telegram» выше. Один бот и пульт, и уведомления.</p>
<label class="tog"><input type="checkbox" id="cloudKeys" ${s.cloudKeys !== false ? 'checked' : ''}><span class="sw"></span>Бот работает и без компьютера: делает демо, пишет ответы, присылает счёт и договор</label>
<p class="hint">Для этого ключ нейросети и токен Vercel лежат в скрытых переменных вашего же проекта vitrina-hub, а карточки и реквизиты в вашей базе Upstash. В сообщениях бота ключей нет.${has.hub && (Number(s.hubVersion) || 0) < CLOUD_HUB ? ' <b>Нажмите «Проверить»</b>, чтобы бот получил новые возможности, это займёт пару минут.' : ''}</p>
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

async function loadAutostart() {
  const el = root && $('#autostart', root);
  if (!el) return;
  try {
    const r = await api('/api/autostart');
    el.checked = r.on;
    el.disabled = !r.supported;
    if (!r.supported) $('#autostart-res', root).textContent = 'Работает только в установленной программе на Windows';
  } catch {}
}
async function saveAutostart(el) {
  try {
    const r = await api('/api/autostart', { body: { on: el.checked } });
    el.checked = r.on;
    toast(r.on ? 'Витрина будет запускаться вместе с Windows' : 'Автозапуск выключен');
  } catch (e) {
    el.checked = !el.checked;
    toast(e.message, 'err');
  }
}
