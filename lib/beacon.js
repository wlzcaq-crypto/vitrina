import { wantScript } from './want.js';

// Скрипт, который вставляется в опубликованный демо-сайт.
// Сам владелец (ссылка из программы с #v-owner) не считается.
// Время считаем, только пока вкладка открыта и человек сам листает: роботы и забытые вкладки не в счёт.
function beacon(H, S) {
  try {
    var L = localStorage, d = document;
    if (location.hash.indexOf('v-owner') > -1) { L.vOwner = '1'; history.replaceState(null, '', location.pathname + location.search); }
    var own = !!L.vOwner, v = L.vVid || (L.vVid = Math.random().toString(36).slice(2, 12));
    var go = function (o) {
      o.s = S; o.v = v; var b = JSON.stringify(o);
      try { if (navigator.sendBeacon && navigator.sendBeacon(H, new Blob([b], { type: 'text/plain' }))) return; } catch (e) {}
      try { fetch(H, { method: 'POST', body: b, keepalive: true, mode: 'no-cors', headers: { 'content-type': 'text/plain' } }); } catch (e) {}
    };
    var T = 0, P = {}, act = 0, was = '', k = Math.random().toString(36).slice(2, 8), FIRST = 20, nextAt = FIRST;
    // кнопки «Хочу такой сайт» (lib/want.js) пользуются этим же каналом
    window.__vh = {
      owner: own,
      note: function (id) { P[id] = (P[id] || 0) + 1; },
      ask: function (o) { o.s = S; o.v = v; return fetch(H, { method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'text/plain' } }).then(function (r) { return r.json(); }).then(function (r) { return !!r.ok; }).catch(function () { return false; }); },
      live: function () { return fetch(H + '?s=' + encodeURIComponent(S)).then(function (r) { return r.json(); }).then(function (r) { return !!r.want; }).catch(function () { return false; }); },
    };
    if (own) return;
    go({ t: 'open', r: document.referrer.slice(0, 120) });

    var human = function (e) { if (e.isTrusted) act = Date.now(); };
    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (x) { addEventListener(x, human, { passive: true, capture: true }); });
    var where = function () {
      var y = innerHeight * 0.45, a = d.querySelectorAll('section');
      for (var i = 0; i < a.length; i++) { var r = a[i].getBoundingClientRect(); if (r.top <= y && r.bottom > y) return /^[a-z]{2,12}$/.test(a[i].id) ? a[i].id : a[i].classList.contains('hero') ? 'top' : ''; }
      return '';
    };
    var tell = function (on) {
      if (T < 3) return;
      var o = { t: 'view', k: k, d: T, p: P, on: on, y: d.documentElement.dataset.styleName || '' }, sig = JSON.stringify(o);
      if (sig !== was) { was = sig; go(o); }
    };
    if (!navigator.webdriver) setInterval(function () {
      if (d.hidden || Date.now() - act > 60000) return;
      T++;
      // пока сайт показывает себя сам (lib/tour.js), блоки листает не человек
      if (!window.__vh.tour && !d.querySelector('dialog[open]')) { var w = where(); if (w) P[w] = (P[w] || 0) + 1; }
      if (T >= nextAt) { nextAt = T * 3; tell(1); }
    }, 1000);
    d.addEventListener('visibilitychange', function () { if (d.hidden) tell(0); });
    addEventListener('pagehide', function () { tell(0); });

    var last = 0, pend = null;
    var fin = function (txt) { if (!pend) return; var f = pend; pend = null; go(txt ? { t: 'lead', text: txt.slice(0, 1500), f: f } : { t: 'lead', f: f }); };
    var wo = window.open;
    window.open = function (u) { try { var m = String(u || '').match(/[?&]text=([^&]*)/); if (pend && m) fin(decodeURIComponent(m[1].replace(/\+/g, ' '))); } catch (e) {} return wo.apply(window, arguments); };
    try { var cb = navigator.clipboard, wt = cb && cb.writeText; if (wt) cb.writeText = function (x) { if (pend) fin(String(x)); return wt.apply(cb, arguments); }; } catch (e) {}
    d.addEventListener('click', function (e) {
      // новая форма (sitegen/booking.js) отправляет заявку сама, перехват остался для демо, собранных раньше
      var t = e.target.closest && e.target.closest('[data-send]:not([data-send=site]),a[href]');
      if (!t || t.closest('.vwd,.ved,.vee') || d.documentElement.classList.contains('ved-on')) return;
      var f = t.closest('form');
      if (f && t.hasAttribute('data-send')) {
        if (Date.now() - last < 3000) return;
        last = Date.now(); var q = {};
        try { new FormData(f).forEach(function (x, n) { if (typeof x == 'string' && x.trim()) q[n] = x.slice(0, 300); }); } catch (_) {}
        var on = [].map.call(f.querySelectorAll('.chip.on'), function (c) { return c.textContent.trim(); });
        if (on.length) q.when = on.join(', ');
        // форма могла не отправиться: номер телефона не дописан
        pend = q; setTimeout(function () { if (f.matches('[data-bf]:not(.sent)')) { pend = null; last = 0; return; } fin(''); }, 600); return;
      }
      var h = t.getAttribute('href') || '', ch = /^tel:/.test(h) ? 'call' : /wa\.me|whatsapp/.test(h) ? 'wa' : /t\.me/.test(h) ? 'tg' : /vk\.com/.test(h) ? 'vk' : '';
      if (ch) go({ t: 'act', ch: ch });
    }, true);
  } catch (e) {}
}
export function beaconScript(hubUrl, slug) {
  const H = JSON.stringify(String(hubUrl).replace(/\/$/, '') + '/api/e');
  return `<script>(${beacon.toString()})(${H},${JSON.stringify(slug)});</script>`;
}

/** Маячок и кнопки для владельца. offer: wantOffer() из lib/want.js, null без кнопок. */
export function withBeacon(html, hubUrl, slug, offer = null) {
  if (!hubUrl || !slug || !html) return html;
  const tag = beaconScript(hubUrl, slug) + wantScript(offer);
  return html.includes('</body>') ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => tag + '</body>') : html + tag;
}
