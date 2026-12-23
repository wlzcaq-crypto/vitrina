// «Показ»: опубликованное демо само проводит владельца по себе секунд за двадцать, в конце «Хочу такой сайт».
// Условие пользователя: всё время видна заметная кнопка «Остановить», чтобы человек мог сам полистать сайт.
// Только для демо: скрипт вставляется вместе с кнопками из lib/want.js, в сам шаблон и в настоящий сайт не входит.
//
// Правила:
//   показываем лишь то, что на этом сайте есть; услуги для примера так и называем примером
//   человек сам листает, нажимает или меняет вид: показ сразу уступает и предлагает продолжить
//   сам начинается один раз на устройство; ?tour запускает ещё раз, ?clean и ?still (снимки, видео) не запускают
//   у кого в системе выключена анимация, тому показ только предлагаем
const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const FOOD = ['cafe', 'bakery'];
const VISIT = ['barber', 'nails', 'beauty', 'fitness', 'yoga', 'auto', 'pets', 'photo', 'sauna'];

/** Слова для показа. c: нормализованная конфигурация, cart: на сайте собирают заказ. Есть ли сам блок, решает страница. */
export function tourData(c, cart = false) {
  const food = FOOD.includes(c.kind), m = c.meta || {};
  const maps = c.sourceLabel && c.sourceLabel !== 'картах' ? c.sourceLabel : 'картах';
  const say = {
    top: `Это демо сайта для «${cut(c.name, 60)}».`,
    // прайс с карт настоящий; иначе на демо стоит пример для ниши, и выдавать его за услуги заведения нельзя
    services: m.goodsFromMaps
      ? `${food ? 'Меню' : 'Услуги'} и цены мы взяли из вашей карточки на ${maps}.`
      : `Здесь будут ваши ${food ? 'блюда' : 'услуги'} и цены. Сейчас стоят примеры.`,
    booking: cart && c.kind === 'cafe' ? 'Так забронируют стол: гость выбирает день и время и может сразу добавить блюда.'
      : cart ? 'Так у вас закажут: гость выбирает, что взять и когда, и отправляет заказ вам.'
      : VISIT.includes(c.kind) ? 'Так к вам запишутся: клиент выбирает день и время и отправляет заявку вам.'
        : 'Так вам оставят заявку: клиент выбирает день и время и отправляет её вам.',
    // кнопок мессенджеров в форме нет, остаётся звонок
    call: 'Клиент выбирает день и время и сразу звонит вам.',
  };
  if (Number(c.rating) > 0) {
    say.rating = `Ваша оценка на ${maps}: ${String(c.rating).replace('.', ',')}. Её видно прямо на сайте.`;
    if (c.quotes?.length) say.quotes = 'Это настоящие отзывы о вас с карт. Их прочитают прямо на сайте.';
  }
  if (m.photosFromMaps) say.gallery = 'Ваши фотографии с карт. Их легко заменить на другие.';
  if (c.address) say.contacts = c.point ? 'Адрес и карта рядом: вас легко найти.' : 'Адрес на виду: вас легко найти.';
  return say;
}

// Цвета те же, что у полосы «Выберите вид»: это рамка вокруг сайта, а не его часть.
export const TOUR_CSS = `.vto{position:fixed;z-index:61;left:50%;bottom:16px;translate:-50% 0;width:min(720px,calc(100% - 32px));display:flex;align-items:center;gap:20px;padding:14px 14px 14px 20px;border-radius:12px;border:1px solid #4A4A4D;background:#0E0E0F;color:#fff;font:400 17px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;opacity:0;transition:opacity .25s}
.vto.on{opacity:1}
.vto[hidden]{display:none}
.vto *{box-sizing:border-box;margin:0;padding:0}
.vto-c{flex:1;min-width:0;display:grid;gap:10px}
.vto-c p{overflow-wrap:anywhere}
.vto-c p b{display:block;font-weight:600;font-size:19px}
.vto-b{display:flex;gap:4px}
.vto-b i{flex:1;height:3px;border-radius:2px;background:#4A4A4D;overflow:hidden}
.vto-b i::before{content:"";display:block;height:100%;width:calc(var(--k,0)*100%);background:#fff}
.vto-r{display:flex;flex-wrap:wrap;gap:10px;flex:none}
.vto button{appearance:none;min-height:48px;padding:0 22px;border-radius:8px;border:1px solid #8A8A8E;background:none;color:#fff;font:600 17px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;white-space:nowrap}
.vto button.f{background:#fff;border-color:#fff;color:#0E0E0F}
.vto button:hover{text-decoration:underline;text-underline-offset:4px}
.vto button:focus-visible{outline:2px solid #fff;outline-offset:3px}
.vto.mini{width:max-content;max-width:calc(100% - 32px);padding:8px 8px 8px 18px;font-size:15px}
.vto.mini button{min-height:44px;padding:0 16px;font-size:15px}
.vto-p{position:fixed;z-index:59;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(14,14,15,.1);border:3px solid #fff;outline:2px solid #0E0E0F;pointer-events:none;opacity:0;transition:opacity .25s}
.vto-p.on{opacity:1}
.vto-p.tap{animation:vto-tap .5s}
@keyframes vto-tap{40%{scale:.72;background:rgba(14,14,15,.6)}}
.vto-on .mbar,.vto-on .cart-fab{visibility:hidden}
@media(max-width:640px){.vto:not(.mini){flex-direction:column;align-items:stretch;gap:12px;padding:14px;bottom:12px;width:calc(100% - 24px);font-size:16px}.vto-r button{flex:1 1 auto;padding:0 8px;font-size:16px}}
@media(max-width:379px){.vto .vto-r button{font-size:15px}}
@media print{.vto,.vto-p{display:none}}`;

// Выполняется на странице демо. Параметры: O данные кнопок (O.t слова из tourData), hub канал маячка, want открывает «Хочу такой сайт».
export function tour(O, hub, want) {
  var d = document, root = d.documentElement, say = O.t, q = location.search;
  var KEY = 'vTour:' + location.host + location.pathname, EV = ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'keydown'];
  var box, dot, steps = [], cur = 0, raf = 0, state = '', touched = false, bye = 0;
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }
  function calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function shown(e) { return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }
  function first(sec, list) { for (var i = 0; i < list.length; i++) { var a = sec.querySelectorAll(list[i]); for (var j = 0; j < a.length; j++) if (shown(a[j])) return a[j]; } return null; }

  // ── что показывать: только блоки, которые есть на странице ──
  function plan() {
    var out = [], id = function (x) { return d.querySelector('main section#' + x); };
    var top = d.querySelector('main>section'), s;
    function push(sec, text, at, sel) { if (shown(sec) && text) out.push({ sec: sec, text: text, at: at || sec, stops: (sel || []).map(function (l) { return first(sec, l); }).filter(Boolean) }); }
    if ((s = id('services'))) push(s, say.services, s, [['.price', 'li', 'button']]);
    if ((s = id('booking'))) push(s, s.querySelector('[data-send]') ? say.booking : say.call, s.querySelector('form') || s, [['[data-day]:not(:disabled)', '[data-day]'], ['[data-time]:not(:disabled)', '[data-time]'], ['[data-send]', 'a[href^="tel:"]']]);
    if ((s = id('rating'))) { var r = s.querySelector('.rv'); push(s, (r && say.quotes) || say.rating, s, [r && say.quotes ? ['.rv blockquote'] : ['.ra-n', '.rt-num']]); }
    if (out.length < 3 && (s = id('gallery'))) push(s, say.gallery, s, []);
    if ((s = id('contacts'))) push(s, say.contacts, innerWidth < 761 ? s.querySelector('.ct-map') || s : s, [['.map-pin', '.map-link', '.big']]);
    out.sort(function (a, b) { return a.sec.compareDocumentPosition(b.sec) & 4 ? -1 : 1; });
    out.forEach(function (x) { x.ms = x.stops.length > 1 ? 5600 : 4200; });
    if (!out.length || !top) return [];
    out.unshift({ sec: top, text: '', at: null, stops: [], ms: 3400 });
    var all = out.reduce(function (n, x) { return n + x.ms; }, 0);
    out[0].text = say.top + ' Покажу его за ' + Math.round(all / 1000 / 5) * 5 + ' секунд.';
    return out;
  }

  // ── панель ──
  function rise() {
    // без полосы видов кнопки «Хочу такой сайт» стоят внизу слева, а на телефоне внизу бывает и кнопка записи: встаём над ними
    var up = 0;
    [].forEach.call(d.querySelectorAll('.vw:not(.in),.mbar.show,.cart-fab:not([hidden]),.vwc:not([hidden])'), function (e) { var r = e.getBoundingClientRect(); if (shown(e) && r.top < innerHeight && r.bottom > innerHeight * .5) up = Math.max(up, innerHeight - r.top); });
    box.style.bottom = up ? up + 10 + 'px' : '';
  }
  function draw(text, bold, btns, mini) {
    if (!box) { box = el('section', 'vto'); box.setAttribute('aria-label', 'Показ сайта'); }
    clearTimeout(bye);
    box.textContent = ''; box.className = 'vto' + (mini ? ' mini' : '') + (box.classList.contains('on') ? ' on' : '');
    var c = el('div', 'vto-c'), p = el('p'), r = el('div', 'vto-r');
    p.setAttribute('aria-live', 'polite');
    if (bold) p.appendChild(el('b', '', bold));
    p.appendChild(d.createTextNode(text)); c.appendChild(p); box.p = p;
    btns.forEach(function (b) { var k = el('button', b[2] ? 'f' : '', b[0]); k.onclick = b[1]; r.appendChild(k); });
    box.appendChild(c); box.appendChild(r);
    if (!box.isConnected) d.body.appendChild(box);
    rise(); requestAnimationFrame(function () { box.classList.add('on'); });
    return c;
  }
  function hide() { clearTimeout(bye); state = ''; if (box) { box.classList.remove('on'); box.remove(); } }
  function halt() {
    cancelAnimationFrame(raf); raf = 0; root.classList.remove('vto-on'); hub.tour = false;
    if (dot) { dot.remove(); dot = null; }
  }
  function seen() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  /** Маленькая плашка: начать или продолжить. Через несколько секунд уходит сама. */
  function offer(text, btn, from) {
    state = 'offer'; draw(text, '', [[btn, function () { run(from); }, 1]], true);
    bye = setTimeout(hide, 9000);
  }
  function stop() { halt(); seen(); hide(); }
  function yieldTo() { halt(); seen(); offer('Показ остановлен', 'Продолжить', cur); }
  function finish() {
    halt(); seen(); hub.note('tour'); state = 'end';
    draw('Поставим ваши тексты, фото и цены.', 'Такой сайт может быть вашим', [['Хочу такой сайт', function () { hide(); want(); }, 1], ['Полистать самому', hide]]);
  }

  // ── движение ──
  function pad() { return parseFloat(getComputedStyle(root).scrollPaddingTop) || 0; }
  /** Куда прокрутить, чтобы блок встал под шапкой, а место, на которое показываем, не ушло под панель. */
  function goal(at, stop) {
    if (!at) return 0;
    var low = box.getBoundingClientRect().top - 40, y = scrollY + at.getBoundingClientRect().top - pad();
    if (stop) { var r = stop.getBoundingClientRect(), b = scrollY + Math.min(r.bottom, r.top + 120); if (b - y > low) y = b - low; }
    return Math.max(0, Math.min(y, root.scrollHeight - innerHeight));
  }
  function to(y) { scrollTo({ top: y, behavior: 'instant' }); }
  function run(from) {
    halt(); steps = plan(); if (!steps.length) return hide();
    cur = Math.min(from || 0, steps.length - 1);
    state = 'run'; root.classList.add('vto-on'); hub.tour = true;
    var bar = draw('', '', [['Остановить', stop, 1]]), line = el('div', 'vto-b'), marks = steps.map(function () { var i = el('i'); line.appendChild(i); return i; });
    line.setAttribute('aria-hidden', 'true'); bar.appendChild(line);
    dot = el('div', 'vto-p'); dot.setAttribute('aria-hidden', 'true'); d.body.appendChild(dot);
    var t = 0, last = 0, leg = -1, y0 = 0, px = innerWidth / 2, py = innerHeight * .6, sx = px, sy = py, tapped = false, still = calm(), GO = still ? 1 : 900;
    function begin() { t = 0; leg = -1; box.p.textContent = steps[cur].text; dot.classList.remove('on'); marks.forEach(function (m, i) { m.style.setProperty('--k', i < cur ? 1 : 0); }); rise(); }
    function frame(now) {
      // вкладка была скрыта: время показа не идёт
      t += last ? Math.min(100, now - last) : 0; last = now;
      var s = steps[cur];
      // сайт перерисовали (сменили вид): дальше вести не по чему
      if (!s.sec.isConnected || d.querySelector('dialog[open]')) return yieldTo();
      if (t >= s.ms) { if (++cur >= steps.length) return finish(); begin(); s = steps[cur]; }
      marks[cur].style.setProperty('--k', (t / s.ms).toFixed(3));
      var n = Math.max(1, s.stops.length), each = s.ms / n, k = Math.min(n - 1, Math.floor(t / each)), in1 = t - k * each;
      var st = s.stops[k];
      if (k !== leg) { leg = k; y0 = scrollY; sx = px; sy = py; tapped = false; dot.classList.remove('tap'); }
      if (in1 <= GO || k !== leg) {
        var g = Math.min(1, in1 / GO), e = g < .5 ? 4 * g * g * g : 1 - Math.pow(-2 * g + 2, 3) / 2, y = goal(k ? null : s.at, st);
        if (k) { var r0 = st.getBoundingClientRect(), low = box.getBoundingClientRect().top - 40, over = r0.bottom - low, un = r0.top - pad() - 8; y = scrollY + (over > 0 ? over : un < 0 ? un : 0); y = Math.max(0, Math.min(y, root.scrollHeight - innerHeight)); }
        to(still || g === 1 ? y : y0 + (y - y0) * e);
      }
      if (st && shown(st)) {
        var r = st.getBoundingClientRect(), tx = r.left + Math.min(r.width / 2, 160), ty = r.top + Math.min(r.height / 2, 40), m = still ? 1 : Math.min(1, in1 / (GO + 150));
        m = 1 - Math.pow(1 - m, 3); px = sx + (tx - sx) * m; py = sy + (ty - sy) * m;
        dot.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
        dot.classList.toggle('on', px > 0 && px < innerWidth && py > 0 && py < box.getBoundingClientRect().top - 24);
        if (!tapped && in1 > GO + 200) { tapped = true; if (!still) dot.classList.add('tap'); }
      } else dot.classList.remove('on');
      raf = requestAnimationFrame(frame);
    }
    begin(); raf = requestAnimationFrame(frame);
  }

  // ── человек сам взялся за сайт: уступаем ──
  function human(e) {
    if (!e.isTrusted) return;
    if (box && box.contains(e.target)) return;
    if (e.type === 'keydown' && /^(Tab|Shift|Control|Alt|Meta)$/.test(e.key)) return;
    touched = true;
    if (state === 'run') { if (e.key === 'Escape') stop(); else yieldTo(); }
    else if (state === 'end') hide();
  }
  EV.forEach(function (x) { addEventListener(x, human, { passive: true, capture: true }); });
  addEventListener('resize', function () { if (box && box.isConnected) rise(); });

  return {
    /** Вызывается, когда кнопки уже на месте. */
    start: function () {
      if (/[?&](clean|still)\b/.test(q)) return;
      var force = /[?&]tour\b/.test(q);
      if (!force) {
        if (navigator.webdriver || location.hash.length > 1) return;
        try { if (localStorage.getItem(KEY)) return; } catch (e) {}
      }
      setTimeout(function () {
        if (state || d.querySelector('dialog[open],.ved-on') || !plan().length) return;
        if (!force && (touched || calm() || scrollY > 200)) offer('Показать сайт по шагам?', 'Показать', 0);
        else run(0);
      }, 1400);
    },
  };
}
