// Обновления из GitHub Releases (репозиторий публичный, ключ не нужен).
// 1. Раз в 6 часов (и по кнопке) смотрим последний релиз: api.github.com/repos/<repo>/releases/latest.
//    Релиз без файла установщика (*Setup*.exe) пропускаем: GitHub Actions ещё собирает его.
// 2. «Скачать обновление»: качаем установщик в data/updates с прогрессом.
// 3. «Установить и перезапустить»: отдельный скрытый PowerShell ждёт, пока Витрина закроется,
//    тихо ставит новую версию (NSIS /S) поверх старой и запускает программу снова.
//    Данные (data\) установщик не трогает: он заменяет только Vitrina.exe и vitrina-server.exe.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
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
  download: { state: 'idle', got: 0, total: 0, file: '', error: '' }, // idle | loading | done | error
  installing: false,
  canInstall: process.platform === 'win32' && IS_EXE,
};

export function status() {
  return { ...st, download: { ...st.download, file: st.download.file ? path.basename(st.download.file) : '' } };
}

const pickAsset = (rel) => (rel.assets || []).find((a) => /setup.*\.exe$/i.test(a.name)) || null;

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
        asset: asset ? { name: asset.name, size: asset.size, url: asset.browser_download_url } : null,
      };
      st.available = !!asset && cmpVersion(version, VERSION) > 0;
      // уже скачанный файл этой версии
      if (st.available && st.download.state === 'idle') {
        const f = path.join(DIR, asset.name);
        try {
          if (fs.statSync(f).size === asset.size) Object.assign(st.download, { state: 'done', got: asset.size, total: asset.size, file: f });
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
  if (st.download.state === 'done' && st.download.file.endsWith(a.name)) return status();
  fs.mkdirSync(DIR, { recursive: true });
  // старые установщики больше не нужны
  for (const f of fs.readdirSync(DIR)) if (f !== a.name) fs.rmSync(path.join(DIR, f), { force: true, recursive: true });
  const file = path.join(DIR, a.name);
  const part = file + '.part';
  Object.assign(st.download, { state: 'loading', got: 0, total: a.size || 0, file: '', error: '' });
  (async () => {
    try {
      const r = await fetch(a.url, { headers: { 'user-agent': `Vitrina/${VERSION}` }, redirect: 'follow' });
      if (!r.ok || !r.body) throw new Error(`Не скачалось: ответ ${r.status}`);
      st.download.total = Number(r.headers.get('content-length')) || a.size || 0;
      const out = fs.createWriteStream(part);
      for await (const chunk of r.body) {
        st.download.got += chunk.length;
        if (!out.write(chunk)) await new Promise((ok) => out.once('drain', ok));
      }
      await new Promise((ok, bad) => out.end((e) => (e ? bad(e) : ok())));
      if (a.size && fs.statSync(part).size !== a.size) throw new Error('Файл скачался не целиком, попробуйте ещё раз');
      fs.renameSync(part, file);
      Object.assign(st.download, { state: 'done', file });
      console.log(`Обновление ${st.latest.version} скачано: ${file}`);
    } catch (e) {
      fs.rmSync(part, { force: true });
      Object.assign(st.download, { state: 'error', error: e?.message || String(e) });
      console.error('Обновление не скачалось:', e);
    }
  })();
  return status();
}

const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Запускает установку и выключает Витрину. Вызывающий отвечает клиенту до выхода. */
export function install(shutdown) {
  if (!st.canInstall) throw new Error('Установка обновлений работает в программе для Windows. Скачайте установщик со страницы релиза.');
  if (st.download.state !== 'done' || !fs.existsSync(st.download.file)) throw new Error('Сначала скачайте обновление');
  if (st.installing) return status();
  st.installing = true;
  // Установщик Tauri (NSIS, для текущего пользователя) помнит папку в HKCU\Software\Vitrina\Vitrina.
  // Если программа запущена не из установленной папки (собрана npm run desktop), новая версия встанет в
  // обычную папку, а данные при первом запуске перенесутся сами (lib/migrate.js).
  const log = path.join(DIR, 'install.log');
  const ps = [
    `$ErrorActionPreference = 'SilentlyContinue'`,
    `Start-Transcript -Path ${psq(log)} -Force | Out-Null`,
    `Wait-Process -Id ${process.pid} -Timeout 20`,
    `Start-Sleep -Milliseconds 800`,
    `Get-Process Vitrina, vitrina-server | Stop-Process -Force`,
    `Start-Sleep -Milliseconds 800`,
    `$p = Start-Process -FilePath ${psq(st.download.file)} -ArgumentList '/S' -PassThru -Wait`,
    `"installer exit: $($p.ExitCode)"`,
    `$dir = (Get-ItemProperty 'HKCU:\\Software\\Vitrina\\Vitrina' -ErrorAction SilentlyContinue).'(default)'`,
    `if (-not $dir) { $dir = Join-Path $env:LOCALAPPDATA 'Vitrina' }`,
    `$exe = Join-Path $dir 'Vitrina.exe'`,
    `if (-not (Test-Path $exe)) { $exe = ${psq(path.join(path.dirname(DATA_DIR), 'Vitrina.exe'))} }`,
    `"start: $exe"`,
    `Start-Process -FilePath $exe`,
    `Stop-Transcript | Out-Null`,
  ].join('\n');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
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
