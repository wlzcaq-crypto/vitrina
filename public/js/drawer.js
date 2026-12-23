import { $, $$, esc, link, icon, api, toast, copyText, plural, hostOf, fmtPhone, verificationFields, readVerification, BOOKING_LABELS } from './util.js';
import { state, patch, upsert, remove, on, emit, enrichLead, CHANNELS } from './state.js';
import { expireLine } from './demo-expire.js';
import { supportInfo } from './deal-math.js';
export { supportInfo };
import { verifiedDemoUrl } from './public-demo-link.js';
import { meter, siteBadge, channelHref, channelValue, phoneButtons } from './cards.js';
import { toast as toast2 } from './util.js';
import { OBJECTIONS, objectionText } from './objections.js';
import { vulnsOf, vulnsText } from './vulns.js';
import { variantsFor, normVariant, VARIANT_LABEL } from './pitch.js';
import { mobileBlock } from './sitecheck.js';
import { orderBlock, clientBlock, careBlock, orderAction, orderChange, changeDeal } from './order.js';
import { msgrBlock, srcTag, autoSendButton, sendCheckNote, drawerAction } from './outreach.js';
import { chatBlock, chatShown, chatAction } from './chat.js';
import { sendBlock, sendAction } from './send-file.js';
import { tgIsChannel, tgPerson } from './client-file.js';
import { hotOf } from './today-rules.js';
import { bestTimes, timeLine } from './best-time.js';
import { ownerOf } from './owner.js';

let objSel = ''; // выбранное возражение во вкладке «Сообщение»

// Конструктор грузим по требованию: если генератор сайтов сломан, воронка всё равно работает
export async function openBuilder(leadId) {
  try {
    const m = await import('./builder.js');
    return m.openBuilder(leadId);
  } catch (e) {
    console.error(e);
    toast2('Конструктор сайта не загрузился: ' + e.message, 'err');
  }
}
import { confirmModal } from './modals.js';
import { occasionOf } from './scout-rules.js';
import { occasionLine } from './scout.js';
import { flyerOut } from './raid-rules.js';

let tabAnim = false;
let id = null, tab = 'overview', variant = 'demo', msg = {}, busy2 = false;
let busy3 = ''; // что сейчас готовится: 'audit' | 'shot' | 'doc' | 'publish'
const packing = new Set(); // чьи карточки сейчас выгружаются
const DAY = 864e5;
const fmtDate = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ₽`;
// когда пора писать ещё раз: «сегодня», «через 2 дня», «просрочено на 1 день»
export function dueText(t) {
  const d = Math.round((t - Date.now()) / DAY);
  if (d > 0) return `через ${d} ${plural(d, 'день', 'дня', 'дней')}, ${fmtDate(t)}`;
  if (d === 0) return 'сегодня';
  return `пора, ${-d} ${plural(-d, 'день', 'дня', 'дней')} назад`;
}

let drawerReturn = null;
const focusInside = (node) => node?.focus?.({preventScroll:true});
export function openDrawer(leadId, t = 'overview', trigger = document.activeElement) {
  const opening = !id;
  if (opening) drawerReturn = trigger;
  id = leadId;
  tab = t;
  // кому пора напомнить, сразу открываем напоминание
  const l0 = state.leads.get(leadId);
  if (t === 'msg' && ((l0?.followupAt && l0.followupAt <= Date.now()) || hotOf(l0))) variant = 'followup';
  else if (variant === 'followup' && !(l0?.touches || []).length) variant = 'demo';
  else if (variant !== 'followup') variant = normVariant(variant);
  // повод с карт (свежая жалоба, недавно открылись): сразу сообщение, которое начинается с него
  if (variant !== 'followup' && occasionOf(l0)) variant = 'mix';
  const root = $('#drawer-root');
  if (!root.firstElementChild) {
    root.innerHTML = '<div class="scrim" id="dr-scrim"></div><aside class="drawer" id="drawer" role="dialog" aria-modal="true" tabindex="-1" aria-label="Карточка заведения"></aside>';
    $('#dr-scrim').addEventListener('click', closeDrawer);
    $('#drawer').addEventListener('click', onClick);
    $('#drawer').addEventListener('change', onChange);
    $('#drawer').addEventListener('focusout', onBlur);
  }
  const panel = $('#drawer');
  panel.inert = false;
  render();
  if (!id) return;
  if (opening) $('#app').inert = true;
  requestAnimationFrame(() => {
    if (id !== leadId || panel.inert) return;
    $('#dr-scrim').classList.add('on');
    panel.classList.add('on');
    document.body.classList.add('drawer-on');
    if (opening) focusInside(panel.querySelector('[data-act="close"]'));
  });
  if (tab === 'msg') loadMessage(false);
  if (l0 && (l0.seenOpen === false || l0.seenInquiry === false)) {
    api('/api/hub/seen', { body: { id: leadId } }).catch(() => {});
    l0.seenOpen = true;
    l0.seenInquiry = true;
  }
}
export function closeDrawer() {
  const panel = $('#drawer');
  if (!panel || !id) return;
  const previous = drawerReturn, oldId = id;
  drawerReturn = null;
  id = null;
  $('#dr-scrim')?.classList.remove('on');
  panel.classList.remove('on');
  document.body.classList.remove('drawer-on');
  $('#app').inert = false;
  panel.inert = true;
  const fallback = () => document.querySelector('[data-act="open-detail"][data-id="'+CSS.escape(oldId)+'"],.mini[data-id="'+CSS.escape(oldId)+'"]');
  const target = previous?.isConnected && previous !== document.body && previous.tabIndex >= 0 ? previous : fallback();
  if (target && !target.closest('[inert]')) focusInside(target);
}
document.addEventListener('keydown', (e) => {
  if (!id || $('#modal-root').firstElementChild || $('#builder-root .builder.on') || e.target.closest?.('.ai-chat.open')) return;
  if (e.key === 'Escape') { e.preventDefault(); closeDrawer(); return; }
  if (e.key !== 'Tab') return;
  const panel = $('#drawer');
  const items = [...panel.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(el =>
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert],[hidden]') && el.getClientRects().length);
  const first = items[0], last = items.at(-1), active = document.activeElement;
  if (!first || !panel.contains(active) || (e.shiftKey ? active === first : active === last)) {
    e.preventDefault(); focusInside((e.shiftKey ? last : first) || panel);
  }
}, true);
on('lead', (l) => id === l.id && tab !== 'contacts' && document.activeElement?.tagName !== 'TEXTAREA' && render());

export const invalidateMessage = (leadId) => { msg[leadId] = null; };
// какое заведение сейчас открыто (для чата-помощника)
export const openLeadId = () => id;
export const openTab = () => (id ? tab : '');
// текст сообщения сейчас (что видит хозяин во вкладке «Сообщение»)
export const draftText = () => (id && tab === 'msg' ? ($('#msg-text')?.value || msg[id]?.text || '') : '');
// помощник вставляет готовый текст в поле сообщения: открываем вкладку, если нужно, ничего не отправляем
export function setMessageText(text) {
  if (!id) return false;
  msg[id] = { text: String(text || ''), ai: true, loading: false };
  if (tab !== 'msg') { tabAnim = true; tab = 'msg'; }
  render();
  const ta = $('#msg-text');
  if (ta) { fitText(ta); ta.focus(); }
  return true;
}
const lead = () => state.leads.get(id);
const demoUrl = (l) => (l.demo?.slug ? `/demo/${l.demo.slug}/` : '');

function render() {
  const l = lead();
  if (!l) return closeDrawer();
  const d = $('#drawer');
  const keepScroll = $('.dr-b', d)?.scrollTop || 0;
  const typed = keepTyped(d, `${id}:${tab}`);
  d.innerHTML = `
<div class="dr-h"><div class="top"><h2>${esc(l.name)}</h2>${meter(l.potential)}<button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x', 18)}</button></div>
<div class="lead-meta"><span>${esc((l.rubrics || [])[0] || state.kinds[l.kind] || '')}</span>${l.rating ? `<span class="r">${icon('star', 12)}<span class="mono">${String(l.rating).replace('.', ',')}</span></span><span class="mono">${l.reviews} ${plural(l.reviews, 'отзыв', 'отзыва', 'отзывов')}</span>` : ''}${l.city ? `<span>${esc(l.city)}</span>` : ''}</div></div>
<div class="dr-tabs ${tabAnim ? 'anim' : ''}" role="tablist">${[['overview', 'Обзор'], ['contacts', 'Контакты'], ['msg', 'Сообщение'], ['call', 'Звонок'], ['deal', 'Сделка']].map(([k, n]) => `<button data-act="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}${k === 'msg' && l.followupAt && l.followupAt <= Date.now() ? '<i class="tab-dot" title="Пора напомнить"></i>' : ''}</button>`).join('')}</div>
<div class="dr-b ${tabAnim ? 'tab-in' : ''}">${tab === 'overview' ? overview(l) : tab === 'contacts' ? contacts(l) : tab === 'deal' ? deal(l) : tab === 'call' ? callTab(l) : message(l)}</div>
<div class="dr-f">${footer(l)}</div>`;
  d.querySelectorAll('.msg-ta, .obj-ta').forEach(fitText);
  typed();
  $('.dr-b', d).scrollTop = tabAnim ? 0 : keepScroll;
  tabAnim = false;
  if (tab === 'msg') chatShown(l);
  if (tab === 'overview' && !insights.has(insKey(l))) loadInsights(l);
  if (tab === 'call' && !calls.has(callKey(l))) loadCall(l);
}

// Вкладка «Сделка» перерисовывается после каждой отметки: то, что уже набрано в полях, и курсор остаются на месте
let renderedAs = '';
function keepTyped(d, key) {
  const same = renderedAs === key && tab === 'deal';
  renderedAs = key;
  if (!same) return () => {};
  const vals = $$('.dr-b input[id]', d).filter((x) => x.value !== x.defaultValue).map((x) => [x.id, x.value]);
  const a = document.activeElement;
  const focus = a?.id && a.matches('input') && d.contains(a) ? a.id : '';
  return () => {
    for (const [k, v] of vals) { const x = document.getElementById(k); if (x) x.value = v; }
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  };
}

// Поле с текстом растёт под сообщение: абзацы видно целиком, без прокрутки внутри
function fitText(ta) {
  if (!ta || ta.disabled) return;
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight + 4, 900) + 'px';
}
document.addEventListener('input', (e) => e.target.matches?.('.drawer .msg-ta, .drawer .obj-ta') && fitText(e.target));

// ───────── скрипт звонка (lib/callscript.js): собирается на сервере под это заведение ─────────
const calls = new Map();
const callKey = (l) => [l.id, l.site?.checkedAt || 0, l.mobileAt || l.site?.mobileAt || 0, l.demo?.slug || '', l.demo?.publishedUrl || '', (l.goods || []).length, l.reviewsReadAt || 0, l.contacts?.whatsapp || '', state.settings.senderName || ''].join(':');
async function loadCall(l) {
  const k = callKey(l), lid = l.id;
  calls.set(k, null);
  try {
    calls.set(k, await api(`/api/leads/${lid}/call`));
  } catch (e) {
    calls.set(k, { error: e.message || 'Не получилось собрать скрипт' });
  }
  if (id === lid && tab === 'call') render();
}
function callTab(l) {
  const c = calls.get(callKey(l));
  if (!c) return '<div class="sect"><p class="muted small">Собираю скрипт под это заведение…</p></div>';
  if (c.error) return `<div class="sect"><p class="bad small">${esc(c.error)}</p><div><button class="btn sm" data-act="call-reload">${icon('refresh', 14)}Ещё раз</button></div></div>`;
  const fact = (f) => `<dt>${esc(f.k)}</dt><dd>${f.items ? `<ul class="issues">${f.items.map((x) => `<li class="${x.kind ? 'k-' + x.kind : ''}"><span>${esc(x.t)}</span></li>`).join('')}</ul>` : f.tel ? `<a href="tel:+${esc(String(f.tel).replace(/\D/g, ''))}">${esc(f.v)}</a>` : /^https?:/.test(f.v) ? `<a href="${esc(f.v)}" target="_blank" rel="noopener">${esc(f.v)}</a>` : esc(f.v)}</dd>`;
  return `
<div class="sect"><div class="call-goal">${icon('phone', 16)}<div><b>Цель звонка</b><p>${esc(c.goal)}</p></div></div>
<div class="row"><button class="btn sm" data-act="call-copy">${icon('copy', 14)}Копировать скрипт</button><button class="btn sm ghost" data-act="call-reload" title="Собрать заново, например после проверки сайта">${icon('refresh', 14)}Обновить</button></div></div>
<div class="sect"><h3>Перед звонком</h3><dl class="kv">${c.facts.map(fact).join('')}</dl></div>
${c.sections.map((x, i) => `<div class="sect call-s"><div class="call-h"><span class="call-n mono">${i + 1}</span><h3>${esc(x.title)}</h3></div>
<div class="call-say">${x.say.map((t) => `<p>${esc(t)}</p>`).join('')}</div>${x.tips.map((t) => `<p class="call-tip">${icon('info', 14)}<span>${esc(t)}</span></p>`).join('')}</div>`).join('')}
<div class="sect"><h3>Если возражают</h3><div class="call-obj">${c.objections.map((o) => `<details><summary>«${esc(o.q)}»</summary><p>${esc(o.a)}</p></details>`).join('')}</div></div>`;
}

// Слабые места из отзывов и конкуренты рядом: оба попадают в текст сообщения
const insights = new Map();
const insKey = (l) => `${l.id}:${l.reviewsReadAt || 0}`;
async function loadInsights(l) {
  const k = insKey(l), lid = l.id;
  insights.set(k, null);
  try {
    insights.set(k, await api(`/api/leads/${lid}/insights`));
  } catch {
    insights.set(k, { weak: [], rivals: [] });
  }
  if (id === lid && tab === 'overview') {
    const box = $('#dr-ins');
    if (box) box.outerHTML = insightsBlock(lead());
  }
}
function insightsBlock(l) {
  const ins = insights.get(insKey(l));
  if (!ins) return '<div id="dr-ins" class="muted small">Смотрю…</div>';
  const weak = ins.weak || [];
  const rv = ins.rivals || [];
  const km = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} м` : `${(m / 1000).toFixed(1).replace('.', ',')} км`);
  const w = weak.length
    ? `<ul class="ins">${weak.slice(0, 3).map((x) => `<li><b>${esc(x.label)}</b>${x.count > 1 ? ` <span class="muted mono">×${x.count}</span>` : ''}<small class="muted">«${esc(x.quote)}»</small></li>`).join('')}</ul>`
    : `<p class="muted small">${ins.reviewsReadAt ? `Прочитал ${ins.reviewsRead} отзывов: жалоб, которые решает сайт, нет.` : l.source === 'yandex' ? 'Отзывы ещё не читали. Нажмите «Найти контакты» или соберите демо: программа прочитает их сама.' : 'Отзывы читаются для заведений с Яндекс Карт.'}</p>`;
  const r = rv.length
    ? `<ul class="ins">${rv.map((x) => `<li><b>${esc(x.name)}</b> <span class="muted mono">${km(x.dist)}</span><small class="muted">${esc(x.site)}${x.rating ? ' · ' + String(x.rating).replace('.', ',') : ''}</small></li>`).join('')}</ul>`
    : `<p class="muted small">${l.point ? 'Рядом пока не видно заведений этой ниши с сайтом. Список пополняется с каждым поиском.' : 'У заведения нет координат.'}</p>`;
  return `<div id="dr-ins" class="ins-grid"><div><span class="ins-h">Слабые места из отзывов</span>${w}</div><div><span class="ins-h">Конкуренты рядом с сайтом</span>${r}</div></div>`;
}

function statusSelect(l) {
  return `<select class="sel" data-act="status" aria-label="Статус заведения" style="width:164px;height:32px">${state.statuses.map((s) => `<option value="${s.id}" ${l.status === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`;
}

function footer(l) {
  return `${statusSelect(l)}<span class="grow"></span>
<button class="btn ghost${l.pinned ? ' on' : ''}" data-act="pin" aria-pressed="${l.pinned ? 'true' : 'false'}" title="${l.pinned ? 'Открепить' : 'Закрепить сверху списка'}">${icon('tack')}</button>
<button class="btn ghost" data-act="block" title="${l.blocked ? 'Уже в чёрном списке: не пишем и не показываем в поиске' : 'В чёрный список: больше не писать и не показывать в поиске'}" ${l.blocked ? 'disabled' : ''}>${icon('ban')}</button>
<button class="btn ghost danger" data-act="del" title="Удалить из базы">${icon('trash')}</button>
${l.status === 'new' ? `<button class="btn" data-act="to-work">В работу</button>` : ''}
${['work', 'demo'].includes(l.status) ? `<button class="btn" data-act="mark-sent">${icon('send')}Отправлено</button>` : ''}
<button class="btn pri" data-act="demo">${icon('play')}${l.demo?.slug ? 'Открыть демо' : 'Сделать демо'}</button>`;
}

const SRC = { yandex: 'Яндекс Карты', '2gis-web': '2ГИС (сайт)', '2gis': '2ГИС API', demo: 'Демо-данные (вымышленное заведение)', manual: 'Добавлено вручную', import: 'Импорт' };

function overview(l) {
  const c = l.contacts || {};
  const s = l.site;
  const pp = l.potentialParts || {};
  const busy = state.enriching.has(l.id);
  const reasons = {
    nothing: 'В карточке на картах нет ни сайта, ни соцсетей, ни телефона. Клиенты находят заведение только на картах.',
    phone: 'Есть только телефон. Сайт нужен, чтобы показывать цены и принимать записи без звонков.',
    socials: 'Клиенты пишут через соцсети. Сайт даст поиск в Яндексе и запись без переписки.',
    site_bad: 'Сайт есть, но слабый. Новый можно показать как улучшение.',
    site_dead: 'Сайт указан в карточке, но не открывается. Хороший повод написать.',
    site_ok: 'С сайтом всё в порядке, как клиент слабый.',
    site_unchecked: 'Сайт указан, но ещё не проверен. Нажмите «Проверить сайт».',
    unknown: 'Источник не отдал контакты. Нажмите «Найти контакты»: программа откроет карточку на картах и сайт заведения.',
  }[l.presence];
  const ch = CHANNELS.map(([k, n, ic]) => {
    const has = k === 'phones' ? c.phones?.length : c[k];
    if (!has) return `<li class="off">${icon(ic, 16)}<span>${n}</span><span class="v">не найдено</span></li>`;
    if (k === 'phones') return `<li>${icon(ic, 16)}<span>${n}</span><div class="v">${phoneButtons(c, 'detail')}</div></li>`;
    const ext = k !== 'email';
    return `<li>${icon(ic, 16)}<span>${n}</span><span class="v"><a href="${esc(channelHref(k, c))}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${esc(channelValue(k, c))}</a>${['telegram', 'whatsapp', 'max', 'vk'].includes(k) ? srcTag(l, k) : ''}</span></li>`;
  }).join('');
  const goods = l.goods || [], photos = l.photos || [];
  const linksMaps = [link(l.links?.yandex) ? `<a class="btn sm" href="${link(l.links.yandex)}" target="_blank" rel="noopener">${icon('pin', 14)}Яндекс Карты</a>` : '', link(l.links?.dgis) ? `<a class="btn sm" href="${link(l.links.dgis)}" target="_blank" rel="noopener">${icon('ext', 14)}2ГИС</a>` : ''].join('');
  return `
<div class="box"><div class="score"><div class="big">${l.potential}</div><div class="grow">${siteBadge(l, { reasons: 0 })}<div class="muted small">Потенциал из 100</div></div></div>
<div class="parts"><span>Нужен сайт <b class="mono">${pp.need ?? '–'}</b><small>из 40</small></span><span>Живой бизнес <b class="mono">${pp.quality ?? '–'}</b><small>из 45</small></span><span>Можно написать <b class="mono">${pp.reach ?? '–'}</b><small>из 15</small></span>${pp.chain ? `<span>Сеть <b class="mono">${pp.chain}</b></span>` : ''}</div>
<p class="sec small">${reasons}</p></div>

<div class="sect"><div class="sect-h"><h3>Контакты</h3><span class="grow"></span><button class="btn sm" data-act="enrich" ${busy ? 'disabled' : ''}>${icon(busy ? 'refresh' : 'search', 14)}${busy ? 'Ищу…' : l.enrichedAt ? 'Поискать ещё раз' : 'Найти контакты'}</button></div>
<ul class="chlist">${ch}${BOOKING_LABELS.map(([k,label]) => `<li><span></span><span>${label}</span><span class="v">${l.availability?.[k] == null ? 'Не удалось проверить' : l.availability[k] ? 'Есть' : 'Нет'}</span></li>`).join('')}</ul>
<p class="muted small">Нажмите на номер, чтобы скопировать его. Результаты проверки записи можно указать на вкладке «Контакты».</p>
${linksMaps ? `<div class="row">${linksMaps}</div>` : ''}</div>
${msgrBlock(l)}

${l.demo?.slug ? '' : `<div class="sect"><div class="sect-h"><h3>PDF-аудит</h3></div><div class="box">${auditBlock(l)}</div></div>`}
${c.website ? `<div class="sect"><div class="sect-h"><h3>Сайт</h3><span class="grow"></span><button class="btn sm" data-act="analyze" ${busy2 ? 'disabled' : ''}>${icon('refresh', 14)}${s ? 'Проверить заново' : 'Проверить сайт'}</button></div>
<div class="box">
<a href="${esc(channelHref('website', c))}" target="_blank" rel="noopener" class="row link">${esc(hostOf(c.website))}${icon('ext', 14)}</a>
${l.webSearch?.site && hostOf(l.webSearch.site) === hostOf(c.website) ? `<p class="muted small">На картах сайт не указан. Нашёлся в Яндексе, ${l.webSearch.by === 'phone' ? 'на нём телефон этого заведения' : 'на нём название и адрес этого заведения'}. Если сайт чужой, сотрите его на вкладке «Контакты».</p>` : ''}
${s ? `<div class="score"><div class="big ${s.status === 'ok' ? 'good' : s.status === 'unknown' ? '' : 'bad'}">${s.status === 'unknown' ? '?' : s.score}</div><div class="muted small">${s.status === 'dead' ? 'Сайт недоступен' : s.status === 'unknown' ? 'Проверить не удалось' : s.status === 'bad' ? 'Плохой сайт: чем больше число, тем хуже' : 'Сайт в порядке'}${s.timeMs ? ` · ответ ${(s.timeMs / 1000).toFixed(1)} с` : ''}</div></div>${issuesList(s.issues)}` : ''}</div></div>` : ''}
${c.website ? mobileBlock(l) : ''}
${c.website ? vulnsBlock(l) : ''}

<div class="sect"><div class="sect-h"><h3>Товары, цены и фото</h3><span class="grow"></span><button class="btn sm" data-act="enrich" ${busy ? 'disabled' : ''}>${icon(busy ? 'refresh' : 'download', 14)}${busy ? 'Загружаю…' : 'Подтянуть товары и фото с карт'}</button></div>
<div class="row muted small"><span>${icon('bag', 14)}</span><span>Товаров и услуг: <b class="mono">${goods.length}</b></span><span>${icon('image', 14)}</span><span>Фото: <b class="mono">${photos.length}</b></span></div>
${photos.length ? `<div class="photos">${photos.slice(0, 8).map((u) => `<a href="${link(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>`).join('')}</div>` : ''}
${goods.length ? `<ul class="goods">${goods.slice(0, 8).map((g) => `<li><span>${esc(g.name)}</span><span class="mono">${esc(g.price || '')}</span></li>`).join('')}${goods.length > 8 ? `<li class="muted">и ещё ${goods.length - 8}</li>` : ''}</ul>` : `<p class="muted small">Демо-сайт покажет реальные услуги и цены, если подтянуть их с карт.</p>`}</div>

${packBlock(l)}
${hostBlock(l)}

<div class="sect"><h3>О заведении</h3><dl class="kv">
${l.address ? `<dt>Адрес</dt><dd>${esc(l.address)}</dd>` : ''}
${l.hours ? `<dt>Часы</dt><dd>${esc(l.hours)}</dd>` : ''}
${(l.rubrics || []).length ? `<dt>Рубрики</dt><dd>${esc(l.rubrics.join(', '))}</dd>` : ''}
${l.rating ? `<dt>Рейтинг</dt><dd class="mono">${String(l.rating).replace('.', ',')} · ${l.reviews} ${plural(l.reviews, 'отзыв', 'отзыва', 'отзывов')}</dd>` : ''}
${l.branchCount > 1 ? `<dt>Филиалов</dt><dd class="mono">${l.branchCount}</dd>` : ''}
${l.description ? `<dt>Описание</dt><dd>${esc(l.description)}</dd>` : ''}
${(l.features || []).length ? `<dt>Особенности</dt><dd>${esc(l.features.join(', '))}</dd>` : ''}
${ownerRow(l)}
<dt>Источник</dt><dd>${SRC[l.source] || esc(l.source)}</dd></dl></div>
<div class="sect"><h3>Доводы для сообщения</h3>${occasionLine(l)}${insightsBlock(l)}</div>
<div class="sect"><h3>Демо-сайт</h3>${demoBlock(l)}</div>
<div class="sect"><h3>Заметки</h3><textarea class="txt" id="dr-notes" placeholder="О чём договорились, когда написать снова">${esc(l.notes || '')}</textarea></div>`;
}

// Кто решает: ИП с их сайта или имя, которое вписал человек. С него начинается сообщение
function ownerRow(l) {
  const o = ownerOf(l);
  return `<dt><label for="dr-owner">Кто решает</label></dt><dd><input class="inp" id="dr-owner" maxlength="80" autocomplete="off" value="${esc(o?.full || '')}" placeholder="Имя, если знаете точно"><small class="muted">${o?.src === 'site' ? 'ИП с их сайта. ' : ''}${o?.first ? `Сообщение начнётся с «${esc(o.first)}, здравствуйте!»` : 'Без имени сообщение начнётся с «Здравствуйте!»'}</small></dd>`;
}

// Готовая страница и приём заявок для обычного хостинга, когда сайт купили
function hostBlock(l) {
  if (!l.demo?.config && !l.demo?.slug) return '';
  const on = packing.has('h' + l.id), h = l.hosting;
  return `<div class="sect"><h3>Сайт для хостинга</h3><div class="box"><p class="sec small">Когда сайт купили: страница из конструктора и приём заявок одним архивом. Заявки приходят владельцу в MAX, Telegram, ВКонтакте или на почту, занятое время закрывается само. Нужен обычный хостинг с PHP, шаги внутри архива.</p>
<div class="field"><label for="host-site">Адрес сайта, если уже куплен</label><input class="inp" id="host-site" value="${esc(h?.site || '')}" placeholder="moysalon.ru" autocomplete="off" ${on ? 'disabled' : ''}></div>
<p class="muted small">С адресом сайт лучше виден поисковикам, а ссылка в мессенджере показывается с картинкой.</p>
<div class="row"><button class="btn" data-act="hosting" ${on ? 'disabled' : ''}>${icon(on ? 'refresh' : 'download', 14)}${on ? 'Собираю…' : h?.at ? 'Собрать заново' : 'Собрать сайт'}</button>${h?.at && !on ? '<button class="btn ghost" data-act="ord-folder">Открыть папку</button>' : ''}</div>
${h?.at && !on ? `<p class="muted small">Собрано ${fmtDate(h.at)}. Код первого входа: ${esc(h.code)}. <a class="link" href="/api/leads/${l.id}/hosting/file" download>Скачать архив</a></p>` : ''}</div></div>`;
}

// Всё о заведении одним архивом: для настоящего сайта, который делается отдельно от демо
function packBlock(l) {
  const on = packing.has(l.id);
  return `<div class="sect"><h3>Карточка для сайта</h3><div class="box"><p class="sec small">Всё о заведении одним архивом: все фото с карт, весь прайс, контакты, часы, описание и отзывы. Отдайте его нейросети или тому, кто делает сайт, цены и фото уже внутри.</p>
<div class="row"><button class="btn" data-act="pack" ${on ? 'disabled' : ''}>${icon(on ? 'refresh' : 'download', 14)}${on ? 'Выгружаю, до пары минут…' : l.packAt ? 'Выгрузить заново' : 'Выгрузить карточку'}</button>${l.packAt && !on ? '<button class="btn ghost" data-act="ord-folder">Открыть папку</button>' : ''}</div>
${l.packAt && !on ? `<p class="muted small">Выгружено ${fmtDate(l.packAt)}. <a class="link" href="/api/leads/${l.id}/pack/file" download>Скачать архив</a></p>` : ''}</div></div>`;
}

// Уязвимости и ошибки сайта простым языком (public/js/vulns.js): что это, чем грозит, как сказать владельцу
function vulnsBlock(l) {
  const list = vulnsOf(l);
  if (!l.site) return '';
  const body = list.length
    ? list.map((v, i) => `<details class="vuln k-${v.k}" ${i === 0 ? 'open' : ''}><summary><i></i><span>${esc(v.title)}</span><small class="muted">${v.k === 'err' ? 'ошибка' : 'уязвимость'}</small></summary>
<dl><dt>Что это</dt><dd>${esc(v.what)}${v.t && v.t !== v.title ? `<small class="muted">Найдено: ${esc(v.t)}</small>` : ''}</dd><dt>Чем грозит</dt><dd>${esc(v.risk)}</dd><dt>Как сказать</dt><dd class="say">«${esc(v.say)}»</dd></dl>
<div class="row"><button class="btn sm" data-act="vuln-copy" data-v="${v.id}">${icon('copy', 14)}Копировать для клиента</button></div></details>`).join('')
    : '<p class="muted small">Уязвимостей и ошибок, которые видно снаружи, не нашёл.</p>';
  return `<div class="sect"><div class="sect-h"><h3>Уязвимости</h3><span class="grow"></span>${list.length > 1 ? `<button class="btn sm" data-act="vuln-copy-all">${icon('copy', 14)}Всё одним сообщением</button>` : ''}</div>
${body}<p class="muted small">Проверка только того, что видит любой посетитель: адрес, сертификат, код страницы, версии программ. Программа сайт не взламывает. Это риски, а не доказательство взлома: так и говорите владельцу.</p></div>`;
}

// Проблемы сайта по группам: что ломает работу, уязвимости, остальное
const ISSUE_GROUPS = [['err', 'Ошибки, которые мешают работе'], ['sec', 'Уязвимости и безопасность'], ['', 'Что ещё не так']];
function issuesList(list = []) {
  const items = (list || []).filter((i) => i?.t);
  if (!items.length) return '';
  const li = (i) => `<li class="${i.k ? 'k-' + i.k : ''}"><span>${esc(i.t)}${i.why ? `<small class="muted">${esc(i.why)}</small>` : ''}</span></li>`;
  if (!items.some((i) => i.k)) return `<ul class="issues">${items.map(li).join('')}</ul>`;
  return ISSUE_GROUPS.map(([k, n]) => {
    const g = items.filter((i) => (i.k || '') === k);
    return g.length ? `<div class="iss-g"><span class="ins-h">${n}</span><ul class="issues">${g.map(li).join('')}</ul></div>` : '';
  }).join('');
}

function demoBlock(l) {
  const checkedUrl = verifiedDemoUrl(l.demo);
  if (!l.demo?.slug)
    return `<div class="box"><p class="sec" style="font-size:13px;line-height:20px">Демо ещё нет. Программа соберёт сайт из данных заведения: название, адрес, телефон, рейтинг, услуги. Дальше выберите дизайн и опубликуйте.</p><div><button class="btn pri" data-act="demo">${icon('play')}Сделать демо</button></div></div>`;
  return `<div class="box"><div class="demo-card"><div class="thumb"><iframe src="${demoUrl(l)}" tabindex="-1" loading="lazy" title="Превью"></iframe></div>
<div style="display:grid;gap:8px"><div class="row"><button class="btn sm" data-act="demo">${icon('pen', 14)}Редактировать</button><a class="btn sm" href="${demoUrl(l)}?me" target="_blank" rel="noopener">${icon('eye', 14)}Открыть</a></div>
<div class="muted" style="font-size:12px;line-height:16px">${checkedUrl ? 'Публичная ссылка проверена' : l.demo.publishedUrl ? 'Старая ссылка не подтверждена. Опубликуйте заново, чтобы получить публичную ссылку.' : 'Пока только на этом компьютере. Опубликуйте, чтобы получить ссылку.'}</div></div></div>
${checkedUrl ? `<div class="link-line"><span>${esc(checkedUrl)}</span><button class="ibtn" data-act="copy-url" title="Копировать ссылку">${icon('copy', 14)}</button><a class="ibtn" href="${esc(checkedUrl)}#v-owner" target="_blank" rel="noopener" title="Открыть. Ваши открытия не считаются">${icon('ext', 14)}</a></div>${hubInfo(l)}` : `<div class="row"><button class="btn sm" data-act="publish" ${busy3 ? 'disabled' : ''} title="${state.settings.has.vercelToken ? 'Выложить на Vercel и получить ссылку' : 'Нужен бесплатный токен Vercel: Настройки, Демо-сайты'}">${icon(busy3 === 'publish' ? 'refresh' : 'upload', 14)}${busy3 === 'publish' ? 'Публикую…' : l.demo.publishedUrl ? 'Опубликовать заново' : 'Опубликовать и получить ссылку'}</button></div>`}
${expireLine(l)}
<div class="phone-shot">${l.demo.shotAt ? `<a href="${esc(`/demo/${l.demo.slug}/phone.png?t=${l.demo.shotAt}`)}" target="_blank" rel="noopener" class="ps-img"><img src="${esc(`/demo/${l.demo.slug}/phone.png?t=${l.demo.shotAt}`)}" alt="Демо на телефоне"></a>` : ''}
<div class="ps-t"><b>Картинка для мессенджера</b><p class="muted small">Сайт на экране телефона. Отправьте её вместе со ссылкой: так сообщение заметнее.</p><div class="row"><button class="btn sm" data-act="shot" ${busy3 ? 'disabled' : ''}>${icon(busy3 === 'shot' ? 'refresh' : 'phoneui', 14)}${busy3 === 'shot' ? 'Снимаю…' : l.demo.shotAt ? 'Снять заново' : 'Сделать картинку'}</button>${l.demo.shotAt ? `<button class="btn sm" data-act="copy-shot">${icon('copy', 14)}Копировать</button>` : ''}</div></div></div>
${promoBlock(l)}
${auditBlock(l)}
${videoBlock(l)}</div>`;
}

// Личное видео для клиента (lib/promo.js): карты, что не так сейчас, новый сайт и заявка
const promoOpts = { problem: true, price: false, auditPrice: false };
function promoBlock(l) {
  const d = l.demo, info = d.promoInfo || {};
  const src = d.promoAt ? `/demo/${d.slug}/promo.mp4?t=${d.promoAt}` : '';
  const rec = busy3 === 'promo';
  const check = (k, text) => `<label class="chk small"><input type="checkbox" data-promo="${k}" ${promoOpts[k] ? 'checked' : ''} ${busy3 ? 'disabled' : ''}>${text}</label>`;
  return `<div class="phone-shot vid promo"><div class="vids">${rec ? '<div class="ps-img rec v-promo"><i></i></div>' : src ? `<video class="ps-img v-promo" src="${esc(src)}" controls muted playsinline preload="metadata"></video>` : ''}</div>
<div class="ps-t"><b>Личное видео для клиента</b><p class="muted small" id="promo-prog" role="status">${rec ? 'Готовлю съёмку…' : src ? `Готово: ${Math.round(info.seconds || 0)} с${mbOf(info) ? ', ' + mbOf(info) : ''}. Посмотрите целиком перед отправкой.` : 'Полминуты про это заведение: что видно на картах, что не так сейчас, новый сайт и как на нём оставляют заявку. Проблему показываю, только если она нашлась.'}</p>
<div class="promo-o">${check('problem', 'Показать проблему, если она есть')}${check('price', 'Назвать цену в конце')}</div>
<div class="row"><button class="btn sm" data-act="promo" ${busy3 ? 'disabled' : ''}>${icon(rec ? 'refresh' : 'play', 14)}${rec ? 'Записываю…' : src ? 'Записать заново' : 'Записать видео'}</button>${!rec && src ? `<a class="btn sm" href="${esc(src)}" download="${esc(fileName(l, 'видео'))}">${icon('download', 14)}Скачать</a><button class="btn sm" data-act="promo-text">${icon('copy', 14)}Текст к видео</button><button class="btn sm ghost" data-act="reveal-promo" title="Открыть папку с файлом, чтобы перетащить его в чат">${icon('file', 14)}В папке</button>` : ''}</div>
${!rec && src ? sendBlock(l, ['promo']) : ''}
${!rec && src && info.lines?.length ? `<details class="promo-l small"><summary>Что в ролике</summary><dl>${info.lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></details>` : ''}</div></div>`;
}
document.addEventListener('change', (e) => { const k = e.target?.dataset?.promo; if (k) promoOpts[k] = e.target.checked; });

// PDF-аудит (lib/audit.js): то же, что в личном видео, но подробно и текстом. Есть и у заведений без демо
function auditBlock(l) {
  const info = l.auditInfo || {}, rec = busy3 === 'audit';
  const src = l.auditAt ? `/demo/_docs/audit-${l.id}.pdf?t=${l.auditAt}` : '';
  const text = rec ? 'Собираю аудит. Если сайт заведения давно не проверяли, сначала проверю его, это до трёх минут.'
    : src ? `Готово ${fmtDate(l.auditAt)}${info.pages ? `, страниц: ${info.pages}` : ''}.${info.title ? ` Вывод: «${esc(info.title)}».` : ''} Прочитайте перед отправкой.`
    : 'Подробно и текстом: что видно на картах, что не так с сайтом и как исправить, зачем нужен сайт и какой вы собрали. Если сайт хороший, так и будет написано.';
  return `<div class="phone-shot vid audit"><div class="ps-t"><b>PDF-аудит для клиента</b><p class="muted small" role="status">${text}</p>
<div class="promo-o"><label class="chk small"><input type="checkbox" data-promo="auditPrice" ${promoOpts.auditPrice ? 'checked' : ''} ${busy3 ? 'disabled' : ''}>Назвать цену в конце</label></div>
<div class="row"><button class="btn sm" data-act="audit" ${busy3 ? 'disabled' : ''}>${icon(rec ? 'refresh' : 'file', 14)}${rec ? 'Собираю…' : src ? 'Собрать заново' : 'Собрать PDF'}</button>${!rec && src ? `<a class="btn sm" href="${esc(src)}" target="_blank" rel="noopener">${icon('eye', 14)}Открыть</a><a class="btn sm" href="${esc(src)}" download="${esc(fileName(l, 'аудит', 'pdf'))}">${icon('download', 14)}Скачать</a>${info.message ? `<button class="btn sm" data-act="audit-text">${icon('copy', 14)}Текст к аудиту</button>` : ''}` : ''}</div>${!rec ? sendBlock(l, ['audit']) : ''}</div></div>`;
}

// Видео демо: прокрутка сайта на телефоне и на компьютере, 60 кадров в секунду, с остановками на каждом блоке
const fileName = (l, tail, ext = 'mp4') => `${(l.name || 'demo').replace(/[\\/:*?"<>|]+/g, ' ').trim()} - ${tail}.${ext}`;
const mbOf = (i) => (i?.size ? (i.size / 1048576).toFixed(1).replace('.', ',') + ' МБ' : '');
function videoBlock(l) {
  const vp = l.demo.videoAt ? `/demo/${l.demo.slug}/preview.mp4?t=${l.demo.videoAt}` : '';
  const vd = l.demo.videoDeskAt ? `/demo/${l.demo.slug}/preview-desktop.mp4?t=${l.demo.videoDeskAt}` : '';
  const ip = l.demo.videoInfo || {}, id = l.demo.videoDeskInfo || {};
  const rec = busy3 === 'video';
  const any = vp || vd;
  const done = [vp && `телефон ${Math.round(ip.seconds || 0)} с${mbOf(ip) ? ', ' + mbOf(ip) : ''}`, vd && `компьютер ${Math.round(id.seconds || 0)} с${mbOf(id) ? ', ' + mbOf(id) : ''}`].filter(Boolean).join('; ');
  const thumb = (src, cls) => (rec ? `<div class="ps-img rec ${cls}"><i></i></div>` : src ? `<video class="ps-img ${cls}" src="${esc(src)}" muted loop autoplay playsinline></video>` : '');
  return `<div class="phone-shot vid"><div class="vids">${thumb(vp, 'v-phone')}${thumb(vd, 'v-desk')}</div>
<div class="ps-t"><b>Видео сайта: телефон и компьютер</b><p class="muted small" id="vid-prog">${rec ? 'Записываю: сначала телефон, потом компьютер. Сайт листается не спеша и стоит на каждом блоке, пока доиграют анимации. Это несколько минут.' : any ? `Готово: ${done}. 60 fps. Скачайте и отправьте вместе со ссылкой.` : 'Сразу два видео: вертикальное с телефона и широкое с компьютера. Сайт листается не спеша, на каждом блоке пауза, чтобы были видны анимации и услуги.'}</p>
<div class="row"><button class="btn sm" data-act="video" ${busy3 ? 'disabled' : ''}>${icon(rec ? 'refresh' : 'play', 14)}${rec ? 'Записываю…' : any ? 'Записать заново' : 'Записать видео'}</button>${!rec && vp ? `<a class="btn sm" href="${esc(vp)}" download="${esc(fileName(l, 'демо телефон'))}">${icon('download', 14)}Телефон</a>` : ''}${!rec && vd ? `<a class="btn sm" href="${esc(vd)}" download="${esc(fileName(l, 'демо компьютер'))}">${icon('download', 14)}Компьютер</a>` : ''}${!rec && any ? `<button class="btn sm ghost" data-act="reveal-video" title="Открыть папку с файлами, чтобы перетащить их в чат">${icon('file', 14)}В папке</button>` : ''}</div>${!rec ? sendBlock(l, ['phone', 'desktop']) : ''}</div></div>`;
}

// Открытия и заявки с опубликованного демо (сборщик в Vercel)
// Клиент сам менял демо кнопкой «Редактировать»: что было, что стало, и перенос в сайт одной кнопкой (lib/edit.js)
function editsBlock(l) {
  const x = (l.demo?.edits || []).filter((y) => y.e.length || y.c || y.ph).at(-1);
  if (!x) return '';
  const when = new Date(x.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const rows = x.e.map(([, a, b, name]) => `<li><small class="muted">${esc(name)}</small><span><s>${esc(a)}</s> ${b ? `<b>${esc(b)}</b>` : 'убрал'}</span></li>`);
  if (x.c) rows.push(`<li><small class="muted">Цвета</small><b>${esc(x.cn || x.c)}</b></li>`);
  if (x.ph) rows.push(`<li><small class="muted">Свои фото</small><span>примерил ${x.ph}, попросите прислать</span></li>`);
  return `<b class="small">Клиент менял сайт ${when}</b><ul class="inq eds">${rows.join('')}</ul>${x.e.length || x.c ? (x.done ? '<p class="small muted">Правки уже в демо. Опубликуйте его заново, чтобы их увидел клиент.</p>' : `<div class="row"><button class="btn sm" data-act="take-edits" data-sid="${esc(x.sid)}">${icon('check', 14)}Перенести в демо</button></div>`) : ''}`;
}
function hubInfo(l) {
  const d = l.demo || {};
  const inq = l.inquiries || [];
  if (!state.settings.has?.hub) return `<p class="muted small">Хотите знать, открыли ли демо? Настройки, «Заявки и уведомления».</p>`;
  if (!d.beacon) return `<p class="muted small">Опубликовано до подключения сборщика: откроют ли, не узнаем. Опубликуйте ещё раз, ссылка не изменится.</p>`;
  const dt = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const opens = d.opens ? `Открывали ${d.opens} раз: первый ${dt(d.openedAt)}, последний ${dt(d.lastOpenAt)}${d.openCity ? ', ' + esc(d.openCity) : ''}.` : 'Пока не открывали.';
  const BLOCK = { edit: 'правку сайта', price: 'цену сайта', more: 'дополнения', ai: 'пробу консультанта', services: 'услуги и цены', booking: 'запись', gallery: 'фото', contacts: 'контакты', rating: 'отзывы', about: 'о заведении', features: 'преимущества', steps: 'как всё проходит', top: 'первый экран' };
  const v = (d.visits || [])[(d.visits || []).length - 1];
  const seen = v ? Object.keys(v.p || {}).filter((k) => BLOCK[k]).sort((a, b) => v.p[b] - v.p[a]).slice(0, 4).map((k) => BLOCK[k]) : [];
  const visit = v ? `<p class="small muted">Последний просмотр ${dt(v.at)}: ${v.d >= 60 ? Math.floor(v.d / 60) + ' мин ' : ''}${v.d % 60} сек${seen.length ? ', смотрели ' + seen.join(', ') : ''}${v.st ? '. Вид сайта: ' + esc(v.st) : ''}.</p>` : '';
  const LAB = { name: 'Имя', phone: 'Телефон', svc: 'Услуга', extra: 'Пожелания', when: 'Когда' };
  const list = inq
    .slice(-5)
    .reverse()
    .map((x) => `<li><small class="muted">${dt(x.at)}</small><pre>${esc(x.text || Object.entries(x.f || {}).map(([k, v]) => (LAB[k] || k) + ': ' + v).join('\n'))}</pre></li>`)
    .join('');
  return `<div class="hub-info"><p class="small">${icon('eye', 14)} ${opens}</p>${visit}${editsBlock(l)}${list ? `<b class="small">Заявки с сайта</b><ul class="inq">${list}</ul>` : ''}</div>`;
}

// куда ведёт кнопка Telegram: к человеку, а если знаем только канал, то в канал
const tgLink = (l, text) => `https://t.me/${(tgPerson(l) || l.contacts.telegram).replace(/^@/, '').replace(/^.*t\.me\//, '')}?text=${encodeURIComponent(text)}`;
const onlyChannel = (l) => tgIsChannel(l) && !tgPerson(l);

function contacts(l) {
  const c = l.contacts || {};
  const row = (k, lab, ph, val) => `<div class="field"><label for="c-${k}">${lab}</label><input class="inp" id="c-${k}" value="${esc(val || '')}" placeholder="${ph}"></div>`;
  return `<div class="sect"><p class="sec" style="font-size:13px;line-height:20px">${l.contactsKnown === false ? 'Источник не отдал контакты. Попробуйте «Найти контакты» на вкладке «Обзор» или перенесите их сюда с карточки на карте.' : 'Правки сохраняются кнопкой ниже. Ссылки на VK, Telegram, таплинк сайтом не считаются, их программа разложит по полям сама.'}</p></div>
<div class="grp" style="gap:12px">
${row('phones', 'Телефоны', '+7 900 123-45-67, через запятую', (c.phones || []).map(fmtPhone).join(', '))}
${row('website', 'Сайт', 'если есть, например example.ru', c.website)}
<div class="row2">${row('telegram', 'Telegram', '@имя', c.telegram)}${row('whatsapp', 'WhatsApp', 'номер', c.whatsapp)}</div>
${tgIsChannel(l) ? `<p class="muted small">В Telegram указан канал заведения, а не личный аккаунт. ${tgPerson(l) ? 'Программа пишет на аккаунт, найденный по номеру телефона.' : 'Программа туда не пишет. Найдёте ник владельца, впишите его вместо канала.'}</p>` : ''}
<div class="row2">${row('vk', 'VK', 'ссылка', c.vk)}${row('max', 'MAX', 'ссылка', c.max)}</div>
<div class="row2">${row('instagram', 'Instagram', 'ссылка', c.instagram)}${row('email', 'Почта', 'адрес', c.email)}</div>
${verificationFields('c', l)}
<div><button class="btn pri" data-act="save-contacts">Сохранить контакты</button></div></div>`;
}

// ───────── сообщение ─────────
const blockedNote = (l) => (l.blocked ? `<div class="notice" style="margin:0">${icon('ban')}<div><b>В чёрном списке.</b> ${l.reply?.rude ? 'Заведение грубо отказало. ' : ''}Программа не напишет ему ни в одном мессенджере, даже если найдёт заново.<div style="margin-top:8px"><button class="btn sm" data-act="unblock">Убрать из чёрного списка</button></div></div></div>` : '');
const TONE_OPTS = [['', 'Обычный'], ['business', 'Деловой'], ['friendly', 'Дружелюбный'], ['short', 'Коротко']];
async function setTone(v) {
  const body = { shortMsg: v === 'short', msgTone: v === 'short' ? '' : v };
  try {
    const out = await api('/api/settings', { method: 'PUT', body });
    state.settings = { ...state.settings, ...out, ...body };
  } catch (e) {
    return toast(e.message, 'err');
  }
  if (!id) return;
  rerenderObj(lead());
  // выбранный тон пишет нейросеть: берём её, даже если раньше стоял шаблонный текст
  return loadMessage(variant !== 'followup' && state.settings.has.ai && (!!body.msgTone || msg[id]?.ai));
}

function message(l) {
  const m = msg[l.id] || { text: '', ai: false, loading: true };
  const c = l.contacts || {};
  const hasLink = !!l.demo?.publishedUrl;
  const wa = c.whatsapp, tg = c.telegram;
  return `
${blockedNote(l)}
${chatBlock(l)}
${timeNote(l)}${touchesBlock(l)}
<div class="sect"><div class="row"><div class="seg">${[...variantsFor(state.settings).map((v) => [v.id, `${v.label}${v.rate ? ` <span class="rate">${v.rate}%</span>` : ''}`, v.hint]), ...((l.touches || []).length ? [['followup', 'Напоминание <span class="rate">10%</span>', 'Писал на прошлой неделе, заметил ещё одну вещь, могу рассказать']] : [])].map(([k, n, t]) => `<button data-act="variant" data-v="${k}" class="${variant === k ? 'on' : ''}" title="${esc(t)}">${n}</button>`).join('')}</div><span class="grow"></span>
<label class="tone" title="${state.settings.has.ai ? 'Каким тоном писать клиентам' : 'Деловой и дружелюбный тон пишет нейросеть: подключите её в настройках'}"><span>Тон</span><select class="inp" id="msg-tone">${TONE_OPTS.map(([k, n]) => `<option value="${k}"${(state.settings.shortMsg ? 'short' : state.settings.msgTone || '') === k ? ' selected' : ''}${/business|friendly/.test(k) && !state.settings.has.ai ? ' disabled' : ''}>${n}</option>`).join('')}</select></label>
${variant === 'followup' ? '' : `<button class="btn sm" data-act="regen" ${m.loading ? 'disabled' : ''}>${icon('pen', 14)}${state.settings.has.ai ? 'Написать через ИИ' : 'Обновить из шаблона'}</button>`}</div>
${(variant === 'demo' || variant === 'mix') && !hasLink && !l.demo?.slug ? '<div class=notice>Демо пока нет. Текст предлагает подготовить пример сайта.</div>' : (variant === 'demo' || variant === 'mix') && !(state.settings.linkFirst && hasLink) ? `<div class="notice" style="margin:0">${icon('info')}<div>Ссылки в первом сообщении нет специально: сначала спрашиваем разрешения. Когда ответят «давайте», ниже в ответах выберите «Давайте, скидывайте»${hasLink ? '' : ', а демо пока сделайте и опубликуйте'}. Скрин сайта на телефоне есть в обзоре.</div></div>` : ''}
<textarea class="txt msg-ta" id="msg-text" aria-label="Текст сообщения клиенту" ${m.loading ? 'disabled' : ''}>${esc(m.loading ? 'Пишу текст…' : m.text)}</textarea>
<div class="muted" style="font-size:12px;line-height:16px">${m.ai ? `Текст написал ${esc(state.settings.ai?.name || 'ИИ')}, прочитайте и поправьте перед отправкой.` : 'Шаблонный текст. Подключите нейросеть в настройках, и сообщение будет под конкретное заведение.'}</div></div>
<div class="sect"><h3>Отправить</h3><div class="row">
<button class="btn sm" data-act="save-bot-draft" ${m.loading ? 'disabled' : ''} title="Сохранить этот вариант для личного Telegram-бота; ничего не отправляется клиенту">В мои черновики бота</button>
<button class="btn" data-act="copy-msg">${icon('copy')}Копировать</button>
<button class="btn pri" data-act="touch" title="Записать, что сообщение отправлено: программа напомнит написать ещё раз, если не ответят">${icon('check')}${(l.touches || []).length ? 'Отправил напоминание' : 'Отправил'}</button>
${wa ? `<button class="btn" data-act="open-wa"><i class="dot" style="background:var(--wa)"></i>WhatsApp</button>` : ''}
${tg ? `<button class="btn" data-act="open-tg"${onlyChannel(l) ? ' title="Это канал заведения, а не личный аккаунт: программа сюда не пишет. Ник владельца часто есть в описании канала"' : ''}><i class="dot" style="background:var(--tg)"></i>${onlyChannel(l) ? 'Telegram-канал' : 'Telegram'}</button>` : ''}
${c.max ? `<button class="btn" data-act="open-max"><i class="dot" style="background:var(--max)"></i>MAX</button>` : ''}
${c.vk ? `<button class="btn" data-act="open-vk"><i class="dot" style="background:var(--vk)"></i>VK</button>` : ''}
${autoSendButton(l)}
</div>${sendCheckNote(l)}${!wa && !tg && !c.max && !c.vk ? `<p class="sec" style="font-size:13px;line-height:20px">Мессенджеров нет. ${c.phones?.length ? `${phoneButtons(c)}` : 'Добавьте контакты на соседней вкладке.'}</p>` : `<p class="muted" style="font-size:12px;line-height:16px">Отправляйте сами, по несколько штук в день. Массовая рассылка холодным контактам блокируется мессенджерами и нарушает закон о рекламе.</p>`}</div>
${objectionsBlock(l)}`;
}

function rerenderObj(l) {
  const box = document.querySelector('.drawer .sect.obj');
  if (!box) return;
  box.outerHTML = objectionsBlock(l);
  fitText(document.querySelector('#obj-text'));
  document.querySelector('#obj-text')?.focus();
}

// Ответы на возражения: выбрали, поправили, скопировали или отправили в тот же чат
function objectionsBlock(l) {
  const c = l.contacts || {};
  const text = objSel ? objectionText(objSel, l, state.settings, l.demo?.publishedUrl || '') : '';
  return `<div class="sect obj"><div class="sect-h"><h3>Ответы на возражения</h3><span class="grow"></span><span class="muted small">Владелец ответил? Выберите, что он сказал</span></div>
${[...new Set(OBJECTIONS.map((o) => o.group))].map((g) => `<div class="obj-g"><span class="muted small">${esc(g)}</span><div class="chips">${OBJECTIONS.filter((o) => o.group === g).map((o) => `<button class="chip ${objSel === o.id ? 'on' : ''}" data-act="obj" data-v="${o.id}">${esc(o.label)}</button>`).join('')}</div></div>`).join('')}
${text ? `<textarea class="txt obj-ta" id="obj-text">${esc(text)}</textarea><div class="row"><button class="btn sm" data-act="obj-copy">${icon('copy', 14)}Копировать</button>${c.whatsapp ? `<button class="btn sm" data-act="obj-wa"><i class="dot" style="background:var(--wa)"></i>В WhatsApp</button>` : ''}${c.telegram ? `<button class="btn sm" data-act="obj-tg"><i class="dot" style="background:var(--tg)"></i>В Telegram</button>` : ''}</div>` : ''}</div>`;
}

// В какие часы лучше писать этому заведению (best-time.js). В разговоре и после сделки подсказка не нужна
const timeNote = (l) => (l.blocked || !['new', 'work', 'demo', 'sent'].includes(l.status) ? '' : `<div class="sect"><p class="small muted">${icon('clock', 14)} ${esc(timeLine(l, bestTimes([...state.leads.values()])))}.</p></div>`);
// История касаний и когда писать снова
const CH_NAMES = { tg: 'Telegram', max: 'MAX', wa: 'WhatsApp', vk: 'VK' };
const replyBox = (cls, head, r) => `<div class="tc-reply ${cls}"><b>${head}${r.ch ? ` · ${CH_NAMES[r.ch] || ''}` : ''}</b> <span class="muted">${fmtDate(r.at)}</span><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.text)}</div></div>`;
function touchesBlock(l) {
  const t = l.touches || [];
  const u = l.unsure && !t.some((x) => x.at > l.unsure.at) ? l.unsure : null;
  const lost = u ? `<p class="small warn">Отправил в ${CH_NAMES[u.ch]} ${fmtDate(u.at)}, но в чате сообщения не вижу. Не засчитал и второй раз не пишу, пока не выясню. Скоро посмотрю чат ещё раз. Если уже видите, что сообщение там есть, нажмите «Отправлено».</p><button class="btn sm" data-act="unsure-no">В чате его нет</button>`
    : l.lost?.why === 'refused' ? `<p class="small warn">Сообщение в ${CH_NAMES[l.lost.ch] || 'мессенджер'} ${fmtDate(l.lost.at)} не дошло: мессенджер его не принял. Не засчитал.${t.some((x) => Math.abs(x.at - l.lost.at) < 6e5) ? ' Написал в другой мессенджер.' : ' Можно написать снова.'}</p>` : l.lost ? `<p class="small warn">Сообщение в ${CH_NAMES[l.lost.ch] || 'мессенджер'} ${fmtDate(l.lost.at)} не нашлось в чате: он пуст. Скорее всего, оно не дошло, реже собеседник стёр переписку. Отметку «Отправлено» снял, можно написать снова.</p>` : '';
  if (!t.length) return lost ? `<div class="sect"><div class="touches late">${lost}</div></div>` : '';
  const due = l.followupAt;
  const late = due && due <= Date.now();
  return `<div class="sect"><div class="touches ${late ? 'late' : ''}">
<div class="tc-h">${icon('bell', 16)}<b>${due ? (late ? 'Пора написать ещё раз' : 'Следующее напоминание ' + dueText(due)) : l.status === 'sent' ? 'Напоминаний больше не будет' : 'Ответили, напоминания остановлены'}</b>${late && variant !== 'followup' ? `<button class="btn sm" data-act="variant" data-v="followup">Текст напоминания</button>` : ''}</div>
${lost}
${l.autoReply?.text && !l.reply?.text ? replyBox('auto', 'Ответил только автоответчик, жду человека', l.autoReply) : ''}
<ol class="tc-list">${t.map((x, i) => `<li><i></i><span>${i ? `Напоминание ${i}` : `Первое сообщение${VARIANT_LABEL[x.variant] ? ` «${VARIANT_LABEL[x.variant]}»` : ''}`}${x.ch ? ` <span class="muted small">· ${esc(String(x.ch).split('+').map((c) => ({ tg: 'Telegram', max: 'MAX', wa: 'WhatsApp', vk: 'VK' })[c] || c).join(' + '))}${x.auto ? ', сам' : ''}</span>` : ''}</span><span class="muted">${fmtDate(x.at)}</span>${i === t.length - 1 ? `<button class="ibtn" data-act="untouch" title="Убрать эту отметку">${icon('x', 12)}</button>` : ''}</li>`).join('')}</ol></div></div>`;
}

// ───────── сделка: цена, предоплата, документы, оплаты, абонплата ─────────
const PAY_KIND = { prepay: 'Предоплата', final: 'Остаток', full: 'Полная оплата', support: 'Поддержка', other: 'Другое' };
function deal(l) {
  const s = state.settings;
  const d = l.deal || {};
  const price = d.price ?? s.priceFrom;
  const pct = d.prepay ?? s.prepayPercent ?? 50;
  const pays = d.payments || [];
  const paid = pays.filter((p) => p.kind !== 'support').reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const left = Math.max(0, price - paid);
  const sup = supportInfo(d);
  const docs = (d.invoices || []).slice().reverse();
  const f = (k, lab, val, suf, hint = '') => `<div class="field"><label for="d-${k}">${lab}</label><div class="inp-suf"><input class="inp mono" id="d-${k}" inputmode="numeric" value="${esc(val ?? '')}"><span>${suf}</span></div>${hint ? `<small class="muted">${hint}</small>` : ''}</div>`;
  return `
<div class="sect"><div class="deal-sum">
<div><span class="muted small">Цена</span><b class="mono">${money(price)}</b></div>
<div><span class="muted small">Оплачено</span><b class="mono ${paid >= price && price ? 'good' : ''}">${money(paid)}</b></div>
<div><span class="muted small">Осталось</span><b class="mono">${money(left)}</b></div>
<div><span class="muted small">Поддержка</span><b class="mono">${d.support ? money(d.support) + '/мес' : '–'}</b>${sup ? `<small class="${sup.overdue ? 'bad' : 'muted'}">${sup.overdue ? 'просрочена с ' : 'оплачена до '}${fmtDate(sup.until)}</small>` : ''}</div>
</div></div>
${orderBlock(l, !!busy3)}
<div class="sect"><h3>Условия</h3><div class="grp" style="gap:12px">
<div class="row2">${f('price', 'Цена сайта', price, '₽')}${f('prepay', 'Предоплата', pct, '%', pct > 0 && pct < 100 ? `${money(Math.round((price * pct) / 100))} до начала работ` : '')}</div>
<div class="row2">${f('days', 'Срок', d.days ?? s.devDays ?? 7, 'дней')}${f('support', 'Абонплата за поддержку', d.support ?? 0, '₽/мес', '0, если без поддержки')}</div>
<div><button class="btn" data-act="deal-save">Сохранить условия</button></div></div></div>
${clientBlock(l)}
<div class="sect"><div class="sect-h"><h3>Документы</h3><span class="grow"></span>${!s.bizName || !s.bizInn ? `<a class="btn sm ghost" href="#/settings?s=me" data-act="close">Заполнить реквизиты</a>` : ''}</div>
<div class="row">
${pct > 0 && pct < 100 ? `<button class="btn sm" data-act="doc" data-kind="invoice" data-part="prepay" ${busy3 ? 'disabled' : ''}>${icon('file', 14)}Счёт на предоплату</button><button class="btn sm" data-act="doc" data-kind="invoice" data-part="final" ${busy3 ? 'disabled' : ''}>${icon('file', 14)}Счёт на остаток</button>` : `<button class="btn sm" data-act="doc" data-kind="invoice" data-part="full" ${busy3 ? 'disabled' : ''}>${icon('file', 14)}Счёт</button>`}
${d.support ? `<button class="btn sm" data-act="doc" data-kind="invoice" data-part="support" ${busy3 ? 'disabled' : ''}>${icon('file', 14)}Счёт за поддержку</button>` : ''}
<button class="btn sm" data-act="doc" data-kind="contract" ${busy3 ? 'disabled' : ''}>${icon(busy3 === 'doc' ? 'refresh' : 'file', 14)}Договор</button>
<button class="btn sm" data-act="price-doc" data-kind="card" ${busy3 ? 'disabled' : ''} title="Карточка с ценами из Настроек: картинка для мессенджера">${icon(busy3 === 'price-card' ? 'refresh' : 'image', 14)}Прайс картинкой</button><button class="btn sm" data-act="price-doc" data-kind="pdf" ${busy3 ? 'disabled' : ''} title="Все услуги, тарифы и условия из Настроек">${icon(busy3 === 'price-pdf' ? 'refresh' : 'file', 14)}Прайс PDF</button></div>
${docs.length || d.contractNo ? `<ul class="docs">${d.contractNo ? `<li><span>Договор № ${d.contractNo}</span><span class="muted">${fmtDate(d.contractAt)}</span><a class="btn sm ghost" href="/demo/_docs/contract-${l.id}.${d.contractPdf === false ? 'html' : 'pdf'}" target="_blank" rel="noopener">${d.contractPdf === false ? 'HTML' : 'PDF'}</a></li>` : ''}${docs.map((x) => `<li><span>Счёт № ${x.no}, ${PAY_KIND[x.part] ? PAY_KIND[x.part].toLowerCase() : ''}</span><span class="mono">${money(x.amount)}</span><span class="muted">${fmtDate(x.at)}</span><a class="btn sm ghost" href="/demo/_docs/invoice-${l.id}-${x.no}.${x.pdf === false ? 'html' : 'pdf'}" target="_blank" rel="noopener">${x.pdf === false ? 'HTML' : 'PDF'}</a></li>`).join('')}</ul>` : '<p class="muted small">Счёт и договор собираются из условий выше и ваших реквизитов. Договор это шаблон: прочитайте перед отправкой.</p>'}</div>
<div class="sect"><h3>Оплаты</h3>
${pays.length ? `<ul class="docs">${pays.slice().sort((a, b) => b.at - a.at).map((p) => `<li><span>${PAY_KIND[p.kind]}${p.note ? `, ${esc(p.note)}` : ''}</span><span class="mono">${money(p.amount)}</span><span class="muted">${fmtDate(p.at)}</span><button class="ibtn" data-act="pay-del" data-v="${p.id}" title="Удалить оплату">${icon('x', 12)}</button></li>`).join('')}</ul>` : ''}
<div class="pay-add"><input class="inp mono" id="pay-amount" inputmode="numeric" placeholder="Сумма" value="${left && !pays.length ? Math.round((price * pct) / 100) || '' : left || ''}"><select class="sel" id="pay-kind">${Object.entries(PAY_KIND).map(([k, n]) => `<option value="${k}" ${(!pays.length && pct > 0 && pct < 100 ? 'prepay' : left ? 'final' : 'support') === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn" data-act="pay-add">${icon('plus', 14)}Записать оплату</button></div>
<p class="muted small">Первая оплата переводит заведение в «Сделку». Оплаты поддержки продлевают её на месяц каждая.</p></div>
${careBlock(l)}`;
}

async function loadMessage(ai) {
  const l = lead();
  if (!l) return;
  msg[l.id] = { ...(msg[l.id] || {}), loading: true };
  if (tab === 'msg') render();
  try {
    const out = await api(`/api/leads/${l.id}/message`, { body: { variant, ai } });
    msg[l.id] = { text: out.text, ai: out.ai, loading: false };
    if (out.error) toast('ИИ не ответил, взят шаблон: ' + out.error, 'err');
  } catch (e) {
    msg[l.id] = { text: '', ai: false, loading: false };
    toast(e.message, 'err');
  }
  if (id === l.id && tab === 'msg') render();
}

const curText = () => $('#msg-text')?.value || msg[id]?.text || '';

// ───────── события ─────────
async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const l = lead();
  const act = b.dataset.act, v = b.dataset.v;
  if (act.startsWith('ch-') && l) return void (await chatAction(act, l, v));
  try {
    switch (act) {
      case 'close': return closeDrawer();
      case 'tab':
        tabAnim = tab !== v; tab = v;
        if (v === 'msg' && l.followupAt && l.followupAt <= Date.now() && variant !== 'followup') { variant = 'followup'; msg[id] = null; }
        render(); if (v === 'msg' && !msg[id]) loadMessage(false); return;
      case 'to-work': await patch(id, { status: 'work' }); toast('В работе'); return;
      case 'pin': await patch(id, { pinned: !l.pinned }); toast(l.pinned ? 'Откреплено' : 'Закреплено сверху'); return;
      case 'mark-sent': await patch(id, { status: 'sent' }); toast('Отмечено как отправленное'); return;
      case 'demo': return openBuilder(id);
      case 'enrich': return enrichLead(id);
      case 'del':
        if (!(await confirmModal({ title: `Удалить «${l.name}»?`, text: l.demo?.publishedUrl ? 'Заведение пропадёт из базы вместе с демо-сайтом: файлы на компьютере удалятся, ссылка на Vercel перестанет открываться.' + (flyerOut(l) ? ' Код на напечатанной листовке тоже.' : '') + ' Отменить это нельзя.' : l.demo?.slug ? 'Заведение пропадёт из базы вместе с демо-сайтом. Отменить это нельзя.' : 'Заведение пропадёт из базы. Отменить это нельзя.' }))) return;
        const del = await api(`/api/leads/${id}`, { method: 'DELETE' });
        if (del.unpublished) toast('Удалено. Демо снимается с Vercel');
        remove(id);
        closeDrawer();
        return;
      case 'analyze': {
        busy2 = true; render();
        const upd = await api(`/api/leads/${id}/analyze`, { method: 'POST', body: {} });
        busy2 = false; upsert(upd); return;
      }
      case 'copy-url': {
        const checkedUrl = verifiedDemoUrl(l.demo);
        return checkedUrl ? copyText(checkedUrl) : toast('Ссылка не подтверждена. Опубликуйте демо заново.', 'err');
      }
      case 'block': {
        if (!(await confirmModal({ title: `Добавить «${l.name}» в чёрный список?`, text: 'Заведение останется в базе, но программа больше не напишет ему ни в одном мессенджере и не покажет в новых поисках, даже если найдёт в другом источнике. Убрать из списка можно здесь же, на вкладке «Сообщение», или в настройках.', ok: 'В чёрный список', danger: false }))) return;
        const out = await api('/api/blacklist', { body: { ids: [id], reason: 'вручную' } });
        out.leads.forEach(upsert);
        state.blacklist = out.total;
        toast('В чёрном списке: больше не напишу и не покажу в поиске');
        return;
      }
      case 'unblock': {
        const out = await api('/api/blacklist/unblock', { body: { id } });
        state.blacklist = out.total;
        upsert(out.lead);
        toast('Убрано из чёрного списка');
        return;
      }
      case 'touch': {
        const upd = await api(`/api/leads/${id}/touch`, { body: { variant } });
        upsert(upd);
        toast(upd.followupAt ? `Записано. Напомню ${dueText(upd.followupAt)}` : 'Записано');
        if (variant === 'followup') msg[id] = null;
        return;
      }
      case 'untouch': upsert(await api(`/api/leads/${id}/touch`, { method: 'DELETE' })); return;
      case 'audit': {
        busy3 = 'audit'; render();
        try {
          const out = await api(`/api/leads/${id}/audit`, { body: { price: promoOpts.auditPrice } });
          busy3 = ''; upsert(out.lead);
          toast('Аудит готов');
        } finally {
          if (busy3 === 'audit') { busy3 = ''; render(); }
        }
        return;
      }
      case 'audit-text': copyText(l.auditInfo?.message || ''); return;
      case 'pack': {
        const lid = id; // пока идёт выгрузка, могут открыть другую карточку
        if (packing.has(lid)) return;
        packing.add(lid); render();
        toast('Открываю карты и собираю фото и цены');
        try {
          const out = await api(`/api/leads/${lid}/pack`, { body: {} });
          packing.delete(lid);
          upsert(out.lead);
          toast(`«${l.name}»: ${out.photos} фото, ${out.goods} ${plural(out.goods, 'услуга', 'услуги', 'услуг')} с ценами в архиве`);
          if (out.lost) toast(`Не скачалось фото: ${out.lost}. Ссылки на них есть в архиве`, 'err');
          if (out.note) toast(out.note, 'err');
          await api(`/api/leads/${lid}/order/reveal`, { body: {} });
        } finally {
          if (packing.delete(lid) && id === lid) render();
        }
        return;
      }
      case 'hosting': {
        const lid = id, k = 'h' + lid;
        if (packing.has(k)) return;
        const site = $('#host-site')?.value.trim() || '';
        packing.add(k); render();
        try {
          const out = await api(`/api/leads/${lid}/hosting`, { body: { site } });
          packing.delete(k);
          upsert(out.lead);
          toast('Сайт собран. Откройте в архиве «Как поставить»');
          if (out.lost) toast(`Не скачалось фото: ${out.lost}. На сайте они останутся ссылками на карты`, 'err');
          if (!out.fonts) toast('Шрифты не скачались и пока берутся с серверов Google. Соберите сайт ещё раз при хорошем интернете', 'err');
          await api(`/api/leads/${lid}/order/reveal`, { body: {} });
        } finally {
          if (packing.delete(k) && id === lid) render();
        }
        return;
      }
      case 'take-edits': {
        const was = b.innerHTML;
        b.disabled = true; b.textContent = 'Переношу…';
        try {
          const r = await api(`/api/leads/${id}/demo/edits`, { body: { sid: b.dataset.sid } });
          upsert(r.lead); render();
          toast(r.skipped ? `Перенесено правок: ${r.done}. Пропущено: ${r.skipped}, эти тексты вы уже поменяли сами` : 'Правки в демо. Осталось опубликовать его заново', 'ok');
        } catch (err) { b.disabled = false; b.innerHTML = was; toast(err.message, 'err'); }
        break;
      }
      case 'shot': {
        busy3 = 'shot'; render();
        const out = await api(`/api/leads/${id}/demo/shot`, { body: {} });
        busy3 = ''; upsert(out.lead);
        toast('Картинка готова');
        return;
      }
      case 'video': {
        busy3 = 'video'; render();
        // ход записи: какой экран и сколько процентов
        const names = { phone: 'телефон', desktop: 'компьютер' };
        const tick = setInterval(async () => {
          try {
            const st = await api(`/api/leads/${id}/demo/video`);
            const el = document.getElementById('vid-prog');
            if (el && st.mode) el.textContent = `Записываю ${names[st.mode] || st.mode}${st.mode === 'phone' ? ' (1 из 2)' : ' (2 из 2)'}: ${st.p || 0}%. Сайт листается не спеша, с паузой на каждом блоке.`;
          } catch {}
        }, 1500);
        try {
          const out = await api(`/api/leads/${id}/demo/video`, { body: { mode: 'both' } });
          upsert(out.lead);
          toast('Видео готовы: телефон и компьютер');
        } finally {
          clearInterval(tick);
          busy3 = ''; render();
        }
        return;
      }
      case 'promo': {
        busy3 = 'promo'; render();
        const tick = setInterval(async () => {
          try {
            const st = await api(`/api/leads/${id}/demo/video`);
            const el = document.getElementById('promo-prog');
            if (el && st.mode === 'promo') el.textContent = `${st.step || 'Готовлю съёмку'}${st.p ? `: ${st.p}%` : '…'} Это несколько минут, программу не закрывайте.`;
          } catch {}
        }, 1500);
        try {
          const out = await api(`/api/leads/${l.id}/demo/video`, { body: { mode: 'promo', problem: promoOpts.problem, price: promoOpts.price } });
          upsert(out.lead);
          toast(`Видео для «${l.name}» готово`);
        } finally {
          clearInterval(tick);
          busy3 = ''; render();
        }
        return;
      }
      case 'promo-text': copyText(l.demo?.promoInfo?.message || ''); return;
      case 'reveal-promo': {
        const r = await api(`/api/leads/${id}/demo/reveal`, { body: { file: 'promo' } });
        if (!/Windows/i.test(navigator.userAgent)) toast('Файл: ' + r.path);
        return;
      }
      case 'reveal-video': {
        const r = await api(`/api/leads/${id}/demo/reveal`, { body: { file: l.demo?.videoAt ? 'video' : 'video-desktop' } });
        if (!/Windows/i.test(navigator.userAgent)) toast('Файл: ' + r.path);
        return;
      }
      case 'copy-shot': {
        const src = `/demo/${l.demo.slug}/phone.png?t=${l.demo.shotAt}`;
        try {
          const blob = await (await fetch(src)).blob();
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          toast('Картинка скопирована, вставьте её в чат');
        } catch {
          window.open(src, '_blank');
          toast('Скопировать не вышло, картинка открыта: сохраните её', 'err');
        }
        return;
      }
      case 'demo-keep': case 'demo-unkeep':
        upsert(await api(`/api/leads/${id}/demo/keep`, { body: { on: act === 'demo-keep' } }));
        toast(act === 'demo-keep' ? 'Оставлено, само не удалится' : 'Автоудаление включено');
        return;
      case 'publish': {
        busy3 = 'publish'; render();
        const out = await api(`/api/leads/${id}/demo/publish?verifyPublic=1`, { body: {} });
        busy3 = ''; upsert(out.lead); msg[id] = null;
        const checkedUrl = verifiedDemoUrl(out.lead?.demo);
        if (checkedUrl) copyText(checkedUrl);
        else toast('Демо сохранено локально. Публичная ссылка не подтверждена.', 'err');
        return;
      }
      case 'deal-save': {
        await saveDealInputs(l);
        toast('Условия сохранены');
        return;
      }
      case 'doc': {
        await saveDealInputs(l);
        busy3 = 'doc'; render();
        const out = await api(`/api/leads/${id}/doc`, { body: { kind: b.dataset.kind, part: b.dataset.part } });
        busy3 = ''; upsert(out.lead);
        window.open(out.url, '_blank');
        if (!out.pdf) toast('PDF не получился, открыта страница: сохраните её через Ctrl+P', 'err');
        return;
      }
      case 'price-doc': {
        // прайс общий для всех: собирается из Настроек (lib/pricelist.js)
        busy3 = 'price-' + b.dataset.kind; render();
        const out = await api('/api/pricelist/' + b.dataset.kind, { body: {} }).finally(() => { busy3 = ''; render(); });
        window.open(out.ok ? out.url : out.html, '_blank');
        if (!out.ok) toast(out.message, 'err');
        return;
      }
      case 'pay-add': {
        const amount = Number($('#pay-amount').value.replace(/\s/g, ''));
        if (!amount) return toast('Укажите сумму', 'err');
        const kind = $('#pay-kind').value;
        $('#pay-amount').value = $('#pay-amount').defaultValue;
        const rate = Number(l.deal?.support) || 0;
        b.disabled = true;
        await changeDeal(id, (d) => ({ payments: [...(d.payments || []), { at: Date.now(), amount, kind, ...(kind === 'support' && rate ? { months: Math.max(1, Math.round(amount / rate)) } : {}) }] }), { status: 'deal' });
        toast(`Оплата ${money(amount)} записана`);
        return;
      }
      case 'pay-del': {
        await changeDeal(id, (d) => ({ payments: (d.payments || []).filter((p) => p.id !== v) }));
        return;
      }
      case 'variant': variant = v; return loadMessage(v !== 'followup' && state.settings.has.ai && msg[id]?.ai);
      case 'regen': return loadMessage(!!state.settings.has.ai);
      case 'save-bot-draft': {
        const text=$('#msg-text')?.value ?? '';
        if(!text.trim()) return toast('Введите текст черновика','err');
        await api('/api/tgbot/draft',{body:{id:l.id,variant,text}});
        return toast('Сохранено на ПК. Личный бот получит текст при следующей синхронизации.');
      }
      case 'copy-msg': return copyText(curText());
      case 'vuln-copy': return copyText(vulnsOf(l).find((x) => x.id === v)?.say || '');
      case 'vuln-copy-all': return copyText(vulnsText(vulnsOf(l), l.name));
      case 'call-copy': return copyText(calls.get(callKey(l))?.text || '');
      case 'call-reload': calls.delete(callKey(l)); return render();
      case 'obj': objSel = objSel === v ? '' : v; return rerenderObj(l);
      case 'obj-copy': return copyText($('#obj-text')?.value || '');
      case 'obj-wa': window.open(`https://wa.me/${l.contacts.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent($('#obj-text')?.value || '')}`, '_blank'); return;
      case 'obj-tg': { const t = $('#obj-text')?.value || ''; await copyText(t, { quiet: true }); window.open(tgLink(l, t), '_blank'); toast('Текст скопирован, вставьте в чат'); return; }
      case 'open-wa': window.open(`https://wa.me/${l.contacts.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(curText())}`, '_blank'); return;
      case 'open-tg': await copyText(curText(), { quiet: true }); window.open(tgLink(l, curText()), '_blank'); toast('Текст скопирован, вставьте в чат'); return;
      case 'open-max': await copyText(curText()); window.open(/^https?:/i.test(l.contacts.max) ? l.contacts.max : 'https://max.ru/' + l.contacts.max, '_blank'); return;
      case 'open-vk': await copyText(curText()); window.open(/^https?:/i.test(l.contacts.vk) ? l.contacts.vk : 'https://vk.com/' + l.contacts.vk, '_blank'); return;
      case 'save-contacts': {
        const g = (k) => $('#c-' + k).value.trim();
        const upd = await patch(id, {
          verification: readVerification('c'),
          contacts: {
            phones: g('phones').split(/[,;]/).map((x) => x.trim()).filter(Boolean),
            website: g('website'), telegram: g('telegram').replace(/^@/, '').replace(/^.*t\.me\//, ''), whatsapp: g('whatsapp').replace(/\D/g, ''),
            vk: g('vk'), max: g('max'), instagram: g('instagram'), email: g('email'), other: l.contacts?.other || [],
          },
        });
        msg[id] = null;
        toast('Контакты сохранены');
        tab = 'overview'; render();
        return;
      }
      case 'send-promo': case 'send-phone': case 'send-desktop': case 'send-audit': return void (await sendAction(act, l));
      case 'unsure-no': return void (await drawerAction(act, l));
      case 'msgr-check': return void (await drawerAction(act, l));
      case 'auto-send-one': return void (await drawerAction(act, l, { text: curText() }));
      default:
        if (!act.startsWith('ord-') && !act.startsWith('care-')) return;
        if (act === 'ord-add') {
          b.dataset.text = $('#ord-new').value.trim();
          $('#ord-new').value = '';
        }
        await saveDealInputs(l);
        return void (await orderAction(b, l.id, { busy: (on) => { busy3 = on ? 'doc' : ''; if (id) render(); } }));
    }
  } catch (err) {
    b.disabled = false;
    busy2 = false;
    if (busy3) { busy3 = ''; render(); }
    toast(err.message, 'err');
  }
}

async function onChange(e) {
  if (e.target.dataset.act === 'status') {
    await patch(id, { status: e.target.value });
    toast('Статус обновлён');
  } else if (e.target.id === 'msg-tone' && id) {
    await setTone(e.target.value);
  } else if (id) await orderChange(e.target, id);
}
async function onBlur(e) {
  if (e.target.id === 'dr-notes') {
    const l = lead();
    if (l && e.target.value !== (l.notes || '')) await patch(id, { notes: e.target.value });
  }
  if (e.target.id === 'dr-owner') {
    const l = lead(), v = e.target.value.trim();
    if (l && v !== (ownerOf(l)?.full || '')) { await patch(id, { owner: v }); delete msg[id]; }
  }
}

// несохранённые поля условий не теряем, когда сразу жмут «Счёт»
async function saveDealInputs(l) {
  const el = $('#d-price');
  if (!el) return;
  const g = (k) => $('#d-' + k).value.replace(/\s/g, '');
  const next = { price: g('price'), prepay: g('prepay'), days: g('days'), support: g('support') };
  const d = l.deal || {};
  if (Object.entries(next).some(([k, v]) => String(d[k] ?? '') !== v)) await changeDeal(l.id, () => next);
}

// Глобальные действия карточек и таблиц
export function bindGlobalActions() {
  document.addEventListener('click', async (e) => {
    const phone = e.target.closest('[data-copy-phone]');
    if (phone) {
      e.preventDefault();
      const ok = await copyText(phone.dataset.copyPhone, { quiet: true });
      toast(ok ? 'Номер скопирован' : 'Не удалось скопировать номер', ok ? '' : 'err');
      return;
    }
    const stop = e.target.closest('[data-stop]');
    const b = e.target.closest('[data-act][data-id]');
    if (!b || b.closest('#drawer')) return;
    const act = b.dataset.act, lid = b.dataset.id;
    if (stop && act === 'open') return;
    if (act === 'open-detail' || (act === 'open' && !e.target.closest('a,button,input,select'))) {
      openDrawer(lid, 'overview', b.matches('[data-act="open-detail"],.mini') ? b : b.querySelector('[data-act="open-detail"]') || b);
    }
    else if (act === 'work') {
      e.stopPropagation();
      await patch(lid, { status: 'work' });
      toast('Взято в работу');
    } else if (act === 'demo') {
      e.stopPropagation();
      openBuilder(lid);
    } else if (act === 'enrich') {
      e.stopPropagation();
      enrichLead(lid);
    } else if (act === 'pin') {
      e.stopPropagation();
      const pinned = !state.leads.get(lid)?.pinned;
      try {
        await patch(lid, { pinned });
        toast(pinned ? 'Закреплено сверху' : 'Откреплено');
      } catch (err) {
        toast(err.message, 'err');
      }
    }
  });
}
