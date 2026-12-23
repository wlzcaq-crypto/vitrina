// Запись прямо на сайте: календарь со свободными и занятыми днями, время, отправка заявки без перехода в мессенджер.
// Демо: занятость показана для примера, заявка уходит автору сайта через маячок (lib/beacon.js), заведению ничего не шлём.
// Настоящий сайт (c.live, собирается в lib/hosting.js): занятость и отправка через zayavka.php рядом со страницей.
import { esc } from './html.js';

const comma = (n) => String(n).replace('.', ',');
const plural = (n, a, b, c) => { const m = n % 100, d = m % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };

/** Оценка мастера: только по настоящим отзывам, где его назвали. Меньше трёх отзывов среднюю не считаем. */
export function masterMark(m) {
  const n = Number(m?.said) || 0, s = Number(m?.stars) || 0;
  return !n ? [] : [n >= 3 && s ? `${comma(s.toFixed(1))} из 5` : '', `${n} ${plural(n, 'отзыв', 'отзыва', 'отзывов')}`];
}
export const markHtml = (m) => masterMark(m).map((t, i) => (t ? `<small class="${i ? 'ms-s' : 'ms-k'}">${t}</small>` : '')).join('');
export const markNote = (c) => ((c.staff || []).some((m) => masterMark(m).length) ? `Оценки посчитаны по отзывам на ${esc(c.sourceLabel || 'картах')}, где мастера назвали по имени.` : '');

// Заказ к часу (пекарня, цветы): мест на одно время сколько угодно, занятых дней не бывает
const NO_BUSY = new Set(['bakery', 'flowers']);
export const hasBusy = (c) => !NO_BUSY.has(c.kind);

export const BOOK_CSS = `
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.cal span{font-size:13px;color:var(--muted);text-align:center;padding-bottom:2px}
.cal button,.tms button{appearance:none;min-width:0;min-height:44px;padding:0;border:1px solid var(--line);border-radius:var(--rs);background:transparent;color:inherit;font:inherit;font-size:15px;font-variant-numeric:tabular-nums;cursor:pointer}
.cal button:hover,.tms button:hover{border-color:var(--ink)}
.cal button.on,.tms button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.cal button:disabled,.tms button:disabled{border-color:transparent;color:var(--muted);text-decoration:line-through;cursor:not-allowed}
.cal button.off:disabled{text-decoration:none;opacity:.55}
.tms{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:6px}
.cal-m{display:flex;justify-content:space-between;gap:12px;font-size:14px;color:var(--muted);margin-bottom:10px}
.cal-n{margin-top:10px;font-size:14px;line-height:1.45;color:var(--muted)}
.ms-c .ms-k{color:var(--ink);font-variant-numeric:tabular-nums}
.bf-agree{display:grid;grid-template-columns:22px 1fr;gap:10px;font-size:14px;line-height:1.45;cursor:pointer}
.bf .bf-agree input{width:20px;height:20px;min-height:0;margin:1px 0 0;padding:0;accent-color:var(--ink)}
.bf-agree a{text-decoration:underline;text-underline-offset:3px}
.bf-err{font-size:15px;line-height:1.45;padding:14px 16px;border:1px solid var(--ink);border-radius:var(--rs)}
.bf-err[hidden]{display:none}
.bf-err a{text-decoration:underline;text-underline-offset:3px;margin-right:14px}
.bf-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.bf.sent>*:not(.bf-ok){display:none}
.bf.sent>.bf-ok{position:static;display:grid;padding:12px 0;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;justify-items:start;text-align:left}
.bf-ok:focus{outline:0}
.bf-ok>b{line-height:1.2}
.bf-msg{width:100%;max-width:30em;padding:14px 16px;border:1px solid var(--line);border-radius:12px 12px 12px 3px;background:var(--bg);color:var(--ink);font-size:15px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere}
.bf-msg small{display:block;margin-bottom:6px;font-size:13px;color:var(--muted)}
.bf-msg[hidden]{display:none}
`;

/** Низ формы: день, время, имя, телефон, отправка. callBtn: готовая кнопка «Позвонить», alt: ссылки на мессенджеры на случай сбоя. */
export function bookFields(c, { timeLabel = 'Время', call = '', alt = '' } = {}) {
  const live = !!c.live, name = esc(c.name);
  return `<div class="bf-f"><span class="bf-l">День</span><div class="cal-m" data-cal-m></div><div class="cal" data-cal role="group" aria-label="Выберите день"></div></div>
<div class="bf-f"><span class="bf-l">${esc(timeLabel)}</span><div class="tms" data-tms role="group" aria-label="Выберите время"></div><p class="cal-n" data-free aria-live="polite"></p></div>
<div class="bf-2"><label class="bf-f"><span class="bf-l">Имя</span><input name="name" autocomplete="name" maxlength="60" placeholder="Как к вам обращаться"></label><label class="bf-f"><span class="bf-l">Телефон</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" placeholder="+7 (___) ___-__-__" aria-describedby="bf-tel"><span class="bf-e" id="bf-tel" data-tel-err role="alert" hidden>Номер неполный, проверьте цифры</span></label></div>
${live ? `<label class="bf-hp" aria-hidden="true">Не заполняйте<input name="site" tabindex="-1" autocomplete="off"></label>
<label class="bf-agree"><input type="checkbox" name="agree" value="1"><span>Согласен на <a href="${esc(c.live)}?soglasie" target="_blank" rel="noopener">обработку персональных данных</a></span></label>` : ''}
<p class="bf-err" data-err role="alert" hidden></p>${alt ? `<template data-alt>${alt}</template>` : ''}
<div class="bf-send"><button type="submit" class="btn primary" data-send="site">Отправить заявку</button>${call}</div>
<p class="bf-note" data-note>${live ? `Перезвоним и подтвердим время. Имя и телефон увидит только «${name}».` : `Это демо-версия, записи здесь не настоящие. В «${name}» заявка не уйдёт.`}</p>
<div class="bf-ok" role="status" tabindex="-1"><b data-ok-t></b><div class="bf-msg" data-ok-m hidden></div><p data-ok-p></p><button class="btn ghost sm" type="button" data-again>${live ? 'Отправить ещё одну' : 'Вернуться к форме'}</button></div>`;
}

/**
 * Работает на странице сайта, уходит туда текстом: внешних имён не использовать.
 * H: { telOk(), val(name), head() строки с услугой, мастером и заказом, week [пн..вс], still }
 */
export function bookForm(bf, H) {
  var d = document, live = bf.getAttribute('data-live') || '', busyOn = bf.hasAttribute('data-busy'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var q = function (s) { return bf.querySelector(s); }, all = function (s) { return [].slice.call(bf.querySelectorAll(s)); };
  var cal = q('[data-cal]'), tms = q('[data-tms]'), free = q('[data-free]'), err = q('[data-err]');
  var DW = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'], DF = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
  var MN = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  var MR = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var srv = null, day = '', time = '', now = new Date(), days = [], sending = false;
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  var key = function (x) { return x.getFullYear() + '-' + two(x.getMonth() + 1) + '-' + two(x.getDate()); };
  var wd = function (x) { return (x.getDay() + 6) % 7; };
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ h >>> 15) >>> 0; }
  var any = H.week.some(function (t) { return t; });
  // часы приёма в этот день: каждый целый час от открытия до закрытия
  function hours(x) {
    var t = H.week[wd(x)] || '', out = [], m, re = /(\d{1,2})[:.](\d{2})\s*[–—-]\s*(\d{1,2})[:.](\d{2})/g, i, a, b;
    if (/круглосуточно/i.test(t)) t = '08:00–23:00';
    else if (!any) t = '10:00–21:00';
    while ((m = re.exec(t))) { a = +m[1] + (+m[2] > 0 ? 1 : 0); b = +m[3] || 24; if (b <= a) b = 24; for (i = a; i < b; i++) if (out.indexOf(two(i) + ':00') < 0) out.push(two(i) + ':00'); }
    if (key(x) === key(now)) out = out.filter(function (h) { return +h.slice(0, 2) > now.getHours(); });
    return out;
  }
  var masters = all('[data-ms]').map(function (b) { return b.getAttribute('data-ms'); }).filter(Boolean);
  // пример занятости для демо: одинаковый при каждом открытии, чтобы сайт не «прыгал»
  function sample(k, h, who) {
    if (hash('day' + k) % 7 === 3) return true;
    if (!who && masters.length) return masters.every(function (m) { return sample(k, h, m); });
    return hash(k + h + who) % 100 < 42;
  }
  function taken(k, h) {
    var who = H.val('master');
    if (live) {
      if (!srv) return false;
      var t = (srv.busy || {})[k] || {};
      return (t['*'] || []).indexOf(h) > -1 || (!!who && (t[who] || []).indexOf(h) > -1);
    }
    return busyOn && sample(k, h, who);
  }
  function load(x) { var k = key(x), h = hours(x); return { k: k, x: x, h: h, f: h.filter(function (y) { return !taken(k, y); }) }; }
  function say(x) { return DW[wd(x)] + ', ' + x.getDate() + ' ' + MR[x.getMonth()]; }
  function button(cls, text, label, on, off) { var b = d.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) b.classList.add('on'); b.disabled = !!off; return b; }
  function draw() {
    now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd(now)), i, x, box, seen = [];
    days = []; for (i = 0; i < 21; i++) days.push(load(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
    var open = days.filter(function (y) { return y.k >= key(now) && y.f.length; });
    if (!open.some(function (y) { return y.k === day; })) { day = open.length ? open[0].k : ''; time = ''; }
    cal.textContent = '';
    DW.forEach(function (w) { box = d.createElement('span'); box.textContent = w; box.setAttribute('aria-hidden', 'true'); cal.appendChild(box); });
    days.forEach(function (y) {
      if (y.k < key(now)) { cal.appendChild(d.createElement('i')); return; }
      if (seen.indexOf(y.x.getMonth()) < 0) seen.push(y.x.getMonth());
      var none = !y.h.length, b = button(none ? 'off' : '', String(y.x.getDate()), say(y.x) + (none ? ', не принимаем' : y.f.length ? ', есть время' : ', всё занято'), y.k === day, !y.f.length);
      b.setAttribute('data-day', y.k); cal.appendChild(b);
    });
    q('[data-cal-m]').textContent = '';
    box = d.createElement('span'); box.textContent = seen.map(function (m) { return MN[m]; }).join(' и '); q('[data-cal-m]').appendChild(box);
    if (busyOn) { box = d.createElement('span'); box.textContent = 'зачёркнуто: занято'; q('[data-cal-m]').appendChild(box); }
    x = days.filter(function (y) { return y.k === day; })[0];
    tms.textContent = '';
    if (x && x.f.indexOf(time) < 0) time = '';
    if (x) x.h.forEach(function (h) { var no = x.f.indexOf(h) < 0, b = button('', h, h + (no ? ', занято' : ''), h === time, no); b.setAttribute('data-time', h); tms.appendChild(b); });
    free.textContent = !x ? 'Свободного времени в ближайшие дни нет. Позвоните, подберём.' : (busyOn ? DF[wd(x.x)] + ', ' + x.x.getDate() + ' ' + MR[x.x.getMonth()] + ': свободно ' + x.f.length + ' из ' + x.h.length + '.' : '') + (!live && busyOn ? ' Занятость показана для примера, на готовом сайте она настоящая.' : '');
  }
  function when() { var x = days.filter(function (y) { return y.k === day; })[0]; return [x && say(x.x), time].filter(Boolean).join(', '); }
  function text() {
    var L = H.head(), ex = H.val('extra'), w = when();
    if (ex) L.push((bf.getAttribute('data-extra') || 'Пожелания') + ': ' + ex);
    if (w) L.push('Когда: ' + w);
    L.push('Имя: ' + (H.val('name') || 'не указано')); L.push('Телефон: ' + (H.val('phone') || 'не указан'));
    return L.join('\n');
  }
  function fail(t, alt) {
    err.textContent = t; err.hidden = false;
    var a = alt && q('[data-alt]'); if (a) { err.appendChild(d.createElement('br')); err.appendChild(a.content.cloneNode(true)); [].forEach.call(err.querySelectorAll('[data-wa]'), function (l) { l.href = l.getAttribute('data-wa') + '?text=' + encodeURIComponent(text()); }); }
  }
  function done(title, msg, note) {
    q('[data-ok-t]').textContent = title; q('[data-ok-p]').textContent = note;
    var m = q('[data-ok-m]'); m.hidden = !msg; m.textContent = '';
    if (msg) { var s = d.createElement('small'); s.textContent = 'Новая заявка с сайта'; m.appendChild(s); m.appendChild(d.createTextNode(msg)); }
    bf.classList.add('sent');
    if (!H.still && !bf.hasAttribute('data-noscroll')) bf.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    q('.bf-ok').focus({ preventScroll: true });
  }
  function wait(on) { sending = on; var b = q('[data-send]'); b.disabled = on; b.textContent = on ? 'Отправляем' : 'Отправить заявку'; }
  function refresh() {
    if (!live) return Promise.resolve();
    return fetch(live + '?busy=1', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !r.ok) return;
      srv = r;
      var got = 0;
      all('[data-ms]').forEach(function (b) {
        var m = (r.rate || {})[b.getAttribute('data-ms')];
        if (!m || m.n < 3) return;
        [['ms-k', m.a.toFixed(1).replace('.', ',') + ' из 5'], ['ms-s', 'оценок: ' + m.n]].forEach(function (y) {
          var k = b.querySelector('.' + y[0]); if (k) k.remove();
          k = d.createElement('small'); k.className = y[0]; k.textContent = y[1]; b.appendChild(k);
        });
        got++;
      });
      var n = q('[data-marks]'); if (got && n) { n.hidden = false; n.textContent = 'Оценки ставят гости после визита.'; }
      draw();
    }).catch(function () {});
  }
  function send() {
    if (sending) return;
    err.hidden = true;
    if (!H.telOk()) return;
    var t = text(), f = { name: H.val('name'), phone: H.val('phone'), svc: H.val('svc'), master: H.val('master'), extra: H.val('extra'), when: when() }, k;
    for (k in f) if (!f[k]) delete f[k];
    if (!live) {
      var hub = window.__vh, show = function (sent) {
        done('Так заявку увидит администратор', t, 'На готовом сайте это сообщение сразу приходит вам в MAX, Telegram, ВКонтакте или на почту. Гость остаётся на сайте, вы ему перезваниваете.' + (sent ? ' Эту пробную заявку получил автор сайта.' : ''));
      };
      if (!hub || hub.owner) return show(false);
      wait(true);
      return hub.ask({ t: 'lead', text: t, f: f }).then(function (ok) { wait(false); show(ok); });
    }
    if (!f.phone) { fail('Напишите телефон, по нему перезвоним и подтвердим время.'); q('[name=phone]').focus(); return; }
    if (!q('[name=agree]').checked) { fail('Отметьте согласие на обработку данных, без него заявку принять нельзя.'); q('[name=agree]').focus(); return; }
    if (busyOn && !time) { fail('Выберите время.'); return; }
    f.text = t; f.date = day; f.time = time; f.agree = 1; f.site = H.val('site');
    wait(true);
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 20000);
    fetch(live, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f), signal: stop.signal }).then(function (r) { return r.json(); }).then(function (r) {
      if (r.ok) { done('Заявка принята', '', 'Перезвоним по номеру ' + f.phone + (f.when ? ' и подтвердим время: ' + f.when : '') + '.'); time = ''; return refresh(); }
      if (r.error === 'busy') { fail('Это время только что заняли. Выберите другое.'); return refresh(); }
      fail(r.message || 'Заявка не отправилась.', true);
    }).catch(function () { fail('Заявка не отправилась. Попробуйте ещё раз или свяжитесь напрямую:', true); }).then(function () { clearTimeout(timer); wait(false); });
  }
  bf.addEventListener('click', function (e) {
    var b = e.target.closest('[data-day],[data-time]');
    if (b && !b.disabled) {
      var isDay = b.hasAttribute('data-day'), v = b.getAttribute(isDay ? 'data-day' : 'data-time');
      if (isDay) day = v; else time = time === v ? '' : v;
      draw(); var again = q(isDay ? '[data-day="' + v + '"]' : '[data-time="' + v + '"]'); if (again) again.focus({ preventScroll: true });
    }
    if (e.target.closest('.ms-c')) draw();
    if (e.target.closest('[data-again]')) { bf.classList.remove('sent'); draw(); }
  });
  bf.addEventListener('submit', function (e) { e.preventDefault(); send(); });
  function note() { var h = window.__vh, n = q('[data-note]'); if (!live && h && !h.owner && n) n.textContent = 'Это демо-версия: заявка придёт автору сайта, а не в «' + bf.getAttribute('data-name') + '».'; }
  if (d.readyState === 'complete') note(); else addEventListener('load', note);
  draw(); refresh();
}
