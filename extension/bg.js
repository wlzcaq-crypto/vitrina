// Фоновый скрипт расширения: находит запущенную Витрину на этом компьютере (localhost),
// передаёт ей запросы со страниц, открывает чаты и показывает на значке, кому пора напомнить.
const PORTS = [4173, 4174, 4175, 4176, 4177, 4178, 4179, 4180, 4181, 4182, 4183, 4185, 4190];
const DEFAULT_PREFS = { panel: true, badges: true, chat: true, waPrefill: true, waApp: false, tgApp: false };
let base = '';
let lastPing = null;

async function prefs() {
  const o = await chrome.storage.local.get('prefs');
  return { ...DEFAULT_PREFS, ...(o.prefs || {}) };
}

async function tryPort(port, ms = 900) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/ext/ping`, { headers: { 'x-vitrina-ext': '1' }, signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.app === 'vitrina' ? j : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// Ищем Витрину: сначала на прошлом порту, потом на остальных (программа на Tauri берёт свободный порт с 4173)
let finding = null;
async function findServer() {
  if (finding) return finding;
  finding = (async () => {
    const saved = (await chrome.storage.local.get('port')).port;
    if (saved) {
      const j = await tryPort(saved);
      if (j) return setBase(saved, j);
    }
    const found = await Promise.all(PORTS.filter((p) => p !== saved).map(async (p) => [p, await tryPort(p)]));
    const hit = found.find(([, j]) => j);
    if (hit) return setBase(hit[0], hit[1]);
    base = '';
    lastPing = null;
    return null;
  })();
  try {
    return await finding;
  } finally {
    finding = null;
  }
}
function setBase(port, j) {
  base = `http://127.0.0.1:${port}`;
  lastPing = j;
  chrome.storage.local.set({ port });
  return j;
}

async function api(path, method = 'GET', body) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!base && !(await findServer())) return { ok: false, offline: true, error: 'Витрина не запущена. Откройте программу на компьютере' };
    try {
      const r = await fetch(base + path, {
        method,
        headers: { 'x-vitrina-ext': '1', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
      const j = await r.json().catch(() => ({}));
      if (path === '/api/ext/ping' && r.ok) {
        lastPing = j;
        paintBadge(j);
      }
      if (!r.ok) {
        if (r.status === 404 && /Нет такого метода$/.test(j.error || '')) return { ok: false, error: 'Программа Витрина устарела: запустите «Установить расширение.bat», он обновит и её' };
        return { ok: false, error: j.error || `Ошибка ${r.status}` };
      }
      return { ok: true, data: j };
    } catch (e) {
      // программа закрылась или переехала на другой порт
      base = '';
      if (attempt) return { ok: false, offline: true, error: 'Витрина не отвечает. Программа запущена?' };
    }
  }
}

// ───────── значок: сколько напоминаний пора отправить ─────────
function paintBadge(j) {
  if (!j) {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setTitle({ title: 'Витрина не запущена' });
    return;
  }
  const v = chrome.runtime.getManifest().version;
  const update = j.extVersion && cmpVer(j.extVersion, v) > 0;
  chrome.action.setBadgeBackgroundColor({ color: update ? '#196dff' : '#e8a33d' });
  if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: '#ffffff' });
  chrome.action.setBadgeText({ text: update ? '↑' : j.due ? String(Math.min(j.due, 99)) : '' });
  chrome.action.setTitle({ title: update ? 'Витрина: есть новая версия расширения' : j.due ? `Витрина: пора напомнить ${j.due}` : `Витрина: в базе ${j.total}` });
}
const cmpVer = (a, b) => {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
async function tick() {
  const r = await api('/api/ext/ping');
  if (!r.ok) paintBadge(null);
}
chrome.alarms.create('tick', { periodInMinutes: 2 });
chrome.alarms.onAlarm.addListener((a) => a.name === 'tick' && tick());
chrome.runtime.onStartup.addListener(tick);
chrome.runtime.onInstalled.addListener(async (d) => {
  const o = await chrome.storage.local.get('prefs');
  if (!o.prefs) await chrome.storage.local.set({ prefs: DEFAULT_PREFS });
  tick();
});

// ───────── вкладки ─────────
const REUSE = {
  wa: 'https://web.whatsapp.com/*',
  tg: 'https://web.telegram.org/*',
  vk: 'https://vk.com/*',
  max: 'https://web.max.ru/*',
};
async function openUrl(url, { reuse, pending } = {}) {
  if (pending?.leadId) {
    // мессенджер узнает, с каким заведением открыт чат
    const ch = pending.ch || reuse || '';
    const o = await chrome.storage.local.get('pending');
    const all = { ...(o.pending || {}), [ch]: { leadId: pending.leadId, at: Date.now() } };
    await chrome.storage.local.set({ pending: all });
  }
  if (!/^https?:/.test(url)) {
    // whatsapp:// и tg:// открываются приложениями через обычную вкладку
    const t = await chrome.tabs.create({ url, active: true });
    setTimeout(() => chrome.tabs.get(t.id).then((x) => (/^(about:blank|chrome|opera)/.test(x.url || '') || !x.url ? chrome.tabs.remove(t.id) : 0)).catch(() => {}), 4000);
    return;
  }
  if (reuse && REUSE[reuse]) {
    const [tab] = await chrome.tabs.query({ url: REUSE[reuse] });
    if (tab) {
      // Telegram открывает чат по адресу без перезагрузки; WhatsApp перезагрузится на нужный номер
      await chrome.tabs.update(tab.id, { url, active: true });
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      return;
    }
  }
  await chrome.tabs.create({ url, active: true });
}
async function openApp(hash = '') {
  if (!base) await findServer();
  if (!base) return { ok: false, offline: true };
  const url = base + '/' + hash;
  const tabs = await chrome.tabs.query({ url: ['http://127.0.0.1/*', 'http://localhost/*'] });
  const tab = tabs.find((t) => (t.url || '').startsWith(base));
  if (tab) {
    await chrome.tabs.update(tab.id, { url, active: true });
    await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  } else await chrome.tabs.create({ url });
  return { ok: true };
}

// ───────── сообщения от страниц и окна расширения ─────────
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  (async () => {
    if (m.type === 'api') return api(m.path, m.method, m.body);
    if (m.type === 'open') return openUrl(m.url, m).then(() => ({ ok: true }));
    if (m.type === 'openApp') return openApp(m.hash);
    if (m.type === 'prefs') return { ok: true, prefs: await prefs() };
    if (m.type === 'setPrefs') {
      const p = { ...(await prefs()), ...(m.prefs || {}) };
      await chrome.storage.local.set({ prefs: p });
      for (const t of await chrome.tabs.query({})) chrome.tabs.sendMessage(t.id, { type: 'prefs', prefs: p }).catch(() => {});
      return { ok: true, prefs: p };
    }
    if (m.type === 'status') {
      const j = await findServer();
      paintBadge(j);
      return { ok: !!j, ping: j, base, version: chrome.runtime.getManifest().version };
    }
    if (m.type === 'reload') {
      setTimeout(() => chrome.runtime.reload(), 100);
      return { ok: true };
    }
    return { ok: false, error: 'неизвестная команда' };
  })()
    .then(reply)
    .catch((e) => reply({ ok: false, error: e.message }));
  return true;
});

chrome.commands?.onCommand.addListener(async (cmd) => {
  if (cmd !== 'add-current') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'cmd', cmd: 'add' }).catch(() => {});
});
