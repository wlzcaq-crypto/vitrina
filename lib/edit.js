// «Редактировать» на демо: владелец сам меняет тексты, цвета и фото и сразу видит, что вышло.
// Правки живут в его браузере, а нам приходит список «было → стало» (событие edit в lib/hubsrc.js).
// Сам опубликованный сайт от этого не меняется: в демо правки переносит пользователь кнопкой в карточке (applyEdit).
// Места на странице ищем по тексту, поэтому всё работает в любом шаблоне и в каждом из трёх видов без разметки.
import { normalizeConfig, fmtPrice } from './sitegen/defaults.js';
import { PALETTES, CALM, derive, moodOf, palettesFor } from './sitegen/themes.js';

const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const LIMIT = { name: 80, tagline: 160, sub: 400, about: 900, address: 160, phone: 30, cta: 40, hours: 60, features: 300, steps: 300, services: 240 };
export const EDIT_PATH = /^(name|tagline|sub|address|phone|cta|about\.\d{1,2}|hours\.\d{1,2}\.t|features\.\d{1,2}\.[td]|steps\.\d{1,2}\.[td]|services\.\d{1,3}\.(name|desc|price))$/;

/** Все тексты сайта, которые можно менять: { путь: как написано на странице }. */
export function editTexts(config) {
  const c = normalizeConfig(config), out = {};
  const put = (k, v) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); if (s) out[k] = s; };
  for (const k of ['name', 'tagline', 'sub', 'address', 'phone', 'cta']) put(k, c[k]);
  c.about.forEach((x, i) => put(`about.${i}`, x));
  c.hours.forEach((x, i) => put(`hours.${i}.t`, x.t));
  for (const k of ['features', 'steps']) c[k].forEach((x, i) => { put(`${k}.${i}.t`, x?.t); put(`${k}.${i}.d`, x?.d); });
  c.services.slice(0, 200).forEach((x, i) => { put(`services.${i}.name`, x.name); put(`services.${i}.desc`, x.desc); put(`services.${i}.price`, fmtPrice(x.price)); });
  return out;
}

// Как путь называется в уведомлении и в карточке
const LABEL = { name: 'Название', tagline: 'Заголовок', sub: 'Подзаголовок', address: 'Адрес', phone: 'Телефон', cta: 'Кнопка', about: 'О заведении', hours: 'Часы работы', features: 'Преимущества', steps: 'Шаги' };
export function editLabel(path) {
  const [k, , f] = String(path).split('.');
  return k === 'services' ? { name: 'Услуга', desc: 'Описание услуги', price: 'Цена' }[f] : LABEL[k] || 'Текст';
}

// Палитры на выбор: свои у шаблона и несколько непохожих. У чужой палитры и контрастные блоки её же.
const MORE = ['c_ink', 'c_olive', 'c_show_m', 'c_wine_d', 'c_sage', 'c_brick', 'c_terra', 'c_stone_d'];
const colorVars = (p) => `--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--accent:${p.accent};--on:${p.on};--at:${p.text};--deep:${p.deep};--soft:${p.soft};--line:${p.line};--inv:${p.inv};--inv-ink:${p.invInk}`;
export function editPalettes(config) {
  const c = normalizeConfig(config), find = (id) => PALETTES.find((p) => p.id === id);
  const now = c.theme.palette, bright = moodOf(c.theme) === 'bright', own = (CALM[c.theme.layout] || CALM.generic).pals;
  const ids = (bright ? palettesFor(c.kind).own.concat(palettesFor(c.kind).rest).map((p) => p.id) : [...new Set([...own, ...MORE])]).filter((id) => id !== now && find(id));
  // почти одинаковые кружки только путают: белый с красным оставляем один
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), far = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i]));
  const seen = [find(now)].filter(Boolean);
  const list = ids.filter((id) => { const p = find(id); if (seen.some((x) => far(x.bg, p.bg) < 60 && far(x.accent, p.accent) < 90)) return false; seen.push(p); return true; }).slice(0, 7);
  return list.map((id) => {
    const p = find(id), home = Object.values(CALM).find((x) => x.pals.includes(id))?.pals || [id];
    const pair = home.map(find).find((x) => x && x.mode !== p.mode) || p;
    return { i: id, n: p.name, b: p.bg, a: p.accent, v: colorVars(derive(p)), f: colorVars(derive(pair)), d: p.mode === 'dark' ? 1 : 0 };
  });
}

export function editOffer(config) {
  const c = normalizeConfig(config);
  return { t: editTexts(config), p: editPalettes(config), city: cut(c.city, 60), lim: LIMIT };
}

const HEX = /^#[0-9a-f]{6}$/i;
/** Чужие данные из сборщика: оставляем только известные пути и разумную длину. */
export function cleanEdit(x = {}) {
  const e = (Array.isArray(x.e) ? x.e : []).filter((r) => Array.isArray(r) && EDIT_PATH.test(r[0])).slice(0, 60)
    .map(([k, a, b]) => [k, cut(a, 900), cut(b, LIMIT[k.split('.')[0]] || 200)]).filter((r) => r[1] !== r[2]);
  const c = typeof x.c === 'string' && (HEX.test(x.c) || PALETTES.some((p) => p.id === x.c)) ? x.c : '';
  return { e, c, ph: Math.max(0, Math.min(99, Math.round(Number(x.ph)) || 0)) };
}
export const colorName = (c) => (HEX.test(c) ? c : PALETTES.find((p) => p.id === c)?.name || '');

/** Переносит правки в данные демо. Если текст с тех пор уже поменяли, пропускаем: чужую работу не затираем. */
export function applyEdit(config, edit) {
  const { e, c } = cleanEdit(edit), was = editTexts(config), n = normalizeConfig(config);
  const out = structuredClone({ ...config, about: n.about, hours: n.hours, features: n.features, steps: n.steps, services: n.services });
  let done = 0, skipped = 0;
  for (const [path, from, to] of e) {
    if (cut(was[path], 900) !== from) { skipped++; continue; }
    const k = path.split('.');
    const val = to;
    if (k.length === 1) out[k[0]] = val;
    else if (k.length === 2) out[k[0]][k[1]] = val;
    else out[k[0]][k[1]] = { ...out[k[0]][k[1]], [k[2]]: val };
    done++;
  }
  if (Array.isArray(out.phones) && out.phones.length && e.some(([p]) => p === 'phone')) out.phones = [out.phone, ...out.phones.slice(1)].filter(Boolean);
  // стёртые целиком строки не должны оставлять на сайте пустых мест
  out.services = out.services.filter((x) => String(x.name || '').trim());
  out.features = out.features.filter((x) => String(x?.t || '').trim());
  out.about = out.about.filter((x) => String(x || '').trim());
  if (c) {
    out.theme = HEX.test(c) ? { ...out.theme, accent: c } : { ...out.theme, palette: c, accent: '', bg: '' };
    done++;
  }
  return { config: out, done, skipped };
}

const CSS = `.ved{position:fixed;z-index:62;left:50%;bottom:16px;transform:translateX(-50%);width:max-content;max-width:calc(100% - 24px);display:flex;align-items:center;gap:10px 18px;padding:10px 10px 10px 18px;border-radius:12px;background:#0E0E0F;color:#fff;border:1px solid #3A3A3D;font:400 15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif}
.ved[hidden],.vee[hidden]{display:none}
.ved *,.vee *{box-sizing:border-box;margin:0}
.ved p{max-width:27em}.ved small{display:block;font-size:13px;color:#B9B9BD}
.ved-c{display:flex;align-items:center;gap:2px}
.ved-c button,.ved-c label{position:relative;display:grid;place-items:center;width:40px;height:44px;padding:0;border:0;border-radius:8px;background:none;cursor:pointer}
.ved-c i{width:28px;height:28px;border-radius:50%;border:1px solid #8A8A8E;background:linear-gradient(90deg,var(--x) 50%,var(--y) 50%)}
.ved-c [aria-pressed=true] i,.ved-c label.on i{outline:2px solid #fff;outline-offset:3px}
.ved-c label i{background:conic-gradient(#E5484D,#F5A524,#46A758,#3E63DD,#AB4ABA,#E5484D)}
.ved-c input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.ved button.t,.vee button{min-height:44px;padding:0 16px;border:1px solid #6A6A6E;border-radius:8px;background:none;color:#fff;font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;white-space:nowrap}
.ved button.f,.vee button.f{background:#fff;border-color:#fff;color:#0E0E0F}
.ved :focus-visible,.vee :focus-visible{outline:2px solid #fff;outline-offset:2px}
.vee{position:fixed;z-index:63;width:min(420px,calc(100% - 24px));padding:14px;border-radius:12px;background:#0E0E0F;color:#fff;border:1px solid #3A3A3D;font:400 15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.vee label{display:block;margin-bottom:8px;font-size:14px;color:#B9B9BD}
.vee textarea{display:block;width:100%;padding:11px 12px;border:1px solid #6A6A6E;border-radius:8px;background:#1C1C1E;color:#fff;font:400 16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;resize:none;max-height:40vh}
.vee textarea:focus{outline:2px solid #fff;outline-offset:0}
.vee div{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.ved-on [data-ved]{outline:1.5px dashed color-mix(in srgb,currentColor 55%,transparent);outline-offset:4px;cursor:text}
.ved-on [data-ved]:hover,.ved-on [data-ved].now{outline:2px solid currentColor}
.ved-on #site img,.ved-on main img{cursor:pointer}
.ved-on .mbar,.ved-on .cart-fab,.ved-on .vw:not(.in){display:none!important}
.vw .ve-b[aria-pressed=true]{background:#fff;color:#0E0E0F}
@media(max-width:760px){.ved{left:12px;right:12px;bottom:12px;width:auto;transform:none;flex-wrap:wrap;padding:12px;gap:8px 10px}.ved p{flex:1 1 100%;font-size:14px}.ved small{display:inline}.ved-c{flex:1 1 100%;justify-content:space-between}.ved-c button,.ved-c label{width:36px}.ved button.t{flex:1}}
@media print{.ved,.vee{display:none}}`;

// Выполняется на странице демо. O: данные editOffer, hub: общий объект маячка, slug: ключ для памяти браузера, want(): открыть заявку.
function editor(O, hub, slug, want) {
  var d = document, root = d.documentElement, on = false, bar, box, cur = null, S = { t: {}, c: '' }, pics = {}, sendT = 0, sent = '', KEY = 'vEdit:' + slug;
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }
  function norm(s) { return String(s || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim(); }
  function area() { return d.getElementById('site') || d.body; }
  function val(k) { return S.t[k] == null ? O.t[k] : S.t[k]; }
  function keep() { try { if (Object.keys(S.t).length || S.c) localStorage.setItem(KEY, JSON.stringify({ o: S.t, w: Object.keys(S.t).map(function (k) { return [k, O.t[k]]; }), c: S.c })); else localStorage.removeItem(KEY); } catch (e) {} }
  // прошлые правки возвращаем, только если исходный текст на сайте всё тот же
  try { var m = JSON.parse(localStorage.getItem(KEY) || 'null'); if (m) { (m.w || []).forEach(function (x) { if (O.t[x[0]] === x[1] && typeof m.o[x[0]] === 'string') S.t[x[0]] = m.o[x[0]]; }); S.c = m.c || ''; } } catch (e) {}

  // ── где на странице какой текст ──
  function scan() {
    var by = {}, k;
    for (k in O.t) if (!/\.price$/.test(k)) (by[norm(O.t[k])] = by[norm(O.t[k])] || []).push(k);
    if (O.city && O.t.address) by[norm(O.city + ', ' + O.t.address)] = ['address'];
    var all = area().querySelectorAll('h1,h2,h3,h4,p,span,b,strong,a,li,dd,dt,td,div,small,button,figcaption,em,i');
    [].forEach.call(all, function (e) {
      if (e.hasAttribute('data-ved') || e.closest('.vw,.vwd,.ved,.vee,.dbar,[data-vw],svg,select,.ribbon')) return;
      var keys = by[norm(e.textContent)]; if (!keys) return;
      // берём самый вложенный элемент с этим текстом: рамка будет ровно по словам
      for (var i = 0; i < e.children.length; i++) if (norm(e.children[i].textContent) === norm(e.textContent)) return;
      e.setAttribute('data-ved', keys[0]); if (norm(e.textContent) !== norm(O.t[keys[0]])) e.setAttribute('data-ved-city', '');
    });
    // одинаковых цен много, поэтому цену ищем рядом с названием услуги
    for (k in O.t) if (/^services\.\d+\.name$/.test(k)) (function (k) {
      var pk = k.replace('name', 'price'); if (!O.t[pk]) return;
      [].forEach.call(area().querySelectorAll('[data-ved="' + k + '"]'), function (e) {
        for (var p = e.parentElement, i = 0; p && i < 4; p = p.parentElement, i++) {
          var q = [].filter.call(p.querySelectorAll('.price,.tn,b,span'), function (x) { return norm(x.textContent) === norm(O.t[pk]) && !x.querySelector('span,b'); });
          if (q.length) { if (q.length === 1 && !q[0].hasAttribute('data-ved')) q[0].setAttribute('data-ved', pk); return; }
        }
      });
    })(k);
  }
  function draw(k) {
    [].forEach.call(area().querySelectorAll('[data-ved="' + k + '"]'), function (e) {
      var v = val(k); e.textContent = e.hasAttribute('data-ved-city') ? O.city + ', ' + v : v;
      if (k === 'phone') { var a = e.closest('a[href^="tel:"]'), n = v.replace(/\D/g, ''); if (a && n.length > 9) a.href = 'tel:+' + n.replace(/^8(?=\d{10}$)/, '7'); }
    });
    if (k === 'name') dispatchEvent(new Event('resize'));
  }
  // ── цвета ──
  function lum(h) { var n = parseInt(h.slice(1), 16), a = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }
  function paint() {
    var st = d.getElementById('ved-c'), p = O.p.filter(function (x) { return x.i === S.c; })[0];
    if (!st) { st = el('style'); st.id = 'ved-c'; d.head.appendChild(st); }
    if (p) { st.textContent = ':root{' + p.v + '}.flip{' + p.f + '}'; if (!d.body.hasAttribute('data-ved-m')) d.body.setAttribute('data-ved-m', d.body.classList.contains('dark') ? 1 : 0); d.body.classList.toggle('dark', !!p.d); d.body.classList.toggle('light', !p.d); }
    else {
      var was = d.body.getAttribute('data-ved-m'); if (was) { d.body.classList.toggle('dark', was === '1'); d.body.classList.toggle('light', was !== '1'); d.body.removeAttribute('data-ved-m'); }
      st.textContent = /^#/.test(S.c) ? ':root,.flip{--accent:' + S.c + ';--on:' + (lum(S.c) > .32 ? '#161412' : '#FFFFFF') + '}' : '';
    }
    if (bar) { [].forEach.call(bar.querySelectorAll('[data-c]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-c') === S.c); }); bar.querySelector('.ved-c label').classList.toggle('on', /^#/.test(S.c)); }
  }
  function photos() { [].forEach.call(area().querySelectorAll('img'), function (i) { var s = i.getAttribute('data-ved-src') || i.src; if (pics[s]) { i.setAttribute('data-ved-src', s); i.src = pics[s]; i.classList.remove('err'); } }); }
  function all() { scan(); for (var k in S.t) draw(k); paint(); photos(); }

  // ── отправка: весь список целиком, поэтому потерянное сообщение ничего не портит ──
  function pack() { return { t: 'edit', e: Object.keys(S.t).map(function (k) { return [k, O.t[k], S.t[k]]; }), c: S.c, ph: Object.keys(pics).length, y: root.dataset.styleName || '' }; }
  function send(end) {
    clearTimeout(sendT); if (hub.owner) return;
    var p = pack(), sig = JSON.stringify(p); if (sig === sent || (!sent && !p.e.length && !p.c && !p.ph)) return;
    sent = sig; if (end) p.end = 1; hub.ask(p);
  }
  function changed() { keep(); clearTimeout(sendT); sendT = setTimeout(function () { send(); }, 5000); if (bar) bar.querySelector('.r').hidden = !(Object.keys(S.t).length || S.c || Object.keys(pics).length); }
  addEventListener('pagehide', function () { send(1); }); d.addEventListener('visibilitychange', function () { if (d.hidden) send(1); });

  // ── окошко с текстом ──
  var NAMES = { name: 'Название', tagline: 'Заголовок', sub: 'Подзаголовок', address: 'Адрес', phone: 'Телефон', cta: 'Надпись на кнопке', about: 'О заведении', hours: 'Часы работы', features: 'Преимущество', steps: 'Шаг' };
  function shut() { if (box) box.hidden = true; [].forEach.call(d.querySelectorAll('[data-ved].now'), function (x) { x.classList.remove('now'); }); cur = null; }
  function put(k, v) { if (norm(v) === norm(O.t[k])) delete S.t[k]; else S.t[k] = norm(v); draw(k); changed(); }
  function edit(e) {
    var k = e.getAttribute('data-ved'), g = k.split('.'), old = val(k);
    shut(); cur = e; e.classList.add('now');
    if (!box) { box = el('div', 'vee'); box.setAttribute('role', 'dialog'); d.body.appendChild(box); }
    box.textContent = ''; box.hidden = false;
    var l = el('label', '', g[0] === 'services' ? { name: 'Название услуги', desc: 'Описание', price: 'Цена' }[g[2]] : NAMES[g[0]]), t = el('textarea'), r = el('div'), no = el('button', '', 'Отменить'), ok = el('button', 'f', 'Готово');
    l.htmlFor = t.id = 'vee-t'; t.value = old; t.maxLength = O.lim[g[0]] || 200; box.setAttribute('aria-label', l.textContent);
    function size() { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }
    t.oninput = function () { put(k, t.value); size(); };
    no.onclick = function () { put(k, old); shut(); }; ok.onclick = shut;
    t.onkeydown = function (x) { if (x.key === 'Enter' && !x.shiftKey) { x.preventDefault(); shut(); } if (x.key === 'Escape') { x.stopPropagation(); put(k, old); shut(); } };
    r.append(no, ok); box.append(l, t, r); size();
    // на телефоне окошко сверху: снизу его закроет клавиатура
    if (innerWidth < 761) { e.scrollIntoView({ block: 'center' }); box.style.cssText = 'left:12px;top:' + (parseInt(getComputedStyle(root).getPropertyValue('--db')) || 0) + 'px;margin-top:8px'; }
    else { var c = e.getBoundingClientRect(), h = box.offsetHeight, w = box.offsetWidth, y = c.bottom + 14; if (y + h > innerHeight - 100) y = c.top - h - 14; box.style.cssText = 'left:' + Math.max(12, Math.min(c.left, innerWidth - w - 12)) + 'px;top:' + Math.max(56, Math.min(y, innerHeight - h - 12)) + 'px'; }
    t.focus({ preventScroll: true }); t.select();
  }
  function pick(img) {
    var s = img.getAttribute('data-ved-src') || img.src, f = el('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = function () { var x = f.files && f.files[0]; if (!x || !/^image\//.test(x.type)) return; pics[s] = URL.createObjectURL(x); photos(); changed(); say('Ваше фото на месте. Видите его только вы, пока страница открыта: пришлите снимки автору сайта в чат.'); };
    f.click();
  }
  var HINT = 'Нажмите на любой текст или фото и поменяйте.', NOTE = hub.owner ? 'Это предпросмотр: правки никуда не отправятся.' : 'Ваши правки увидит автор сайта.';
  function say(t) { bar.querySelector('p').firstChild.textContent = t; }
  function build() {
    bar = el('div', 'ved'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Редактирование сайта');
    var p = el('p'), c = el('div', 'ved-c'), r = el('button', 't r', 'Вернуть как было'), ok = el('button', 't f', 'Готово');
    p.setAttribute('aria-live', 'polite'); p.append(d.createTextNode(HINT), d.createTextNode(' '), el('small', '', NOTE));
    c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Цвета сайта');
    O.p.forEach(function (x) { var b = el('button'), i = el('i'); i.style.setProperty('--x', x.b); i.style.setProperty('--y', x.a); b.title = x.n; b.setAttribute('aria-label', 'Цвета: ' + x.n); b.setAttribute('data-c', x.i); b.append(i); b.onclick = function () { S.c = S.c === x.i ? '' : x.i; paint(); changed(); }; c.append(b); });
    var l = el('label'), n = el('input'); n.type = 'color'; n.value = /^#/.test(S.c) ? S.c : '#3E63DD'; l.title = 'Свой цвет кнопок'; n.setAttribute('aria-label', 'Свой цвет кнопок'); n.oninput = function () { S.c = n.value; paint(); changed(); }; l.append(el('i'), n); c.append(l);
    r.onclick = function () { var ks = Object.keys(S.t); S = { t: {}, c: '' }; ks.forEach(draw); pics = {}; [].forEach.call(area().querySelectorAll('[data-ved-src]'), function (i) { i.src = i.getAttribute('data-ved-src'); i.removeAttribute('data-ved-src'); }); paint(); shut(); say(HINT); changed(); };
    ok.onclick = function () { var some = Object.keys(S.t).length || S.c || Object.keys(pics).length; send(1); toggle(false); if (some) want(); };
    bar.append(p, c, r, ok); d.body.appendChild(bar); paint(); r.hidden = !(Object.keys(S.t).length || S.c);
  }
  function btn() { return d.querySelector('.ve-b'); }
  function toggle(x) {
    on = x; root.classList.toggle('ved-on', on); if (btn()) btn().setAttribute('aria-pressed', on);
    if (on) { if (!bar) build(); bar.hidden = false; say(HINT); scan(); hub.note('edit'); } else { shut(); if (bar) bar.hidden = true; }
  }
  // пока включена правка, сайт не нажимается: щелчок открывает окошко с текстом или выбор фото
  d.addEventListener('click', function (e) {
    if (!on || !e.target.closest || e.target.closest('.vw,.vwd,.ved,.vee,.dbar,[data-vw]')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var t = e.target.closest('[data-ved]'), i = e.target.closest('.ph,button,figure,div'); if (t) return edit(t);
    i = e.target.tagName === 'IMG' ? e.target : i && i.querySelectorAll('img').length === 1 && !/^(DIV)$/.test(i.tagName) ? i.querySelector('img') : null;
    if (i) pick(i); else shut();
  }, true);
  d.addEventListener('submit', function (e) { if (on) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  d.addEventListener('keydown', function (e) { if (on && e.key === 'Escape') toggle(false); });
  d.addEventListener('demo:style', function () { d.body.removeAttribute('data-ved-m'); setTimeout(function () { all(); if (btn()) btn().setAttribute('aria-pressed', on); }, 0); });
  var st = el('style'); st.textContent = O.css; d.head.appendChild(st);
  if (Object.keys(S.t).length || S.c) all();
  return { toggle: function () { toggle(!on); }, count: function () { return Object.keys(S.t).length + (S.c ? 1 : 0) + Object.keys(pics).length; } };
}

export const editorSource = () => editor.toString();
export const editorData = (config) => ({ ...editOffer(config), css: CSS });
