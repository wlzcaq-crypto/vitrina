// Загрузка больших файлов с докачкой: обновления программы (updater.js) и распознавание речи (voicelocal.js).
import fs from 'node:fs';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { VERSION } from './version.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function sizeOf(f) {
  try {
    return fs.statSync(f).size;
  } catch {
    return 0;
  }
}
export function errText(e) {
  const c = e?.cause;
  const code = c?.code || e?.code || '';
  if (e?.name === 'AbortError' || /stall/i.test(e?.message || '')) return 'связь оборвалась';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return 'нет доступа к серверу загрузки, проверьте интернет';
  if (/ECONNRESET|ECONNREFUSED|ETIMEDOUT|UND_ERR/.test(code)) return 'сервер загрузки не отвечает или соединение сбрасывается';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return 'антивирус или VPN подменяет сертификат';
  return (c?.message || e?.message || String(e)).slice(0, 160);
}

/** Одна попытка: качаем с места остановки (Range). true, если файл докачан.
 * prog.got и prog.total растут по ходу загрузки.
 * Через node:https, а не fetch: у fetch (undici) при обрыве связи посреди файла бывает падение и вечное ожидание.
 * 30 с без данных — обрываем попытку. */
export function fetchPart(url, part, size, prog = {}) {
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
          return finish(new Error(`ответ сервера ${code}`));
        }
        const append = have > 0 && code === 206;
        if (!append) have = 0;
        prog.got = have;
        const len = Number(res.headers['content-length']) || 0;
        if (!size && len) prog.total = have + len;
        const out = fs.createWriteStream(part, { flags: append ? 'a' : 'w' });
        res.on('data', (c) => (prog.got += c.length));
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
export function curlPart(url, part, size, prog = {}) {
  return new Promise((resolve, reject) => {
    const args = ['-L', '--proto', '=https', '--proto-redir', '=https', '--fail', '-sS', '--retry', '5', '--retry-delay', '3', '--retry-all-errors', '--connect-timeout', '30', '--speed-limit', '1024', '--speed-time', '60', '--ssl-no-revoke', '-C', '-', '-A', `Vitrina/${VERSION}`, '-o', part, url];
    let errOut = '';
    const p = spawn('curl.exe', args, { windowsHide: true });
    p.stderr.on('data', (d) => (errOut += d));
    const tick = setInterval(() => (prog.got = sizeOf(part)), 700);
    p.on('error', (e) => {
      clearInterval(tick);
      reject(e);
    });
    p.on('close', (code) => {
      clearInterval(tick);
      prog.got = sizeOf(part);
      if (code === 0 && (!size || sizeOf(part) === size)) resolve(true);
      else reject(new Error(errOut.trim().split('\n').pop() || `curl завершился с кодом ${code}`));
    });
  });
}
