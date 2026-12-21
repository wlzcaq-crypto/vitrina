// Закрыть Edge, запущенный проверкой. Edge при старте передаёт работу другому процессу, и kill() по своему
// процессу его не закрывает: 22.12.2026 так накопилось 60 невидимых окон (503 процесса).
// Закрываем только процессы, у которых в командной строке именно папка этой проверки.
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export function closeTestEdge(dir) {
  const full = path.resolve(dir);
  // только собственная временная папка проверки, никогда не профиль пользователя
  if (process.platform !== 'win32' || !/^vitrina-/.test(path.basename(full)) || path.dirname(full) !== path.resolve(os.tmpdir())) return;
  spawnSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:VITRINA_TEST_DIR + '\\') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"],
    { env: { ...process.env, VITRINA_TEST_DIR: full }, stdio: 'ignore', windowsHide: true, timeout: 20000 });
}
