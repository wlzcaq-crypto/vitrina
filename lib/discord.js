// Статус в Discord: «Играет в Storefront Tycoon · Делает деньги прямо сейчас».
// Discord Rich Presence через локальный канал Discord (IPC), без библиотек и без интернета:
// Windows — именованный канал \\?\pipe\discord-ipc-N, Linux/macOS — сокет discord-ipc-N во временной папке.
// Название «игры» берётся из приложения в Discord Developer Portal: его ID вставляется в Настройках.
// Discord не запущен — тихо пробуем снова раз в 30 секунд. Ошибки только в журнал, программе они не мешают.
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';

export const GAME_NAME = 'Storefront Tycoon';
const RETRY_MS = 30e3;
const TICK_MS = 45e3; // Discord разрешает 5 обновлений за 20 секунд, нам хватит одного в 45
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };

let sock = null;
let ready = false;
let buf = Buffer.alloc(0);
let retryTimer = null;
let tickTimer = null;
let started = false;
let stopped = false;
let lineNo = 0;
let lastError = '';
let connectedId = '';
const startedAt = Date.now();

const cfg = () => {
  const s = store.settings();
  return { on: s.discordRpc !== false, id: String(s.discordAppId || '').trim(), stats: s.discordStats !== false };
};

function pipePaths() {
  const out = [];
  for (let i = 0; i < 10; i++) {
    if (process.platform === 'win32') out.push(`\\\\?\\pipe\\discord-ipc-${i}`);
    else {
      const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || os.tmpdir() || '/tmp';
      // Discord из Flatpak и Snap кладёт сокет в свою подпапку
      for (const sub of ['', 'app/com.discordapp.Discord', 'snap.discord']) out.push(path.join(base, sub, `discord-ipc-${i}`));
    }
  }
  return out;
}

function encode(op, data) {
  const json = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(json.length, 4);
  return Buffer.concat([head, json]);
}

function send(op, data) {
  try {
    sock?.write(encode(op, data));
  } catch {}
}

function tryConnect(paths, i, cb) {
  if (i >= paths.length) return cb(null);
  const s = net.createConnection(paths[i]);
  const fail = () => {
    s.destroy();
    tryConnect(paths, i + 1, cb);
  };
  s.once('error', fail);
  s.once('connect', () => {
    s.off('error', fail);
    cb(s);
  });
}

function onData(chunk) {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= 8) {
    const op = buf.readInt32LE(0);
    const len = buf.readInt32LE(4);
    if (buf.length < 8 + len) return;
    let msg = null;
    try {
      msg = JSON.parse(buf.subarray(8, 8 + len).toString('utf8'));
    } catch {}
    buf = buf.subarray(8 + len);
    if (op === OP.PING) send(OP.PONG, msg);
    else if (op === OP.CLOSE) {
      lastError = msg?.message || 'Discord закрыл соединение';
      if (msg?.code === 4000) lastError = 'Discord не знает такое приложение: проверьте ID в Настройках';
      drop();
    } else if (op === OP.FRAME && msg) {
      if (msg.evt === 'READY') {
        ready = true;
        lastError = '';
        console.log(`Discord: статус «${GAME_NAME}» включён`);
        update();
      } else if (msg.evt === 'ERROR') {
        lastError = msg.data?.message || 'ошибка Discord';
        console.warn('Discord:', lastError);
      }
    }
  }
}

function drop() {
  ready = false;
  connectedId = '';
  buf = Buffer.alloc(0);
  try {
    sock?.destroy();
  } catch {}
  sock = null;
  schedule();
}

function schedule(ms = RETRY_MS) {
  clearTimeout(retryTimer);
  if (stopped) return;
  retryTimer = setTimeout(connect, ms);
  retryTimer.unref?.();
}

function connect() {
  const c = cfg();
  if (stopped || sock || !c.on || !c.id) return;
  tryConnect(pipePaths(), 0, (s) => {
    if (!s) {
      lastError = 'Discord не запущен';
      return schedule();
    }
    if (stopped || sock) return s.destroy();
    sock = s;
    connectedId = c.id;
    s.on('data', onData);
    s.on('close', () => sock === s && drop());
    s.on('error', () => {});
    send(OP.HANDSHAKE, { v: 1, client_id: c.id });
  });
}

// ───────── что показываем ─────────

function counts() {
  const by = {};
  let n = 0;
  for (const l of store.allLeads()) {
    n++;
    by[l.status] = (by[l.status] || 0) + 1;
  }
  return { n, by };
}

const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};

function lines() {
  const fun = ['Ищет заведения без сайта', 'Клепает демо-сайты', 'Прокачивает воронку', 'Пишет владельцам заведений'];
  if (!cfg().stats) return fun;
  const { n, by } = counts();
  const out = [];
  if (n) out.push(`В воронке ${n} ${plural(n, 'заведение', 'заведения', 'заведений')}`);
  if (by.demo) out.push(`Демо-сайтов готово: ${by.demo}`);
  if (by.sent) out.push(`Ждут ответа: ${by.sent}`);
  if (by.replied) out.push(`Ответили: ${by.replied} 🔥`);
  if (by.deal) out.push(`Закрыто сделок: ${by.deal} 💰`);
  return out.length ? out.concat(fun.slice(0, 2)) : fun;
}

function activity() {
  const all = lines();
  const state = all[lineNo++ % all.length];
  return {
    type: 0, // «Играет в …»
    details: 'Делает деньги прямо сейчас 💸',
    state,
    timestamps: { start: startedAt },
    assets: { large_image: 'logo', large_text: GAME_NAME },
    instance: false,
  };
}

function update() {
  if (!ready) return;
  send(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: activity() }, nonce: String(Date.now()) + Math.random() });
}

// ───────── снаружи ─────────

export function startDiscord() {
  if (started) return;
  started = true;
  stopped = false;
  connect();
  tickTimer = setInterval(update, TICK_MS);
  tickTimer.unref?.();
}

// Настройки поменялись: выключили, включили или вставили другой ID
export function refreshDiscord() {
  const c = cfg();
  if (!c.on || !c.id || (connectedId && connectedId !== c.id)) {
    if (sock && ready) send(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: String(Date.now()) });
    clearTimeout(retryTimer);
    const s = sock;
    sock = null;
    ready = false;
    connectedId = '';
    setTimeout(() => s?.destroy(), 300);
  }
  if (c.on && c.id) {
    if (sock) update();
    else schedule(500);
  }
}

export function discordStatus() {
  const c = cfg();
  return { name: GAME_NAME, on: c.on, hasId: !!c.id, connected: ready, error: ready ? '' : c.on && c.id ? lastError || 'Подключаюсь…' : '' };
}

export function stopDiscord() {
  stopped = true;
  clearTimeout(retryTimer);
  clearInterval(tickTimer);
  try {
    sock?.destroy();
  } catch {}
  sock = null;
  ready = false;
}
