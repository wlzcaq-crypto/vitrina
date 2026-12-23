export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Адрес для href: только обычные ссылки. Из карточки или таблицы может прийти «javascript:…». */
export const link = (u) => (/^(https?:|mailto:|tel:)/i.test(String(u ?? '').trim()) ? esc(String(u).trim()) : '');

const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  today: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="m3 6 1.5 1.5L7 4.5M3 12l1.5 1.5L7 10.5M3 18l1.5 1.5L7 16.5"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  tack: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2v.8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',
  upload: '<path d="M12 16V5M7.5 9 12 4.5 16.5 9M5 20h14"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m14 6 4 4"/>',
  send: '<path d="M21 4 3 11l7 2.5L12.5 21z"/><path d="M10 13.5 21 4"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  phoneui: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h0"/>',
  shuffle: '<path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M18 4l2 3-2 3M18 14l2 3-2 3"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h0M3 12h0M3 18h0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  tg: '<path d="M21 4 3 11l7 2.5L12.5 21z"/><path d="M10 13.5 21 4"/>',
  wa: '<path d="M4.5 19.5 5.6 16A8 8 0 1 1 8 18.4z"/><path d="M9.5 9.5c0 2.5 2.5 5 5 5l1-1.5-2-1-1 .8a3.5 3.5 0 0 1-1.8-1.8l.8-1-1-2z"/>',
  max: '<rect x="4" y="4" width="16" height="13" rx="4"/><path d="M8.5 17v3.5L13 17"/><path d="M8.5 13V8.5l3.5 3 3.5-3V13"/>',
  vk: '<path d="M3.5 8 7 16l3.5-8M14 8v8M20.5 8 14 12l6.5 4"/>',
  ig: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/><path d="M16.8 7.2h0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2M7 6V4.5L16 3v3"/>',
};
export const icon = (n, s = 16) =>
  `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  const data = await res.json().catch(() => ({}));
  // доступ закрыли, пока программа открыта: перезагрузка покажет экран с объяснением (locked.js)
  if (res.status === 423 && document.querySelector('.app')) location.reload();
  if (!res.ok) throw Object.assign(new Error(data.error || `Ошибка ${res.status}`), { status: res.status, data });
  return data;
}

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.innerHTML = `${icon(kind === 'err' ? 'info' : 'check', 16)}<span></span>`;
  el.lastElementChild.textContent = msg;
  const box = $('#toasts');
  // не копим больше трёх сообщений
  while (box.children.length >= 3) box.firstElementChild.remove();
  box.append(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 240);
  }, kind === 'err' ? 4500 : 2400);
}

// Сообщение с кнопкой действия: висит дольше обычного, кнопка закрывает его
export function toastAction(msg, label, fn, ms = 9000) {
  const el = document.createElement('div');
  el.className = 'toast act';
  el.setAttribute('role', 'status');
  el.innerHTML = `${icon('check', 16)}<span></span><button type="button"></button>`;
  el.querySelector('span').textContent = msg;
  const b = el.querySelector('button');
  b.textContent = label;
  const close = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 240);
  };
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { await fn(); } finally { close(); }
  });
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstElementChild.remove();
  box.append(el);
  setTimeout(close, ms);
}

export const plural = (n, a, b, c) => {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
};

export function fmtPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  const n = d.length === 11 && /^[78]/.test(d) ? d : d.length === 10 ? '7' + d : '';
  return n ? `+7 (${n.slice(1, 4)}) ${n.slice(4, 7)}-${n.slice(7, 9)}-${n.slice(9)}` : String(raw || '');
}
export const hostOf = (u) => {
  try {
    return new URL(/^https?:/i.test(u) ? u : 'http://' + u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};

export async function copyText(text, { quiet = false } = {}) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const active = document.activeElement;
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(t);
    try {
      t.select();
      ok = document.execCommand('copy') === true;
    } catch {} finally {
      t.remove();
      active?.focus({ preventScroll: true });
    }
  }
  if (!quiet) toast(ok ? 'Скопировано' : 'Не удалось скопировать', ok ? '' : 'err');
  return ok;
}

// Онлайн-запись: что проверяем у заведения (ключи как в availability на сервере)
export const BOOKING_LABELS = [['online', 'Любая онлайн-запись'], ['yclients', 'Запись через YCLIENTS'], ['dikidi', 'Запись через DIKIDI'], ['maps', 'Запись в Картах']];

export function verificationFields(prefix, l = {}) {
  const v = l.availability || {};
  const field = (key, label) => `<div class="field"><label for="${prefix}-${key}">${label}</label>
    <select class="sel" id="${prefix}-${key}"><option value="">Не удалось проверить</option>
    <option value="yes" ${v[key] === true ? 'selected' : ''}>Есть</option>
    <option value="no" ${v[key] === false ? 'selected' : ''}>Нет</option></select></div>`;
  return `<label class="tog"><input type="checkbox" id="${prefix}-no-site" ${v.website === false ? 'checked' : ''}><span class="sw"></span>Проверено, сайта нет</label>
  <div class="row2">${BOOKING_LABELS.map(([k, label]) => field(k, label)).join('')}</div>
  <div class="muted small">В Картах учитывается кнопка или ссылка записи в карточке Яндекса или 2ГИС. Если карточку не проверяли, оставьте «Не удалось проверить».</div>`;
}

export function readVerification(prefix, root = document) {
  const read = key => ({yes: true, no: false})[$('#' + prefix + '-' + key, root).value] ?? null;
  return { website: $('#' + prefix + '-no-site', root).checked ? false : null, yclients: read('yclients'), dikidi: read('dikidi'), maps: read('maps'), online: read('online') };
}

export function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

// Синхронизация списка без перерисовки всего: новые элементы появляются с анимацией, старые не мигают.
// Оставшиеся элементы плавно переезжают на новые места (FLIP), удалённые тают, изменённые коротко подсвечиваются.
const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLIP_EASE = 'cubic-bezier(.22,1,.36,1)';

function ghostOut(el, rect) {
  // копия удалённой карточки на её прежнем месте тает, а сама карточка уже убрана из потока
  const box = el.parentElement?.closest('.scroll,.col-b')?.getBoundingClientRect();
  if (!box || rect.top < box.top || rect.bottom > box.bottom || rect.width === 0) return;
  const g = el.cloneNode(true);
  g.removeAttribute('data-key');
  g.classList.remove('enter', 'changed');
  g.classList.add('ghost-out');
  Object.assign(g.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', pointerEvents: 'none', zIndex: '3' });
  document.body.append(g);
  setTimeout(() => g.remove(), 320);
}

export function syncList(container, items, { key, sig, render, animate = true, motion: allowMotion = true, tag = 'div' }) {
  const existing = new Map();
  for (const el of [...container.children]) if (el.dataset.key) existing.set(el.dataset.key, el);
  const motion = allowMotion && !prefersReduced() && container.isConnected;
  const before = new Map();
  if (motion && existing.size <= 240) for (const [k, el] of existing) before.set(k, el.getBoundingClientRect());
  const want = new Set();
  let idx = 0;
  let prev = null;
  for (const it of items) {
    const k = String(key(it));
    want.add(k);
    const s = String(sig(it));
    let el = existing.get(k);
    if (el && el.dataset.sig !== s) {
      const html = render(it, { i: 0, enter: false });
      const tmp = document.createElement(tag);
      tmp.innerHTML = html;
      const next = tmp.firstElementChild;
      next.dataset.key = k;
      next.dataset.sig = s;
      if (motion) next.classList.add('changed');
      el.replaceWith(next);
      el = next;
    } else if (!el) {
      const tmp = document.createElement(tag);
      tmp.innerHTML = render(it, { i: Math.min(idx++, 8), enter: animate && motion });
      el = tmp.firstElementChild;
      el.dataset.key = k;
      el.dataset.sig = s;
      container.insertBefore(el, prev ? prev.nextSibling : container.firstChild);
    }
    if (prev ? prev.nextSibling !== el : container.firstChild !== el) container.insertBefore(el, prev ? prev.nextSibling : container.firstChild);
    prev = el;
  }
  const gone = [...existing].filter(([k]) => !want.has(k));
  for (const [k, el] of gone) {
    if (motion && tag === 'div' && before.has(k) && gone.length <= 24) ghostOut(el, before.get(k));
    el.remove();
  }
  if (!before.size) return;
  // сначала меряем все карточки, потом двигаем: вперемешку браузер пересчитывал бы страницу на каждой
  const after = [...container.children].filter((el) => before.has(el.dataset.key)).map((el) => [el, el.getBoundingClientRect()]);
  const seen = (r) => r.bottom > 0 && r.top < innerHeight;
  for (const [el, r1] of after) {
    const r0 = before.get(el.dataset.key);
    if (!seen(r0) && !seen(r1)) continue;
    const dx = r0.left - r1.left, dy = r0.top - r1.top;
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || Math.abs(dy) > innerHeight * 1.5) continue;
    el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }], { duration: 360, easing: FLIP_EASE });
  }
}
