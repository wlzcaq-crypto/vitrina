// Выполняется в самой странице карт (world: MAIN) до её скриптов.
// Ничего не меняет в работе страницы: только читает копии ответов карт о заведениях
// (те же, что видит человек) и передаёт их скрипту расширения.
//
// Важно, чтобы карта этого не заметила:
// - fetch, XMLHttpRequest и history обёрнуты через Proxy: для страницы они остаются «родными»
//   (тот же toString, тот же this, те же ошибки);
// - смотрим только ответы поиска заведений, а не данные самой карты (стили, тайлы, слои);
// - тяжёлый разбор откладывается на свободное время и пропускает слишком большие ответы;
// - данные уходят строкой через своё событие, а не через window.postMessage, который слушает и сама карта.
(() => {
  if (window.__vitrinaHook) return;
  Object.defineProperty(window, '__vitrinaHook', { value: 1, enumerable: false });
  const SITE = /(^|\.)2gis\./.test(location.hostname) ? '2gis' : 'yandex';
  const want =
    SITE === 'yandex'
      ? (u) => /\/maps\/api\/(search|business)\b/.test(u)
      : (u) => /catalog\.api\.2gis\.[a-z]+\/3\.0\/items(\/byid)?\?/.test(u);
  const MAX = 4e6; // больше 4 МБ не разбираем
  const EV = 'vitrina:data';
  const emit = (obj) => {
    try {
      document.dispatchEvent(new CustomEvent(EV, { detail: JSON.stringify(obj) }));
    } catch {}
  };

  // Яндекс: заведения лежат в объектах { type: 'business', id, title, ... }
  function yaWalk(j, out, depth) {
    if (!j || typeof j !== 'object' || depth > 7 || out.length > 300) return;
    if (Array.isArray(j)) {
      // массивы чисел и строк (геометрия и т.п.) не обходим
      if (!j.length || typeof j[0] !== 'object') return;
      for (let i = 0; i < j.length && i < 500; i++) yaWalk(j[i], out, depth + 1);
      return;
    }
    if (j.type === 'business' && j.id && (j.title || j.shortTitle)) {
      out.push(j);
      return;
    }
    for (const k in j) {
      const v = j[k];
      if (v && typeof v === 'object') yaWalk(v, out, depth + 1);
    }
  }
  function handle(text) {
    if (!text || text.length < 20 || text.length > MAX || (text[0] !== '{' && text[0] !== '[')) return;
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      return;
    }
    let items;
    if (SITE === 'yandex') {
      items = [];
      yaWalk(j, items, 0);
    } else items = (j?.result?.items || []).filter((it) => it && it.type === 'branch' && it.id);
    if (items.length) emit({ type: 'items', items });
  }
  const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 50));
  const urlOf = (input) => {
    try {
      return typeof input === 'string' ? input : input && typeof input.url === 'string' ? input.url : String(input || '');
    } catch {
      return '';
    }
  };

  // fetch
  try {
    const ofetch = window.fetch;
    if (typeof ofetch === 'function') {
      window.fetch = new Proxy(ofetch, {
        apply(target, self, args) {
          const p = Reflect.apply(target, self, args);
          try {
            const u = urlOf(args[0]);
            if (u && want(u))
              p.then((r) => {
                try {
                  if (!r || !r.ok) return;
                  const len = Number(r.headers.get('content-length') || 0);
                  if (len > MAX) return;
                  r.clone()
                    .text()
                    .then((t) => later(() => handle(t)))
                    .catch(() => {});
                } catch {}
              }, () => {});
          } catch {}
          return p;
        },
      });
    }
  } catch {}

  // XMLHttpRequest
  try {
    const XP = XMLHttpRequest.prototype;
    const urls = new WeakMap();
    XP.open = new Proxy(XP.open, {
      apply(target, self, args) {
        try {
          urls.set(self, String(args[1] || ''));
        } catch {}
        return Reflect.apply(target, self, args);
      },
    });
    XP.send = new Proxy(XP.send, {
      apply(target, self, args) {
        try {
          const u = urls.get(self);
          if (u && want(u))
            self.addEventListener('load', () => {
              try {
                if (self.status < 200 || self.status >= 300) return;
                const rt = self.responseType;
                if (rt === '' || rt === 'text') {
                  const t = self.responseText;
                  later(() => handle(t));
                } else if (rt === 'json' && self.response) {
                  const o = self.response;
                  later(() => handle(JSON.stringify(o)));
                }
              } catch {}
            });
        } catch {}
        return Reflect.apply(target, self, args);
      },
    });
  } catch {}

  // переходы внутри карты (страница не перезагружается)
  try {
    for (const k of ['pushState', 'replaceState']) {
      history[k] = new Proxy(history[k], {
        apply(target, self, args) {
          const r = Reflect.apply(target, self, args);
          setTimeout(() => emit({ type: 'nav' }), 0);
          return r;
        },
      });
    }
  } catch {}

  // первая порция данных лежит прямо в странице
  function initial() {
    try {
      if (SITE === 'yandex') {
        for (const s of document.querySelectorAll('script.state-view')) {
          if (s.textContent.length > MAX * 2) continue;
          const out = [];
          try {
            yaWalk(JSON.parse(s.textContent), out, 0);
          } catch {}
          if (out.length) emit({ type: 'items', items: out });
        }
      } else {
        const ent = window.initialState?.data?.entity?.profile || {};
        const out = [];
        for (const k in ent) {
          const d = ent[k]?.data;
          if (d && d.type === 'branch' && d.id) out.push(d);
          if (out.length > 300) break;
        }
        if (out.length) emit({ type: 'items', items: out });
      }
    } catch {}
  }
  const onLoad = () => setTimeout(() => later(initial), 300);
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad, { once: true });
  // скрипт расширения мог загрузиться позже: по запросу отдаём начальные данные ещё раз
  document.addEventListener('vitrina:want-initial', () => later(initial));
})();
