// Общие помощники для скриптов расширения на страницах (карты и мессенджеры).
// Обычный скрипт, не модуль: всё лежит в одном объекте V, чтобы не мешать странице.
(() => {
  if (globalThis.V) return;

  const V = {};
  globalThis.V = V;

  // ───────── связь с фоновым скриптом (он ходит в Витрину на localhost) ─────────
  V.send = (msg) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (r) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: 'Расширение перезагружено: обновите страницу', dead: true });
          else resolve(r || { ok: false, error: 'Нет ответа' });
        });
      } catch {
        resolve({ ok: false, error: 'Расширение перезагружено: обновите страницу', dead: true });
      }
    });
  V.api = (path, opts = {}) => V.send({ type: 'api', path, method: opts.method || (opts.body ? 'POST' : 'GET'), body: opts.body });
  V.open = (url, extra = {}) => V.send({ type: 'open', url, ...extra });
  V.openApp = (hash = '') => V.send({ type: 'openApp', hash });
  V.prefs = async () => (await V.send({ type: 'prefs' }))?.prefs || {};

  // ───────── DOM ─────────
  V.h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  };
  V.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  V.plural = (n, a, b, c) => {
    const m = Math.abs(n) % 100,
      d = m % 10;
    return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
  };
  V.ago = (t) => {
    if (!t) return '';
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'только что';
    const m = Math.round(s / 60);
    if (m < 60) return `${m} ${V.plural(m, 'минуту', 'минуты', 'минут')} назад`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} ${V.plural(h, 'час', 'часа', 'часов')} назад`;
    const d = Math.round(h / 24);
    if (d === 1) return 'вчера';
    if (d < 31) return `${d} ${V.plural(d, 'день', 'дня', 'дней')} назад`;
    return new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  };
  V.inDays = (t) => {
    const d = Math.ceil((t - Date.now()) / 864e5);
    if (d <= 0) return 'сегодня';
    if (d === 1) return 'завтра';
    return `через ${d} ${V.plural(d, 'день', 'дня', 'дней')}`;
  };
  V.num = (n) => Number(n || 0).toLocaleString('ru-RU');
  V.rating = (r) => String(Math.round((Number(r) || 0) * 10) / 10).replace('.', ',');

  // Цвет фона страницы: тёмная тема карт или мессенджера
  V.isDark = (el = document.body) => {
    try {
      let node = el;
      while (node && node !== document.documentElement) {
        const bg = getComputedStyle(node).backgroundColor;
        const m = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
        if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return 0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3] < 110;
        node = node.parentElement;
      }
    } catch {}
    return matchMedia('(prefers-color-scheme: dark)').matches;
  };

  // Панель в Shadow DOM: стили страницы её не трогают, а её стили не трогают страницу.
  // position: fixed у самого хоста, поэтому панель стоит на месте, когда двигают карту.
  V.mount = (tag, css) => {
    const host = document.createElement(tag);
    host.setAttribute('data-vitrina', '');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;top:0;left:0;width:0;height:0;';
    const root = host.attachShadow({ mode: 'open' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } catch {
      root.append(V.h('style', { text: css }));
    }
    // в документ встаём только после <body>, чтобы не мешать странице собираться
    const attach = () => (!document.body || document.documentElement.contains(host) ? 0 : document.documentElement.append(host));
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
    // некоторые страницы пересобирают документ: возвращаем панель на место
    setInterval(attach, 3000);
    return { host, root };
  };

  V.toast = (root, text, kind = '') => {
    let box = root.querySelector('.v-toasts');
    if (!box) root.append((box = V.h('div', { class: 'v-toasts' })));
    const t = V.h('div', { class: `v-toast ${kind}` }, text);
    box.append(t);
    requestAnimationFrame(() => t.classList.add('on'));
    setTimeout(() => {
      t.classList.remove('on');
      setTimeout(() => t.remove(), 250);
    }, kind === 'err' ? 5200 : 2600);
  };

  V.copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = V.h('textarea', { style: { position: 'fixed', opacity: '0', top: '0', left: '0' } });
      ta.value = text;
      document.documentElement.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {}
      ta.remove();
      return ok;
    }
  };

  // Перетаскивание панели за шапку; позиция запоминается для каждого сайта
  V.draggable = (panel, handle, key, def) => {
    const clamp = (x, y) => {
      const r = panel.getBoundingClientRect();
      return [Math.max(4, Math.min(innerWidth - r.width - 4, x)), Math.max(4, Math.min(innerHeight - 48, y))];
    };
    let pos = null;
    const apply = () => {
      const p = pos || def();
      const [x, y] = clamp(p[0], p[1]);
      panel.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      if (panel.classList.contains('p')) panel.style.maxHeight = `${Math.max(220, innerHeight - y - 12)}px`;
    };
    chrome.storage.local.get(key, (o) => {
      if (Array.isArray(o?.[key])) pos = o[key];
      apply();
    });
    let start = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, select, a, textarea')) return;
      const r = panel.getBoundingClientRect();
      start = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY };
      panel.__moved = false;
      handle.setPointerCapture(e.pointerId);
      panel.classList.add('dragging');
      e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!start) return;
      if (!panel.__moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      panel.__moved = true;
      pos = [e.clientX - start.dx, e.clientY - start.dy];
      apply();
    });
    const end = () => {
      if (!start) return;
      start = null;
      panel.classList.remove('dragging');
      if (panel.__moved) chrome.storage.local.set({ [key]: pos });
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      pos = null;
      chrome.storage.local.remove(key);
      apply();
    });
    addEventListener('resize', apply, { passive: true });
    return { apply, reset: () => ((pos = null), apply()) };
  };

  // ───────── значки ─────────
  const i = (d, s = 16, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  V.icon = {
    logo: (s = 22) =>
      `<svg width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#18181a"/><path d="M6 9.5h20v3.75c0 .83-.67 1.5-1.5 1.5h-17c-.83 0-1.5-.67-1.5-1.5z" fill="#e8a33d"/><rect x="8.1" y="17.2" width="15.8" height="6.6" rx=".7" fill="none" stroke="#ededed" stroke-width="1.6"/><path d="M16 17.6v5.8" stroke="#ededed" stroke-width="1.3"/></svg>`,
    plus: (s) => i('<path d="M12 5v14M5 12h14"/>', s),
    check: (s) => i('<path d="M20 6 9 17l-5-5"/>', s),
    x: (s) => i('<path d="M18 6 6 18M6 6l12 12"/>', s),
    min: (s) => i('<path d="M5 12h14"/>', s),
    ext: (s) => i('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', s),
    star: (s = 14) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>`,
    ban: (s) => i('<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>', s),
    send: (s) => i('<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>', s),
    copy: (s) => i('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', s),
    insert: (s) => i('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>', s),
    phone: (s) => i('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>', s),
    list: (s) => i('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', s),
    down: (s) => i('<path d="M12 5v14M19 12l-7 7-7-7"/>', s),
    sparkle: (s) => i('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>', s),
    chat: (s) => i('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', s),
    note: (s) => i('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', s),
    search: (s) => i('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', s),
    pin: (s) => i('<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/>', s),
    chevron: (s) => i('<path d="m6 9 6 6 6-6"/>', s),
    undo: (s) => i('<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>', s),
    wa: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.8 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.6-1.2-3.1s.8-2.2 1.1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.3 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.4z"/></svg>`,
    tg: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.9 4.6 18.7 19.7c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.5 13.5l-4.7-1.5c-1-.3-1-1 .2-1.5l18.5-7.1c.9-.3 1.6.2 1.4 1.2z"/></svg>`,
    vk: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.8 18.5c-6.6 0-10.4-4.5-10.5-12h3.3c.1 5.5 2.5 7.8 4.4 8.3V6.5h3.1v4.7c1.9-.2 3.9-2.4 4.6-4.7h3.1c-.5 2.9-2.7 5.1-4.2 6 1.5.7 4 2.6 4.9 6h-3.4c-.7-2.3-2.6-4-5-4.3v4.3z"/></svg>`,
    max: (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.2A9.5 9.5 0 1 0 12 2.5zm4.2 13.3h-1.9v-5l-2.3 3.4-2.3-3.4v5H7.8V8.2h1.8L12 11.8l2.4-3.6h1.8z"/></svg>`,
  };

  // Ссылки на чат с заведением
  V.digits = (p) => String(p || '').replace(/\D/g, '');
  V.chatLinks = (lead, prefs = {}, text = '') => {
    const c = lead.contacts || {};
    const out = [];
    const wa = V.digits(c.whatsapp) || (c.phones || []).map(V.digits).find((p) => /^79\d{9}$/.test(p)) || '';
    if (wa) {
      const t = text ? `&text=${encodeURIComponent(text)}` : '';
      out.push({ ch: 'wa', name: 'WhatsApp', url: prefs.waApp ? `whatsapp://send?phone=${wa}${t}` : `https://web.whatsapp.com/send?phone=${wa}${t}`, guess: !c.whatsapp });
    }
    if (c.telegram) {
      const handle = String(c.telegram).replace(/^@/, '');
      out.push({ ch: 'tg', name: 'Telegram', url: prefs.tgApp ? `tg://resolve?domain=${handle}` : `https://web.telegram.org/k/#@${handle}` });
    }
    if (c.vk) out.push({ ch: 'vk', name: 'VK', url: /^https?:/.test(c.vk) ? c.vk : `https://vk.com/${String(c.vk).replace(/^@/, '')}` });
    if (c.max) out.push({ ch: 'max', name: 'MAX', url: /^https?:/.test(c.max) ? c.max : `https://max.ru/${c.max}` });
    return out;
  };
})();
