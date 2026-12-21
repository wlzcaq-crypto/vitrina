// Распознавание речи на самом компьютере: без нейросети в «Настройках», без ключей и без интернета.
// Модель GigaAM v3 (Сбер, лицензия MIT) сразу ставит знаки препинания и пишет числа цифрами,
// запускает её sherpa-onnx (Apache 2.0). Вместе это 180 МБ, поэтому они не лежат в установщике,
// а один раз скачиваются по кнопке в data/voice. Файлы сверяются по SHA-256.
// Сама модель работает в отдельном процессе (voice-worker.js): он занимает около 400 МБ памяти,
// не тормозит программу и выключается, если голосом не пользовались 5 минут.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DATA_DIR, IS_EXE, IS_PACKAGED } from './paths.js';
import { curlPart, errText, fetchPart, sleep } from './download.js';

const DIR = path.join(DATA_DIR, 'voice');
const TMP = path.join(DATA_DIR, 'voice-tmp');
const READY = path.join(DIR, 'ready.json');
const PACK = 1; // другой набор файлов — другой номер: старый скачается заново
const IDLE_MS = 5 * 60e3;

const npm = (id) => `https://registry.npmjs.org/sherpa-onnx-${id}/-/sherpa-onnx-${id}-2.0.4.tgz`;
const ENGINES = {
  'win32-x64': { url: npm('win-x64'), size: 9321134, sha256: 'c06fd841b2b3c62b2c4f31b47a5262c4924d30872c2f4b6ba415f8cc40e44cee' },
  'darwin-arm64': { url: npm('darwin-arm64'), size: 10822267, sha256: 'a282cf279c5e437dc66646508952131da7f98c791bdd7c73f7031dcc406c1be0' },
  'darwin-x64': { url: npm('darwin-x64'), size: 12045255, sha256: '59357df99ecbb1ce6a665fd6e848ef8c73336e7c934e8b0078b64dbe2f5df05f' },
  'linux-x64': { url: npm('linux-x64'), size: 11957555, sha256: '12ea991d3532b9f0780071e52d706ff744b3badacd54600652ea667e9a98c7ab' },
};
const MODEL = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-transducer-punct-giga-am-v3-russian-2025-12-16.tar.bz2',
  size: 170197019,
  sha256: 'f9620a0099019c6afcee26525ef9ed3297fa50dd5691c1902af0c948fc1a470b',
};
const engine = ENGINES[`${process.platform}-${process.arch}`];

const st = { state: 'none', got: 0, total: 0, error: '' }; // none | loading | unpacking | ready | error
const isReady = () => {
  try {
    return JSON.parse(fs.readFileSync(READY, 'utf8')).pack === PACK;
  } catch {
    return false;
  }
};
if (engine && isReady()) st.state = 'ready';

export const localReady = () => st.state === 'ready';
export const localStatus = () => ({ ...st, supported: !!engine, size: engine ? engine.size + MODEL.size : 0 });

// ───────── установка ─────────

const sha256 = async (file) => {
  const h = crypto.createHash('sha256');
  for await (const c of fs.createReadStream(file)) h.update(c);
  return h.digest('hex');
};

async function grab({ url, size, sha256: want }, file, before) {
  const prog = {
    set got(v) {
      st.got = before + v;
    },
    get got() {
      return st.got - before;
    },
  };
  let last;
  for (let i = 0; i < 5; i++) {
    if (st.state !== 'loading') throw new Error('загрузка отменена');
    try {
      // последняя попытка в Windows — через curl: у него другой сетевой стек
      if (i === 4 && process.platform === 'win32') await curlPart(url, file, size, prog);
      else await fetchPart(url, file, size, prog);
      if ((await sha256(file)) === want) {
        st.got = before + size;
        return;
      }
      fs.rmSync(file, { force: true });
      last = new Error('файл повреждён при загрузке');
    } catch (e) {
      last = e;
    }
    console.warn(`Голос: попытка ${i + 1} не удалась: ${errText(last)}`);
    await sleep(1500 * (i + 1));
  }
  throw last;
}

/** Начать загрузку. Возвращается сразу, ход виден в localStatus(). Недокачанное продолжается с места остановки. */
export function installLocal() {
  if (!engine) throw new Error('Для этой системы распознавания на компьютере нет');
  if (['loading', 'unpacking', 'ready'].includes(st.state)) return localStatus();
  Object.assign(st, { state: 'loading', got: 0, total: engine.size + MODEL.size, error: '' });
  (async () => {
    try {
      const packs = [path.join(TMP, 'engine.tgz'), path.join(TMP, 'model.tar.bz2')];
      const out = path.join(TMP, 'files');
      fs.mkdirSync(TMP, { recursive: true });
      await grab(engine, packs[0], 0);
      await grab(MODEL, packs[1], engine.size);
      st.state = 'unpacking';
      fs.rmSync(out, { recursive: true, force: true });
      fs.mkdirSync(out);
      const w = startWorker(out);
      try {
        // распаковать и распознать пробную запись: «готово» пишем, только если на этом компьютере всё работает
        await w.ask({ do: 'unpack', engine: packs[0], model: packs[1] }, 10 * 60e3);
        const { text } = await w.ask({ do: 'check' }, 2 * 60e3);
        if (!/лукоморья/i.test(text)) throw new Error('пробная запись не распозналась');
      } finally {
        await w.stop();
      }
      fs.rmSync(DIR, { recursive: true, force: true });
      // антивирус может секунду-другую держать новые файлы
      for (let i = 0; ; i++) {
        try {
          fs.renameSync(out, DIR);
          break;
        } catch (e) {
          if (i > 9) throw e;
          await sleep(1000);
        }
      }
      fs.writeFileSync(READY, JSON.stringify({ pack: PACK, at: new Date().toISOString() }));
      fs.rmSync(TMP, { recursive: true, force: true });
      st.state = 'ready';
      console.log('Голос: распознавание на компьютере готово');
    } catch (e) {
      const text = e?.code === 'ENOSPC' ? 'не хватает места на диске, нужно около 600 МБ' : errText(e);
      Object.assign(st, { state: 'error', error: `Не получилось подготовить распознавание речи: ${text}` });
      console.error('Голос:', e);
    }
  })();
  return localStatus();
}

export async function removeLocal() {
  if (['loading', 'unpacking'].includes(st.state)) throw new Error('Дождитесь конца загрузки');
  await worker?.stop();
  for (const d of [DIR, TMP]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  Object.assign(st, { state: 'none', got: 0, error: '' });
  return localStatus();
}

// ───────── процесс с моделью ─────────

let worker = null;
let idle = 0;

function startWorker(cwd) {
  // из исходников запускаем сам файл, в собранной программе это она же с ключом --voice-worker (app.js)
  const args = !IS_PACKAGED ? [path.join(import.meta.dirname, 'voice-worker.js')] : IS_EXE ? [] : [process.argv[1]];
  const p = spawn(process.execPath, [...args, '--voice-worker'], { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const wait = new Map();
  let seq = 0;
  let buf = '';
  let log = '';
  let dead = null;
  const gone = new Promise((resolve) => {
    const die = (why) => {
      dead ||= new Error(why);
      for (const x of wait.values()) x.no(dead);
      wait.clear();
      resolve();
    };
    p.on('error', (e) => die(`не запустилось: ${e.message}`));
    p.on('close', (code) => die(`распознавание остановилось (код ${code}) ${log.trim().split('\n').pop().slice(0, 200)}`));
  });
  p.stdin.on('error', () => {});
  p.stderr.on('data', (d) => (log = (log + d).slice(-2000)));
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('@{')) continue; // чужой вывод
      const m = JSON.parse(line.slice(1));
      const x = wait.get(m.id);
      wait.delete(m.id);
      if (m.error) x?.no(new Error(m.error));
      else x?.ok(m);
    }
  });
  return {
    alive: () => !dead,
    ask: (msg, ms) =>
      new Promise((resolve, reject) => {
        if (dead) return reject(dead);
        const id = ++seq;
        const t = setTimeout(() => {
          reject(new Error('распознавание не ответило вовремя'));
          p.kill();
        }, ms);
        const fin = (fn) => (v) => {
          clearTimeout(t);
          fn(v);
        };
        wait.set(id, { ok: fin(resolve), no: fin(reject) });
        p.stdin.write(JSON.stringify({ ...msg, id }) + '\n');
      }),
    stop: () => {
      p.kill();
      return gone;
    },
  };
}

function ready() {
  if (!worker?.alive()) worker = startWorker(DIR);
  clearTimeout(idle);
  const w = worker;
  idle = setTimeout(() => w.stop(), IDLE_MS);
  idle.unref();
  return w;
}

/** Загрузить модель заранее, пока человек ещё говорит */
export function warmLocal() {
  if (localReady()) ready().ask({ do: 'load' }, 60e3).catch((e) => console.warn('Голос:', e.message));
}

/** WAV (16 кГц, моно) в текст */
export async function transcribeLocal(wav) {
  const { text } = await ready().ask({ do: 'text', wav: Buffer.from(wav).toString('base64') }, 4 * 60e3);
  return text;
}
