// Отдельный процесс, в котором живёт модель распознавания речи (запускает voicelocal.js).
// Рабочая папка процесса — папка с моделью: пути получаются короткими, и русские буквы в имени пользователя не мешают.
// Команды приходят строками JSON в stdin, ответы уходят в stdout строками «@{…}». Программа закрылась — stdin оборвался, выходим.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { untarBz2, untgz } from './untar.js';

const RATE = 16000;
const MODEL_FILES = {
  'encoder.int8.onnx': '369f35a71bf288d3b8e0391fabd8dba5f2314088d440bca474056b7b4b6e66bf',
  'decoder.onnx': '38fc7475443ea2a26f63211ca350f73ac50fff824ab7a3876ee2bd610c53bbc4',
  'joiner.onnx': '602ff7017a93311aad34df1437c8d7f49911353c13d6eae7a6ee7b041339465c',
  'tokens.txt': '39abae20e692998290c574e606f11a9edef2902a1995463fcff63d1490cf22b7',
  'example.wav': 'd8aaaa18a5098d7c6de0595ae7ac1e64cacd0d4022af3595213bdaf23be77e69',
  LICENSE: 'f00de6715714c7a63d08639cdbfaa40224eefc407302614bd19f1a8b98c875aa',
};
// Слова, которые модель без подсказки путает («барбешпы», «2G»). Подсказка только склоняет выбор,
// если звучит похоже: на обычных фразах («ссылка», «кофе», «денег») проверено, что лишнего не вставляет.
const WORDS =
  'барбершоп барбершопы барбершопа барбершопов барбершопе барбершопам Барбершоп Барбершопы 2ГИС 2GIS Telegram WhatsApp MAX Vercel рассылка рассылку рассылки рассылкой сделка сделок сделки сделку лиды лидов воронка воронку шиномонтаж демо-сайт';
const WORDS_SCORE = 2.2;

/** Разложить слово на кусочки из словаря модели */
export function toTokens(word, known) {
  let rest = '▁' + word;
  const out = [];
  while (rest) {
    let n = rest.length;
    while (n && !known.has(rest.slice(0, n))) n--;
    if (!n) return null;
    out.push(rest.slice(0, n));
    rest = rest.slice(n);
  }
  return out.join(' ');
}

/** Отсчёты из WAV: 16 бит, моно, 16 кГц */
export function wavSamples(buf) {
  let p = 12;
  let fmt = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    const at = p + 8;
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(at), channels: buf.readUInt16LE(at + 2), rate: buf.readUInt32LE(at + 4), bits: buf.readUInt16LE(at + 14) };
    if (id === 'data') {
      if (!fmt || fmt.format !== 1 || fmt.channels !== 1 || fmt.rate !== RATE || fmt.bits !== 16) break;
      const n = Math.floor(Math.min(size, buf.length - at) / 2);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(at + i * 2) / 32768;
      return out;
    }
    p = at + size + (size & 1);
  }
  throw new Error('нужна запись WAV: 16 бит, моно, 16 кГц');
}

/** Тихую запись делаем громче: некоторые микрофоны пишут едва слышно */
export function louder(s) {
  let peak = 0;
  for (const v of s) peak = Math.max(peak, Math.abs(v));
  const k = peak ? Math.min(10, 0.7 / peak) : 1;
  return k > 1 ? s.map((v) => v * k) : s;
}

/** Модель рассчитана на куски до 25 секунд. Длинную запись режем в самом тихом месте между 14-й и 22-й секундой. */
export function splitQuiet(s) {
  const out = [];
  const win = RATE * 0.2;
  let from = 0;
  while (s.length - from > 24 * RATE) {
    let best = Infinity;
    let cut = 0;
    for (let p = from + 14 * RATE; p < from + 22 * RATE; p += win / 2) {
      let sum = 0;
      for (let i = p; i < p + win; i++) sum += s[i] * s[i];
      if (sum < best) {
        best = sum;
        cut = p + win / 2;
      }
    }
    out.push(s.subarray(from, cut));
    from = cut;
  }
  out.push(s.subarray(from));
  return out;
}

let model = null;
function load() {
  if (model) return model;
  const m = { exports: {} };
  process.dlopen(m, path.resolve('sherpa-onnx.node'), os.constants.dlopen?.RTLD_NOW);
  const lib = m.exports;
  const handle = lib.createOfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 64 },
    modelConfig: {
      transducer: { encoder: 'encoder.int8.onnx', decoder: 'decoder.onnx', joiner: 'joiner.onnx' },
      modelType: 'nemo_transducer',
      tokens: 'tokens.txt',
      numThreads: Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2))),
      provider: 'cpu',
      debug: 0,
    },
    decodingMethod: 'modified_beam_search',
    maxActivePaths: 4,
    hotwordsScore: WORDS_SCORE,
  });
  if (!handle) throw new Error('модель не загрузилась');
  const known = new Set(fs.readFileSync('tokens.txt', 'utf8').split('\n').map((x) => x.replace(/ \d+\r?$/, '')));
  const words = WORDS.split(' ').map((w) => toTokens(w, known)).filter(Boolean).join('/');
  model = (samples) => {
    const stream = lib.createOfflineStream(handle, words);
    lib.acceptWaveformOffline(stream, { samples, sampleRate: RATE });
    lib.decodeOfflineStream(handle, stream);
    return JSON.parse(lib.getOfflineStreamResultAsJson(stream)).text.trim();
  };
  return model;
}

function recognize(wav) {
  const run = load();
  return splitQuiet(louder(wavSamples(wav))).map((x) => run(Float32Array.from(x))).filter(Boolean).join(' ').replace(/2GIS/g, '2ГИС');
}

function unpack({ engine, model: archive }) {
  const save = (pick) => (name) => {
    const file = path.posix.basename(name);
    if (!pick(file)) return null;
    const fd = fs.openSync(file, 'w');
    const h = crypto.createHash('sha256');
    return {
      write(c) {
        h.update(c);
        fs.writeSync(fd, c);
      },
      end() {
        fs.closeSync(fd);
        done.set(file, h.digest('hex'));
      },
    };
  };
  const done = new Map();
  // архив с программой уже сверен по SHA-256 целиком, а модель после распаковки сверяем ещё раз по файлам
  untgz(fs.readFileSync(engine), save((f) => /\.(node|dll|so|dylib)$/.test(f)));
  untarBz2(fs.readFileSync(archive), save((f) => f in MODEL_FILES));
  for (const [f, want] of Object.entries(MODEL_FILES)) if (done.get(f) !== want) throw new Error(`файл ${f} распаковался с ошибкой`);
}

const DO = {
  load: () => void load(),
  text: ({ wav }) => ({ text: recognize(Buffer.from(wav, 'base64')) }),
  check: () => ({ text: recognize(fs.readFileSync('example.wav')) }),
  unpack,
};

export function runVoiceWorker() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    const m = JSON.parse(line);
    let r;
    try {
      r = DO[m.do](m);
    } catch (e) {
      r = { error: e?.message || String(e) };
    }
    process.stdout.write(`@${JSON.stringify({ id: m.id, ...r })}\n`);
  });
  rl.on('close', () => process.exit(0));
}

if (process.argv[1] === import.meta.filename) runVoiceWorker();
