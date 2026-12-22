// Обновления из GitHub Releases. Пока репозиторий открыт, берём прямо с GitHub. Закрыли: последнюю версию и
// короткоживущую ссылку на файл даёт сборщик автора, если ключ доступа действует (lib/usage.js, lib/hubkeys.js).
// 1. Каждую минуту узнаём номер последнего релиза по адресу, куда ведёт github.com/<repo>/releases/latest:
//    это обычная страница, лимит API (60 запросов в час без ключа) она не тратит. Сам API
//    (api.github.com/repos/<repo>/releases/latest) спрашиваем, когда номер сменился, раз в 6 часов и по кнопке.
//    Берём файл для своей ОС: Windows — *Setup*.exe, macOS — Vitrina-mac-arm64.dmg / Vitrina-mac-x64.dmg,
//    Linux — Vitrina-linux-x86_64.AppImage (если запущены из AppImage) или Vitrina-linux-amd64.deb.
//    Релиз без своего файла пропускаем: GitHub Actions ещё собирает его.
// 2. «Скачать обновление»: качаем файл в data/updates с прогрессом.
// 3. «Установить и перезапустить»:
//    Windows — Планировщик заданий запускает скрытый PowerShell: ждёт, пока Витрина закроется,
//      тихо ставит новую версию (NSIS /S) поверх старой и запускает программу снова;
//    macOS — отдельный скрипт bash: закрывает Витрину, подключает .dmg, заменяет Vitrina.app и открывает её;
//    Linux (AppImage) — скрипт заменяет файл .AppImage новым и запускает его;
//    Linux (.deb) — открываем пакет в системном установщике (нужен пароль, сами не ставим).
//    Данные (data\) не трогаются: на macOS и Linux они вообще лежат вне папки программы.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DATA_DIR, IS_EXE, IS_PACKAGED } from './paths.js';
import { VERSION, cmpVersion } from './version.js';
import { updateAccess } from './usage.js';
import { curlPart, errText, fetchPart, sizeOf, sleep } from './download.js';

export const REPO = process.env.VITRINA_UPDATE_REPO || 'wlzcaq-crypto/vitrina';
const DIR = path.join(DATA_DIR, 'updates');
const EVERY = 6 * 3600e3;
const PEEK_EVERY = 60e3;
const CLOSED_EVERY = 15 * 60e3;
const API_GAP = 5 * 60e3; // чаще сами в API не ходим: 12 запросов в час при лимите 60
const OS = process.platform;
const SIDECAR = process.argv.includes('--sidecar') || process.env.VITRINA_SIDECAR === '1';
// macOS: сервер лежит внутри …/Vitrina.app/Contents/MacOS/, это и есть программа, которую меняем
const MAC_APP = OS === 'darwin' ? (process.execPath.match(/^(.*?\.app)\/Contents\/MacOS\//) || [])[1] || '' : '';
// Linux: AppImage сам кладёт путь к своему файлу в переменную APPIMAGE
const APPIMAGE = OS === 'linux' ? process.env.APPIMAGE || '' : '';
// как ставим: auto — сами и перезапуск, open — открываем пакет системе, '' — никак
const INSTALL_KIND = !IS_PACKAGED ? '' : OS === 'win32' ? (IS_EXE ? 'auto' : '') : OS === 'darwin' ? (MAC_APP ? 'auto' : '') : OS === 'linux' ? (APPIMAGE ? 'auto' : 'open') : '';

function assetPattern() {
  const x64 = process.arch === 'x64';
  if (OS === 'win32') return /setup.*\.exe$/i;
  if (OS === 'darwin') return process.arch === 'arm64' ? /mac.*(arm64|aarch64|silicon).*\.dmg$/i : /mac.*(x64|x86_64|intel).*\.dmg$/i;
  if (OS === 'linux' && x64) return APPIMAGE ? /linux.*(x86_64|amd64).*\.appimage$/i : /linux.*(amd64|x86_64).*\.deb$/i;
  return null;
}

const st = {
  current: VERSION,
  repo: REPO,
  latest: null, // { version, name, notes, url, asset: { name, size, url }, published }
  available: false,
  checkedAt: 0,
  checking: false,
  closed: false, // репозиторий закрыт, обновления идут через сборщик автора
  needKey: false, // без ключа обновлений не будет
  error: '',
  download: { state: 'idle', got: 0, total: 0, file: '', error: '', via: '' }, // idle | loading | done | error
  installing: false,
  canInstall: !!INSTALL_KIND,
  installKind: INSTALL_KIND,
  os: OS,
};

export function status() {
  return { ...st, download: { ...st.download, file: st.download.file ? path.basename(st.download.file) : '' } };
}

// Закрытый репозиторий: спрашиваем сборщик автора. f: номер файла, тогда в ответ ссылка на него
const WHY = { off: 'Ключ доступа отключён, обновления не приходят', blocked: 'Доступ к Витрине закрыт', github: 'Сервер обновлений сейчас не отвечает, попробую позже', gone: 'Вышла версия новее, проверьте обновления ещё раз' };
async function viaKey(f) {
  const { addr, body } = updateAccess();
  if (!addr) throw new Error('Обновления приходят по ключу');
  const r = await fetch(addr + '/api/up', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, ...(f ? { f } : {}) }), signal: AbortSignal.timeout(30000) });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(WHY[d.reason] || (d.reason ? 'Ключ доступа не подошёл. Введите его ещё раз в настройках' : 'Сервер обновлений не ответил, попробую позже'));
  if (f && !/^https:\/\/[a-z0-9.-]+\.githubusercontent\.com\//.test(d.url || '')) throw new Error('Небезопасный адрес загрузки');
  return f ? d.url : d.rel;
}
function pickAsset(rel) {
  const re = assetPattern();
  if (!re) return null;
  if (rel.closed) {
    // адреса здесь нет, поэтому берём только файлы с контрольной суммой GitHub
    const own = (rel.assets || []).filter((a) => re.test(a.name || '') && a.id && /^sha256:[0-9a-f]{64}$/i.test(a.digest || ''));
    return own.find((a) => !/\d+\.\d+\.\d+/.test(a.name)) || own[0] || null;
  }
  // Установщик берём только из релизов своего репозитория и только по https
  const list = (rel.assets || []).filter((a) => re.test(a.name || '') && String(a.browser_download_url || '').startsWith(`https://github.com/${REPO}/releases/download/`));
  // одинаковые файлы с номером версии и без: берём постоянное имя, если есть
  return list.find((a) => !/\d+\.\d+\.\d+/.test(a.name)) || list[0] || null;
}
// GitHub сам считает SHA-256 каждого файла релиза (поле digest: "sha256:..."). Сверяем после скачивания:
// подменённый или испорченный установщик не запустится.
const sha256Of = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function digestOk(file, digest) {
  const want = /^sha256:([0-9a-f]{64})$/i.exec(String(digest || ''))?.[1];
  if (!want) return true; // старые релизы без digest: остаётся проверка размера и https
  try {
    return sha256Of(file) === want.toLowerCase();
  } catch {
    return false;
  }
}

const fromHub = (x) => ({ closed: true, tag_name: x.version, name: x.name, body: x.notes, published_at: x.published, assets: x.assets });

let apiAt = 0;
export async function check() {
  if (st.checking) return status();
  apiAt = Date.now();
  st.checking = true;
  st.error = '';
  try {
    const access = updateAccess();
    st.needKey = access.needKey;
    if (st.needKey) {
      st.latest = null;
      st.available = false;
      throw new Error('Обновления приходят по ключу. Введите его в настройках');
    }
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': `Vitrina/${VERSION}` },
      signal: AbortSignal.timeout(15000),
    });
    if (r.status === 404 && !access.addr) {
      // репозиторий закрыт, а ключа нет
      st.latest = null;
      st.available = false;
      st.needKey = true;
      throw new Error('Обновления приходят по ключу. Введите его в настройках');
    } else if (!r.ok && r.status !== 404) {
      throw new Error(r.status === 403 ? 'GitHub временно ограничил проверки, попробую позже' : `GitHub ответил ${r.status}`);
    } else {
      st.closed = r.status === 404;
      const rel = st.closed ? fromHub(await viaKey()) : await r.json();
      const asset = pickAsset(rel);
      const version = String(rel.tag_name || '').replace(/^v/i, '');
      // установщик в каждом релизе зовётся одинаково: скачанный для прошлой версии не выдаём за новый
      if (st.latest?.version !== version && ['done', 'error'].includes(st.download.state)) Object.assign(st.download, { state: 'idle', got: 0, total: 0, file: '', error: '' });
      st.latest = {
        version,
        name: rel.name || `Витрина ${version}`,
        notes: String(rel.body || '').slice(0, 4000),
        url: rel.html_url || '',
        published: rel.published_at,
        asset: asset ? { name: asset.name, size: asset.size, url: asset.browser_download_url || '', digest: asset.digest || '', ...(rel.closed ? { id: asset.id } : {}) } : null,
      };
      st.available = !!asset && cmpVersion(version, VERSION) > 0;
      // уже скачанный файл этой версии
      if (st.available && st.download.state === 'idle') {
        const f = path.join(DIR, asset.name);
        try {
          if (fs.statSync(f).size === asset.size && digestOk(f, asset.digest)) Object.assign(st.download, { state: 'done', got: asset.size, total: asset.size, file: f });
        } catch {}
      }
    }
    st.checkedAt = Date.now();
  } catch (e) {
    st.error = e?.name === 'TimeoutError' ? 'Нет ответа от GitHub' : e?.message || String(e);
  } finally {
    st.checking = false;
  }
  return status();
}

export async function download() {
  if (!st.latest?.asset) await check();
  const a = st.latest?.asset;
  if (!st.available || !a) throw new Error('Новой версии нет');
  if (st.download.state === 'loading') return status();
  if (st.download.state === 'done' && st.download.file.endsWith(a.name) && fs.existsSync(st.download.file)) return status();
  const partOf = st.latest.version.replace(/[^\w.-]/g, '');
  fs.mkdirSync(DIR, { recursive: true });
  // старые установщики больше не нужны; недокачанный файл этой версии оставляем для докачки
  for (const f of fs.readdirSync(DIR)) if (f !== a.name && f !== `${a.name}.${partOf}.part` && !/^install/.test(f)) fs.rmSync(path.join(DIR, f), { force: true, recursive: true });
  const file = path.join(DIR, a.name);
  const part = `${file}.${partOf}.part`;
  Object.assign(st.download, { state: 'loading', got: sizeOf(part), total: a.size || 0, file: '', error: '', via: '' });
  // ссылка на файл закрытого релиза живёт недолго: на каждую попытку берём новую
  const link = async () => (a.id ? viaKey(a.id) : a.url);
  (async () => {
    try {
      let ok = false;
      let lastErr = null;
      // 1) сами, с докачкой и повторами
      for (let i = 0; i < 6 && !ok; i++) {
        try {
          ok = await fetchPart(await link(), part, a.size, st.download);
        } catch (e) {
          lastErr = e;
          console.warn(`Обновление: попытка ${i + 1} не удалась: ${errText(e)}`);
          await sleep(1500 * (i + 1));
        }
      }
      // 2) запасной путь: curl.exe из Windows (другой сетевой стек, умеет докачку)
      if (!ok && process.platform === 'win32') {
        try {
          st.download.via = 'curl';
          ok = await curlPart(await link(), part, a.size, st.download);
        } catch (e) {
          lastErr = e;
          console.warn(`Обновление: curl не скачал: ${errText(e)}`);
        }
      }
      if (!ok) throw lastErr || new Error('Не скачалось');
      if (a.size && sizeOf(part) !== a.size) throw new Error('Файл скачался не целиком');
      if (!digestOk(part, a.digest)) {
        fs.rmSync(part, { force: true });
        throw new Error('контрольная сумма не совпала с GitHub, файл удалён');
      }
      fs.rmSync(file, { force: true });
      fs.renameSync(part, file);
      Object.assign(st.download, { state: 'done', file, got: a.size || sizeOf(file) });
      console.log(`Обновление ${st.latest.version} скачано: ${file}`);
    } catch (e) {
      Object.assign(st.download, {
        state: 'error',
        error: `Не получилось скачать (${errText(e)}). Нажмите «Скачать ещё раз», загрузка продолжится с места остановки, ${a.url ? 'или скачайте установщик через браузер' : 'или попросите у автора ссылку на установщик'}.`,
      });
      console.error('Обновление не скачалось:', e);
    }
  })();
  return status();
}

const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Запускает установку и выключает Витрину. Вызывающий отвечает клиенту до выхода. */
export function install(shutdown) {
  if (!st.canInstall) throw new Error('Здесь обновление не ставится само. Скачайте установщик со страницы релиза.');
  if (st.download.state !== 'done' || !fs.existsSync(st.download.file)) throw new Error('Сначала скачайте обновление');
  if (!digestOk(st.download.file, st.latest?.asset?.digest)) {
    fs.rmSync(st.download.file, { force: true });
    Object.assign(st.download, { state: 'idle', file: '', got: 0 });
    throw new Error('Файл обновления не совпал с GitHub по контрольной сумме и удалён. Скачайте ещё раз.');
  }
  if (st.installing) return status();
  if (OS !== 'win32') return installUnix(shutdown);
  st.installing = true;
  // Установщик Tauri (NSIS, для текущего пользователя) помнит папку в HKCU\Software\Vitrina\Vitrina.
  // Если программа запущена не из установленной папки (собрана npm run desktop), новая версия встанет в
  // обычную папку, а данные при первом запуске перенесутся сами (lib/migrate.js).
  const log = path.join(DIR, 'install.log');
  const script = path.join(DIR, 'install-update.ps1');
  const TASK = 'Vitrina Update';
  const ps = [
    `$ErrorActionPreference = 'SilentlyContinue'`,
    `function Log($t) { Add-Content -LiteralPath ${psq(log)} -Value ("$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') " + $t) -Encoding UTF8 }`,
    `Log 'старт установки ${st.latest?.version || ''}'`,
    `Wait-Process -Id ${process.pid} -Timeout 20`,
    `Start-Sleep -Milliseconds 800`,
    `Get-Process Vitrina, vitrina-server | Stop-Process -Force`,
    `Start-Sleep -Milliseconds 1500`,
    `$p = Start-Process -FilePath ${psq(st.download.file)} -ArgumentList '/S' -PassThru -Wait`,
    `Log "установщик завершился с кодом $($p.ExitCode)"`,
    `$dir = (Get-ItemProperty 'HKCU:\\Software\\Vitrina\\Vitrina' -ErrorAction SilentlyContinue).'(default)'`,
    `if (-not $dir) { $dir = Join-Path $env:LOCALAPPDATA 'Vitrina' }`,
    `$exe = Join-Path $dir 'Vitrina.exe'`,
    `if (-not (Test-Path $exe)) { $exe = ${psq(path.join(path.dirname(DATA_DIR), 'Vitrina.exe'))} }`,
    `Log "запуск: $exe"`,
    `Start-Process -FilePath $exe`,
    `schtasks.exe /Delete /TN '${TASK}' /F | Out-Null`,
  ].join('\r\n');
  // BOM: PowerShell 5 иначе читает кириллицу в скрипте как ANSI
  fs.writeFileSync(script, '\ufeff' + ps);
  fs.appendFileSync(log, `${new Date().toISOString()} Витрина ${VERSION} запускает установку ${st.latest?.version}\r\n`);
  // Запуск через Планировщик заданий: так установщик не зависит от процессов Витрины.
  // Прямой дочерний процесс Windows закрывала вместе с программой, и обновление не ставилось.
  const run = `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}"`;
  let viaTask = false;
  try {
    const opt = { windowsHide: true, encoding: 'utf8', timeout: 15000 };
    const c = spawnSync('schtasks.exe', ['/Create', '/F', '/TN', TASK, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/TR', run], opt);
    if (c.status === 0) {
      const r = spawnSync('schtasks.exe', ['/Run', '/TN', TASK], opt);
      viaTask = r.status === 0;
      if (!viaTask) console.warn('schtasks /Run:', (r.stderr || r.stdout || '').trim());
    } else console.warn('schtasks /Create:', (c.stderr || c.stdout || '').trim());
  } catch (e) {
    console.warn('Планировщик заданий недоступен:', e?.message || e);
  }
  if (!viaTask) {
    // запасной путь: отдельный процесс через cmd start, вне нашей группы процессов
    const child = spawn('cmd.exe', ['/d', '/c', 'start', '""', '/b', 'powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  }
  fs.appendFileSync(log, `${new Date().toISOString()} запуск ${viaTask ? 'через Планировщик заданий' : 'напрямую'}\r\n`);
  console.log(`Ставлю обновление ${st.latest?.version}, Витрина перезапустится`);
  setTimeout(() => Promise.resolve(shutdown?.()).catch(() => process.exit(0)), 700);
  return status();
}

const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** macOS и Linux. .deb открываем системе; .dmg и AppImage ставим скриптом после выхода Витрины. */
function installUnix(shutdown) {
  const file = st.download.file;
  if (INSTALL_KIND === 'open') {
    const p = spawn('xdg-open', [file], { detached: true, stdio: 'ignore' });
    p.on('error', (e) => console.warn('xdg-open:', e?.message || e));
    p.unref();
    console.log(`Открываю пакет обновления ${st.latest?.version} в системном установщике`);
    return status();
  }
  st.installing = true;
  const log = path.join(DIR, 'install.log');
  const script = path.join(DIR, 'install-update.sh');
  // окно Витрины (Tauri) — родитель сервера; его тоже закрываем, иначе оно останется без сервера
  const appPid = SIDECAR && process.ppid > 1 ? process.ppid : 0;
  const head = [
    '#!/bin/bash',
    `LOG=${shq(log)}`,
    `log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }`,
    `log 'старт установки ${st.latest?.version || ''}'`,
    `SRV=${process.pid}`,
    `APP=${appPid}`,
    'for i in $(seq 1 40); do kill -0 "$SRV" 2>/dev/null || break; sleep 0.5; done',
    'if [ "$APP" != 0 ]; then',
    '  kill "$APP" 2>/dev/null',
    '  for i in $(seq 1 20); do kill -0 "$APP" 2>/dev/null || break; sleep 0.5; done',
    '  kill -9 "$APP" 2>/dev/null',
    'fi',
    'sleep 1',
  ];
  const body =
    OS === 'darwin'
      ? [
          `DMG=${shq(file)}`,
          `DEST=${shq(MAC_APP)}`,
          'OK=0',
          'MNT=$(mktemp -d /tmp/vitrina-update.XXXXXX)',
          'if hdiutil attach -nobrowse -noautoopen -readonly -mountpoint "$MNT" "$DMG" >> "$LOG" 2>&1; then',
          '  SRC=$(ls -d "$MNT"/*.app 2>/dev/null | head -1)',
          '  if [ -n "$SRC" ]; then',
          '    rm -rf "$DEST.new" "$DEST.old"',
          '    if ditto "$SRC" "$DEST.new" >> "$LOG" 2>&1; then',
          '      if mv "$DEST" "$DEST.old" && mv "$DEST.new" "$DEST"; then OK=1; rm -rf "$DEST.old"; else [ -d "$DEST" ] || mv "$DEST.old" "$DEST"; rm -rf "$DEST.new"; fi',
          '    fi',
          '  fi',
          '  hdiutil detach "$MNT" -force >> "$LOG" 2>&1',
          'fi',
          'rmdir "$MNT" 2>/dev/null',
          'if [ "$OK" = 1 ]; then',
          '  xattr -dr com.apple.quarantine "$DEST" 2>/dev/null',
          '  log "установлено в $DEST"',
          '  open "$DEST"',
          'else',
          '  log "заменить программу не вышло (нет прав на папку?), открываю образ для ручной установки"',
          '  open "$DMG"',
          '  open "$DEST"',
          'fi',
        ]
      : [
          `NEW=${shq(file)}`,
          `DEST=${shq(APPIMAGE)}`,
          'if cp -f "$NEW" "$DEST.new" && chmod +x "$DEST.new" && mv -f "$DEST.new" "$DEST"; then',
          '  log "установлено в $DEST"',
          'else',
          '  rm -f "$DEST.new"',
          '  log "заменить файл не вышло (нет прав на папку?), запускаю новую версию из папки обновлений"',
          '  chmod +x "$NEW"; DEST="$NEW"',
          'fi',
          'nohup "$DEST" > /dev/null 2>&1 &',
        ];
  fs.writeFileSync(script, [...head, ...body, ''].join('\n'), { mode: 0o755 });
  fs.appendFileSync(log, `${new Date().toISOString()} Витрина ${VERSION} запускает установку ${st.latest?.version}\n`);
  // своя сессия (setsid): скрипт живёт дальше, когда Витрина закроется
  const child = spawn('/bin/bash', [script], { detached: true, stdio: 'ignore' });
  child.on('error', (e) => console.error('Скрипт обновления не запустился:', e?.message || e));
  child.unref();
  console.log(`Ставлю обновление ${st.latest?.version}, Витрина перезапустится`);
  setTimeout(() => Promise.resolve(shutdown?.()).catch(() => process.exit(0)), 700);
  return status();
}

/** Номер последнего релиза без обращения к API. '' — узнать не вышло. */
async function peek() {
  const r = await fetch(`https://github.com/${REPO}/releases/latest`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const tag = /\/releases\/tag\/([^/?#]+)$/.exec(r.headers.get('location') || '')?.[1] || '';
  return decodeURIComponent(tag).replace(/^v/i, '');
}

export async function autoCheck() {
  if (st.checking || st.installing) return;
  const old = Date.now() - apiAt;
  if (old > EVERY) return check();
  // без ключа спрашивать некого; закрытый репозиторий номер версии не покажет, поэтому раз в 15 минут узнаём у сборщика
  if (updateAccess().needKey) return st.needKey ? undefined : check();
  if (st.closed || st.needKey) return old > CLOSED_EVERY ? check() : undefined;
  const v = await peek().catch(() => '');
  // релиз мог выйти раньше, чем собрался файл для этой системы: тогда спрашиваем снова, пока файла нет
  const same = v === st.latest?.version && (st.latest.asset || cmpVersion(v, VERSION) <= 0);
  if (v && !same) { if (old > API_GAP) await check(); }
  else if (v) { st.checkedAt = Date.now(); st.error = ''; }
}

let timer = null;
export function startUpdateLoop() {
  if (timer || process.env.VITRINA_NO_UPDATES === '1') return;
  setTimeout(() => check().catch(() => {}), 8000);
  timer = setInterval(() => autoCheck().catch(() => {}), PEEK_EVERY);
  timer.unref?.();
}

/** Маршруты /api/update* (подключаются одной строкой в server.js) */
export async function updateApi(req, res, url, { json, shutdown }) {
  const p = url.pathname;
  const m = req.method;
  try {
    if (p === '/api/update' && m === 'GET') return json(res, 200, status());
    if (p === '/api/update/check' && m === 'POST') return json(res, 200, await check());
    if (p === '/api/update/download' && m === 'POST') return json(res, 200, await download());
    if (p === '/api/update/install' && m === 'POST') return json(res, 200, install(shutdown));
    return json(res, 404, { error: 'Нет такого адреса' });
  } catch (e) {
    return json(res, 400, { error: e?.message || String(e) });
  }
}
