// Живость интерфейса: подсказки, плавные числа, подсветка под курсором, горячие клавиши.
// Всё здесь необязательно: если что-то не сработает, интерфейс останется рабочим.

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.22,1,.36,1)';

// ───────── числа ─────────

/** Плавно меняет число в элементе. Нечисловой текст или первый показ ставит сразу. */
export function setNum(el, to, { dur = 420 } = {}) {
  if (!el) return;
  const target = Number(to) || 0;
  const text = to === '' || to == null ? '' : String(target);
  const from = el.dataset.num === undefined ? NaN : Number(el.dataset.num);
  el.dataset.num = String(target);
  cancelAnimationFrame(Number(el.dataset.raf || 0));
  if (Number.isNaN(from) || from === target || reduced() || !el.isConnected) {
    el.textContent = text;
    return;
  }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(from + (target - from) * e));
    if (k < 1) el.dataset.raf = String(requestAnimationFrame(step));
  };
  el.dataset.raf = String(requestAnimationFrame(step));
  // через animate, а не класс: перезапуск класса заставлял бы браузер заново раскладывать страницу
  el.animate([{ color: 'var(--accent)', offset: 0 }], { duration: 600, easing: EASE });
}

// ───────── подсветка под курсором ─────────
// Карточки получают --mx/--my, а CSS рисует под курсором мягкое нейтральное пятно.
const LIT = '.lead,.mini,.radio,.stat,.steps3 li,.demo-card,.box';
let lastMove = null;
function onPointer(e) {
  if (!lastMove) requestAnimationFrame(paintSpot); // не чаще одного раза за кадр
  lastMove = e;
}
function paintSpot() {
  const e = lastMove;
  lastMove = null;
  const c = e.target.closest?.(LIT);
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', `${e.clientX - r.left}px`);
  c.style.setProperty('--my', `${e.clientY - r.top}px`);
}

// ───────── подсказки ─────────
// Вместо медленных системных title: своя подсказка с задержкой, у края экрана не обрезается.
let tipEl = null, tipFor = null, tipTimer = 0;
function tipNode() {
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.className = 'tt';
    tipEl.setAttribute('role', 'tooltip');
    document.body.append(tipEl);
  }
  return tipEl;
}
function adopt(el) {
  // переносим title в data-tt, чтобы система не показывала свою подсказку поверх нашей
  const t = el.getAttribute('title');
  if (t) {
    el.dataset.tt = t;
    el.removeAttribute('title');
    if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', t);
  }
  return el.dataset.tt || el.dataset.tip || '';
}
function showTip(el) {
  const text = adopt(el);
  if (!text || !el.isConnected) return;
  const n = tipNode();
  n.textContent = text;
  n.classList.toggle('long', text.length > 60);
  n.style.left = '0px';
  n.style.top = '0px';
  n.classList.add('on');
  const r = el.getBoundingClientRect();
  const w = n.offsetWidth, h = n.offsetHeight;
  let x = r.left + r.width / 2 - w / 2;
  x = Math.max(8, Math.min(x, innerWidth - w - 8));
  let y = r.bottom + 8;
  let below = true;
  if (y + h > innerHeight - 8) {
    y = r.top - h - 8;
    below = false;
  }
  n.style.left = `${Math.round(x)}px`;
  n.style.top = `${Math.round(y)}px`;
  n.dataset.side = below ? 'b' : 't';
}
function hideTip() {
  clearTimeout(tipTimer);
  tipFor = null;
  tipEl?.classList.remove('on');
}
function onOver(e) {
  const el = e.target.closest?.('[title],[data-tt],[data-tip]');
  if (el === tipFor) return;
  hideTip();
  if (!el || el.closest('iframe,.builder .stage')) return;
  adopt(el);
  tipFor = el;
  const warm = tipEl?.dataset.warm === '1';
  tipTimer = setTimeout(() => showTip(el), warm ? 60 : 380);
}
function onOut(e) {
  if (!tipFor) return;
  if (e.relatedTarget && tipFor.contains(e.relatedTarget)) return;
  if (tipEl) {
    // после только что показанной подсказки следующая открывается почти сразу
    tipEl.dataset.warm = tipEl.classList.contains('on') ? '1' : '';
    clearTimeout(Number(tipEl.dataset.cool || 0));
    tipEl.dataset.cool = String(setTimeout(() => (tipEl.dataset.warm = ''), 500));
  }
  hideTip();
}

// ───────── горячие клавиши ─────────
function onKey(e) {
  const t = e.target;
  const typing = t.closest?.('input,textarea,select,[contenteditable]');
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const q = document.querySelector('#main-view [data-f=q]');
    if (q && !document.querySelector('#modal-root .modal')) {
      e.preventDefault();
      q.focus();
      q.select();
    }
  } else if (e.key === 'Escape' && t.matches?.('[data-f=q]') && t.value) {
    e.stopPropagation();
    t.value = '';
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

let started = false;
export function initFx() {
  if (started) return;
  started = true;
  document.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('mouseover', onOver);
  document.addEventListener('mouseout', onOut);
  document.addEventListener('focusin', (e) => {
    if (e.target.matches?.(':focus-visible') && e.target.closest('[title],[data-tt],[data-tip]')) {
      hideTip();
      const el = e.target.closest('[title],[data-tt],[data-tip]');
      tipFor = el;
      tipTimer = setTimeout(() => showTip(el), 380);
    }
  });
  document.addEventListener('focusout', hideTip);
  for (const ev of ['mousedown', 'wheel', 'keydown']) document.addEventListener(ev, hideTip, { passive: true, capture: true });
  document.addEventListener('keydown', onKey);
  window.addEventListener('blur', hideTip);
  // анимации появления держат transform до конца (fill: both) и мешали бы наведению: снимаем классы по окончании
  document.addEventListener('animationend', (e) => {
    const c = e.target.classList;
    if (!c) return;
    if (c.contains('enter') && (e.animationName === 'rise' || e.animationName === 'fade')) c.remove('enter');
    else if (c.contains('changed') && e.animationName.startsWith('flash')) c.remove('changed');
    else if (c.contains('dropped') && e.animationName === 'flash') c.remove('dropped');
  });
}

// ───────── переход между разделами ─────────
export function enterView(el) {
  if (!el || reduced()) return;
  el.classList.remove('view-in');
  void el.offsetWidth;
  el.classList.add('view-in');
}
