// Кнопки для владельца на опубликованном демо: «Хочу такой сайт» (цена, срок, заявка) и
// «Что ещё можно добавить» (3–4 дополнения под нишу, консультанта можно попробовать).
// Вставляются при публикации рядом с маячком (withBeacon), в сам шаблон сайта не входят.
// Данные владельца не спрашиваем: заведение и так известно, выбирает он только «написать» или «позвонить».
import { pricelistOf } from './pricelist.js';
import { normalizeConfig, fmtPrice } from './sitegen/defaults.js';
import { TPL } from './sitegen/templates.js';
import { editorData, editorSource } from './edit.js';

const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const rub = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0₽';
const plural = (n, a, b, c) => {
  const m = n % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c;
};

// Дополнения берём из прайса пользователя: чего в прайсе нет, то и не предлагаем.
const FOOD = ['cafe', 'bakery'];
const EXTRAS = [
  { id: 'ai', from: 'extras', re: /нейросет|консультант|чат-?бот/i, name: 'ИИ-консультант', text: 'Отвечает посетителям сайта круглосуточно: цены, адрес, часы, запись.' },
  { id: 'cart', from: 'services', re: /корзин|каталог|меню/i, name: 'Заказ и доставка', text: 'Посетитель собирает корзину, заказ приходит вам в мессенджер.', kinds: FOOD },
  { id: 'book', from: 'extras', re: /yclients|dikidi|онлайн-запись/i, name: 'Онлайн-запись с напоминаниями', text: 'Кнопки сайта ведут в YCLIENTS или DIKIDI: свободное время видно сразу, а сервис сам напоминает о визите.', not: FOOD },
  { id: 'maps', from: 'extras', re: /карт/i, name: 'Оформление карточек на картах', text: 'Фото, услуги, цены и ссылка на сайт в Яндекс Картах и 2ГИС.' },
  { id: 'stat', from: 'extras', re: /метрик|статистик/i, name: 'Счётчик посетителей', text: 'Видно, сколько людей зашло на сайт и сколько из них оставили заявку.' },
];
export const EXTRA_NAMES = Object.fromEntries(EXTRAS.map((x) => [x.id, x.name]));

/** Вопросы и ответы для пробы консультанта: только то, что уже написано на самом демо. */
function sampleChat(c) {
  const out = [];
  const priced = c.services.filter((x) => x.name && x.price != null && x.price !== '').slice(0, 3);
  if (priced.length) out.push(['Сколько стоит?', priced.map((x) => `${cut(x.name, 60)}: ${fmtPrice(x.price)}`).join('\n') + '\nПодсказать ещё что-нибудь из прайса?']);
  const hours = c.hours.filter((h) => h.t).map((h) => [h.d, h.t].filter(Boolean).join(' ')).join(', ');
  if (hours) out.push(['Когда вы работаете?', cut(hours, 200) + '.']);
  if (c.address) out.push(['Как вас найти?', cut([c.city, c.address].filter(Boolean).join(', '), 200) + '. Карта есть внизу сайта.']);
  out.push(FOOD.includes(c.kind) ? ['Можно сделать заказ?', 'Да. Напишите, что хотите и к какому времени, передам в заведение.'] : ['Можно записаться?', 'Да. Напишите имя, услугу и удобное время, передам администратору.']);
  return out;
}

/** Ссылки на вас из «Как с вами связаться»: ник Telegram, ссылка или телефон. */
function contactLinks(raw) {
  const s = String(raw || ''), out = [];
  const tg = s.match(/(?:^|[\s,;])@([a-z]\w{3,31})/i) || s.match(/t\.me\/([a-z]\w{3,31})/i);
  if (tg) out.push(['Telegram', 'https://t.me/' + tg[1]]);
  const ph = (s.match(/\+?[78][\d\s()-]{9,16}\d/) || [''])[0].replace(/\D/g, '').replace(/^8/, '7');
  if (ph.length === 11) out.push(['Позвонить', 'tel:+' + ph]);
  return out;
}

/** Что показать владельцу. null: кнопки не нужны (выключены или сайт уже продан). */
export function wantOffer(lead, s = {}, config = lead?.demo?.config) {
  if (s.wantButton === false || !config || lead.status === 'deal') return null;
  const c = normalizeConfig(config), pl = pricelistOf(s);
  // цена такая же, как в сообщениях, звонке и договоре; если на демо уже стоит корзина, берём её строку прайса
  const cartRow = pl.services.find((r) => EXTRAS[1].re.test(r.name) && r.price);
  const hasCart = !!TPL[c.theme.layout]?.cart;
  const own = Number(lead.deal?.price) || 0;
  const price = own || (hasCart && cartRow ? cartRow.price : Number(s.priceFrom) || pl.services[0]?.price || 0);
  const days = Number(lead.deal?.days || s.devDays) || 7;
  const pre = Number(lead.deal?.prepay ?? s.prepayPercent) || 0;
  const list = ['Ваши фото, цены и тексты', hasCart ? 'Меню и заказ, который приходит вам в мессенджер' : 'Заявки с сайта приходят вам в мессенджер'];
  if (pl.editsFree) list.push(`${pl.editsFree} ${plural(pl.editsFree, 'круг', 'круга', 'кругов')} правок без доплаты`);
  if (pre > 0) list.push(pre >= 100 ? 'Оплата до начала работы, по договору' : `Предоплата ${pre}%, остальное после сдачи, по договору`);
  const extras = [];
  for (const x of EXTRAS) {
    if ((x.kinds && !x.kinds.includes(c.kind)) || x.not?.includes(c.kind) || (x.id === 'cart' && hasCart)) continue;
    const r = pl[x.from].find((y) => x.re.test(y.name) && y.price);
    // корзина в прайсе это целый сайт, поэтому доплата равна разнице
    const p = r && (x.id === 'cart' ? r.price - price : r.price);
    if (r && p > 0) extras.push({ id: x.id, n: x.name, t: x.text, p: 'от ' + rub(p) });
  }
  return {
    n: cut(c.name, 80), p: price ? (own ? '' : 'от ') + rub(price) : '', d: `до ${days} рабочих ${plural(days, 'дня', 'дней', 'дней')}`,
    l: list, x: extras.slice(0, 4), q: extras.some((x) => x.id === 'ai') ? sampleChat(c) : [], me: cut(s.senderName, 40), c: contactLinks(s.senderContact),
    e: editorData(config),
  };
}

// Цвета и шрифты берём из переменных самого сайта, поэтому кнопка подходит к любому стилю.
const CSS = `.vw{position:fixed;left:16px;bottom:16px;z-index:47;display:flex;gap:4px;align-items:center;padding:5px;border-radius:12px;background:var(--ink,#191816);color:var(--bg,#fff);font:500 15px/1.2 var(--fb,system-ui),sans-serif;border:1px solid color-mix(in srgb,var(--bg,#fff) 24%,transparent)}
.vw button{appearance:none;border:0;background:none;color:inherit;font:inherit;cursor:pointer;min-height:44px;padding:0 14px;border-radius:8px;white-space:nowrap}
.vw .vw-a{background:var(--bg,#fff);color:var(--ink,#191816);font-weight:600}
.vw button:hover{text-decoration:underline;text-underline-offset:4px}
.vw button:focus-visible,.vwd button:focus-visible,.vwd a:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.vw.in{position:static;padding:0;border:0;background:none;color:inherit;display:inline-flex}
.vw.in .vw-a{background:#fff;color:#0e0e0f}
.vw.in button{min-height:40px;padding:0 12px;font-size:14px}
.vw-s,.ve-s{display:none}@media(max-width:440px){.vw,.vw.in{gap:2px}.vw button,.vw.in button{padding:0 8px;font-size:14px}.vw.in .vw-a{padding:0 10px}}@media(max-width:379px){.ve-l{display:none}.ve-s{display:inline}}@media(max-width:349px){.vw button,.vw.in button,.vw.in .vw-a{padding:0 6px;font-size:13px}}@media(max-width:1600px){.vw.in .vw-l{display:none}.vw.in .vw-s{display:inline}}
.vwd{margin:auto;width:min(480px,calc(100% - 24px));max-height:min(88dvh,760px);overflow:auto;padding:26px;border:1px solid color-mix(in srgb,var(--ink,#191816) 22%,transparent);border-radius:14px;background:var(--bg,#fff);color:var(--ink,#191816);font:400 16px/1.5 var(--fb,system-ui),sans-serif}
.vwd::backdrop{background:rgba(10,10,10,.6)}
.vwd *{box-sizing:border-box;margin:0;padding:0}
.vwd [hidden]{display:none!important}
.vwd h3{font:700 23px/1.2 var(--fb,system-ui),sans-serif;letter-spacing:0;text-transform:none;padding-right:44px;overflow-wrap:anywhere}
.vwd .vx{position:absolute;right:12px;top:12px;width:44px;height:44px;border:0;background:none;color:inherit;font-size:26px;line-height:1;cursor:pointer}
.vwd .vp{display:flex;flex-wrap:wrap;gap:12px 32px;margin:18px 0;padding:16px 0;border:solid color-mix(in srgb,var(--ink,#191816) 18%,transparent);border-width:1px 0}
.vwd .vp b{display:block;font-size:24px;line-height:1.2;font-weight:700}
.vwd small,.vwd .vm{font-size:14px;opacity:.78}
.vwd ul{list-style:none;display:grid;gap:6px;margin-bottom:20px}
.vwd ul li{padding-left:18px;position:relative}
.vwd ul li::before{content:"";position:absolute;left:0;top:.72em;width:8px;height:1.5px;background:currentColor}
.vwd .vr{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.vwd .vb{min-height:50px;padding:8px 14px;border-radius:9px;border:1.5px solid currentColor;background:none;color:inherit;font:600 16px/1.2 var(--fb,system-ui),sans-serif;cursor:pointer;display:grid;place-items:center;text-align:center;text-decoration:none}
.vwd .vb.f{background:var(--ink,#191816);border-color:var(--ink,#191816);color:var(--bg,#fff)}
.vwd .vb:disabled{opacity:.5;cursor:default}
.vwd .vl{border:0;background:none;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:4px;cursor:pointer;min-height:44px}
.vwd .ve{padding:14px 0;border-top:1px solid color-mix(in srgb,var(--ink,#191816) 18%,transparent)}
.vwd .ve label{display:grid;grid-template-columns:22px 1fr auto;gap:2px 10px;cursor:pointer;align-items:baseline}
.vwd .ve input{width:20px;height:20px;accent-color:var(--ink,#191816);align-self:start;margin-top:2px}
.vwd .ve b{font-weight:600}.vwd .ve i{font-style:normal;white-space:nowrap}
.vwd .ve small{grid-column:2/-1}
.vwd .vt{margin:4px 0 0 32px}
.vwd .vc{margin:6px 0 0 32px;padding:14px;border-radius:10px;background:color-mix(in srgb,var(--ink,#191816) 7%,transparent)}
.vwd .vc p{white-space:pre-line;margin-top:8px;overflow-wrap:anywhere}
.vwd .vc .u{font-weight:600}
.vwd .vq{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.vwd .vq button{min-height:40px;padding:0 12px;border:1px solid currentColor;border-radius:8px;background:none;color:inherit;font:inherit;font-size:14px;cursor:pointer}
@media(max-width:760px){.vw-l{display:none}.vw-s{display:inline}.vw{left:12px;bottom:12px}.has-mbar .vw:not(.in),.vw.up:not(.in){bottom:92px}.vwd{padding:22px 18px}.vwd .vt,.vwd .vc{margin-left:0}}
@media(max-width:400px){.vw button{padding:0 10px;font-size:14px}}`;

// Выполняется на странице демо. Параметры: O данные, hub общий объект маячка { ask, send, note, owner, live }.
function panel(O, hub, editor) {
  var d = document, dlg, sent = false, ed = null;
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  var picked = {};
  function names() { return O.x.filter(function (x) { return picked[x.id]; }); }
  function build() {
    dlg = el('dialog', 'vwd');
    var x = el('button', 'vx', '×'); x.setAttribute('aria-label', 'Закрыть'); x.onclick = function () { dlg.close(); };
    var A = el('div'), M = el('div'), Z = el('div');
    // цена и срок
    add(A, el('h3', '', 'Такой сайт для «' + O.n + '»'));
    var p = el('div', 'vp');
    if (O.p) { var a = el('div'); add(a, el('b', '', O.p), el('small', '', 'цена')); add(p, a); }
    var b = el('div'); add(b, el('b', '', O.d), el('small', '', 'после того, как пришлёте фото и цены')); add(p, b);
    var ul = el('ul'); O.l.forEach(function (t) { add(ul, el('li', '', t)); });
    var mine = el('p', 'vm'); mine.style.marginBottom = '12px'; mine.hidden = true;
    var plus = el('p', 'vm'); plus.style.marginBottom = '12px';
    var err = el('p', 'vm'); err.setAttribute('role', 'alert'); err.hidden = true;
    var row = el('div', 'vr'), w = el('button', 'vb f', 'Напишите мне'), c = el('button', 'vb', 'Позвоните мне');
    [[w, 'msg'], [c, 'call']].forEach(function (y) {
      y[0].onclick = function () {
        if (hub.owner) { err.hidden = false; err.textContent = typeof hub.owner === 'string' ? hub.owner : 'Это ваш собственный просмотр, заявка не отправлена. У клиента кнопка сработает.'; return; }
        w.disabled = c.disabled = true; err.hidden = true;
        hub.ask({ t: 'want', ch: y[1], x: names().map(function (z) { return z.id; }), y: d.documentElement.dataset.styleName || '' }).then(function (ok) {
          w.disabled = c.disabled = false;
          if (!ok) { err.hidden = false; err.textContent = 'Заявка не отправилась. Проверьте интернет и нажмите ещё раз' + (O.c.length ? ' или свяжитесь напрямую.' : '.'); links(err); return; }
          sent = true; done(y[1]);
        });
      };
      add(row, y[0]);
    });
    function links(after) { if (!O.c.length || A.querySelector('.vk')) return; var r = el('div', 'vr vk'); O.c.forEach(function (z) { var k = el('a', 'vb', z[0]); k.href = z[1]; k.target = '_blank'; k.rel = 'noopener'; add(r, k); }); after.after(r); }
    var toM = O.x.length ? el('button', 'vl', 'Что ещё можно добавить') : null;
    if (toM) toM.onclick = function () { show('m'); };
    add(A, p, ul, mine, plus, el('p', '', 'Как с вами связаться?'), row, err, toM);
    // дополнения
    add(M, el('h3', '', 'Что ещё можно добавить'));
    var hint = el('p', 'vm', 'Цены отдельно от сайта. Отметьте нужное, это ни к чему не обязывает.'); hint.style.margin = '8px 0 16px'; add(M, hint);
    O.x.forEach(function (z) {
      var box = el('div', 've'), l = el('label'), i = el('input'); i.type = 'checkbox';
      i.onchange = function () { picked[z.id] = i.checked; };
      add(l, i, el('b', '', z.n), el('i', '', z.p), el('small', '', z.t)); add(box, l);
      if (z.id === 'ai' && O.q.length) {
        var t = el('button', 'vl vt', 'Попробовать'), chat = el('div', 'vc'), log = el('div'), qs = el('div', 'vq');
        chat.hidden = true; log.setAttribute('aria-live', 'polite');
        O.q.forEach(function (q) { var k = el('button', '', q[0]); k.onclick = function () { log.textContent = ''; add(log, el('p', 'u', q[0]), el('p', '', q[1])); hub.note('ai'); }; add(qs, k); });
        add(chat, el('small', '', 'Проба с готовыми ответами. Настоящий консультант понимает любые вопросы, его обучают на ваших данных.'), log, qs);
        t.onclick = function () { chat.hidden = false; t.hidden = true; qs.firstChild.focus(); };
        add(box, t, chat);
      }
      add(M, box);
    });
    var go = el('button', 'vb f', 'Дальше: цена сайта и заявка'); go.style.cssText = 'width:100%;margin-top:10px'; go.onclick = function () { show('a'); }; add(M, go);
    function done(ch) {
      Z.textContent = '';
      add(Z, el('h3', '', 'Заявка отправлена'));
      var t = el('p', '', (O.me ? O.me + ' получит её' : 'Её получит разработчик сайта') + ' и ' + (ch === 'call' ? 'позвонит' : 'напишет') + ' по контактам заведения.'); t.style.margin = '12px 0'; add(Z, t);
      if (O.c.length) { add(Z, el('p', 'vm', 'Не хочется ждать? Свяжитесь сами:')); var r = el('div', 'vr'); O.c.forEach(function (z) { var k = el('a', 'vb', z[0]); k.href = z[1]; k.target = '_blank'; k.rel = 'noopener'; add(r, k); }); add(Z, r); }
      show('z');
    }
    dlg.go = show;
    function show(v) {
      A.hidden = v !== 'a'; M.hidden = v !== 'm'; Z.hidden = v !== 'z';
      var n = names(); plus.hidden = !n.length; plus.textContent = 'Дополнительно: ' + n.map(function (z) { return z.n + ', ' + z.p; }).join('; ');
      mine.hidden = !(ed && ed.count()); mine.textContent = 'Ваши правки на сайте сохранены, автор увидит их вместе с заявкой.';
      dlg.scrollTop = 0; if (v !== 'z') hub.note(v === 'm' ? 'more' : 'price');
    }
    add(dlg, A, M, Z, x);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.setAttribute('aria-label', 'Заказать сайт');
    d.body.appendChild(dlg);
  }
  function open(v) { if (!dlg) build(); if (!d.body.contains(dlg)) d.body.appendChild(dlg); dlg.go(sent && v === 'a' ? 'z' : v); if (!dlg.open) dlg.showModal(); }
  function mount() {
    if (d.querySelector('.vw')) return;
    var slot = d.querySelector('[data-dbar-slot]'), box = el('div', 'vw' + (slot ? ' in' : ''));
    var a = el('button', 'vw-a', 'Хочу такой сайт'); a.onclick = function () { open('a'); }; add(box, a);
    if (O.x.length) { var m = el('button'), full = el('span', 'vw-l', 'Что ещё можно добавить'), short = el('span', 'vw-s', 'Что добавить'); m.setAttribute('aria-label', 'Что ещё можно добавить'); add(m, full, short); m.onclick = function () { open('m'); }; add(box, m); }
    if (ed) { var e = el('button', 've-b'), long = el('span', 've-l', 'Редактировать'), sh = el('span', 've-s', 'Изменить'); e.setAttribute('aria-label', 'Редактировать сайт'); e.setAttribute('aria-pressed', 'false'); add(e, long, sh); e.onclick = function () { ed.toggle(); }; add(box, e); }
    add(slot || d.body, box);
  }
  hub.live().then(function (on) {
    if (!on) return;
    var st = el('style'); st.textContent = O.css; d.head.appendChild(st);
    try { if (O.e) ed = editor(O.e, hub, location.host + location.pathname, function () { open('a'); }); } catch (x) {}
    mount(); d.addEventListener('demo:style', function () { setTimeout(mount, 0); });
  });
}

/** Скрипт кнопок. Ставится после маячка: через него отправляется заявка. */
export function wantScript(offer) {
  if (!offer) return '';
  const data = JSON.stringify({ ...offer, css: CSS }).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  return `<script>(function(){try{if(window.__vh)(${panel.toString()})(${data},window.__vh,${editorSource()})}catch(e){}})();</script>`;
}

/** Те же кнопки, когда демо открывают из самой программы: видно всё, но заявка никуда не уходит. */
export function withWantPreview(html, offer, hasHub) {
  if (!offer) return html;
  const note = hasHub
    ? 'Это предпросмотр в программе, заявка не отправлена. На опубликованном демо кнопка сработает.'
    : 'Это предпросмотр в программе. У клиента кнопка появится, когда вы подключите сборщик заявок: Настройки, «Telegram и заявки».';
  const tag = `<script>window.__vh={owner:${JSON.stringify(note)},note:function(){},ask:function(){return Promise.resolve(false)},live:function(){return Promise.resolve(true)}}</script>` + wantScript(offer);
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => tag + '</body>');
}
