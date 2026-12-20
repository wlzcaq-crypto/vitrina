// Обновления из GitHub Releases (репозиторий публичный, ключ не нужен).
// 1. Раз в 6 часов (и по кнопке) смотрим последний релиз: api.github.com/repos/<repo>/releases/latest.
//    Релиз без файла установщика (*Setup*.exe) пропускаем: GitHub Actions ещё собирает его.
// 2. «Скачать обновление»: качаем установщик в data/updates с прогрессом.
// 3. «Установить и перезапустить»: отдельный скрытый PowerShell ждёт, пока Витрина закроется,
//    тихо ставит новую версию (NSIS /S) поверх старой и запускает программу снова.
//    Данные (data\) установщик не трогает: он заменяет только Vitrina.exe и vitrina-server.exe.
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DATA_DIR, IS_EXE } from './paths.js';
import { VERSION, cmpVersion } from './version.js';

export const REPO = process.env.VITRINA_UPDATE_REPO || 'wlzcaq-crypto/vitrina';
const DIR = path.join(DATA_DIR, 'updates');
const EVERY = 6 * 3600e3;

const st = {
  current: VERSION,
  repo: REPO,
  latest: null, // { version, name, notes, url, asset: { name, size, url }, published }
  available: false,
  checkedAt: 0,
  checking: false,
  error: '',
  download: { state: 'idle', got: 0, total: 0, file: '', error: '', via: '' }, // idle | loading | done | error
  installing: false,
  canInstall: process.platform === 'win32' && IS_EXE,
};

export function status() {
  return { ...st, download: { ...st.download, file: st.download.file ? path.basename(st.download.file) : '' } };
}

// Установщик берём только из релизов своего репозитория и только по https
const pickAsset = (rel) =>
  (rel.assets || []).find(
    (a) => /^[\w.\- ]*setup[\w.\- ]*\.exe$/i.test(a.name || '') && String(a.browser_download_url || '').startsWith(`https://github.com/${REPO}/releases/download/`),
  ) || null;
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

export async function check() {
  if (st.checking) return status();
  st.checking = true;
  st.error = '';
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': `Vitrina/${VERSION}` },
      signal: AbortSignal.timeout(15000),
    });
    if (r.status === 404) {
      st.latest = null;
      st.available = false;
    } else if (!r.ok) {
      throw new Error(r.status === 403 ? 'GitHub временно ограничил проверки, попробую позже' : `GitHub ответил ${r.status}`);
    } else {
      const rel = await r.json();
      const asset = pickAsset(rel);
      const version = String(rel.tag_name || '').replace(/^v/i, '');
      st.latest = {
        version,
        name: rel.name || `Витрина ${version}`,
        notes: String(rel.body || '').slice(0, 4000),
        url: rel.html_url,
        published: rel.published_at,
        asset: asset ? { name: asset.name, size: asset.size, url: asset.browser_download_url, digest: asset.digest || '' } : null,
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
  fs.mkdirSync(DIR, { recursive: true });
  // старые установщики больше не нужны; недокачанный файл этой версии оставляем для докачки
  for (const f of fs.readdirSync(DIR)) if (f !== a.name && f !== a.name + '.part' && !/^install/.test(f)) fs.rmSync(path.join(DIR, f), { force: true, recursive: true });
  const file = path.join(DIR, a.name);
  const part = file + '.part';
  Object.assign(st.download, { state: 'loading', got: sizeOf(part), total: a.size || 0, file: '', error: '', via: '' });
  (async () => {
    try {
      let ok = false;
      let lastErr = null;
      // 1) сами, с докачкой и повторами
      for (let i = 0; i < 6 && !ok; i++) {
        try {
          ok = await fetchPart(a.url, part, a.size);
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
          ok = await curlPart(a.url, part, a.size);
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
        error: `Не получилось скачать (${errText(e)}). Нажмите «Скачать ещё раз», загрузка продолжится с места остановки, или скачайте установщик через браузер.`,
      });
      console.error('Обновление не скачалось:', e);
    }
  })();
  return status();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function sizeOf(f) {
  try {
    return fs.statSync(f).size;
  } catch {
    return 0;
  }
}
function errText(e) {
  const c = e?.cause;
  const code = c?.code || e?.code || '';
  if (e?.name === 'AbortError' || /stall/i.test(e?.message || '')) return 'связь оборвалась';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return 'нет доступа к GitHub, проверьте интернет';
  if (/ECONNRESET|ECONNREFUSED|ETIMEDOUT|UND_ERR/.test(code)) return 'GitHub не отвечает или соединение сбрасывается';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return 'антивирус или VPN подменяет сертификат';
  return (c?.message || e?.message || String(e)).slice(0, 160);
}

/** Одна попытка: качаем с места остановки (Range). true, если файл докачан.
 * Через node:https, а не fetch: у fetch (undici) при обрыве связи посреди файла бывает падение и вечное ожидание.
 * 30 с без данных — обрываем попытку. */
function fetchPart(url, part, size) {
  let have = sizeOf(part);
  if (size && have === size) return Promise.resolve(true);
  if (size && have > size) {
    fs.rmSync(part, { force: true });
    have = 0;
  }
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (err, val) => {
      if (done) return;
      done = true;
      err ? reject(err) : resolve(val);
    };
    const get = (u, hops) => {
      // только https: переадресация на http могла бы подменить установщик по дороге
      if (!u.startsWith('https:')) return finish(new Error('небезопасный адрес загрузки'));
      const mod = https;
      const req = mod.get(u, { headers: { 'user-agent': `Vitrina/${VERSION}`, accept: 'application/octet-stream', ...(have ? { range: `bytes=${have}-` } : {}) } }, (res) => {
        const code = res.statusCode || 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          if (hops > 6) return finish(new Error('слишком много переадресаций'));
          return get(new URL(res.headers.location, u).toString(), hops + 1);
        }
        if (code === 416 && size && have === size) {
          res.resume();
          return finish(null, true);
        }
        if (code !== 200 && code !== 206) {
          res.resume();
          return finish(new Error(`ответ GitHub ${code}`));
        }
        const append = have > 0 && code === 206;
        if (!append) have = 0;
        st.download.got = have;
        const len = Number(res.headers['content-length']) || 0;
        if (!size && len) st.download.total = have + len;
        const out = fs.createWriteStream(part, { flags: append ? 'a' : 'w' });
        res.on('data', (c) => (st.download.got += c.length));
        res.on('aborted', () => out.destroy(new Error('связь оборвалась')));
        res.on('error', (e) => out.destroy(e));
        res.pipe(out);
        out.on('error', (e) => finish(e));
        out.on('finish', () => {
          const got = sizeOf(part);
          if (size && got !== size) finish(new Error('связь оборвалась'));
          else finish(null, true);
        });
      });
      req.setTimeout(30000, () => req.destroy(new Error('stall')));
      req.on('error', (e) => finish(e));
    };
    get(url, 0);
  });
}

/** Запасной путь через curl.exe (есть в Windows 10/11). Прогресс берём по размеру файла. */
function curlPart(url, part, size) {
  return new Promise((resolve, reject) => {
    const args = ['-L', '--proto', '=https', '--proto-redir', '=https', '--fail', '-sS', '--retry', '5', '--retry-delay', '3', '--retry-all-errors', '--connect-timeout', '30', '--speed-limit', '1024', '--speed-time', '60', '--ssl-no-revoke', '-C', '-', '-A', `Vitrina/${VERSION}`, '-o', part, url];
    let errOut = '';
    const p = spawn('curl.exe', args, { windowsHide: true });
    p.stderr.on('data', (d) => (errOut += d));
    const tick = setInterval(() => (st.download.got = sizeOf(part)), 700);
    p.on('error', (e) => {
      clearInterval(tick);
      reject(e);
    });
    p.on('close', (code) => {
      clearInterval(tick);
      st.download.got = sizeOf(part);
      if (code === 0 && (!size || sizeOf(part) === size)) resolve(true);
      else reject(new Error(errOut.trim().split('\n').pop() || `curl завершился с кодом ${code}`));
    });
  });
}

const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Запускает установку и выключает Витрину. Вызывающий отвечает клиенту до выхода. */
export function install(shutdown) {
  if (!st.canInstall) throw new Error('Установка обновлений работает в программе для Windows. Скачайте установщик со страницы релиза.');
  if (st.download.state !== 'done' || !fs.existsSync(st.download.file)) throw new Error('Сначала скачайте обновление');
  if (!digestOk(st.download.file, st.latest?.asset?.digest)) {
    fs.rmSync(st.download.file, { force: true });
    Object.assign(st.download, { state: 'idle', file: '', got: 0 });
    throw new Error('Файл обновления не совпал с GitHub по контрольной сумме и удалён. Скачайте ещё раз.');
  }
  if (st.installing) return status();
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

let timer = null;
export function startUpdateLoop() {
  if (timer || process.env.VITRINA_NO_UPDATES === '1') return;
  setTimeout(() => check().catch(() => {}), 8000);
  timer = setInterval(() => check().catch(() => {}), EVERY);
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
