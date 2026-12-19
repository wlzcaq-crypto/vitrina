// Сборка Vitrina.exe (Node Single Executable Application).
// npm run build:exe        — GUI-версия без чёрного окна консоли (журнал в data/vitrina.log)
// npm run build:exe -- --console  — с окном консоли (удобно для отладки)
// node build/build-exe.mjs --console --out=<путь.exe>  — сервер для программы на Tauri (его вызывает build-desktop.mjs)
//
// Шаги: esbuild собирает app.js + server.js + lib в один CommonJS-файл, интерфейс (public/**)
// и генератор сайтов (lib/sitegen/**, его импортирует браузер) кладутся внутрь exe как SEA-ассеты,
// node --build-sea делает exe из текущего node.exe, затем (для GUI) в PE-заголовке меняется
// Subsystem с 3 (консоль) на 2 (окна). Готовый файл копируется в корень проекта: рядом лежит data/.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as esbuild from 'esbuild';
import { syncVersion } from './version.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'build', 'out');
const CONSOLE = process.argv.includes('--console');
const OUT_ARG = (process.argv.find((a) => a.startsWith('--out=')) || '').slice(6);
const TARGET = OUT_ARG ? path.resolve(ROOT, OUT_ARG) : path.join(ROOT, CONSOLE ? 'Vitrina-console.exe' : 'Vitrina.exe');
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

const [major] = process.versions.node.split('.').map(Number);
// Intel-Mac собирается через postject (см. ниже): там хватает Node 22+
const POSTJECT = process.platform === 'darwin' && process.arch === 'x64';
if (major < (POSTJECT ? 22 : 25)) {
  console.error(`Нужен Node.js 25+ (есть ${process.version}): для node --build-sea`);
  process.exit(1);
}

const VERSION = syncVersion(ROOT);
console.log(`Версия: ${VERSION}`);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. бандл
const bundle = path.join(OUT, 'vitrina.cjs');
const result = await esbuild.build({
  entryPoints: [path.join(ROOT, 'app.js')],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  charset: 'utf8',
  define: { __VITRINA_BUNDLED__: 'true', __VITRINA_VERSION__: JSON.stringify(VERSION) },
  logOverride: { 'empty-import-meta': 'silent' },
  legalComments: 'none',
  metafile: true,
});
for (const w of result.warnings) console.warn('esbuild:', w.text);
console.log(`Бандл: ${rel(bundle)} (${(fs.statSync(bundle).size / 1024).toFixed(0)} КБ, модулей: ${Object.keys(result.metafile.inputs).length})`);

// 2. ассеты
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
const assets = {};
for (const dir of ['public', 'lib/sitegen']) for (const f of walk(path.join(ROOT, dir))) assets[rel(f)] = f;
console.log(`Встроенных файлов: ${Object.keys(assets).length}`);

// 3. SEA
const cfgFile = path.join(ROOT, 'build', 'sea-config.json');
const built = path.join(OUT, 'Vitrina.exe');
const cfg = {
  main: bundle,
  output: built,
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
  useSnapshot: false,
  assets,
};
// На Mac с Intel файл от node --build-sea (Node 25) падает при запуске (SIGSEGV, проверено в GitHub Actions),
// поэтому там идём старым путём из документации Node: blob + postject в node без подписи.
if (POSTJECT) {
  const blob = path.join(OUT, 'sea-prep.blob');
  fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, output: blob }, null, 2));
  const steps = [
    [process.execPath, ['--experimental-sea-config', cfgFile]],
    ['cp', [process.execPath, built]],
    ['chmod', ['755', built]],
    ['codesign', ['--remove-signature', built]],
    ['npx', ['--yes', 'postject@1.0.0-alpha.6', built, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', '--macho-segment-name', 'NODE_SEA']],
  ];
  for (const [cmd, args] of steps) {
    const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) {
      console.error(`${cmd} завершился с ошибкой`);
      process.exit(1);
    }
  }
} else {
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const r = spawnSync(process.execPath, ['--build-sea', cfgFile], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('node --build-sea завершился с ошибкой');
    process.exit(1);
  }
}

// 4. GUI-подсистема (без окна консоли) — только у Windows-exe
if (!CONSOLE && process.platform === 'win32') setSubsystem(built, 2);
// macOS не запускает программу со сломанной подписью (а вставка кода в node её ломает):
// подписываем заново «для себя» (ad-hoc), как велит документация Node SEA.
if (process.platform === 'darwin') {
  const c = spawnSync('codesign', ['--force', '--sign', '-', built], { stdio: 'inherit' });
  if (c.status !== 0) {
    console.error('codesign не смог подписать сервер');
    process.exit(1);
  }
}

// 5. в корень проекта
try {
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.copyFileSync(built, TARGET);
} catch (e) {
  console.error(`Не удалось заменить ${rel(TARGET)}: ${e.code === 'EBUSY' || e.code === 'EPERM' ? 'программа сейчас запущена, закройте её окно' : e.message}`);
  process.exit(1);
}
fs.rmSync(built, { force: true }); // промежуточная копия (96 МБ) больше не нужна
console.log(`Готово: ${TARGET} (${(fs.statSync(TARGET).size / 1048576).toFixed(1)} МБ, ${CONSOLE ? 'консоль' : 'без консоли'})`);

function setSubsystem(file, value) {
  const fd = fs.openSync(file, 'r+');
  try {
    const head = Buffer.alloc(1024);
    fs.readSync(fd, head, 0, head.length, 0);
    if (head.toString('ascii', 0, 2) !== 'MZ') throw new Error('не PE-файл');
    const pe = head.readUInt32LE(0x3c);
    if (head.toString('ascii', pe, pe + 4) !== 'PE\0\0') throw new Error('нет PE-заголовка');
    const opt = pe + 24; // после сигнатуры (4) и COFF-заголовка (20)
    const magic = head.readUInt16LE(opt);
    if (magic !== 0x20b && magic !== 0x10b) throw new Error('неизвестный Optional Header');
    const off = opt + 68; // Subsystem: одинаковое смещение для PE32 и PE32+
    const was = head.readUInt16LE(off);
    const b = Buffer.alloc(2);
    b.writeUInt16LE(value);
    fs.writeSync(fd, b, 0, 2, off);
    console.log(`PE Subsystem: ${was} -> ${value}`);
  } finally {
    fs.closeSync(fd);
  }
}
