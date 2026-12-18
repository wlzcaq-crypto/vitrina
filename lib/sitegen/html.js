// Мелкие помощники разметки для генератора сайтов. Чистый ESM, без зависимостей.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? esc(String(u).trim()) : '');
export const digits = (s) => String(s || '').replace(/\D/g, '');
export const num = (n) => String(n ?? '').replace('.', ',');

export function plural(n, a, b, c) {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
}
export const reviewsWord = (n) => plural(n, 'отзыв', 'отзыва', 'отзывов');

// Заголовок по словам: каждое слово выезжает из-под маски при загрузке
export function words(text, start = 0) {
  return String(text || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => `<span class="w"><span style="--i:${start + i}">${esc(w)}</span></span>`)
    .join(' ');
}

// Фото с запасным вариантом: если картинка не загрузилась, остаётся подложка (иллюстрация или фон)
export function img(src, alt = '', { eager = false, cls = '', drop = false, px = 0 } = {}) {
  const u = safeUrl(src);
  if (!u) return '';
  const onerr = drop ? "this.closest('[data-drop]').remove()" : "this.classList.add('err')";
  return `<img${cls ? ` class="${cls}"` : ''}${px ? ` data-px="${px}"` : ''} src="${u}" alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onerror="${onerr}">`;
}

const P = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
export const ICONS = {
  phone: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  ext: `<svg viewBox="0 0 24 24" width="16" height="16" ${P} aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="20" height="20" ${P} aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" width="20" height="20" ${P} aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  next: `<svg viewBox="0 0 24 24" width="20" height="20" ${P} aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`,
  tg: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M21 4L3 11l6 2.5M21 4l-3 16-9-6.5M21 4L9 13.5V19l3-3.5"/></svg>`,
  chat: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/></svg>`,
  vk: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 9c.5 3.5 2.5 6 5.5 6V12c1.3.2 2.4 1.3 2.9 3M12.5 12c1.5-.3 2.8-1.6 3-3"/></svg>`,
  bag: `<svg viewBox="0 0 24 24" width="20" height="20" ${P} aria-hidden="true"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  cal: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" width="18" height="18" ${P} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/></svg>`,
};

export function stars(rating, size = 18) {
  const r = Number(rating) || 0;
  let o = '';
  for (let i = 1; i <= 5; i++) {
    const fill = Math.max(0, Math.min(1, r - (i - 1)));
    o += `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="${fill >= 0.5 ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  }
  return `<span class="stars" role="img" aria-label="Рейтинг ${num(r)} из 5">${o}</span>`;
}

// Ссылки на мессенджеры. text: заготовка сообщения для WhatsApp
export function messengers(s = {}, text = '') {
  const out = [];
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  if (s.whatsapp) out.push({ id: 'wa', name: 'WhatsApp', href: `https://wa.me/${digits(s.whatsapp)}${q}`, icon: ICONS.chat });
  if (s.telegram) out.push({ id: 'tg', name: 'Telegram', href: `https://t.me/${String(s.telegram).replace(/^@|^https?:\/\/t\.me\//g, '')}`, icon: ICONS.tg });
  if (s.max) out.push({ id: 'max', name: 'MAX', href: /^https?:/i.test(s.max) ? s.max : `https://max.ru/${s.max}`, icon: ICONS.chat });
  if (s.vk) out.push({ id: 'vk', name: 'ВКонтакте', href: /^https?:/i.test(s.vk) ? s.vk : `https://vk.com/${s.vk}`, icon: ICONS.vk });
  if (s.instagram) out.push({ id: 'ig', name: 'Instagram', href: /^https?:/i.test(s.instagram) ? s.instagram : `https://instagram.com/${s.instagram}`, icon: ICONS.ext });
  return out;
}

export const telHref = (phone) => {
  let d = digits(phone);
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  return d ? `tel:+${d}` : '';
};
