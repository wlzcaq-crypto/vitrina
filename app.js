// Запуск Витрины как программы (точка входа Vitrina.exe; из исходников: node app.js).
// 1. Если Витрина уже запущена, просто открываем её окно и выходим.
// 2. Иначе запускаем сервер и открываем интерфейс отдельным окном-приложением
//    (Edge или Chrome с --app и своим профилем data/app-window, не тем, которым ходим по картам).
// 3. Закрыли окно: сервер останавливается, браузер для карт закрывается.
// Журнал: data/vitrina.log (в exe без консоли это единственный вывод).
// Ключи: --no-window (только сервер, как start.bat), --port=N,
//        --voice-worker (служебный: процесс распознавания речи, его запускает сам сервер),
//        --sidecar (сервер внутри программы на Tauri: без окна, адрес печатается строкой
//        «VITRINA_READY <адрес>», а когда программа закрывается и stdin обрывается, сервер выключается сам).
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { DATA_DIR, IS_EXE, IS_PACKAGED } from './lib/paths.js';
import { migrateData } from './lib/migrate.js';
import { runVoiceWorker } from './lib/voice-worker.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const argPort = Number((args.find((a) => a.startsWith('--port=')) || '').split('=')[1]) || 0;
const SIDECAR = flag('sidecar') || process.env.VITRINA_SIDECAR === '1';
const NO_WINDOW = SIDECAR || flag('no-window') || process.env.VITRINA_NO_WINDOW === '1';
const START_PORT = argPort || Number(process.env.PORT) || 4173;
const LOG_FILE = path.join(DATA_DIR, 'vitrina.log');
const APP_PROFILE = path.join(DATA_DIR, 'app-window');

// ───────── журнал ─────────

function setupLog() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // не даём журналу расти бесконечно
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2e6) fs.renameSync(LOG_FILE, LOG_FILE + '.old');
    // BOM: чтобы Блокнот и PowerShell 5 сразу открывали журнал как UTF-8
    if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, '﻿');
  } catch {}
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  for (const level of ['log', 'info', 'warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...a) => {
      const text = a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'string' ? x : safeJson(x))).join(' ');
      try {
        fs.appendFileSync(LOG_FILE, `${stamp()} ${level === 'log' || level === 'info' ? '' : level.toUpperCase() + ' '}${text}\n`);
      } catch {}
      try {
        orig(...a);
      } catch {}
    };
  }
}
function safeJson(x) {
  try {
    return JSON.stringify(x);
  } catch {
    return String(x);
  }
}

// ───────── сообщения пользователю (в exe нет консоли) ─────────

function alertBox(text) {
  console.error(text);
  if (SIDECAR) return sidecarSay('VITRINA_ERROR', String(text).replace(/\s+/g, ' '));
  if (process.platform !== 'win32' || !IS_EXE) return;
  const ps = `Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show(${psString(text)}, 'Витрина')`;
  try {
    spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true, timeout: 600000 });
  } catch {}
}
// строка для программы на Tauri: пишем прямо в stdout, мимо журнала
function sidecarSay(tag, text) {
  try {
    process.stdout.write(`${tag} ${text}\n`);
  } catch {}
}

// Tauri держит наш stdin открытым, пока окно живо. Закрыли окно или программа упала: канал обрывается, выключаемся.
function watchParent(onGone) {
  let gone = false;
  const bye = () => {
    if (gone) return;
    gone = true;
    console.log('Программа-оболочка закрылась, выключаю сервер');
    onGone();
  };
  try {
    process.stdin.on('data', (b) => String(b).includes('quit') && bye());
    process.stdin.on('end', bye);
    process.stdin.on('close', bye);
    process.stdin.on('error', bye);
    process.stdin.resume();
  } catch {}
}

const psString = (s) => `'${String(s).replace(/'/g, "''")}'`;

// ───────── порт ─────────

async function isVitrina(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(2500) });
    if (r.status === 423) return (await r.json()).locked === true; // это Витрина, но автор закрыл ей доступ
    if (!r.ok) return false;
    const j = await r.json();
    return !!(j && j.settings && Array.isArray(j.statuses));
  } catch {
    return false;
  }
}
function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)));
  });
}
// 4190 в списке «плохих» портов браузеров, его пропускаем
const BAD_PORTS = new Set([4190, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080]);

// ───────── окно ─────────

function findBrowser() {
  const local = process.env.LOCALAPPDATA || '';
  const list = [
    process.env.VITRINA_APP_BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    local && path.join(local, 'Google/Chrome/Application/chrome.exe'),
  ].filter(Boolean);
  return list.find((p) => {
    try {
      return fs.statSync(p).isFile();
    } catch {
      return false;
    }
  });
}

function openDefaultBrowser(url) {
  if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', '""', url], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
}

/** Открыть окно-приложение. Возвращает процесс браузера или null (открыт браузер по умолчанию). */
function openWindow(url, { detached = false } = {}) {
  const exe = findBrowser();
  if (!exe) {
    console.log('Edge и Chrome не найдены, открываю браузер по умолчанию');
    openDefaultBrowser(url);
    return null;
  }
  try {
    fs.mkdirSync(APP_PROFILE, { recursive: true });
  } catch {}
  const a = [
    `--app=${url}`,
    `--user-data-dir=${APP_PROFILE}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--no-service-autorun',
    '--disable-features=msEdgeStartupBoost,msEdgeSidebarV2,Translate',
    '--lang=ru-RU',
    '--window-size=1440,920',
  ];
  // Edge иначе перезапускает себя новым процессом, и за окном было бы не уследить
  if (/msedge\.exe$/i.test(exe)) a.push('--edge-skip-compat-layer-relaunch');
  const proc = spawn(exe, a, { stdio: 'ignore', windowsHide: false, detached });
  if (detached) proc.unref();
  console.log(`Окно: ${path.basename(exe)} pid ${proc.pid}`);
  return proc;
}

// Окно передало адрес уже открытому браузеру с этим же профилем (например, после сбоя) и сразу вышло:
// тогда следим, пока живы процессы браузера с профилем app-window.
function windowProcessesAlive() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const ps =
    "@(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe' or Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*app-window*' -and $_.CommandLine -notlike '*--type=*' }).Count";
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, encoding: 'utf8', timeout: 20000 }, (err, stdout) => {
      if (err) return resolve(true); // не смогли проверить: считаем, что окно открыто
      resolve(Number(String(stdout).trim()) > 0);
    });
  });
}

async function watchWindow(proc, onClosed) {
  const started = Date.now();
  proc.on('error', (e) => console.error('Окно не открылось:', e.message));
  await new Promise((resolve) => proc.once('exit', resolve));
  if (Date.now() - started > 5000) return onClosed();
  console.log('Процесс окна сразу завершился: окно открыто в уже запущенном браузере, слежу за ним');
  const tick = async () => {
    if (await windowProcessesAlive()) setTimeout(tick, 4000);
    else onClosed();
  };
  setTimeout(tick, 4000);
}

// ───────── запуск ─────────

async function main() {
  migrateData(); // установленная версия: забрать data\ из старой папки vitrina, если своей базы ещё нет
  if (IS_PACKAGED || flag('log')) setupLog();
  process.env.VITRINA_APP = '1';
  process.env.NO_OPEN = '1';
  console.log(`Старт: ${IS_EXE ? process.execPath : 'node app.js'}; данные: ${DATA_DIR}`);

  process.on('uncaughtException', (e) => console.error('Необработанная ошибка:', e));
  process.on('unhandledRejection', (e) => console.error('Необработанная ошибка (promise):', e));

  // уже запущена? открываем окно и выходим
  let port = START_PORT;
  for (let i = 0; i < 12; i++, port++) {
    if (BAD_PORTS.has(port)) continue;
    if (!SIDECAR && (await isVitrina(port))) {
      const url = `http://localhost:${port}`;
      console.log(`Витрина уже работает на ${url}, открываю окно`);
      if (!NO_WINDOW) openWindow(url, { detached: true });
      setTimeout(() => process.exit(0), 300);
      return;
    }
    if (await portFree(port)) break;
    console.log(`Порт ${port} занят другой программой`);
    if (argPort) break; // порт задан явно
  }
  process.env.PORT = String(port);

  let srv;
  try {
    srv = await import('./server.js');
    const url = await srv.ready;
    console.log(`Сервер готов: ${url}`);
    if (SIDECAR) {
      sidecarSay('VITRINA_READY', url);
      watchParent(() => srv.shutdown());
      return;
    }
    if (NO_WINDOW) return;
    const proc = openWindow(url);
    if (!proc) return; // браузер по умолчанию: следить не за чем, работаем до закрытия процесса
    watchWindow(proc, () => {
      console.log('Окно закрыто, выхожу');
      srv.shutdown();
    });
  } catch (e) {
    alertBox(
      e?.code === 'EADDRINUSE'
        ? `Порт ${port} занят другой программой. Запустите Витрину с ключом --port=4180 или закройте ту программу.`
        : `Витрина не запустилась: ${e?.message || e}\n\nПодробности в журнале: ${LOG_FILE}`,
    );
    process.exit(1);
  }
}

// та же программа, запущенная вторым процессом для распознавания речи (lib/voicelocal.js)
if (flag('voice-worker')) runVoiceWorker();
else main();
