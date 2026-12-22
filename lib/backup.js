// Копии базы на диске. Каждая пишется во временный файл, читается обратно и только потом занимает своё место:
// оборванная запись не выглядит готовой копией.
//
// inner: data/backups рядом с базой (с ключами). outer: отдельная папка вне программы (без ключей), остаётся,
// даже если папку программы удалили. Ежедневные копии (-auto) считаются отдельно, другие их не вытесняют.
import fs from 'node:fs';
import path from 'node:path';

export const DAILY_KEEP = 14, OTHER_KEEP = 10;
const NAME = /^db-(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)[\w-]*\.json$/;
const p2 = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const isDaily = (name) => /-auto(-\d+)?\.json$/.test(name);
export const isBackup = (o) => !!o && typeof o === 'object' && !!o.leads && typeof o.leads === 'object' && !Array.isArray(o.leads);

function writeChecked(dir, name, body, count) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name), tmp = file + '.tmp';
  try {
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeFileSync(fd, body); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const back = JSON.parse(fs.readFileSync(tmp, 'utf8'));
    if (!isBackup(back) || Object.keys(back.leads).length !== count) throw new Error('Копия записалась не полностью');
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

function scan(dir, out) {
  if (!dir) return [];
  try {
    return fs.readdirSync(dir).filter((n) => NAME.test(n)).flatMap((name) => {
      try {
        const st = fs.statSync(path.join(dir, name)), [, d, h, m] = NAME.exec(name);
        // порядок по имени: дату файла меняют копирование и OneDrive
        return [{ name, at: new Date(`${d}T${h}:${m}:00`).getTime(), mt: st.mtimeMs, size: st.size, daily: isDaily(name), ...(out ? { out: true } : {}) }];
      } catch { return []; }
    }).sort((a, b) => b.at - a.at || b.mt - a.mt);
  } catch {
    return [];
  }
}

function rotate(dir) {
  const all = scan(dir);
  for (const b of [...all.filter((x) => x.daily).slice(DAILY_KEEP), ...all.filter((x) => !x.daily).slice(OTHER_KEEP)]) fs.rmSync(path.join(dir, b.name), { force: true });
}

export function createBackups({ inner, outer = '' }) {
  const last = { error: '', outerError: '' };
  const outerDir = outer && path.resolve(outer) !== path.resolve(inner) ? outer : '';

  /** snap({ withKeys }) отдаёт базу целиком. Папка снаружи не записалась: главная копия всё равно есть. */
  function write(snap, tag = '', now = new Date()) {
    const full = snap({ withKeys: true }), count = Object.keys(full.leads).length;
    const base = `db-${day(now)}_${p2(now.getHours())}-${p2(now.getMinutes())}${tag ? '-' + tag : ''}`;
    let name = base + '.json';
    for (let i = 2; fs.existsSync(path.join(inner, name)); i++) name = `${base}-${i}.json`; // вторая за ту же минуту первую не затирает
    writeChecked(inner, name, JSON.stringify(full), count);
    rotate(inner);
    if (outerDir && count) {
      try {
        writeChecked(outerDir, name, JSON.stringify(snap({ withKeys: false })), count);
        rotate(outerDir);
        last.outerError = '';
      } catch (e) { last.outerError = e.message; }
    }
    return name;
  }

  function list() {
    const a = scan(inner), have = new Set(a.map((x) => x.name));
    return [...a, ...scan(outerDir, true).filter((x) => !have.has(x.name))].sort((x, y) => y.at - x.at || y.mt - x.mt).map(({ mt, ...x }) => x);
  }

  function read(name) {
    if (!NAME.test(name)) throw new Error('Неверное имя копии');
    const file = [inner, outerDir].filter(Boolean).map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
    if (!file) throw new Error('Этой копии уже нет');
    let o = null;
    try { o = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    if (!isBackup(o)) throw new Error('Эта копия повреждена, выберите другую');
    return { ...o, at: o.at || fs.statSync(file).mtimeMs };
  }

  /** Одна копия на каждый календарный день. Пустую базу не копируем: она вытеснила бы настоящие копии. */
  function daily(snap, count, now = new Date()) {
    const key = 'db-' + day(now);
    if (!count || scan(inner).some((x) => x.daily && x.name.startsWith(key))) return '';
    try {
      const name = write(snap, 'auto', now);
      last.error = '';
      return name;
    } catch (e) {
      last.error = e.message;
      console.error('Копия базы не записалась:', e.message);
      return '';
    }
  }

  /** Самая свежая копия, которая читается. */
  function latest() {
    for (const { name } of list()) try { return { name, data: read(name) }; } catch {}
    return null;
  }
  return { write, list, read, daily, latest, last, inner, outer: outerDir };
}

// Переписка целиком лежит отдельно от базы, файлом на карточку: data/chats/<карточка>.json. В копии это поле chatFiles.
const CHAT = /^[\w%~!'()-]+\.json$/;
export function readChats(dir) {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => CHAT.test(n)); } catch { return out; }
  for (const n of names) try { out[n] = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch {}
  return out;
}
/** Возвращаем только пропавшие файлы: в тех, что на месте, переписка свежее. */
export function writeChats(dir, files) {
  for (const [n, body] of Object.entries(files || {})) {
    const f = path.join(dir, n);
    if (!CHAT.test(n) || fs.existsSync(f)) continue;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(body));
    fs.renameSync(f + '.tmp', f);
  }
}
