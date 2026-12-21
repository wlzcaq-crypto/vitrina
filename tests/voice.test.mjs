// Распознавание речи на компьютере: распаковка архивов, разбор записи, нарезка длинной речи. Без сети и без модели.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { bunzip2, tarReader, untgz } from '../lib/untar.js';
import { louder, splitQuiet, toTokens, wavSamples } from '../lib/voice-worker.js';

const RATE = 16000;
const collect = (run) => {
  const parts = [];
  run((c) => parts.push(Buffer.from(c)));
  return Buffer.concat(parts);
};
function wav(samples, { rate = RATE } = {}) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  return b;
}
function tar(files) {
  return Buffer.concat([
    ...Object.entries(files).flatMap(([name, body]) => {
      const h = Buffer.alloc(512);
      h.write(name, 0);
      h.write(body.length.toString(8).padStart(11, '0'), 124);
      h.write('0', 156);
      return [h, Buffer.from(body), Buffer.alloc((512 - (body.length % 512)) % 512)];
    }),
    Buffer.alloc(1024),
  ]);
}

test('bzip2 распаковывается байт в байт', () => {
  // printf 'Витрина aaaaaaaaaaaaaaaaaaaa bbbb abracadabra\n' | bzip2 -9
  const src = Buffer.from('QlpoOTFBWSZTWbKMMdUAABBx6kAQQABAADwAEABQABAAQEJgACAAMUNNMAA0TT1DQHqEjcGateXicNBAoEEw0ueSf4u5IpwoSFlGGOqA', 'base64');
  assert.equal(collect((w) => bunzip2(src, w)).toString(), 'Витрина aaaaaaaaaaaaaaaaaaaa bbbb abracadabra\n');
});
test('оборванный или чужой архив даёт ошибку, а не мусор', () => {
  const src = Buffer.from('QlpoOTFBWSZTWbKMMdUAABBx6kAQQABAADwAEABQABAAQEJgACAAMUNNMAA0TT1DQHqEjcGateXicNBAoEEw0ueSf4u5IpwoSFlGGOqA', 'base64');
  assert.throws(() => bunzip2(src.subarray(0, 50), () => {}));
  assert.throws(() => bunzip2(Buffer.from('PK не bzip2'), () => {}));
});
test('tar читается любыми кусками, ненужные файлы пропускаются', () => {
  const files = { 'a/one.txt': 'привет', 'a/skip.bin': 'x'.repeat(700), 'a/empty': '', 'a/two.txt': 'y'.repeat(512) };
  for (const step of [1, 7, 512, 5000]) {
    const got = {};
    const push = tarReader((name) => {
      if (name.includes('skip')) return null;
      got[name] = '';
      const parts = [];
      return { write: (c) => parts.push(Buffer.from(c)), end: () => (got[name] = Buffer.concat(parts).toString()) };
    });
    const t = tar(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v)])));
    for (let i = 0; i < t.length; i += step) push(t.subarray(i, i + step));
    assert.deepEqual(got, { 'a/one.txt': 'привет', 'a/empty': '', 'a/two.txt': 'y'.repeat(512) });
  }
  let n = 0;
  untgz(zlib.gzipSync(tar({ f: Buffer.from('1') })), () => ({ write() {}, end: () => n++ }));
  assert.equal(n, 1);
});
test('WAV: берём звук, запись с другой частотой не принимаем', () => {
  assert.deepEqual([...wavSamples(wav([0, 16384, -32768]))], [0, 0.5, -1]);
  assert.throws(() => wavSamples(wav([1, 2], { rate: 44100 })), /16 кГц/);
});
test('тихая запись становится громче, нормальная не меняется', () => {
  assert.ok(Math.abs(louder(Float32Array.from([0.1, -0.1]))[0] - 0.7) < 1e-6);
  const loud = Float32Array.from([0.9, -0.2]);
  assert.equal(louder(loud), loud);
  assert.deepEqual([...louder(new Float32Array(3))], [0, 0, 0]);
});
test('длинная речь режется в паузе, ничего не теряется', () => {
  const s = new Float32Array(60 * RATE).fill(0.3);
  s.fill(0, 17 * RATE, 17.5 * RATE);
  const parts = splitQuiet(s);
  assert.equal(parts.reduce((n, x) => n + x.length, 0), s.length);
  assert.ok(parts.every((x) => x.length <= 24 * RATE));
  assert.ok(parts[0].length > 17 * RATE && parts[0].length < 17.5 * RATE);
  assert.equal(splitQuiet(s.subarray(0, 10 * RATE)).length, 1);
});
test('слово раскладывается на кусочки словаря, незнакомое пропускается', () => {
  const known = new Set(['▁б', 'ар', 'бер', 'ш', 'о', 'п', '▁']);
  assert.equal(toTokens('барбершоп', known), '▁б ар бер ш о п');
  assert.equal(toTokens('щука', known), null);
});
