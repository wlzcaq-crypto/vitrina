// Чат-помощник в правом нижнем углу. Нейросеть та же, что в Настройках → «Нейросеть».
// Помощник видит всю базу и открытое сейчас заведение (сервер: lib/assistant.js).
import { esc, api, copyText } from './util.js';
import { state, on } from './state.js';
import { openLeadId } from './drawer.js';

const KEY = 'vitrina.chat';
const MAX_KEEP = 40;
const SUGGEST_LEAD = ['Расскажи коротко про это заведение', 'Напиши первое сообщение владельцу', 'Скрипт звонка для этого заведения', 'Какие у них слабые места?'];
const SUGGEST_BASE = ['Кому написать сегодня в первую очередь?', 'Кто из базы самый перспективный?', 'Сколько просить за сайт для барбершопа?'];
const ROUTE_NAMES = { search: 'Поиск', crm: 'Воронка', stats: 'Статистика', phone: 'Сайты на телефоне', settings: 'Настройки' };

let msgs = load();
let busy = false;
let root, list, input, ctxEl, sendBtn;
let tick = 0;

function load() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.slice(-MAX_KEEP) : []; } catch { return []; }
}
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-MAX_KEEP))); } catch { /* места нет: живём без истории */ }
}

const ICON_CHAT = '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 3 13.5"/><path d="M8.5 9.5h7M8.5 12.5h4"/></svg>';
const ICON_X = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICON_SEND = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const ICON_TRASH = '<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
const ICON_COPY = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';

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

function currentLead() {
  const lid = openLeadId();
  return lid ? state.leads.get(lid) || null : null;
}
function viewName() {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTE_NAMES[r] || 'Поиск';
}

function renderCtx() {
  if (!ctxEl) return;
  const l = currentLead();
  const n = state.leads.size;
  ctxEl.innerHTML = l
    ? `Видит: <b>${esc(l.name)}</b> и всю базу`
    : `Видит всю базу${n ? ` (${n})` : ''}. Откройте карточку, чтобы спросить про заведение`;
  ctxEl.dataset.lead = l?.id || '';
}

function renderList() {
  if (!list) return;
  const noAi = !state.settings?.has?.ai;
  if (!msgs.length) {
    const l = currentLead();
    const sug = (l ? SUGGEST_LEAD : SUGGEST_BASE);
    list.innerHTML = `<div class="ai-empty">
<p class="ai-hi">Спросите что угодно про базу или открытое заведение: что написать, что сказать по телефону, как ответить на отказ.</p>
${noAi ? '<p class="ai-warn">Нейросеть не подключена. Вставьте ключ в <a href="#/settings" data-ai="settings">Настройках</a>, в карточке «Нейросеть».</p>' : ''}
<div class="ai-sug">${sug.map((s) => `<button type="button" data-ai="ask">${esc(s)}</button>`).join('')}</div></div>`;
    return;
  }
  list.innerHTML = msgs.map((m, i) => m.role === 'user'
    ? `<div class="ai-m me">${esc(m.content).replace(/\n/g, '<br>')}</div>`
    : `<div class="ai-m bot${m.err ? ' err' : ''}">${m.err ? esc(m.content) : md(m.content)}${m.err ? '' : `<button type="button" class="ai-copy" data-ai="copy" data-i="${i}" title="Скопировать">${ICON_COPY}</button>`}</div>`).join('')
    + (busy ? '<div class="ai-m bot typing" aria-label="Пишет"><i></i><i></i><i></i></div>' : '');
  list.scrollTop = list.scrollHeight;
}

async function send(text) {
  text = String(text || '').trim();
  if (!text || busy) return;
  msgs.push({ role: 'user', content: text });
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
        view: viewName(),
      },
    });
    if (r.ok) msgs.push({ role: 'assistant', content: r.text || '(пустой ответ)' });
    else msgs.push({ role: 'assistant', content: r.message || 'Не получилось', err: true });
  } catch (e) {
    msgs.push({ role: 'assistant', content: e.message, err: true });
  }
  busy = false;
  keep();
  sendBtn.disabled = false;
  renderList();
  input.focus();
}

function fit() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 140) + 'px';
}

function toggle(open = !root.classList.contains('open')) {
  root.classList.toggle('open', open);
  root.querySelector('.ai-fab').setAttribute('aria-expanded', String(open));
  clearInterval(tick);
  if (open) {
    renderCtx();
    renderList();
    // открытое заведение меняется без событий: проверяем раз в секунду, пока чат открыт
    tick = setInterval(() => {
      if ((ctxEl.dataset.lead || '') !== (openLeadId() || '')) { renderCtx(); if (!msgs.length) renderList(); }
    }, 1000);
    setTimeout(() => input.focus(), 60);
  }
}

export function initAssistant() {
  if (root) return;
  root = document.createElement('div');
  root.className = 'ai-chat';
  root.innerHTML = `<section class="ai-panel" role="dialog" aria-label="Помощник">
<header class="ai-head"><div><div class="ai-t">Помощник</div><div class="ai-ctx" id="ai-ctx"></div></div>
<button type="button" class="ai-ib" data-ai="clear" title="Очистить переписку">${ICON_TRASH}</button>
<button type="button" class="ai-ib" data-ai="close" title="Свернуть">${ICON_X}</button></header>
<div class="ai-list" id="ai-list"></div>
<form class="ai-form" id="ai-form"><textarea id="ai-in" rows="1" placeholder="Спросите про заведение или базу…" aria-label="Вопрос помощнику"></textarea>
<button type="submit" class="ai-send" id="ai-send" title="Отправить (Enter)">${ICON_SEND}</button></form>
</section>
<button type="button" class="ai-fab" data-ai="toggle" aria-expanded="false" title="Помощник: спросить нейросеть про базу и заведение">${ICON_CHAT}</button>`;
  document.body.appendChild(root);
  list = root.querySelector('#ai-list');
  input = root.querySelector('#ai-in');
  ctxEl = root.querySelector('#ai-ctx');
  sendBtn = root.querySelector('#ai-send');

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ai]');
    if (!b) return;
    const act = b.dataset.ai;
    if (act === 'toggle') toggle();
    else if (act === 'close') toggle(false);
    else if (act === 'settings') toggle(false);
    else if (act === 'ask') send(b.textContent);
    else if (act === 'clear') { if (busy) return; msgs = []; keep(); renderList(); input.focus(); }
    else if (act === 'copy') {
      const m = msgs[Number(b.dataset.i)];
      if (m) copyText(m.content);
    }
  });
  root.querySelector('#ai-form').addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
    if (e.key === 'Escape') { e.stopPropagation(); toggle(false); }
  });
  on('settings', () => root.classList.contains('open') && !msgs.length && renderList());
}
