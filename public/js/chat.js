// Переписка с клиентом во вкладке «Сообщение»: вся история, новые сообщения сами появляются, пока карточка открыта,
// поле ввода и текст от нейросети. Сервер: /api/outreach/chat (lib/outreach.js, lib/chat-log.js).
// Без кнопки «Отправить» клиенту ничего не уходит.
import { esc, icon, api, toast, copyText } from './util.js';
import { state, upsert, on } from './state.js';
import { ost, refreshOutreach } from './outreach.js';
import { chatPlace, chatPlaces } from './client-file.js';

const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const EVERY = 4000, IDLE = 3 * 60000;
const chats = new Map(); // `id|ch` → { items, full, at, state, note, first }
const picked = new Map(); // id → мессенджер, который человек выбрал сам
const edits = new Map(); // id → { text, mine, prev, hint, note, warn, check }: поле ввода живёт, пока сообщение не ушло
const busy = new Map(); // id → 'send' | 'ai' | 'older'
const scroll = new Map(); // id → на сколько отлистали вверх от последнего сообщения
const $ = (s) => document.querySelector(s);

const placeOf = (l) => { const p = picked.get(l.id); return p && chatPlaces(l).includes(p) ? p : chatPlace(l); };
const chatOf = (l) => chats.get(l.id + '|' + placeOf(l));
// набранное человеком живёт до отправки, а текст нейросети — до следующего сообщения клиента
const editOf = (l) => { const e = edits.get(l.id); return !e ? {} : e.mine || e.text === undefined || e.replyAt === (l.reply?.at || 0) ? e : { hint: e.hint }; };
const setEdit = (l, p) => edits.set(l.id, { ...editOf(l), ...p, replyAt: l.reply?.at || 0 });
/** Подставить готовый текст в пустое поле. Набранное человеком не трогаем */
export const offerText = (l, text) => { if (!editOf(l).mine) setEdit(l, { text, mine: false }); };
/** Клиент ждёт ответа на своё последнее сообщение */
export const waitsAnswer = (l) => !!l?.reply?.text && (l.duty?.answeredAt || 0) < l.reply.at;
const draftOf = (l) => (waitsAnswer(l) && l.replyDraft?.replyAt === l.reply.at ? l.replyDraft : null);
const drafting = (l) => (ost?.drafting || []).includes(l.id);
const textOf = (l) => editOf(l).text ?? draftOf(l)?.text ?? '';
const logged = (ch) => !!ost?.settings?.logged?.[ch];
const hasAi = () => !!state.settings.has?.ai;

// ───────── вид ─────────
const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const hm = (x) => (x.at ? new Date(x.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : x.clock || '');
const markOf = (x) => (x.side !== 'out' ? '' : x.state === 'lost' ? '<i class="bad">не доставлено</i>' : x.state === 'wait' ? '<i>отправляется</i>' : x.state === 'sent' ? '<i>ещё не доставлено</i>' : x.read ? '<i>прочитано</i>' : '');
const itemsOf = (l) => {
  const c = chatOf(l);
  if (c?.items?.length) return c.items;
  const ch = placeOf(l);
  if (l.chat?.ch === ch && l.chat.items?.length) return l.chat.items;
  return l.reply?.text && l.reply.ch === ch ? [{ side: 'in', text: l.reply.text, at: l.reply.at }] : [];
};
function logHtml(l) {
  const c = chatOf(l), items = itemsOf(l), older = busy.get(l.id) === 'older';
  if (!items.length) return `<p class="muted small ch-none">${c?.state === 'load' || !c ? 'Открываю переписку…' : 'Сообщений пока не видно.'}</p>`;
  let last = '';
  const rows = items.map((x, i) => {
    const d = x.at ? day(x.at) : '', head = d && d !== last ? `<li class="ch-day">${d}</li>` : '';
    if (d) last = d;
    const next = items[i + 1]?.side === x.side ? '' : ' end';
    return `${head}<li class="${x.side === 'out' ? 'out' : 'in'}${next}"><span class="sr">${x.side === 'out' ? 'Вы' : 'Клиент'}: </span><span>${esc(x.text)}</span><small>${hm(x)}${markOf(x) ? ' ' + markOf(x) : ''}</small></li>`;
  }).join('');
  const more = c && !c.full && c.at && logged(placeOf(l)) ? `<button class="btn sm ghost ch-more" data-act="ch-older" ${older ? 'disabled' : ''}>${older ? 'Листаю переписку вверх…' : 'Загрузить более ранние'}</button>` : '';
  return `${more}<ol>${rows}</ol>`;
}
function stateHtml(l) {
  const ch = placeOf(l), c = chatOf(l), n = NAMES[ch];
  if (!logged(ch)) return `<span class="warn">Нет входа в ${n}: переписка не обновляется. <a href="#/settings" data-act="close">Войти в Настройках</a></span>`;
  const st = c?.state || 'load';
  const text = {
    load: `Читаю переписку в ${n}…`, ok: 'Обновляется сама', wait: 'Обновляется сама', pause: 'Обновление на паузе',
    busy: 'Программа сейчас пишет другим, обновлю сразу после', none: `Чат в ${n} не нашёлся`, channel: 'Это канал заведения, а не личный Telegram', error: `Не получилось прочитать ${n}${c?.note ? `: ${c.note}` : ''}`,
  }[st];
  return `<i class="ch-dot ${st === 'ok' || st === 'wait' ? 'on' : st === 'error' || st === 'none' || st === 'channel' ? 'bad' : ''}"></i><span>${esc(text)}</span>`;
}
// подсказки под полем: ошибка черновика, на что посмотреть, вариант нейросети, который ещё не в поле
function sideHtml(l) {
  const e = editOf(l), d = draftOf(l), cur = textOf(l).trim();
  if (busy.get(l.id) === 'ai') return '<p class="muted small">Нейросеть читает переписку и пишет текст…</p>';
  const fromDraft = d?.text && cur === d.text.trim();
  const notes = [...(e.warn || (fromDraft ? d.warn || [] : [])), e.note ?? (fromDraft || (d && !d.text) ? d.note : '')].filter(Boolean);
  const out = [];
  if (e.check) out.push(`<div class="notice">${icon('info')}<div>${esc(e.check)}<div class="row"><button class="btn sm" data-act="ch-anyway">Отправить всё равно</button></div></div></div>`);
  if (notes.length) out.push(`<div class="notice">${icon('info')}<div>${notes.map((x) => `<div>${esc(x)}</div>`).join('')}</div></div>`);
  if (d?.text && !fromDraft && (e.mine || !cur)) out.push(`<div class="ch-var"><b class="small">Готовый ответ от нейросети</b><p>${esc(d.text)}</p><button class="btn sm" data-act="ch-take">Подставить</button></div>`);
  if (e.prev) out.push('<div><button class="btn sm ghost" data-act="ch-back">Вернуть прежний текст</button></div>');
  if (!cur && drafting(l)) out.push('<p class="muted small">Нейросеть пишет черновик ответа, он появится в поле.</p>');
  else if (d?.error && !cur) out.push(`<p class="small bad">Черновик не получился: ${esc(d.error)}</p>`);
  return out.join('');
}
function toolsHtml(l) {
  const b = busy.get(l.id), off = b === 'ai' || b === 'send' ? 'disabled' : '';
  const ch = placeOf(l), can = logged(ch) && !l.blocked;
  const ai = hasAi()
    ? `<button class="btn" data-act="ch-ai" ${off} title="Нейросеть прочитает переписку и подставит текст в поле. Сама ничего не отправит">${icon('pen', 16)}${b === 'ai' ? 'Пишу…' : 'Написать нейросетью'}</button>`
    : '<span class="muted small">Подключите нейросеть в Настройках, и она будет предлагать ответы.</span>';
  return `<div class="row">${can ? `<button class="btn pri" data-act="ch-send" ${off} title="Отправить клиенту в ${NAMES[ch]}, Ctrl+Enter">${icon('send', 16)}${b === 'send' ? 'Отправляю…' : 'Отправить'}</button>` : `<button class="btn" data-act="ch-copy">${icon('copy', 16)}Копировать</button>`}${ai}${waitsAnswer(l) ? `<button class="btn ghost" data-act="ch-done" ${off} title="Вы ответили с телефона или решили не отвечать">${icon('check', 16)}Уже ответил</button>` : ''}</div>`;
}
const HINTS = [['Короче', 'ответь как можно короче'], ['Про цену', 'назови подходящую цену из прайса и что в неё входит'], ['Показать демо', 'предложи посмотреть демо и дай ссылку, если она есть'], ['Созвониться', 'предложи созвониться и спроси, когда удобно']];

export function chatBlock(l) {
  const places = chatPlaces(l);
  if (!places.length) return '';
  const ch = placeOf(l), b = busy.get(l.id);
  return `<div class="sect ch"><div class="sect-h"><h3>Переписка</h3>${places.length > 1 ? `<div class="seg">${places.map((p) => `<button data-act="ch-place" data-v="${p}" class="${p === ch ? 'on' : ''}">${NAMES[p]}</button>`).join('')}</div>` : `<span class="muted small">${NAMES[ch]}</span>`}<div class="ch-state small muted grow" id="ch-state" role="status">${stateHtml(l)}</div><button class="ibtn" data-act="ch-sync" aria-label="Обновить переписку" title="Обновить сейчас">${icon('refresh', 14)}</button></div>
<div class="ch-log" id="ch-log" data-key="${esc(l.id + '|' + ch)}" tabindex="0" role="log" aria-label="Переписка с клиентом">${logHtml(l)}</div>
${l.blocked ? '' : `<textarea class="txt ch-in" id="ch-text" data-chat="text" data-id="${esc(l.id)}" rows="2" aria-label="Сообщение клиенту" placeholder="Сообщение клиенту" ${b === 'ai' || b === 'send' ? 'readonly' : ''}>${esc(textOf(l))}</textarea>
<div id="ch-side">${sideHtml(l)}</div>
<div id="ch-tools">${toolsHtml(l)}</div>
${hasAi() ? `<div class="ch-hint"><input class="inp" data-chat="hint" data-id="${esc(l.id)}" id="ch-hint" aria-label="Что учесть нейросети" placeholder="Что учесть нейросети, например: сделаем за 5 дней" value="${esc(editOf(l).hint || '')}"><button class="chip" data-act="ch-fix" title="Поправить то, что вы набрали: ошибки и тон, смысл останется">Поправить мой текст</button>${HINTS.map(([n], i) => `<button class="chip" data-act="ch-hint" data-v="${i}">${n}</button>`).join('')}</div>` : ''}`}</div>`;
}

// ───────── обновление на месте: набранный текст и курсор не трогаем ─────────
const put = (el, html) => { if (el && el._html !== html) { el.innerHTML = html; el._html = html; } };
const shown = () => { const k = $('#drawer.on #ch-log')?.dataset.key; if (!k) return null; const i = k.lastIndexOf('|'); return { id: k.slice(0, i), ch: k.slice(i + 1), key: k }; };
function fit(ta) { if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(260, ta.scrollHeight + 4) + 'px'; } }
function paint(id) {
  const s = shown(), l = state.leads.get(id), log = $('#ch-log');
  if (!l || s?.id !== id || s.ch !== placeOf(l)) return;
  const up = log.scrollHeight - log.scrollTop - log.clientHeight;
  put(log, logHtml(l));
  // стоял внизу — остаёмся внизу; листал старое — не дёргаем
  log.scrollTop = log.scrollHeight - log.clientHeight - (up < 40 ? 0 : up);
  put($('#ch-state'), stateHtml(l)); put($('#ch-side'), sideHtml(l)); put($('#ch-tools'), toolsHtml(l));
  const ta = $('#ch-text'), b = busy.get(id);
  if (!ta) return; // чёрный список: переписка видна, поля ввода нет
  ta.readOnly = b === 'ai' || b === 'send';
  if (ta.value !== textOf(l)) { ta.value = textOf(l); fit(ta); }
}
/** Вызвать после каждой перерисовки карточки */
export function chatShown(l) {
  const log = $('#ch-log');
  if (!log) return;
  log.scrollTop = log.scrollHeight - log.clientHeight - (scroll.get(l.id) || 0);
  log.addEventListener('scroll', () => { const up = log.scrollHeight - log.scrollTop - log.clientHeight; scroll.set(l.id, up < 40 ? 0 : up); }, { passive: true });
  fit($('#ch-text'));
  watch(log.dataset.key);
}
on('lead', (l) => paint(l.id));

document.addEventListener('input', (e) => {
  const f = e.target.dataset?.chat, l = f && state.leads.get(e.target.dataset.id);
  if (!l) return;
  if (f === 'hint') return setEdit(l, { hint: e.target.value });
  setEdit(l, { text: e.target.value, mine: true, prev: '', note: '', warn: null, check: '' });
  fit(e.target);
  put($('#ch-side'), sideHtml(l));
});
document.addEventListener('keydown', (e) => {
  const l = e.target.dataset?.chat && state.leads.get(e.target.dataset.id);
  if (!l || e.key !== 'Enter' || e.isComposing) return;
  if (e.target.dataset.chat === 'hint') { e.preventDefault(); chatAction('ch-ai', l); }
  else if ((e.ctrlKey || e.metaKey) && !e.repeat) { e.preventDefault(); chatAction('ch-send', l); }
});

// ───────── синхронизация ─────────
let alive = Date.now();
for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, () => { alive = Date.now(); }, { passive: true, capture: true });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let loop = null;
function take(id, r) {
  if (!r?.chat) return;
  const key = id + '|' + r.chat.ch, was = chats.get(key);
  // «wait» и «busy» приходят с тем, что уже лежит на диске
  chats.set(key, { ...was, ...r.chat, state: r.state || was?.state || 'load', note: r.note || '' });
  const old = state.leads.get(id);
  if (r.lead && JSON.stringify(old) !== JSON.stringify(r.lead)) upsert(r.lead);
  paint(id);
}
const mark = (id, ch, st) => { const k = id + '|' + ch; chats.set(k, { ...chats.get(k), state: st }); paint(id); };
async function watch(key) {
  if (loop?.key === key) return;
  const my = (loop = { key }), i = key.lastIndexOf('|'), id = key.slice(0, i), ch = key.slice(i + 1);
  // карточка выезжает не мгновенно
  for (let n = 0; n < 20 && loop === my && shown()?.key !== key; n++) await nap(100);
  const on = () => loop === my && shown()?.key === key;
  try {
    take(id, { ...(await api('/api/outreach/chat/get', { body: { id, ch } })), state: 'load' });
  } catch {}
  while (on()) {
    if (document.hidden || Date.now() - alive > IDLE) { if (chats.get(key)?.state !== 'pause') mark(id, ch, 'pause'); await nap(1000); continue; }
    if (!logged(ch)) { await nap(3000); if (on()) paint(id); continue; }
    if (busy.has(id)) { await nap(1000); continue; }
    if (chats.get(key)?.state === 'pause') mark(id, ch, 'ok');
    let r;
    try { r = await api('/api/outreach/chat/sync', { body: { id, ch } }); } catch (e) { r = null; const c = chats.get(key); chats.set(key, { ...c, state: 'error', note: e.message }); paint(id); }
    if (r) take(id, r);
    await nap(!r || ['error', 'none', 'login', 'channel'].includes(r.state) ? 30000 : EVERY);
  }
  if (loop === my) loop = null;
}

// ───────── кнопки ─────────
/** true, если кнопка наша */
export async function chatAction(act, l, v) {
  if (!act.startsWith('ch-')) return false;
  const id = l.id, ch = placeOf(l), text = ($('#ch-text')?.value ?? textOf(l)).trim(), e = editOf(l);
  if (act === 'ch-place') { picked.set(id, v); scroll.delete(id); upsert({ ...l }); return true; }
  if (act === 'ch-copy') { if (text) await copyText(text); else toast('Поле пустое', 'err'); return true; }
  if (act === 'ch-back') { setEdit(l, { text: e.prev, mine: true, prev: '', note: '', warn: null }); paint(id); return true; }
  if (act === 'ch-take') { const d = draftOf(l); if (d?.text) { setEdit(l, { text: d.text, mine: false, prev: text && text !== d.text ? text : '', note: undefined, warn: null }); paint(id); } return true; }
  // готовое пожелание действует один раз, вместе с тем, что вписано в поле
  const wish = [editOf(l).hint, act === 'ch-hint' ? HINTS[+v][1] : ''].filter(Boolean).join('. ');
  if (act === 'ch-hint') act = 'ch-ai';
  if (busy.has(id)) return true;
  if (act === 'ch-sync' || act === 'ch-older') {
    const older = act === 'ch-older';
    if (!logged(ch)) { toast(`Сначала войдите в ${NAMES[ch]} в Настройках`, 'err'); return true; }
    busy.set(id, 'older');
    mark(id, ch, 'load');
    try { take(id, await api('/api/outreach/chat/sync', { body: { id, ch, force: true, older } })); } catch (x) { toast(x.message, 'err'); mark(id, ch, 'error'); }
    busy.delete(id); paint(id);
    return true;
  }
  if (act === 'ch-done') {
    try { const r = await api('/api/outreach/reply/done', { body: { id, replyAt: l.reply.at } }); if (!e.mine) edits.delete(id); toast('Отмечено: вы ответили'); upsert(r.lead); paint(id); } catch (x) { toast(x.message, 'err'); }
    return true;
  }
  if (act === 'ch-ai' || act === 'ch-fix') {
    const fix = act === 'ch-fix';
    if (fix && !text) { toast('Сначала наберите свой текст', 'err'); return true; }
    if (!hasAi()) { toast('Сначала подключите нейросеть в Настройках', 'err'); return true; }
    busy.set(id, 'ai'); paint(id);
    try {
      const r = await api('/api/outreach/chat/suggest', { body: { id, ch, hint: wish, ...(fix ? { own: text } : text && !e.mine ? { previous: text } : {}) } });
      // прежний текст не теряем: его можно вернуть одной кнопкой
      if (r.text) setEdit(l, { text: r.text, mine: false, prev: text || '', note: r.note, warn: r.warn, check: '' });
      else { setEdit(l, { note: r.note || 'Нейросеть считает, что отвечать не нужно.', warn: [] }); }
    } catch (x) { toast(x.message, 'err'); }
    busy.delete(id); paint(id);
    return true;
  }
  if (act === 'ch-send' || act === 'ch-anyway') {
    if (!text) { toast('Напишите текст сообщения', 'err'); return true; }
    if (!logged(ch)) { toast(`Сначала войдите в ${NAMES[ch]} в Настройках`, 'err'); return true; }
    setEdit(l, { text, check: '' });
    busy.set(id, 'send'); paint(id);
    try {
      const r = await api('/api/outreach/chat/send', { body: { id, ch, text, last: itemsOf(l).findLast((x) => x.side === 'in')?.text || '', skipCheck: act === 'ch-anyway' } });
      edits.delete(id); scroll.delete(id);
      toast(`Отправлено в ${NAMES[ch]}`);
      busy.delete(id);
      take(id, { ...r, state: 'ok' });
      const log = $('#ch-log'); if (log && shown()?.id === id) log.scrollTop = log.scrollHeight;
    } catch (x) {
      // текст остаётся в поле
      if (x.data?.check) setEdit(l, { check: x.message }); else toast(x.message, 'err');
      busy.delete(id);
      take(id, x.data);
      refreshOutreach();
    }
    paint(id);
    return true;
  }
  return true;
}
