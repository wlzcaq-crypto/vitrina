// Обновления программы: строка версии внизу боковой панели и плашка «Вышла версия X»
// с кнопками «Скачать обновление» → «Установить и перезапустить». Сервер: lib/updater.js.
import { api, toast, esc } from './util.js';

let st = null;
let timer = null;

const CSS = `
.upd{margin:8px 2px 0;display:grid;gap:8px}
.upd-card{border:1px solid rgba(232,163,61,.35);background:linear-gradient(180deg,rgba(232,163,61,.10),rgba(232,163,61,.03));border-radius:10px;padding:10px 10px 11px;display:grid;gap:8px;animation:updIn .35s var(--ease,ease) both}
.upd-card b{font-weight:600;color:var(--t1);font-size:13px;line-height:18px}
.upd-card small{color:var(--t2);font-size:12px;line-height:16px}
.upd-card .btn{width:100%}
.upd-bar{height:6px;border-radius:6px;background:var(--raised);overflow:hidden}
.upd-bar i{display:block;height:100%;background:var(--accent);border-radius:6px;transition:width .3s ease}
.upd-ver{display:flex;align-items:center;gap:6px;font-size:12px;line-height:16px;color:var(--t3);background:none;border:0;padding:2px 8px;cursor:pointer;text-align:left;border-radius:6px}
.upd-ver:hover{color:var(--t1);background:rgba(237,237,237,.04)}
.upd-card a{color:var(--accent);font-size:12px}
@keyframes updIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (max-width:900px){.upd{display:none}}`;

const mb = (n) => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1);

function host() {
  let el = document.getElementById('upd');
  if (el) return el;
  const side = document.querySelector('.side');
  if (!side) return null;
  el = document.createElement('div');
  el.id = 'upd';
  el.className = 'upd';
  const foot = document.getElementById('side-foot');
  if (foot) foot.after(el);
  else side.append(el);
  el.addEventListener('click', onClick);
  return el;
}

function render() {
  const el = host();
  if (!el || !st) return;
  const d = st.download || {};
  const l = st.latest;
  let card = '';
  if (st.available && l) {
    const notes = esc((l.notes || '').replace(/[#*_`>]/g, '').trim().split('\n').map((x) => x.replace(/^\s*[-•+]\s*/, '').trim()).filter(Boolean).slice(0, 3).join(' · '));
    let body;
    if (st.installing) body = `<small>Ставлю обновление, Витрина сейчас закроется и откроется снова…</small>`;
    else if (d.state === 'loading') {
      const pct = d.total ? Math.round((d.got / d.total) * 100) : 0;
      body = `<div class="upd-bar"><i style="width:${pct}%"></i></div><small>Скачиваю: ${mb(d.got)} из ${d.total ? mb(d.total) : '?'} МБ${d.via === 'curl' ? ' (запасной способ)' : ''}</small>`;
    } else if (d.state === 'done') {
      body = st.installKind === 'open'
        ? `<button class="btn acc sm" data-u="install">Открыть установщик</button><small>Система попросит пароль, после установки перезапустите Витрину.</small>`
        : st.canInstall
          ? `<button class="btn acc sm" data-u="install">Установить и перезапустить</button>`
          : `<small>Файл скачан. Поставьте его вручную со страницы релиза.</small><a href="${esc(l.url)}" target="_blank" rel="noopener">Открыть страницу релиза</a>`;
    } else {
      const direct = l.asset?.url ? `<a href="${esc(l.asset.url)}" target="_blank" rel="noopener">Скачать установщик через браузер</a>` : '';
      body = `${d.state === 'error' ? `<small>${esc(d.error)}</small>` : ''}<button class="btn acc sm" data-u="download">${d.state === 'error' ? 'Скачать ещё раз' : 'Скачать обновление'}</button>${d.state === 'error' ? direct : ''}`;
    }
    card = `<div class="upd-card"><b>Вышла версия ${esc(l.version)}</b>${notes ? `<small>${notes}</small>` : ''}${body}<a href="${esc(l.url)}" target="_blank" rel="noopener">Что нового</a></div>`;
  }
  const title = st.checking ? 'Проверяю…' : st.error ? st.error : st.checkedAt ? `Проверено в ${new Date(st.checkedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}. Нажмите, чтобы проверить ещё раз` : 'Проверить обновления';
  el.innerHTML = `${card}<button class="upd-ver" data-u="check" title="${esc(title)}">Версия ${esc(st.current)}${st.checking ? ' · проверяю…' : !st.available && st.checkedAt && !st.error ? ' · последняя' : ''}</button>`;
}

async function refresh() {
  try {
    st = await api('/api/update');
    render();
  } catch {}
  clearTimeout(timer);
  const busy = st && (st.checking || st.download?.state === 'loading');
  timer = setTimeout(refresh, busy ? 700 : 60000);
}

async function onClick(e) {
  const b = e.target.closest('[data-u]');
  if (!b) return;
  const act = b.dataset.u;
  b.disabled = true;
  try {
    if (act === 'check') {
      st = { ...st, checking: true };
      render();
      st = await api('/api/update/check', { method: 'POST' });
      if (!st.available) toast(st.error ? st.error : `У вас последняя версия ${st.current}`, st.error ? 'err' : '');
    } else if (act === 'download') {
      st = await api('/api/update/download', { method: 'POST' });
    } else if (act === 'install') {
      st = await api('/api/update/install', { method: 'POST' });
      if (st.installKind === 'open') toast('Открываю установщик пакетов');
    }
  } catch (err) {
    toast(err.message, 'err');
  }
  render();
  refresh();
}

export function initUpdate() {
  if (!document.getElementById('upd-css')) {
    const s = document.createElement('style');
    s.id = 'upd-css';
    s.textContent = CSS;
    document.head.append(s);
  }
  refresh();
}
