// Сборка программы на Tauri одной командой: npm run desktop
//   npm run desktop                — Vitrina.exe и vitrina-server.exe в корень проекта (рядом с data/)
//   npm run desktop:installer      — плюс установщик: Windows — NSIS (.exe), macOS — .dmg, Linux — .AppImage и .deb
//                                    (путь напечатается в конце; собирать на той же ОС, для которой нужен файл)
// Промежуточные файлы Rust: %LOCALAPPDATA%\Vitrina-build (вне OneDrive), можно удалить в любой момент.
//
// Шаги:
// 1. проверяем Rust (cargo, rustc) и узнаём платформу (x86_64-pc-windows-msvc);
// 2. собираем сервер Витрины в один exe (Node SEA, build-exe.mjs) как sidecar для Tauri;
// 3. ставим @tauri-apps/cli в desktop/, если ещё нет;
// 4. tauri build: окно WebView2 + запуск сервера + выключение всего при закрытии окна;
// 5. копируем Vitrina.exe и vitrina-server.exe в корень проекта.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESKTOP = path.join(ROOT, 'desktop');
const TAURI = path.join(DESKTOP, 'src-tauri');
const WIN = process.platform === 'win32';
const EXE = WIN ? '.exe' : '';
const INSTALLER = process.argv.includes('--installer');
const MAC = process.platform === 'darwin';
// какие установщики собирать на этой ОС (список bundle.targets в tauri.conf.json общий для всех)
const BUNDLES = WIN ? ['nsis'] : MAC ? ['dmg'] : ['appimage', 'deb'];
// Mac на Intel: сервер без SEA (обычный node + desktop/src-tauri/server/vitrina.cjs), см. build-exe.mjs
const PLAIN = process.env.VITRINA_PLAIN === '1' || (MAC && process.arch === 'x64');
const PLAIN_DIR = path.join(TAURI, 'server');
const t0 = Date.now();

const step = (n, text) => console.log(`\n[${n}/5] ${text}`);
function fail(text) {
  console.error(`\nСборка остановлена: ${text}`);
  process.exit(1);
}

// cargo после установки rustup часто ещё не в PATH текущей консоли: добавляем ~/.cargo/bin сами
const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
const env = { ...process.env };
const PATH_KEY = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
if (fs.existsSync(cargoBin) && !String(env[PATH_KEY] || '').includes(cargoBin)) env[PATH_KEY] = `${cargoBin}${path.delimiter}${env[PATH_KEY] || ''}`;

// Папка сборки Rust весит 1–2 ГБ: держим её вне OneDrive и вне проекта, чтобы облако её не синхронизировало
const TARGET_DIR = process.env.CARGO_TARGET_DIR || (WIN && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Vitrina-build', 'target') : path.join(TAURI, 'target'));
env.CARGO_TARGET_DIR = TARGET_DIR;

function run(cmd, args, opts = {}) {
  // npm и npx на Windows это .cmd-файлы: их запускаем через оболочку
  const r = spawnSync(cmd, args, { cwd: ROOT, env, stdio: 'inherit', shell: WIN, ...opts });
  if (r.error) fail(`${cmd}: ${r.error.message}`);
  return r.status ?? 1;
}
function read(cmd, args) {
  const r = spawnSync(cmd, args, { env, encoding: 'utf8', shell: WIN });
  return r.status === 0 ? String(r.stdout) : '';
}

// 1. Rust
step(1, 'Проверяю Rust');
const rustInfo = read('rustc', ['-vV']);
const triple = (rustInfo.match(/^host:\s*(\S+)/m) || [])[1];
if (!triple) fail(`не найден Rust. Установите его с https://rustup.rs (вариант stable${WIN ? ', msvc' : ''}) и откройте новую консоль.`);
if (!read('cargo', ['--version'])) fail('не найден cargo. Переустановите Rust с https://rustup.rs.');
const rv = (rustInfo.match(/^release:\s*(\d+)\.(\d+)/m) || []).slice(1).map(Number);
if (rv.length && (rv[0] < 1 || (rv[0] === 1 && rv[1] < 92))) fail(`Rust ${rv.join('.')} устарел, нужен 1.92 или новее: выполните rustup update stable`);
console.log(`Rust: ${triple}`);

// 2. сервер-sidecar
step(2, 'Собираю сервер Витрины (Node SEA)');
if (!fs.existsSync(path.join(ROOT, 'node_modules', 'esbuild'))) {
  console.log('Ставлю зависимости проекта (esbuild), один раз');
  if (run('npm', ['install', '--no-audit', '--no-fund']) !== 0) fail('npm install в корне проекта не прошёл');
}
const [nodeMajor] = process.versions.node.split('.').map(Number);
if (nodeMajor < (PLAIN ? 22 : 25)) fail(`нужен Node.js 25 или новее (сейчас ${process.version}): https://nodejs.org`);
const sidecar = path.join(TAURI, 'binaries', `vitrina-server-${triple}${EXE}`);
fs.rmSync(PLAIN_DIR, { recursive: true, force: true });
if (run(process.execPath, [path.join(ROOT, 'build', 'build-exe.mjs'), '--console', `--out=${sidecar}`, ...(PLAIN ? [`--plain-dir=${PLAIN_DIR}`] : [])], { shell: false }) !== 0) fail('сервер не собрался (см. сообщения выше)');

// 3. Tauri CLI
step(3, 'Проверяю Tauri CLI');
if (!fs.existsSync(path.join(DESKTOP, 'node_modules', '@tauri-apps', 'cli'))) {
  console.log('Ставлю @tauri-apps/cli в desktop/ (один раз)');
  if (run('npm', ['install', '--no-audit', '--no-fund'], { cwd: DESKTOP }) !== 0) fail('npm install в desktop/ не прошёл');
}

// 4. tauri build
step(4, `Собираю окно на Tauri${INSTALLER ? ' и установщик' : ''}. Первый раз это 5–10 минут, дальше быстрее`);
const args = ['tauri', 'build', ...(INSTALLER ? ['--bundles', BUNDLES.join(',')] : ['--no-bundle'])];
// папку server/ кладём в Resources программы (оболочка найдёт её сама)
if (PLAIN) args.push('--config', JSON.stringify({ bundle: { resources: ['server/**/*'] } }));
// linuxdeploy (сборка AppImage) по умолчанию «ужимает» программы командой strip, а она стирает
// встроенный в сервер код Витрины (Node SEA). Запрещаем.
if (!WIN && !MAC) env.NO_STRIP = 'true';
let built = run('npx', args, { cwd: DESKTOP }) === 0;
// на Mac сборка .dmg иногда падает на «hdiutil: couldn't eject … Resource busy»: повторяем один раз
if (!built && MAC && INSTALLER) {
  console.log('\nСборка .dmg не удалась, пробую ещё раз');
  built = run('npx', args, { cwd: DESKTOP }) === 0;
}
if (!built) fail('tauri build завершился с ошибкой (см. сообщения выше)');

// 5. в корень проекта
const dest = process.argv.includes('--stage') ? path.join(ROOT, 'build', 'portable') : ROOT;
fs.mkdirSync(dest, { recursive: true });
step(5, 'Кладу программу в ' + dest);
const rel = path.join(TARGET_DIR, 'release');
const builtApp = path.join(rel, `Vitrina${EXE}`);
if (!fs.existsSync(builtApp)) fail(`не найден ${builtApp}`);
const copies = [
  [builtApp, path.join(dest, `Vitrina${EXE}`)],
  [sidecar, path.join(dest, `vitrina-server${EXE}`)],
];
for (const [from, to] of copies) {
  try {
    fs.copyFileSync(from, to);
  } catch (e) {
    fail(e.code === 'EBUSY' || e.code === 'EPERM' ? `${path.basename(to)} сейчас запущен. Закройте окно Витрины и повторите npm run desktop` : e.message);
  }
}
// Сервер создаёт каталог с данными только при первом запуске приложения.
const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(1);
console.log(`\nГотово за ${Math.round((Date.now() - t0) / 1000)} с:`);
console.log(`  Vitrina${EXE}         ${mb(copies[0][1])} МБ  окно программы`);
console.log(`  vitrina-server${EXE}  ${mb(copies[1][1])} МБ  сервер (запускается сам, отдельно не открывать)`);
if (WIN) console.log('  data\\                 ваши ключи и база, программа берёт их отсюда');
if (INSTALLER) for (const b of BUNDLES) console.log(`  Установщик: ${path.join(rel, 'bundle', b)}`);
console.log(WIN ? '\nЗапуск: двойной клик по Vitrina.exe или start.bat.' : `\nЗапуск: ${path.join(dest, 'Vitrina')} (данные в ${MAC ? '~/Library/Application Support/Vitrina' : '~/.local/share/Vitrina'}).`);
