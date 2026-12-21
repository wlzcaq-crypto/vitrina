// Распаковка .tar.bz2 и .tgz без внешних программ: в Windows и Linux архиватора может не оказаться.
// Нужна только распознаванию речи (voice-worker.js). Целостность файлов проверяет вызывающий по SHA-256.
import zlib from 'node:zlib';

/** Разбор tar по кускам. onFile(имя, размер) возвращает { write(кусок), end() } или null, если файл не нужен. */
export function tarReader(onFile) {
  const header = Buffer.alloc(512);
  let filled = 0; // сколько байт заголовка набрано
  let left = 0; // сколько байт текущего файла осталось
  let pad = 0;
  let sink = null;
  return (chunk) => {
    let p = 0;
    while (p < chunk.length) {
      if (left) {
        const n = Math.min(left, chunk.length - p);
        sink?.write(chunk.subarray(p, p + n));
        left -= n;
        p += n;
        if (!left) {
          sink?.end();
          sink = null;
        }
      } else if (pad) {
        const n = Math.min(pad, chunk.length - p);
        pad -= n;
        p += n;
      } else {
        const n = Math.min(512 - filled, chunk.length - p);
        chunk.copy(header, filled, p, p + n);
        filled += n;
        p += n;
        if (filled < 512) continue;
        filled = 0;
        const name = header.toString('utf8', 0, 100).replace(/\0[\s\S]*$/, '');
        if (!name) continue; // пустые блоки в конце архива
        const size = parseInt(header.toString('ascii', 124, 136).replace(/[^0-7]/g, '') || '0', 8);
        const isFile = header[156] === 0 || header[156] === 48;
        left = size;
        pad = (512 - (size % 512)) % 512;
        sink = isFile ? onFile(name, size) : null;
        if (!size) {
          sink?.end();
          sink = null;
        }
      }
    }
  };
}

export const untgz = (buf, onFile) => tarReader(onFile)(zlib.gunzipSync(buf));
export const untarBz2 = (buf, onFile, onProgress) => bunzip2(buf, tarReader(onFile), onProgress);

/** bzip2: отдаёт распакованные данные блоками до 900 КБ. onProgress(доля от 0 до 1). */
export function bunzip2(src, write, onProgress = () => {}) {
  let pos = 0;
  let acc = 0;
  let cnt = 0;
  // читаем до 24 бит за раз: всё помещается в 32-битное целое
  const bits = (n) => {
    while (cnt < n) {
      if (pos >= src.length) throw new Error('архив оборван');
      acc = ((acc & 0xffffff) << 8) | src[pos++];
      cnt += 8;
    }
    cnt -= n;
    return (acc >>> cnt) & ((1 << n) - 1);
  };
  if (bits(24) !== 0x425a68) throw new Error('это не архив bzip2');
  const max = (bits(8) - 48) * 100000;
  if (!(max >= 100000 && max <= 900000)) throw new Error('архив повреждён');
  const tt = new Uint32Array(max);
  const out = Buffer.allocUnsafe(1 << 20);

  for (;;) {
    const magic = bits(24) * 0x1000000 + bits(24);
    if (magic === 0x177245385090) return onProgress(1); // конец архива
    if (magic !== 0x314159265359) throw new Error('архив повреждён');
    bits(16); // контрольная сумма блока: файлы целиком сверяются по SHA-256
    bits(16);
    if (bits(1)) throw new Error('архив повреждён');
    const origin = bits(24);

    // какие байты встречаются в блоке
    const seq = [];
    const groups = bits(16);
    for (let i = 0; i < 16; i++) {
      if (!(groups & (0x8000 >> i))) continue;
      const m = bits(16);
      for (let j = 0; j < 16; j++) if (m & (0x8000 >> j)) seq.push(i * 16 + j);
    }
    const alpha = seq.length + 2;
    const nTables = bits(3);
    const nSel = bits(15);
    if (nTables < 2 || nTables > 6 || !nSel || !seq.length) throw new Error('архив повреждён');
    const mtfT = [0, 1, 2, 3, 4, 5];
    const selectors = new Uint8Array(nSel);
    for (let i = 0; i < nSel; i++) {
      let j = 0;
      while (bits(1)) if (++j >= nTables) throw new Error('архив повреждён');
      const [t] = mtfT.splice(j, 1);
      mtfT.unshift(t);
      selectors[i] = t;
    }
    // таблицы Хаффмана: limit — последний код длины L, base — сдвиг до позиции в perm
    const tables = [];
    for (let t = 0; t < nTables; t++) {
      const lens = new Uint8Array(alpha);
      let len = bits(5);
      for (let i = 0; i < alpha; i++) {
        while (bits(1)) len += bits(1) ? -1 : 1;
        if (len < 1 || len > 20) throw new Error('архив повреждён');
        lens[i] = len;
      }
      const limit = new Int32Array(22).fill(-1);
      const base = new Int32Array(22);
      const perm = [];
      let code = 0;
      for (let L = 1; L <= 20; L++) {
        base[L] = perm.length - code;
        for (let i = 0; i < alpha; i++) {
          if (lens[i] !== L) continue;
          perm.push(i);
          code++;
        }
        limit[L] = code - 1;
        code <<= 1;
      }
      tables.push({ limit, base, perm: Uint16Array.from(perm), min: Math.min(...lens) });
    }

    // символы: повторы (RUNA и RUNB) и «передвинуть вперёд»
    const eob = alpha - 1;
    const counts = new Uint32Array(256);
    let n = 0;
    let sel = 0;
    let inGroup = 0;
    let table = null;
    let run = 0;
    let runBit = 1;
    for (;;) {
      if (!inGroup) {
        if (sel >= nSel) throw new Error('архив повреждён');
        table = tables[selectors[sel++]];
        inGroup = 50;
      }
      inGroup--;
      let L = table.min;
      let code = bits(L);
      while (code > table.limit[L]) {
        if (++L > 20) throw new Error('архив повреждён');
        code = (code << 1) | bits(1);
      }
      const sym = table.perm[table.base[L] + code];
      if (sym < 2) {
        run += runBit << sym;
        runBit <<= 1;
        if (run > max) throw new Error('архив повреждён');
        continue;
      }
      if (run) {
        if (n + run > max) throw new Error('архив повреждён');
        tt.fill(seq[0], n, n + run);
        counts[seq[0]] += run;
        n += run;
        run = 0;
        runBit = 1;
      }
      if (sym === eob) break;
      if (n >= max) throw new Error('архив повреждён');
      const at = sym - 1;
      const b = seq[at];
      for (let i = at; i > 0; i--) seq[i] = seq[i - 1];
      seq[0] = b;
      tt[n++] = b;
      counts[b]++;
    }
    if (origin >= n) throw new Error('архив повреждён');

    // обратное преобразование Барроуза — Уилера
    let sum = 0;
    for (let i = 0; i < 256; i++) {
      const c = counts[i];
      counts[i] = sum;
      sum += c;
    }
    for (let i = 0; i < n; i++) tt[counts[tt[i] & 0xff]++] |= i << 8;
    let cur = tt[origin] >>> 8;
    let same = 0;
    let prev = -1;
    let o = 0;
    for (let i = 0; i < n; i++) {
      const v = tt[cur];
      const b = v & 0xff;
      cur = v >>> 8;
      // после четырёх одинаковых байт идёт число дополнительных повторов
      if (same === 4) {
        if (o + b > out.length) {
          write(out.subarray(0, o));
          o = 0;
        }
        out.fill(prev, o, o + b);
        o += b;
        same = 0;
        prev = -1;
        continue;
      }
      same = b === prev ? same + 1 : 1;
      prev = b;
      if (o === out.length) {
        write(out.subarray(0, o));
        o = 0;
      }
      out[o++] = b;
    }
    if (o) write(out.subarray(0, o));
    onProgress(pos / src.length);
  }
}
