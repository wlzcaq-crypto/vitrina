// Поле телефона в форме заявки: само ставит +7, раскладывает цифры и не даёт набрать лишние.
// Обе функции уходят в страницу сайта текстом (render.js), поэтому пользоваться здесь внешними именами нельзя.

/** Раскладывает набранное. n: только цифры, s: как показать, ok: номер полный, skip: сколько цифр спереди добавили (+) или убрали (−). */
export function telParts(raw) {
  raw = String(raw || '');
  // вставили номер поверх готового «+7»: берём последний
  var plus = raw.lastIndexOf('+'), abroad, n, was;
  if (plus > 0) raw = raw.slice(plus);
  was = n = raw.replace(/\D/g, '');
  if (!n) return { n: '', s: plus > -1 ? '+' : '', ok: false, skip: 0 };
  // чужая страна: только если код набран явно или цифр больше, чем бывает у нас
  abroad = plus > -1 ? n[0] !== '7' && n.slice(0, 2) !== '89' : n.length > 11;
  if (abroad) { n = n.slice(0, 15); return { n: n, s: '+' + n, ok: n.length > 8, skip: 0 }; }
  if (plus < 0 && n.length === 10) n = '7' + n;
  else if (n[0] === '8') n = '7' + n.slice(1);
  else if (n[0] !== '7') n = '7' + n;
  // после готового «+7» набрали номер по привычке с восьмёрки или семёрки
  if (/^7[78]9/.test(n)) n = '7' + n.slice(2);
  var skip = n.length - was.length;
  n = n.slice(0, 11);
  var s = '+7 ';
  if (n.length > 1) s += '(' + n.slice(1, 4);
  if (n.length > 4) s += ') ' + n.slice(4, 7);
  if (n.length > 7) s += '-' + n.slice(7, 9);
  if (n.length > 9) s += '-' + n.slice(9);
  return { n: n, s: s, ok: n.length === 11, skip: skip };
}

/** Подключает поле. Возвращает check(): true, если номер полный или поле пустое, иначе показывает подсказку. */
export function telInput(el, parts) {
  var err = el.parentNode.querySelector('[data-tel-err]'), was = el.value;
  function digits(s) { return s.replace(/\D/g, '').length; }
  function place(count) { var i = 0, k = 0, s = el.value; while (i < s.length && k < count) { if (/\d/.test(s[i])) k++; i++; } el.setSelectionRange(i, i); }
  function say(on) { if (on) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); if (err) err.hidden = !on; }
  function set(raw, pos) {
    var end = pos == null || pos >= raw.length, before = end ? 0 : digits(raw.slice(0, pos)), p = parts(raw);
    el.value = was = p.s;
    if (d.activeElement !== el) return p;
    if (end) el.setSelectionRange(p.s.length, p.s.length); else place(Math.max(0, before + p.skip));
    return p;
  }
  function tidy() { if (parts(el.value).n.length < 2) el.value = was = ''; }
  var d = el.ownerDocument;
  el.addEventListener('focus', function () { if (!el.value) set('+7'); setTimeout(function () { if (d.activeElement === el && el.value === '+7 ') el.setSelectionRange(3, 3); }, 0); });
  el.addEventListener('blur', function () { tidy(); if (el.value && !parts(el.value).ok) say(true); });
  el.addEventListener('keydown', function (e) { if (e.key === 'Enter') tidy(); });
  // вставленный целиком номер заменяет то, что было
  el.addEventListener('paste', function (e) { var t = (e.clipboardData && e.clipboardData.getData('text')) || ''; if (digits(t) > 9) { e.preventDefault(); say(!set(t).ok); } });
  el.addEventListener('input', function (e) {
    var raw = el.value, pos = el.selectionStart, kind = e.inputType || '', cut = /^delete/.test(kind), full = was.slice(0, 2) === '+7' && parts(was).ok;
    // номер уже полный: лишнюю цифру не берём, где бы ни стоял курсор
    if (kind === 'insertText' && full && digits(raw) > digits(was)) { var back = Math.max(0, pos - (e.data || ' ').length); el.value = was; el.setSelectionRange(back, back); return; }
    // стёрли скобку, пробел или дефис: стираем и цифру рядом, иначе разметка вернётся и поле «застрянет»
    if (cut && raw && digits(raw) === digits(was)) {
      if (kind.indexOf('Forward') > -1) raw = raw.slice(0, pos) + raw.slice(pos).replace(/\d/, '');
      else { var head = raw.slice(0, pos).replace(/\d(?=\D*$)/, ''); raw = head + raw.slice(pos); pos = head.length; }
    }
    if (cut && !digits(raw)) { el.value = was = ''; say(false); return; }
    var p = set(raw, pos);
    if (p.ok || el.getAttribute('aria-invalid')) say(!p.ok && !!p.n);
  });
  return function () { tidy(); var ok = !el.value || parts(el.value).ok; say(!ok); if (!ok) el.focus(); return ok; };
}
