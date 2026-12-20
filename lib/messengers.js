// Мессенджеры в браузере программы: WhatsApp Web, Telegram Web, MAX и VK.
// Человек один раз входит в каждый (QR-код с телефона) в окне браузера программы, вход сохраняется в профиле
// браузера (data/browser-profile). Дальше программа сама:
//  • проверяет, есть ли у номера телефона WhatsApp, Telegram, MAX, сообщество VK;
//  • отправляет готовое сообщение (автоотправка, lib/outreach.js решает, кому, когда и с какими паузами).
// Для каждого мессенджера держим свою вкладку: открывать WhatsApp заново на каждый номер долго.
// Вёрстка этих сайтов меняется, поэтому на непонятной странице сохраняем снимок и текст в data/msgr-debug
// и честно возвращаем «не понял», а не «нет».
import fs from 'node:fs';
import path from 'node:path';
import * as cdp from './browser/cdp.js';
import { DATA_DIR } from './paths.js';

const sleep = cdp.sleep;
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
// по одному действию в мессенджерах за раз: так проще и безопаснее
function serial(fn) {
  const run = chain.then(fn);
  chain = run.catch(() => {});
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
async function tab(key) {
  if (await alive(tabs[key])) return tabs[key];
  const page = await cdp.newPage();
  tabs[key] = page;
  return page;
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
  composer: ['[contenteditable="true"][role="textbox"]', 'div[contenteditable="true"]', 'textarea'],
  search: ['input[type="search"]', 'input[placeholder*="Поиск" i]', 'input[placeholder*="Найти" i]', 'input[placeholder*="Search" i]', 'input[aria-label*="Поиск" i]', 'input[aria-label*="Search" i]', '[role="search"] input', 'input[type="text"]'],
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
  if (!(await page.evaluate(jsClick(WA.send)).catch(() => false))) {
    await page.evaluate(jsFocus(WA.composer));
    await pressEnter(page);
  }
  return confirmSent(page, WA.composer, 'wa');
}

// Мессенджер упёрся в лимит: «слишком много», «можно писать только взаимным контактам», «попробуйте позже».
// Смотрим только всплывающие окна и подсказки, а не всю страницу: в переписке слово «лимит» может быть и так.
const LIMIT_RE = /(лимит|слишком мно|слишком част|превышен|достигнут[ао]? (предел|максимум)|временно (нельзя|не можете|ограничен|запрещ)|можете писать только|только взаимн|ограничили отправку|отправка (сообщений )?ограничена|новым контактам|too many|flood|limit|only send messages to mutual|try again later|попробуйте (позже|через))/i;
const JS_LIMIT = `(() => { ${JS_VISIBLE}
  const sels = '[role="dialog"], [role="alert"], [role="alertdialog"], [role="status"], .toast, .popup, .popup-alert, .Notification, [class*="toast" i], [class*="snack" i], [class*="popup" i], [class*="modal" i], [class*="notif" i], [class*="error" i], [class*="warning" i]';
  for (const e of document.querySelectorAll(sels)) { if (!vis(e)) continue; const t = (e.innerText || '').trim(); if (t && t.length < 600 && ${LIMIT_RE}.test(t)) return t.slice(0, 200); }
  return ''; })()`;
async function limitHit(page) {
  return (await page.evaluate(JS_LIMIT, { timeout: 5000 }).catch(() => '')) || '';
}
const limitErr = (key, why) => Object.assign(new Error(`${SERVICES[key]?.name || key}: лимит сообщений${why ? ` («${why.slice(0, 120)}»)` : ''}`), { code: 'limit' });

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
  throw Object.assign(new Error('Сообщение осталось в поле ввода: не отправилось'), { debug: await debugDump(page, label + '-notsent') });
}

// ───────── Telegram ─────────
async function tgOpen(page, target) {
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
  if (st === 'invalid' || st === 'ready') return { status: 'no' }; // список открылся, чат по номеру нет: номера нет или его скрыли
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
  if (st === 'chat-ro') throw Object.assign(new Error('В этот чат Telegram писать нельзя (канал или закрытые сообщения)'), { code: 'no' });
  if (st !== 'chat') throw Object.assign(new Error('Telegram не открыл чат'), { debug: await debugDump(page, 'tg-send') });
  await sleep(rnd(1200, 2500));
  if (!(await page.evaluate(jsFocus(TG.composer)))) throw Object.assign(new Error('Не нашлось поле ввода Telegram'), { debug: await debugDump(page, 'tg-type') });
  await typeText(page, text);
  await sleep(rnd(800, 1800));
  const typed = (await page.evaluate(jsText(TG.composer)).catch(() => '')) || '';
  if (!typed) throw Object.assign(new Error('Не получилось вставить текст в Telegram'), { debug: await debugDump(page, 'tg-type') });
  if (!(await page.evaluate(jsClick(TG.send)).catch(() => false))) {
    await page.evaluate(jsFocus(TG.composer));
    await pressEnter(page);
  }
  return confirmSent(page, TG.composer, 'tg');
}

// ───────── MAX ─────────
// У MAX нет ссылки «написать по номеру», поэтому ищем номер в поиске веб-версии.
// Вёрстку MAX мы не видели вживую: при непонятной странице снимок уходит в data/msgr-debug.
async function maxSearch(page, digits) {
  const cur = await page.url();
  if (!cur.startsWith('https://web.max.ru')) await goto(page, SERVICES.max.home);
  const st = await waitState(page, MAX.state, { want: ['ready', 'login'], timeout: 45000 });
  if (st === 'login') return { st: 'login' };
  if (st !== 'ready') return { st: 'unknown' };
  // очищаем поиск и вводим номер
  await page.evaluate(`(() => { ${JS_VISIBLE}
    for (const s of ${JSON.stringify(MAX.search)}) for (const e of document.querySelectorAll(s)) if (vis(e)) {
      e.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, '');
      e.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    return false; })()`);
  await sleep(400);
  await page.send('Input.insertText', { text: '+' + digits });
  await sleep(rnd(3500, 5000));
  // результат: «ничего не найдено» или строки списка под поиском
  const r = await page.evaluate(`(() => { ${JS_VISIBLE}
    const t = (document.body.innerText || '');
    if (/(ничего не найдено|не найден|нет результатов|nothing found|no results|не зарегистрирован)/i.test(t)) return { found: false };
    const d = ${JSON.stringify(digits)}.slice(-10);
    // кандидаты: кликабельные строки списка, где есть имя (не сам ввод)
    const items = [...document.querySelectorAll('[role="listitem"], [role="option"], [role="button"], li, a, button')].filter((e) => vis(e) && e.getBoundingClientRect().height > 36 && e.getBoundingClientRect().height < 140);
    const inSearch = items.filter((e) => /(Глобальный поиск|Контакты|Найден|результат|по номеру)/i.test(e.closest('section,aside,div[class*="search" i]')?.innerText || '') || (e.innerText || '').replace(/\\D/g, '').includes(d));
    const pick = inSearch.find((e) => (e.innerText || '').replace(/\\D/g, '').includes(d)) || inSearch[0];
    if (!pick) return { found: null };
    pick.setAttribute('data-vitrina-pick', '1');
    return { found: true, name: (pick.innerText || '').split('\\n')[0].trim().slice(0, 80) };
  })()`).catch(() => ({ found: null }));
  return { st: 'ready', ...r };
}

// Быстрый путь MAX (подсказал пользователь 20.12): «+» над списком чатов → «Найти по номеру» → номер → «Найти в MAX».
// Есть номер — открывается карточка контакта («Инфо», кнопка «Чат»), нет — сообщение в том же окне.
// Возвращает { st: 'login'|'ready'|'unknown', found: true|false|null, name }
async function maxFind(page, digits) {
  const cur = await page.url();
  if (!cur.startsWith('https://web.max.ru')) await goto(page, SERVICES.max.home);
  const st = await waitState(page, MAX.state, { want: ['ready', 'login'], timeout: 30000 });
  if (st === 'login') return { st: 'login' };
  if (st !== 'ready') return { st: 'unknown' };
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
  // 1. «+»: кнопка без текста вверху левой колонки (или с подписью «создать/новый»)
  const plus = await page.evaluate(`(() => { ${JS_VISIBLE}
    const btns = [...document.querySelectorAll('button, [role="button"]')].filter(vis);
    const lab = (e) => ((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '')).trim();
    let b = btns.find((e) => /(созда|нов|написать|добав|plus|create|new)/i.test(lab(e)) && e.getBoundingClientRect().top < 120);
    if (!b) b = btns.filter((e) => { const r = e.getBoundingClientRect(); return r.top < 90 && r.left < innerWidth * 0.45 && r.width >= 24 && r.width <= 56 && Math.abs(r.width - r.height) < 8 && /^[+＋]?$/.test((e.innerText || '').trim()); }).sort((a, c) => c.getBoundingClientRect().left - a.getBoundingClientRect().left)[0];
    if (!b) return false; b.click(); return true; })()`).catch(() => false);
  if (!plus) return { st: 'ready', found: null, why: 'нет кнопки +' };
  // 2. пункт «Найти по номеру»
  const item = await page.waitFor(`(() => { ${JS_VISIBLE}
    const e = [...document.querySelectorAll('button, [role="menuitem"], [role="button"], li, div, span')].filter((x) => vis(x) && /^\\s*Найти по номеру\\s*$/i.test(x.innerText || '')).pop();
    if (!e) return false; (e.closest('button,[role="menuitem"],[role="button"],li') || e).click(); return true; })()`, { timeout: 5000, interval: 250 });
  if (!item) return { st: 'ready', found: null, why: 'нет пункта «Найти по номеру»' };
  // 3. поле номера (без +7: код страны уже выбран)
  const inp = await page.waitFor(`(() => { ${JS_VIS_ANY}
    const e = [...document.querySelectorAll('[role="dialog"] input, input[type="tel"], input[inputmode="tel"], input[inputmode="numeric"], input[placeholder*="123"]')].filter(vis).pop();
    if (!e) return false; e.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`, { timeout: 5000, interval: 250 });
  if (!inp) return { st: 'ready', found: null, why: 'нет поля номера' };
  // карточку контакта, открытую раньше, не принимать за ответ на этот поиск
  await page.evaluate(`document.querySelectorAll('[data-vitrina-chat]').forEach((e) => e.removeAttribute('data-vitrina-chat')); document.querySelectorAll('button, [role="button"]').forEach((e) => /^\\s*Чат\\s*$/i.test(e.innerText || '') && e.setAttribute('data-vitrina-old', '1'))`).catch(() => {});
  await page.send('Input.insertText', { text: digits.slice(-10) });
  await sleep(rnd(500, 900));
  // окно браузера за экраном часто без фокуса, и ввод с «клавиатуры» в поле не попадает (так было на ПК
  // пользователя 20.12: поле номера пустое, поиск не идёт, рассылка уходит в Telegram). Тогда ставим номер
  // в поле напрямую, как это делает React (через сеттер value и событие input).
  const typed = await page.evaluate(`(() => { ${JS_VIS_ANY}
    const e = [...document.querySelectorAll('[role="dialog"] input, input[type="tel"], input[inputmode="tel"], input[inputmode="numeric"], input[placeholder*="123"]')].filter(vis).pop();
    if (!e) return false;
    const want = ${JSON.stringify(digits.slice(-10))};
    if ((e.value || '').replace(/\\D/g, '').endsWith(want)) return true;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    e.focus(); set.call(e, want);
    e.dispatchEvent(new InputEvent('input', { bubbles: true, data: want, inputType: 'insertText' }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    return (e.value || '').replace(/\\D/g, '').endsWith(want); })()`).catch(() => false);
  if (!typed) return { st: 'ready', found: null, why: 'номер не вводится в поле' };
  await sleep(rnd(400, 700));
  const go = await page.evaluate(`(() => { ${JS_VISIBLE}
    const b = [...document.querySelectorAll('button, [role="button"]')].filter((x) => vis(x) && /Найти в MAX/i.test(x.innerText || '')).pop();
    if (!b) return false; b.click(); return true; })()`).catch(() => false);
  if (!go) await pressEnter(page);
  // 4. результат, до 10 секунд
  const res = await page.waitFor(`(() => { ${JS_VISIBLE}
    const t = document.body.innerText || '';
    const dlg = [...document.querySelectorAll('[role="dialog"]')].filter(vis).map((d) => d.innerText || '').join(' ');
    if (/(не найден|не зарегистр|нет в MAX|не пользуется|не удалось найти|ничего не найдено|not found)/i.test(dlg || t.slice(0, 3000))) return { found: false };
    const chat = [...document.querySelectorAll('button:not([data-vitrina-old]), [role="button"]:not([data-vitrina-old])')].find((x) => vis(x) && /^\\s*Чат\\s*$/i.test(x.innerText || ''));
    const dlgOpen = [...document.querySelectorAll('[role="dialog"]')].some((d) => vis(d) && /Найти по номеру/i.test(d.innerText || ''));
    // карточка именно этого номера: на странице есть его цифры (а не открытый раньше контакт)
    const digitsOnPage = t.replace(/[^\\d\\n]/g, '').includes(${JSON.stringify(digits.slice(-10))});
    if (chat && !dlgOpen && /(Номер телефона|Инфо)/i.test(t) && digitsOnPage) {
      chat.setAttribute('data-vitrina-chat', '1');
      const h = [...document.querySelectorAll('h1, h2, h3, [class*="name" i], [class*="title" i]')].filter(vis).map((e) => (e.innerText || '').trim()).find((x) => x && x.length < 80 && !/^(Инфо|Чаты)$/i.test(x));
      return { found: true, name: h || '' };
    }
    return false; })()`, { timeout: 10000, interval: 400 });
  if (!res) return { st: 'ready', found: null, why: 'нет ответа' };
  if (res.found === false) {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
  }
  return { st: 'ready', ...res, via: 'plus' };
}

async function maxCheck(page, digits) {
  let r = await maxFind(page, digits).catch((e) => ({ st: 'unknown', why: e.message }));
  if (process.env.VITRINA_DEBUG_MAX) console.log('maxFind', JSON.stringify(r));
  if (r.st === 'login') return { status: 'login' };
  if (r.found === true) return { status: 'yes', name: r.name || '' };
  if (r.found === false) return { status: 'no' };
  const dbg = await debugDump(page, 'max-find');
  r = await maxSearch(page, digits); // запасной путь: поиск в списке чатов
  if (r.st === 'login') return { status: 'login' };
  if (r.found === true) return { status: 'yes', name: r.name || '' };
  if (r.found === false) return { status: 'no' };
  return { status: 'unknown', debug: dbg };
}

async function maxSend(page, digits, text) {
  let r = await maxFind(page, digits).catch(() => ({ st: 'unknown' }));
  if (r.st === 'login') throw Object.assign(new Error('Не выполнен вход в MAX'), { code: 'login' });
  if (r.found !== true) { const lim = await limitHit(page); if (lim) { await debugDump(page, 'max-limit'); throw limitErr('max', lim); } }
  if (r.found === false) throw Object.assign(new Error('В MAX этот номер не нашёлся'), { code: 'no' });
  if (r.found === true) {
    await page.evaluate(`document.querySelector('[data-vitrina-chat]')?.click()`);
  } else {
    r = await maxSearch(page, digits);
    if (r.st === 'login') throw Object.assign(new Error('Не выполнен вход в MAX'), { code: 'login' });
    if (r.found === false) throw Object.assign(new Error('В MAX этот номер не нашёлся'), { code: 'no' });
    if (r.found !== true) throw Object.assign(new Error('MAX: не понял результат поиска'), { debug: await debugDump(page, 'max-search') });
    await page.evaluate(`document.querySelector('[data-vitrina-pick]')?.click()`);
  }
  await sleep(rnd(2000, 3500));
  const comp = MAX.composer;
  // поле ввода сообщения — самое нижнее редактируемое поле
  const ok = await page.evaluate(`(() => { ${JS_VISIBLE}
    let best = null, y = -1;
    for (const e of document.querySelectorAll('[contenteditable="true"], textarea')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width > 150 && r.bottom > y) { best = e; y = r.bottom; } }
    if (!best) return false; best.setAttribute('data-vitrina-composer', '1'); best.focus(); return true; })()`);
  if (!ok) throw Object.assign(new Error('MAX: не нашлось поле ввода'), { debug: await debugDump(page, 'max-type') });
  await typeText(page, text);
  await sleep(rnd(800, 1800));
  const sel = ['[data-vitrina-composer]', ...comp];
  if (!((await page.evaluate(jsText(sel)).catch(() => '')) || '')) throw Object.assign(new Error('MAX: текст не вставился'), { debug: await debugDump(page, 'max-type') });
  await page.evaluate(jsFocus(['[data-vitrina-composer]']));
  await pressEnter(page);
  return confirmSent(page, sel, 'max');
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
  for (const e of document.querySelectorAll('[contenteditable="true"], textarea')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width > 150 && r.bottom > y) { best = e; y = r.bottom; } }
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
  await page.evaluate(jsFocus(sel));
  await pressEnter(page);
  return confirmSent(page, sel, 'vk');
}

// ───────── чтение переписки: ответили ли ─────────
// Telegram и WhatsApp помечают входящие и исходящие классами, у MAX и VK вёрстку угадываем по положению:
// свои сообщения прижаты вправо, чужие влево (так во всех мессенджерах). Даты и время посередине пропускаем.
const JS_READ = `(() => { ${JS_VIS_ANY}
  const clean = (t) => String(t || '').replace(/\\s+/g, ' ').trim();
  const out = [];
  const tg = [...document.querySelectorAll('.bubbles-inner .bubble.is-in, .bubbles-inner .bubble.is-out, .MessageList .Message')].filter((e) => e.classList.contains('bubble') || e.classList.contains('Message'));
  if (tg.length) {
    for (const b of tg) {
      const own = b.classList.contains('is-out') || b.classList.contains('own');
      const t = clean((b.querySelector('.translatable-message, .message, .text-content') || b).innerText).replace(/\\s*\\d{1,2}:\\d{2}\\s*$/, '');
      if (t) out.push({ side: own ? 'out' : 'in', text: t.slice(0, 500) });
    }
    return { via: 'class', items: out.slice(-15) };
  }
  const wa = [...document.querySelectorAll('#main .message-in, #main .message-out')];
  if (wa.length) {
    for (const b of wa) {
      const t = clean([...b.querySelectorAll('.selectable-text, .copyable-text span[dir]')].map((x) => x.innerText).join(' ') || b.innerText).replace(/\\s*\\d{1,2}:\\d{2}\\s*$/, '');
      if (t) out.push({ side: b.classList.contains('message-out') ? 'out' : 'in', text: t.slice(0, 500) });
    }
    return { via: 'class', items: out.slice(-15) };
  }
  // по положению
  let comp = null, y = -1;
  for (const e of document.querySelectorAll('[contenteditable="true"], textarea')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width > 150 && r.bottom > y) { comp = e; y = r.bottom; } }
  if (!comp) return null;
  const cr = comp.getBoundingClientRect();
  const L = Math.max(0, cr.left - 70), R = Math.min(innerWidth, cr.right + 70), W = R - L;
  const bubbles = new Map();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = clean(n.nodeValue);
    if (!t || /^(\\d{1,2}:\\d{2}|сегодня|вчера|прочитано|доставлено|изменено|ред\\.)$/i.test(t)) continue;
    let p = n.parentElement;
    if (!p || !vis(p) || p.closest('[contenteditable="true"], textarea, header, nav, aside, [role="navigation"], [role="banner"]')) continue;
    const r0 = p.getBoundingClientRect();
    if (r0.bottom > cr.top - 2 || r0.top < 0 || r0.left < L || r0.right > R) continue;
    // поднимаемся до «пузыря»: самый большой предок уже 75% ширины переписки
    let b = p;
    while (b.parentElement && b.parentElement !== document.body) {
      const r = b.parentElement.getBoundingClientRect();
      if (r.width > W * 0.75 || r.bottom > cr.top) break;
      b = b.parentElement;
    }
    const rb = b.getBoundingClientRect();
    const lg = rb.left - L, rg = R - rb.right;
    const side = rg < lg - 30 ? 'out' : lg < rg - 30 ? 'in' : '';
    if (!side) continue;
    const cur = bubbles.get(b) || { side, text: '', bottom: rb.bottom };
    cur.text = clean(cur.text + ' ' + t);
    bubbles.set(b, cur);
  }
  const list = [...bubbles.values()].sort((a, b) => a.bottom - b.bottom).map((x) => ({ side: x.side, text: x.text.slice(0, 500) }));
  return { via: 'pos', items: list.slice(-15) };
})()`;

/**
 * Прочитать переписку с заведением. key: wa | tg | max | vk. target: номер, имя Telegram или ссылка VK.
 * → { status: 'ok', items: [{ side: 'in'|'out', text }], replied, texts } | { status: 'login'|'no'|'unknown' }
 */
export function readChat(key, target) {
  return serial(async () => {
    const page = await tab(key);
    const digits = phoneDigits(target);
    let st = '';
    if (key === 'tg') {
      const user = String(target || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
      st = await tgOpen(page, /^\+?\d{10,13}$/.test(user) ? phoneDigits(user) : user);
      st = st === 'chat-ro' ? 'chat' : st === 'ready' ? 'invalid' : st;
    } else if (key === 'wa') {
      if (!digits) return { status: 'no' };
      st = await waOpen(page, digits);
    } else if (key === 'max') {
      if (!digits) return { status: 'no' };
      const r = await maxFind(page, digits).catch(() => ({ st: 'unknown' }));
      if (r.st === 'login') st = 'login';
      else if (r.found === false) st = 'invalid';
      else if (r.found === true) { await page.evaluate(`document.querySelector('[data-vitrina-chat]')?.click()`); st = 'chat'; }
    } else if (key === 'vk') {
      const r = await vkOpen(page, target);
      st = r.st === 'no' ? 'invalid' : r.st;
    }
    if (st === 'login') return { status: 'login' };
    if (st === 'invalid') return { status: 'no' };
    if (st !== 'chat') return { status: 'unknown', debug: await debugDump(page, key + '-read') };
    await sleep(rnd(2500, 4000)); // переписка догружается
    const r = await page.evaluate(JS_READ, { timeout: 15000 }).catch(() => null);
    if (!r || !r.items) return { status: 'unknown', debug: await debugDump(page, key + '-read') };
    const items = r.items;
    const firstOut = items.findIndex((x) => x.side === 'out');
    // ответ — входящее после нашего первого сообщения; если наших не видно, а входящие есть, переписка ушла вверх: тоже ответ
    const after = firstOut >= 0 ? items.slice(firstOut + 1).filter((x) => x.side === 'in') : items.filter((x) => x.side === 'in');
    const replied = after.length > 0 && (firstOut >= 0 || items.length >= 3);
    return { status: 'ok', via: r.via, items, replied, texts: after.slice(-3).map((x) => x.text), lastFrom: items.length ? items[items.length - 1].side : '' };
  });
}

// ───────── снаружи ─────────

/**
 * Проверить номер в мессенджерах. services: ['wa','tg','max','vk']. Возвращает { wa: {status,name}, ... },
 * где status: yes | no | login (нужно войти) | unknown (не поняли страницу) | error.
 */
export function checkPhone(phone, services = ['wa', 'tg', 'max', 'vk'], { onStep = () => {} } = {}) {
  const digits = phoneDigits(phone);
  if (!digits) return Promise.resolve({});
  return serial(async () => {
    const out = {};
    for (const key of services) {
      // городские номера в WhatsApp/Telegram/MAX почти не бывают, но проверяем: бизнес-WhatsApp бывает и на городском
      if (key === 'max' && !isMobileRu(digits)) { out.max = { status: 'no', note: 'городской номер' }; continue; }
      onStep(`${SERVICES[key].name}: проверяю +${digits}`);
      try {
        const page = await tab(key);
        const fn = { wa: waCheck, tg: tgCheck, max: maxCheck, vk: vkCheck }[key];
        out[key] = { ...(await fn(page, digits)), at: Date.now() };
      } catch (e) {
        out[key] = { status: 'error', error: String(e.message || e).slice(0, 200), at: Date.now() };
      }
      await sleep(rnd(1500, 3500));
    }
    return out;
  });
}

/** Отправить сообщение. key: wa | tg | max | vk. target: номер (любой записью), имя Telegram или ссылка VK. */
export function sendMessage(key, target, text) {
  return serial(async () => {
    const page = await tab(key);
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
  });
}

export const debugDir = () => DEBUG_DIR;

// для проверочных скриптов (scripts/), программа это не использует
export const __test = { JS_READ, JS_LIMIT, JS_COMPOSER };
