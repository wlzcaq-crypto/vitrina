// Мессенджеры в браузере программы: WhatsApp Web, Telegram Web, MAX и VK.
// Человек один раз входит в каждый (QR-код с телефона) в окне браузера программы, вход сохраняется в профиле
// браузера (data/browser-profile). Дальше программа сама:
//  • проверяет, есть ли у номера телефона WhatsApp, Telegram, MAX, сообщество VK;
//  • отправляет готовое сообщение (автоотправка, lib/outreach.js решает, кому, когда и с какими паузами).
// Для каждого мессенджера держим свою вкладку: открывать WhatsApp заново на каждый номер долго.
// Вёрстка этих сайтов меняется, поэтому на непонятной странице сохраняем снимок и текст в data/msgr-debug
// и честно возвращаем «не понял», а не «нет».
import { join } from './chat-log.js';
import fs from 'node:fs';
import path from 'node:path';
import * as cdp from './browser/cdp.js';
import { DATA_DIR } from './paths.js';
import { attachAndSend, uploading } from './msgr-file.js';

// Кнопка «Остановить»: пока сообщение не отправлено, всё прерывается сразу. curSignal — сигнал текущего
// действия (они идут строго по одному, см. serial).
let curSignal = null;
const stoppedErr = () => Object.assign(new Error('Остановлено'), { code: 'stopped' });
async function sleep(ms, signal = curSignal) {
  await cdp.sleep(ms, signal);
  if (curSignal?.aborted) throw stoppedErr();
}
/**
 * Вкладка, у которой после «Остановить» любое действие сразу обрывается, в том числе нажатие «Отправить».
 * Без кнопки сигнал пустой: отметка «уже отправили» (committed) нужна и тогда.
 */
function stoppable(page, signal = new AbortController().signal) {
  const p = Object.create(page);
  p.committed = false;
  // точка невозврата: дальше сообщение уходит, поэтому дожидаемся подтверждения и честно его отмечаем
  p.commit = () => { if (signal.aborted) throw stoppedErr(); p.committed = true; curSignal = null; };
  const wrap = (fn) => (...args) => {
    if (p.committed) return fn(...args);
    if (signal.aborted) return Promise.reject(stoppedErr());
    let off;
    const stop = new Promise((_, rej) => { off = () => rej(stoppedErr()); signal.addEventListener('abort', off, { once: true }); });
    return Promise.race([fn(...args), stop]).finally(() => signal.removeEventListener('abort', off));
  };
  for (const k of ['send', 'evaluate', 'navigate', 'waitFor']) p[k] = wrap(page[k].bind(page));
  return p;
}
/** Выполнить действие с вкладкой key так, чтобы signal прерывал его сразу, даже если оно ещё ждёт очереди */
function run(signal, fn) {
  let started = false;
  const job = serial(async () => {
    if (signal?.aborted) throw stoppedErr();
    started = true;
    curSignal = signal || null;
    try {
      return await fn();
    } catch (e) {
      throw signal?.aborted && !e.sent ? stoppedErr() : e;
    } finally {
      curSignal = null;
    }
  });
  if (!signal) return job;
  job.catch(() => {});
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => { if (!started) reject(stoppedErr()); }, { once: true });
    if (signal.aborted && !started) reject(stoppedErr());
    job.then(resolve, reject);
  });
}
export const SERVICES = {
  wa: { name: 'WhatsApp', home: 'https://web.whatsapp.com/' },
  tg: { name: 'Telegram', home: 'https://web.telegram.org/k/' },
  max: { name: 'MAX', home: 'https://web.max.ru/' },
  vk: { name: 'VK', home: 'https://vk.com/feed' },
};
const DEBUG_DIR = path.join(DATA_DIR, 'msgr-debug');

/** 7XXXXXXXXXX из любого написания российского номера */
export function phoneDigits(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d.length >= 11 && d.length <= 13 ? d : '';
}
const isMobileRu = (d) => /^79\d{9}$/.test(d);
const rnd = (a, b) => a + Math.random() * (b - a);

// ───────── вкладки ─────────
const tabs = {};
let chain = Promise.resolve();
// Отправка, проверка номеров и вход идут строго по одному и ни с чем не пересекаются.
// Чтение переписок (shared) идёт в нескольких вкладках сразу, но только пока таких действий нет:
// во время отправки ни один чат не переключается.
let pending = 0; // сколько действий serial ждут или идут
let reading = 0;
const lanes = {}; // по одной очереди на вкладку чтения
let wake = [];
const changed = () => { const w = wake; wake = []; for (const f of w) f(); };
const until = async (ok) => { while (!ok()) await new Promise((r) => wake.push(r)); };
function serial(fn) {
  pending++;
  const run = chain.then(async () => { await until(() => reading === 0); return fn(); }).finally(() => { pending--; changed(); });
  chain = run.catch(() => {});
  return run;
}
function shared(lane, fn) {
  const run = (lanes[lane] || Promise.resolve()).then(async () => {
    await until(() => pending === 0);
    reading++;
    try { return await fn(); } finally { reading--; changed(); }
  });
  lanes[lane] = run.catch(() => {});
  return run;
}
async function alive(page) {
  if (!page || page.closed || page.conn?.closed) return false;
  try {
    await page.evaluate('1', { timeout: 4000 });
    return true;
  } catch {
    return false;
  }
}
let opening = Promise.resolve(); // вкладки открываем по одной, иначе две очереди возьмут одну и ту же пустую
async function tab(key) {
  if (tabs[key]) tabs[key].openChat = null; // сейчас на вкладке откроют что-то другое
  if (await alive(tabs[key])) return tabs[key];
  const job = opening.then(() => cdp.newPage());
  opening = job.catch(() => {});
  tabs[key] = await job;
  return tabs[key];
}
/** Закрыть дополнительные вкладки чтения (max2): они нужны только на время проверки ответов */
export async function closeReaders() {
  for (const k of Object.keys(tabs).filter((x) => /\d$/.test(x))) {
    await lanes[k];
    const page = tabs[k];
    delete tabs[k];
    await page?.close?.().catch(() => {});
  }
}
async function goto(page, url, { reload = false } = {}) {
  const cur = await page.url();
  if (!reload && cur && cur.split('#')[0] === url.split('#')[0] && cur === url) return;
  await page.navigate(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
}

async function debugDump(page, label) {
  try {
    fs.mkdirSync(DEBUG_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const base = path.join(DEBUG_DIR, `${label}-${stamp}`);
    const shot = await page.send('Page.captureScreenshot', { format: 'png' }, 20000).catch(() => null);
    if (shot?.data) fs.writeFileSync(base + '.png', Buffer.from(shot.data, 'base64'));
    const text = await page.evaluate(`(document.body && document.body.innerText || '').slice(0, 4000)`).catch(() => '');
    fs.writeFileSync(base + '.txt', `${await page.url()}\n\n${text}`);
    // держим только последние 40 файлов
    const files = fs.readdirSync(DEBUG_DIR).sort();
    for (const f of files.slice(0, Math.max(0, files.length - 40))) fs.rmSync(path.join(DEBUG_DIR, f), { force: true });
    return base;
  } catch {
    return '';
  }
}

// Ввод текста как с клавиатуры: строки через Shift+Enter (Enter в мессенджерах отправляет)
async function typeText(page, text) {
  page.typed = true;
  const lines = String(text).replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]) await page.send('Input.insertText', { text: lines[i] });
    if (i < lines.length - 1) {
      const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, modifiers: 8 };
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    }
    await sleep(rnd(40, 120));
  }
}
async function pressEnter(page) {
  const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
  await page.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', ...k });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
}

// Общие куски для выполнения внутри страницы
const JS_VISIBLE = `const vis = (e) => !!e && e.offsetParent !== null && e.getBoundingClientRect().width > 0;`;
const jsFocus = (sels) => `(() => { ${JS_VISIBLE}
  for (const s of ${JSON.stringify(sels)}) for (const e of document.querySelectorAll(s)) if (vis(e)) { e.focus(); e.click && e.click(); return true; }
  return false; })()`;
const jsText = (sels) => `(() => { ${JS_VISIBLE}
  for (const s of ${JSON.stringify(sels)}) for (const e of document.querySelectorAll(s)) if (vis(e)) return (e.innerText || e.value || '').trim();
  return null; })()`;
const jsClick = (sels) => `(() => { ${JS_VISIBLE}
  for (const s of ${JSON.stringify(sels)}) for (const e of document.querySelectorAll(s)) if (vis(e)) { (e.closest('button,[role=button]') || e).click(); return true; }
  return false; })()`;

// ───────── описание каждого мессенджера ─────────
const WA = {
  composer: ['#main footer [contenteditable="true"]', 'footer [contenteditable="true"][role="textbox"]', 'footer div[contenteditable="true"]'],
  title: ['#main header span[dir="auto"][title]', '#main header span[dir="auto"]', '#main header [title]'],
  send: ['[data-icon="wds-ic-send-filled"]', '[data-icon="send"]', 'button[aria-label="Отправить"]', 'button[aria-label="Send"]'],
  // что сейчас на странице: login | ready | chat | invalid | loading
  state: `(() => { ${JS_VISIBLE}
    const t = (document.body && document.body.innerText || '').slice(0, 3000);
    for (const d of document.querySelectorAll('[role="dialog"], [data-animate-modal-popup="true"], div[data-animate-modal-body]'))
      if (/недействител|invalid|не зарегистр|isn.t on whatsapp|not on whatsapp|нет в whatsapp|не использует whatsapp/i.test(d.innerText || '')) return 'invalid';
    if (/недействител|phone number shared via url is invalid/i.test(t)) return 'invalid';
    if ([...document.querySelectorAll('#main footer [contenteditable="true"], footer [contenteditable="true"][role="textbox"]')].some(vis)) return 'chat';
    if (document.querySelector('canvas[aria-label], div[data-ref] canvas, [data-testid="qrcode"]') || /(Steps to log in|Как войти|Чтобы использовать WhatsApp на компьютере|Use WhatsApp on your computer|Войдите по номеру|Log in with phone number|Сканируйте QR-код|Scan the QR code)/i.test(t)) return 'login';
    if (document.querySelector('#pane-side, #side, [aria-label="Список чатов"], [aria-label="Chat list"]')) return 'ready';
    return 'loading'; })()`,
};

const TG = {
  composer: ['.input-message-input[contenteditable="true"]:not(.input-field-input-fake)', '#editable-message-text', '.composer [contenteditable="true"]'],
  title: ['.chat-info .peer-title', '.chat-info-container .peer-title', '.ChatInfo .fullName', '.MiddleHeader .fullName'],
  send: ['button.btn-send', '.btn-send-container button', 'button.send', 'button[aria-label="Send Message"]'],
  state: `(() => { ${JS_VISIBLE}
    const t = (document.body && document.body.innerText || '').slice(0, 3000);
    if ([...document.querySelectorAll('.page-sign, .page-signQR, .page-signImport, #auth-pages, .auth-form, .qr-container')].some(vis) || /(Log in to Telegram by QR Code|Вход в Telegram по QR-коду|Войти по номеру телефона|Log in by phone Number|Scan from mobile Telegram)/i.test(t)) return 'login';
    const comp = [...document.querySelectorAll('.input-message-input[contenteditable="true"]:not(.input-field-input-fake), #editable-message-text')].some(vis);
    const title = [...document.querySelectorAll('.chat-info .peer-title, .ChatInfo .fullName')].some(vis);
    if (comp && title) return 'chat';
    if (title) return 'chat-ro';
    if ([...document.querySelectorAll('.toast, .Notification, .popup-alert')].some((e) => vis(e) && /(не существует|не найден|not exist|doesn.t exist|not found|not registered|не зарегистр|invalid)/i.test(e.innerText || ''))) return 'invalid';
    if (document.querySelector('#column-left .chatlist, .chatlist-container, #LeftColumn, .chat-list')) return 'ready';
    return 'loading'; })()`,
};

const MAX = {
  // Вход определяем по признакам экрана входа (QR, поле телефона, код), а не по поиску:
  // вёрстка MAX меняется, а экран входа узнаётся надёжнее. Нет экрана входа и страница наполнилась → вошли.
  state: `(() => { ${JS_VISIBLE}
    if (document.readyState === 'loading' || !document.body) return 'loading';
    // ключ входа веб-версии MAX: есть — значит вошли (проверено на ПК пользователя 20.12)
    try { if (localStorage.getItem('__oneme_auth')) return 'ready'; } catch (e) {}
    const t = (document.body.innerText || '').slice(0, 4000);
    const big = (e) => { const r = e.getBoundingClientRect(); return vis(e) && r.width >= 120 && r.height >= 120 && Math.abs(r.width - r.height) < 40; };
    const qr = [...document.querySelectorAll('canvas, svg, img')].some((e) => big(e) && (/qr/i.test((e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) + ' ' + (e.getAttribute('alt') || '') + ' ' + (e.parentElement?.className || '')) || /QR/i.test(t)));
    const tel = [...document.querySelectorAll('input[type="tel"], input[autocomplete*="tel"], input[name*="phone" i], input[inputmode="numeric"]')].some(vis);
    const loginText = /(Сканируйте QR|Отсканируйте QR|QR-код|Войти по номеру|Вход по номеру|Введите номер|Получить код|Введите код|Код из SMS|Войдите в MAX|Добро пожаловать в MAX)/i.test(t);
    if (/\\/(login|auth|signin)/i.test(location.pathname) || qr || (tel && loginText) || (loginText && t.length < 600)) return 'login';
    const chat = [...document.querySelectorAll('[contenteditable="true"], [role="textbox"], [role="search"], input[type="search"], input[placeholder]')].some(vis);
    const items = [...document.querySelectorAll('[role="listitem"], [role="option"], li, a[href]')].filter((e) => vis(e) && e.getBoundingClientRect().left < innerWidth / 2).length;
    if (chat || items >= 3 || t.length > 200) return 'ready';
    return 'loading'; })()`,
};

async function waitState(page, expr, { want, timeout = 30000 } = {}) {
  const end = Date.now() + timeout;
  let st = 'loading';
  while (Date.now() < end) {
    st = (await page.evaluate(expr, { timeout: 8000 }).catch(() => 'loading')) || 'loading';
    if (want ? want.includes(st) : st !== 'loading') return st;
    await sleep(700);
  }
  return st;
}

// ───────── вход ─────────
const LOGIN_EXPR = { wa: WA.state, tg: TG.state, max: MAX.state };

/** Вошли ли мы в мессенджер. Открывает вкладку, если её нет. → 'ready' | 'login' | 'unknown' */
export function loginState(key) {
  return serial(async () => {
    const page = await tab(key);
    if (key === 'vk') {
      await goto(page, SERVICES.vk.home);
      await sleep(2500);
      const ok = await page.evaluate(`!!document.querySelector('#top_profile_link, [data-testid="header-profile-menu-button"], .TopNavBtn__profileLink, #l_msg, a[href="/im"]')`).catch(() => false);
      return ok ? 'ready' : 'login';
    }
    const cur = await page.url();
    if (!cur.startsWith(SERVICES[key].home.replace(/\/k\/$/, ''))) await goto(page, SERVICES[key].home);
    const st = await waitState(page, LOGIN_EXPR[key], { timeout: 45000 });
    return st === 'login' ? 'login' : st === 'loading' ? 'unknown' : 'ready';
  });
}

/**
 * Показать окно мессенджера, чтобы человек вошёл (QR-код). Ждёт до timeoutMs, пока вход не случится.
 * onStatus(text) — что сказать человеку.
 */
export function login(key, { timeoutMs = 5 * 60000, onStatus = () => {}, signal } = {}) {
  return serial(async () => {
    const page = await tab(key);
    await goto(page, SERVICES[key].home);
    await cdp.showWindow(page).catch(() => {});
    onStatus(`Войдите в ${SERVICES[key].name} в открывшемся окне: отсканируйте QR-код телефоном или войдите по номеру`);
    const end = Date.now() + timeoutMs;
    let ok = false, hits = 0;
    while (Date.now() < end && !signal?.aborted) {
      await sleep(2000, signal);
      if (signal?.aborted) break;
      if (key === 'vk') {
        ok = await page.evaluate(`!!document.querySelector('#top_profile_link, [data-testid="header-profile-menu-button"], .TopNavBtn__profileLink, #l_msg, a[href="/im"]')`).catch(() => false);
      } else {
        const st = await page.evaluate(LOGIN_EXPR[key], { timeout: 8000 }).catch(() => 'loading');
        hits = st === 'ready' || st === 'chat' ? hits + 1 : 0;
        ok = hits >= 2; // два раза подряд: не принимать за вход промежуточный экран
      }
      if (ok) break;
    }
    if (signal?.aborted) ok = !!signal.reason?.manual; // человек нажал «Я вошёл»
    if (ok && !signal?.aborted) await sleep(3000); // WhatsApp ещё догружает чаты
    await cdp.hideWindow(page).catch(() => {});
    return ok;
  });
}

/** Вывести окно браузера на экран (посмотреть, что делает автоотправка) или спрятать */
export async function setVisible(on, key) {
  const page = key && tabs[key] && (await alive(tabs[key])) ? tabs[key] : null;
  if (on) await cdp.showWindow(page).catch(() => {});
  else await cdp.hideWindow(page).catch(() => {});
}

// ───────── WhatsApp ─────────
async function waOpen(page, digits, text = '') {
  // /send?phone= перезагружает WhatsApp Web (10–20 с), зато надёжно говорит, есть ли номер
  const url = `https://web.whatsapp.com/send?phone=${digits}${text ? `&text=${encodeURIComponent(text)}` : ''}`;
  await page.navigate(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  return waitState(page, WA.state, { want: ['chat', 'invalid', 'login'], timeout: 60000 });
}

async function waCheck(page, digits) {
  const st = await waOpen(page, digits);
  if (st === 'login') return { status: 'login' };
  if (st === 'invalid') return { status: 'no' };
  if (st === 'chat') {
    const name = await page.evaluate(jsText(WA.title)).catch(() => '');
    return { status: 'yes', name: name || '' };
  }
  return { status: 'unknown', debug: await debugDump(page, 'wa-check') };
}

async function waSend(page, digits, text) {
  const st = await waOpen(page, digits, text);
  if (st === 'login') throw Object.assign(new Error('Не выполнен вход в WhatsApp'), { code: 'login' });
  if (st === 'invalid') throw Object.assign(new Error('У этого номера нет WhatsApp'), { code: 'no' });
  if (st !== 'chat') throw Object.assign(new Error('WhatsApp не открыл чат'), { debug: await debugDump(page, 'wa-send') });
  page.typed = true; // текст вставлен через адрес
  await sleep(rnd(1200, 2500));
  let typed = (await page.evaluate(jsText(WA.composer)).catch(() => '')) || '';
  if (!typed) {
    await page.evaluate(jsFocus(WA.composer));
    await typeText(page, text);
    await sleep(500);
    typed = (await page.evaluate(jsText(WA.composer)).catch(() => '')) || '';
  }
  if (!typed) throw Object.assign(new Error('Не получилось вставить текст в WhatsApp'), { debug: await debugDump(page, 'wa-type') });
  await sleep(rnd(800, 1800));
  page.commit?.();
  if (!(await page.evaluate(jsClick(WA.send)).catch(() => false))) {
    await page.evaluate(jsFocus(WA.composer));
    await pressEnter(page);
  }
  return confirmSent(page, WA.composer, 'wa');
}

// Мессенджер упёрся в лимит: «слишком много», «можно писать только взаимным контактам», «попробуйте позже».
// Смотрим только всплывающие окна и подсказки, а не всю страницу: в переписке слово «лимит» может быть и так.
const LIMIT_RE = /(лимит|слишком мно|слишком част|превышен|достигнут[ао]? (предел|максимум)|временно (нельзя|не можете|ограничен|запрещ)|можете писать только|только взаимн|ограничили отправку|отправка (сообщений )?ограничена|новым контактам|too many|flood|limit|only send messages to mutual|try again later|попробуйте (позже|через))/i;
// Не «подождите», а ограничение самого аккаунта: такое само за сутки не проходит
const BAN_RE = /(аккаунт|профиль|номер|уч[её]тн\S+ запис\S+)[^.!?\n]{0,40}(ограничен|заблокирован|приостановлен|заморожен)|(ограничен|заблокирован|приостановлен|заморожен)[а-яё]*[^.!?\n]{0,20}(аккаунт|профиль|уч[её]тн)|вы заблокированы|подозрительн\S+ (активност|действи)|жалоб\S* на спам|за (рассылку|спам)|только взаимн|only send messages to mutual|account[^.!?\n]{0,40}(banned|restricted|limited|suspended|frozen|blocked|not allowed)|reported as spam/i;
const JS_LIMIT = `(() => { ${JS_VISIBLE}
  const sels = '[role="dialog"], [role="alert"], [role="alertdialog"], [role="status"], .toast, .popup, .popup-alert, .Notification, [class*="toast" i], [class*="snack" i], [class*="popup" i], [class*="modal" i], [class*="notif" i], [class*="error" i], [class*="warning" i]';
  for (const e of document.querySelectorAll(sels)) { if (!vis(e)) continue; const t = (e.innerText || '').trim(); if (t && t.length < 600 && (${LIMIT_RE}.test(t) || ${BAN_RE}.test(t))) return t.slice(0, 200); }
  return ''; })()`;
async function limitHit(page) {
  return (await page.evaluate(JS_LIMIT, { timeout: 5000 }).catch(() => '')) || '';
}
const limitErr = (key, why) => Object.assign(new Error(`${SERVICES[key]?.name || key}: лимит сообщений${why ? ` («${why.slice(0, 120)}»)` : ''}`), { code: 'limit', quote: why || '', banned: BAN_RE.test(why || '') });

// Отправлено, если поле ввода опустело и мессенджер не показал окно про лимит
async function confirmSent(page, composerSels, label) {
  const key = label.split('-')[0];
  const end = Date.now() + 12000;
  while (Date.now() < end) {
    await sleep(600);
    const lim = await limitHit(page);
    if (lim) { await debugDump(page, label + '-limit'); throw limitErr(key, lim); }
    const t = await page.evaluate(jsText(composerSels)).catch(() => null);
    if (t === '' || t === null) {
      await sleep(rnd(1500, 3000)); // даём сообщению уйти, прежде чем трогать вкладку
      const late = await limitHit(page); // окно про лимит бывает и после отправки
      if (late) { await debugDump(page, label + '-limit'); throw limitErr(key, late); }
      return { ok: true };
    }
  }
  throw Object.assign(new Error('Сообщение осталось в поле ввода: не отправилось'), { code: 'undelivered', debug: await debugDump(page, label + '-notsent') });
}

// ───────── Telegram ─────────
// Веб-версия Telegram без связи: сообщение повисает на «часиках» и пропадает, когда уходим со страницы
const TG_OFFLINE = `/Waiting for network|Connecting|Reconnect|Ожидание сети|Соединени/i.test((document.querySelector('#column-left .sidebar-header, #LeftColumn .left-header')?.innerText || '').slice(0, 200))`;
const offlineErr = () => Object.assign(new Error('У Telegram нет связи: сообщение не ушло. Проверьте интернет или VPN'), { code: 'offline' });

// 'channel': по адресу открылся канал или группа (у них номер чата с минусом), а не человек. Личных сообщений там нет
async function tgOpen(page, target) {
  const st = await tgOpenAny(page, target);
  return (st === 'chat' || st === 'chat-ro') && String(await page.evaluate(TG_PEER).catch(() => '')).startsWith('-') ? 'channel' : st;
}
const channelErr = () => Object.assign(new Error('Это канал или группа в Telegram, а не личный аккаунт: туда не пишу'), { code: 'channel' });
async function tgOpenAny(page, target) {
  // target: 7XXXXXXXXXX (номер) или имя пользователя
  const addr = /^\d{10,13}$/.test(target) ? `tg://resolve?phone=${target}` : `tg://resolve?domain=${target}`;
  // полная перезагрузка: иначе может остаться открытым прошлый чат и мы примем его за найденный
  await page.navigate('about:blank').catch(() => {});
  await page.navigate(`${SERVICES.tg.home}#?tgaddr=${encodeURIComponent(addr)}`, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  const first = await waitState(page, TG.state, { want: ['login', 'chat', 'chat-ro', 'invalid', 'ready'], timeout: 45000 });
  if (first !== 'ready') return first;
  // список чатов уже есть, ждём, откроется ли чат по ссылке
  return waitState(page, TG.state, { want: ['chat', 'chat-ro', 'invalid', 'login'], timeout: 12000 }).then((s) => (s === 'loading' ? 'ready' : s));
}

async function tgCheck(page, digits) {
  const st = await tgOpen(page, digits);
  if (st === 'login') return { status: 'login' };
  if (st === 'invalid' || st === 'ready' || st === 'channel') return { status: 'no' }; // список открылся, чат по номеру нет: номера нет или его скрыли
  if (st === 'chat' || st === 'chat-ro') {
    const name = await page.evaluate(jsText(TG.title)).catch(() => '');
    const hash = await page.evaluate('location.hash').catch(() => '');
    const user = (String(hash).match(/^#@([\w.]{4,})/) || [])[1] || '';
    return { status: 'yes', name: name || '', username: user };
  }
  return { status: 'unknown', debug: await debugDump(page, 'tg-check') };
}

async function tgSend(page, target, text) {
  const st = await tgOpen(page, target);
  if (st === 'login') throw Object.assign(new Error('Не выполнен вход в Telegram'), { code: 'login' });
  if (st === 'invalid' || st === 'ready') throw Object.assign(new Error('В Telegram такой человек не нашёлся'), { code: 'no' });
  if (st === 'channel') throw channelErr();
  if (st === 'chat-ro') throw Object.assign(new Error('В этот чат Telegram писать нельзя (закрытые сообщения)'), { code: 'no' });
  if (st !== 'chat') throw Object.assign(new Error('Telegram не открыл чат'), { debug: await debugDump(page, 'tg-send') });
  await sleep(rnd(1200, 2500));
  // без связи не пишем: сообщение не уйдёт, а поле ввода при этом очистится, как будто всё хорошо
  if (!(await page.waitFor(`!(${TG_OFFLINE})`, { timeout: 25000, interval: 700 }))) throw offlineErr();
  if (!(await page.evaluate(jsFocus(TG.composer)))) throw Object.assign(new Error('Не нашлось поле ввода Telegram'), { debug: await debugDump(page, 'tg-type') });
  await typeText(page, text);
  await sleep(rnd(800, 1800));
  const typed = (await page.evaluate(jsText(TG.composer)).catch(() => '')) || '';
  if (!typed) throw Object.assign(new Error('Не получилось вставить текст в Telegram'), { debug: await debugDump(page, 'tg-type') });
  page.commit?.();
  if (!(await page.evaluate(jsClick(TG.send)).catch(() => false))) {
    await page.evaluate(jsFocus(TG.composer));
    await pressEnter(page);
  }
  const chat = await page.evaluate(TG_PEER).catch(() => '');
  return { ...(await confirmSent(page, TG.composer, 'tg')), chat: chat || '' };
}

// ───────── папка в Telegram ─────────
// Боты личными папками не управляют, а веб-версия, где уже выполнен вход, умеет. Кнопки не нажимаем: Telegram Web K
// держит в window свой rootScope, и мы зовём те же функции, что и его меню «Добавить в папку»
// (исходники: github.com/morethanwords/tweb, lib/storages/filters.ts, проверено 22.12.2026).
// Чужие папки не меняются: пишем только в «Лиды», а список перед этим всегда берём с сервера, иначе новая
// папка могла бы занять номер существующей.
export const TG_FOLDER = 'Лиды';
const TG_PEER = `String((window.appImManager && window.appImManager.chat && window.appImManager.chat.peerId) || document.querySelector('.chat-info .peer-title[data-peer-id]')?.dataset.peerId || '')`;
const jsTgFolder = (chat, name) => `(async () => {
  const peerId = ${Number(chat)}, name = ${JSON.stringify(name)};
  const m = window.rootScope && window.rootScope.managers;
  if (!m || !m.filtersStorage || !m.appPeersManager) return { err: 'Telegram поменял устройство страницы' };
  const load = async () => (await m.filtersStorage.getDialogFilters(true)).filter((f) => f.id > 1);
  const title = (f) => String((f.title && f.title.text !== undefined ? f.title.text : f.title) || '').trim();
  const has = (f) => [f.includePeerIds, f.pinnedPeerIds].some((l) => (l || []).includes(peerId));
  const limit = async (k, d) => Number(await m.apiManager.getLimit(k).catch(() => d)) || d;
  // «Лиды», «Лиды 2», «Лиды 🔥»: человек мог подписать папку по-своему. Папки по ссылке (общие) не трогаем
  const ours = (list) => list.filter((f) => f._ === 'dialogFilter' && title(f).toLowerCase().startsWith(name.toLowerCase()) && !/^\\p{L}/u.test(title(f).slice(name.length)));
  const all = await load(), mine = ours(all);
  // в исключениях — значит, человек сам убрал этот чат из папки
  if (mine.some((f) => has(f) || (f.excludePeerIds || []).includes(peerId))) return { ok: 'already' };
  const peer = await m.appPeersManager.getInputPeerById(peerId);
  if (!peer || peer._ === 'inputPeerEmpty') return { err: 'Telegram не узнал этот чат' };
  const max = await limit('folderPeers', 100);
  const free = mine.find((f) => new Set([...(f.includePeerIds || []), ...(f.pinnedPeerIds || [])]).size < max);
  if (free) {
    await m.filtersStorage.updateDialogFilter({ ...free, include_peers: [...(free.include_peers || []), peer], includePeerIds: [...(free.includePeerIds || []), peerId] });
  } else {
    if (all.length >= (await limit('folders', 10))) return { err: 'в Telegram уже максимум папок, для «' + name + '» нет места', full: true };
    let n = 1; const names = all.map(title); while (names.includes(n > 1 ? name + ' ' + n : name)) n++;
    await m.filtersStorage.createDialogFilter({ _: 'dialogFilter', id: 0, title: { _: 'textWithEntities', text: n > 1 ? name + ' ' + n : name, entities: [] }, emoticon: '💼', pFlags: {},
      pinned_peers: [], include_peers: [peer], exclude_peers: [], pinnedPeerIds: [], includePeerIds: [peerId], excludePeerIds: [] });
  }
  return ours(await load()).some(has) ? { ok: free ? 'added' : 'created' } : { err: 'Telegram не подтвердил, что чат в папке' };
})().catch((e) => ({ err: String((e && (e.type || e.message)) || e).slice(0, 150) }))`;
/** Положить чат Telegram в папку «Лиды» (создаст, если её нет). chat — номер чата из readChat или sendMessage */
export function tgToFolder(chat, { signal, name = TG_FOLDER } = {}) {
  return run(signal, async () => {
    if (!/^-?\d+$/.test(String(chat))) throw new Error('неизвестен номер чата');
    const page = stoppable(await tab('tg'), signal);
    if (!(await page.url()).startsWith(SERVICES.tg.home)) throw new Error('Telegram не открыт');
    const r = await page.evaluate(jsTgFolder(chat, name));
    if (!r?.ok) throw Object.assign(new Error(r?.err || 'нет ответа'), { full: !!r?.full });
    return r.ok;
  });
}

// ───────── MAX ─────────
// Вёрстка снята с живого web.max.ru 21.12.2026:
//  • «+» над списком чатов — button[aria-label="Начать общение"], пункт меню «Найти по номеру»;
//  • окно — тег <dialog> БЕЗ role="dialog", поле номера — input type="text" inputmode="decimal",
//    кнопка «Найти в MAX» — button[type=submit], пока номер неполный, она disabled;
//  • номер есть — сразу открывается чат (адрес /123456), нет — в окне «Не нашли номер +7…»;
//  • поле сообщения — редактор Lexical с contenteditable="" (не "true"!), кнопка «Отправить сообщение».
const MAX_DIALOG = 'dialog[open], [role="dialog"]';
const MAX_PHONE = '[...document.querySelectorAll(' + JSON.stringify('dialog[open] input, [role="dialog"] input') + ')].filter(vis).pop()';

async function pressKey(page, key, code, vk, extra = {}) {
  const k = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, ...extra };
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
}

// Открыть окно «Найти по номеру» и встать в поле номера. → { ok: true } или { st, found: null, why }
async function maxFindWindow(page) {
  // Каждый раз с чистой страницы: открытый раньше чат нельзя принять за ответ на этот номер,
  // иначе сообщение ушло бы не тому человеку.
  await page.navigate(SERVICES.max.home, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  // окно браузера за экраном может быть без фокуса, а MAX без фокуса ввод не принимает
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  const st = await waitState(page, MAX.state, { want: ['ready', 'login'], timeout: 30000 });
  if (st === 'login') return { st: 'login' };
  if (st !== 'ready') return { st: 'unknown', why: 'страница не загрузилась' };
  // 1. «+»
  const plus = await page.waitFor(`(() => { ${JS_VIS_ANY}
    const btns = [...document.querySelectorAll('button, [role="button"]')].filter(vis);
    let b = btns.find((e) => /^(Начать общение|Создать|Новый чат|Написать)/i.test(e.getAttribute('aria-label') || ''));
    if (!b) b = btns.filter((e) => { const r = e.getBoundingClientRect(); return r.top < 90 && r.left < innerWidth * 0.45 && r.width >= 24 && r.width <= 56 && Math.abs(r.width - r.height) < 8 && e.getAttribute('aria-haspopup') && !(e.innerText || '').trim(); }).pop();
    if (!b) return false; b.click(); return true; })()`, { timeout: 15000, interval: 300 });
  if (!plus) return { st: 'ready', found: null, why: 'нет кнопки +' };
  // 2. пункт «Найти по номеру»
  const item = await page.waitFor(`(() => { ${JS_VIS_ANY}
    const e = [...document.querySelectorAll('[role="menuitem"], button, [role="button"], li')].filter((x) => vis(x) && /^\\s*Найти по номеру\\s*$/i.test(x.innerText || '')).pop();
    if (!e) return false; e.click(); return true; })()`, { timeout: 5000, interval: 250 });
  if (!item) return { st: 'ready', found: null, why: 'нет пункта «Найти по номеру»' };
  // 3. поле номера (без +7: код страны уже выбран)
  const inp = await page.waitFor(`(() => { ${JS_VIS_ANY} const e = ${MAX_PHONE}; if (!e) return false; e.focus(); return true; })()`, { timeout: 5000, interval: 250 });
  if (!inp) return { st: 'ready', found: null, why: 'нет поля номера' };
  return { ok: true, st: 'ready' };
}

// Найти номер: «+» → «Найти по номеру» → номер → «Найти в MAX». Если номер есть, чат уже открыт.
// Возвращает { st: 'login'|'ready'|'unknown', found: true|false|null, name, why }
async function maxFind(page, digits) {
  const d10 = digits.slice(-10);
  const w = await maxFindWindow(page);
  if (!w.ok) return w;
  await sleep(rnd(250, 500));
  await page.send('Input.insertText', { text: d10 });
  await sleep(rnd(500, 900));
  // ввод с «клавиатуры» не дошёл — ставим номер в поле напрямую
  const typed = await page.evaluate(`(() => { ${JS_VIS_ANY}
    const e = ${MAX_PHONE}; if (!e) return false;
    const want = ${JSON.stringify(d10)}, has = () => (e.value || '').replace(/\\D/g, '').endsWith(want);
    if (has()) return true;
    e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, want);
    e.dispatchEvent(new InputEvent('input', { bubbles: true, data: want, inputType: 'insertText' }));
    return has(); })()`).catch(() => false);
  if (!typed) return { st: 'ready', found: null, why: 'номер не вводится в поле' };
  // 4. «Найти в MAX»: ждём, пока кнопка станет активной
  const go = await page.waitFor(`(() => { ${JS_VIS_ANY}
    const b = [...document.querySelectorAll('dialog[open] button, [role="dialog"] button')].find((x) => vis(x) && !x.disabled && /Найти в MAX/i.test(x.innerText || ''));
    if (!b) return false; b.click(); return true; })()`, { timeout: 5000, interval: 250 });
  if (!go) return { st: 'ready', found: null, why: 'кнопка «Найти в MAX» не нажимается' };
  // 5. ответ: чат (окно закрылось, адрес стал /номер-чата) или «Не нашли номер»
  const res = await page.waitFor(`(() => { ${JS_VIS_ANY}
    const dlg = [...document.querySelectorAll(${JSON.stringify(MAX_DIALOG)})].filter(vis);
    if (/(не нашли номер|не найден|не зарегистр|нет в MAX|не удалось найти)/i.test(dlg.map((d) => d.innerText || '').join(' '))) return { found: false };
    if (dlg.length || !/^\\/-?\\d+/.test(location.pathname)) return false;
    const m = (document.querySelector('main') || document.body).innerText.match(/Окно чата с ([^\\n]+)/);
    return { found: true, chat: location.pathname.slice(1), name: m ? m[1].trim().slice(0, 80) : '' }; })()`, { timeout: 12000, interval: 400 });
  if (!res) return { st: 'ready', found: null, why: 'нет ответа на поиск' };
  return { st: 'ready', ...res };
}

async function maxCheck(page, digits) {
  const r = await maxFind(page, digits).catch((e) => ({ st: 'unknown', why: e.message }));
  if (process.env.VITRINA_DEBUG_MAX) console.log('maxFind', JSON.stringify(r));
  if (r.st === 'login') return { status: 'login' };
  if (r.found === true) return { status: 'yes', name: r.name || '', chat: r.chat || '' };
  if (r.found === false) return { status: 'no' };
  return { status: 'unknown', note: r.why || '', debug: await debugDump(page, 'max-find') };
}

// Вписать текст в открытый чат MAX и убедиться, что он там целиком. Не отправляет.
async function maxType(page, text) {
  const sel = ['[data-vitrina-composer]'];
  // чат открывается не мгновенно: ждём поле «Сообщение»
  if (!(await page.waitFor(JS_COMPOSER, { timeout: 12000, interval: 400 }))) throw Object.assign(new Error('MAX: не нашлось поле ввода'), { debug: await debugDump(page, 'max-type') });
  await sleep(rnd(800, 1500));
  await page.evaluate(JS_COMPOSER); // поле могло перерисоваться, пока чат догружался
  // остаток прошлой неудачной попытки не должен склеиться с новым текстом
  if (await page.evaluate(jsText(sel))) {
    await pressKey(page, 'a', 'KeyA', 65, { modifiers: 2, commands: ['selectAll'] });
    await pressKey(page, 'Backspace', 'Backspace', 8);
    await sleep(300);
  }
  await typeText(page, text);
  await sleep(rnd(800, 1800));
  const flat = (t) => String(t || '').replace(/\s+/g, '');
  if (flat(await page.evaluate(jsText(sel)).catch(() => '')) !== flat(text)) throw Object.assign(new Error('MAX: текст не вставился'), { debug: await debugDump(page, 'max-type') });
  return sel;
}

async function maxSend(page, digits, text) {
  const r = await maxFind(page, digits).catch((e) => ({ st: 'unknown', why: e.message }));
  if (r.st === 'login') throw Object.assign(new Error('Не выполнен вход в MAX'), { code: 'login' });
  if (r.found !== true) { const lim = await limitHit(page); if (lim) { await debugDump(page, 'max-limit'); throw limitErr('max', lim); } }
  if (r.found === false) throw Object.assign(new Error('В MAX этот номер не нашёлся'), { code: 'no' });
  if (r.found !== true) throw Object.assign(new Error('MAX: ' + (r.why || 'не понял результат поиска')), { debug: await debugDump(page, 'max-search') });
  const sel = await maxType(page, text);
  page.commit?.();
  if (!(await page.evaluate(jsClick(['button[aria-label="Отправить сообщение"]', 'button[aria-label^="Отправить"]'])).catch(() => false))) {
    await page.evaluate(jsFocus(sel));
    await pressEnter(page);
  }
  return { ...(await confirmSent(page, sel, 'max')), chat: r.chat || '' };
}

// Открыть известный чат по адресу web.max.ru/<номер чата> без поиска по телефону (/0 — «Избранное»).
// → 'login' | 'chat' | 'unknown'
async function maxOpenChat(page, chat) {
  if (!/^-?\d+$/.test(String(chat))) return 'unknown';
  await page.navigate(SERVICES.max.home + chat, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  const st = await waitState(page, MAX.state, { want: ['ready', 'login'], timeout: 30000 });
  if (st !== 'ready') return st === 'login' ? 'login' : 'unknown';
  const ok = await page.waitFor(`location.pathname === ${JSON.stringify('/' + chat)} && !!document.querySelector('main [role="textbox"], main [contenteditable]')`, { timeout: 12000, interval: 400 });
  return ok ? 'chat' : 'unknown';
}

// ───────── папка в MAX ─────────
// Вёрстка снята с живого web.max.ru 22.12.2026: правая кнопка на чате в списке → «Добавить в папку» →
// подменю (открывается наведением) со всеми папками и пунктом «Создать папку»; тот открывает форму
// с названием, где этот чат уже добавлен.
export const MAX_FOLDER = 'Лиды';
const jsRect = (find) => `(() => { ${JS_VIS_ANY} const e = (${find}); if (!e) return false; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;
const jsMenuItem = (text) => `[...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')].find((e) => vis(e) && (e.innerText || '').trim() === ${JSON.stringify(text)})`;
const mouse = (page, type, p, extra = {}) => page.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, ...extra });
/** Положить чат, открытый на странице, в папку. → 'added' | 'created' | 'already'; не вышло — ошибка */
async function maxPutFolder(page, chat, name) {
  if (!(await page.evaluate(`location.pathname === ${JSON.stringify('/' + chat)}`))) if ((await maxOpenChat(page, chat)) !== 'chat') throw new Error('чат не открылся');
  const cell = await page.waitFor(jsRect(`[...document.querySelectorAll('button[class*="cell--selected"]')].find((e) => vis(e) && e.getBoundingClientRect().left < innerWidth / 2)`), { timeout: 8000, interval: 300 });
  if (!cell) throw new Error('чата не видно в списке');
  await mouse(page, 'mousePressed', cell, { button: 'right', buttons: 2, clickCount: 1 });
  await mouse(page, 'mouseReleased', cell, { button: 'right', clickCount: 1 });
  const add = await page.waitFor(jsRect(jsMenuItem('Добавить в папку')), { timeout: 5000, interval: 250 });
  if (!add) throw new Error('нет пункта «Добавить в папку»');
  await sleep(300); // меню выезжает: координаты берём, когда встало
  await mouse(page, 'mouseMoved', (await page.evaluate(jsRect(jsMenuItem('Добавить в папку')))) || add);
  if (!(await page.waitFor(`(() => { ${JS_VIS_ANY} return !!(${jsMenuItem('Создать папку')}); })()`, { timeout: 5000, interval: 250 }))) throw new Error('не открылся список папок');
  await sleep(300);
  const item = await page.evaluate(`(() => { ${JS_VIS_ANY} const e = ${jsMenuItem(name)}; if (!e) return 'none';
    // галочка справа — чат уже там, а повторный клик его оттуда уберёт
    if (e.getAttribute('aria-checked') === 'true' || e.querySelectorAll('svg').length > 1) return 'already';
    e.click(); return 'added'; })()`);
  if (item === 'already') return item;
  if (item === 'added') {
    const say = await page.waitFor(`((document.body.innerText || '').match(/(Добавили|Удалили) чат (?:в папку|из папки)/) || [''])[1] || false`, { timeout: 5000, interval: 200 });
    if (say === 'Удалили') { await page.evaluate(`(() => { ${JS_VIS_ANY} ${jsMenuItem(name)}?.click(); })()`); await sleep(1000); return 'already'; }
    if (!say) throw new Error('MAX не подтвердил, что чат в папке');
    return item;
  }
  await page.evaluate(`(() => { ${JS_VIS_ANY} ${jsMenuItem('Создать папку')}?.click(); })()`);
  const inp = await page.waitFor(`(() => { ${JS_VIS_ANY} const e = [...document.querySelectorAll('main input[type="text"]')].find((x) => vis(x) && /Название папки/i.test(x.placeholder || '')); if (!e) return false; e.focus(); return true; })()`, { timeout: 8000, interval: 300 });
  if (!inp) throw new Error('не открылась форма новой папки');
  await page.send('Input.insertText', { text: name });
  await sleep(500);
  const ok = await page.waitFor(`(() => { ${JS_VIS_ANY} const i = [...document.querySelectorAll('main input[type="text"]')].find((x) => vis(x) && /Название папки/i.test(x.placeholder || '')); if (!i || i.value !== ${JSON.stringify(name)}) return false;
    const b = [...document.querySelectorAll('main button[type="submit"]')].find((x) => vis(x) && !x.disabled && /Создать папку/i.test(x.innerText || '')); if (!b) return false; b.click(); return true; })()`, { timeout: 5000, interval: 300 });
  if (!ok) throw new Error('папка не создаётся');
  // форма закрылась — папка создана
  if (!(await page.waitFor(`![...document.querySelectorAll('main input[type="text"]')].some((x) => /Название папки/i.test(x.placeholder || ''))`, { timeout: 8000, interval: 300 }))) throw new Error('форма новой папки не закрылась');
  await sleep(800);
  return 'created';
}
/** Положить чат MAX в папку «Лиды» (создаст, если её нет). chat — номер чата из адреса */
export function maxToFolder(chat, { signal, name = MAX_FOLDER } = {}) {
  return run(signal, async () => {
    const page = stoppable(await tab('max'), signal);
    try { return await maxPutFolder(page, String(chat), name); }
    catch (e) { if (signal?.aborted) throw e; throw Object.assign(e, { debug: await debugDump(page, 'max-folder') }); }
  });
}

// ───────── VK ─────────
// Найти человека VK по номеру нельзя (VK это закрыл). Ищем сообщество заведения: поиск сообществ по номеру,
// и берём только то, где этот номер действительно указан на странице.
async function vkCheck(page, digits) {
  const d10 = digits.slice(-10);
  const f = `+7 ${d10.slice(0, 3)} ${d10.slice(3, 6)}-${d10.slice(6, 8)}-${d10.slice(8)}`;
  let found = null;
  for (const q of [f, '8' + d10]) {
    await goto(page, `https://vk.com/search/communities?q=${encodeURIComponent(q)}`, { reload: true });
    await sleep(rnd(3000, 4500));
    if (await page.evaluate(`/\\/login|id\\.vk\\.com/.test(location.href) || !!document.querySelector('.VkIdForm, form[action*="login"]')`).catch(() => false)) return { status: 'login' };
    const links = await page.evaluate(`(() => {
      const out = [];
      for (const a of document.querySelectorAll('a[href]')) {
        const h = a.getAttribute('href') || '';
        const m = h.match(/^(?:https:\\/\\/vk\\.com)?\\/(club\\d+|public\\d+|[a-zA-Z][\\w.]{2,})$/);
        if (!m || /^(feed|im|search|friends|groups|video|music|clips|services|settings|apps|market|games|ads|support|terms|privacy|about|dev|jobs|blog|login|join)$/i.test(m[1])) continue;
        if (!out.includes(m[1])) out.push(m[1]);
        if (out.length >= 3) break;
      }
      return out; })()`).catch(() => []);
    for (const slug of links || []) {
      await goto(page, `https://vk.com/${slug}`, { reload: true });
      await sleep(rnd(2500, 4000));
      const has = await page.evaluate(`(() => {
        const t = document.body.innerText || '';
        const m = t.match(/(?:\\+7|8)[\\s(-]*\\d{3}[\\s)-]*\\d{3}[\\s-]*\\d{2}[\\s-]*\\d{2}/g) || [];
        return m.some((x) => x.replace(/\\D/g, '').slice(-10) === ${JSON.stringify(d10)}); })()`).catch(() => false);
      if (has) {
        const name = await page.evaluate(`(document.querySelector('h1, .page_name, [class*="Title"]')?.innerText || document.title || '').trim().slice(0, 80)`).catch(() => '');
        found = { status: 'yes', url: `https://vk.com/${slug}`, name };
        break;
      }
    }
    if (found) break;
  }
  return found || { status: 'no' };
}

// Видимость и для position:fixed (у них offsetParent пустой, а поле ввода и шапка в MAX/VK бывают fixed)
const JS_VIS_ANY = `const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };`;
// Написать сообщению сообществу (или странице) VK: кнопка «Написать сообщение» на его странице.
// Открывается переписка (vk.com/im…) или окошко чата, поле ввода — самое нижнее редактируемое.
const JS_COMPOSER = `(() => { ${JS_VIS_ANY}
  let best = null, y = -1;
  for (const e of document.querySelectorAll('[contenteditable=""], [contenteditable="true"], textarea')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width > 150 && r.bottom > y) { best = e; y = r.bottom; } }
  document.querySelectorAll('[data-vitrina-composer]').forEach((e) => e !== best && e.removeAttribute('data-vitrina-composer'));
  if (!best) return false; best.setAttribute('data-vitrina-composer', '1'); best.focus(); return true; })()`;

async function vkOpen(page, url) {
  const u = /^https?:/.test(url) ? url : 'https://vk.com/' + String(url).replace(/^\/+/, '');
  if (!/^https:\/\/(m\.)?vk\.(com|ru)\//.test(u)) return { st: 'no' };
  await goto(page, u, { reload: true });
  await sleep(rnd(2500, 4000));
  if (await page.evaluate(`/\\/login|id\\.vk\\.com/.test(location.href) || !!document.querySelector('.VkIdForm, form[action*="login"]')`).catch(() => false)) return { st: 'login' };
  const clicked = await page.evaluate(`(() => { ${JS_VISIBLE}
    const e = [...document.querySelectorAll('a, button, [role="button"]')].find((x) => vis(x) && /^\\s*(Написать сообщение|Сообщение|Написать|Message|Send message)\\s*$/i.test(x.innerText || x.getAttribute('aria-label') || ''));
    if (!e) return false; e.click(); return true; })()`).catch(() => false);
  if (!clicked) return { st: 'no' };
  const ok = await page.waitFor(JS_COMPOSER, { timeout: 12000, interval: 500 }).catch(() => false);
  return { st: ok ? 'chat' : 'unknown' };
}

// Открыть саму переписку VK: страница сообщества показывает её всплывающим окошком, где читать нечего
async function vkConvo(page, url) {
  const slug = String(url).replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
  let id = (slug.match(/^(?:club|public)(\d+)$/) || [])[1];
  id = id ? '-' + id : (slug.match(/^id(\d+)$/) || [])[1] || '';
  const login = `/\\/login|id\\.vk\\.(com|ru)/.test(location.href) || !!document.querySelector('.VkIdForm, form[action*="login"]')`;
  if (!id) {
    const u = /^https?:/.test(url) ? url : 'https://vk.com/' + String(url).replace(/^\/+/, '');
    if (!/^https:\/\/(m\.)?vk\.(com|ru)\//.test(u)) return 'invalid';
    await goto(page, u, { reload: true });
    id = await page.waitFor(`(() => { if (${login}) return 'login'; for (const a of document.querySelectorAll('a[href*="/im/convo/"]')) { const m = a.getAttribute('href').match(/\\/im\\/convo\\/(-?\\d+)/); if (m) return m[1]; } return false; })()`, { timeout: 12000, interval: 500 });
    if (id === 'login') return 'login';
    if (!id) return 'unknown';
  }
  await goto(page, 'https://vk.com/im/convo/' + id, { reload: true });
  const st = await page.waitFor(`(() => { if (${login}) return 'login'; return document.querySelector('.ConvoHistory__messageBlock, [class*="ConvoHistory"], [class*="ConvoComposer"]') ? 'chat' : false; })()`, { timeout: 20000, interval: 500 });
  return st || 'unknown';
}
async function vkSend(page, url, text) {
  const r = await vkOpen(page, url);
  if (r.st === 'login') throw Object.assign(new Error('Не выполнен вход в VK'), { code: 'login' });
  if (r.st === 'no') throw Object.assign(new Error('VK: у этой страницы закрыты сообщения'), { code: 'no' });
  if (r.st !== 'chat') throw Object.assign(new Error('VK не открыл переписку'), { debug: await debugDump(page, 'vk-send') });
  await sleep(rnd(1000, 2000));
  await page.evaluate(JS_COMPOSER);
  await typeText(page, text);
  await sleep(rnd(800, 1800));
  const sel = ['[data-vitrina-composer]'];
  if (!((await page.evaluate(jsText(sel)).catch(() => '')) || '')) throw Object.assign(new Error('VK: текст не вставился'), { debug: await debugDump(page, 'vk-type') });
  page.commit?.();
  await page.evaluate(jsFocus(sel));
  await pressEnter(page);
  return confirmSent(page, sel, 'vk');
}

// ───────── чтение переписки: ответили ли ─────────
// Все четыре мессенджера помечают свои и чужие сообщения в вёрстке. Раньше, когда пометок не находилось,
// сторону угадывали по положению на странице, и «ответами» становились значки кнопок Telegram и надписи
// сообщества VK (22.12.2026: 9 ложных «Ответили» из 15). Теперь нет пометок — нет и ответа.
// items: { side: 'out'|'in', text, state: 'ok'|'wait'|'lost', lost? }; empty — чат открыт, и он пуст.
const jsRead = (cap) => `(() => { ${JS_VIS_ANY}
  const SKIP = '.time, .time-inner, .reactions, .reply, .reply-markup, .webpage, .web, svg, .tgico, button, [data-icon], script, style';
  // текст с переносами строк и эмодзи (они бывают картинками с подписью)
  const tx = (e) => { let o = ''; for (const n of e.childNodes) {
    if (n.nodeType === 3) o += n.nodeValue;
    else if (n.nodeType === 1 && !n.matches(SKIP)) {
      if (n.tagName === 'BR') o += '\\n';
      else if (n.tagName === 'IMG') o += (n.alt || '').length <= 8 ? n.alt || '' : '';
      else o += /^(DIV|P|LI|BLOCKQUOTE)$/.test(n.tagName) ? '\\n' + tx(n) + '\\n' : tx(n);
    } } return o; };
  const tidy = (t) => String(t || '').replace(/[\\uE000-\\uF8FF\\u200B\\u200E\\u200F]/g, '').replace(/[^\\S\\n]+/g, ' ').replace(/ *\\n */g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 3000);
  const media = (b) => { const c = b.className + ' ' + b.innerHTML.slice(0, 20000);
    return /sticker/i.test(c) ? '[стикер]' : /voice|ptt|audio/i.test(c) ? '[голосовое сообщение]' : /round|video/i.test(c) ? '[видео]' : /document|file/i.test(c) ? '[файл]' : /<img|photo|canvas/i.test(c) ? '[фото]' : '[вложение]'; };
  // время: Telegram и WhatsApp хранят дату целиком, остальные показывают только «12:30»
  const time = (b, sel) => {
    const o = {}, ts = Number(b.dataset.timestamp), wa = b.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || '';
    const d = wa.match(/\\[(\\d{1,2}):(\\d{2}), (\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})\\]/);
    if (ts > 1e9) o.at = ts * 1000; else if (d) o.at = new Date(+d[5], d[4] - 1, +d[3], +d[1], +d[2]).getTime();
    for (const e of b.querySelectorAll('.time, time, span, div')) { if (e.childElementCount > 3 || (sel && e.closest(sel) && !e.closest('.time'))) continue; const m = (e.textContent || '').trim().match(/^\\D{0,12}(\\d{1,2}:\\d{2})$/); if (m) o.clock = m[1]; }
    return o; };
  const top = (list) => list.filter((x) => !list.some((y) => y !== x && y.contains(x)));
  const all = (b, sel) => tidy(top([...b.querySelectorAll(sel)]).map(tx).join('\\n'));
  const out = [];
  // MAX и VK: как выглядит неотправленное, вживую не видели. Ищем по названиям и подсказкам значков, сам текст сообщения не смотрим
  const failed = (w) => !!w && [w, ...w.querySelectorAll('*')].some((e) => !e.closest('[data-message-markup], [data-testid="vkme_message_text"]') && (/(^|[-_ ])(error|failed)|(Error|Failed)([-_ A-Z]|$)/.test(e.getAttribute('class') || '') || /не (отправлен|доставлен|удалось отправить)|ошибка отправки|отправить (повторно|ещё раз)|not sent|failed to send/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || ''))));
  const going = (w) => !!w && [...w.querySelectorAll('[aria-label], [title]')].some((e) => !e.closest('[data-message-markup], [data-testid="vkme_message_text"]') && /^(отправляется|отправка|sending|pending)/i.test(e.getAttribute('aria-label') || e.getAttribute('title') || ''));
  const done = (o = {}) => ({ via: 'class', items: out.slice(-${cap}), ...o });
  // Telegram: K и A
  const tg = [...document.querySelectorAll('.bubbles-inner .bubble.is-in, .bubbles-inner .bubble.is-out, .MessageList .Message')].filter((e) => !e.matches('.service, .is-date, .empty-bubble-placeholder'));
  if (tg.length || document.querySelector('.bubbles, .MessageList')) {
    for (const b of tg) {
      const own = b.matches('.is-out, .own');
      const lost = b.matches('.is-error') || !!b.querySelector('.icon-message-failed');
      const wait = b.matches('.is-sending') || !!b.querySelector('.icon-message-pending');
      out.push({ side: own ? 'out' : 'in', text: all(b, '.translatable-message, .message, .text-content') || media(b), state: lost ? 'lost' : wait ? 'wait' : 'ok', ...(own ? { lost } : {}), ...(own && b.matches('.is-read') ? { read: true } : {}), ...time(b, '.message, .text-content') });
    }
    if (tg.length) return done();
    // без связи Telegram показывает то, что запомнил: такому «пусто» верить нельзя
    if (${TG_OFFLINE} || /Updating|Обновлени/i.test((document.querySelector('#column-left .sidebar-header, #LeftColumn .left-header')?.innerText || '').slice(0, 200))) return null;
    return document.querySelector('.empty-bubble-placeholder, .MessageList .empty, .no-messages') ? done({ empty: true }) : null;
  }
  // WhatsApp
  if (document.querySelector('#main')) {
    // 22.12.2026 WhatsApp убрал классы message-in / message-out: теперь msg-container, а своё сообщение
    // отмечено подписью «Вы:», статусом «Отправлено» и хвостиком. Нет ни одной пометки (сообщение
    // в середине группы) — смотрим, к какому краю прижат пузырь
    const main = document.querySelector('#main').getBoundingClientRect();
    const side = (b) => {
      if (b.matches('.message-in, .message-out')) return b.matches('.message-out');
      const says = [...b.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label').trim());
      if (b.querySelector('[data-icon="tail-out"]') || says.some((t) => /^(Вы|You):$|^(Отправлено|Доставлено|Прочитано|Sent|Delivered|Read|Ожида\\S*|Pending)$/i.test(t))) return true;
      if (b.querySelector('[data-icon="tail-in"]') || says.some((t) => /^.{1,60}:$/.test(t))) return false;
      const r = b.getBoundingClientRect();
      return r.width ? main.right - r.right < r.left - main.left : null;
    };
    for (const b of top([...document.querySelectorAll('#main .message-in, #main .message-out, #main [data-testid="msg-container"]')])) {
      const own = side(b);
      if (own === null) continue;
      const says = [...b.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label').trim());
      const st = (re, icon) => says.some((t) => re.test(t)) || !!b.querySelector(icon);
      // одна серая галочка — до человека пока не дошло, часы — ещё не ушло; значков не видно — не знаем
      const two = st(/^(Доставлено|Прочитано|Delivered|Read)$/i, '[data-icon="msg-dblcheck"]'), one = st(/^(Отправлено|Sent)$/i, '[data-icon="msg-check"]'), clock = st(/^(Ожида\\S*|Pending)$/i, '[data-icon="msg-time"]'), err = !!b.querySelector('[data-icon="error"], [data-icon="msg-error"]');
      out.push({ side: own ? 'out' : 'in', text: all(b, '.selectable-text') || all(b, '.copyable-text span[dir]') || media(b), state: err ? 'lost' : clock ? 'wait' : 'ok', ...(own && (two || one || clock || err) ? { lost: !two } : {}), ...(own && says.some((t) => /^(Прочитано|Read)$/i.test(t)) ? { read: true } : {}), ...time(b, '.selectable-text') });
    }
    // мы сюда уже писали, пустым чат быть не может: значит, вёрстка опять сменилась
    return out.length ? done() : null;
  }
  // MAX: пометка «своё / чужое» есть у каждого сообщения (вёрстка снята 22.12.2026).
  // Только внутри сообщений: само поле ввода тоже помечено как «incoming»
  const mx = [...document.querySelectorAll('main [class*="messageWrapper"] [data-bubbles-variant="incoming"], main [class*="messageWrapper"] [data-bubbles-variant="outgoing"]')].filter((b) => !b.querySelector('[contenteditable]'));
  if (mx.length || document.querySelector('main [data-lexical-editor]')) {
    for (const b of mx) {
      const own = b.getAttribute('data-bubbles-variant') === 'outgoing', w = b.closest('[class*="messageWrapper"]'), bad = own && failed(w);
      out.push({ side: own ? 'out' : 'in', text: all(b, '[data-message-markup]') || media(b), state: bad ? 'lost' : own && going(w) ? 'wait' : 'ok', ...(bad ? { lost: true } : {}), ...time(b, '[data-message-markup]') });
    }
    return done();
  }
  // VK: свои сообщения лежат в .ConvoStack--out (вёрстка снята 22.12.2026)
  const vk = [...document.querySelectorAll('.ConvoHistory__messageBlock')];
  if (vk.length || document.querySelector('[class*="ConvoHistory"], [class*="ConvoComposer"]')) {
    for (const b of vk) {
      const own = !!b.closest('.ConvoStack--out'), bad = own && (/error|failed/i.test(b.className) || failed(b));
      out.push({ side: own ? 'out' : 'in', text: all(b, '[data-testid="vkme_message_text"]') || media(b), state: bad ? 'lost' : own && going(b) ? 'wait' : 'ok', ...(bad ? { lost: true } : {}), ...time(b, '[data-testid="vkme_message_text"]') });
    }
    return done();
  }
  return null;
})()`;
const JS_READ = jsRead(60);
// Прокрутить переписку к началу, чтобы мессенджер подгрузил более старые сообщения. false — листать нечего
const JS_UP = `(() => {
  let e = document.querySelector('.bubbles-inner .bubble, .MessageList .Message, #main .message-in, #main .message-out, #main [data-testid="msg-container"], main [class*="messageWrapper"], .ConvoHistory__messageBlock');
  while (e && !(e.scrollHeight > e.clientHeight + 40 && /auto|scroll|overlay/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
  if (!e) return false;
  e.scrollTop += 80; e.scrollTop = -1e7; e.dispatchEvent(new Event('scroll')); return true; })()`;

// «Читать далее»: длинное сообщение WhatsApp показывает не целиком
const JS_EXPAND = `[...document.querySelectorAll('#main .read-more-button')].slice(-10).map((e) => e.click()).length`;

const flatText = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/**
 * Дошло ли сообщение до переписки. Пустое поле ввода этого не доказывает: 22.12.2026 Telegram стирал поле,
 * а сообщения незнакомым не отправлял, и 13 заведений числились «Отправлено» зря.
 */
async function ensureSent(page, key, text, reopen = null) {
  const want = flatText(text).slice(0, 80);
  const last = (r) => (r?.items || []).filter((x) => x.side === 'out' && flatText(x.text).startsWith(want)).at(-1) || null;
  const look = () => page.evaluate(JS_READ, { timeout: 8000 }).catch(() => null);
  let mine = null, read = null;
  // «часики» — сообщение ещё уходит. Уйти со страницы сейчас значит потерять его, поэтому ждём до полутора минут.
  // VK отправляет из окошка на странице сообщества: там переписки нет, сразу откроем её ниже
  const watch = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < (mine?.state === 'wait' ? 90000 : ms)) {
      read = await look();
      mine = last(read);
      if (mine?.state === 'ok') {
        // мессенджеры сначала показывают сообщение и только потом получают отказ
        await sleep(key === 'tg' ? 1500 : 4000);
        const again = last(await look());
        if (again?.state === 'lost') mine = again;
        if (again?.state === 'wait') { mine = again; continue; }
        return;
      }
      if (mine?.state === 'lost') return;
      await sleep(700);
    }
  };
  await watch(key === 'vk' ? 2500 : 20000);
  if (mine?.state === 'ok') return true;
  const lim = await limitHit(page);
  await debugDump(page, key + (mine?.state === 'lost' ? '-lost' : '-nobubble'));
  if (lim) throw limitErr(key, lim);
  if (key === 'tg' && mine?.state !== 'lost' && (await page.evaluate(TG_OFFLINE).catch(() => false))) throw offlineErr();
  const lost = () => Object.assign(new Error(`${SERVICES[key].name}: сообщение не дошло, мессенджер его не принял`), { code: 'undelivered' });
  // твёрдо знаем, что не ушло: пометка об ошибке, а в Telegram ещё и вечные «часики» или пустой чат
  if (mine?.state === 'lost' || (key === 'tg' && read)) throw lost();
  // своего сообщения не видно: открываем чат заново и смотрим ещё раз
  if (reopen && (await reopen().catch(() => '')) === 'chat') {
    await sleep(rnd(2500, 4000));
    mine = null;
    await watch(12000);
    if (mine?.state === 'ok') return true;
    if (mine?.state === 'lost') throw lost();
    // переписка читается, а нашего сообщения в ней нет. Пустой чат ничего не доказывает: могла смениться вёрстка,
    // поэтому дополнительно ищем сам текст на странице
    const seen = await page.evaluate(`(${flatText})(document.body.innerText).includes(${JSON.stringify(want.slice(0, 30))})`).catch(() => true);
    if (!mine && read && !seen) throw lost();
  }
  // не верим на слово, что ушло, но и второй раз не пишем: решит следующая проверка чата или человек
  throw Object.assign(new Error(`${SERVICES[key].name}: не вижу сообщения в чате, не знаю, ушло ли оно`), { code: 'unsure' });
}

/**
 * Прочитать переписку с заведением. key: wa | tg | max | vk. target: номер, имя Telegram или ссылка VK.
 * chat — номер чата MAX, если он уже известен: тогда не ищем человека по телефону заново.
 * find: false — не искать по телефону совсем, даже если чат по адресу не открылся.
 * → { status: 'ok', items: [{ side: 'in'|'out', text }], replied, texts, empty, mine } | { status: 'login'|'no'|'unknown'|'channel' }
 */
export function readChat(key, target, { chat = '', lane = '', deep = false, find = true } = {}) {
  return shared(key + lane, async () => {
    const page = await tab(key + lane);
    const digits = phoneDigits(target);
    let st = '';
    if (key === 'tg') {
      const user = String(target || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
      st = await tgOpen(page, /^\+?\d{10,13}$/.test(user) ? phoneDigits(user) : user);
      // список чатов есть, а переписка всё не открылась: Telegram не успел. «Нет такого человека» он говорит прямо
      if (st === 'ready') st = (await page.waitFor(`(() => { const s = ${TG.state}; return s === 'ready' || s === 'loading' ? false : s; })()`, { timeout: 20000, interval: 700 })) || 'unknown';
      // посты канала не переписка: их не читаем
      if (st === 'channel' || String(await page.evaluate(TG_PEER).catch(() => '')).startsWith('-')) return { status: 'channel' };
      st = st === 'chat-ro' ? 'chat' : st;
    } else if (key === 'wa') {
      if (!digits) return { status: 'no' };
      st = await waOpen(page, digits);
    } else if (key === 'max') {
      if (!digits) return { status: 'no' };
      if (chat) st = await maxOpenChat(page, chat).catch(() => 'unknown');
      const r = chat && st !== 'unknown' ? { st } : !find ? { st: 'unknown' } : await maxFind(page, digits).catch(() => ({ st: 'unknown' }));
      if (r.st === 'login') st = 'login';
      else if (r.found === false) st = 'invalid';
      else if (r.found === true) st = 'chat'; // чат уже открыт поиском
    } else if (key === 'vk') {
      st = await vkConvo(page, target);
    }
    if (st === 'login') return { status: 'login' };
    if (st === 'invalid') return { status: 'no' };
    if (st !== 'chat') return { status: 'unknown', debug: await debugDump(page, key + '-read') };
    await sleep(rnd(2500, 4000)); // переписка догружается
    if (key === 'wa' && (await page.evaluate(JS_EXPAND).catch(() => 0))) await sleep(600);
    // Telegram и VK иногда показывают чат раньше сообщений: пустым считаем только то, что пустым и осталось
    let r = null;
    for (let i = 0; i < 10; i++) {
      r = await page.evaluate(JS_READ, { timeout: 15000 }).catch(() => null);
      if (r?.items?.length || (r?.empty && i >= 3)) break;
      await sleep(900);
    }
    if (!r || !r.items) return { status: 'unknown', debug: await debugDump(page, key + '-read') };
    const older = deep && r.items.length ? await readUp(page, key, r.items) : null;
    const id = key === 'max' ? ((await page.url()).match(/\/(-?\d+)(?:[?#]|$)/) || [])[1] || '' : key === 'tg' ? (await page.evaluate(TG_PEER).catch(() => '')) || '' : '';
    // после прокрутки вверх вкладка стоит не на последних сообщениях: в следующий раз откроем чат заново
    if (!older) await holdChat(page, key, target);
    return { ...readOut(r, id), ...(older ? { older: older.items, full: older.full } : {}) };
  });
}
function readOut(r, id = '') {
  const items = r.items;
  const firstOut = items.findIndex((x) => x.side === 'out');
  // ответ — входящее после нашего первого сообщения; если наших не видно, а входящие есть, переписка ушла вверх: тоже ответ
  const after = firstOut >= 0 ? items.slice(firstOut + 1).filter((x) => x.side === 'in') : items.filter((x) => x.side === 'in');
  const replied = after.length > 0 && (firstOut >= 0 || items.length >= 15);
  const lost = items.filter((x) => x.side === 'out').at(-1)?.lost; // true/false, а если мессенджер не показывает — undefined
  return { status: 'ok', lost, chat: id, via: r.via, items, replied, texts: after.slice(-10).map((x) => x.text), empty: !!r.empty, mine: firstOut >= 0, lastFrom: items.length ? items[items.length - 1].side : '' };
}
// Листаем вверх, пока появляются более старые сообщения. full — дошли до начала
async function readUp(page, key, items) {
  let all = items, still = 0;
  for (let i = 0; i < 25 && still < 2 && all.length < 500; i++) {
    if (!(await page.evaluate(JS_UP).catch(() => false))) { still = 2; break; }
    await sleep(rnd(1200, 1900));
    if (key === 'wa' && (await page.evaluate(JS_EXPAND).catch(() => 0))) await sleep(400);
    const r = await page.evaluate(jsRead(400), { timeout: 15000 }).catch(() => null);
    const next = r?.items?.length ? join(r.items, all) : null;
    if (!next) break; // стык потеряли: лучше показать меньше, чем склеить неверно
    still = next.length > all.length ? 0 : still + 1;
    all = next;
  }
  return { items: all, full: still >= 2 };
}

// ───────── открытый чат: новые сообщения без перезагрузки страницы ─────────
// Мессенджер сам дописывает их на страницу, поэтому, пока чат открыт в карточке, просто смотрим на неё ещё раз.
const chatMark = async (page, key) => `${await page.url()}|${(await page.evaluate(jsText({ wa: WA.title, tg: TG.title }[key] || ['[data-нет]'])).catch(() => '')) || ''}`;
async function holdChat(page, key, target) {
  page.openChat = { target: String(target), mark: await chatMark(page, key) };
}
/** Что в чате сейчас, если он всё ещё открыт на вкладке. null — чат надо открывать заново (readChat) */
export function peekChat(key, target) {
  return shared(key, async () => {
    const page = tabs[key], open = page?.openChat;
    if (!open || open.target !== String(target) || !(await alive(page)) || (await chatMark(page, key)) !== open.mark) return null;
    if (key === 'wa') await page.evaluate(JS_EXPAND).catch(() => 0);
    const r = await page.evaluate(JS_READ, { timeout: 8000 }).catch(() => null);
    return r?.items?.length ? readOut(r) : null;
  });
}

// ───────── снаружи ─────────

/**
 * Проверить номер в мессенджерах. services: ['wa','tg','max','vk']. Возвращает { wa: {status,name}, ... },
 * где status: yes | no | login (нужно войти) | unknown (не поняли страницу) | error.
 */
export function checkPhone(phone, services = ['wa', 'tg', 'max', 'vk'], { onStep = () => {}, signal } = {}) {
  const digits = phoneDigits(phone);
  if (!digits) return Promise.resolve({});
  return run(signal, async () => {
    const out = {};
    for (const key of services) {
      // городские номера в WhatsApp/Telegram/MAX почти не бывают, но проверяем: бизнес-WhatsApp бывает и на городском
      if (key === 'max' && !isMobileRu(digits)) { out.max = { status: 'no', note: 'городской номер' }; continue; }
      onStep(`${SERVICES[key].name}: проверяю +${digits}`);
      try {
        const page = stoppable(await tab(key), signal);
        const fn = { wa: waCheck, tg: tgCheck, max: maxCheck, vk: vkCheck }[key];
        out[key] = { ...(await fn(page, digits)), at: Date.now() };
      } catch (e) {
        if (signal?.aborted) throw e; // остановили: это не ошибка мессенджера, ничего не записываем
        out[key] = { status: 'error', error: String(e.message || e).slice(0, 200), at: Date.now() };
      }
      await sleep(rnd(1500, 3500));
    }
    return out;
  });
}

// Остановили, когда текст уже вписан: стираем его, чтобы он не остался черновиком в чате
async function clearComposer(key, page) {
  const sel = { wa: WA.composer, tg: TG.composer }[key] || ['[data-vitrina-composer]'];
  if (!(await page.evaluate(jsText(sel), { timeout: 3000 }))) return;
  await page.evaluate(jsFocus(sel), { timeout: 3000 });
  await pressKey(page, 'a', 'KeyA', 65, { modifiers: 2, commands: ['selectAll'] });
  await pressKey(page, 'Backspace', 'Backspace', 8);
}

/**
 * Отправить сообщение. key: wa | tg | max | vk. target: номер (любой записью), имя Telegram или ссылка VK.
 * signal — кнопка «Остановить»: до нажатия «Отправить» прерывает сразу (ошибка с code 'stopped').
 */
export function sendMessage(key, target, text, { signal } = {}) {
  return run(signal, async () => {
    const raw = await tab(key);
    const page = stoppable(raw, signal);
    try {
      const r = await sendOn(page, key, target, text);
      const digits = phoneDigits(target);
      const verified = await ensureSent(page, key, text, { max: () => (r.chat ? maxOpenChat(page, r.chat) : Promise.resolve('')), wa: () => waOpen(page, digits), vk: () => vkConvo(page, target) }[key]);
      if (verified && key !== 'vk') await holdChat(raw, key, target).catch(() => {});
      return { ...r, verified };
    } catch (e) {
      if (page.committed) e.sent = true; // «Отправить» уже нажато: это не «остановлено», а настоящий результат
      else if (signal?.aborted && page.typed) { curSignal = null; await clearComposer(key, raw).catch(() => {}); }
      throw e;
    }
  });
}
async function sendOn(page, key, target, text) {
  const digits = phoneDigits(target);
  if (key === 'wa') {
    if (!digits) throw new Error('Для WhatsApp нужен номер');
    return waSend(page, digits, text);
  }
  if (key === 'tg') {
    const user = String(target || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
    const t = /^\+?\d{10,13}$/.test(user) ? phoneDigits(user) : user;
    if (!t) throw new Error('Для Telegram нужен номер или имя');
    return tgSend(page, t, text);
  }
  if (key === 'max') {
    if (!digits) throw new Error('Для MAX нужен номер телефона');
    return maxSend(page, digits, text);
  }
  if (key === 'vk') {
    if (!/vk\.(com|ru)\//.test(String(target || ''))) throw new Error('Для VK нужна ссылка на страницу');
    return vkSend(page, String(target), text);
  }
  throw new Error('Этот мессенджер автоотправку не поддерживает');
}

// ───────── файл в чат: видео или PDF с подписью ─────────
// Открыть чат, куда уже писали. Не открылся именно он — ошибка: файл не должен уйти кому-то другому.
async function openFor(page, key, target) {
  const digits = phoneDigits(target);
  const bad = (text, code) => Object.assign(new Error(text), { code });
  let st = '', chat = '';
  if (key === 'wa') st = digits ? await waOpen(page, digits) : 'invalid';
  else if (key === 'tg') {
    const user = String(target || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
    st = user ? await tgOpen(page, /^\+?\d{10,13}$/.test(user) ? phoneDigits(user) : user) : 'invalid';
    if (st === 'channel') throw channelErr();
    if (st === 'ready' || st === 'chat-ro') st = 'invalid';
    if (st === 'chat' && !(await page.waitFor(`!(${TG_OFFLINE})`, { timeout: 25000, interval: 700 }))) throw offlineErr();
  } else if (key === 'max') {
    const r = digits ? await maxFind(page, digits) : { found: false };
    st = r.st === 'login' ? 'login' : r.found === true ? 'chat' : r.found === false ? 'invalid' : 'unknown';
    chat = r.chat || '';
    if (st === 'chat') await page.waitFor(JS_COMPOSER, { timeout: 12000, interval: 400 });
  } else if (key === 'vk') st = await vkConvo(page, target);
  if (st === 'login') throw bad(`Не выполнен вход в ${SERVICES[key].name}`, 'login');
  if (st === 'invalid') throw bad(`${SERVICES[key].name}: этот чат не нашёлся`, 'no');
  if (st !== 'chat') throw Object.assign(new Error(`${SERVICES[key].name} не открыл чат`), { debug: await debugDump(page, key + '-file-open') });
  return chat;
}
// свои сообщения с файлом: по подписи, а без неё все свои
const ownItems = (r, caption) => (r?.items || []).filter((x) => x.side === 'out' && (!caption || flatText(x.text).includes(flatText(caption).slice(0, 80))));

/**
 * Отправить файл в чат, где с человеком уже переписываются. key и target как у sendMessage. caption — подпись,
 * name — имя файла, каким его увидит клиент.
 * → { ok, chat, verified }: verified === false — «Отправить» нажали, но в переписке файла не увидели.
 */
export function sendFile(key, target, file, { caption = '', name = '', signal } = {}) {
  return run(signal, async () => {
    if (!SERVICES[key]) throw new Error('Этот мессенджер файлы не поддерживает');
    const dir = fs.mkdtempSync(path.join(DATA_DIR, 'send-'));
    let page = null;
    try {
      const copy = path.join(dir, (name || path.basename(file)).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 120));
      fs.copyFileSync(file, copy);
      page = stoppable(await tab(key), signal);
      const chat = await openFor(page, key, target);
      await sleep(rnd(2500, 4000)); // переписка догружается
      const had = ownItems(await page.evaluate(JS_READ, { timeout: 15000 }).catch(() => null), caption).length;
      const fail = async (text, label) => { const lim = await limitHit(page); const debug = await debugDump(page, `${key}-${label}`); return lim ? limitErr(key, lim) : Object.assign(new Error(`${SERVICES[key].name}: ${text}`), { debug }); };
      await attachAndSend(page, key, copy, caption, { sleep, typeText, pressEnter, pressKey, fail });
      return { ok: true, chat, verified: await fileSent(page, key, caption, had) };
    } catch (e) {
      if (page?.committed) e.sent = true;
      throw e;
    } finally {
      // неотправленный файл не должен остаться вложенным в чате
      if (page && !page.committed) await tabs[key]?.navigate('about:blank').catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
// Дошёл ли файл. Видео грузится минуты: пока грузится, ждём, иначе уход со страницы его оборвёт
async function fileSent(page, key, caption, had) {
  const t0 = Date.now();
  let mine = null, calm = 0;
  while (Date.now() - t0 < (mine ? 10 * 60e3 : 90e3)) {
    await sleep(1000);
    const lim = await limitHit(page);
    if (lim) { await debugDump(page, key + '-limit'); throw limitErr(key, lim); }
    const list = ownItems(await page.evaluate(JS_READ, { timeout: 8000 }).catch(() => null), caption);
    mine = list.length > had ? list.at(-1) : null;
    if (!mine) continue;
    if (mine.state === 'lost') { await debugDump(page, key + '-lost'); throw Object.assign(new Error(`${SERVICES[key].name}: файл не дошёл, мессенджер его не принял`), { code: 'undelivered' }); }
    // Telegram и WhatsApp показывают «часики», у остальных смотрим на полоску загрузки
    calm = mine.state === 'ok' && !(await uploading(page)) ? calm + 1 : 0;
    if (calm >= 4) return true;
  }
  await debugDump(page, key + '-file-unsure');
  return false;
}

/**
 * Проверка перед рассылкой: жив ли вход, на месте ли кнопки, доходит ли сообщение (пишем только самому себе).
 * send: false — ничего не отправлять. → { status: 'ok'|'login'|'broken', sent, note }
 */
export function selfTest(key, { signal, send = true } = {}) {
  return run(signal, async () => {
    const page = stoppable(await tab(key), signal);
    const broken = async (note) => ({ status: 'broken', sent: false, note, debug: await debugDump(page, key + '-test') });
    const text = `Витрина: проверка рассылки ${new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Это сообщение видите только вы.`;
    try {
      if (key === 'max') return await maxSelf(page, text, send, broken);
      if (key === 'wa') return await waSelf(page, text, send, broken);
      if (key === 'tg') return await tgSelf(page, text, send, broken);
      if (key === 'vk') {
        await goto(page, 'https://vk.com/im', { reload: true });
        const st = await page.waitFor(`/\\/login|id\\.vk\\.(com|ru)/.test(location.href) || document.querySelector('.VkIdForm, form[action*="login"]') ? 'login' : window.vk && window.vk.id ? 'ok' : false`, { timeout: 15000, interval: 500 });
        if (st === 'login') return { status: 'login', sent: false };
        return st ? { status: 'ok', sent: false, note: 'вход есть' } : await broken('страница сообщений не открылась');
      }
      throw new Error('Неизвестный мессенджер');
    } catch (e) {
      if (signal?.aborted && !page.committed) throw e;
      if (e.code === 'login') return { status: 'login', sent: false };
      if (e.code === 'limit') return { status: 'limit', sent: false, note: e.message, banned: e.banned, quote: e.quote };
      return { status: 'broken', sent: false, note: String(e.message || e).slice(0, 200), debug: e.debug || (await debugDump(page, key + '-test')) };
    }
  });
}
async function maxSelf(page, text, send, broken) {
  // окно «Найти по номеру» с полем и кнопкой: самое хрупкое место
  const w = await maxFindWindow(page);
  if (w.st === 'login') return { status: 'login', sent: false };
  if (!w.ok) return broken(w.why || 'не открылось окно «Найти по номеру»');
  const btn = await page.evaluate(`[...document.querySelectorAll('dialog[open] button, [role="dialog"] button')].some((b) => /Найти в MAX/i.test(b.innerText || ''))`);
  if (!btn) return broken('нет кнопки «Найти в MAX»');
  const st = await maxOpenChat(page, '0');
  if (st === 'login') return { status: 'login', sent: false };
  const own = st === 'chat' && (await page.waitFor(`/Окно чата с Избранное/.test((document.querySelector('main') || document.body).innerText)`, { timeout: 5000, interval: 300 }));
  if (!own) return broken('не открылось «Избранное»');
  if (!send) return (await page.waitFor(JS_COMPOSER, { timeout: 8000 })) ? { status: 'ok', sent: false, note: 'вход и кнопки на месте' } : broken('нет поля ввода');
  const sel = await maxType(page, text);
  page.commit?.();
  if (!(await page.evaluate(jsClick(['button[aria-label="Отправить сообщение"]', 'button[aria-label^="Отправить"]'])).catch(() => false))) return broken('нет кнопки «Отправить сообщение»');
  await confirmSent(page, sel, 'max');
  // сообщение должно появиться в переписке и читаться как наше: на этом же держатся отметки «Ответили»
  // (появляется не мгновенно, а поле очищается сразу, поэтому ждём)
  const mark = text.slice(0, 45); // с датой и временем: вчерашний тест за сегодняшний не примем
  let seen = false;
  for (let i = 0; i < 20 && !seen; i++) {
    seen = ((await page.evaluate(JS_READ).catch(() => null))?.items || []).some((x) => x.side === 'out' && x.text.includes(mark));
    if (!seen) await sleep(500);
  }
  if (!seen) return broken('сообщение не появилось в переписке');
  return { status: 'ok', sent: true, note: 'тест пришёл в «Избранное»' };
}
async function waSelf(page, text, send, broken) {
  const cur = await page.url();
  if (!cur.startsWith(SERVICES.wa.home)) await goto(page, SERVICES.wa.home);
  const st = await waitState(page, WA.state, { want: ['ready', 'chat', 'login'], timeout: 45000 });
  if (st === 'login') return { status: 'login', sent: false };
  if (st !== 'ready' && st !== 'chat') return broken('WhatsApp не загрузился');
  const me = phoneDigits(await page.evaluate(`((localStorage.getItem('last-wid-md') || localStorage.getItem('last-wid') || '').match(/\\d{10,15}/) || [''])[0]`).catch(() => ''));
  if (!me || !send) return { status: 'ok', sent: false, note: 'вход есть' };
  await waSend(page, me, text);
  return { status: 'ok', sent: true, note: 'тест пришёл в чат с собой' };
}
async function tgSelf(page, text, send, broken) {
  await page.navigate('about:blank').catch(() => {});
  await page.navigate(SERVICES.tg.home, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  const st = await waitState(page, TG.state, { want: ['login', 'ready', 'chat', 'chat-ro'], timeout: 45000 });
  if (st === 'login') return { status: 'login', sent: false };
  if (st === 'loading') return broken('Telegram не загрузился');
  const me = await page.evaluate(`(() => { try { const a = JSON.parse(localStorage.user_auth); return String(a.id || a); } catch (e) { return ''; } })()`).catch(() => '');
  if (!/^\d+$/.test(me)) return { status: 'ok', sent: false, note: 'вход есть' };
  await page.navigate('about:blank').catch(() => {});
  await page.navigate(SERVICES.tg.home + '#' + me, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  const own = (await waitState(page, TG.state, { want: ['chat', 'login'], timeout: 15000 })) === 'chat' && /^(Избранное|Saved Messages)$/i.test((await page.evaluate(jsText(TG.title)).catch(() => '')) || '');
  // «Избранное» не открылось — это ещё не поломка рассылки: вход есть, просто сообщение себе не шлём
  if (!own || !send) return { status: 'ok', sent: false, note: own ? 'вход и поле ввода на месте' : 'вход есть' };
  if (!(await page.evaluate(jsFocus(TG.composer)))) return broken('нет поля ввода');
  await typeText(page, text);
  await sleep(600);
  page.commit?.();
  if (!(await page.evaluate(jsClick(TG.send)).catch(() => false))) return broken('нет кнопки отправки');
  await confirmSent(page, TG.composer, 'tg');
  return { status: 'ok', sent: true, note: 'тест пришёл в «Избранное»' };
}

export const debugDir = () => DEBUG_DIR;

// для проверочных скриптов (scripts/), программа это не использует
export const __test = { page: tab, JS_READ, JS_UP, readUp, holdChat, JS_LIMIT, limitErr, JS_COMPOSER, ensureSent, serial, shared, maxFind, maxType, maxSend, maxCheck, jsTgFolder };
