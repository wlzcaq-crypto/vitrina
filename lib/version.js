// Версия программы. В собранном exe её подставляет esbuild (build-exe.mjs, define __VITRINA_VERSION__),
// при запуске из исходников берём из package.json. Номер один на всё: package.json, tauri.conf.json,
// Cargo.toml и desktop/package.json сводит build/version.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { APP_DIR } from './paths.js';

/* global __VITRINA_VERSION__ */
export const VERSION = (() => {
  try {
    if (typeof __VITRINA_VERSION__ === 'string' && __VITRINA_VERSION__) return __VITRINA_VERSION__;
  } catch {}
  try {
    return JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

/** Сравнение версий вида 1.2.3 (буква v впереди не мешает). >0, если a новее b. */
export function cmpVersion(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
