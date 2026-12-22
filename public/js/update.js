// Обновления программы: строка версии внизу боковой панели и плашка «Вышла версия X»
// (кнопка сразу под заголовком, описание в 3 строки, чтобы кнопку не съедало в маленьком окне)
// с кнопками «Скачать обновление» → «Установить и перезапустить». Сервер: lib/updater.js.
import { api, toast, esc } from './util.js';
import { openTerms } from './terms.js';

let st = null;
let timer = null;

const CSS = `
.upd{margin:8px 2px 0;display:grid;gap:8px}
.upd-card{border:1px solid rgba(232,163,61,.35);background:linear-gradient(180deg,rgba(232,163,61,.10),rgba(232,163,61,.03));border-radius:10px;padding:10px 10px 11px;display:grid;gap:8px;animation:updIn .35s var(--ease,ease) both}
.upd-card b{font-weight:600;color:var(--t1);font-size:13px;line-height:18px}
.upd-card small{color:var(--t2);font-size:12px;line-height:16px}
.upd-card .upd-notes{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
@media (max-height:760px){.upd-card .upd-notes{display:none}}
.upd-card .btn{width:100%}
.upd-bar{height:6px;border-radius:6px;background:var(--raised);overflow:hidden}
.upd-bar i{display:block;height:100%;background:var(--accent);border-radius:6px;transition:width .3s ease}
.upd-ver{display:flex;align-items:center;gap:6px;font-size:12px;line-height:16px;color:var(--t3);background:none;border:0;padding:2px 8px;cursor:pointer;text-align:left;border-radius:6px}
.upd-ver:hover{color:var(--t1);background:rgba(237,237,237,.04)}
.upd-card a{color:var(--accent);font-size:12px}

.hist{width:min(640px,calc(100vw - 32px))}
.hist-h{display:flex;align-items:center;justify-content:space-between;gap:12px}
.hist-list{display:grid;gap:14px;max-height:calc(100vh - 220px);overflow:auto;padding-right:4px}
.hist-v{border:1px solid var(--line);border-radius:12px;padding:14px 16px;background:var(--card);display:grid;gap:8px}
.hist-v.cur{border-color:rgba(232,163,61,.45)}
.hist-v.new{border-color:rgba(232,163,61,.7);background:linear-gradient(180deg,rgba(232,163,61,.10),rgba(232,163,61,.02))}
.hist-top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.hist-top b{font:600 15px/20px var(--sans);color:var(--t1)}
.hist-top time{font:400 12px/16px var(--mono,monospace);color:var(--t3)}
.hist-tag{font-size:11px;line-height:16px;padding:1px 8px;border-radius:20px;background:rgba(232,163,61,.15);color:var(--accent)}
.hist-v p{color:var(--t1);font-size:13px;line-height:19px;margin:0}
.hist-v ul{margin:0;padding-left:18px;display:grid;gap:4px}
.hist-v li{color:var(--t2);font-size:13px;line-height:19px}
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
  if (st.needKey) card = '<div class="upd-card"><b>Обновления по ключу</b><small>Введите ключ доступа, и новые версии будут приходить.</small><a class="btn acc sm" href="#/settings?s=app">Ввести ключ</a></div>';
  if (st.available && l) {
    const notes = esc((l.notes || '').replace(/[#*_`>]/g, '').trim().split('\n').map((x) => x.replace(/^\s*[-•+]\s*/, '').trim()).filter(Boolean)[0] || '');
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
          : `<small>Файл скачан. Поставьте его вручную${l.url ? ' со страницы релиза' : ', он лежит в папке data/updates'}.</small>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">Открыть страницу релиза</a>` : ''}`;
    } else {
      const direct = l.asset?.url ? `<a href="${esc(l.asset.url)}" target="_blank" rel="noopener">Скачать установщик через браузер</a>` : '';
      body = `${d.state === 'error' ? `<small>${esc(d.error)}</small>` : ''}<button class="btn acc sm" data-u="download">${d.state === 'error' ? 'Скачать ещё раз' : 'Скачать обновление'}</button><small>Скачивая, вы принимаете <a href="#" data-u="terms">условия пользования</a>.</small>${d.state === 'error' ? direct : ''}`;
    }
    card = `<div class="upd-card"><b>Вышла версия ${esc(l.version)}</b>${body}${notes ? `<small class="upd-notes">${notes}</small>` : ''}<a href="#" data-u="history">Что нового</a></div>`;
  }
  const title = st.checking ? 'Проверяю…' : st.error ? st.error : st.checkedAt ? `Проверено в ${new Date(st.checkedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}. Нажмите, чтобы проверить ещё раз` : 'Проверить обновления';
  el.innerHTML = `${card}<button class="upd-ver" data-u="history" title="${esc(title)}. История обновлений">Версия ${esc(st.current)}${st.checking ? ' · проверяю…' : !st.available && st.checkedAt && !st.error ? ' · последняя' : ''} · история</button>`;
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
  if (act === 'history') {
    e.preventDefault();
    return openHistory();
  }
  if (act === 'terms') {
    e.preventDefault();
    return openTerms();
  }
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

// ───────── история обновлений: public/changelog.md (лежит внутри программы) + новый релиз с GitHub ─────────

function parseChangelog(md) {
  const out = [];
  let cur = null;
  for (const raw of String(md || '').split(/\r?\n/)) {
    const line = raw.trimEnd();
    const h = line.match(/^##\s+v?(\d+\.\d+\.\d+)\s*(?:[·—-]\s*(.+))?$/);
    if (h) {
      cur = { version: h[1], date: (h[2] || '').trim(), lines: [] };
      out.push(cur);
    } else if (cur && line.trim()) cur.lines.push(line.trim());
  }
  return out;
}

function notesHtml(lines) {
  let html = '';
  let inList = false;
  for (const l of lines) {
    const li = l.match(/^[-*•]\s+(.*)$/);
    if (li && !inList) (html += '<ul>'), (inList = true);
    if (!li && inList) (html += '</ul>'), (inList = false);
    html += li ? `<li>${esc(li[1])}</li>` : `<p>${esc(l.replace(/^#+\s*/, ''))}</p>`;
  }
  return html + (inList ? '</ul>' : '');
}

const cmpV = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};
const fmtDate = (d) => {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : esc(d || '');
};

async function openHistory() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `<div class="modal-w on"><div class="modal hist" role="dialog" aria-modal="true" aria-label="История обновлений"><div class="hist-h"><h2>История обновлений</h2><button class="btn ghost sm" data-hclose>Закрыть</button></div><div class="hist-list"><p class="muted small">Загружаю…</p></div><div class="row"><button class="btn sm" data-hcheck>Проверить обновления</button>${st?.closed || st?.needKey ? '' : '<a class="small" href="https://github.com/wlzcaq-crypto/vitrina/releases" target="_blank" rel="noopener">Все релизы на GitHub</a>'}</div></div></div>`;
  const w = root.firstElementChild;
  const close = () => (root.innerHTML = '');
  w.addEventListener('mousedown', (e) => e.target === w && close());
  w.querySelector('[data-hclose]').addEventListener('click', close);
  w.querySelector('[data-hcheck]').addEventListener('click', async (e) => {
    e.target.disabled = true;
    try {
      st = await api('/api/update/check', { method: 'POST' });
      render();
      toast(st.available ? `Вышла версия ${st.latest.version}` : st.error || `У вас последняя версия ${st.current}`, st.error ? 'err' : '');
      if (st.available) fill();
    } catch (err) {
      toast(err.message, 'err');
    }
    e.target.disabled = false;
  });
  let list = [];
  try {
    const r = await fetch('/changelog.md', { cache: 'no-store' });
    if (r.ok) list = parseChangelog(await r.text());
  } catch {}
  const fill = () => {
    const items = [...list];
    const l = st?.latest;
    if (l?.version && !items.some((x) => x.version === l.version)) items.unshift({ version: l.version, date: l.published, lines: String(l.notes || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean) });
    items.sort((a, b) => cmpV(b.version, a.version));
    const cur = st?.current || '';
    const box = w.querySelector('.hist-list');
    if (!items.length) {
      box.innerHTML = '<p class="muted small">Историю не удалось загрузить.</p>';
      return;
    }
    box.innerHTML = items
      .map((x) => {
        const isCur = x.version === cur;
        const isNew = cur && cmpV(x.version, cur) > 0;
        const tag = isCur ? '<span class="hist-tag">у вас</span>' : isNew ? '<span class="hist-tag">новая</span>' : '';
        return `<article class="hist-v ${isCur ? 'cur' : ''} ${isNew ? 'new' : ''}"><div class="hist-top"><b>Версия ${esc(x.version)}</b>${x.date ? `<time>${fmtDate(x.date)}</time>` : ''}${tag}</div>${notesHtml(x.lines)}</article>`;
      })
      .join('');
  };
  fill();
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
