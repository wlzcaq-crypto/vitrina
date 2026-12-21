// Выключение, перезагрузка и сон компьютера по кнопке из бота (Windows).
// Разбуженный по сети компьютер Windows через пару минут усыпляет снова, если за ним никто не сел,
// поэтому перед сном убираем этот срок (UNATTENDSLEEP) для работы от розетки. Обычный сон по бездействию не трогаем.
// VITRINA_POWER_LOG: вместо настоящей команды дописать её в файл, для проверок.
import fs from 'node:fs';
import { execFile } from 'node:child_process';

const LOG = process.env.VITRINA_POWER_LOG || '';
export const supported = () => process.platform === 'win32' || !!LOG;
export const DELAY = 60; // секунд до выключения: столько есть, чтобы передумать

const CMD = {
  off: ['shutdown.exe', ['/s', '/t', String(DELAY), '/c', 'Витрина: выключение по кнопке из Telegram']],
  reboot: ['shutdown.exe', ['/r', '/t', String(DELAY), '/c', 'Витрина: перезагрузка по кнопке из Telegram']],
  cancel: ['shutdown.exe', ['/a']],
  sleep: ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "powercfg /setacvalueindex SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 7bc4a2f9-d8fc-4469-b07b-33eb785aaca0 0 | Out-Null; powercfg /setactive SCHEME_CURRENT | Out-Null; Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"]],
};

export function power(what) {
  const [exe, args] = CMD[what] || [];
  if (!exe) return Promise.reject(new Error('Неизвестное действие'));
  if (LOG) { fs.appendFileSync(LOG, what + '\n'); return Promise.resolve(); }
  if (!supported()) return Promise.reject(new Error('Работает только на Windows'));
  return new Promise((ok, no) => execFile(exe, args, { windowsHide: true }, (e) => (e ? no(new Error('Windows не выполнила команду: ' + e.message.split('\n')[0])) : ok())));
}
