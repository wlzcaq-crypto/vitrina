// Чат-помощник в правом нижнем углу. Нейросеть та же, что в Настройках → «Нейросеть».
// Помощник видит всю базу, открытое заведение и то, что сейчас на экране: раздел, вкладку карточки,
// поле, в котором вы пишете, выделенные заведения и выделенный текст (сервер: lib/assistant.js).
// Может действовать в программе: открыть карточку, настроить и запустить поиск, сменить статус,
// дописать заметку, вписать контакты, вставить текст в поле. Что меняет базу, выполняется по кнопке
// (или сразу, если включено «Делать сразу»). Удалять и отправлять сообщения он не умеет.
import { esc, api, copyText, toast } from './util.js';
import { state, on, patch, upsert, bulkStatus } from './state.js';
import { voiceAllowed } from './voicepack.js';
import { openLeadId, openTab, draftText, setMessageText, openDrawer, openBuilder } from './drawer.js';

const KEY = 'vitrina.chat';
const KEY_AUTO = 'vitrina.chat.auto';
const MAX_KEEP = 40;
const ROUTE_NAMES = { search: 'Поиск', crm: 'Воронка', stats: 'Статистика', phone: 'Сайты на телефоне', settings: 'Настройки' };
const TAB_NAMES = { overview: 'Обзор', contacts: 'Контакты', msg: 'Сообщение', call: 'Звонок', deal: 'Сделка' };

let msgs = load();
let busy = false;
let photo = null; // Только в памяти до отправки или удаления.
let photoUrl = '';
let replyMode = false;
let auto = localStorage.getItem(KEY_AUTO) === '1';
let root, list, input, ctxEl, sendBtn, quickEl;
let tick = 0;
let lastField = null; // поле в программе, где человек писал последним (для «вставить в поле»)
let pageSel = { text: '', at: 0 }; // выделенный на странице текст

function load() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.slice(-MAX_KEEP) : []; } catch { return []; }
}
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-MAX_KEEP))); } catch { /* места нет: живём без истории */ }
}

const svg = (w, d, extra = '') => `<svg class="ic" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const ICON_CHAT = svg(22, '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 3 13.5"/><path d="M8.5 9.5h7M8.5 12.5h4"/>');
const ICON_X = svg(18, '<path d="M6 6l12 12M18 6 6 18"/>');
const ICON_PHOTO = svg(18, '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m3 17 5-5 3 3 3-4 7 6"/>');
const ICON_SEND = svg(18, '<path d="M12 19V5M6 11l6-6 6 6"/>');
const ICON_TRASH = svg(16, '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>');
const ICON_COPY = svg(14, '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>');
const ICON_PASTE = svg(14, '<path d="M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2"/><path d="M9 13h6M12 10v6"/>');
const ICON_MIC = svg(18, '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>');
const ICON_STOP = svg(16, '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>');
const ICON_CHECK = svg(14, '<path d="m5 12 5 5 9-10"/>');

// Простая разметка ответа: **жирный**, списки, `код`, абзацы. Всё экранируется до разметки.
function md(text) {
  const lines = esc(text).split(/\r?\n/);
  let html = '', inList = '';
  const close = () => { if (inList) { html += `</${inList}>`; inList = ''; } };
  const inline = (s) => s
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
      if (inList !== 'ul') { close(); html += '<ul>'; inList = 'ul'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (inList !== 'ol') { close(); html += '<ol>'; inList = 'ol'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^#{1,4}\s+(.*)$/))) {
      close(); html += `<p class="h">${inline(m[1])}</p>`;
    } else if (!line.trim()) {
      close();
    } else {
      close(); html += `<p>${inline(line)}</p>`;
    }
  }
  close();
  return html;
}

// ───────── что на экране ─────────
const route = () => {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTE_NAMES[r] ? r : 'search';
};
function currentLead() {
  const lid = openLeadId();
  return lid ? state.leads.get(lid) || null : null;
}
const SECRET = /key|token|secret|pass|парол|ключ/i;
function fieldLabel(el) {
  const byFor = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
  const box = el.closest('.sect, .field');
  const head = box?.querySelector('h3, .lbl, label');
  return (el.getAttribute('aria-label') || byFor?.textContent || el.placeholder || head?.textContent || el.id || 'поле').trim().slice(0, 80);
}
function fieldInfo() {
  const el = lastField;
  if (!el || !el.isConnected || el.disabled || el.id === 'msg-text') return null;
  return { label: fieldLabel(el), text: el.value || '' };
}
function selectedText() {
  return pageSel.text && Date.now() - pageSel.at < 3 * 60e3 ? pageSel.text : '';
}
async function searchInfo() {
  if (route() !== 'search') return undefined;
  const m = await import('./search.js');
  const p = state.prefs;
  return { cities: p.cities, queries: p.queries, siteFilter: p.siteFilter, target: p.target, minRating: p.minRating, minReviews: p.minReviews, running: m.searchRunning(), found: m.searchFound() };
}
function filterInfo() {
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const st = qs.get('status');
  const parts = [st && `статус «${state.statuses.find((s) => s.id === st)?.name || st}»`, qs.get('due') === '1' && 'кому пора напомнить'].filter(Boolean);
  return parts.join(', ');
}
async function screen() {
  return {
    route: route(),
    tab: openTab(),
    field: fieldInfo(),
    pageSel: selectedText(),
    draft: draftText(),
    selected: state.selection?.() || [],
    search: await searchInfo(),
    filter: filterInfo(),
  };
}

function renderCtx() {
  if (!ctxEl) return;
  const l = currentLead();
  const bits = [ROUTE_NAMES[route()]];
  if (l) bits.push(`<b>${esc(l.name)}</b>${openTab() && openTab() !== 'overview' ? ` · ${TAB_NAMES[openTab()]}` : ''}`);
  const sel = state.selection?.() || [];
  if (sel.length) bits.push(`выделено ${sel.length}`);
  const f = fieldInfo();
  if (f) bits.push(`поле «${esc(f.label.slice(0, 24))}»`);
  if (selectedText()) bits.push('выделенный текст');
  ctxEl.innerHTML = `Видит: ${bits.join(' · ')}`;
  ctxEl.title = 'Помощник видит всю базу и то, что у вас сейчас на экране';
  ctxEl.dataset.sig = sig();
}
const sig = () => [route(), openLeadId() || '', openTab(), (state.selection?.() || []).length, lastField?.isConnected ? lastField.id || lastField.name || 'f' : '', selectedText() ? 1 : 0].join('|');

// подсказки под раздел и вкладку: первая строка, когда чат пустой, и быстрые кнопки над полем ввода
function suggestions() {
  const l = currentLead();
  const t = openTab();
  if (l && t === 'msg') return ['Улучши черновик сообщения', 'Сделай сообщение короче', 'Клиент не отвечает, что написать?'];
  if (l && t === 'call') return ['Как начать звонок?', 'Что ответить на «дорого»?', 'Какие вопросы задать владельцу?'];
  if (l && t === 'deal') return ['Сколько просить с этого заведения?', 'Какую предоплату предложить?'];
  if (l && t === 'contacts') return ['Каких контактов не хватает?', 'Куда лучше написать?'];
  if (l) return ['Расскажи коротко про это заведение', 'Напиши первое сообщение владельцу', 'Скрипт звонка', 'Какие у них слабые места?'];
  if ((state.selection?.() || []).length) return ['Кому из выделенных писать первым?', 'Переведи выделенные в работу'];
  const r = route();
  if (r === 'search') return ['Найди барбершопы в Казани без сайта, 25 штук', 'Что лучше искать в моём городе?', 'Кому написать сегодня в первую очередь?'];
  if (r === 'crm') return ['Кому написать сегодня в первую очередь?', 'Кто из базы самый перспективный?', 'Кому пора напомнить?'];
  if (r === 'stats') return ['Что продаёт лучше всего?', 'Где я теряю клиентов?'];
  return ['Кому написать сегодня в первую очередь?', 'Кто из базы самый перспективный?', 'Сколько просить за сайт для барбершопа?'];
}

function renderQuick() {
  if (!quickEl) return;
  const l = currentLead();
  const chips = [];
  chips.push(`<button type="button" class="ai-q ${replyMode ? 'on' : ''}" data-ai="reply" aria-pressed="${replyMode}" title="Вставьте сообщение клиента: помощник напишет ответ от вашего лица и положит его в поле сообщения">Ответ клиенту</button>`);
  if (l && openTab() === 'msg' && draftText().trim()) chips.push('<button type="button" class="ai-q" data-ai="ask">Улучши черновик сообщения</button>');
  if (selectedText()) chips.push('<button type="button" class="ai-q" data-ai="ask-sel">Ответь на выделенное</button>');
  chips.push(`<button type="button" class="ai-q ${auto ? 'on' : ''}" data-ai="auto" aria-pressed="${auto}" title="${auto ? 'Действия выполняются сразу, без кнопки подтверждения' : 'Действия, которые меняют базу или запускают поиск, ждут вашей кнопки'}">${auto ? 'Делаю сразу' : 'Спрашивать перед действием'}</button>`);
  quickEl.innerHTML = chips.join('');
  if (!rec && !voiceBusy) input.placeholder = replyMode ? 'Текст клиента…' : 'Сообщение…';
}

const ACT_STATE = { done: 'Сделано', fail: 'Не вышло', skip: 'Отменено', wait: '' };
function actionsHtml(m, i) {
  if (!m.actions?.length) return '';
  const waiting = m.actions.filter((a) => a.state === 'wait').length;
  return `<div class="ai-acts">${m.actions.map((a, j) => `<div class="ai-act ${a.state}">
<span class="ai-act-i">${a.state === 'done' ? ICON_CHECK : ''}</span><span class="ai-act-t">${esc(a.title)}${a.note ? `<small>${esc(a.note)}</small>` : ''}</span>
${a.state === 'wait' ? `<span class="ai-act-b"><button type="button" class="btn sm pri" data-ai="act" data-i="${i}" data-j="${j}">Сделать</button><button type="button" class="btn sm ghost" data-ai="act-skip" data-i="${i}" data-j="${j}">Нет</button></span>` : `<span class="ai-act-s">${ACT_STATE[a.state] || ''}</span>`}
</div>`).join('')}${waiting > 1 ? `<button type="button" class="btn sm" data-ai="act-all" data-i="${i}">Сделать всё (${waiting})</button>` : ''}</div>`;
}

function renderList() {
  if (!list) return;
  const noAi = !state.settings?.has?.ai;
  if (!msgs.length) {
    list.innerHTML = `<div class="ai-empty">
<p class="ai-hi">Спросите про базу или открытое заведение, или попросите сделать: «найди кофейни в Самаре без сайта», «переведи в работу», «впиши телефон», «ответь клиенту».</p>
${noAi ? '<p class="ai-warn">Нейросеть не подключена. Вставьте ключ в <a href="#/settings?s=ai" data-ai="settings">Настройках</a>, в карточке «Нейросеть».</p>' : ''}
<div class="ai-sug">${suggestions().map((s) => `<button type="button" data-ai="ask">${esc(s)}</button>`).join('')}</div></div>`;
    return;
  }
  list.innerHTML = msgs.map((m, i) => m.role === 'user'
    ? `<div class="ai-m me">${m.reply ? '<span class="ai-tag">Сообщение клиента</span>' : ''}${esc(m.content).replace(/\n/g, '<br>')}</div>`
    : `<div class="ai-m bot${m.err ? ' err' : ''}">${m.err ? esc(m.content) : md(m.content)}${m.err || !m.content ? '' : `<span class="ai-tools"><button type="button" class="ai-copy" data-ai="paste" data-i="${i}" title="Вставить в поле сообщения или в поле, где вы писали">${ICON_PASTE}</button><button type="button" class="ai-copy" data-ai="copy" data-i="${i}" title="Скопировать">${ICON_COPY}</button></span>`}${actionsHtml(m, i)}</div>`).join('')
    + (busy ? '<div class="ai-m bot typing" aria-label="Пишет"><i></i><i></i><i></i></div>' : '');
  list.scrollTop = list.scrollHeight;
}

// ───────── выполнение действий ─────────
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function goTo(r) {
  if (route() === r && document.querySelector('#main-view')?.children.length) return;
  location.hash = '#/' + r;
  await wait(150);
}
function insertInto(el, text) {
  if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
  el.focus();
  const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? el.value.length;
  if (typeof el.setRangeText === 'function') el.setRangeText(text, s, e, 'end');
  else el.value += text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}
function pasteText(text) {
  if (openLeadId() && (openTab() === 'msg' || !fieldInfo())) return setMessageText(text) ? 'В поле сообщения' : '';
  if (insertInto(lastField, text)) return 'Вставлено в поле';
  return '';
}

async function runAction(a) {
  const l = a.id ? state.leads.get(a.id) : null;
  if (a.id && !l) throw new Error('Заведения уже нет в базе');
  switch (a.do) {
    case 'open': openDrawer(a.id, a.tab); return;
    case 'go': await goTo(a.to); return;
    case 'search': {
      await goTo('search');
      const m = await import('./search.js');
      m.applySearch(a);
      if (a.run && !m.startSearch()) throw new Error(m.searchRunning() ? 'Поиск уже идёт' : 'Поиск не запустился');
      return a.run ? 'Поиск запущен' : 'Поиск настроен, проверьте и нажмите «Найти»';
    }
    case 'status':
      if (a.ids.length > 1) await bulkStatus(a.ids, a.status);
      else await patch(a.ids[0], { status: a.status });
      return;
    case 'note':
      await patch(a.id, { notes: [String(l.notes || '').trim(), a.text].filter(Boolean).join('\n') });
      return;
    case 'contacts': {
      const c = { ...(l.contacts || {}) };
      for (const [k, v] of Object.entries(a.contacts)) {
        if (k === 'phone') { const ph = Array.isArray(c.phones) ? c.phones : []; if (!ph.includes(v)) c.phones = [...ph, v]; } else c[k] = v;
      }
      await patch(a.id, { contacts: c });
      return;
    }
    case 'deal': await patch(a.id, { deal: { ...(l.deal || {}), ...a.deal } }); return;
    case 'pin': await patch(a.id, { pinned: a.on }); return;
    case 'message': if (!setMessageText(a.text)) throw new Error('Откройте карточку заведения'); return 'Текст в поле сообщения, отправьте сами';
    case 'insert': {
      if (insertInto(lastField, a.text)) return;
      await copyText(a.text, { quiet: true });
      return 'Поле не найдено, текст скопирован';
    }
    case 'demo': await openBuilder(a.id); return;
    case 'sent': {
      const variant = (l.touches || []).length ? 'followup' : l.lastVariant || 'demo';
      upsert(await api(`/api/leads/${a.id}/touch`, { body: { variant } }));
      return;
    }
    default: throw new Error('Неизвестное действие');
  }
}

async function doAction(i, j) {
  const a = msgs[i]?.actions?.[j];
  if (!a || a.state === 'done' || a.running) return;
  a.running = true;
  try {
    const note = await runAction(a);
    a.state = 'done';
    a.note = note || '';
  } catch (e) {
    a.state = 'fail';
    a.note = e.message;
  }
  delete a.running;
  keep();
  renderList();
}

function showPhoto(file) {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photo = file || null;
  photoUrl = photo ? URL.createObjectURL(photo) : '';
  const row = root.querySelector('#ai-photo-row');
  const img = row.querySelector('img');
  row.hidden = !photo;
  if (photo) img.src = photoUrl;
  else img.removeAttribute('src');
  root.querySelector('#ai-photo').setAttribute('aria-pressed', String(!!photo));
}

function encodePhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

async function sendPhoto() {
  if (!photo || busy) return;
  const file = photo;
  const question = input.value.trim().slice(0, 6000);
  busy = true;
  sendBtn.disabled = true;
  renderList();
  try {
    const selected = await api('/api/assistant/info');
    if (!selected.photo) throw new Error('В текущих настройках фото недоступны. Выберите модель ChatGPT, Claude или Gemini с поддержкой изображений.');
    const r = await api('/api/assistant/photo', { body: { question, photo: { mime: file.type, base64: await encodePhoto(file) } } });
    if (!r.ok) throw new Error(r.message || 'Не удалось прочитать фото');
    // Сохраняем только текст; фото и его имя не попадают в историю.
    msgs.push({ role: 'user', content: question || '[Фото] Опиши изображение и прочитай видимый текст.' });
    msgs.push({ role: 'assistant', content: r.text || '' });
    if (input.value.trim().slice(0, 6000) === question) input.value = '';
    showPhoto(null);
    fit();
    keep();
  } catch (e) { toast(e.message, 'err'); }
  finally { busy = false; sendBtn.disabled = false; renderList(); if (root.classList.contains('open')) input.focus(); }
}

function sendInput() {
  if (photo) return sendPhoto();
  return send(input.value);
}

async function send(text, { reply = replyMode } = {}) {
  text = String(text || '').trim();
  if (!text || busy) return;
  msgs.push({ role: 'user', content: text, ...(reply ? { reply: true } : {}) });
  keep();
  busy = true;
  input.value = '';
  fit();
  sendBtn.disabled = true;
  renderList();
  try {
    const r = await api('/api/assistant', {
      body: {
        messages: msgs.filter((m) => !m.err).map(({ role, content }) => ({ role, content })),
        leadId: openLeadId() || '',
        screen: await screen(),
        mode: reply ? 'reply' : '',
        auto,
      },
    });
    if (r.ok) {
      const acts = (r.actions || []).map((a) => ({ ...a, state: 'wait' }));
      msgs.push({ role: 'assistant', content: r.text || '', actions: acts });
      const i = msgs.length - 1;
      // безопасное (открыть, перейти, вставить текст, настроить поиск) делаем сразу, остальное по кнопке
      for (let j = 0; j < acts.length; j++) if (acts[j].safe || auto) await doAction(i, j);
    } else msgs.push({ role: 'assistant', content: r.message || 'Не получилось', err: true });
  } catch (e) {
    msgs.push({ role: 'assistant', content: e.message, err: true });
  }
  busy = false;
  if (reply) { replyMode = false; renderQuick(); }
  keep();
  sendBtn.disabled = false;
  renderList();
  if (root.classList.contains('open')) input.focus();
}

function fit() {
  input.style.height = '0px';
  const style = getComputedStyle(input);
  const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  input.style.height = Math.ceil(input.scrollHeight + borders) + 'px';
}

function refresh() {
  renderCtx();
  renderQuick();
  if (!msgs.length) renderList();
}

function toggle(open = !root.classList.contains('open')) {
  if (!open) {
    voiceEpoch++; // запрос доступа к микрофону отменить нельзя: если его разрешат позже, запись не начнётся
    if (rec && !rec.target) voiceStop({ cancel: true });
  }
  root.classList.toggle('open', open);
  const panel = root.querySelector('.ai-panel'), fab = root.querySelector('.ai-fab');
  if (!open && panel.contains(document.activeElement)) fab.focus({preventScroll:true});
  panel.inert = !open;
  root.querySelector('.ai-fab').setAttribute('aria-expanded', String(open));
  clearInterval(tick);
  if (open) {
    renderCtx();
    renderQuick();
    renderList();
    // экран меняется без общих событий: проверяем раз в секунду, пока чат открыт
    tick = setInterval(() => { if (ctxEl.dataset.sig !== sig()) refresh(); }, 1000);
    requestAnimationFrame(() => { if (!panel.inert) { fit(); input.focus(); } });
  }
}

// запоминаем поле, где человек писал, и выделенный текст (только вне чата и не поля с ключами)
function trackFocus(e) {
  const el = e.target;
  if (!el || root?.contains(el)) return;
  const textual = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|tel|email|url|number|)$/.test(el.type || ''));
  if (!textual) return;
  if (el.type === 'password' || SECRET.test(`${el.id} ${el.name} ${el.getAttribute('autocomplete') || ''} ${el.placeholder || ''}`)) return;
  lastField = el;
}
function trackSelection() {
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.anchorNode || root?.contains(s.anchorNode)) return;
  const t = s.toString().trim();
  if (t.length >= 2) pageSel = { text: t.slice(0, 2000), at: Date.now() };
}

// ───────── голосовой ввод ─────────
// Встроенное распознавание браузера в окне программы (WebView2) не работает, поэтому пишем речь сами
// (WAV 16 кГц моно) и отдаём программе, а она распознаёт на компьютере или через нейросеть (lib/voice.js).
// Микрофон есть в чате и в любом большом поле программы: тогда rec.target это поле, куда вписать текст.
// Запись останавливается кнопкой, Enter (сразу отправить), Esc (отмена), после 2,5 с тишины или через 2 минуты.
const VOICE_MAX = 120e3, VOICE_RATE = 16000, SILENCE_MS = 2500;
let rec = null; // { target, stream, ctx, node, chunks, rate, started, spoke, quietSince, timer }
let voiceBusy = false, acquiring = false, voiceEpoch = 0;

function micState(st, target = null) {
  const b = target ? fieldMic : root.querySelector('#ai-mic');
  b.classList.toggle('rec', st === 'rec');
  b.classList.toggle('busy', st === 'busy');
  b.innerHTML = (st === 'rec' ? ICON_STOP : ICON_MIC) + '<i class="ai-lvl" aria-hidden="true"></i>';
  b.title = st === 'rec' ? (target ? 'Закончить (Esc: отмена)' : 'Закончить (Enter: закончить и отправить, Esc: отмена)') : st === 'busy' ? 'Распознаю речь…' : 'Голосовой ввод: нажмите и говорите, нажмите ещё раз, чтобы закончить';
  b.setAttribute('aria-pressed', String(st === 'rec'));
  if (target) return;
  input.placeholder = st === 'rec' ? 'Говорите… 0:00' : st === 'busy' ? 'Распознаю речь…' : replyMode ? 'Вставьте сообщение клиента, напишу ответ…' : 'Спросите или попросите сделать (Ctrl+J)…';
}

async function micClick(target = null) {
  if (!rec) {
    if (voiceBusy || acquiring) return;
    try {
      if (!(await voiceAllowed())) return;
    } catch (e) {
      return toast(e.message, 'err');
    }
    // модель загружается около секунды: пусть успеет, пока человек говорит
    api('/api/assistant/voice/warm', { method: 'POST' }).catch(() => {});
  }
  return voiceToggle(target);
}

async function voiceToggle(target = null) {
  if (voiceBusy || acquiring) return;
  if (rec) return voiceStop();
  if (!navigator.mediaDevices?.getUserMedia) return toast('Микрофон недоступен в этом окне', 'err');
  let stream, ctx, src, node;
  const epoch = voiceEpoch;
  acquiring = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    if (epoch !== voiceEpoch) return;
    return toast(e.name === 'NotAllowedError' ? 'Нет доступа к микрофону: разрешите его программе (Windows: Параметры → Конфиденциальность → Микрофон)' : e.name === 'NotFoundError' ? 'Микрофон не найден' : 'Микрофон не включился: ' + e.message, 'err');
  } finally { acquiring = false; }
  if (epoch !== voiceEpoch || (!target && !root.classList.contains('open'))) {
    stream.getTracks().forEach(t => t.stop());
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    src = ctx.createMediaStreamSource(stream);
    node = ctx.createScriptProcessor(4096, 1, 1);
    src.connect(node);
    node.connect(ctx.destination);
  } catch (e) {
    try { src?.disconnect(); node?.disconnect(); } catch {}
    stream.getTracks().forEach(t => t.stop());
    ctx?.close().catch(() => {});
    return toast('Не удалось запустить микрофон: ' + e.message, 'err');
  }
  const r = rec = { target, stream, ctx, src, node, chunks: [], rate: ctx.sampleRate, started: Date.now(), spoke: false, quietSince: 0 };
  const lvl = target ? fieldMic : root.querySelector('#ai-mic');
  node.onaudioprocess = (ev) => {
    if (rec !== r) return;
    const d = ev.inputBuffer.getChannelData(0);
    r.chunks.push(new Float32Array(d));
    let sum = 0;
    for (let k = 0; k < d.length; k += 4) sum += d[k] * d[k];
    const rms = Math.sqrt(sum / (d.length / 4));
    lvl.style.setProperty('--lvl', Math.min(1, rms * 12).toFixed(2));
    const now = Date.now();
    if (rms > 0.02) { r.spoke = true; r.quietSince = 0; } else if (r.spoke && !r.quietSince) r.quietSince = now;
    if (r.spoke && r.quietSince && now - r.quietSince > SILENCE_MS) voiceStop();
  };
  r.timer = setInterval(() => {
    const t = Math.floor((Date.now() - r.started) / 1000);
    if (!target) input.placeholder = `Говорите… ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (Date.now() - r.started > VOICE_MAX) voiceStop();
  }, 250);
  micState('rec', target);
}

function toWav(chunks, rate) {
  const len = chunks.reduce((a, c) => a + c.length, 0);
  const ratio = rate / VOICE_RATE;
  const out = new Int16Array(Math.floor(len / ratio));
  // уменьшаем частоту усреднением соседних отсчётов
  let all = new Float32Array(len), o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  for (let k = 0; k < out.length; k++) {
    const a = Math.floor(k * ratio), b = Math.min(len, Math.floor((k + 1) * ratio));
    let sum = 0;
    for (let x = a; x < b; x++) sum += all[x];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, b - a)));
    out[k] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  all = null;
  const buf = new ArrayBuffer(44 + out.length * 2);
  const dv = new DataView(buf);
  const str = (p, s) => { for (let k = 0; k < s.length; k++) dv.setUint8(p + k, s.charCodeAt(k)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + out.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, VOICE_RATE, true); dv.setUint32(28, VOICE_RATE * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, out.length * 2, true);
  new Int16Array(buf, 44).set(out);
  return new Blob([buf], { type: 'audio/wav' });
}

async function voiceStop({ cancel = false, andSend = false } = {}) {
  const r = rec;
  if (!r) return;
  rec = null;
  clearInterval(r.timer);
  r.node.onaudioprocess = null;
  try { r.src?.disconnect(); r.node.disconnect(); } catch {}
  r.stream.getTracks().forEach((t) => t.stop());
  r.ctx.close().catch(() => {});
  const target = r.target || null;
  if (target) micField = target; // кнопка остаётся у поля, пока речь распознаётся
  (target ? fieldMic : root.querySelector('#ai-mic')).style.removeProperty('--lvl');
  if (cancel || !r.spoke || Date.now() - r.started < 500) {
    micState('', target);
    if (!cancel) toast('Речь не услышал. Проверьте микрофон и говорите чуть громче');
    return;
  }
  voiceBusy = true;
  micState('busy', target);
  try {
    const res = await fetch('/api/assistant/voice', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: toWav(r.chunks, r.rate) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(out.message || out.error || 'Не удалось распознать речь');
    const text = String(out.text || '').trim();
    if (!text) toast('Речь не разобрал, попробуйте ещё раз');
    else if (target) await dictated(target, text);
    else {
      input.value = input.value.trim() ? input.value.trimEnd() + ' ' + text : text;
      fit();
      if (andSend) { voiceBusy = false; micState(''); return sendInput(); }
    }
  } catch (e) {
    toast(e.message, 'err');
  }
  voiceBusy = false;
  micState('', target);
  if (target) return;
  // чат свернули, пока речь распознавалась: текст остаётся в поле, фокус не отбираем
  if (!root.classList.contains('open')) return;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

// ───────── микрофон в полях программы ─────────
// Маленькая кнопка в углу большого поля (заметки, сообщение, тексты сайта), пока в нём стоит курсор.
let fieldMic = null;
let micField = null; // поле, у которого сейчас кнопка

/** Вписать надиктованное туда, где стоит курсор */
async function dictated(el, text) {
  // карточку могли перерисовать, пока шло распознавание: ищем то же поле по id
  const field = el.isConnected || !el.id ? el : document.getElementById(el.id);
  const before = field?.value?.slice(0, field.selectionStart) || '';
  if (insertInto(field, (/\S$/.test(before) ? ' ' : '') + text)) return;
  await copyText(text, { quiet: true });
  toast('Поле закрыто, текст скопирован');
}

function placeFieldMic() {
  const field = rec?.target || micField;
  const box = field?.isConnected && !field.disabled ? field.getBoundingClientRect() : null;
  fieldMic.hidden = !box?.width;
  if (fieldMic.hidden) {
    if (rec?.target) voiceStop({ cancel: true }); // поле закрыли: дописывать некуда
    micField = null;
    return;
  }
  // правый нижний угол поля, но левее уголка, за который его растягивают, и не за краем окна
  fieldMic.style.left = `${box.right - 50}px`;
  fieldMic.style.top = `${Math.max(box.top + 4, Math.min(box.bottom, innerHeight) - 38)}px`;
  // угол поля прокручен под шапку или кнопки карточки: кнопку не показываем
  const seen = document.elementFromPoint(box.right - 54, parseFloat(fieldMic.style.top) + 15);
  fieldMic.style.visibility = rec?.target || seen === field ? '' : 'hidden';
  requestAnimationFrame(placeFieldMic);
}

function initFieldMic() {
  fieldMic = document.createElement('button');
  fieldMic.type = 'button';
  fieldMic.className = 'ai-mic field-mic';
  fieldMic.hidden = true;
  fieldMic.setAttribute('aria-label', 'Надиктовать в поле');
  document.body.appendChild(fieldMic);
  micState('', true);
  fieldMic.addEventListener('mousedown', (e) => e.preventDefault()); // курсор остаётся в поле
  fieldMic.addEventListener('click', () => micClick(rec?.target || micField));
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el === fieldMic) return;
    const fits = el.tagName === 'TEXTAREA' && !root.contains(el) && !el.readOnly && !SECRET.test(`${el.id} ${el.name}`);
    const idle = fieldMic.hidden;
    micField = fits ? el : voiceBusy ? micField : null;
    if (micField && idle) placeFieldMic();
  });
  document.addEventListener('focusout', (e) => {
    if (e.target === micField && e.relatedTarget !== fieldMic && !voiceBusy) micField = null;
  });
  // Esc во время диктовки отменяет её, а не закрывает карточку (её обработчик стоит на document, поэтому window)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !rec?.target) return;
    e.preventDefault();
    e.stopPropagation();
    voiceStop({ cancel: true });
  }, true);
}

export function initAssistant() {
  if (root) return;
  root = document.createElement('div');
  root.className = 'ai-chat';
  root.innerHTML = `<section class="ai-panel" id="ai-panel" inert role="dialog" aria-label="Помощник">
<header class="ai-head"><div><div class="ai-t">Помощник</div><div class="ai-ctx" id="ai-ctx"></div></div>
<button type="button" class="ai-ib" data-ai="clear" aria-label="Очистить переписку" title="Очистить переписку">${ICON_TRASH}</button>
<button type="button" class="ai-ib" data-ai="close" aria-label="Свернуть помощника" title="Свернуть (Esc)">${ICON_X}</button></header>
<div class="ai-list" id="ai-list"></div>
<div class="ai-compose"><div class="ai-quick" id="ai-quick" role="group" aria-label="Режимы помощника"></div>
<div class="ai-photo-row" id="ai-photo-row" hidden>
<img alt="Предпросмотр вложенного фото"><span>Фото уйдёт выбранной нейросети только после отправки.</span>
<button type="button" class="ai-ib" data-ai="photo-remove" title="Удалить фото" aria-label="Удалить фото">${ICON_X}</button></div>
<input type="file" id="ai-photo-file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Выбрать фото">
<form class="ai-form" id="ai-form"><textarea id="ai-in" rows="1" placeholder="Сообщение…" aria-label="Вопрос помощнику"></textarea>
<button type="button" class="ai-mic ai-photo" id="ai-photo" data-ai="photo" aria-label="Прикрепить фото" aria-pressed="false" title="Прикрепить фото">${ICON_PHOTO}</button>
<button type="button" class="ai-mic" id="ai-mic" data-ai="mic" aria-label="Голосовой ввод" title="Голосовой ввод: нажмите и говорите, нажмите ещё раз, чтобы закончить">${ICON_MIC}<i class="ai-lvl" aria-hidden="true"></i></button>
<button type="submit" class="ai-send" id="ai-send" aria-label="Отправить" title="Отправить (Enter)">${ICON_SEND}</button></form></div>
</section>
<button type="button" class="ai-fab" data-ai="toggle" aria-controls="ai-panel" aria-label="Помощник" aria-expanded="false" title="Помощник (Ctrl+J): спросить про базу и заведение или попросить сделать">${ICON_CHAT}</button>`;
  document.body.appendChild(root);
  list = root.querySelector('#ai-list');
  input = root.querySelector('#ai-in');
  ctxEl = root.querySelector('#ai-ctx');
  sendBtn = root.querySelector('#ai-send');
  quickEl = root.querySelector('#ai-quick');

  // mousedown на кнопках чата не уводит фокус из поля программы: так «вставить в поле» попадает туда, где был курсор
  root.addEventListener('mousedown', (e) => { if (e.target.closest('.ai-q, .ai-copy, .ai-act button')) e.preventDefault(); });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ai]');
    if (!b) return;
    const act = b.dataset.ai;
    const i = Number(b.dataset.i), j = Number(b.dataset.j);
    if (act === 'toggle') toggle();
    else if (act === 'close' || act === 'settings') toggle(false);
    else if (act === 'ask') send(b.textContent, { reply: false });
    else if (act === 'ask-sel') send(selectedText(), { reply: true });
    else if (act === 'reply') { replyMode = !replyMode; renderQuick(); input.focus(); }
    else if (act === 'auto') { auto = !auto; localStorage.setItem(KEY_AUTO, auto ? '1' : '0'); renderQuick(); toast(auto ? 'Помощник будет делать сразу, без подтверждения' : 'Помощник будет спрашивать перед действием'); }
    else if (act === 'clear') { if (busy) return; showPhoto(null); msgs = []; keep(); renderList(); input.focus(); }
    else if (act === 'copy') { const m = msgs[i]; if (m) copyText(m.content); }
    else if (act === 'paste') {
      const m = msgs[i];
      if (!m) return;
      const where = pasteText(m.content);
      if (where) toast(where);
      else copyText(m.content);
    }
    else if (act === 'photo' && !busy) root.querySelector('#ai-photo-file').click();
    else if (act === 'photo-remove' && !busy) { showPhoto(null); input.focus(); }
    else if (act === 'mic') micClick();
    else if (act === 'act') doAction(i, j);
    else if (act === 'act-skip') { const a = msgs[i]?.actions?.[j]; if (a) { a.state = 'skip'; keep(); renderList(); } }
    else if (act === 'act-all') (async () => { for (const [jj, a] of (msgs[i]?.actions || []).entries()) if (a.state === 'wait') await doAction(i, jj); })();
  });
  root.querySelector('#ai-photo-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 4 * 1024 * 1024) {
      return toast('Выберите JPEG, PNG или WebP размером до 4 МБ', 'err');
    }
    showPhoto(file);
    input.focus();
  });
  root.querySelector('#ai-form').addEventListener('submit', (e) => { e.preventDefault(); if (rec) voiceStop({ andSend: true }); else sendInput(); });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (rec) voiceStop({ andSend: true }); else sendInput(); }
    if (e.key === 'Escape') { e.stopPropagation(); if (rec) voiceStop({ cancel: true }); else toggle(false); }
  });
  root.querySelector('.ai-panel').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); if (rec) voiceStop({ cancel: true }); else toggle(false); }
  });
  window.addEventListener('resize', () => { if (root.classList.contains('open')) fit(); });
  document.addEventListener('focusin', trackFocus);
  initFieldMic();
  document.addEventListener('selectionchange', trackSelection);
  // Ctrl+J: открыть или свернуть помощника из любого места программы
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyJ')) {
      e.preventDefault();
      toggle();
    }
  });
  on('settings', () => root.classList.contains('open') && !msgs.length && renderList());
}
