// Отметка об установке для автора программы и закрытие доступа.
//   • Что уходит: номер установки, имя компьютера, система и версия. IP и город видит сам сервер.
//     Только после отдельного согласия (public/privacy.md), базы и ключей в отметке нет.
//     Версия ОС, модель процессора, объём памяти и минуты текущего сеанса — только по дополнительному согласию.
//   • Куда: адрес лежит в service.json в репозитории. Пустой адрес выключает и отметки, и закрытие доступа.
//   • Когда: при запуске и раз в полчаса, при закрытом доступе раз в 15 минут. Не вышло: повтор через 5 минут.
//   • Нет связи: всё работает как раньше. Закрытый доступ без подтверждения сервера сам снимается через 7 дней.
//   • Ключ доступа (lib/hubkeys.js): человек вводит его один раз, он уходит в той же отметке. Нужен ли ключ, решает автор в боте.
//     Витрина закрывается, только если сервер ясно ответил «ключ отключён» или ключ ещё не вводили. Сбой сервера,
//     потерянная база или обрыв связи принятый ключ не отменяют. Автору ключ не нужен.
// Номер и состояние лежат в data/install.json, а не в базе: резервная копия с другого компьютера их не переносит.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import { DATA_DIR, IS_PACKAGED } from './paths.js';
import { VERSION } from './version.js';
import service from '../service.json' with { type: 'json' }; // копия адреса внутри сборки: закрытый репозиторий его не отдаст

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
  return ON && !isAuthor() && ((!!x.blocked && !(x.until && x.until <= Date.now()) && Date.now() - (x.checkedAt || 0) < HOLD) || keyMissing('all'));
}
/** Функции, которые автор может отключить у этой установки. Что отключено, человек видит в программе. */
export const PARTS = { search: 'Поиск заведений', send: 'Рассылка', demo: 'Демо-сайты', ai: 'Нейросеть', bot: 'Telegram-бот' };
const offList = () => { const x = load(); return ON && !isAuthor() && Date.now() - (x.checkedAt || 0) < HOLD ? (Array.isArray(x.off) ? x.off : []).filter((c) => Object.hasOwn(PARTS, c)) : []; };
export const isOff = (code) => offList().includes(code);
export const offText = (code) => `${PARTS[code]}: автор Витрины отключил эту функцию на этом компьютере`;
/** Человек прочитал сообщение автора. */
export function readMessage(id) {
  const x = load();
  if (!x.msg || x.msg.id !== Number(id)) return;
  save({ msg: null, seen: x.msg.id });
  check().catch(() => {});
}
// На старом согласии или без отдельной галочки не читаем даже сведения о процессоре.
// Принято на этом компьютере: перенос базы или восстановление копии не даёт разрешения.
export function rememberDeviceChoice(terms) {
  if (ON) save({ deviceAt: terms.device ? terms.at : 0 });
}
const agreedDevice = () => {
  const t = store.settings().terms;
  return t?.data === true && t.device === true && t.privacy === '5' && t.app === VERSION && !!t.at && t.at === load().deviceAt;
};
const aboutPc = () => ({ os: `${os.version()} (${os.release()}), ${os.arch()}`.slice(0, 80), cpu: (os.cpus()[0]?.model || '').trim().slice(0, 60), mem: Math.round(os.totalmem() / 2 ** 30), up: Math.max(0, Math.floor(Math.min(process.uptime(), (Date.now() - store.settings().terms.at) / 1000) / 60)) });
const agreed = () => store.settings().terms?.data === true;
// до согласия с условиями ничего не закрываем: сначала человек видит окно условий
const keyMissing = (...modes) => agreed() && load().keyState !== 'ok' && modes.includes(load().need ?? (service.keys || ''));

const mask = (k) => (k ? '•••• ' + k.slice(-4) : '');
/** Для экранов: закрыта ли Витрина и почему, какой ключ введён. */
export function accessInfo() {
  const x = load(), blocked = isBlocked();
  return { blocked, agreed: agreed(), deletionPending: deletionPending(), why: blocked ? (keyMissing('all') && !x.blocked ? 'key' : 'ban') : '', until: x.until || 0, author: isAuthor(), key: mask(x.key), keyState: x.keyState || '', need: x.need ?? (service.keys || ''), asked: x.asked || '', on: ON, off: offList().map((c) => PARTS[c]), msg: agreed() ? x.msg || null : null };
}
/** Обновления: нужен ли ключ, которого нет, и чем подтвердить право на закрытый релиз. */
export function updateAccess() {
  const x = load(), ok = isAuthor() || x.keyState === 'ok', addr = x.addr || clean(service.users);
  return { needKey: ON && !isAuthor() && keyMissing('upd', 'all'), addr: ON && ok ? addr : '', body: { i: x.id, k: x.key || '', v: VERSION } };
}

export function normKey(s) {
  let t = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t.length === 18 && t.startsWith('VT')) t = t.slice(2);
  return t.length === 16 ? 'VT-' + t.match(/.{4}/g).join('-') : '';
}
const KEY_ERR = {
  bad: 'Такого ключа нет. Скопируйте его ещё раз целиком.',
  off: 'Этот ключ отключён. Попросите новый у того, кто дал вам Витрину.',
  full: 'Этот ключ уже введён на другом компьютере. Попросите разрешить ещё один.',
};
/** Ввести ключ. Прежний рабочий ключ меняем только на принятый сервером. */
export async function setKey(raw) {
  const key = normKey(raw);
  if (!key) throw new Error('Ключ выглядит так: VT-ABCD-EFGH-JKLM-NPQR. Скопируйте его целиком.');
  if (!ON) throw new Error('Ключ нужен только установленной программе');
  if (!agreed()) throw new Error('Сначала примите условия пользования');
  await going;
  const r = await (going = ask(key).finally(() => { going = null; }));
  if (!r) throw new Error('Нет связи с сервером автора. Попробуйте позже.');
  if (r.key !== 'ok') throw new Error(KEY_ERR[r.key] || 'Автор ещё не включил ключи. Сейчас Витрина работает и без ключа.');
}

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
let onParts = () => {};
let last = false;
let lastOff = '';
function settle() {
  const off = offList();
  if (off.join() !== lastOff) {
    const botChanged = off.includes('bot') !== lastOff.split(',').includes('bot');
    lastOff = off.join();
    onParts(off, botChanged);
  }
  const now = isBlocked();
  if (now === last) return;
  last = now;
  onChange(now);
}

let going = null;
/** Отметиться и узнать, открыт ли доступ. true: сервер ответил. Второй вызов подряд ждёт первый: иначе придут два уведомления о новом. */
export function check() {
  if (!ON || !agreed()) return Promise.resolve(false);
  return (going ||= ask().finally(() => { going = null; })).then((r) => !!r);
}
async function ask(newKey = '') {
  if (load().erase && !(await eraseRecord().catch(() => false))) return false;
  if (!agreed()) return false;
  // GitHub не открылся или репозиторий закрыт: спрашиваем по последнему известному адресу, потом по вшитому в сборку
  const addr = (await address()) ?? (load().addr || clean(service.users) || null);
  let ok = false;
  if (addr === '') { save({ addr: '', off: [], msg: null, blocked: false, need: '', checkedAt: Date.now() }); ok = true; }
  else if (addr) {
    if (addr !== load().addr) save({ addr });
    try {
      if (isAuthor() && !usersReady()) {
        const h = await import('./hub.js');
        if (await h.registerAuthor(load().id)) save({ ready: addr });
      }
      const k = newKey || load().key;
      if (!agreed()) return false;
      const r = await post(addr, { i: load().id, ...(k ? { k } : {}), q: 1, v: VERSION, o: process.platform, h: os.hostname().slice(0, 60), ...(agreedDevice() ? { device: true, s: aboutPc() } : {}), ...(load().seen ? { seen: load().seen } : {}) });
      if (!agreed()) return false;
      if (r.ok || r.reason === 'off') { save({ blocked: !!r.blocked, until: Number(r.until) || 0, checkedAt: Date.now(), ...(r.reason === 'off' ? { ready: '' } : {}), off: Array.isArray(r.off) ? r.off : [], msg: r.msg?.id && r.msg.id !== load().seen ? { id: Number(r.msg.id), t: String(r.msg.t || '').slice(0, 1000) } : null, ...keyPatch(r, newKey) }); ok = r; }
    } catch {
      /* нет связи: остаётся то, что было */
    }
  }
  settle();
  return ok;
}

function keyPatch(r, newKey) {
  if (r.reason === 'off' || !('need' in r)) return {}; // сервер пуст или старой версии: про ключи он ничего не знает
  const x = load(), need = ['upd', 'all'].includes(r.need) ? r.need : '';
  if (newKey) return r.key === 'ok' && !r.k ? { need, key: newKey, keyState: 'ok', asked: '' } : { need };
  // автор одобрил запрос: ключ приходит сам и дальше живёт как введённый, обновления его не трогают
  if (r.key === 'ok' && r.k) return { need, key: normKey(r.k), keyState: 'ok', asked: '' };
  if (x.asked !== (r.ask || '')) save({ asked: r.ask || '' });
  // «такого ключа нет» после принятого: у автора потерялась база, человека из-за этого не закрываем
  if (!x.key || !r.key || (r.key === 'bad' && x.keyState === 'ok')) return { need };
  return { need, keyState: r.key };
}

const APPEAL = {
  empty: 'Напишите сообщение',
  open: 'Доступ уже открыт. Нажмите «Проверить снова».',
  many: 'Сегодня вы уже написали 5 раз. Автор увидит эти сообщения, следующее можно отправить завтра.',
};
/** Сообщение автору с экрана «Доступ закрыт»: приходит ему в бот (lib/hubusers.js). */
export async function appeal(text) {
  if (!agreed()) throw new Error('Сначала примите условия пользования');
  const t = String(text || '').trim().slice(0, 1000);
  if (!t) throw new Error(APPEAL.empty);
  const { addr, id } = load();
  const r = addr ? await post(addr, { i: id, appeal: t, v: VERSION, o: process.platform, h: os.hostname().slice(0, 60) }).catch(() => null) : null;
  if (!r) throw new Error('Нет связи с сервером автора. Попробуйте позже, текст останется здесь.');
  // appeal в ответе ставит только сборщик, который умеет передавать сообщения: старый принял бы это за обычную отметку
  if (!r.appeal) throw new Error(APPEAL[r.reason] || 'Сообщение не отправилось. Попробуйте позже.');
}

/** Запрос на вход вместо ключа: автор одобряет его в боте. true: доступ уже есть. */
export async function requestAccess(text) {
  const t = String(text || '').trim().slice(0, 300);
  if (!t) throw new Error('Напишите, кто вы');
  if (!agreed()) throw new Error('Сначала примите условия пользования');
  const { addr, id } = load();
  const r = addr ? await post(addr, { i: id, want: t, v: VERSION, o: process.platform, h: os.hostname().slice(0, 60) }).catch(() => null) : null;
  if (!r) throw new Error('Нет связи с сервером автора. Попробуйте позже.');
  if (!r.want) throw new Error({ many: 'Сегодня вы уже отправили 5 запросов. Дождитесь ответа автора.', blocked: 'Автор закрыл доступ для этого компьютера.' }[r.reason] || 'Запрос не отправился. Попробуйте позже.');
  if (r.open) return check();
  save({ asked: 'wait', askedAt: Date.now() });
  return false;
}

// При сбое сети повторяем только запрос на удаление, без сведений об устройстве.
let erasing = null;
function eraseRecord() {
  const { addr, id, erase } = load();
  if (!erase || !addr) return Promise.resolve(true);
  return erasing ||= post(addr, { i: id, del: 1 }).then((r) => {
    if (r.ok) save({ erase: false });
    return !!r.ok;
  }).finally(() => { erasing = null; });
}

/** Отозвать согласие: удалить сведения у автора и больше не отправлять. */
export const deletionPending = () => !!load().erase;
export async function forget() {
  store.updateSettings({ terms: null }); // сразу прекращаем отметки, даже если сеть недоступна
  store.flushNow();
  save({ erase: !!load().addr, deviceAt: 0 });
  await going; // отметка в пути вернула бы удалённую запись
  save({ erase: !!load().addr, deviceAt: 0, msg: null, seen: null, key: '', keyState: '', asked: '' });
  settle();
  return eraseRecord().catch(() => false);
}

let timer = null;
let at = 0;
export function startUsage(changed, partsChanged = () => {}) {
  onChange = changed;
  onParts = partsChanged;
  last = isBlocked();
  lastOff = offList().join();
  if (!ON || timer) return;
  const tick = () => {
    settle();
    if (load().erase && !agreed()) {
      if (Date.now() - at >= HOUR / 12) { at = Date.now(); eraseRecord().catch(() => {}); }
      return;
    }
    // первый час после запроса спрашиваем чаще: человек ждёт у экрана
    const every = load().asked === 'wait' && Date.now() - (load().askedAt || 0) < HOUR ? HOUR / 20 : isBlocked() ? HOUR / 4 : HOUR / 2;
    if (!agreed() || Date.now() - at < every) return;
    at = Date.now();
    // сразу после включения компьютера интернета может не быть: не ждём полный срок
    check().catch(() => false).then((ok) => { if (!ok) at = Math.min(at, Date.now() - every + HOUR / 12); });
  };
  setTimeout(tick, 5000).unref?.();
  timer = setInterval(tick, 60e3);
  timer.unref?.();
}
