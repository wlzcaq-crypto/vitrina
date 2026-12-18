// Установка и обновление расширения Витрины. Запускается из «Установить расширение.bat».
// 1. Кладёт расширение в постоянную папку вне OneDrive: %LOCALAPPDATA%\Vitrina\extension
//    (браузер держит её открытой; при обновлении файлы просто заменяются).
// 2. Если сервер программы старее кода (нет адресов /api/ext/), пересобирает vitrina-server.exe.
// 3. Находит Opera GX (или другой Chromium-браузер), копирует путь к папке в буфер обмена,
//    открывает страницу расширений и инструкцию с картинками.
// Неподписанное расширение браузеры молча поставить не дают: последний шаг (3 щелчка) делает человек.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HERE = import.meta.dirname;
const SRC = path.resolve(HERE, '..');
const ROOT = path.resolve(SRC, '..');
const WIN = process.platform === 'win32';
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const DEST = path.join(LOCAL, 'Vitrina', 'extension');
const args = process.argv.slice(2);
const QUIET = args.includes('--no-browser');

const c = (n, s) => (process.stdout.isTTY ? `\x1b[${n}m${s}\x1b[0m` : s);
const ok = (s) => console.log(c(32, '  ✓ ') + s);
const warn = (s) => console.log(c(33, '  ! ') + s);
const step = (n, s) => console.log('\n' + c(1, `${n}. ${s}`));
const ask = (q) =>
  new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => {
      rl.close();
      res(a.trim().toLowerCase());
    });
  });

const version = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8')).version;
console.log(c(1, `\nВитрина: расширение для браузера, версия ${version}`));

// ───────── 1. файлы расширения ─────────
step(1, 'Копирую расширение');
let wasInstalled = false;
try {
  wasInstalled = fs.existsSync(path.join(DEST, 'manifest.json'));
  fs.mkdirSync(DEST, { recursive: true });
  // старые файлы убираем, кроме служебной папки браузера _metadata
  for (const e of fs.readdirSync(DEST)) if (e !== '_metadata') fs.rmSync(path.join(DEST, e), { recursive: true, force: true });
  fs.cpSync(SRC, DEST, {
    recursive: true,
    // Opera/Chrome не грузят расширение, если внутри есть имена на "_" (кроме служебных) или скрытые файлы
    filter: (p) => {
      const rel = path.relative(SRC, p);
      if (rel && rel.split(path.sep).some((s) => s.startsWith('_') || s.startsWith('.'))) return false;
      return !p.includes(`${path.sep}install${path.sep}`) || p.endsWith('guide.html');
    },
  });
  ok(`Папка расширения: ${DEST}`);
} catch (e) {
  warn(`Не удалось скопировать: ${e.message}`);
  process.exit(1);
}

// ───────── 2. сервер программы ─────────
step(2, 'Проверяю программу Витрина');
const exe = path.join(ROOT, 'vitrina-server.exe');
const srcFiles = ['server.js', 'lib/extapi.js', 'public/js/main.js'].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f));
const newest = Math.max(...srcFiles.map((f) => fs.statSync(f).mtimeMs));
const running = () => {
  if (!WIN) return false;
  const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq vitrina-server.exe', '/NH'], { encoding: 'utf8' });
  return /vitrina-server\.exe/i.test(r.stdout || '');
};
async function rebuild() {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 25) {
    warn(`Для пересборки нужен Node.js 25 или новее (сейчас ${process.version}). Пока запускайте Витрину через start.bat node.`);
    return;
  }
  for (let i = 0; running() && i < 5; i++) {
    const a = await ask(c(33, '  Витрина сейчас открыта. Закройте её окно и нажмите Enter (или введите «нет», чтобы пропустить): '));
    if (a === 'нет' || a === 'n' || a === 'no') return warn('Сервер не обновлён. Расширение заработает после команды npm run desktop или повторного запуска этого файла.');
  }
  if (running()) return warn('Витрина всё ещё запущена, сервер не обновлён.');
  if (!fs.existsSync(path.join(ROOT, 'node_modules', 'esbuild'))) {
    console.log('  Ставлю esbuild (один раз)…');
    spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: ROOT, stdio: 'inherit', shell: WIN });
  }
  console.log('  Собираю vitrina-server.exe, это 20–60 секунд…');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'build', 'build-exe.mjs'), '--console', `--out=${exe}`], { cwd: ROOT, stdio: 'inherit' });
  if (r.status === 0) ok('Сервер программы обновлён, Vitrina.exe знает про расширение');
  else warn('Сервер не собрался (сообщения выше). Можно запустить Витрину через start.bat node: там всё уже работает.');
}
if (fs.existsSync(exe)) {
  if (fs.statSync(exe).mtimeMs < newest) await rebuild();
  else ok('Программа уже умеет работать с расширением');
} else ok('Витрина запускается из исходников (start.bat): ничего пересобирать не нужно');

// ───────── 3. браузер ─────────
step(3, 'Открываю браузер');
const PF = process.env.ProgramFiles || 'C:\\Program Files';
const PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
const BROWSERS = [
  ['Opera GX', [path.join(LOCAL, 'Programs', 'Opera GX', 'opera.exe'), path.join(LOCAL, 'Programs', 'Opera GX', 'launcher.exe'), path.join(PF, 'Opera GX', 'opera.exe')], 'opera://extensions'],
  ['Opera', [path.join(LOCAL, 'Programs', 'Opera', 'opera.exe'), path.join(LOCAL, 'Programs', 'Opera', 'launcher.exe'), path.join(PF, 'Opera', 'opera.exe')], 'opera://extensions'],
  ['Google Chrome', [path.join(PF, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(PF86, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(LOCAL, 'Google', 'Chrome', 'Application', 'chrome.exe')], 'chrome://extensions'],
  ['Яндекс Браузер', [path.join(LOCAL, 'Yandex', 'YandexBrowser', 'Application', 'browser.exe')], 'browser://tune'],
  ['Microsoft Edge', [path.join(PF86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(PF, 'Microsoft', 'Edge', 'Application', 'msedge.exe')], 'edge://extensions'],
];
let browser = null;
for (const [name, paths, page] of BROWSERS) {
  const p = paths.find((x) => fs.existsSync(x));
  if (p) {
    browser = { name, exe: p, page };
    break;
  }
}
// путь в буфер обмена: в окне выбора папки его останется только вставить
if (WIN) {
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Set-Clipboard -Value '${DEST.replace(/'/g, "''")}'`], { encoding: 'utf8' });
  if (r.status === 0) ok('Путь к папке расширения скопирован: в окне выбора папки нажмите Ctrl+V');
}
const guide = path.join(DEST, 'install', 'guide.html');
const guideUrl = pathToFileURL(guide).href + `#path=${encodeURIComponent(DEST)}&browser=${encodeURIComponent(browser?.name || '')}&update=${wasInstalled ? 1 : 0}`;
if (!QUIET && browser) {
  ok(`Браузер: ${browser.name}`);
  spawn(browser.exe, [browser.page, guideUrl], { detached: true, stdio: 'ignore' }).unref();
} else if (!browser) warn('Opera GX, Chrome, Edge и Яндекс Браузер не найдены. Откройте страницу расширений в своём браузере вручную.');

const ext = browser?.page || 'opera://extensions';
console.log(
  '\n' +
    c(1, wasInstalled ? 'Обновление:' : 'Осталось 3 щелчка в браузере:') +
    (wasInstalled
      ? `\n  Откройте ${ext} и у «Витрина: лиды с карт» нажмите круглую стрелку «Обновить».\n  Или в окне расширения: Настройки → «Перезапустить расширение».\n  Потом обновите открытые вкладки карт и мессенджеров (F5).`
      : `\n  1. Откройте ${ext} (в Opera GX: Ctrl+Shift+E), если страница не открылась сама.` +
        '\n  2. Справа вверху включите «Режим разработчика».' +
        '\n  3. Нажмите «Загрузить распакованное расширение», в окне выбора нажмите Ctrl+V (путь уже скопирован) и «Выбор папки».' +
        '\n  Потом закрепите значок Витрины: кубик справа от адресной строки → булавка.' +
        '\n  Запустите Витрину и откройте Яндекс Карты или 2ГИС: справа появится панель.') +
    `\n\n${browser && !QUIET ? '  Подробная инструкция открылась во вкладке браузера.\n' : ''}  Папка расширения: ${DEST}\n`,
);
