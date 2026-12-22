// Пульт Витрины в Telegram: меню, карточки заведений, поиск, настройки и уведомления.
// Работает, пока программа открыта на компьютере: бот сам спрашивает Telegram о новых сообщениях
// (long polling), белый адрес и открытые порты не нужны. Токен тот же, что для уведомлений (tgToken).
// Действия идут через тот же API, что у окна программы (http://127.0.0.1:PORT/api/...),
// поэтому всё работает одинаково: и из окна, и из бота.

import { DRAFT_LABELS, botDraftPack, saveLocalDraft } from './bot-draft-pack.js';
import { draftScreen } from './bot-draft-view.js';
import { botDue, botSentMask, dealSum, fmtPhone, isHot, phones, PRES, snapshot, tgUser, waNum } from './bot-snapshot.js';
import { contactBlock, sendContactList } from './bot-contacts.js';
import { botWork, OPEN_NOISE } from './bot-work.js';
import { planService } from './bot-search-plan.js';
import { verifiedDemoUrl } from './public-demo-record.js';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { randomInt } from 'node:crypto';
import * as store from './store.js';
import { STATUSES, GROUPS, PROVIDERS, SITE_FILTERS, KIND_LABEL } from './taxonomy.js';
import { followupDue } from './followup.js';
import { expireAt, expireDays } from './demo-expire.js';
import { AI_PROVIDERS } from './aiprov.js';
import { VERSION, cmpVersion } from './version.js';
import { status as updStatus } from './updater.js';
import { botOutreach } from './bot-outreach.js';
import { botVideo } from './bot-video.js';
import { botReply } from './bot-reply.js';
import { cloudBot, isCloud } from './cloud/bot.js';
import { settingOp, sharedLead, sharedSettings } from './cloud/ops.js';
import { botUpdate } from './bot-update.js';
import { HUB_VERSION } from './hubsrc.js';
import * as pwr from './power.js';
import { phoneFull, phoneHas } from '../public/js/phone-find.js';
import { isBlocked, usersReady } from './usage.js';
import * as autostart from './autostart.js';

const DAY = 864e5;
const PAGE = 8;
const STARTED = Date.now();
export { botSentMask, snapshot };

// ───────── состояние ─────────

const bot = {
  base: '', // адрес локального сервера
  shutdown: null,
  gen: 0, // номер запуска: старый цикл опроса сам останавливается
  running: false,
  username: '',
  error: '',
  offset: 0,
  ctl: null,
  wait: null, // чего ждём от пользователя текстом: { kind, id, msg }
  search: null, // идущий поиск
  draft: null, // настройки нового поиска
  found: [], // id найденных последним поиском
  pick: new Set(), // выбранные запросы при настройке поиска
  tmp: new Map(), // черновики ответов и вставленный текст
  locks: new Set(), // что уже делается: второе нажатие не запускает работу ещё раз
  mode: '', // 'vercel': бот живёт в сборщике, сообщения приходят через его базу; 'poll': опрос Telegram отсюда
  syncAt: 0,
  takeAt: 0,
};

const S = () => store.settings();
const NOTIFY_DEFAULT = { search: true, opens: true, inquiries: true, replies: true, digest: true, update: true, captcha: true, care: true, guard: true, outreach: true, scout: true };
const notifyOn = (k) => ({ ...NOTIFY_DEFAULT, ...(S().tgNotify || {}) })[k] !== false;
const apiBase = () => String(S().tgApi || process.env.TG_API || 'https://api.telegram.org').replace(/\/+$/, '');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
const plural = (n, a, b, c) => {
  const m = Math.abs(n) % 100, k = m % 10;
  return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c;
};
const fmtDate = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const fmtTime = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

import { ST_ICON } from './hubtg.js';
import * as relay from './hubrelay.js';
const stName = (id) => STATUSES.find((s) => s.id === id)?.name || id;

// ───────── Telegram API ─────────

async function tg(method, params = {}, { signal } = {}) {
  const tok = S().tgToken;
  if (!tok) throw new Error('Нет токена бота');
  const r = await fetch(`${apiBase()}/bot${tok}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  const j = await r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
  if (!j.ok) {
    const e = new Error(j.description || 'Telegram не ответил');
    e.code = j.error_code;
    throw e;
  }
  return j.result;
}

async function tgFile(method, field, name, buf, params = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  fd.append(field, new Blob([buf]), name);
  const r = await fetch(`${apiBase()}/bot${S().tgToken}/${method}`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || 'Telegram не принял файл');
  return j.result;
}

/** Несколько картинок одним сообщением: [[имя, данные], …] */
async function tgAlbum(files, caption) {
  const fd = new FormData();
  fd.append('chat_id', owner());
  fd.append('media', JSON.stringify(files.map(([name], i) => ({ type: 'photo', media: 'attach://' + name, ...(i ? {} : { caption }) }))));
  for (const [name, buf] of files) fd.append(name, new Blob([buf], { type: 'image/jpeg' }), name);
  const r = await fetch(`${apiBase()}/bot${S().tgToken}/sendMediaGroup`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || 'Telegram не принял картинки');
}

const owner = () => String(S().tgOwner || '');

/** Отправить сообщение владельцу. kb: массив рядов кнопок. */
export async function send(text, kb, extra = {}) {
  if (!owner() || !S().tgToken) return null;
  return tg('sendMessage', { chat_id: owner(), text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}), ...extra }).catch(() => null);
}

/** Показать экран: заменить сообщение с кнопками или прислать новое. */
async function show(msgId, text, kb) {
  const markup = { inline_keyboard: kb || [] };
  if (msgId) {
    try {
      return await tg('editMessageText', { chat_id: owner(), message_id: msgId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: markup });
    } catch (e) {
      if (/not modified/i.test(e.message)) return null;
    }
  }
  return send(text, kb);
}

// ───────── вызовы своей программы ─────────

async function local(p, { method = 'GET', body, raw = false, timeout = 300000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(bot.base + p, {
      method: body !== undefined && method === 'GET' ? 'POST' : method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    if (raw) return r;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || j.message || 'Ошибка ' + r.status);
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Программа долго не отвечает');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

const setSettings = (patch) => local('/api/settings', { method: 'PUT', body: patch });

// ───────── кнопки ─────────

const B = (text, data) => ({ text, callback_data: String(data).slice(0, 64) });
const U = (text, url) => ({ text, url });
const HOME = [B('🏠 Меню', 'm')];
const REPLY_KB = {
  keyboard: [[{ text: '🏠 Меню' }, { text: '🔍 Поиск' }], [{ text: '📇 База' }, { text: '🔁 Напомнить' }], [{ text: '▶️ Писать' }, { text: '💬 Сообщения' }]],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: 'Название заведения или команда',
};

// ───────── данные для экранов ─────────

function counts() {
  const leads = store.allLeads();
  const s = S();
  const by = Object.fromEntries(STATUSES.map((x) => [x.id, 0]));
  let due = 0, opensDay = 0, inq = 0, hot = 0;
  const now = Date.now();
  for (const l of leads) {
    by[l.status] = (by[l.status] || 0) + 1;
    const f = botDue(l, s);
    if (f && f <= now) due++;
    if (l.demo?.lastOpenAt && l.demo.opens > OPEN_NOISE && now - l.demo.lastOpenAt < DAY) opensDay++;
    if (l.seenInquiry === false) inq++;
    if (isHot(l)) hot++;
  }
  return { total: leads.length, by, due, opensDay, inq, hot };
}

function leadsFor(filter) {
  const s = S();
  const now = Date.now();
  let list = store.allLeads();
  if (filter === 'autoall' || filter === 'autotg') list = list.filter(l => (botSentMask(l) & (filter === 'autotg' ? 2 : 1)) !== 0);
  else if (filter === 'due') list = list.filter((l) => { const f = botDue(l, s); return f && f <= now; });
  else if (filter === 'hot') list = list.filter(isHot);
  else if (filter === 'found') list = bot.found.map((id) => store.getLead(id)).filter(Boolean);
  else if (filter === 'demo') list = list.filter((l) => l.demo?.publishedUrl);
  else if (filter === 'pinned') list = list.filter((l) => l.pinned);
  else if (filter !== 'all') list = list.filter((l) => l.status === filter);
  if (filter !== 'found') list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return list;
}

const FILTER_NAME = { autoall: 'Лиды · все каналы', autotg: 'Лиды · Telegram', pinned: 'Закреплённые', all: 'Вся база', due: 'Пора написать повторно', hot: 'Горячие: открыли демо, оставили заявку, ответили', found: 'Найдено последним поиском', demo: 'С опубликованным демо' };

// ───────── экраны ─────────

function mainScreen() {
  const c = counts();
  const st = (id) => (c.by[id] ? `${ST_ICON[id]} ${stName(id)}: <b>${c.by[id]}</b>` : '');
  const lines = [
    `🏪 <b>Витрина</b>  ·  v${esc(VERSION)}`,
    `<i>Компьютер ${esc(os.hostname())} на связи</i>`,
    '',
    `В базе <b>${c.total}</b> ${plural(c.total, 'заведение', 'заведения', 'заведений')}`,
  ];
  const sts = STATUSES.map((x) => st(x.id)).filter(Boolean).join('\n');
  if (sts) lines.push(sts);
  const alerts = [];
  if (c.due) alerts.push(`🔁 Пора написать повторно: <b>${c.due}</b>`);
  if (c.opensDay) alerts.push(`👀 Открыли демо за сутки: <b>${c.opensDay}</b>`);
  if (c.inq) alerts.push(`📥 Новые заявки с сайтов: <b>${c.inq}</b>`);
  if (bot.search) alerts.push('⏳ Идёт поиск');
  if (alerts.length) lines.push('', ...alerts);
  const u = updStatus();
  if (u.available && u.latest) lines.push('', `⬆️ Вышла версия ${esc(u.latest.version)}`);
  const kb = [
    [B('▶️ Писать по очереди', 'wq:all'), B('☀️ Кому первым', 'wq:top')],
    [B('💬 Сообщения', 'fd:all:0'), B('➕ Добавить', 'ad')],
    [B('🔍 Новый поиск', 'sr'), B('📇 База', 'L:all:0')],
    [B(`🔁 Пора написать${c.due ? ' · ' + c.due : ''}`, 'L:due:0'), B(`🔥 Горячие${c.hot ? ' · ' + c.hot : ''}`, 'L:hot:0')],
    [B('📨 Авторассылка', 'o'), B('📁 Лиды', 'L:autotg:0')],
    [B('🎨 Сделать демо', 'cd'), B('🤖 Ответ клиенту', 'ca')],
    [B('📦 Заказы', 'co'), B('📊 Статистика', 'cs')],
    [B('🔎 Найти по названию', 'fn')],
    [B('⚙️ Настройки', 'cfg'), B('💻 Программа', 'pc')],
    [B(u.available ? `⬆️ Обновить до ${u.latest.version}` : '🔄 Проверить обновление', 'pu')],
  ];
  if (usersReady()) kb.push([B('👥 Пользователи Витрины', 'us:0')]);
  if (bot.search) kb.unshift([B('⏳ Ход поиска', 'sp')]);
  return [lines.join('\n'), kb];
}

function listScreen(filter, page = 0) {
  const list = leadsFor(filter);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  page = Math.min(Math.max(0, page), pages - 1);
  const part = list.slice(page * PAGE, page * PAGE + PAGE);
  const title = FILTER_NAME[filter] || `${ST_ICON[filter] || ''} ${stName(filter)}`;
  const lines = [`📇 <b>${esc(title)}</b>`, `${list.length} ${plural(list.length, 'заведение', 'заведения', 'заведений')}${pages > 1 ? ` · стр. ${page + 1} из ${pages}` : ''}`];
  if (!list.length) lines.push('', filter === 'due' ? 'Никому писать повторно пока не нужно 👌' : 'Здесь пока пусто.');
  const kb = part.map((l) => [B(`${ST_ICON[l.status] || '•'} ${cut(l.name || 'без названия', 34)}${l.city ? ' · ' + cut(l.city, 14) : ''}`, `l:${l.id}:${filter}:${page}`)]);
  const nav = [];
  if (page > 0) nav.push(B('◀️', `L:${filter}:${page - 1}`));
  if (page < pages - 1) nav.push(B('▶️', `L:${filter}:${page + 1}`));
  if (nav.length) kb.push(nav);
  if (filter === 'autoall' || filter === 'autotg') {
    lines.push('', 'Только отправки, которые «Витрина» записала как успешные. Это список карточек в боте, не папка личных чатов Telegram.');
    kb.push([B(filter === 'autotg' ? '✓ Telegram' : 'Telegram', 'L:autotg:0'), B(filter === 'autoall' ? '✓ Все каналы' : 'Все каналы', 'L:autoall:0')]);
  }
  if (list.length) kb.push([B('▶️ Писать по очереди', `wq:${filter}`)], [B('📋 Контакты текстом', `ct:${filter}`)]);
  if (['all', ...STATUSES.map((x) => x.id)].includes(filter)) {
    const tabs = [['all', '📇 Все'], ...STATUSES.map((x) => [x.id, ST_ICON[x.id]])];
    kb.push(tabs.slice(0, 4).map(([id, t]) => B(id === filter ? `· ${t} ·` : t, `L:${id}:0`)));
    kb.push(tabs.slice(4).map(([id, t]) => B(id === filter ? `· ${t} ·` : t, `L:${id}:0`)));
  }
  kb.push(HOME);
  return [lines.join('\n'), kb];
}

/** Контакты заведений обычным текстом, порциями: по ним удобно писать вручную. */
function sendContacts(filter, after = '', n = 0) {
  return sendContactList({
    all: store.allLeads().map((l) => ({ i: l.id, ca: l.createdAt })),
    ids: leadsFor(filter).map((l) => l.id),
    filter, after, n,
    blocks: (ids) => ids.map((id) => contactBlock(store.getLead(id))),
    say: send,
  });
}

function cardScreen(id, back = bot.back || 'all:0') {
  const l = store.getLead(id);
  if (!l) return ['Этого заведения уже нет в базе.', [HOME]];
  const c = l.contacts || {};
  const s = S();
  const kind = KIND_LABEL?.[l.kind] || '';
  const lines = [`${ST_ICON[l.status] || ''} <b>${esc(l.name || 'без названия')}</b>`];
  const sub = [kind, l.city].filter(Boolean).join(' · ');
  if (sub) lines.push(`<i>${esc(sub)}</i>`);
  lines.push('');
  if (l.address) lines.push(`📍 ${esc(l.address)}`);
  if (l.rating) lines.push(`⭐ ${l.rating}${l.reviews ? ` · ${l.reviews} ${plural(l.reviews, 'отзыв', 'отзыва', 'отзывов')}` : ''}`);
  const pres = PRES[l.presence] || (c.website ? 'Есть сайт' : '');
  if (pres) lines.push(`🌐 ${pres}${c.website ? ': ' + esc(cut(c.website, 60)) : ''}`);
  for (const p of phones(l).slice(0, 3)) lines.push(`📞 ${esc(fmtPhone(p))}`);
  if (c.telegram) lines.push(`✈️ Telegram: ${/^\+?\d{10,}$/.test(tgUser(c.telegram)) ? '+' + waNum(c.telegram) : '@' + esc(tgUser(c.telegram))}`);
  if (c.whatsapp) lines.push(`💬 WhatsApp: +${esc(waNum(c.whatsapp))}`);
  if (c.vk) lines.push(`🔵 ВКонтакте: ${esc(cut(c.vk, 40))}`);
  if (c.email) lines.push(`✉️ ${esc(c.email)}`);
  lines.push('', `Статус: <b>${esc(stName(l.status))}</b>`);
  const touches = (l.touches || []).length;
  if (touches) lines.push(`Писали ${touches} ${plural(touches, 'раз', 'раза', 'раз')}, последний ${fmtDate(l.touches[touches - 1].at)}`);
  const due = botDue(l, s);
  if (due) lines.push(due <= Date.now() ? '🔁 <b>Пора написать повторно</b>' : `🔁 Напомнить ${fmtDate(due)}`);
  if (l.demo?.publishedUrl) lines.push(`🖥 Демо: ${esc(l.demo.publishedUrl)}${l.demo.opens ? ` · открыли ${l.demo.opens} ${plural(l.demo.opens, 'раз', 'раза', 'раз')}` : ''}`);
  else if (l.demo?.takenDown) lines.push(`🖥 Демо снято с Vercel ${fmtDate(l.demo.takenDown.at)}`);
  else if (l.demo?.slug) lines.push('🖥 Демо сохранено, ещё не опубликовано');
  const exp = expireAt(l, s);
  if (exp) lines.push(`⏳ Демо снимется с Vercel ${fmtDate(exp.at)}: ${WHY[exp.why]}`);
  const inq = l.inquiries || [];
  if (inq.length) {
    const last = inq[inq.length - 1];
    const f = last.f || {};
    lines.push(`📥 Заявок с демо: ${inq.length}, последняя ${fmtDate(last.at)}${f.name || f.phone ? ': ' + esc([f.name, f.phone].filter(Boolean).join(', ')) : ''}`);
  }
  if (dealSum(l)) lines.push(`🤝 Сделка: ${dealSum(l).toLocaleString('ru-RU')} ₽`);
  if (l.reply?.at) lines.push(`💬 Ответили ${fmtDate(l.reply.at)}: <i>${esc(cut(l.reply.text, 200))}</i>`);
  if (l.notes) lines.push('', `📝 ${esc(cut(l.notes, 500))}`);

  const kb = [];
  const ways = [];
  if (c.whatsapp) ways.push(U('💬 WhatsApp', `https://wa.me/${waNum(c.whatsapp)}`));
  if (c.telegram && tgUser(c.telegram)) ways.push(U('✈️ Telegram', /^\+?\d{10,}$/.test(tgUser(c.telegram)) ? `https://t.me/+${waNum(c.telegram)}` : `https://t.me/${tgUser(c.telegram)}`));
  if (l.links?.yandex) ways.push(U('🗺 Карты', l.links.yandex));
  else if (l.links?.dgis) ways.push(U('🗺 2ГИС', l.links.dgis));
  kb.push([B('🤖 Ответ клиенту', `ca:${id}`), B('📦 Заказ, счёт', `co:${id}`)]);
  kb.push([B('✍️ Тексты и ответы', `bm:${id}`), B('✏️ Изменить', `ce:l:${id}`)]);
  if (ways.length) kb.push(ways);
  const demoRow = [];
  if (!l.demo?.slug) demoRow.push(B('🎨 Сделать демо', `cd:${id}`));
  else {
    demoRow.push(B(l.demo.publishedUrl ? '🔄 Обновить на сайте' : '🚀 Опубликовать', `pb:${id}`));
    demoRow.push(B('📸 Скрин демо', `ds:${id}`), B('🎬 Видео', `vd:${id}`));
    kb.push([B('🎨 Сменить вид демо', `cd:${id}`)]);
  }
  kb.push(demoRow);
  if (exp) kb.push([B('✋ Не удалять демо', `xk:${id}`)]);
  else if (l.demo?.takenDown && !l.demo.publishedUrl) kb.push([B('↩️ Вернуть демо', `xr:${id}`)]);
  kb.push([B('🏷 Статус', `S:${id}`), B('✅ Написал', `tc:${id}`), B('📝 Заметка', `nt:${id}`)]);
  kb.push(...work().cardRows(id, { pi: l.pinned }));
  const more = [B('🔍 Найти контакты', `en:${id}`)];
  if (!l.demo?.slug) more.push(B('📄 PDF-аудит', `va:${id}`)); // у заведений с демо он рядом с видео
  if (c.website) more.push(B('📱 Сайт на телефоне', `mc:${id}`));
  more.push(B('🗑', `dl:${id}`));
  kb.push(more);
  const [f, p] = String(back).split(':');
  kb.push([B('⬅️ Назад', `L:${f || 'all'}:${p || 0}`), ...HOME]);
  return [lines.join('\n'), kb];
}

function statusScreen(id) {
  const l = store.getLead(id);
  if (!l) return ['Этого заведения уже нет в базе.', [HOME]];
  const kb = [];
  for (let i = 0; i < STATUSES.length; i += 2)
    kb.push(STATUSES.slice(i, i + 2).map((x) => B(`${x.id === l.status ? '✓ ' : ''}${ST_ICON[x.id]} ${x.name}`, `s:${id}:${x.id}`)));
  kb.push([B('⬅️ К карточке', `l:${id}`)]);
  return [`🏷 <b>${esc(l.name)}</b>\nВыберите статус:`, kb];
}

function statsScreen() {
  const c = counts();
  const leads = store.allLeads();
  const now = Date.now();
  const week = leads.filter((l) => now - (l.createdAt || 0) < 7 * DAY).length;
  const sentWeek = leads.reduce((n, l) => n + (l.touches || []).filter((t) => now - t.at < 7 * DAY).length, 0);
  const opens = leads.reduce((n, l) => n + (l.demo?.opens || 0), 0);
  const inq = leads.reduce((n, l) => n + (l.inquiries || []).length, 0);
  const deals = leads.filter((l) => l.status === 'deal');
  const sum = deals.reduce((n, l) => n + dealSum(l), 0);
  const sent = leads.filter((l) => (l.touches || []).length).length;
  const replied = leads.filter((l) => ['replied', 'deal'].includes(l.status)).length;
  const bar = (n, max) => {
    const w = max ? Math.round((n / max) * 10) : 0;
    return '▓'.repeat(w) + '░'.repeat(10 - w);
  };
  const max = Math.max(1, ...Object.values(c.by));
  const lines = [
    '📊 <b>Статистика</b>',
    '',
    ...STATUSES.map((x) => `<code>${bar(c.by[x.id] || 0, max)}</code> ${ST_ICON[x.id]} ${x.name}: ${c.by[x.id] || 0}`),
    '',
    `➕ Новых за неделю: <b>${week}</b>`,
    `📨 Сообщений за неделю: <b>${sentWeek}</b>`,
    `💬 Ответили: <b>${replied}</b> из ${sent}${sent ? ` (${Math.round((replied / sent) * 100)}%)` : ''}`,
    `👀 Открытий демо всего: <b>${opens}</b>`,
    `📥 Заявок с демо: <b>${inq}</b>`,
    `🤝 Сделок: <b>${deals.length}</b>${sum ? ` на ${sum.toLocaleString('ru-RU')} ₽` : ''}`,
  ];
  return [lines.join('\n'), [[B('🔄 Обновить', 'st'), ...HOME]]];
}

// ───────── поиск ─────────

function draft() {
  if (!bot.draft) {
    const s = S();
    const saved = s.tgSearch || {};
    bot.draft = {
      city: saved.city || s.defaultCity || 'Москва',
      queries: saved.queries?.length ? saved.queries : ['барбершоп'],
      limit: saved.limit || 50,
      siteFilter: saved.siteFilter || 'none',
      providers: saved.providers?.length ? saved.providers : [s.provider || 'yandex'],
    };
  }
  return bot.draft;
}
const saveDraft = () => store.updateSettings({ tgSearch: { ...bot.draft } });
const PROV_SETS = [['yandex'], ['2gis-web'], ['yandex', '2gis-web'], ['2gis']];
const provName = (ids) => ids.map((id) => PROVIDERS.find((p) => p.id === id)?.name || id).join(' + ');

function searchScreen() {
  const d = draft();
  const lines = [
    '🔍 <b>Новый поиск</b>',
    '',
    `🏙 Город: <b>${esc(d.city)}</b>`,
    `📂 Что ищем: <b>${esc(d.queries.join(', '))}</b>`,
    `🔢 Сколько: <b>${d.limit}</b> на запрос`,
    `🌐 Сайт: <b>${esc(SITE_FILTERS.find((f) => f.id === d.siteFilter)?.name || d.siteFilter)}</b>`,
    `🗺 Где: <b>${esc(provName(d.providers))}</b>`,
  ];
  if (bot.search) lines.push('', '⏳ Сейчас уже идёт поиск. Новый начнётся после него.');
  const kb = [
    [B('🏙 Город', 'sc'), B('📂 Что ищем', 'sg')],
    [B(`🔢 ${d.limit}`, 'sl'), B('🌐 Сайт', 'sf'), B('🗺 Где', 'sv')],
    [bot.search ? B('⏳ Ход поиска', 'sp') : B('▶️ Запустить поиск', 'go')],
    ...(bot.mode==='vercel' && bot.planHub ? [[B('🗓 План поиска', 'qp:open')]] : []),
    HOME,
  ];
  return [lines.join('\n'), kb];
}

function cityScreen() {
  const counts = new Map();
  for (const l of store.allLeads()) if (l.city) counts.set(l.city, (counts.get(l.city) || 0) + 1);
  const top = [...new Set([S().defaultCity, ...[...counts].sort((a, b) => b[1] - a[1]).map(([c]) => c)].filter(Boolean))].slice(0, 8);
  const kb = [];
  for (let i = 0; i < top.length; i += 2) kb.push(top.slice(i, i + 2).map((c) => B(c, 'sC:' + c)));
  kb.push([B('⬅️ Назад', 'sr')]);
  return ['🏙 <b>Город</b>\nВыберите из списка или просто напишите название сообщением.', kb];
}

function groupsScreen() {
  const kb = [];
  for (let i = 0; i < GROUPS.length; i += 2) kb.push(GROUPS.slice(i, i + 2).map((g, j) => B(g.name, 'sG:' + (i + j))));
  kb.push([B('✅ Готово', 'sr')]);
  return [`📂 <b>Что ищем</b>\nСейчас: ${esc(draft().queries.join(', '))}\n\nВыберите нишу или напишите свой запрос сообщением.`, kb];
}

function queriesScreen(gi) {
  const g = GROUPS[gi];
  if (!g) return groupsScreen();
  const d = draft();
  const kb = [];
  for (let i = 0; i < g.queries.length; i += 2)
    kb.push(g.queries.slice(i, i + 2).map((q, j) => B(`${d.queries.includes(q) ? '✅ ' : ''}${q}`, `sQ:${gi}:${i + j}`)));
  kb.push([B('⬅️ Ниши', 'sg'), B('✅ Готово', 'sr')]);
  return [`📂 <b>${esc(g.name)}</b>\nОтметьте, что искать (можно несколько):`, kb];
}

// поиск одного заведения по номеру: фильтры и город не нужны, смотрим сразу на обеих картах
const phonePlan = (tel) => ({ ...draft(), find: tel, queries: [fmtPhone(tel)], city: 'вся Россия', providers: ['yandex', '2gis-web'] });

async function startSearch(msgId, confirmedPlan=null) {
  if (bot.search) return confirmedPlan ? false : show(msgId, ...searchProgress());
  const d = confirmedPlan || draft();
  if (!confirmedPlan) saveDraft();
  const ctl = new AbortController();
  const sr = (bot.search = { d: { ...d, queries: [...d.queries] }, ctl, msgId, stats: { seen: 0, kept: 0, added: 0 }, status: 'Запускаю…', ids: [], at: Date.now(), lastEdit: 0, captcha: '' });
  const m = await show(msgId, ...searchProgress());
  sr.msgId = m?.message_id || msgId;
  runSearchStream(sr).catch((e) => {
    sr.error = e.message;
  }).finally(async () => {
    bot.search = null;
    bot.found = sr.ids;
    const st = sr.stats;
    if (sr.d.find && !sr.ctl.signal.aborted) {
      if (sr.ids.length === 1) return show(sr.msgId, ...cardScreen(sr.ids[0]));
      const tel = esc(sr.d.queries[0]);
      const why = sr.error ? '\n\n⚠️ ' + esc(sr.error) : '';
      if (!sr.ids.length) return show(sr.msgId, `${sr.error ? 'Не удалось проверить номер' : sr.blocked ? 'Заведение нашлось, но оно у вас в чёрном списке. Номер' : 'На картах нет заведения с номером'} ${tel}.${why}`, [[B('🔁 Ещё раз', 'fp:' + sr.d.find), ...HOME]]);
      return show(sr.msgId, `🔎 По номеру ${tel} нашлось: ${sr.ids.length}${why}`, [...sr.ids.slice(0, 10).map((id) => store.getLead(id)).filter(Boolean).map((l) => [B(cut(l.name, 34) + (l.city ? ' · ' + cut(l.city, 14) : ''), `l:${l.id}`)]), HOME]);
    }
    const text = [
      sr.ctl.signal.aborted ? '⏹ <b>Поиск остановлен</b>' : sr.error ? '⚠️ <b>Поиск прервался</b>' : '✅ <b>Поиск закончен</b>',
      `${esc(sr.d.queries.join(', '))} · ${esc(sr.d.city)}`,
      '',
      `Просмотрено: ${st.seen || 0}`,
      `Подошло: ${st.kept || 0}`,
      `Новых в базе: <b>${sr.ids.length}</b>`,
      sr.error ? '\n' + esc(sr.error) : '',
    ].join('\n');
    const kb = [];
    if (sr.ids.length) kb.push([B(`📇 Показать найденные (${sr.ids.length})`, 'L:found:0')]);
    kb.push([B('🔍 Ещё поиск', 'sr'), ...HOME]);
    await show(sr.msgId, text, kb);
    // отдельным сообщением, чтобы пришло уведомление на телефон
    if (notifyOn('search') && !sr.ctl.signal.aborted) await send(`🔔 Поиск «${esc(cut(sr.d.queries.join(', '), 60))}» закончен: новых ${sr.ids.length}`, null, { reply_markup: REPLY_KB });
  });
  return true;
}

function searchProgress() {
  const sr = bot.search;
  if (!sr) return ['Поиск сейчас не идёт.', [[B('🔍 Новый поиск', 'sr'), ...HOME]]];
  const st = sr.stats;
  const mins = Math.floor((Date.now() - sr.at) / 60000);
  const lines = [
    '⏳ <b>Идёт поиск</b>',
    `${esc(sr.d.queries.join(', '))} · ${esc(sr.d.city)}`,
    '',
    `Просмотрено: <b>${st.seen || 0}</b>`,
    `Подошло: <b>${st.kept || 0}</b>`,
    `Новых в базе: <b>${sr.ids.length}</b>`,
    '',
    `<i>${esc(sr.status)}</i>`,
    mins ? `<i>Идёт ${mins} мин</i>` : null,
  ];
  if (sr.captcha) lines.push('', `🧩 <b>${esc(sr.captcha)}</b>`, 'Решите проверку в окне браузера на компьютере, поиск продолжится сам.');
  return [lines.filter((x) => x !== null).join('\n'), [[B('🔄 Обновить', 'sp'), B('⏹ Остановить', 'sx')], HOME]];
}

async function runSearchStream(sr) {
  const d = sr.d;
  const r = await fetch(bot.base + '/api/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cities: [d.city], queries: d.queries, limit: d.limit, siteFilter: d.siteFilter, providers: d.providers, provider: d.providers[0], fromBot: true, ...(d.find ? { find: d.find } : {}), ...(d.plannedSearch ? {target:d.target,noBooking:d.noBooking,plannedSearch:true,checkSites:false} : {}) }),
    signal: sr.ctl.signal,
  });
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (e) {
      if (sr.ctl.signal.aborted) return;
      throw e;
    }
    if (chunk.done) break;
    buf += dec.decode(chunk.value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; }
      await onSearchEvent(sr, ev);
    }
  }
}

async function onSearchEvent(sr, ev) {
  if (ev.type === 'progress') {
    Object.assign(sr.stats, { seen: ev.seen, kept: ev.kept, added: ev.added });
    sr.status = `«${ev.query}», ${ev.city}`;
  } else if (ev.type === 'status' || ev.type === 'notice') sr.status = ev.message;
  else if (ev.type === 'lead') {
    if ((ev.fresh || sr.d.find) && ev.lead?.id && !sr.ids.includes(ev.lead.id)) sr.ids.push(ev.lead.id);
  } else if (ev.type === 'captcha') {
    sr.captcha = ev.message;
    if (notifyOn('captcha')) await send(`🧩 <b>Карты просят проверку</b>\n${esc(ev.message)}\nПодойдите к компьютеру и решите её в окне браузера.`);
  } else if (ev.type === 'error') {
    sr.error = ev.message;
  } else if (ev.type === 'done') {
    Object.assign(sr.stats, { seen: ev.seen, kept: ev.kept, added: ev.added });
    sr.blocked = !!ev.skippedBy?.blocked;
    return;
  }
  if (ev.type !== 'captcha' && sr.captcha && ev.type === 'progress') sr.captcha = '';
  if (Date.now() - sr.lastEdit > 4000) {
    sr.lastEdit = Date.now();
    await show(sr.msgId, ...searchProgress());
  }
}

// ───────── настройки ─────────

const onOff = (v) => (v ? '✅' : '▫️');

function settingsScreen() {
  const s = S();
  const ai = AI_PROVIDERS.find((p) => p.id === s.aiProvider);
  const lines = [
    '⚙️ <b>Настройки</b>',
    '',
    `🏙 Город по умолчанию: <b>${esc(s.defaultCity || '—')}</b>`,
    `⭐ Рейтинг от <b>${s.minRating}</b>, отзывов от <b>${s.minReviews}</b>`,
    `🔁 Повтор через <b>${s.followupDays}</b> ${plural(s.followupDays, 'день', 'дня', 'дней')}, не больше <b>${s.followupMax}</b>`,
    `🤖 Нейросеть: <b>${esc(ai?.name || s.aiProvider)}</b>`,
    `👤 Подпись: <b>${esc(s.senderName || '—')}</b>${s.senderContact ? ', ' + esc(s.senderContact) : ''}`,
    `💰 Сайт от <b>${Number(s.priceFrom || 0).toLocaleString('ru-RU')} ₽</b>`,
  ];
  const kb = [
    [B('🔔 Уведомления', 'cN'), B('✉️ Сообщения', 'cM')],
    [B('🔍 Поиск', 'cS'), B('🎨 Демо-сайты', 'cD')],
    [B('🤖 Нейросеть', 'cA'), B('👤 Обо мне', 'cP')],
    [B('🧾 Реквизиты, цены и всё остальное', 'ce')],
    HOME,
  ];
  return [lines.join('\n'), kb];
}

function notifyScreen() {
  const n = { ...NOTIFY_DEFAULT, ...(S().tgNotify || {}) };
  const h = S().tgDigestHour ?? 9;
  const hubTg = !!S().hubState?.tg;
  const lines = [
    '🔔 <b>Уведомления</b>',
    'Что бот присылает сам, пока компьютер включён.',
    hubTg ? '\n<i>Открытия демо и заявки уже присылает сборщик в Vercel, даже когда компьютер выключен. Бот их не дублирует.</i>' : '',
  ];
  const t = (k, label) => B(`${onOff(n[k])} ${label}`, 'cn:' + k);
  const kb = [
    [t('search', 'Поиск закончен')],
    [t('captcha', 'Картам нужна проверка')],
    [t('care', 'Обслуживание: оплата и сайты клиентов')],
    [t('guard', 'Рассылка: риск для аккаунта')],
    [t('outreach', 'Рассылка закончилась или ждёт')],
    [t('scout', 'Новые заведения и свежие жалобы')],
    [t('opens', 'Открыли демо'), t('inquiries', 'Заявка с сайта')],
    [t('digest', `Утренняя сводка в ${h}:00`)],
    [B('🕘 −1 час', 'ch:-1'), B('🕘 +1 час', 'ch:1')],
    [t('update', 'Новая версия программы')],
    [B('⬅️ Настройки', 'cfg'), ...HOME],
  ];
  return [lines.filter(Boolean).join('\n'), kb];
}

function msgSettingsScreen() {
  const s = S();
  const lines = [
    '✉️ <b>Сообщения</b>',
    '',
    `${onOff(s.linkFirst)} Ссылка на демо сразу в первом сообщении`,
    `${onOff(s.shortMsg)} Коротко: одна-две фразы`,
    `🔁 Повтор через <b>${s.followupDays}</b> ${plural(s.followupDays, 'день', 'дня', 'дней')}`,
    `🔢 Повторов не больше <b>${s.followupMax}</b>`,
  ];
  const kb = [
    [B(`${onOff(s.linkFirst)} Ссылка сразу`, 'cT:linkFirst'), B(`${onOff(s.shortMsg)} Коротко`, 'cT:shortMsg')],
    [B('🔁 −1 день', 'cI:followupDays:-1'), B('🔁 +1 день', 'cI:followupDays:1')],
    [B('🔢 −1 повтор', 'cI:followupMax:-1'), B('🔢 +1 повтор', 'cI:followupMax:1')],
    [B('⬅️ Настройки', 'cfg'), ...HOME],
  ];
  return [lines.join('\n'), kb];
}

function searchSettingsScreen() {
  const s = S();
  const d = draft();
  const lines = [
    '🔍 <b>Поиск по умолчанию</b>',
    '',
    `🏙 Город: <b>${esc(s.defaultCity || '—')}</b>`,
    `🗺 Где искать: <b>${esc(provName(d.providers))}</b>`,
    `⭐ Рейтинг от <b>${s.minRating}</b>`,
    `💬 Отзывов от <b>${s.minReviews}</b>`,
  ];
  const kb = [
    [B('🏙 Сменить город', 'cC'), B('🗺 Где искать', 'sv:c')],
    [B('⭐ −0.1', 'cF:minRating:-0.1'), B('⭐ +0.1', 'cF:minRating:0.1')],
    [B('💬 −5', 'cI:minReviews:-5'), B('💬 +5', 'cI:minReviews:5')],
    [B('⬅️ Настройки', 'cfg'), ...HOME],
  ];
  return [lines.join('\n'), kb];
}

function demoSettingsScreen() {
  const s = S();
  const lines = [
    '🎨 <b>Демо-сайты</b>',
    '',
    `${onOff(s.autoPublish)} Сразу публиковать на Vercel`,
    `${onOff(s.showRibbon)} Плашка «это демо» на сайте`,
    `${onOff(s.demoExpire)} Снимать с Vercel, если клиент ${expireDays(s)} ${plural(expireDays(s), 'день', 'дня', 'дней')} молчит или отказал`,
    `💰 Цена сайта от <b>${Number(s.priceFrom || 0).toLocaleString('ru-RU')} ₽</b>`,
    `🛠 Поддержка <b>${Number(s.priceSupport || 0).toLocaleString('ru-RU')} ₽</b> в месяц`,
    s.vercelToken ? null : '\n⚠️ Токен Vercel не добавлен: публиковать некуда. Добавьте его в программе: Настройки, «Демо-сайты».',
  ];
  const kb = [
    [B(`${onOff(s.autoPublish)} Автопубликация`, 'cT:autoPublish'), B(`${onOff(s.showRibbon)} Плашка`, 'cT:showRibbon')],
    [B(`${onOff(s.demoExpire)} Автоудаление`, 'cT:demoExpire'), B('−1 день', 'cI:demoExpireDays:-1'), B('+1 день', 'cI:demoExpireDays:1')],
    [B('💰 Цена сайта', 'cV:priceFrom'), B('🛠 Цена поддержки', 'cV:priceSupport')],
    [B('⬅️ Настройки', 'cfg'), ...HOME],
  ];
  return [lines.filter((x) => x !== null).join('\n'), kb];
}

function aiScreen() {
  const s = S();
  const lines = ['🤖 <b>Нейросеть</b>', 'Кто пишет сообщения и тексты для демо. Ключи добавляются в программе на компьютере.', ''];
  const kb = [];
  for (const p of AI_PROVIDERS) {
    const has = !!s[p.keyField];
    lines.push(`${p.id === s.aiProvider ? '👉' : has ? '▫️' : '🔒'} ${esc(p.name)}${has ? '' : ' (нет ключа)'}${p.id === s.aiProvider && s.aiModels?.[p.id] ? ', модель ' + esc(s.aiModels[p.id]) : ''}`);
    if (has) kb.push([B(`${p.id === s.aiProvider ? '✓ ' : ''}${p.name}`, 'cP:' + p.id)]);
  }
  kb.push([B('🧪 Проверить', 'cAt')]);
  kb.push([B('⬅️ Настройки', 'cfg'), ...HOME]);
  return [lines.join('\n'), kb];
}

function meScreen() {
  const s = S();
  return [
    ['👤 <b>Обо мне</b>', 'Подставляется в сообщения, счета и договоры.', '', `Имя: <b>${esc(s.senderName || '—')}</b>`, `Контакт: <b>${esc(s.senderContact || '—')}</b>`].join('\n'),
    [[B('✏️ Имя', 'cV:senderName'), B('✏️ Контакт', 'cV:senderContact')], [B('⬅️ Настройки', 'cfg'), ...HOME]],
  ];
}

// ───────── программа ─────────

const video = botVideo({
  local, show, send,
  lead: (id) => store.getLead(id),
  dir: (slug) => path.join(store.SITES_DIR, slug),
  exists: (f) => fs.existsSync(f),
  size: (f) => fs.statSync(f).size,
  sendVideo: (f, params) => tgFile('sendVideo', 'video', path.basename(f), fs.readFileSync(f), { chat_id: owner(), ...params }),
  sendDoc: async (url, name, params) => tgFile('sendDocument', 'document', name, Buffer.from(await (await local(url, { raw: true })).arrayBuffer()), { chat_id: owner(), ...params }),
});
const reply = botReply({
  local, show, send,
  lead: (id) => store.getLead(id),
  patch: (id, p) => store.patchLead(id, p),
  wait: (w) => { bot.wait = w; },
});
const outreach = botOutreach({ local, show, leads: leadsFor });
const updater = botUpdate({
  local, show, send,
  status: updStatus,
  version: VERSION,
  busy: () => [bot.search && 'Идёт поиск', video.busy() && 'Записывается видео'].filter(Boolean).join(', '),
  leave: async () => { if (bot.mode === 'vercel') await syncSnapshot(true).catch(() => {}); },
  get: () => S().updating,
  set: (x) => store.updateSettings({ updating: x }),
  hubOld: () => !!S().hubUrl && (Number(S().hubVersion) || 0) < HUB_VERSION,
});

// ───────── питание компьютера ─────────

const POWER = {
  off: ['⏻', 'Выключить', 'Выключить компьютер?', 'выключится'],
  reboot: ['🔄', 'Перезагрузить', 'Перезагрузить компьютер?', 'перезагрузится'],
  sleep: ['🌙', 'Сон', 'Отправить компьютер в сон?', 'уснёт'],
};
const POWER_TTL = 120e3; // подтверждение живёт две минуты: старая кнопка в переписке компьютер не выключит
let powerTimer = null;

function powerScreen(what) {
  if (!pwr.supported()) return ['Управлять питанием можно только на Windows.', [[B('⬅️ Программа', 'pc'), ...HOME]]];
  if (!POWER[what]) return [`🖥 <b>Компьютер ${esc(os.hostname())}</b>\n\nЧто сделать?`, [[B('⏻ Выключить', 'pw:off'), B('🔄 Перезагрузить', 'pw:reboot')], [B('🌙 Сон', 'pw:sleep')], [B('⬅️ Программа', 'pc'), ...HOME]]];
  const [icon, name, ask] = POWER[what];
  const lines = [`${icon} <b>${ask}</b>`, ''];
  if (what === 'sleep') lines.push('Открытые программы останутся как есть. Разбудить его можно с телефона через роутер, если это настроено.');
  else lines.push('Открытые программы закроются, несохранённое в них пропадёт.');
  if (bot.search) lines.push('⚠️ Идёт поиск, он прервётся.');
  if (video.busy()) lines.push('⚠️ Записывается видео, запись прервётся.');
  lines.push('Если идёт рассылка, поставлю её на паузу, очередь сохранится.');
  return [lines.join('\n'), [[B(`${icon} Да, ${name.toLowerCase()}`, `pW:${what}:${Date.now().toString(36)}`), B('Нет', 'pw')]]];
}

async function powerGo(msgId, what, stamp) {
  if (!POWER[what] || !(Date.now() - parseInt(stamp, 36) < POWER_TTL)) { await show(msgId, ...powerScreen(what)); return 'Подтвердите ещё раз'; }
  if (powerTimer) return 'Уже выполняю';
  const o = await local('/api/outreach').catch(() => null);
  if (o?.send?.running && !o.send.manuallyPaused) await local('/api/outreach/send/pause', { method: 'POST', body: {} });
  // бот на Vercel должен сразу перейти на копию базы, иначе первую минуту кнопки уходили бы в никуда
  const leave = async () => { if (bot.mode === 'vercel') { await syncSnapshot(true).catch(() => {}); await relay.goodbye(); } };
  if (what === 'sleep') {
    await show(msgId, '🌙 Компьютер засыпает.' + (bot.mode === 'vercel' ? ' База и карточки в боте доступны и дальше.' : ''), [HOME]);
    powerTimer = setTimeout(async () => { await leave(); await pwr.power('sleep').catch((e) => send('⚠️ ' + esc(e.message))); powerTimer = null; if (bot.mode === 'vercel') await relay.heartbeat(true).catch(() => {}); /* проснулись */ }, 1500);
    return '';
  }
  await pwr.power(what);
  // за 15 секунд до конца отменять уже поздно: прощаемся и ждём Windows
  powerTimer = setTimeout(async () => {
    await show(msgId, `${POWER[what][0]} Компьютер сейчас ${POWER[what][3]}.`, [HOME]).catch(() => {});
    powerTimer = null;
    await stopBot();
    // Windows могла и не выключиться (отменили за компьютером): через несколько минут бот вернётся
    setTimeout(() => restartBot().catch(() => {}), 5 * 60e3).unref?.();
  }, Number(process.env.VITRINA_POWER_WAIT) || (pwr.DELAY - 15) * 1000);
  await show(msgId, `${POWER[what][0]} Компьютер ${POWER[what][3]} через минуту.`, [[B('✋ Отменить', 'pC')]]);
  return '';
}

async function powerCancel(msgId) {
  if (!powerTimer) { await show(msgId, ...powerScreen()); return 'Отменять уже нечего'; }
  await pwr.power('cancel');
  clearTimeout(powerTimer);
  powerTimer = null;
  await show(msgId, '✋ Отменил, компьютер работает дальше.\nЕсли шла рассылка, она на паузе: продолжить можно в «Авторассылке».', [[B('📨 Авторассылка', 'o')], HOME]);
  return '';
}

async function pcScreen() {
  const auto = await autostart.status().catch(() => ({ supported: false }));
  const u = updStatus();
  const up = Math.floor((Date.now() - STARTED) / 60000);
  const upText = up < 60 ? `${up} мин` : `${Math.floor(up / 60)} ч ${up % 60} мин`;
  const backups = (() => { try { return store.listBackups().length; } catch { return 0; } })();
  const lines = [
    '💻 <b>Программа</b>',
    '',
    `Версия: <b>${esc(VERSION)}</b>`,
    `Компьютер: <b>${esc(os.hostname())}</b>`,
    `Работает: ${upText}`,
    `Резервных копий базы: ${backups}`,
  ];
  if (u.available && u.latest) lines.push('', `⬆️ Доступна версия <b>${esc(u.latest.version)}</b>`);
  else if (u.checkedAt) lines.push('', `Обновлений нет, проверено в ${fmtTime(u.checkedAt)}`);
  if (u.download?.state === 'loading') lines.push(`Скачиваю: ${Math.round(((u.download.got || 0) / (u.download.total || 1)) * 100)}%`);
  const kb = [];
  kb.push([B(u.available ? `⬆️ Обновить до ${u.latest.version}` : '🔄 Проверить обновление', 'pu'), B('📊 База в Excel', 'px')]);
  kb.push([B('💾 Копия базы', 'pk'), B('🖥 Открыть на ПК', 'po')]);
  if (pwr.supported()) kb.push([B('🖥 Выключить, сон, перезагрузка', 'pw')]);
  if (auto.supported) kb.push([B(`${onOff(auto.on)} Запускать вместе с Windows`, 'pA')]);
  kb.push([B('🔕 Отвязать бота', 'pq'), B('⏻ Закрыть Витрину', 'pZ')]);
  kb.push(HOME);
  return [lines.join('\n'), kb];
}

// ───────── обработка ─────────

async function handleCallback(q) {
  const data = q.data || '';
  const msgId = q.message?.message_id;
  let toast = '';
  const ans = (text, alert = false) => tg('answerCallbackQuery', { callback_query_id: q.id, text: text || undefined, show_alert: alert }).catch(() => {});
  const [cmd, a, b2, c3] = data.split(':');
  try {
    if (isCloud(data)) {
      // «часики» на кнопке убираем сразу: демо и ответ нейросети готовятся до минуты
      if (/^c(d:[^:]+:|a:|o:[^:]+:(b|d:))/.test(data)) await ans();
      const t = await cloud(msgId).handle(data);
      return ans(cut(t, 190));
    }
    switch (cmd) {
      case 'm': await show(msgId, ...mainScreen()); break;
      case 'L': await show(msgId, ...listScreen(a || 'all', Number(b2) || 0)); break;
      case 'ct': await sendContacts(a || 'all', b2, Number(c3) || 0); break;
      case 'l': if (b2) bot.back = `${b2}:${c3 || 0}`; await show(msgId, ...cardScreen(a)); break;
      case 'S': await show(msgId, ...statusScreen(a)); break;
      case 's': {
        await local(`/api/leads/${a}`, { method: 'PATCH', body: { status: b2 } });
        toast = 'Статус: ' + stName(b2);
        await show(msgId, ...cardScreen(a));
        break;
      }
      case 'tc': {
        await local(`/api/leads/${a}/touch`, { method: 'POST', body: { variant: store.getLead(a)?.lastVariant || 'demo' } });
        toast = 'Отметил: написали';
        await show(msgId, ...cardScreen(a));
        break;
      }
      case 'nt': {
        bot.wait = { kind: 'note', id: a, msg: msgId };
        const l = store.getLead(a);
        await send(`📝 Напишите заметку для «${esc(l?.name || '')}» одним сообщением.${l?.notes ? '\n\nСейчас:\n' + esc(cut(l.notes, 800)) : ''}`, [[B('Отмена', 'x')]]);
        break;
      }
      case 'bm': case 'br': case 'bd': case 'bu': {
        const l=store.getLead(a);
        const card=l?{n:l.name,dr:botDraftPack(l,S()),du:verifiedDemoUrl(l.demo)}:null;
        const [txt,kb]=draftScreen(a,card,cmd,b2,c3,DRAFT_LABELS,'');
        const res=await show(msgId,txt,kb);
        if (!res && kb.some(row=>row.some(b=>b.copy_text))) {
          await show(msgId,txt,kb.map(row=>row.filter(b=>!b.copy_text)).filter(row=>row.length));
        }
        break;
      }
      case 'w': {
        await ans('Пишу сообщение…');
        const l = store.getLead(a);
        const r = await local(`/api/leads/${a}/ready-message`, { timeout: 60000 });
        const c = l?.contacts || {};
        const t = encodeURIComponent(r.text);
        const kb = [];
        const row = [];
        if (c.whatsapp) row.push(U('💬 Отправить в WhatsApp', `https://wa.me/${waNum(c.whatsapp)}?text=${t}`));
        const u = tgUser(c.telegram);
        if (u && !/^\+?\d{10,}$/.test(u)) row.push(U('✈️ В Telegram', `https://t.me/${u}?text=${t}`));
        if (row.length) kb.push(row);
        kb.push([B('✅ Отправил', `tc:${a}`), B('🔄 Другой текст', `w2:${a}`)]);
        kb.push([B('⬅️ К карточке', `l:${a}`)]);
        await send(`✍️ <b>${esc(l?.name || '')}</b>${r.variant === 'followup' ? ' · повторное' : ''}\n<i>Нажмите на текст, чтобы скопировать</i>\n\n<code>${esc(r.text)}</code>`, kb);
        return;
      }
      case 'w2': {
        await ans('Пишу другой вариант…');
        const l = store.getLead(a);
        const order = ['demo', 'problem', 'auto', 'mix'];
        const next = order[(order.indexOf(l?.lastVariant) + 1) % order.length] || 'demo';
        const r = await local(`/api/leads/${a}/message`, { method: 'POST', body: { variant: next }, timeout: 60000 });
        const c = l?.contacts || {};
        const t = encodeURIComponent(r.text);
        const row = [];
        if (c.whatsapp) row.push(U('💬 Отправить в WhatsApp', `https://wa.me/${waNum(c.whatsapp)}?text=${t}`));
        const u = tgUser(c.telegram);
        if (u && !/^\+?\d{10,}$/.test(u)) row.push(U('✈️ В Telegram', `https://t.me/${u}?text=${t}`));
        await send(`✍️ <b>${esc(l?.name || '')}</b> · другой подход\n\n<code>${esc(r.text)}</code>`, [...(row.length ? [row] : []), [B('✅ Отправил', `tc:${a}`), B('🔄 Ещё', `w2:${a}`)], [B('⬅️ К карточке', `l:${a}`)]]);
        return;
      }
      case 'dm': {
        await ans('Делаю демо, это до минуты…');
        const l = store.getLead(a);
        const m = await send(`🎨 Делаю демо для «${esc(l?.name || '')}»…`);
        const r = await local(`/api/leads/${a}/demo`, { method: 'POST', body: {}, timeout: 180000 });
        const s = await local(`/api/leads/${a}/demo`, { method: 'PUT', body: { config: r.config, publish: true }, timeout: 120000 });
        const text = s.publishedUrl
          ? `✅ Демо готово и опубликовано:\n${esc(s.publishedUrl)}`
          : `✅ Демо готово.${s.publishError ? '\nНе опубликовалось: ' + esc(s.publishError) : '\nЧтобы выложить его в интернет, нажмите «Опубликовать».'}`;
        await show(m?.message_id, text + (r.aiError ? `\n<i>Тексты взяты из шаблона: ${esc(r.aiError)}</i>` : ''), [[B('📸 Скрин', `ds:${a}`), B('⬅️ К карточке', `l:${a}`)]]);
        return;
      }
      case 'pb': {
        await ans('Публикую…');
        const r = await local(`/api/leads/${a}/demo/publish`, { method: 'POST', body: {}, timeout: 120000 });
        await send(`🚀 Опубликовано:\n${esc(r.url)}`, [[U('Открыть', r.url), B('⬅️ К карточке', `l:${a}`)]]);
        return;
      }
      case 'ds': {
        await ans('Снимаю демо…');
        const l = store.getLead(a);
        await local(`/api/leads/${a}/demo/shot`, { method: 'POST', body: {}, timeout: 120000 });
        const file = (n) => fs.readFileSync(path.join(store.SITES_DIR, store.getLead(a).demo.slug, n));
        const caption = `📸 ${cut(l?.name || '', 100)}${l?.demo?.publishedUrl ? '\n' + l.demo.publishedUrl : ''}`;
        await tgAlbum([['phone.jpg', file('shot-phone.jpg')], ['desktop.jpg', file('shot-desktop.jpg')]], caption);
        return;
      }
      case 'mc': {
        await ans('Проверяю сайт на телефоне, до минуты…');
        const r = await local(`/api/leads/${a}/mobile`, { method: 'POST', body: {}, timeout: 180000 });
        const issues = r.mobile?.issues || r.site?.issues || [];
        const list = issues.slice(0, 8).map((x) => '• ' + esc(x.t || x.title || x)).join('\n');
        await send(`📱 <b>${esc(r.name || '')}</b>: сайт на телефоне\n\n${list || 'Серьёзных проблем не нашёл 👍'}`, [[B('⬅️ К карточке', `l:${a}`)]]);
        return;
      }
      case 'en': {
        await ans('Ищу мессенджеры и подробности…');
        await local(`/api/leads/${a}/enrich`, { method: 'POST', body: {}, timeout: 180000 });
        await show(msgId, ...cardScreen(a));
        toast = '';
        return;
      }
      case 'dl': {
        const l = store.getLead(a);
        await show(msgId, `🗑 Удалить «${esc(l?.name || '')}»?\nВместе с ним удалится демо-сайт, в том числе с Vercel.`, [[B('Да, удалить', `DL:${a}`), B('Нет', `l:${a}`)]]);
        break;
      }
      case 'DL': {
        await local(`/api/leads/${a}`, { method: 'DELETE' });
        toast = 'Удалено';
        await show(msgId, ...listScreen('all', 0));
        break;
      }
      case 'xk': {
        await local(`/api/leads/${a}/demo/keep`, { method: 'POST', body: {} });
        toast = 'Оставил, само не удалится';
        if (b2) await show(msgId, ...expireScreen(b2, Number(c3) || 0));
        else await show(msgId, ...cardScreen(a));
        break;
      }
      case 'xp': await show(msgId, ...expireScreen(a, Number(b2) || 0)); break;
      case 'xa': {
        toast = `Оставил: ${await keepBatch(a)}`;
        await show(msgId, ...expireScreen(a));
        break;
      }
      case 'xr': {
        await ans('Возвращаю…');
        await local(`/api/leads/${a}/demo/keep`, { method: 'POST', body: {} });
        const r = await local(`/api/leads/${a}/demo/publish?verifyPublic=1`, { method: 'POST', body: {}, timeout: 120000 });
        await send(`↩️ Демо снова открывается, само больше не удалится:\n${esc(r.url)}`, [[U('Открыть', r.url), B('К карточке', `l:${a}`)]]);
        return;
      }
      case 'fn': {
        bot.wait = { kind: 'find', msg: msgId };
        await send('🔎 Напишите название заведения (или его часть), телефон или ник.', [[B('Отмена', 'x')]]);
        break;
      }
      case 'st': await show(msgId, ...statsScreen()); break;
      case 'x': bot.wait = null; toast = 'Отменено'; await tg('deleteMessage', { chat_id: owner(), message_id: msgId }).catch(() => {}); break;

      // поиск
      case 'fp': {
        const tel = phoneFull(a);
        if (!tel) break;
        if (!(await startSearch(msgId, phonePlan(tel)))) toast = 'Уже идёт другой поиск, дождитесь его';
        break;
      }
      case 'sr': bot.wait = null; await show(msgId, ...searchScreen()); break;
      case 'sp': await show(msgId, ...searchProgress()); break;
      case 'sx': if (bot.search) bot.search.ctl.abort(); toast = 'Останавливаю'; break;
      case 'go': await startSearch(msgId); break;
      case 'sc': bot.wait = { kind: 'city', msg: msgId }; await show(msgId, ...cityScreen()); break;
      case 'sC': draft().city = data.slice(3); bot.wait = null; saveDraft(); await show(msgId, ...searchScreen()); break;
      case 'sg': bot.wait = { kind: 'query', msg: msgId }; await show(msgId, ...groupsScreen()); break;
      case 'sG': await show(msgId, ...queriesScreen(Number(a))); break;
      case 'sQ': {
        const q = GROUPS[Number(a)]?.queries[Number(b2)];
        const d = draft();
        if (q) {
          if (d.queries.includes(q)) d.queries = d.queries.filter((x) => x !== q);
          else d.queries = [...d.queries.filter((x) => GROUPS.some((g) => g.queries.includes(x))), q].slice(-6);
          if (!d.queries.length) d.queries = [q];
          saveDraft();
        }
        await show(msgId, ...queriesScreen(Number(a)));
        break;
      }
      case 'sl': {
        const d = draft();
        const L = [10, 25, 50, 100, 200];
        d.limit = L[(L.indexOf(d.limit) + 1) % L.length] || 50;
        saveDraft();
        await show(msgId, ...searchScreen());
        break;
      }
      case 'sf': {
        const d = draft();
        const ids = SITE_FILTERS.map((f) => f.id);
        d.siteFilter = ids[(ids.indexOf(d.siteFilter) + 1) % ids.length];
        saveDraft();
        toast = SITE_FILTERS.find((f) => f.id === d.siteFilter)?.name;
        await show(msgId, ...searchScreen());
        break;
      }
      case 'sv': {
        const d = draft();
        let i = PROV_SETS.findIndex((x) => x.join() === d.providers.join());
        let next;
        for (let k = 1; k <= PROV_SETS.length; k++) {
          next = PROV_SETS[(i + k) % PROV_SETS.length];
          if (!next.includes('2gis') || S().dgisKey) break;
        }
        d.providers = next;
        saveDraft();
        toast = provName(next);
        if (next.length === 1) await setSettings({ provider: next[0] }).catch(() => {});
        await show(msgId, ...(a === 'c' ? searchSettingsScreen() : searchScreen()));
        break;
      }

      // настройки
      case 'cfg': bot.wait = null; await show(msgId, ...settingsScreen()); break;
      case 'cN': await show(msgId, ...notifyScreen()); break;
      case 'cM': await show(msgId, ...msgSettingsScreen()); break;
      case 'cS': await show(msgId, ...searchSettingsScreen()); break;
      case 'cD': await show(msgId, ...demoSettingsScreen()); break;
      case 'cA': await show(msgId, ...aiScreen()); break;
      case 'cP': {
        if (a) {
          await setSettings({ aiProvider: a });
          toast = 'Тексты пишет ' + (AI_PROVIDERS.find((p) => p.id === a)?.name || a);
          await show(msgId, ...aiScreen());
        } else await show(msgId, ...meScreen());
        break;
      }
      case 'cAt': {
        await ans('Проверяю нейросеть…');
        const r = await local('/api/test/ai', { method: 'POST', body: {}, timeout: 60000 }).catch((e) => ({ ok: false, message: e.message }));
        await send(r.ok ? `✅ Работает: ${esc(r.name || '')}, модель ${esc(r.model || '')}` : `⚠️ ${esc(r.message || 'Не ответила')}`);
        return;
      }
      case 'cn': {
        const n = { ...NOTIFY_DEFAULT, ...(S().tgNotify || {}) };
        n[a] = !n[a];
        store.updateSettings({ tgNotify: n });
        await show(msgId, ...notifyScreen());
        break;
      }
      case 'ch': {
        const h = ((Number(S().tgDigestHour ?? 9) + Number(a)) % 24 + 24) % 24;
        store.updateSettings({ tgDigestHour: h });
        await show(msgId, ...notifyScreen());
        break;
      }
      case 'cT': {
        await setSettings({ [a]: !S()[a] });
        await show(msgId, ...(['linkFirst', 'shortMsg'].includes(a) ? msgSettingsScreen() : demoSettingsScreen()));
        break;
      }
      case 'cI': case 'cF': {
        const lim = { demoExpireDays: [1, 60], followupDays: [1, 30], followupMax: [0, 5], minReviews: [0, 500], minRating: [0, 5] }[a] || [0, 1e6];
        let v = Number(S()[a] || 0) + Number(b2);
        v = Math.min(lim[1], Math.max(lim[0], cmd === 'cF' ? Math.round(v * 10) / 10 : Math.round(v)));
        await setSettings({ [a]: v });
        await show(msgId, ...(a === 'demoExpireDays' ? demoSettingsScreen() : ['followupDays', 'followupMax'].includes(a) ? msgSettingsScreen() : searchSettingsScreen()));
        break;
      }
      case 'cC': bot.wait = { kind: 'defaultCity', msg: msgId }; await send('🏙 Напишите город по умолчанию.', [[B('Отмена', 'x')]]); break;
      case 'cV': {
        const label = { priceFrom: 'цену сайта в рублях', priceSupport: 'цену поддержки в месяц', senderName: 'ваше имя для сообщений', senderContact: 'ваш контакт (телефон или ник)' }[a];
        if (!label) break;
        bot.wait = { kind: 'set', key: a, msg: msgId };
        await send(`✏️ Напишите ${label}.${S()[a] ? '\nСейчас: ' + esc(S()[a]) : ''}`, [[B('Отмена', 'x')]]);
        break;
      }

      // авторассылка, видео демо, питание
      case 'o': toast = await outreach.handle(data, msgId); break;
      case 'ry': case 'rd': case 're': case 'rx': toast = await reply.handle(data, msgId); break;
      case 'vd': case 'vr': case 'vs': case 'va': case 'vc': {
        if (cmd === 'vs') await ans('Присылаю видео…');
        toast = await video.handle(data, msgId);
        break;
      }
      case 'us': case 'uc': case 'uq': case 'uB': case 'uU': {
        const r = await usersScreen(data);
        toast = r.toast || '';
        await show(msgId, r.text, r.kb);
        break;
      }
      case 'pw': await show(msgId, ...powerScreen(a)); break;
      case 'pW': toast = await powerGo(msgId, a, b2); break;
      case 'pC': toast = await powerCancel(msgId); break;
      case 'pA': {
        const st = await autostart.set(!(await autostart.status()).on);
        toast = st.on ? 'Буду открываться вместе с Windows, свёрнутой' : 'Автозапуск выключен';
        await show(msgId, ...(await pcScreen()));
        break;
      }

      // программа
      case 'pc': await show(msgId, ...(await pcScreen())); break;
      case 'pu': {
        await ans('Проверяю…');
        await updater.check(msgId);
        return;
      }
      case 'pU': toast = await updater.install(msgId, a === 'ok'); break;
      case 'pH': await updater.hub(msgId); break;
      case 'px': {
        await ans('Собираю таблицу…');
        const r = await local('/api/export.xlsx', { raw: true, timeout: 120000 });
        const buf = Buffer.from(await r.arrayBuffer());
        await tgFile('sendDocument', 'document', `vitrina-${new Date().toISOString().slice(0, 10)}.xlsx`, buf, { chat_id: owner(), caption: `📊 База: ${store.allLeads().length} заведений` });
        return;
      }
      case 'pk': {
        store.backupNow('bot');
        toast = 'Копия сохранена на компьютере';
        await show(msgId, ...(await pcScreen()));
        break;
      }
      case 'po': {
        if (process.platform === 'win32') exec(`start "" ${bot.base}`);
        toast = 'Открыл Витрину на компьютере';
        break;
      }
      case 'pq': await show(msgId, '🔕 Отвязать бота?\nОн перестанет слушаться этот чат. Привязать снова можно в программе: Настройки, «Пульт в Telegram».', [[B('Да, отвязать', 'pQ'), B('Нет', 'pc')]]); break;
      case 'pQ': {
        await show(msgId, '🔕 Бот отвязан. До встречи!', []);
        store.updateSettings({ tgOwner: '', tgOwnerName: '' });
        break;
      }
      case 'pZ': await show(msgId, '⏻ Закрыть Витрину на компьютере?\nВключить её снова из Telegram не получится, только на компьютере.', [[B('Да, закрыть', 'PZ'), B('Нет', 'pc')]]); break;
      case 'PZ': {
        await show(msgId, '⏻ Витрина закрывается. Бот замолчит, пока программу не откроют снова.', []);
        await ans();
        setTimeout(() => bot.shutdown?.(), 800);
        return;
      }
      default: { const r = await work(msgId).handle(data); if (r) toast = r; }
    }
  } catch (e) {
    return ans('⚠️ ' + cut(e.message, 180), true);
  }
  return ans(toast);
}

function findLeads(q) {
  const s = q.toLowerCase().replace(/ё/g, 'е').trim();
  return store.allLeads().filter((l) => {
    const name = String(l.name || '').toLowerCase().replace(/ё/g, 'е');
    if (name.includes(s)) return true;
    const c = l.contacts || {};
    if (phoneHas(q, phones(l))) return true;
    return [c.telegram, c.vk, c.email, c.website, l.address].some((v) => String(v || '').toLowerCase().includes(s));
  });
}

// кто пользуется Витриной: отвечает сборщик автора (lib/hubusers.js)
async function usersScreen(data) {
  if (!usersReady()) return { text: 'Список пользователей есть только у автора Витрины.', kb: [HOME] };
  return (await import('./hub.js')).usersAct(data);
}

async function handleText(m) {
  const text = String(m.text || '').trim();
  const w = bot.wait;
  if (/^\/(start|menu)\b/.test(text) || text === '🏠 Меню') {
    bot.wait = null;
    return send(...mainScreen());
  }
  if (text === '🔍 Поиск' || text === '/search') { bot.wait = null; return send(...searchScreen()); }
  if (text === '/leads') { bot.wait = null; return send(...listScreen('autotg', 0)); }
  if (text === '📇 База' || text === '/base') { bot.wait = null; return send(...listScreen('all', 0)); }
  const cardCmd = text.match(/^\/card_(\w{1,40})(?:@\w+)?$/);
  if (cardCmd) { bot.wait = null; return send(...cardScreen(cardCmd[1])); }
  if (text === '▶️ Писать' || text === '/write') { bot.wait = null; return work().handle('wq:all'); }
  if (text === '💬 Сообщения' || text === '/inbox') { bot.wait = null; return work().handle('fd:all:0'); }
  if (text === '/users') { bot.wait = null; const r = await usersScreen('us:0'); return send(r.text, r.kb); }
  if (text === '/add') return work().handle('ad');
  if (text === '/contacts') { bot.wait = null; return sendContacts('all'); }
  if (text === '🔁 Напомнить' || text === '/due') { bot.wait = null; return send(...listScreen('due', 0)); }
  if (text === '/stats') { bot.wait = null; return cloud().handle('cs'); }
  if (text === '/orders') { bot.wait = null; return cloud().handle('co'); }
  if (text === '/demo') { bot.wait = null; return cloud().handle('cd'); }
  if (text === '/reply') { bot.wait = null; return cloud().handle('ca'); }
  if (text === '/settings') return send(...settingsScreen());
  if (text === '/pc') return send(...(await pcScreen()));
  if (text === '/outreach') { await outreach.handle('o', 0); return; }
  if (text === '/update') { await updater.check(0); return; }
  if (text === '/find') { bot.wait = { kind: 'find' }; return send('🔎 Напишите название, телефон или ник.'); }
  if (text === '/help') return send(helpText(), [HOME]);
  if (w) {
    bot.wait = null;
    if (w.kind === 'cloud') return cloud().answer(w, text).catch((e) => send('⚠️ ' + esc(cut(e.message, 300)), [HOME]));
    if (w.kind === 'note') {
      await local(`/api/leads/${w.id}`, { method: 'PATCH', body: { notes: text.slice(0, 4000) } });
      return send(...cardScreen(w.id));
    }
    if (await work().answer(w, text)) return;
    if (w.kind === 'city') { draft().city = text.slice(0, 60); saveDraft(); return send(...searchScreen()); }
    if (w.kind === 'query' && phoneFull(text)) {
      if (!(await startSearch(null, phonePlan(phoneFull(text))))) return send('Уже идёт другой поиск, дождитесь его.', [HOME]);
      return;
    }
    if (w.kind === 'query') { draft().queries = text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 6); saveDraft(); return send(...searchScreen()); }
    if (w.kind === 'reply') return reply.typed(w, text);
    if (w.kind === 'defaultCity') { await setSettings({ defaultCity: text.slice(0, 60) }); return send(...searchSettingsScreen()); }
    if (w.kind === 'set') {
      const num = ['priceFrom', 'priceSupport'].includes(w.key);
      const v = num ? Number(text.replace(/[^\d]/g, '')) : text.slice(0, 120);
      if (num && !v) return send('Нужно число, например 15000.');
      await setSettings({ [w.key]: v });
      return send(...(num ? demoSettingsScreen() : meScreen()));
    }
  }
  // просто текст: ищем в базе, а если нет, предлагаем поиск на картах
  const found = findLeads(text).slice(0, 10);
  if (found.length === 1) return send(...cardScreen(found[0].id));
  if (found.length) {
    return send(`🔎 Нашёл в базе: ${found.length}`, [...found.map((l) => [B(`${ST_ICON[l.status] || '•'} ${cut(l.name, 34)}${l.city ? ' · ' + cut(l.city, 14) : ''}`, `l:${l.id}`)]), HOME]);
  }
  const tel = phoneFull(text);
  if (tel) return send(`В базе нет номера ${esc(fmtPhone(tel))}.\nПоискать, чей он, на картах? Город не важен.`, [[B('🔍 Искать по номеру', 'fp:' + tel)], HOME]);
  if (text.length > 40) return cloud().pasted(text);
  bot.pendingQuery = text;
  return send(`В базе нет «${esc(text)}».\nПоискать на картах в городе ${esc(draft().city)}?`, [[B(`🔍 Искать «${cut(text, 24)}»`, 'sq')], HOME]);
}

function helpText() {
  return [
    '🏪 <b>Как пользоваться</b>',
    '',
    '• Кнопки внизу всегда под рукой: меню, поиск, база, напоминания.',
    '• Напишите название заведения, телефон или ник, и бот найдёт его в базе.',
    '• «База» → «📋 Контакты текстом»: телефоны и ссылки на чаты всех заведений одним списком.',
    '• «Писать по очереди»: бот показывает заведения по одному с готовым текстом и кнопкой в чат, отметка в одно нажатие.',
    '• «Сообщения»: ответы, заявки и открытия демо.',
    '• «Авторассылка»: ход, пауза, новый запуск и лимиты.',
    '• «Программа»: выключить компьютер, обновить Витрину, скачать базу.',
    '• В карточке: видео и скрин демо, готовый текст сообщения с кнопкой отправки в WhatsApp или Telegram, демо-сайт, статус, заметки.',
    bot.mode === 'vercel' ? '• Когда компьютер выключен, бот работает сам: делает демо, отвечает клиентам с нейросетью, присылает счёт и договор, меняет карточки, цены и реквизиты. Поиск, видео и авторассылка ждут, пока Витрина откроется.' : '• Бот работает, пока Витрина открыта на компьютере.',
    '',
    'Команды: /menu /search /base /write /inbox /add /contacts /due /find /stats /outreach /update /settings /pc',
  ].join('\n');
}

// Код привязки живёт 30 минут и после 20 неверных попыток сгорает: подобрать его перебором нельзя
const PAIR_TTL = 30 * 60e3;
const pairState = { at: 0, misses: 0 };
async function pair(m, code) {
  const s = S();
  if (owner() && owner() !== String(m.chat.id)) return tg('sendMessage', { chat_id: m.chat.id, text: 'Это личный бот, он уже привязан к другому человеку.' });
  if (!owner()) {
    const fresh = s.tgPair && Date.now() - pairState.at < PAIR_TTL;
    if (code && s.tgPair && code !== s.tgPair && ++pairState.misses >= 20) store.updateSettings({ tgPair: '' });
    if (!fresh || code !== s.tgPair) {
      return tg('sendMessage', { chat_id: m.chat.id, text: 'Привет! Это пульт программы «Витрина».\n\nЧтобы бот слушался вас, откройте Витрину на компьютере: Настройки → «Пульт в Telegram» → «Привязать телефон».' });
    }
    store.updateSettings({ tgOwner: String(m.chat.id), tgOwnerName: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.from?.username || '', tgPair: '' });
    await syncHubChat();
    await send('✅ <b>Готово, бот привязан!</b>\nТеперь Витрину можно вести прямо отсюда. Кнопки внизу всегда под рукой.', null, { reply_markup: REPLY_KB });
  }
  return send(...mainScreen());
}

async function handleUpdate(u) {
  if (u.callback_query) {
    const q = u.callback_query;
    if (!owner() || String(q.from?.id) !== owner() || q.message?.chat?.type!=='private' || String(q.message.chat.id)!==owner()) return tg('answerCallbackQuery', { callback_query_id: q.id, text: 'Это личный бот' }).catch(() => {});
    if (q.data === 'sq' && bot.pendingQuery) {
      draft().queries = [bot.pendingQuery];
      bot.pendingQuery = '';
      saveDraft();
      return handleCallback({ ...q, data: 'sr' });
    }
    return handleCallback(q);
  }
  const m = u.message;
  if (!m || m.chat?.type !== 'private') return;
  const text = String(m.text || '');
  const sm = text.match(/^\/start(?:\s+(\S+))?/);
  if (sm && (!owner() || owner() !== String(m.chat.id))) return pair(m, sm[1] || '');
  if (String(m.chat.id) !== owner()) return pair(m, '');
  if (sm && !bot.welcomed) {
    bot.welcomed = true;
    await send('👋 Пульт Витрины на связи.', null, { reply_markup: REPLY_KB });
  }
  if (m.text) return handleText(m);
  return send('Я понимаю текст и кнопки. Нажмите «🏠 Меню».', [HOME]);
}

// ───────── цикл опроса ─────────

async function setupBotProfile() {
  const s = S();
  const key = String(s.tgToken).slice(-8) + ':7';
  if (s.tgProfileFor === key) return;
  await tg('setMyCommands', {
    commands: [
      { command: 'menu', description: 'Главное меню' },
      { command: 'search', description: 'Новый поиск заведений' },
      { command: 'base', description: 'База заведений' },
      { command: 'contacts', description: 'Контакты всех заведений текстом' },
      { command: 'write', description: 'Писать по очереди' },
      { command: 'inbox', description: 'Ответы, заявки и открытия демо' },
      { command: 'add', description: 'Добавить заведение' },
      { command: 'due', description: 'Кому пора написать повторно' },
      { command: 'find', description: 'Найти заведение в базе' },
      { command: 'demo', description: 'Сделать демо-сайт' },
      { command: 'reply', description: 'Ответ клиенту от нейросети' },
      { command: 'orders', description: 'Заказы, счета и договоры' },
      { command: 'stats', description: 'Статистика' },
      { command: 'settings', description: 'Настройки' },
      { command: 'outreach', description: 'Авторассылка' },
      { command: 'update', description: 'Проверить обновление' },
      { command: 'pc', description: 'Программа и компьютер' },
      { command: 'help', description: 'Как пользоваться' },
    ],
  }).catch(() => {});
  await tg('setMyShortDescription', { short_description: 'Пульт программы «Витрина»: поиск клиентов, база, демо-сайты и уведомления.' }).catch(() => {});
  await tg('setMyDescription', { description: 'Личный пульт программы «Витрина».\n\n🔍 Запускайте поиск заведений\n📇 Ведите базу и статусы\n✍️ Получайте готовые сообщения\n🎨 Делайте демо-сайты\n🔔 Узнавайте об открытиях демо и заявках\n\nБаза, демо, ответы и документы работают всегда, поиск делает программа на компьютере.' }).catch(() => {});
  store.updateSettings({ tgProfileFor: key });
}

async function loop(gen) {
  let fails = 0;
  while (bot.gen === gen) {
    const ctl = (bot.ctl = new AbortController());
    try {
      const ups = await tg('getUpdates', { offset: bot.offset, timeout: 50, allowed_updates: ['message', 'callback_query'] }, { signal: ctl.signal });
      fails = 0;
      if (bot.error) bot.error = '';
      for (const u of ups) {
        bot.offset = u.update_id + 1;
        handleUpdate(u).catch((e) => console.error('Бот:', e.message));
      }
    } catch (e) {
      if (bot.gen !== gen) return;
      fails++;
      bot.error = e.code === 409 ? 'Этот бот уже запущен в другой копии Витрины или в другой программе' : e.code === 401 ? 'Telegram не принял токен' : 'Нет связи с Telegram: ' + e.message;
      if (e.code === 401) { bot.running = false; return; }
      await sleep(Math.min(60000, 3000 * fails));
    }
  }
}

// ───────── бот на Vercel ─────────

async function syncSnapshot(force = false) {
  if (!force && Date.now() - bot.syncAt < 30000) return;
  bot.syncAt = Date.now();
  const s = S();
  const now = Date.now();
  if (bot.cloudHub) await relay.syncFull(store.allLeads(), sharedLead, { ...sharedSettings(s), docSeq: store.docSeq() }).catch((e) => console.error('Бот: полные карточки не отправились:', e.message));
  await relay.syncLeads(store.allLeads().map((l) => snapshot(l, s, now, bot.draftHub && !!owner())), { days: Number(s.followupDays) || 3, max: Number(s.followupMax ?? 2), ...(notifyOn('digest') ? {} : { nodigest: 1 }), ...(notifyOn('opens') ? {} : { noopens: 1 }), ...(notifyOn('inquiries') ? {} : { noinq: 1 }) });
}

/** Правки настроек из бота: каждая со старым значением, чтобы не затереть то, что поменяли в программе. */
async function applySettings(ops) {
  const skipped = [], roots = {};
  let s = S();
  for (const o of ops) {
    const r = settingOp(s, o);
    if (r.skip) { skipped.push({ op: o, why: r.skip }); continue; }
    s = r.s;
    const root = o.p.split('.')[0];
    roots[root] = s[root];
  }
  if (Object.keys(roots).length) await setSettings(roots);
  return { skipped };
}

/** Демо, ответы клиентам, документы, заказы, статистика и данные: те же экраны, что у бота на Vercel (lib/cloud/bot.js). */
function cloud(msgId = 0) {
  let msg = msgId;
  const say = async (text, kb) => { const m = await send(text, kb); msg = m?.message_id || msg; };
  const paint = async (text, kb) => { const m = await show(msg, text, kb); if (m?.message_id) msg = m.message_id; };
  return cloudBot({
    items: async () => store.allLeads().map((l) => ({ ...snapshot(l, S(), Date.now(), false).li, i: l.id })),
    lead: async (id) => store.getLead(id) || null,
    leads: async (ids) => (ids ? ids.map((id) => store.getLead(id)).filter(Boolean) : store.allLeads()),
    settings: async () => S(),
    op: async (id, ops) => { try { return { skipped: await applyChange(id, { ops }) }; } catch (e) { return { error: e.message }; } },
    set: applySettings,
    publish: async (l, config) => {
      const r = await local(`/api/leads/${l.id}/demo?verifyPublic=1`, { method: 'PUT', body: { config, publish: false }, timeout: 120000 });
      const p = await local(`/api/leads/${r.lead.id}/demo/publish?verifyPublic=1`, { method: 'POST', body: {}, timeout: 120000 });
      return { url: p.url };
    },
    docs: async (id, list) => {
      const names = [];
      let pdf = true;
      for (const b of list) {
        const r = await local(`/api/leads/${id}/doc`, { method: 'POST', body: { ...b, noPdf: !pdf }, timeout: 180000 });
        pdf &&= r.pdf;
        const buf = Buffer.from(await (await local(r.url, { raw: true })).arrayBuffer());
        await tgFile('sendDocument', 'document', `${r.name}.${r.pdf ? 'pdf' : 'html'}`, buf, { chat_id: owner() });
        names.push(r.name);
      }
      return { names, pdf };
    },
    show: paint, edit: paint, say,
    ask: async (id, what, text, kb = []) => { bot.wait = { kind: 'cloud', id, what, msg: msgId }; await send(text, [[B('Отмена', 'x')], ...kb]); },
    tmp: async (k, v) => { if (v === undefined) return bot.tmp.get(k) || ''; if (v) bot.tmp.set(k, v); else bot.tmp.delete(k); return ''; },
    lock: async (k) => !bot.locks.has(k) && !!bot.locks.add(k),
    unlock: async (k) => { bot.locks.delete(k); },
    hasToken: !!S().vercelToken,
    sendButton: (id, text, extra) => reply.button(id, text, extra), // на Vercel её нет: отправляет только компьютер
    note: () => '',
  });
}

/** Одна правка карточки из бота: теми же вызовами, что у окна программы. at: когда нажали, если компьютер был выключен. */
async function applyChange(id, x, at) {
  if (x.seq) { store.raiseDocSeq(x.seq); return id; }
  if (x.cfg) return (await applySettings(x.cfg)).skipped;
  if (x.ops) return (await local(`/api/leads/${id}/ops`, { method: 'POST', body: { ops: x.ops, at } })).skipped;
  if (x.add) {
    const a = x.add, s = (v, n) => String(v || '').slice(0, n);
    const l = await local('/api/leads', { method: 'POST', body: { name: s(a.name, 80), city: s(a.city, 40), contacts: { phones: a.phone ? [s(a.phone, 20)] : [], telegram: s(a.tg, 40), vk: s(a.vk, 80) } } });
    if (a.notes) await local(`/api/leads/${l.id}`, { method: 'PATCH', body: { notes: s(a.notes, 600) } });
    return l.id;
  }
  if (x.del) { await local(`/api/leads/${id}`, { method: 'DELETE' }); return id; }
  if (x.touch) await local(`/api/leads/${id}/touch`, { method: 'POST', body: { variant: x.variant || store.getLead(id)?.lastVariant || 'demo', at } });
  if (x.untouch) await local(`/api/leads/${id}/touch`, { method: 'DELETE' });
  const body = {};
  if (x.status && x.status !== store.getLead(id)?.status && STATUSES.some((y) => y.id === x.status)) body.status = x.status;
  if (typeof x.notes === 'string') body.notes = x.notes.slice(0, 4000);
  if ('pinned' in x) body.pinned = !!x.pinned;
  if ('remind' in x) body.remind = Number(x.remind) || 0;
  if (x.sum) body.deal = { ...(store.getLead(id)?.deal || {}), price: Number(x.sum) || 0 };
  if (x.keep) await local(`/api/leads/${id}/demo/keep`, { method: 'POST', body: {} });
  if (Object.keys(body).length) await local(`/api/leads/${id}`, { method: 'PATCH', body: { ...body, at } });
  return id;
}

/** Общие с ботом на Vercel экраны: очередь, сообщения, история, напоминание (lib/bot-work.js). */
function work(msgId = 0) {
  const row = (l) => ({ ...snapshot(l, S(), Date.now(), false).li, i: l.id });
  return botWork({
    statuses: STATUSES, icons: ST_ICON, labels: DRAFT_LABELS, noise: OPEN_NOISE, tz: '',
    items: async () => store.allLeads().map(row),
    filter: async (f) => leadsFor(f).map(row),
    card: async (id) => { const l = store.getLead(id); return l ? snapshot(l, S(), Date.now(), true).lc : null; },
    apply: async (id, change) => {
      if (!change.add && !store.getLead(id)) return { ok: false };
      try { return { ok: true, id: await applyChange(id, change) }; } catch (e) { return { ok: false, error: e.message }; }
    },
    prompt: async (kind, id, text) => { bot.wait = { kind, id, msg: msgId }; await send(text, [[B('Отмена', 'x')]]); },
    show: (s) => show(msgId, ...(s[0] === 'l' ? cardScreen(s[1]) : s)),
    note: () => '',
  });
}

// ───────── автоудаление демо (lib/demo-expire.js) ─────────

const batchLeads = (batch) => store.allLeads().filter((l) => batch && l.demo?.warned?.batch === batch);
async function keepBatch(batch) {
  const list = batchLeads(batch);
  for (const l of list) await local(`/api/leads/${l.id}/demo/keep`, { method: 'POST', body: {} });
  return list.length;
}
const WHY = { silent: 'молчит', rejected: 'отказ' };

/** Какие демо скоро снимутся с Vercel, у каждого «Оставить». Оставленные и ответившие из списка пропадают сами. */
function expireScreen(batch, page = 0) {
  const s = S();
  const all = batchLeads(batch).map((l) => ({ l, x: expireAt(l, s) })).filter(({ x }) => x?.warned);
  if (!all.length) return ['👌 Из этого списка удалять больше нечего.', [HOME]];
  const pages = Math.ceil(all.length / PAGE);
  page = Math.min(Math.max(0, page), pages - 1);
  const part = all.slice(page * PAGE, page * PAGE + PAGE);
  const n = all.length;
  const lines = [
    `⏳ <b>${n === 1 ? 'Скоро сниму демо' : `Скоро сниму ${n} демо`} с Vercel</b>`,
    'Клиент не ответил или отказал. Карточка останется в базе, а демо можно будет вернуть.',
    '',
    ...part.map(({ l, x }) => `• <b>${esc(cut(l.name, 60))}</b>: ${WHY[x.why]} с ${fmtDate(x.since)}, сниму после ${fmtDate(x.at)}, ${fmtTime(x.at)}${l.demo.opens > OPEN_NOISE ? `. Открывал демо, всего ${l.demo.opens}` : ''}`),
  ];
  if (pages > 1) lines.push('', `Страница ${page + 1} из ${pages}`);
  const kb = part.map(({ l }) => [B(`✋ Оставить «${cut(l.name, 30)}»`, `xk:${l.id}:${batch}:${page}`)]);
  if (pages > 1) kb.push([...(page > 0 ? [B('◀️', `xp:${batch}:${page - 1}`)] : []), ...(page < pages - 1 ? [B('▶️', `xp:${batch}:${page + 1}`)] : [])]);
  if (n > 1) kb.push([B(`✋ Оставить все (${n})`, `xa:${batch}`)]);
  kb.push([B('⚙️ Срок', 'cD'), ...HOME]);
  return [lines.join('\n'), kb];
}

async function expireEvent(d) {
  if (d.what === 'warn') return !!(await send(...expireScreen(d.batch)));
  const n = d.leads.length, some = d.leads.slice(0, 10);
  const names = some.map((l) => `• ${esc(cut(l.name, 60))} (${WHY[l.demo.takenDown.why]})`);
  if (n > some.length) names.push(`и ещё ${n - some.length}, вернуть их можно из карточки`);
  return !!(await send(`🗑 <b>${n === 1 ? 'Демо снято' : `Снято демо: ${n}`} с Vercel</b>\n${names.join('\n')}`, [...some.map((l) => [B(`↩️ Вернуть «${cut(l.name, 30)}»`, `xr:${l.id}`)]), HOME]));
}

/** Забрать кнопки, нажатые без компьютера. false: бот на Vercel, но связи с ним сейчас нет. */
export async function takeOffline() {
  const s = S();
  if (!s.tgToken || s.tgBot === false || !owner()) return true;
  if (!bot.running) return false;
  if (bot.mode === 'vercel') await applyOffline();
  return !bot.error;
}

/** Правки из бота, пока компьютер был выключен, и отложенные просьбы. */
async function applyOffline() {
  bot.takeAt = Date.now();
  const { pend, later } = await relay.take();
  let done = 0;
  const failed = [], kept = [], real = new Map(); // временный номер карточки, добавленной с телефона → настоящий
  for (const x of pend.sort((a, b) => (a.at || 0) - (b.at || 0))) {
    const id = real.get(String(x.id)) || String(x.id || '');
    if (x.keepAll) {
      const n = await keepBatch(String(x.keepAll)).catch((e) => (failed.push('Оставить демо: ' + e.message), 0));
      done += n;
      continue;
    }
    if (!x.add && !x.cfg && !x.seq && !store.getLead(id)) continue;
    const name = x.add?.name || (x.cfg ? 'Настройки' : store.getLead(id)?.name);
    try {
      const got = await applyChange(id, x, x.at);
      if (x.add) real.set(id, got);
      if (Array.isArray(got)) for (const y of got) kept.push(`«${cut(name, 40)}»: ${y.why}`);
      if (!x.seq) done++;
    } catch (e) {
      failed.push(`«${cut(name, 40)}»: ${e.message}`);
      console.error('Бот: правка из Telegram не применилась:', e.message);
    }
  }
  if ((done || failed.length) && owner()) {
    await send(`💻 <b>Компьютер на связи.</b> Перенёс в программу правок из Telegram: ${done}.${failed.length ? `\n⚠️ Не получилось: ${failed.length}\n` + esc(failed.slice(0, 8).join('\n')) : ''}${kept.length ? `\n\nОставил как в программе, там новее: ${kept.length}\n` + esc(kept.slice(0, 8).join('\n')) : ''}`);
  }
  // отложенное: выполняем как нажатие кнопки, каждое по разу, не старше недели
  const seen = new Set();
  for (const x of later) if (x.data) x.data = String(x.data).split(':').map((p) => real.get(p) || p).join(':');
  const todo = later.filter((x) => x.data && Date.now() - (x.at || 0) < 7 * DAY && !seen.has(x.data) && seen.add(x.data));
  if (todo.length && owner()) {
    await send(`💻 <b>Компьютер включился.</b> Делаю то, что просили, пока он был выключен (${todo.length}).`);
    for (const x of todo) await handleCallback({ id: '', data: String(x.data).slice(0, 64), message: null }).catch(() => {});
  }
  if (done || failed.length) await syncSnapshot(true).catch(() => {});
}

async function relayLoop(gen) {
  let fails = 0;
  let first = true, lastPlanCheck=0;
  while (bot.gen === gen) {
    const ctl = (bot.ctl = new AbortController());
    try {
      await relay.heartbeat(first);
      if (first) {
        first = false;
        await syncSnapshot(true);
        await applyOffline();
      } else {
        await syncSnapshot();
        if (Date.now() - bot.takeAt > 600e3) await applyOffline();
      }
      if(bot.planHub && owner() && Date.now()-lastPlanCheck>=30000){
        lastPlanCheck=Date.now();const expectedOwner=owner();
        await planService(GROUPS,SITE_FILTERS).consume(relay.searchPlanDb,expectedOwner,
          ()=>gen===bot.gen && bot.running && !bot.search && owner()===expectedOwner && bot.mode==='vercel',
          d=>startSearch(0,d)).catch(e=>console.warn('Бот: не удалось проверить план поиска:',e.message));
      }
      const u = await relay.next({ wait: 45, signal: ctl.signal });
      fails = 0;
      if (bot.error) bot.error = '';
      if (u && !u.skip) handleUpdate(u).catch((e) => console.error('Бот:', e.message));
    } catch (e) {
      if (bot.gen !== gen) return;
      fails++;
      bot.error = 'Нет связи с ботом на Vercel: ' + e.message;
      // база сборщика не пускает: ключ сменился, переспросим
      if (e.status === 401 || e.status === 403) {
        const c = await import('./hub.js').then((m) => m.relayInfo()).catch(() => null);
        if (c) relay.setCreds(c);
      }
      await sleep(Math.min(60000, 3000 * fails));
    }
  }
}

/** Можно ли жить на Vercel: есть сборщик с базой. Заодно обновляет старый сборщик. */
async function vercelReady() {
  const s = S();
  if (s.tgVercel === false || !s.hubUrl || !s.hubSecret || !s.hubState?.redis) return null;
  try {
    const h = await import('./hub.js');
    // Do not publish a new Vercel deployment on startup. The explicit hub update action upgrades it.
    const c = await h.relayInfo();
    if (!c || !relay.setCreds(c)) return null;
    bot.draftHub=Number(c.version)>=6;
    bot.planHub=Number(c.version)>=7;
    bot.shotHub=Number(c.version)>=11;
    bot.cloudHub=Number(c.version)>=13;
    await h.syncBotCfg().catch(() => null);
    return c;
  } catch (e) {
    console.error('Бот: сборщик на Vercel недоступен, работаю отсюда:', e.message);
    return null;
  }
}

/** Запустить или перезапустить бота (после смены токена). */
export async function restartBot() {
  bot.gen++;
  bot.ctl?.abort();
  bot.running = false;
  bot.username = '';
  bot.error = '';
  const s = S();
  if (bot.mode === 'vercel') relay.goodbye().catch(() => {});
  bot.mode = '';
  // бот выключен в программе: снимаем и webhook, иначе сборщик продолжит отвечать
  if (s.tgToken && (s.tgBot === false || isBlocked())) tg('deleteWebhook', { drop_pending_updates: false }).catch(() => {});
  if (!s.tgToken || s.tgBot === false || !bot.base || isBlocked()) return status();
  const gen = bot.gen;
  try {
    const me = await tg('getMe');
    if (bot.gen !== gen) return status();
    bot.username = me.username;
    store.updateSettings({ tgBotName: me.username });
    setupBotProfile().catch(() => {});
    // бот на Vercel: Telegram шлёт сообщения в сборщик, программа забирает их из его базы
    const v = await vercelReady();
    if (bot.gen !== gen) return status();
    if (v) {
      await tg('setWebhook', { url: S().hubUrl.replace(/\/$/, '') + '/api/tg', secret_token: relay.webhookSecret(S().hubSecret), allowed_updates: ['message', 'callback_query'], drop_pending_updates: false });
      bot.mode = 'vercel';
    } else {
      // если раньше был включён webhook, long polling не заработает
      await tg('deleteWebhook', { drop_pending_updates: false }).catch(() => {});
      bot.mode = 'poll';
    }
  } catch (e) {
    bot.error = e.code === 401 ? 'Telegram не принял токен. Скопируйте его из @BotFather ещё раз' : 'Нет связи с Telegram: ' + e.message;
    // нет сети: попробуем позже
    if (e.code !== 401) setTimeout(() => { if (bot.gen === gen) restartBot(); }, 60000).unref?.();
    return status();
  }
  bot.running = true;
  if (bot.mode === 'vercel') relayLoop(gen);
  else loop(gen);
  return status();
}

export function status() {
  const s = S();
  return {
    enabled: s.tgBot !== false,
    token: !!s.tgToken,
    running: bot.running && !bot.error,
    username: bot.username || s.tgBotName || '',
    error: bot.error,
    mode: bot.mode,
    vercel: S().tgVercel !== false,
    shots: bot.running && bot.mode === 'vercel' && !!bot.shotHub && !!owner(), // сборщик умеет хранить снимки демо
    offlineDrafts: bot.mode==='vercel' && !!bot.draftHub,
    owner: owner() ? s.tgOwnerName || 'привязан' : '',
    link: bot.username && s.tgPair ? `https://t.me/${bot.username}?start=${s.tgPair}` : '',
    notify: { ...NOTIFY_DEFAULT, ...(s.tgNotify || {}) },
    digestHour: s.tgDigestHour ?? 9,
  };
}

/** Сборщику в Vercel: чат уже известен, искать его через getUpdates не нужно (бот сам читает сообщения). */
async function syncHubChat() {
  try {
    const { setHubChat } = await import('./hub.js');
    await setHubChat?.(owner());
  } catch {}
}

// ───────── уведомления от других частей программы ─────────

const CH_NAME = { tg: 'Telegram', max: 'MAX', wa: 'WhatsApp', vk: 'VK' };

// Обслуживание клиентов (lib/care.js). true: сообщение ушло, второй раз об этом не говорим
async function careEvent(d) {
  if (!notifyOn('care')) return false;
  const card = (id) => [B('Открыть карточку', `l:${id}`)];
  if (d.what === 'down') return !!(await send(`🔴 <b>Сайт клиента не открывается</b>\n«${esc(d.name)}»: ${esc(d.error || 'нет ответа')}\n${esc(d.url)}`, [card(d.id)]));
  if (d.what === 'up') return !!(await send(`🟢 Сайт «${esc(d.name)}» снова открывается\n${esc(d.url)}`, [card(d.id)]));
  if (d.what === 'pay') {
    const rows = (d.list || []).slice(0, 20);
    return !!(await send(`💳 <b>Пора взять оплату за обслуживание</b>\n${rows.map((x) => `«${esc(x.name)}»: ${Number(x.sum).toLocaleString('ru-RU')} ₽${x.days < 0 ? `, просрочено ${-x.days} ${plural(-x.days, 'день', 'дня', 'дней')}` : ''}`).join('\n')}\n\nОтметить оплату: Витрина, раздел «Заказы».`, rows.slice(0, 5).map((x) => [B(cut(x.name, 40), `l:${x.id}`)])));
  }
  return false;
}

// Наблюдение за картами (lib/scout.js). Клиенту отсюда ничего не уходит: текст копирует и отправляет хозяин
async function scoutEvent(d) {
  if (!notifyOn('scout')) return 'off';
  const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  if (d.what === 'bad') {
    const l = d.leads[0], b = l.badReview, c = l.contacts || {}, t = encodeURIComponent(d.text || '');
    const row = [], u = tgUser(c.telegram);
    if (c.whatsapp) row.push(U('💬 Отправить в WhatsApp', `https://wa.me/${waNum(c.whatsapp)}?text=${t}`));
    if (u && !/^\+?\d{10,}$/.test(u)) row.push(U('✈️ В Telegram', `https://t.me/${u}?text=${t}`));
    return !!(await send(`🎯 <b>Есть повод написать: «${esc(l.name)}»</b>${l.city ? `, ${esc(l.city)}` : ''}\nОтзыв ${b.src === 'yandex' ? 'на Яндекс Картах' : 'в 2ГИС'} от ${day(b.date)}, оценка ${b.rating}:\n<i>«${esc(b.quote)}»</i>\n\nГотовое сообщение, нажмите, чтобы скопировать:\n\n<code>${esc(d.text)}</code>`, [...(row.length ? [row] : []), [B('✅ Отправил', `tc:${l.id}`), B('Открыть карточку', `l:${l.id}`)]]));
  }
  const rows = d.leads.slice(0, 15);
  return !!(await send(`🌱 <b>Новые заведения без сайта: ${d.leads.length}</b>\n${rows.map((l) => `«${esc(cut(l.name, 60))}», ${esc(l.city || '')}: в 2ГИС с ${day(l.fresh.openedAt)}`).join('\n')}${d.leads.length > rows.length ? `\nи ещё ${d.leads.length - rows.length}` : ''}\n\nВсе они в программе, на экране «Сегодня».`, rows.slice(0, 8).map((l) => [B(cut(l.name, 40), `l:${l.id}`)])));
}

/** Сообщить о событии. kind: search | hub | update | reply | care | expire | scout */
export async function event(kind, data = {}) {
  // бота нет совсем: 'off'. Есть, но сейчас не на связи: false, предупредим позже
  if (kind === 'expire' && (!S().tgToken || S().tgBot === false || !owner())) return 'off';
  if (kind === 'expire') return bot.running ? expireEvent(data) : false;
  if (kind === 'scout') return !S().tgToken || S().tgBot === false || !owner() ? 'off' : bot.running ? scoutEvent(data) : false;
  if (!bot.running || !owner()) return;
  if (kind === 'care') return careEvent(data);
  if (kind === 'guard' && notifyOn('guard')) {
    const till = data.until ? new Date(data.until).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
    const what = data.level === 'pause' ? `Поставил на паузу до ${till}, потом несколько дней буду писать осторожно. Остальные мессенджеры работают.`
      : data.level === 'slow' ? `До ${till} пишу туда вдвое реже. Если повторится, поставлю на паузу.`
      : 'Сегодня туда больше не пишу. Проверить можно в программе: Настройки → «Мессенджеры и автоотправка».';
    await send(`${data.level === 'pause' ? '⛔️' : '⚠️'} <b>${esc(data.name)}: ${data.level === 'broken' ? 'страница не такая, как обычно' : esc(data.why)}</b>\n\n${what}${data.why === 'слетел вход' ? '\n\nВойдите заново в настройках программы.' : ''}`);
  }
  if (kind === 'reply' && notifyOn('replies')) {
await send(...reply.card(data.id));
  }
  const hubTg = !!S().hubState?.tg;
  if (kind === 'search' && !data.fromBot && notifyOn('search')) {
    await send(`🔔 Поиск закончен: «${esc(cut((data.queries || []).join(', '), 60))}», ${esc((data.cities || []).join(', '))}\nНовых в базе: <b>${data.added || 0}</b>`, [[B('📇 База', 'L:new:0'), ...HOME]]);
  }
  if (kind === 'hub' && !hubTg) {
    for (const n of data.news || []) {
      if (n.t === 'open' && n.opens > OPEN_NOISE && notifyOn('opens')) await send(`👀 Открыли демо «${esc(n.name)}», всего ${n.opens}`, [[B('Открыть карточку', `l:${n.id}`)]]);
      if (n.t === 'want' && notifyOn('inquiries')) await send(`🔥 <b>Хотят такой сайт: «${esc(n.name)}»</b>\n${esc(n.text)}`, [[B('Открыть карточку', `l:${n.id}`)]]);
      if (n.t === 'lead' && notifyOn('inquiries')) await send(`📥 <b>Заявка с демо «${esc(n.name)}»</b>`, [[B('Открыть карточку', `l:${n.id}`)]]);
    }
  }
}

let tickTimer = null;
function startTicks() {
  if (tickTimer) return;
  tickTimer = setInterval(async () => {
    if (!bot.running || !owner()) return;
    const s = S();
    const now = new Date();
    { const n = await updater.news().catch(() => null); if (n) await send(...n); }
    if (notifyOn('outreach')) { const n = await outreach.news().catch(() => null); if (n) await send(...n); }
    // утренняя сводка
    const today = now.toISOString().slice(0, 10);
    if (notifyOn('digest') && now.getHours() === Number(s.tgDigestHour ?? 9) && s.tgDigestAt !== today) {
      store.updateSettings({ tgDigestAt: today });
      if (bot.mode === 'vercel' && !(await relay.claimDigest().catch(() => true))) return;
      const first = await work().digest();
      if (first) await send(...first);
      const c = counts();
      const lines = ['☀️ <b>Доброе утро! Сводка Витрины</b>', ''];
      if (c.due) lines.push(`🔁 Пора написать повторно: <b>${c.due}</b>`);
      if (c.inq) lines.push(`📥 Непросмотренные заявки: <b>${c.inq}</b>`);
      if (c.opensDay) lines.push(`👀 Открыли демо за сутки: <b>${c.opensDay}</b>`);
      lines.push(`🆕 Новых, кому ещё не писали: <b>${c.by.new || 0}</b>`);
      const kb = [];
      if (c.due) kb.push([B(`🔁 Кому написать (${c.due})`, 'L:due:0')]);
      if (c.hot) kb.push([B(`🔥 Горячие (${c.hot})`, 'L:hot:0')]);
      kb.push([B('🔍 Новый поиск', 'sr'), ...HOME]);
      await send(lines.join('\n'), kb);
    }
    // новая версия
    const u = updStatus();
    if (notifyOn('update') && u.available && u.latest && cmpVersion(u.latest.version, s.tgUpdateSeen || '0') > 0) {
      store.updateSettings({ tgUpdateSeen: u.latest.version });
      await send(`⬆️ <b>Вышла Витрина ${esc(u.latest.version)}</b>${u.latest.notes ? '\n\n' + esc(cut(u.latest.notes, 700)) : ''}`, u.canInstall ? [[B('Установить', 'pU'), B('Позже', 'x')]] : null);
    }
  }, 60000);
  tickTimer.unref?.();
}

/** Новый код привязки (показывается в программе ссылкой t.me/бот?start=код). */
export function newPairCode() {
  const code = 'v' + randomInt(10 ** 7, 10 ** 8);
  Object.assign(pairState, { at: Date.now(), misses: 0 });
  store.updateSettings({ tgPair: code });
  return code;
}

export function startBot({ base, shutdown }) {
  bot.base = base;
  bot.shutdown = shutdown;
  startTicks();
  restartBot().catch(() => {});
}

export function stopBot() {
  bot.gen++;
  bot.ctl?.abort();
  bot.search?.ctl.abort();
  bot.running = false;
  // бот на Vercel сразу переходит на копию базы
  if (bot.mode === 'vercel') {
    bot.mode = '';
    return syncSnapshot(true).catch(() => {}).then(() => relay.goodbye());
  }
  return Promise.resolve();
}

/** Маршруты /api/tgbot* (одна строка в server.js) */
export async function tgbotApi(req, res, url, { json, readBody }) {
  const p = url.pathname;
  const m = req.method;
  try {
    if (p === '/api/tgbot' && m === 'GET') return json(res, 200, status());
    if (p === '/api/tgbot/draft' && m === 'POST') {
      const b=await readBody(req), l=store.getLead(String(b.id || ''));
      if (!l) return json(res,404,{error:'Карточка не найдена'});
      store.patchLead(l.id,{tgDrafts:saveLocalDraft(l.tgDrafts,b.variant,b.text)});
      // The configured owner-only bot picks it up on its normal snapshot cycle.
      return json(res,200,{ok:true});
    }
    if (p === '/api/tgbot/restart' && m === 'POST') return json(res, 200, await restartBot());
    if (p === '/api/tgbot/pair' && m === 'POST') {
      newPairCode();
      if (!bot.running) await restartBot();
      return json(res, 200, status());
    }
    if (p === '/api/tgbot/unlink' && m === 'POST') {
      if (owner()) await send('🔕 Бот отвязан в программе на компьютере.');
      store.updateSettings({ tgOwner: '', tgOwnerName: '' });
      return json(res, 200, status());
    }
    if (p === '/api/tgbot/settings' && m === 'POST') {
      const b = await readBody(req);
      const patch = {};
      if ('enabled' in b) patch.tgBot = !!b.enabled;
      if (b.notify && typeof b.notify === 'object') patch.tgNotify = Object.fromEntries(Object.keys(NOTIFY_DEFAULT).map((k) => [k, b.notify[k] !== false]));
      if ('digestHour' in b) patch.tgDigestHour = Math.min(23, Math.max(0, Math.round(Number(b.digestHour) || 0)));
      if ('tgApi' in b) patch.tgApi = String(b.tgApi || '').trim().slice(0, 200);
      if ('vercel' in b) patch.tgVercel = !!b.vercel;
      store.updateSettings(patch);
      if ('enabled' in b || 'tgApi' in b || 'vercel' in b) await restartBot();
      return json(res, 200, status());
    }
    if (p === '/api/tgbot/test' && m === 'POST') {
      if (!owner()) return json(res, 400, { error: 'Сначала привяжите телефон' });
      const r = await send('🔔 Проверка: бот на связи и слушается.', [HOME], { reply_markup: REPLY_KB });
      return json(res, 200, { ok: !!r });
    }
    return json(res, 404, { error: 'Нет такого адреса' });
  } catch (e) {
    return json(res, 400, { error: e?.message || String(e) });
  }
}
