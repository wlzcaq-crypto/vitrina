// Где лежит программа и её данные.
// Обычный запуск (node server.js): папка проекта, данные в <проект>/data.
// Запуск из Vitrina.exe: файлы интерфейса встроены в exe, данные в папке data рядом с exe.
// Без побочных эффектов: модуль можно импортировать откуда угодно (cdp.js, store.js, скрипты).
import path from 'node:path';

let sea = null;
try {
  sea = process.getBuiltinModule?.('node:sea') || null;
} catch {
  sea = null;
}

/** true, когда код выполняется внутри собранного Vitrina.exe */
export const IS_EXE = !!(sea && typeof sea.isSea === 'function' && sea.isSea());

/** true в установленной программе: exe с встроенным кодом или (Mac на Intel) обычный node + vitrina.cjs из оболочки */
export const IS_PACKAGED = IS_EXE || process.env.VITRINA_PACKAGED === '1';

// В сборке (esbuild, CommonJS) import.meta пуст, поэтому корень проекта там берётся из exe или cwd.
const metaDir = (() => {
  try {
    return import.meta.dirname || '';
  } catch {
    return '';
  }
})();

/** Папка программы: рядом с exe, или корень проекта при запуске из исходников */
export const APP_DIR = process.env.VITRINA_APP_DIR
  ? path.resolve(process.env.VITRINA_APP_DIR)
  : IS_EXE
    ? path.dirname(process.execPath)
    : metaDir
      ? path.resolve(metaDir, '..')
      : process.cwd();

/** Папка с данными (db.json с ключами, сайты, профили браузера, журнал) */
export const DATA_DIR = process.env.VITRINA_DATA_DIR ? path.resolve(process.env.VITRINA_DATA_DIR) : path.join(APP_DIR, 'data');

// ───────── встроенные файлы (public/**, lib/sitegen/**) ─────────

let keys = null;
function assetKeys() {
  if (keys) return keys;
  keys = new Set();
  if (!IS_EXE) return keys;
  try {
    for (const k of sea.getAssetKeys()) keys.add(k);
  } catch {}
  return keys;
}

/** Встроенный в exe файл по пути вида 'public/index.html'. null, если не exe или файла нет. */
export function readEmbedded(rel) {
  if (!IS_EXE) return null;
  const key = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
  if (!assetKeys().has(key)) return null;
  try {
    return Buffer.from(sea.getAsset(key));
  } catch {
    return null;
  }
}
