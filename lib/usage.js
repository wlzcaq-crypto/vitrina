// Отметка об установке для автора программы и закрытие доступа.
//   • Что уходит: номер установки, имя компьютера, система и версия. IP и город видит сам сервер.
//     Только после отдельного согласия (public/privacy.md), базы и ключей в отметке нет.
//   • Куда: адрес лежит в service.json в репозитории. Пустой адрес выключает и отметки, и закрытие доступа.
//   • Когда: при запуске и раз в 3 часа, при закрытом доступе раз в 15 минут.
//   • Нет связи: всё работает как раньше. Закрытый доступ без подтверждения сервера сам снимается через 7 дней.
// Номер и состояние лежат в data/install.json, а не в базе: резервная копия с другого компьютера их не переносит.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import { DATA_DIR, IS_PACKAGED } from './paths.js';
import { VERSION } from './version.js';

const REPO = 'wlzcaq-crypto/vitrina';
const SOURCES = process.env.VITRINA_SERVICE_URL
  ? [process.env.VITRINA_SERVICE_URL]
  : [`https://raw.githubusercontent.com/${REPO}/main/service.json`, `https://api.github.com/repos/${REPO}/contents/service.json`];
const ON = IS_PACKAGED || !!process.env.VITRINA_SERVICE_URL; // запуски из исходников и проверки не считаем
const FILE = path.join(DATA_DIR, 'install.json');
const HOLD = 7 * 864e5;
const HOUR = 3600e3;

let st = null;
function load() {
  if (st) return st;
  try { st = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  if (!/^[0-9a-f]{24}$/.test(st?.id || '')) st = { id: crypto.randomBytes(12).toString('hex') };
  return st;
}
function save(patch) {
  Object.assign(load(), patch);
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(st));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('Отметка об установке не сохранилась:', e.message);
  }
}

const clean = (u) => String(u || '').replace(/\/+$/, '');
/** Это программа автора: отметки приходят в его собственный сборщик. Ему доступ закрыть нельзя. */
export function isAuthor() {
  const s = store.settings(), a = load().addr;
  return !!a && !!s.hubSecret && clean(s.hubUrl) === a;
}
/** Сборщик автора уже принимает отметки: можно показывать «Пользователи» в боте. */
export const usersReady = () => isAuthor() && load().ready === load().addr;
export function isBlocked() {
  const x = load();
  return ON && !!x.blocked && !isAuthor() && Date.now() - (x.checkedAt || 0) < HOLD;
}
const agreed = () => store.settings().terms?.data === true;

// null: узнать не вышло (GitHub недоступен), '': автор выключил
async function address() {
  for (const url of SOURCES) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/vnd.github.raw+json', 'user-agent': `Vitrina/${VERSION}` }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) continue;
      const a = clean((await r.json()).users);
      if (!a) return '';
      if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(a) || process.env.VITRINA_SERVICE_URL) return a;
    } catch {}
  }
  return null;
}
async function post(addr, body) {
  const r = await fetch(addr + '/api/u', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('Сервер ответил ' + r.status);
  return r.json();
}

let onChange = () => {};
let last = false;
function settle() {
  const now = isBlocked();
  if (now === last) return;
  last = now;
  onChange(now);
}

let going = null;
/** Отметиться и узнать, открыт ли доступ. true: сервер ответил. Второй вызов подряд ждёт первый: иначе придут два уведомления о новом. */
export function check() {
  if (!ON || !agreed()) return Promise.resolve(false);
  return (going ||= ask().finally(() => { going = null; }));
}
async function ask() {
  const addr = (await address()) ?? (load().addr || null); // GitHub не открылся: спрашиваем по последнему известному адресу
  let ok = false;
  if (addr === '') { save({ addr: '', blocked: false, checkedAt: Date.now() }); ok = true; }
  else if (addr) {
    if (addr !== load().addr) save({ addr });
    try {
      if (isAuthor() && !usersReady()) {
        const h = await import('./hub.js');
        if (await h.registerAuthor(load().id)) save({ ready: addr });
      }
      const r = await post(addr, { i: load().id, v: VERSION, o: process.platform, h: os.hostname().slice(0, 60) });
      if (r.ok || r.reason === 'off') { save({ blocked: !!r.blocked, checkedAt: Date.now(), ...(r.reason === 'off' ? { ready: '' } : {}) }); ok = true; }
    } catch {
      /* нет связи: остаётся то, что было */
    }
  }
  settle();
  return ok;
}

/** Отозвать согласие: удалить сведения у автора и больше не отправлять. */
export async function forget() {
  await going; // отметка в пути вернула бы удалённую запись
  const { addr, id } = load();
  if (addr) await post(addr, { i: id, del: 1 });
  store.updateSettings({ terms: null });
}

let timer = null;
let at = 0;
export function startUsage(changed) {
  onChange = changed;
  last = isBlocked();
  if (!ON || timer) return;
  const tick = () => {
    settle();
    if (!agreed() || Date.now() - at < (isBlocked() ? HOUR / 4 : 3 * HOUR)) return;
    at = Date.now();
    check().catch(() => {});
  };
  setTimeout(tick, 5000).unref?.();
  timer = setInterval(tick, 60e3);
  timer.unref?.();
}
