// Проверка сайта заведения на телефоне: открываем сайт в нескольких мобильных разрешениях,
// листаем, нажимаем кнопки и меню, проходим по ссылкам и собираем, что работает плохо.
// Работает тем же браузером, что и поиск по картам (lib/browser/cdp.js), в общей очереди со снимками.
// Формы НЕ отправляем: заявка ушла бы настоящему заведению. Звонки, мессенджеры и переходы на другие
// страницы при нажатиях перехватываются, ссылки проверяются отдельно.
import fs from 'node:fs';
import path from 'node:path';
import { withPage } from './printer.js';
import { sleep } from './browser/cdp.js';

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// Разрешения: самый узкий телефон, типичный Android, типичный iPhone, большой телефон
export const VIEWPORTS = [
  { key: '320', name: 'Маленький телефон', w: 320, h: 568, ua: IPHONE_UA },
  { key: '360', name: 'Android', w: 360, h: 780, ua: MOBILE_UA },
  { key: '390', name: 'iPhone', w: 390, h: 844, ua: IPHONE_UA, main: true },
  { key: '430', name: 'Большой телефон', w: 430, h: 932, ua: IPHONE_UA },
];

// Справочник проблем: текст для карточки и сообщения клиенту, вес (чем больше, тем хуже), почему это важно
export const ISSUES = {
  dead: { w: 100, t: 'Сайт не открывается на телефоне', why: 'Клиент нажимает ссылку из карт и видит ошибку.' },
  notAdaptive: { w: 32, t: 'Нет мобильной версии: на телефоне открывается уменьшенный сайт для компьютера', why: 'Текст мелкий, приходится увеличивать пальцами, большинство просто закрывает.' },
  overflow: { w: 22, t: 'На телефоне страница уезжает вбок: часть не помещается в экран', why: 'Страница болтается при прокрутке, кнопки и текст обрезаны.' },
  clipped: { w: 12, t: 'На телефоне часть содержимого обрезана справа', why: 'Текст или кнопки уходят за край экрана.' },
  menuDead: { w: 22, t: 'Меню на телефоне не открывается', why: 'Клиент не может перейти к ценам, услугам или контактам.' },
  menuMissing: { w: 14, t: 'На телефоне пропадает меню, а кнопки меню нет', why: 'Разделы сайта на телефоне недоступны.' },
  deadButtons: { w: 14, t: 'Кнопки ничего не делают при нажатии', why: 'Клиент жмёт «Записаться» или «Подробнее», и ничего не происходит.' },
  covered: { w: 10, t: 'Кнопки перекрыты другими элементами, по ним не попасть пальцем', why: 'Нажатие попадает в баннер или шапку, а не в кнопку.' },
  overlay: { w: 14, t: 'При входе экран телефона закрывает всплывающее окно', why: 'Первое, что видит клиент, это баннер, а не заведение.' },
  smallText: { w: 12, t: 'Мелкий текст: на телефоне трудно читать', why: 'Шрифт меньше 12 пикселей приходится увеличивать.' },
  smallTaps: { w: 10, t: 'Мелкие кнопки и ссылки: пальцем трудно попасть', why: 'Нажимается не то, что нужно.' },
  noZoom: { w: 6, t: 'Сайт запрещает увеличивать страницу пальцами', why: 'Людям со слабым зрением неудобно.' },
  noCta: { w: 14, t: 'На первом экране телефона нет кнопки записи или звонка', why: 'Чтобы записаться, клиенту приходится искать, как связаться.' },
  phoneText: { w: 10, t: 'Телефон написан текстом: на телефоне по нему нельзя нажать, чтобы позвонить', why: 'Номер приходится переписывать вручную.' },
  noPhone: { w: 12, t: 'На сайте нет телефона, по которому можно позвонить в одно касание', why: 'Клиенту неудобно связаться.' },
  noMessenger: { w: 6, t: 'Нет кнопки WhatsApp или Telegram', why: 'Многие хотят написать, а не звонить.' },
  badTel: { w: 10, t: 'Кнопка звонка ведёт на неправильный номер', why: 'Нажимают «Позвонить», а звонок не проходит.' },
  badMessenger: { w: 10, t: 'Ссылка на WhatsApp или Telegram сломана', why: 'Клиент хочет написать, а чат не открывается.' },
  brokenLinks: { w: 14, t: 'Битые ссылки: часть страниц сайта не открывается', why: 'Клиент нажимает и попадает на ошибку.' },
  deadAnchors: { w: 6, t: 'Ссылки в меню никуда не ведут', why: 'Нажатие на пункт меню ничего не показывает.' },
  brokenImages: { w: 10, t: 'Картинки не загружаются', why: 'Вместо фото пустые места, сайт выглядит заброшенным.' },
  heavy: { w: 14, t: 'Сайт тяжёлый: на мобильном интернете грузится долго', why: 'Каждая секунда загрузки уводит часть клиентов.' },
  slow: { w: 14, t: 'Сайт медленно открывается на телефоне', why: 'Половина людей уходит, если сайт грузится дольше 3 секунд.' },
  bigImages: { w: 6, t: 'Картинки в несколько раз больше, чем нужно телефону', why: 'Лишние мегабайты мобильного интернета.' },
  jsErrors: { w: 6, t: 'Ошибки в коде сайта', why: 'Часть функций может не работать.' },
  brokenFiles: { w: 8, t: 'Часть файлов сайта не загружается (ошибки 404)', why: 'Ломаются стили, скрипты или картинки.' },
  mixed: { w: 4, t: 'Сайт подгружает файлы по незащищённому http', why: 'Браузер может их заблокировать.' },
  formZoom: { w: 4, t: 'Поля формы мелкие: iPhone увеличивает страницу при вводе', why: 'Страница прыгает, когда клиент заполняет форму.' },
  formPhoneType: { w: 3, t: 'В поле телефона открывается буквенная клавиатура', why: 'Неудобно вводить номер.' },
  formNoLabel: { w: 4, t: 'В форме непонятно, что вводить: поля без подписей', why: 'Клиент бросает форму.' },
  noBooking: { w: 8, t: 'На сайте нельзя записаться или оставить заявку онлайн', why: 'Записаться можно только звонком, а вечером никто не отвечает.' },
  pagesBad: { w: 8, t: 'Внутренние страницы на телефоне тоже не помещаются в экран', why: 'Проблема не только на главной.' },
};
const sevOf = (w) => (w >= 20 ? 'high' : w >= 10 ? 'mid' : 'low');

// ───────── скрипты, которые выполняются внутри страницы ─────────

// Перехват: ничего не отправлять, никуда не уходить, никаких окон. Ставится до загрузки страницы.
const GUARD = `(() => {
  if (window.__vtr) return;
  const g = (window.__vtr = { nav: 0, open: 0, submit: 0, dialog: 0, mut: 0, last: '' });
  const block = (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a) {
      const h = a.getAttribute('href') || '';
      if (/^(tel:|mailto:|sms:|whatsapp:|viber:|tg:)/i.test(h) || (a.target === '_blank') || (!/^#|^javascript:/i.test(h) && a.href.split('#')[0] !== location.href.split('#')[0])) {
        e.preventDefault(); g.nav++; g.last = a.href;
      }
    }
  };
  window.addEventListener('click', block, true);
  window.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); g.submit++; }, true);
  window.open = () => { g.open++; return null; };
  window.alert = window.confirm = window.prompt = () => { g.dialog++; return false; };
  try { HTMLFormElement.prototype.submit = function () { g.submit++; }; HTMLFormElement.prototype.requestSubmit = function () { g.submit++; }; } catch {}
  const start = () => { try { new MutationObserver((l) => { g.mut += l.length; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-expanded', 'open'] }); } catch {} };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) g.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
})()`;

// Дождаться картинок и шрифтов, пролистать страницу, чтобы подгрузилось ленивое, вернуться наверх
const SETTLE = `(async () => {
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]); } catch {}
  const H = () => document.documentElement.scrollHeight;
  for (let y = 0, i = 0; y < H() && i < 14; y += innerHeight * 0.9, i++) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 160)); }
  scrollTo(0, 0);
  await Promise.race([Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 4000))]);
  await new Promise((r) => setTimeout(r, 700));
  return true;
})()`;

// Общие помощники внутри страницы
const HELPERS = `
const vis = (el) => {
  if (!el || !el.getBoundingClientRect) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const s = getComputedStyle(el);
  if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05) return false;
  if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
  return true;
};
const label = (el) => {
  const t = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt') || '').replace(/\\s+/g, ' ').trim();
  if (t) return t.slice(0, 60);
  if (el.href) { try { const u = new URL(el.href); return (u.protocol.startsWith('http') ? u.host.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.slice(0, 24) : '') : u.href.slice(0, 40)) || '<a>'; } catch {} }
  const img = el.querySelector && el.querySelector('img[alt]');
  if (img && img.alt) return img.alt.slice(0, 60);
  const cls = (typeof el.className === 'string' ? el.className : '').trim().split(/\\s+/)[0];
  return '<' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : cls ? '.' + cls : '') + '>';
};
const clipped = (el) => {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(hidden|auto|scroll|clip)/.test(s.overflowX) || /(hidden|clip)/.test(s.overflow)) return true;
    if (s.position === 'fixed') return true;
  }
  return false;
};
const CLICKABLE = 'a[href],button,[role=button],input[type=button],input[type=submit],summary,[onclick]';
`;

// Разметка и содержимое страницы на текущем разрешении
const AUDIT = `(() => {
  ${HELPERS}
  const vw = innerWidth, vh = innerHeight, sw = screen.width;
  const de = document.documentElement;
  const out = { vw, sw, docW: de.scrollWidth, docH: de.scrollHeight, title: document.title };
  const meta = document.querySelector('meta[name=viewport]');
  out.viewport = meta ? meta.content : '';
  out.notAdaptive = !meta || (!/device-width/i.test(meta.content) && vw > sw * 1.5);
  out.noZoom = /user-scalable\\s*=\\s*(no|0)|maximum-scale\\s*=\\s*1(\\.0)?\\b/i.test(out.viewport);

  // Что вылезает за правый край
  const all = [...document.body.querySelectorAll('*')].slice(0, 6000);
  const over = [];
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.right <= sw + 4 || r.width < 2 || r.height < 2 || r.left >= sw + 600) continue;
    const s = getComputedStyle(el);
    if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') continue;
    if (/^(HTML|BODY|SCRIPT|STYLE|svg|path|g|use)$/i.test(el.tagName)) continue;
    if (clipped(el)) continue;
    // берём самого внешнего нарушителя
    if (over.some((o) => o.contains(el))) continue;
    for (let i = over.length - 1; i >= 0; i--) if (el.contains(over[i])) over.splice(i, 1);
    over.push(el);
    if (over.length > 40) break;
  }
  // ширину сравниваем с экраном: если вёрстка шире, телефон уменьшает страницу или даёт листать вбок
  out.overflowPx = Math.max(0, de.scrollWidth - sw);
  const bodyHidden = /hidden|clip/.test(getComputedStyle(document.body).overflowX + getComputedStyle(de).overflowX);
  out.clippedPx = 0;
  out.overEls = over.filter((el) => (el.innerText || '').trim() || el.querySelector('img,button,a') || /IMG|BUTTON|A|INPUT|VIDEO|IFRAME/.test(el.tagName))
    .map((el) => { const r = el.getBoundingClientRect(); return { el, px: Math.round(r.right - sw), l: label(el) }; })
    .sort((a, b) => b.px - a.px);
  if (bodyHidden) out.clippedPx = out.overEls.length ? out.overEls[0].px : 0;
  out.overEls.slice(0, 4).forEach((o) => o.el.setAttribute('data-vtr-mark', ''));
  out.over = out.overEls.slice(0, 4).map((o) => ({ l: o.l, px: o.px }));
  delete out.overEls;

  // Мелкий текст
  let chars = 0, small = 0, smallEx = '';
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n, k = 0; (n = tw.nextNode()) && k < 8000; k++) {
    const t = n.nodeValue.trim();
    if (t.length < 2) continue;
    const el = n.parentElement;
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName) || !vis(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    // без мобильной версии страница уменьшается целиком: считаем, каким текст выглядит на экране
    const eff = fs * Math.min(1, sw / vw);
    chars += t.length;
    if (eff < 12) { small += t.length; if (!smallEx && t.length > 12) smallEx = t.slice(0, 50) + ' (' + eff.toFixed(0) + ' px)'; }
  }
  out.textChars = chars;
  out.smallShare = chars ? small / chars : 0;
  out.smallEx = smallEx;

  // Кнопки и ссылки
  const clicks = [...document.querySelectorAll(CLICKABLE)].filter(vis);
  let tiny = 0; const tinyEx = [];
  for (const el of clicks) {
    const r = el.getBoundingClientRect();
    if (r.top > de.scrollHeight) continue;
    // ссылка внутри абзаца текста: так можно
    if (el.tagName === 'A' && el.parentElement && /^(P|LI|SPAN|TD|DD)$/.test(el.parentElement.tagName) && (el.parentElement.innerText || '').length > (el.innerText || '').length + 25) continue;
    const ew = r.width * Math.min(1, sw / vw), eh = r.height * Math.min(1, sw / vw);
    if (Math.min(ew, eh) < 24 && Math.max(ew, eh) < 60) { tiny++; if (tinyEx.length < 3) tinyEx.push(label(el)); }
  }
  out.tapCount = clicks.length;
  out.tiny = tiny;
  out.tinyEx = tinyEx;

  // Всплывающее окно на весь экран при входе
  out.overlay = '';
  for (const el of all) {
    const s = getComputedStyle(el);
    if (s.position !== 'fixed' && s.position !== 'sticky') continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (area > vw * vh * 0.4 && (el.innerText || '').trim().length > 3) { out.overlay = label(el); el.setAttribute('data-vtr-mark', ''); break; }
  }

  // Первый экран: есть ли чем связаться
  const CTA = /запис|заказ|брон|позвон|звонок|связ|заявк|консульт|whatsapp|вотсап|ватсап|telegram|телеграм|написать|оформ|купить|корзин|доставк|меню|прайс|цены|услуги/i;
  out.cta = clicks.some((el) => { const r = el.getBoundingClientRect(); if (r.top > vh || r.bottom < 0) return false; const h = el.getAttribute('href') || ''; return /^tel:|wa\\.me|whatsapp|t\\.me|vk\\.me|max\\.ru/i.test(h) || CTA.test(label(el)); });

  // Контакты
  const links = [...document.querySelectorAll('a[href]')];
  out.tel = links.filter((a) => /^tel:/i.test(a.getAttribute('href'))).map((a) => a.getAttribute('href')).slice(0, 10);
  out.msg = links.map((a) => a.href).filter((h) => /wa\\.me|api\\.whatsapp|whatsapp\\.com|t\\.me\\/|telegram\\.me|max\\.ru|vk\\.me/i.test(h)).slice(0, 10);
  const text = document.body.innerText || '';
  out.phoneInText = /(?:\\+7|\\b8)[\\s(\\-]*\\d{3}[\\s)\\-]*\\d{3}[\\s\\-]*\\d{2}[\\s\\-]*\\d{2}/.test(text);
  const html = de.outerHTML.slice(0, 900000);
  out.booking = /yclients|dikidi|sonline|arnica|booksy|bookform|online-?zapis|онлайн[- ]запис|записаться онлайн|forms?\\.yandex|tilda.*form|widget.*(book|запис)/i.test(html) || !!document.querySelector('form input[type=tel], form input[name*=phone], form input[name*=tel]');
  out.forms = [...document.querySelectorAll('form')].filter(vis).slice(0, 6).map((f) => {
    const inputs = [...f.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]),textarea,select')].filter(vis);
    return {
      fields: inputs.length,
      zoom: inputs.some((i) => parseFloat(getComputedStyle(i).fontSize) < 16),
      noLabel: inputs.filter((i) => !(i.placeholder || i.getAttribute('aria-label') || (i.id && document.querySelector('label[for="' + CSS.escape(i.id) + '"]')) || i.closest('label'))).length,
      phoneNotTel: inputs.some((i) => /phone|tel|телеф/i.test((i.name || '') + (i.placeholder || '') + (i.id || '')) && i.type !== 'tel' && !i.inputMode),
    };
  }).filter((f) => f.fields);

  // Картинки
  const imgs = [...document.images];
  out.brokenImgs = imgs.filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src) && !/^data:/.test(i.src) && vis(i)).slice(0, 5).map((i) => (i.currentSrc || i.src).slice(0, 160));
  out.bigImgs = imgs.filter((i) => { const r = i.getBoundingClientRect(); return r.width > 30 && i.naturalWidth > Math.max(1400, r.width * devicePixelRatio * 2.5); }).length;

  // Ссылки внутри сайта и якоря без цели
  const origin = location.origin, here = location.href.split('#')[0];
  const internal = new Set();
  const deadAnchors = [];
  for (const a of links) {
    const h = a.getAttribute('href') || '';
    if (/^#./.test(h)) {
      const id = decodeURIComponent(h.slice(1));
      if (!document.getElementById(id) && !document.getElementsByName(id).length && vis(a) && deadAnchors.length < 5) deadAnchors.push(label(a));
      continue;
    }
    if (!/^https?:/.test(a.href) || a.origin !== origin) continue;
    const u = a.href.split('#')[0];
    if (u === here || /\\.(jpe?g|png|webp|gif|pdf|zip|docx?|xlsx?|mp4|svg)(\\?|$)/i.test(u) || /logout|wp-admin|cart|basket|korzin|login|signin/i.test(u)) continue;
    internal.add(u);
  }
  out.internal = [...internal].slice(0, 40);
  out.deadAnchors = deadAnchors;

  // Меню: бургер и спрятанные ссылки навигации
  const navs = [...document.querySelectorAll('nav, header, [class*=menu], [class*=nav]')];
  const navLinks = navs.flatMap((n) => [...n.querySelectorAll('a[href]')]);
  out.navHidden = navLinks.length >= 3 && navLinks.filter(vis).length === 0;
  const burgerRe = /burger|hamburger|menu-?(btn|button|toggle|icon|open|trigger)|nav-?(toggle|btn|button|trigger|icon)|toggle-?(menu|nav)|mobile-?menu|offcanvas|navbar-toggler|t-menuburger|menu__icon|header__menu-btn|js-menu/i;
  const cands = [...document.querySelectorAll('button,[role=button],a,div,span,label,i')].filter((el) => {
    const s = (typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('aria-controls') || '');
    if (!burgerRe.test(s) && !/^(меню|menu|☰)$/i.test((el.innerText || '').trim()) && !/меню|menu|навигац/i.test(el.getAttribute('aria-label') || '')) return false;
    if (!vis(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width <= 140 && r.height <= 120 && r.top < 260;
  });
  // самый вложенный подходящий элемент, но не крошечная иконка внутри кнопки
  const b = cands.find((el) => !cands.some((o) => o !== el && el.contains(o) && o.getBoundingClientRect().width >= 18)) || cands[0];
  if (b) { b.setAttribute('data-vtr-burger', ''); out.burger = label(b); }
  return out;
})()`;

// Кнопки, которые стоит понажимать: всё, что выглядит кликабельным, кроме ссылок на другие страницы и отправки форм
const PICK_BUTTONS = `(() => {
  ${HELPERS}
  const els = [...document.querySelectorAll(CLICKABLE + ',[class*=btn],[class*=button]')].filter((el) => {
    if (!vis(el) || el.closest('[data-vtr-burger]') || el.hasAttribute('data-vtr-burger')) return false;
    if (el.closest('form') && (el.type === 'submit' || el.tagName === 'INPUT' || /BUTTON/.test(el.tagName))) return false;
    if (el.tagName === 'A') {
      const h = el.getAttribute('href') || '';
      if (!/^(#|javascript:|$)/i.test(h)) return false;
      if (/^#./.test(h) && document.getElementById(decodeURIComponent(h.slice(1)))) return false;
    }
    if (el.tagName !== 'A' && el.tagName !== 'BUTTON' && el.closest('a[href],button')) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 16 && r.height >= 14;
  });
  const uniq = [];
  for (const el of els) if (!uniq.some((u) => u.contains(el) || el.contains(u))) uniq.push(el);
  const prio = /запис|заказ|брон|заявк|позвон|связ|подробн|купить|корзин|ещё|еще|показать|отправ|цены|прайс|услуг/i;
  uniq.sort((a, b) => (prio.test(label(b)) ? 1 : 0) - (prio.test(label(a)) ? 1 : 0));
  return uniq.slice(0, 12).map((el, i) => { el.setAttribute('data-vtr-btn', String(i)); return label(el); });
})()`;

// Состояние страницы до и после нажатия
const SNAP = `(() => {
  const g = window.__vtr || {};
  let n = 0, all = 0;
  for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.width > 1 && r.height > 1) { all++; if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) n++; } if (all > 8000) break; }
  return { href: location.href, y: Math.round(scrollY), n, all, mut: g.mut || 0, nav: g.nav || 0, open: g.open || 0, submit: g.submit || 0, dialog: g.dialog || 0 };
})()`;

const POINT_OF = (sel) => `(async () => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 250));
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  const x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), y = Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2));
  const top = document.elementFromPoint(x, y);
  const ok = !!top && (el === top || el.contains(top) || top.contains(el));
  let by = '';
  if (!ok && top) { const t = (top.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40); by = t || '<' + top.tagName.toLowerCase() + '>'; }
  return { x, y, ok, by };
})()`;

const MARK_CSS = `(() => { const s = document.createElement('style'); s.id = 'vtr-mark'; s.textContent = '[data-vtr-mark]{outline:3px solid #ff2d55 !important;outline-offset:-3px !important;box-shadow:0 0 0 9999px rgba(255,45,85,0) !important}'; document.head.append(s); return true; })()`;

// ───────── проверка ─────────

function normUrl(raw) {
  const s = String(raw || '').trim();
  return /^https?:\/\//i.test(s) ? s : 'http://' + s;
}

async function emulate(page, vp) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true, screenWidth: vp.w, screenHeight: vp.h });
  await page.send('Emulation.setUserAgentOverride', { userAgent: vp.ua, acceptLanguage: 'ru-RU,ru' }).catch(() => {});
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
}

async function load(page, url, timeout = 35000) {
  const t0 = Date.now();
  // сертификат российского УЦ (Сбер, банки, госсайты) или перехват антивирусом/VPN: это не поломка сайта
  await page.send('Security.setIgnoreCertificateErrors', { ignore: true }).catch(() => {});
  await page.navigate(url, { timeout });
  const loadMs = Date.now() - t0;
  await page.evaluate(SETTLE, { timeout: 25000 }).catch(() => {});
  return loadMs;
}

async function shot(page, file) {
  try {
    await page.evaluate(MARK_CSS).catch(() => {});
    const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 62 }, 20000);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return true;
  } catch {
    return false;
  }
}

// Нажать по точке пальцем (touch), как на телефоне; если не вышло, мышью
async function tap(page, x, y) {
  try {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } catch {
    await page.click(x, y);
  }
}

const changed = (a, b, base = 0) =>
  !!(a && b) && (a.href !== b.href || Math.abs(a.y - b.y) > 30 || b.nav > a.nav || b.open > a.open || b.submit > a.submit || b.dialog > a.dialog || Math.abs(b.n - a.n) > 2 || (!base && b.all !== a.all) || b.mut - a.mut > (base ? base * 1.5 + 2 : 0));

async function testBurger(page) {
  const p = await page.evaluate(POINT_OF('[data-vtr-burger]')).catch(() => null);
  if (!p) return null;
  const s1 = await page.evaluate(SNAP);
  await sleep(600);
  const s2 = await page.evaluate(SNAP);
  const base = s2.mut - s1.mut;
  await tap(page, p.x, p.y);
  await sleep(900);
  const s3 = await page.evaluate(SNAP);
  return { works: changed(s2, s3, base), covered: !p.ok, by: p.by };
}

// Нажимаем кнопки по очереди. Если после нажатия страница поменялась, загружаем её заново.
async function testButtons(page, url, { deadline }) {
  const labels = (await page.evaluate(PICK_BUTTONS).catch(() => [])) || [];
  const dead = [], covered = [];
  let tested = 0, dirty = false;
  for (let i = 0; i < labels.length && Date.now() < deadline; i++) {
    if (dirty) {
      await load(page, url).catch(() => {});
      await page.evaluate(PICK_BUTTONS).catch(() => {});
      dirty = false;
    }
    const p = await page.evaluate(POINT_OF(`[data-vtr-btn="${i}"]`)).catch(() => null);
    if (!p) continue;
    tested++;
    if (!p.ok) {
      covered.push(`«${labels[i]}» перекрыта: ${p.by}`);
      continue;
    }
    const s1 = await page.evaluate(SNAP).catch(() => null);
    await sleep(500);
    const s2 = await page.evaluate(SNAP).catch(() => null);
    if (!s1 || !s2) continue;
    await tap(page, p.x, p.y);
    await sleep(800);
    const s3 = await page.evaluate(SNAP).catch(() => null);
    if (!s3) { dirty = true; continue; }
    if (changed(s2, s3, s2.mut - s1.mut)) dirty = true;
    else dead.push(labels[i]);
  }
  return { tested, dead, covered };
}

// Проверка ссылок внутри сайта (без браузера, быстро)
async function checkLinks(urls, { deadline }) {
  const broken = [];
  const queue = [...urls];
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const u = queue.shift();
      try {
        const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(9000), headers: { 'user-agent': MOBILE_UA, 'accept-language': 'ru-RU,ru' } });
        if (r.status >= 400 && ![401, 403, 429].includes(r.status)) broken.push({ url: u, code: r.status });
        r.body?.cancel?.().catch?.(() => {});
      } catch (e) {
        if (/ENOTFOUND|ECONNREFUSED/.test(e?.cause?.code || '')) broken.push({ url: u, code: 0 });
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return broken;
}

/**
 * Проверка сайта на телефоне. rawUrl: адрес сайта. shotsDir: куда класть снимки экранов (jpg).
 * shotsUrl: с какого адреса их отдаёт сервер. onStep(text): что сейчас делается.
 */
export async function mobileCheck(rawUrl, { shotsDir, shotsUrl = '', onStep = () => {}, maxMs = 150000 } = {}) {
  const url = normUrl(rawUrl);
  const started = Date.now();
  const deadline = started + maxMs;
  const found = new Map(); // id -> { where:Set, detail:[] }
  const add = (id, where, detail) => {
    if (!ISSUES[id]) return;
    const f = found.get(id) || { where: new Set(), detail: [] };
    if (where) f.where.add(where);
    for (const d of [].concat(detail || [])) if (d && !f.detail.includes(d) && f.detail.length < 6) f.detail.push(String(d).slice(0, 200));
    found.set(id, f);
  };
  if (shotsDir) {
    fs.mkdirSync(shotsDir, { recursive: true });
    for (const f of fs.readdirSync(shotsDir)) if (f.endsWith('.jpg')) fs.rmSync(path.join(shotsDir, f), { force: true });
  }
  const out = { url, finalUrl: url, checkedAt: started, status: 'ok', score: 0, issues: [], viewports: [], pages: [], perf: {}, clicks: {}, contacts: {}, ms: 0 };

  await withPage(async (page) => {
    // сеть и ошибки кода
    const net = { bytes: 0, reqs: 0, bad: [], mixed: 0, js: [] };
    const reqUrl = new Map();
    const offs = [
      page.on('Network.requestWillBeSent', (p) => reqUrl.set(p.requestId, p.request?.url || '')),
      page.on('Network.responseReceived', (p) => {
        const r = p.response || {};
        if (r.status >= 400 && p.type !== 'Document' && /^https?:/.test(r.url) && net.bad.length < 8 && !/favicon|metrika|analytics|googletag|doubleclick|top-fwz|mc\.yandex|vk\.com\/rtrg/i.test(r.url)) net.bad.push(`${r.status} ${r.url.slice(0, 140)}`);
        if (/^http:/.test(r.url) && /^https:/.test(out.finalUrl)) net.mixed++;
      }),
      page.on('Network.loadingFinished', (p) => { net.bytes += p.encodedDataLength || 0; net.reqs++; }),
      page.on('Runtime.exceptionThrown', (p) => { if (net.js.length < 5) net.js.push(String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').split('\n')[0].slice(0, 160)); }),
      page.on('Page.javascriptDialogOpening', () => page.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {})),
    ];
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD }).catch(() => {});
    await page.send('Network.setCacheDisabled', { cacheDisabled: true }).catch(() => {});
    try {
      let mainAudit = null, mainLoadMs = 0;
      const order = [...VIEWPORTS].sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0)); // сначала основной
      for (const vp of order) {
        if (Date.now() > deadline - 20000 && !vp.main) break;
        onStep(`Открываю сайт как ${vp.name.toLowerCase()} (${vp.w} px)`);
        await emulate(page, vp);
        let loadMs;
        try {
          loadMs = await load(page, url);
        } catch (e) {
          if (vp.main) {
            // «мёртвым» считаем только сайт без домена или с ошибкой сервера; тайм-аут и сеть — не повод
            if (/NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE|HTTP_RESPONSE_CODE_FAILURE/.test(e.message)) {
              out.status = 'dead';
              add('dead', vp.key, e.message.replace(/^Не открылась страница: /, ''));
            } else out.status = 'unknown';
            break;
          }
          continue;
        }
        if (vp.main) {
          // после основной загрузки кэш включаем: остальные разрешения открываются быстрее
          await page.send('Network.setCacheDisabled', { cacheDisabled: false }).catch(() => {});
          mainLoadMs = loadMs;
          out.finalUrl = (await page.url()) || url;
          const perf = await page.evaluate(`(() => { const n = performance.getEntriesByType('navigation')[0] || {}; return { ttfb: Math.round(n.responseStart || 0), dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0), lcp: Math.round((window.__vtr || {}).lcp || 0) }; })()`).catch(() => ({}));
          out.perf = { ...perf, loadMs, bytes: net.bytes, reqs: net.reqs };
        }
        const a = await page.evaluate(AUDIT, { timeout: 30000 }).catch((e) => ({ error: e.message }));
        if (a.error) continue;
        const file = `${vp.key}.jpg`;
        const hasShot = shotsDir ? await shot(page, path.join(shotsDir, file)) : false;
        out.viewports.push({ key: vp.key, name: vp.name, w: vp.w, h: vp.h, shot: hasShot ? `${shotsUrl}/${file}` : '', overflowPx: a.overflowPx, smallShare: +(a.smallShare || 0).toFixed(2), tiny: a.tiny, notAdaptive: a.notAdaptive });
        const where = vp.key;
        if (a.notAdaptive) add('notAdaptive', where, a.viewport ? `viewport: ${a.viewport}` : 'нет тега viewport');
        else {
          if (a.overflowPx > 6) add('overflow', where, found.has('overflow') ? [] : [`ширина страницы ${a.docW} px при экране ${a.sw} px`, ...(a.over || []).map((o) => `вылезает «${o.l}» на ${o.px} px`)]);
          else if (a.clippedPx > 12) add('clipped', where, found.has('clipped') ? [] : (a.over || []).map((o) => `обрезано «${o.l}» на ${o.px} px`));
          if (a.smallShare > 0.15 && a.textChars > 200) add('smallText', where, a.smallEx ? `например: «${a.smallEx}»` : `${Math.round(a.smallShare * 100)}% текста мельче 12 px`);
        }
        if (a.tiny >= 4 && a.tiny / Math.max(1, a.tapCount) > 0.15) add('smallTaps', where, `${a.tiny} шт., например: ${a.tinyEx.map((x) => `«${x}»`).join(', ')}`);
        if (a.noZoom) add('noZoom', where, a.viewport);
        if (a.overlay) add('overlay', where, `«${a.overlay}»`);
        if (!a.cta && !a.notAdaptive) add('noCta', where);
        if (vp.main) mainAudit = a;
      }

      if (mainAudit && out.status !== 'dead') {
        const a = mainAudit;
        const vpMain = VIEWPORTS.find((v) => v.main);
        await emulate(page, vpMain);
        // контакты и запись
        out.contacts = { tel: a.tel, messengers: a.msg, booking: a.booking, forms: a.forms.length };
        if (!a.tel.length) add(a.phoneInText ? 'phoneText' : 'noPhone', '');
        const badTel = a.tel.filter((t) => { const d = decodeURIComponent(t).replace(/\D/g, ''); return d.length < 10 || d.length > 12; });
        if (badTel.length) add('badTel', '', badTel.map((t) => decodeURIComponent(t)));
        if (!a.msg.length) add('noMessenger', '');
        const badMsg = a.msg.filter((h) => (/wa\.me\/?(\?|$)/i.test(h) || /wa\.me\/(?!\d{10,15}\b)/i.test(h) && !/wa\.me\/message\//i.test(h)) || /t\.me\/?(\?|$)/i.test(h) || /api\.whatsapp\.com\/send\/?\?(?!.*phone=\d{10,})/i.test(h));
        if (badMsg.length) add('badMessenger', '', badMsg.slice(0, 3));
        if (!a.booking && !a.forms.length) add('noBooking', '');
        for (const f of a.forms) {
          if (f.zoom) add('formZoom', '');
          if (f.phoneNotTel) add('formPhoneType', '');
          if (f.noLabel) add('formNoLabel', '', `${f.noLabel} пол. без подписи`);
        }
        if (a.deadAnchors.length) add('deadAnchors', '', a.deadAnchors.map((x) => `«${x}»`));
        if (a.brokenImgs.length) add('brokenImages', '', a.brokenImgs);
        if (a.bigImgs >= 3) add('bigImages', '', `${a.bigImgs} шт.`);

        // скорость и вес
        const mb = (out.perf.bytes || 0) / 1048576;
        const lcp = out.perf.lcp || out.perf.load || mainLoadMs;
        if (mb > 4) add('heavy', '', `${mb.toFixed(1)} МБ, ${out.perf.reqs} файлов`);
        if (lcp > 4000) add('slow', '', `основное содержимое появилось через ${(lcp / 1000).toFixed(1)} с даже на быстром интернете`);
        if (net.js.length) add('jsErrors', '', net.js);
        if (net.bad.length) add('brokenFiles', '', net.bad);
        if (net.mixed) add('mixed', '', `${net.mixed} файлов`);

        // меню
        if (!a.notAdaptive) {
          if (a.burger) {
            onStep('Открываю меню');
            await load(page, out.finalUrl).catch(() => {});
            await page.evaluate(AUDIT).catch(() => {});
            const r = await testBurger(page).catch(() => null);
            if (r && r.covered) add('covered', '', `кнопка меню перекрыта: ${r.by}`);
            else if (r && !r.works) add('menuDead', '', `нажал «${a.burger}», меню не появилось`);
            out.clicks.menu = r ? (r.works ? 'открывается' : 'не открывается') : 'не нашёл';
          } else if (a.navHidden) add('menuMissing', '');
        }

        // кнопки
        if (Date.now() < deadline - 15000) {
          onStep('Нажимаю кнопки');
          await load(page, out.finalUrl).catch(() => {});
          const b = await testButtons(page, out.finalUrl, { deadline: Math.min(deadline - 10000, Date.now() + 60000) }).catch(() => null);
          if (b) {
            out.clicks.tested = b.tested;
            out.clicks.dead = b.dead;
            if (b.dead.length) add('deadButtons', '', b.dead.map((x) => `«${x}»`));
            if (b.covered.length) add('covered', '', b.covered);
          }
        }

        // ссылки внутри сайта
        if (a.internal.length && Date.now() < deadline - 8000) {
          onStep(`Проверяю ссылки (${a.internal.length})`);
          const broken = await checkLinks(a.internal, { deadline: deadline - 5000 });
          out.pages = a.internal.map((u) => ({ url: u, code: broken.find((x) => x.url === u)?.code ?? 200 }));
          if (broken.length) add('brokenLinks', '', broken.map((x) => `${x.code || 'не открылась'}: ${x.url.replace(/^https?:\/\/[^/]+/, '') || '/'}`));
          // две-три внутренние страницы открываем на телефоне и смотрим вёрстку
          const inner = a.internal.filter((u) => !broken.some((x) => x.url === u)).slice(0, 3);
          for (const u of inner) {
            if (Date.now() > deadline - 12000 || a.notAdaptive) break;
            onStep(`Открываю ${u.replace(/^https?:\/\/[^/]+/, '').slice(0, 40)}`);
            try {
              await load(page, u, 25000);
              const ai = await page.evaluate(AUDIT, { timeout: 20000 });
              const pth = u.replace(/^https?:\/\/[^/]+/, '') || '/';
              if (ai.notAdaptive || ai.overflowPx > 6) add('pagesBad', '', `${pth}: ${ai.notAdaptive ? 'нет мобильной версии' : `шире экрана на ${ai.overflowPx} px`}`);
            } catch {}
          }
        }
      }
    } finally {
      offs.forEach((f) => f());
      await page.send('Network.setCacheDisabled', { cacheDisabled: false }).catch(() => {});
    }
  });

  // итог
  const vpCount = Math.max(1, out.viewports.length);
  for (const [id, f] of found) {
    const def = ISSUES[id];
    const where = [...f.where].filter(Boolean);
    // если вёрстка ломается только на одном узком экране, это слабее
    let w = def.w;
    if (['overflow', 'clipped', 'smallText', 'smallTaps', 'noCta'].includes(id) && where.length && where.length < vpCount) w = Math.round(w * (0.5 + (0.5 * where.length) / vpCount));
    const t = id === 'overflow' && where.length && where.length < vpCount ? `${def.t} (на экранах ${where.join(', ')} px)` : def.t;
    out.issues.push({ id, w, t, why: def.why, sev: sevOf(w), where, detail: f.detail });
  }
  out.issues.sort((a, b) => b.w - a.w);
  out.score = out.status === 'dead' ? 100 : out.status === 'unknown' ? 0 : Math.min(100, out.issues.reduce((s, i) => s + i.w, 0));
  if (out.status !== 'dead' && out.status !== 'unknown') out.status = out.score >= 40 ? 'bad' : out.score >= 15 ? 'meh' : 'ok';
  out.ms = Date.now() - started;
  return out;
}

// Короткая сводка для списка проблем по всем заведениям
export function issueCatalog() {
  return Object.entries(ISSUES).map(([id, d]) => ({ id, t: d.t, w: d.w, sev: sevOf(d.w), why: d.why }));
}
