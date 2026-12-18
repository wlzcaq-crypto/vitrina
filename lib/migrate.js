// Перенос данных в установленную программу.
// До установщика Витрина жила в папке проекта (…\Рабочий стол\vitrina) и держала базу, ключи,
// демо-сайты и профиль браузера в её data\. Установленная версия живёт в %LOCALAPPDATA%\Vitrina
// и данные держит в %LOCALAPPDATA%\Vitrina\data. При первом запуске, если своей базы ещё нет,
// копируем data\ из старой папки (оригинал не трогаем). Кэши браузера не копируем: они большие и не нужны.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA_DIR, IS_EXE } from './paths.js';

const SKIP = new Set(['Cache', 'Code Cache', 'GPUCache', 'GrShaderCache', 'ShaderCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Service Worker', 'Crashpad', 'updates']);

function candidates() {
  const home = os.homedir();
  const extra = String(process.env.VITRINA_OLD_DATA || '').split(';').filter(Boolean);
  const desks = ['OneDrive\\Рабочий стол', 'OneDrive\\Desktop', 'Рабочий стол', 'Desktop', 'OneDrive\\Документы', 'Documents'];
  return [...extra, ...desks.map((d) => path.join(home, d, 'vitrina', 'data'))];
}

export function migrateData() {
  if (!IS_EXE || process.platform !== 'win32') return;
  try {
    if (fs.existsSync(path.join(DATA_DIR, 'db.json'))) return;
    const here = path.resolve(DATA_DIR).toLowerCase();
    const from = candidates().find((d) => path.resolve(d).toLowerCase() !== here && fs.existsSync(path.join(d, 'db.json')));
    if (!from) return;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.cpSync(from, DATA_DIR, {
      recursive: true,
      force: false,
      errorOnExist: false,
      filter: (src) => !SKIP.has(path.basename(src)) && !/\.(lock|tmp)$|^(SingletonLock|SingletonCookie|SingletonSocket|lockfile)$/i.test(path.basename(src)),
    });
    fs.writeFileSync(path.join(DATA_DIR, 'migrated-from.txt'), `${from}\n${new Date().toISOString()}\n`);
  } catch (e) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.appendFileSync(path.join(DATA_DIR, 'migrate-error.txt'), `${new Date().toISOString()} ${e?.stack || e}\n`);
    } catch {}
  }
}
