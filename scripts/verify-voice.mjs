// Проверка распознавания речи на компьютере в готовой сборке или из исходников:
//   node scripts/verify-voice.mjs                      — из исходников
//   node scripts/verify-voice.mjs <vitrina-server> […] — собранный сервер и его аргументы
// Скачивает модель (182 МБ) в новую временную папку с русскими буквами, ставит её и распознаёт пробную запись.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const root = path.resolve(import.meta.dirname, '..');
const [exe, ...args] = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'витрина голос '));
const PORT = 4597;
const base = `http://localhost:${PORT}`;
const url = `${base}/api/assistant/voice`;
const srv = spawn(exe ? path.resolve(exe) : process.execPath, [...(exe ? args.map((a) => path.resolve(a)) : [path.join(root, 'app.js')]), '--no-window', `--port=${PORT}`], {
  env: { ...process.env, VITRINA_DATA_DIR: data, VITRINA_NO_UPDATES: '1', NO_OPEN: '1', ...(args.length ? { VITRINA_PACKAGED: '1', VITRINA_APP_DIR: path.dirname(path.resolve(args[0])) } : {}) },
  stdio: ['ignore', 'inherit', 'inherit'],
});
const get = async (u, o = {}) => (await fetch(u, { ...o, headers: { origin: base, ...o.headers } })).json();

try {
  for (let i = 0; ; i++) {
    try {
      await get(url);
      break;
    } catch (e) {
      if (i > 180) throw e;
      await sleep(1000);
    }
  }
  assert.equal((await get(url)).state, 'none');
  let t = Date.now();
  await get(`${url}/install`, { method: 'POST' });
  let st;
  do {
    await sleep(1000);
    st = await get(url);
  } while (['loading', 'unpacking'].includes(st.state));
  assert.equal(st.state, 'ready', st.error);
  console.log(`Скачано и проверено за ${Math.round((Date.now() - t) / 1000)} с`);
  const wav = fs.readFileSync(path.join(data, 'voice', 'example.wav'));
  for (const what of ['первый раз', 'повторно']) {
    t = Date.now();
    const r = await get(url, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav });
    console.log(`${what}, ${Date.now() - t} мс: ${r.text || r.message}`);
    assert.equal(r.via, 'на компьютере');
    assert.match(r.text, /трепетом любви/);
  }
  assert.equal((await get(`${url}/remove`, { method: 'POST' })).state, 'none');
  assert.ok(!fs.existsSync(path.join(data, 'voice')));
  console.log('Голосовой ввод работает');
} finally {
  srv.kill();
  await sleep(1500);
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
