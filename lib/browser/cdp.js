// Управление настоящим (не headless) браузером Edge/Chrome через Chrome DevTools Protocol.
// Без npm-зависимостей: запуск через child_process, общение через глобальный WebSocket (Node 22+).
// Окно по умолчанию стоит за пределами экрана, чтобы работать тихо; showWindow() выводит его,
// когда человеку нужно что-то сделать самому (например, пройти проверку «я не робот»).
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

// Тот же путь, что DATA_DIR в lib/store.js. Сам store.js здесь не импортируем: у него есть
// побочный эффект (перезапись db.json при выходе), опасный для тестовых скриптов.
// lib/paths.js без побочных эффектов; при запуске из Vitrina.exe это data рядом с exe.
import { DATA_DIR } from '../paths.js';
export const PROFILE_DIR = process.env.VITRINA_BROWSER_PROFILE || path.join(DATA_DIR, 'browser-profile');

const CANDIDATES = [
  process.env.VITRINA_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  // macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Yandex.app/Contents/MacOS/Yandex',
  process.env.HOME && path.join(process.env.HOME, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
  // Linux
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/microsoft-edge',
  '/usr/bin/microsoft-edge-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/usr/bin/yandex-browser',
].filter(Boolean);

const OFFSCREEN = { left: -32000, top: -32000 };
const VISIBLE = { left: 80, top: 40, width: 1280, height: 900 };

export const sleep = (ms, signal) =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener?.('abort', done);
      resolve();
    }
    signal?.addEventListener?.('abort', done, { once: true });
  });

export function findBrowserExe() {
  // VITRINA_BROWSER читаем заново при каждом запуске: сервер меняет её, когда в настройках выбирают браузер
  for (const p of [process.env.VITRINA_BROWSER, ...CANDIDATES].filter(Boolean)) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {}
  }
  return null;
}

// ───────── соединение ─────────

class Connection {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Set(); // (msg) => void
    this.closed = false;
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) p.reject(Object.assign(new Error(`${p.method}: ${msg.error.message}`), { cdp: msg.error }));
        else p.resolve(msg.result || {});
        return;
      }
      for (const l of this.listeners) {
        try {
          l(msg);
        } catch {}
      }
    });
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error('Браузер закрыт'));
      }
      this.pending.clear();
      if (state.conn === this) {
        state.conn = null;
        state.ready = null;
      }
    });
  }
  send(method, params = {}, sessionId, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error('Браузер закрыт'));
    const id = ++this.seq;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method}: нет ответа за ${timeout} мс`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify(msg));
    });
  }
}

const state = { proc: null, conn: null, ready: null, port: 0, visible: false, owned: false };

async function readPort(timeoutMs) {
  const file = path.join(PROFILE_DIR, 'DevToolsActivePort');
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const [port, wsPath] = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      if (port && wsPath) {
        const ok = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) })
          .then((r) => r.ok)
          .catch(() => false);
        if (ok) return { port: Number(port), wsPath };
      }
    } catch {}
    await sleep(200);
  }
  return null;
}

async function openSocket(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('Не удалось подключиться к браузеру')), { once: true });
  });
  return new Connection(ws);
}

async function launch() {
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  // Браузер с этим профилем уже запущен (например, предыдущим процессом)? Подключаемся к нему.
  const existing = await readPort(300);
  if (existing) {
    state.port = existing.port;
    state.owned = false;
    return openSocket(`ws://127.0.0.1:${existing.port}${existing.wsPath}`);
  }
  try {
    fs.rmSync(path.join(PROFILE_DIR, 'DevToolsActivePort'), { force: true });
  } catch {}
  const exe = findBrowserExe();
  if (!exe) throw new Error('Не найден Microsoft Edge или Google Chrome. Установите один из них.');
  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${PROFILE_DIR}`,
    ...(process.env.VITRINA_OFFLINE === '1' ? [
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
      '--proxy-server=http://127.0.0.1:1', '--proxy-bypass-list=localhost;127.0.0.1'
    ] : []),
    '--no-first-run',
    '--no-default-browser-check',
    '--lang=ru-RU',
    '--accept-lang=ru-RU,ru',
    `--window-size=${VISIBLE.width},${VISIBLE.height}`,
    `--window-position=${OFFSCREEN.left},${OFFSCREEN.top}`,
    // окно за пределами экрана не должно «засыпать»
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-features=CalculateNativeWinOcclusion,msEdgeStartupBoost,Translate',
    '--disable-sync',
    '--no-service-autorun',
    '--password-store=basic',
    'about:blank',
  ];
  const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: false });
  proc.on('exit', () => {
    if (state.proc === proc) state.proc = null;
  });
  state.proc = proc;
  state.owned = true;
  const info = await readPort(20000);
  if (!info) {
    killProc();
    throw new Error('Браузер не запустился (нет DevToolsActivePort). Закройте окна Edge/Chrome с профилем Витрины и попробуйте снова.');
  }
  state.port = info.port;
  return openSocket(`ws://127.0.0.1:${info.port}${info.wsPath}`);
}

function killProc() {
  const p = state.proc;
  state.proc = null;
  if (!p || p.exitCode !== null) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else p.kill('SIGKILL');
  } catch {}
}

process.on('exit', killProc);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  try {
    process.on(sig, () => {
      killProc();
      // если больше никто не слушает сигнал, ведём себя как по умолчанию
      if (process.listenerCount(sig) <= 1) process.exit(128 + 2);
    });
  } catch {}
}

/** Подключение к браузеру (запускает его при необходимости). */
export async function getBrowser() {
  if (state.conn && !state.conn.closed) return state.conn;
  // браузер закрыли руками или он упал: запускаем заново, а не возвращаем мёртвое соединение
  if (state.conn?.closed) {
    state.conn = null;
    state.ready = null;
  }
  if (!state.ready) {
    state.ready = launch().then(
      (c) => (state.conn = c),
      (e) => {
        state.ready = null;
        throw e;
      },
    );
  }
  return state.ready;
}

export async function closeBrowser() {
  const c = state.conn;
  state.conn = null;
  state.ready = null;
  if (c && !c.closed) {
    try {
      if (state.owned) await c.send('Browser.close', {}, undefined, 3000);
    } catch {}
    try {
      c.ws.close();
    } catch {}
  }
  if (state.owned) {
    await sleep(300);
    killProc();
  }
}

export const isOpen = () => !!state.conn && !state.conn.closed;
/** Закрыть браузер, если в нём остались только пустые вкладки (никто им не пользуется). */
export async function closeIfIdle() {
  if (!isOpen() || !state.owned || state.visible) return false;
  const { targetInfos } = await state.conn.send('Target.getTargets');
  if (targetInfos.some((t) => t.type === 'page' && !/^(about:blank|(edge|chrome):\/\/newtab\/?)$/.test(t.url))) return false;
  await closeBrowser();
  return true;
}

// ───────── окно ─────────

let lastTargetId = null;

async function windowId(targetId) {
  const c = await getBrowser();
  if (!targetId) {
    const { targetInfos } = await c.send('Target.getTargets');
    targetId = (targetInfos.find((t) => t.type === 'page') || {}).targetId;
  }
  if (!targetId) return null;
  const r = await c.send('Browser.getWindowForTarget', { targetId });
  return r.windowId;
}

export async function showWindow(page) {
  const c = await getBrowser();
  const id = await windowId(page?.targetId || lastTargetId);
  if (id == null) return;
  await c.send('Browser.setWindowBounds', { windowId: id, bounds: { windowState: 'normal' } }).catch(() => {});
  await c.send('Browser.setWindowBounds', { windowId: id, bounds: { ...VISIBLE } }).catch(() => {});
  // окно могло остаться за краем экрана (Edge иногда не принимает новые координаты): тогда разворачиваем его
  const b = await c.send('Browser.getWindowForTarget', { targetId: page?.targetId || lastTargetId }).catch(() => null);
  if (!b?.bounds || b.bounds.left < -1000 || b.bounds.top < -1000 || b.bounds.windowState === 'minimized') {
    await c.send('Browser.setWindowBounds', { windowId: id, bounds: { windowState: 'maximized' } }).catch(() => {});
  }
  if (page) await page.send('Page.bringToFront').catch(() => {});
  state.visible = true;
}

export async function hideWindow(page) {
  const c = await getBrowser();
  const id = await windowId(page?.targetId || lastTargetId);
  if (id == null) return;
  await c.send('Browser.setWindowBounds', { windowId: id, bounds: { windowState: 'normal' } }).catch(() => {});
  await c.send('Browser.setWindowBounds', { windowId: id, bounds: { ...OFFSCREEN, width: VISIBLE.width, height: VISIBLE.height } }).catch(() => {});
  state.visible = false;
}

export const isWindowVisible = () => state.visible;

// ───────── вкладка ─────────

export class Page {
  constructor(conn, targetId, sessionId) {
    this.conn = conn;
    this.targetId = targetId;
    this.sessionId = sessionId;
    this.handlers = new Map(); // method -> Set(fn)
    this.closed = false;
    this._listener = (msg) => {
      if (msg.sessionId !== this.sessionId || !msg.method) return;
      const set = this.handlers.get(msg.method);
      if (set) for (const fn of [...set]) fn(msg.params || {});
    };
    conn.listeners.add(this._listener);
  }
  send(method, params = {}, timeout) {
    return this.conn.send(method, params, this.sessionId, timeout);
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, new Set());
    this.handlers.get(method).add(fn);
    return () => this.handlers.get(method)?.delete(fn);
  }
  once(method, predicate = () => true, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const off = this.on(method, (p) => {
        if (!predicate(p)) return;
        off();
        clearTimeout(t);
        resolve(p);
      });
      const t = setTimeout(() => {
        off();
        reject(new Error(`Не дождались ${method}`));
      }, timeout);
    });
  }

  /** Выполнить JS в странице и вернуть значение (JSON-сериализуемое). */
  async evaluate(expression, { timeout = 30000 } = {}) {
    const src = typeof expression === 'function' ? `(${expression})()` : expression;
    const r = await this.send('Runtime.evaluate', { expression: src, returnByValue: true, awaitPromise: true, userGesture: true }, timeout);
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error(`JS: ${d.exception?.description || d.text || 'ошибка'}`.slice(0, 400));
    }
    return r.result?.value;
  }

  /** Ждать, пока выражение станет истинным. Возвращает значение или null по таймауту. */
  async waitFor(expression, { timeout = 15000, interval = 300, signal } = {}) {
    const end = Date.now() + timeout;
    while (Date.now() < end && !signal?.aborted && !this.closed) {
      try {
        const v = await this.evaluate(expression, { timeout: 5000 });
        if (v) return v;
      } catch {}
      await sleep(interval, signal);
    }
    return null;
  }

  /** Перейти по адресу и дождаться загрузки документа. */
  async navigate(url, { timeout = 45000, waitUntil = 'load' } = {}) {
    const ev = waitUntil === 'domcontentloaded' ? 'Page.domContentEventFired' : 'Page.loadEventFired';
    const loaded = this.once(ev, () => true, timeout).catch(() => null);
    const r = await this.send('Page.navigate', { url }, timeout);
    if (r.errorText && !/ERR_ABORTED/.test(r.errorText)) throw new Error(`Не открылась страница: ${r.errorText}`);
    await loaded;
    return r;
  }

  async url() {
    return this.evaluate('location.href').catch(() => '');
  }

  /**
   * Перехват ответов сети. pattern — RegExp или функция (url, response) => bool.
   * onBody(body: string, response, url) вызывается для каждого подходящего ответа.
   * Возвращает функцию отписки.
   */
  captureResponses(pattern, onBody) {
    const match = typeof pattern === 'function' ? pattern : (u) => pattern.test(u);
    const wanted = new Map();
    const off1 = this.on('Network.responseReceived', (p) => {
      const url = p.response?.url || '';
      if (match(url, p.response)) wanted.set(p.requestId, p.response);
    });
    const off2 = this.on('Network.loadingFinished', async (p) => {
      const resp = wanted.get(p.requestId);
      if (!resp) return;
      wanted.delete(p.requestId);
      try {
        const b = await this.send('Network.getResponseBody', { requestId: p.requestId }, 15000);
        const body = b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body;
        onBody(body, resp, resp.url);
      } catch {}
    });
    const off3 = this.on('Network.loadingFailed', (p) => wanted.delete(p.requestId));
    return () => {
      off1();
      off2();
      off3();
    };
  }

  /** Прокрутить элемент (CSS-селектор) колесом мыши над его центром — как человек. */
  async scrollElement(selector, { dy = 700 } = {}) {
    const box = await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 400) };
    })()`);
    if (!box) return false;
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x, y: box.y, deltaX: 0, deltaY: dy });
    return true;
  }

  async click(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this.conn.listeners.delete(this._listener);
    if (lastTargetId === this.targetId) lastTargetId = null;
    try {
      await this.conn.send('Target.closeTarget', { targetId: this.targetId }, undefined, 5000);
    } catch {}
  }
}

/** Новая вкладка с включёнными Page/Network/Runtime. */
export async function newPage() {
  const c = await getBrowser();
  // переиспользуем пустую стартовую вкладку, чтобы не плодить окна
  let targetId;
  const { targetInfos } = await c.send('Target.getTargets');
  const blank = targetInfos.find((t) => t.type === 'page' && t.url === 'about:blank' && !t.attached);
  if (blank) targetId = blank.targetId;
  else {
    const hasPage = targetInfos.some((t) => t.type === 'page');
    const r = await c.send('Target.createTarget', { url: 'about:blank', newWindow: !hasPage });
    targetId = r.targetId;
  }
  const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
  const page = new Page(c, targetId, sessionId);
  await Promise.all([
    page.send('Page.enable'),
    page.send('Runtime.enable'),
    page.send('Network.enable', { maxResourceBufferSize: 20e6, maxTotalBufferSize: 100e6 }),
  ]);
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await page.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
  lastTargetId = targetId;
  if (!state.visible) await hideWindow(page).catch(() => {});
  return page;
}

// ───────── проверка «я не робот» (никогда не проходим её сами) ─────────

/**
 * Если страница показывает капчу (isCaptchaExpr истинно), показываем окно человеку и ждём,
 * пока он сам её пройдёт. Возвращает true, если капчи нет или её прошли; иначе бросает ошибку.
 */
export async function waitForHuman(page, { isCaptchaExpr, onStatus, signal, message, timeoutMs = 180000, site = 'Сайт', quiet = false }) {
  const isCaptcha = async () => !!(await page.evaluate(isCaptchaExpr).catch(() => false));
  if (!(await isCaptcha())) return true;
  // фоновая работа: окном не отвлекаем, просто прекращаем
  if (quiet) throw Object.assign(new Error(`${site} просит подтвердить, что вы не робот`), { blocked: true });
  await showWindow(page).catch(() => {});
  onStatus?.({ type: 'captcha', message: message || `${site} просит подтвердить, что вы не робот. Пройдите проверку в открывшемся окне браузера` });
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (signal?.aborted) break;
    await sleep(1500, signal);
    if (!(await isCaptcha())) {
      await sleep(1500, signal);
      await hideWindow(page).catch(() => {});
      onStatus?.({ type: 'captcha-solved', message: 'Проверка пройдена, продолжаю поиск' });
      return true;
    }
  }
  await hideWindow(page).catch(() => {});
  if (signal?.aborted) throw Object.assign(new Error('Поиск остановлен'), { name: 'AbortError' });
  throw new Error(`${site} не пустил без проверки «я не робот», а её не прошли за ${Math.round(timeoutMs / 60000)} мин. Запустите поиск снова и пройдите проверку в окне браузера.`);
}
