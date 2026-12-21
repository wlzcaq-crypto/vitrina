// Автозапуск Витрины вместе с Windows: строка в HKCU\...\Run, права администратора не нужны.
// Ключ --autostart: программа открывается свёрнутой (desktop/src-tauri/src/main.rs).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { APP_DIR, IS_PACKAGED } from './paths.js';
import * as store from './store.js';

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const NAME = 'Vitrina';
const EXE = path.join(APP_DIR, 'Vitrina.exe');
// из исходников и у проверочной копии автозапуска нет: иначе с Windows стартовала бы не та программа
export const supported = () => process.platform === 'win32' && IS_PACKAGED && process.env.VITRINA_OFFLINE !== '1' && fs.existsSync(EXE);

const reg = (args) => new Promise((ok, no) => execFile('reg.exe', args, { windowsHide: true }, (e, out) => (e ? no(e) : ok(String(out)))));
const command = () => `"${EXE}" --autostart`;

export async function status() {
  if (!supported()) return { supported: false, on: false };
  const out = await reg(['query', KEY, '/v', NAME]).catch(() => '');
  return { supported: true, on: out.includes('--autostart') };
}
export async function set(on) {
  if (!supported()) throw new Error('Автозапуск работает только в установленной программе на Windows');
  if (on) await reg(['add', KEY, '/v', NAME, '/t', 'REG_SZ', '/d', command(), '/f']);
  else await reg(['delete', KEY, '/v', NAME, '/f']).catch(() => {});
  store.updateSettings({ autostart: !!on });
  return status();
}
/** При запуске: включить в первый раз и поправить путь, если программу перенесли. Выключенное человеком не трогаем. */
export async function init() {
  if (supported() && store.settings().autostart !== false) await set(true);
}
