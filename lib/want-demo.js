// Образцы дополнений прямо на демо: клиент нажал «Онлайн-запись» в панели «Что ещё можно добавить»,
// и блок появился на самом сайте в его же цветах и шрифтах. Панель лежит в lib/want.js.
// Образец ничего никуда не отправляет, это подписано на каждом. Всё своё помечено [data-vw]: частью сайта оно не считается.
import { fmtPrice } from './sitegen/defaults.js';

const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Цена, которая не рвётся между строк: «1 500 ₽» целиком. */
export const money = (p) => (p == null || p === '' ? '' : String(fmtPrice(p)).replace(/(\d) (?=\d|₽)/g, '$1\u00a0'));
/** Число для суммы заказа. «от 390 ₽» считаем как 390, «по осмотру» как 0. */
const amount = (p) => Number((String(p ?? '').replace(/(\d)\s(?=\d{3})/g, '$1').match(/\d+/) || [0])[0]);

/** Данные для образцов: только то, что уже есть на демо. c: нормализованная конфигурация. */
export function sampleData(c) {
  const priced = c.services.filter((x) => x.name);
  return {
    s: priced.slice(0, 4).map((x) => [cut(x.name, 60), money(x.price), amount(x.price)]),
    a: cut([c.city, c.address].filter(Boolean).join(', '), 160), h: cut(c.hours.filter((x) => x.t).map((x) => [x.d, x.t].filter(Boolean).join(' ')).join(', '), 120),
    r: Number(c.rating) || 0, rn: Number(c.reviews) || 0, ph: c.photos.slice(0, 3), t: cut(c.phone, 30),
  };
}

// Блоки стоят внутри сайта, поэтому берут его переменные. Классы сайта, кроме .wrap, не используем: у шаблонов они разные.
export const SAMPLE_CSS = `.vwx{padding:clamp(48px,6vw,88px) 0;background:var(--surface,#f3f3f3);color:var(--ink,#191816);font:400 17px/1.5 var(--fb,system-ui),sans-serif;scroll-margin-top:calc(76px + var(--db,0px))}
.vwx *,.vwc *{box-sizing:border-box;margin:0;padding:0}
.vwx .wrap{display:block;margin-inline:auto}
.vwx [hidden],.vwc[hidden],.vwc [hidden]{display:none!important}
.vwx button,.vwc button{appearance:none;font:inherit;color:inherit;background:none;border:0;border-radius:var(--rb,8px);cursor:pointer;min-height:44px}
.vwx :focus-visible,.vwc :focus-visible{outline:2px solid currentColor;outline-offset:2px}
.vwx .n,.vwc .n{display:flex;flex-wrap:wrap;align-items:center;gap:0 20px;font-size:15px}
.vwx .n{padding-bottom:10px;margin-bottom:28px;border-bottom:1px solid color-mix(in srgb,currentColor 22%,transparent)}
.vwx .n span{flex:1 1 auto;padding:8px 0}
.vwx .n button,.vwc .n button{text-decoration:underline;text-underline-offset:4px}
.vwx h2{font:var(--dw,700) clamp(28px,3.4vw,44px)/1.12 var(--fd,var(--fb,system-ui)),sans-serif;letter-spacing:var(--dls,-.01em);margin-bottom:10px;text-wrap:balance;color:inherit;outline:none}
.vwx .d{max-width:60ch}
.vwx .g{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:28px 56px;margin-top:32px;align-items:start}
.vwx h3{font:600 17px/1.3 var(--fb,system-ui),sans-serif;letter-spacing:0;text-transform:none;margin:22px 0 10px;color:inherit}
.vwx .g>div>h3:first-child{margin-top:0}
.vwx .o{display:flex;flex-wrap:wrap;gap:8px}
.vwx .o button{padding:8px 16px;border:1px solid color-mix(in srgb,currentColor 45%,transparent);text-align:left;line-height:1.3}
.vwx .o button[aria-pressed=true],.vwx .f,.vwc .f{background:var(--ink,#191816);border-color:var(--ink,#191816);color:var(--bg,#fff)}
.vwx .o button:disabled{opacity:.45;text-decoration:line-through;cursor:default}
.vwx .f{padding:10px 24px;font-weight:600}
.vwx .m{padding:20px 22px;background:var(--bg,#fff);border-radius:var(--r,10px);border:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.vwx .m small{display:block;font-size:14px;opacity:.78;margin-bottom:8px}
.vwx .m p{overflow-wrap:anywhere;white-space:pre-line}
.vwx .m+.m{margin-top:12px}
.vwx .q{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:10px 0;border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.vwx .q>b{flex:1;font-weight:500;overflow-wrap:anywhere}
.vwx .q span{white-space:nowrap}
.vwx .q button{padding:0 16px;border:1px solid currentColor}
.vwx .ps{display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin-bottom:18px}
.vwx .ps i{display:block;aspect-ratio:1;height:100%;width:100%;background:color-mix(in srgb,currentColor 12%,transparent) center/cover no-repeat;border-radius:4px}
.vwx .ps i:first-child{aspect-ratio:2}
.vwx .m strong{display:block;font-size:22px;line-height:1.25}
.vwx ol{list-style:none;display:grid;gap:10px}
.vwx ol li{padding-top:10px;border-top:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.vwx .b{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;height:220px;font-size:14px;text-align:center}
.vwx .b div{display:flex;flex-direction:column;justify-content:flex-end;gap:6px}
.vwx .b i{display:block;background:var(--accent,#191816);border-radius:3px 3px 0 0}
.vwc{position:fixed;right:16px;bottom:16px;z-index:48;color:var(--ink,#191816);font:400 16px/1.45 var(--fb,system-ui),sans-serif}
.vwc .f{padding:0 20px;min-height:52px;font-weight:600;border:1px solid color-mix(in srgb,var(--bg,#fff) 30%,transparent)}
.vwc section{width:min(370px,calc(100vw - 24px));max-height:min(560px,68dvh);display:flex;flex-direction:column;background:var(--bg,#fff);border:1px solid color-mix(in srgb,currentColor 30%,transparent);border-radius:14px;overflow:hidden}
.vwc header{display:flex;align-items:center;justify-content:space-between;padding:6px 6px 6px 18px;border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.vwc header b{font-weight:600}
.vwc header button{width:44px;font-size:24px;line-height:1}
.vwc .l{flex:1 1 auto;min-height:90px;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}
.vwc .l p{max-width:88%;align-self:flex-start;padding:10px 14px;border-radius:12px;background:color-mix(in srgb,currentColor 9%,transparent);white-space:pre-line;overflow-wrap:anywhere}
.vwc .l p.u{align-self:flex-end;background:var(--ink,#191816);color:var(--bg,#fff)}
.vwc .k{display:flex;flex-wrap:wrap;gap:6px;padding:0 18px 12px}
.vwc .k button{padding:0 12px;border:1px solid currentColor;font-size:15px}
.vwc footer{padding:10px 18px 6px;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent);font-size:14px}
.vwc .n{font-size:14px}
@media(max-width:760px){.vwx .g{grid-template-columns:minmax(0,1fr)}.vwx .n span{flex-basis:100%;padding-bottom:0}.vwx .b{height:180px}.vwc{right:12px;bottom:12px}}
.ved-on .vwc{display:none}
@media print{.vwx,.vwc{display:none}}`;

// Выполняется на странице демо. O: данные панели, hub: общий объект маячка, more(): открыть список дополнений,
// off(id): клиент убрал образец. Возвращает { show, hide, draw }.
export function samples(O, hub, more, off) {
  var d = document, D = O.g, on = {}, S = { s: 0, day: 0, time: '', done: false, cart: {}, sent: false, log: [], open: true };
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function rub(n) { return Math.round(n).toLocaleString('ru-RU') + '\u00a0₽'; }
  function info(id) { return O.x.filter(function (x) { return x.id === id; })[0]; }
  function pill(text, act, press) { var b = el('button', '', text); if (press != null) b.setAttribute('aria-pressed', !!press); b.onclick = act; return b; }
  /* после перерисовки фокус возвращаем на ту же кнопку, иначе с клавиатуры не пройти */
  function again(id) {
    var old = d.querySelector('[data-vw="' + id + '"]'), i = old ? [].indexOf.call(old.querySelectorAll('button'), d.activeElement) : -1, y = old && old.getBoundingClientRect().top;
    put(id); var now = d.querySelector('[data-vw="' + id + '"]'); if (!now) return;
    var b = i >= 0 && now.querySelectorAll('button')[i]; if (b) b.focus({ preventScroll: true });
    if (y != null && id !== 'ai') scrollBy({ top: now.getBoundingClientRect().top - y, behavior: 'instant' });
  }
  function tools(id, text) {
    var n = el('div', 'n'); if (text) add(n, el('span', '', text));
    return add(n, pill('Убрать', function () { hide(id); off(id); }), pill('Что ещё добавить', more));
  }
  function block(id, title, text) {
    var z = info(id), b = el('div', 'vwx'), w = el('div', 'wrap'), h = el('h2', '', title); h.tabIndex = -1;
    add(w, tools(id, 'Пример дополнения: ' + z.n + ', ' + z.p.replace(/ /g, '\u00a0')), h, el('p', 'd', text)); add(b, w);
    var g = el('div', 'g'), l = el('div'), r = el('div'); add(w, add(g, l, r));
    return { b: b, l: l, r: r };
  }
  function note(p, small, text) { var m = el('div', 'm'); add(m, el('small', '', small), el('p', '', text)); add(p, m); return m; }

  var V = {
    book: function () {
      var k = block('book', 'Выберите время', 'Так запись будет выглядеть у вас на сайте. Свободные часы подтянутся из YCLIENTS или DIKIDI, сейчас они придуманы для примера.');
      var row, sv = D.s[S.s], days = [], i, x;
      for (i = 1; i < 7; i++) { x = new Date(); x.setDate(x.getDate() + i); days.push(x); }
      function name(q, o) { return q.toLocaleDateString('ru-RU', o); }
      if (D.s.length) { add(k.l, el('h3', '', 'Услуга')); row = el('div', 'o'); D.s.forEach(function (q, n) { add(row, pill(q[0] + (q[1] ? ', ' + q[1] : ''), function () { S.s = n; S.done = false; again('book'); }, n === S.s)); }); add(k.l, row); }
      add(k.l, el('h3', '', 'День')); row = el('div', 'o');
      days.forEach(function (q, n) { add(row, pill(name(q, { weekday: 'short' }) + ', ' + name(q, { day: 'numeric', month: 'short' }).replace('.', ''), function () { S.day = n; S.time = ''; S.done = false; again('book'); }, n === S.day)); }); add(k.l, row);
      add(k.l, el('h3', '', 'Время')); row = el('div', 'o');
      ['11:00', '12:30', '14:00', '15:30', '17:00', '18:30'].forEach(function (t, n) { var b = pill(t, function () { S.time = t; S.done = false; again('book'); }, t === S.time); if ((n * 2 + S.day) % 5 === 1) { b.disabled = true; b.setAttribute('aria-label', t + ', занято'); } add(row, b); }); add(k.l, row);
      var go = el('button', 'f', 'Записаться'); go.style.marginTop = '24px'; go.disabled = !S.time; if (!S.time) go.style.opacity = '.5';
      go.onclick = function () { S.done = true; again('book'); }; add(k.l, go);
      var when = name(days[S.day], { day: 'numeric', month: 'long' }) + ' в ' + (S.time || '15:30');
      var say = el('div'); say.setAttribute('aria-live', 'polite'); add(k.r, say);
      note(say, S.done ? 'Готово. Вам придёт уведомление' : 'Вам придёт уведомление', 'Новая запись: ' + when + (sv ? '\n' + sv[0] : ''));
      note(say, 'Посетителю напомнят заранее', '«' + O.n + '»: ждём вас ' + when + '. Если планы поменялись, перенесите запись по ссылке.');
      return k.b;
    },
    cart: function () {
      var k = block('cart', 'Соберите заказ', 'Посетитель отмечает блюда и отправляет заказ. Это образец, заказ никуда не уйдёт.'), sum = 0, list = [];
      D.s.forEach(function (q, n) {
        var c = S.cart[n] || 0, r = el('div', 'q'); sum += c * q[2]; if (c) list.push(q[0] + ' × ' + c);
        var m = pill('−', function () { S.cart[n] = Math.max(0, c - 1); S.sent = false; again('cart'); }), p = pill('+', function () { S.cart[n] = Math.min(20, c + 1); S.sent = false; again('cart'); });
        m.setAttribute('aria-label', 'Убрать: ' + q[0]); p.setAttribute('aria-label', 'Добавить: ' + q[0]); m.disabled = !c; if (!c) m.style.opacity = '.4';
        add(k.l, add(r, el('b', '', q[0]), el('span', '', q[1]), m, el('span', '', String(c)), p));
      });
      var go = el('button', 'f', sum ? 'Заказать на ' + rub(sum) : 'Заказать'); go.style.marginTop = '24px'; go.disabled = !list.length; if (!list.length) go.style.opacity = '.5';
      go.onclick = function () { S.sent = true; again('cart'); }; add(k.l, go);
      note(k.r, S.sent ? 'Готово. Так заказ придёт вам в мессенджер' : 'Так заказ придёт вам в мессенджер', 'Новый заказ\n' + (list.length ? list.join('\n') + (sum ? '\nИтого ' + rub(sum) : '') : 'Нажмите «+» у любого блюда')).setAttribute('aria-live', 'polite');
      return k.b;
    },
    maps: function () {
      var k = block('maps', 'Ваша карточка на картах', 'Так её увидят в Яндекс Картах и 2ГИС, когда она заполнена. Это делается на самих картах, на сайте блока не будет.');
      var m = el('div', 'm'), ps = el('div', 'ps'), i, b;
      for (i = 0; i < 3; i++) { b = el('i'); if (D.ph[i]) b.style.backgroundImage = 'url("' + D.ph[i].replace(/["\\\n]/g, encodeURIComponent) + '")'; add(ps, b); }
      add(m, ps, el('strong', '', O.n));
      if (D.r) add(m, el('p', '', 'Оценка ' + String(D.r).replace('.', ',') + (D.rn ? ', отзывов: ' + D.rn : '')));
      [D.a, D.h, D.t].forEach(function (t) { if (t) add(m, el('p', '', t)); });
      D.s.slice(0, 3).forEach(function (q) { add(m, add(el('div', 'q'), el('b', '', q[0]), el('span', '', q[1]))); });
      var f = el('p', '', 'Сайт: ' + location.host); f.style.marginTop = '12px'; add(m, f); add(k.l, m);
      add(k.r, el('h3', '', 'Что войдёт'));
      var o = el('ol'); [D.ph.length ? 'Ваши фото в хорошем порядке' : 'Ваши фото вместо пустых мест', 'Услуги с ценами', 'Проверенные часы, адрес и телефон', 'Ссылка на сайт прямо в карточке'].forEach(function (t) { add(o, el('li', '', t)); }); add(k.r, o);
      return k.b;
    },
    stat: function () {
      var k = block('stat', 'Сколько людей зашло на сайт', 'Этот экран видите только вы, на самом сайте его не будет. Цифры придуманы для примера.'), N = [18, 24, 21, 35, 42, 57, 38], b = el('div', 'b');
      ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].forEach(function (t, n) { var c = el('div'), i = el('i'); i.style.height = N[n] / 57 * 72 + '%'; i.setAttribute('aria-hidden', 'true'); add(b, add(c, el('span', '', String(N[n])), i, el('span', '', t))); });
      add(k.l, el('h3', '', 'За неделю 235 посетителей'), b); add(k.r, el('h3', '', 'Из них'));
      [['Смотрели цены', 142], ['Оставили заявку', 9]].forEach(function (q) { add(k.r, add(el('div', 'q'), el('b', '', q[0]), el('span', '', String(q[1])))); });
      return k.b;
    },
    ai: function () {
      var c = el('div', 'vwc'), z = info('ai');
      if (!S.open) { var b = el('button', 'f', 'Задать вопрос'); b.onclick = function () { S.open = true; put('ai'); focus('ai'); }; return add(c, b); }
      var s = el('section'), h = el('header'), t = el('b', '', 'ИИ-консультант'), x = pill('×', function () { S.open = false; put('ai'); d.querySelector('.vwc .f').focus({ preventScroll: true }); });
      t.tabIndex = -1; t.style.outline = 'none'; x.setAttribute('aria-label', 'Свернуть'); s.setAttribute('aria-label', 'Пример ИИ-консультанта'); add(h, t, x);
      var l = el('div', 'l'), k = el('div', 'k'), f = el('footer'); l.setAttribute('aria-live', 'polite');
      function line(q) { add(l, el('p', 'u', q[0]), el('p', '', q[1])); }
      add(l, el('p', '', 'Здравствуйте! Подскажу по ценам, часам и адресу. Что вас интересует?')); S.log.forEach(line);
      O.q.forEach(function (q) { add(k, pill(q[0], function () { S.log.push(q); if (S.log.length > 12) S.log.shift(); line(q); l.scrollTop = l.scrollHeight; hub.note('ai'); })); });
      add(f, el('p', '', 'Пример с готовыми ответами, ' + z.p + '. Настоящий понимает любые вопросы.'), tools('ai'));
      setTimeout(function () { l.scrollTop = l.scrollHeight; }, 0);
      return add(c, add(s, h, l, k, f));
    },
  };
  /* кнопка чата не должна закрывать корзину, нижнюю полосу и кнопки «Хочу такой сайт» */
  function lift(c) {
    if (S.open) return; var phone = innerWidth < 761, y = phone ? 12 : 16;
    if (phone && d.body.classList.contains('has-mbar')) y = 92;
    if (d.querySelector('.cart-fab')) y += 76; if (phone && d.querySelector('.vw:not(.in)')) y += 64;
    c.style.bottom = y + 'px';
  }
  function put(id) {
    var old = d.querySelector('[data-vw="' + id + '"]'), e = V[id](); e.setAttribute('data-vw', id);
    if (id === 'ai') { lift(e); if (old) old.replaceWith(e); else d.body.appendChild(e); return; }
    if (old) return old.replaceWith(e);
    var m = d.querySelector('main'), at = m && [].filter.call(m.children, function (x) { return id === 'cart' ? x.id === 'services' : /^(booking|contacts)$/.test(x.id); })[0];
    if (at && id === 'cart') at.after(e); else if (at) at.before(e); else (m || d.body).appendChild(e);
  }
  function focus(id) {
    var e = d.querySelector('[data-vw="' + id + '"]'); if (!e) return;
    if (id !== 'ai') e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    var h = e.querySelector('h2,header b'); if (h) h.focus({ preventScroll: true });
  }
  function hide(id) { delete on[id]; var e = d.querySelector('[data-vw="' + id + '"]'); if (e) e.remove(); }
  addEventListener('resize', function () { var c = d.querySelector('.vwc'); if (c) lift(c); });
  return {
    show: function (id) { if (!V[id]) return; if (id === 'ai') S.open = true; on[id] = 1; put(id); focus(id); hub.note('ex' + id); },
    hide: hide,
    /* сменили вид сайта: разметка новая, образцы ставим заново */
    draw: function () { for (var id in on) put(id); },
  };
}
