// Мессенджеры по номеру и автоотправка (браузерная часть в lib/messengers.js).
//  • Проверка по номеру: у карточки есть телефон → смотрим, есть ли по нему WhatsApp, Telegram, MAX и сообщество VK,
//    найденное дописываем в контакты с пометкой «найден по номеру» (lead.contactSrc[поле] = 'phone').
//    Сама проверка идёт фоном по одной карточке, с паузами и дневным лимитом: частые запросы по номерам
//    мессенджеры считают спамом.
//  • Автоотправка: по выбранным карточкам программа сама отправляет готовое сообщение (тот же текст, что
//    кнопки быстрой отправки) через Telegram, MAX или WhatsApp, с паузами 2–5 минут, лимитом в день,
//    только в рабочие часы, и отмечает касание. Запускает только человек, после подтверждения.
//  • Авторассылка целиком: перед отправкой сама делает демо-сайт тем, у кого его нет (автоподбор стиля + тексты
//    нейросети, публикация на Vercel), проверяет мессенджеры по номеру, а когда в мессенджере кончился лимит
//    (свой дневной или мессенджер сам сказал «слишком много»), пишет в следующий: MAX → Telegram → WhatsApp → VK.
//  • Ответы: фоном открывает переписки с теми, кому писали, и смотрит, ответили ли. Ответ → статус «Ответили»,
//    отказ → «Отказ», и уведомление (в программе и в Telegram-пульте). Дальше читаем и тех, с кем разговор уже идёт.
//    Грубый отказ нейросеть отличает от обычного и заносит заведение в чёрный список (lib/rude.js).
//  • Перед каждой отправкой lib/send-check.js смотрит, что ссылка на демо открывается у постороннего и что слова
//    «нет сайта» и «нет онлайн-записи» правда. Не прошло: сообщение не уходит, причина в lead.sendCheck и в плашке.
//  • Проба: первое сообщение очереди сначала приходит человеку (в Telegram-бот и в окно программы), заведениям
//    рассылка пишет только после «Всё ок» (snd.trial, trialOk).
//  • Стоп-кран (lib/send-brake.js): несколько отказов или жалоб подряд ставят очередь на паузу.
//  • Здоровье аккаунтов: guard.js замечает признаки блокировки (слетел вход после рассылки, не находятся люди, которым уже
//    писали, жалобы, недоставка), сбавляет темп или останавливает мессенджер; health.js считает цифры для экрана.
//  • Доставка: после каждой отправки messengers.js смотрит в чат. Не ушло: не засчитываем (lead.lost, why 'refused'), это признак
//    риска. Не видно, ушло ли: тоже не засчитываем и второй раз не пишем (lead.unsure), решит чтение чата или человек.
//  • На каждый ответ нейросеть пишет черновик (lib/reply-draft.js), отправляет его только человек кнопкой.
import { randomUUID } from 'node:crypto';
import * as store from './store.js';
import { createQueuePause } from './queue-pause.js';
import { promoFresh } from './promo.js';
import { variantsFor } from '../public/js/pitch.js';
import { ROTATE, rotationSet, assigned, pickVariant } from './rotation.js';
const validDraft = v => v === '' || v === ROTATE || v === 'followup' || variantsFor(store.settings()).some(x => x.id === v);
import { sanitizeContacts } from './analyze.js';
import { followupDue } from './followup.js';
import { hasAi, chat as aiChat, parseJsonReply } from './aiprov.js';
import { splitReplies, reviewOld, isRefusal, plainKind, misread } from './replies.js';
import { answered, answeredPatch, chatChange, chatOf, drafting, makeDraft, suggest, tailOf } from './reply-draft.js';
import { dropChat, loadChat, pushSent, recordChat, sweepChats } from './chat-log.js';
import { isBlocked, isOff, offText } from './usage.js';
import { FILES, chatPlace, chatPlaces, fileSentAt, fileTitle, tgIsChannel, tgPerson } from '../public/js/client-file.js';
import { checkBeforeSend } from './send-check.js';
import { judgeRefusal, judgeLate } from './rude.js';
import { refusalStreak } from './send-brake.js';
import { guardLevel, guardSignal, guardLimit, guardScan, guardRelease, SLOW_GAP } from './guard.js';
import { health, tooFast, calmed } from './health.js';

const DAY = 864e5;
const KEYS = ['wa', 'tg', 'max', 'vk'];
const SEND = ['tg', 'max', 'wa', 'vk']; // куда умеем писать сами
const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const FIELD = { wa: 'whatsapp', tg: 'telegram', max: 'max', vk: 'vk' };
export const DEFAULTS = {
  logged: {}, // wa/tg/max/vk → время, когда видели вход
  autoCheck: true, // проверять новые карточки с телефоном фоном
  checkServices: ['wa', 'tg', 'max', 'vk'],
  checkDaily: 60, // номеров в день
  order: ['tg', 'max', 'wa', 'vk'], // первый — приоритетный мессенджер, дальше запасные
  variant: ROTATE, // текст первого сообщения: по очереди (сравнить подходы), '' — по карточке, иначе один подход для всех
  mode: 'one', // one: только в один (приоритетный, если его нет или кончился лимит — следующий); all: во все найденные
  daily: 40, // сообщений в день всего
  perDay: { max: 10, tg: 15, wa: 15, vk: 15 }, // новых сообщений в день в каждый мессенджер; дальше пишем в следующий
  chLog: { day: '' }, // сколько сегодня ушло в каждый
  broken: {}, // не прошёл проверку (поменял вид): ch → { day, why }; сегодня пишем в другие
  tested: {}, // ch → день, когда тест самому себе дошёл
  limited: {}, // мессенджер сам сказал «лимит»: ch → день
  guard: {}, // защита аккаунта: ch → { at, why, pauseUntil, slowUntil }, правила в guard.js
  watch: true, // следить за ответами
  watchEvery: 40, // минут между проверками одной переписки
  watchDays: 21, // сколько дней после последнего сообщения ждать ответа
  maxFolder: true, // складывать в MAX всех, кому написали, в папку «Лиды»
  tgFolder: true, // то же в Telegram: папка чатов слева
  trial: true, // первое сообщение рассылки сначала показать человеку
  brakeAfter: 3, // отказов подряд до паузы, 0 — не останавливать
  promo: false, // вместе с первым сообщением отправлять личный ролик (lib/promo.js)
  gapMin: 120, // пауза между сообщениями, секунд
  gapMax: 300,
  breakEvery: 5, // длинный перерыв после стольких сообщений, 0 — без перерывов
  breakMin: 5, // сколько он длится, минут (от и до)
  breakMax: 10,
  from: 9, // рабочие часы (по часам компьютера)
  to: 20,
  show: false, // показывать окно браузера во время отправки
  sentLog: { day: '', n: 0 },
  checkLog: { day: '', n: 0 },
};
const HARD = { daily: 100, perDay: 50, gapMin: 10, checkDaily: 200 };

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener?.('abort', () => { clearTimeout(t); r(); }, { once: true }); });
const today = () => new Date().toLocaleDateString('sv-SE');
const rnd = (a, b) => a + Math.random() * (b - a);

export function cfg() {
  const o = store.settings().outreach || {};
  const c = { ...DEFAULTS, ...o, logged: { ...(o.logged || {}) } };
  // «По карточке» раньше сохранялось само вместе с любой другой настройкой. Один раз включаем «По очереди»,
  // дальше выбор человека не трогаем
  if (!o.rotateSet && !c.variant) c.variant = ROTATE;
  c.rotateSet = true;
  c.daily = Math.max(1, Math.min(HARD.daily, Number(c.daily) || DEFAULTS.daily));
  c.gapMin = Math.max(HARD.gapMin, Number(c.gapMin) || DEFAULTS.gapMin);
  c.gapMax = Math.max(c.gapMin, Number(c.gapMax) || DEFAULTS.gapMax);
  const num = (v, d, max) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.max(0, Math.min(max, +v)) : d);
  c.breakEvery = Math.round(num(c.breakEvery, DEFAULTS.breakEvery, 100));
  c.breakMin = num(c.breakMin, DEFAULTS.breakMin, 240);
  c.breakMax = Math.max(c.breakMin, num(c.breakMax, DEFAULTS.breakMax, 240));
  c.checkDaily = Math.max(1, Math.min(HARD.checkDaily, Number(c.checkDaily) || DEFAULTS.checkDaily));
  c.from = Math.max(0, Math.min(23, Number.isFinite(+c.from) ? +c.from : 9));
  c.to = Math.max(c.from + 1, Math.min(24, Number.isFinite(+c.to) ? +c.to : 20));
  c.order = (Array.isArray(c.order) ? c.order : DEFAULTS.order).filter((k) => SEND.includes(k));
  if (!c.order.length) c.order = [...DEFAULTS.order];
  for (const k of DEFAULTS.order) if (!c.order.includes(k)) c.order.push(k);
  c.perDay = { ...DEFAULTS.perDay, ...(o.perDay || {}) };
  for (const k of SEND) c.perDay[k] = Math.max(0, Math.min(HARD.perDay, Math.round(Number(c.perDay[k]) || 0)));
  if (c.chLog?.day !== today()) c.chLog = { day: today() };
  c.limited = Object.fromEntries(Object.entries(c.limited || {}).filter(([, d]) => d === today()));
  c.broken = Object.fromEntries(Object.entries(c.broken || {}).filter(([, v]) => v?.day === today()));
  c.tested = { ...(c.tested || {}) };
  c.guard = { ...(c.guard || {}) };
  c.promo = c.promo === true;
  c.trial = c.trial !== false;
  c.brakeAfter = Math.round(num(c.brakeAfter, DEFAULTS.brakeAfter, 20));
  c.watch = c.watch !== false;
  c.maxFolder = c.maxFolder !== false;
  c.tgFolder = c.tgFolder !== false;
  c.watchEvery = Math.max(15, Math.min(24 * 60, Number(c.watchEvery) || DEFAULTS.watchEvery));
  c.watchDays = Math.max(1, Math.min(60, Number(c.watchDays) || DEFAULTS.watchDays));
  c.mode = c.mode === 'all' ? 'all' : 'one';
  c.checkServices = (Array.isArray(c.checkServices) ? c.checkServices : DEFAULTS.checkServices).filter((k) => KEYS.includes(k));
  for (const k of ['sentLog', 'checkLog']) if (c[k]?.day !== today()) c[k] = { day: today(), n: 0 };
  return c;
}
function saveCfg(patch) {
  const next = { ...cfg(), ...patch };
  store.updateSettings({ outreach: next });
  return next;
}

let mod = null;
const msgr = async () => (mod ||= await import('./messengers.js'));

// ───────── источник контакта ─────────
/** Откуда контакт: phone (найден по номеру), site (с сайта/таплинка), manual (вписали руками), maps (с карт) */
export function contactSource(lead, field) {
  const s = lead.contactSrc?.[field];
  if (s) return s;
  return sanitizeContacts(lead.contacts)[field] ? 'maps' : '';
}
/** Отметить новые поля контактов источником src (вызывать после mergeContacts) */
export function markSource(lead, before, after, src) {
  const out = { ...(lead.contactSrc || {}) };
  let changed = false;
  for (const f of ['whatsapp', 'telegram', 'max', 'vk', 'instagram', 'email', 'website']) {
    if (!before?.[f] && after?.[f] && !out[f]) {
      out[f] = src;
      changed = true;
    }
    if (before?.[f] && !after?.[f] && out[f]) {
      delete out[f];
      changed = true;
    }
  }
  return changed ? out : null;
}

/** Человек поправил контакты руками: изменённые поля — 'manual', стёртые — без источника */
export function manualSource(lead, before, after) {
  const out = { ...(lead.contactSrc || {}) };
  let changed = false;
  for (const f of ['whatsapp', 'telegram', 'max', 'vk', 'instagram', 'email', 'website']) {
    if ((before?.[f] || '') === (after?.[f] || '')) continue;
    if (after?.[f]) out[f] = 'manual';
    else delete out[f];
    changed = true;
  }
  return changed ? out : null;
}

// ───────── проверка по номеру ─────────
const mobileFirst = (phones) => [...phones].sort((a, b) => (/^79/.test(b) ? 1 : 0) - (/^79/.test(a) ? 1 : 0));

function needsCheck(lead, c) {
  if (!lead || lead.source === 'demo') return [];
  const ct = sanitizeContacts(lead.contacts);
  if (!ct.phones.length) return [];
  const done = lead.msgr?.res || {};
  return c.checkServices.filter((k) => {
    if (!c.logged[k]) return false; // без входа проверить нельзя
    // уже есть с карт или сайта. Канал не в счёт: у владельца может быть личный Telegram на этом номере
    if (ct[FIELD[k]] && contactSource(lead, FIELD[k]) !== 'phone' && !(k === 'tg' && tgIsChannel(lead))) return false;
    const r = done[k];
    if (!r) return true;
    if (r.status === 'yes' || r.status === 'no') return Date.now() - (r.at || 0) > 30 * DAY;
    return Date.now() - (r.at || 0) > DAY * [1, 3, 7][Math.min(2, (r.tries || 1) - 1)]; // login/unknown/error — повторим через день, три, неделю
  });
}
/** Что проверять в фоне: только там, где аккаунту ничего не грозит, и не ту карточку, на которой только что споткнулись */
function autoServices(lead, c) {
  if (!lead || Date.now() - (lead.msgr?.failAt || 0) < 6 * 36e5) return [];
  return needsCheck(lead, c).filter((k) => {
    if (c.broken[k] || c.limited[k] === today()) return false;
    const { level } = guardLevel(c.guard[k]);
    return level !== 'pause' && !(level === 'slow' && c.checkLog.n >= c.checkDaily / 2);
  });
}

/** Проверить одну карточку сейчас. Возвращает обновлённую карточку. */
export async function checkLead(id, { onStep, services, signal } = {}) {
  const c = cfg();
  const lead = store.getLead(id);
  if (!lead) throw new Error('Карточка не найдена');
  const ct = sanitizeContacts(lead.contacts);
  if (!ct.phones.length) throw new Error('В карточке нет телефона');
  const asked = services || needsCheck(lead, c);
  // искать людей по номеру при подозрении на блокировку опаснее всего
  const want = asked.filter((k) => !resting(k, c));
  if (asked.length && !want.length) throw new Error(restWhy(asked[0], c));
  if (!want.length) {
    const notLogged = c.checkServices.filter((k) => !c.logged[k]);
    if (notLogged.length === c.checkServices.length) throw new Error('Сначала войдите в мессенджеры: Настройки → «Мессенджеры и автоотправка»');
    return lead;
  }
  const m = await msgr();
  const phones = mobileFirst(ct.phones).slice(0, 2);
  const res = { ...(lead.msgr?.res || {}) };
  let left = [...want];
  for (const phone of phones) {
    if (!left.length) break;
    const r = await m.checkPhone(phone, left, { onStep, signal });
    bumpCheck();
    for (const [k, v] of Object.entries(r)) {
      if (v.status === 'login') lostLogin(k);
      // «да» по любому номеру важнее «нет» по другому
      const sure = v.status === 'yes' || v.status === 'no';
      if (!res[k] || res[k].status !== 'yes' || v.status === 'yes') res[k] = { ...v, phone, ...(sure ? {} : { tries: (lead.msgr?.res?.[k]?.tries || 0) + 1 }) };
    }
    left = left.filter((k) => res[k]?.status !== 'yes');
  }
  // дописываем найденное в контакты (ничего не затираем)
  const fresh = store.getLead(id);
  if (!fresh) throw new Error('Карточку удалили во время проверки');
  const cur = sanitizeContacts(fresh.contacts);
  const src = { ...(fresh.contactSrc || {}) };
  for (const k of KEYS) {
    const r = res[k];
    if (r?.status !== 'yes' || cur[FIELD[k]]) continue;
    if (k === 'wa') cur.whatsapp = r.phone;
    if (k === 'tg') cur.telegram = r.username || '+' + r.phone;
    if (k === 'max') cur.max = '+' + r.phone;
    if (k === 'vk' && r.url) cur.vk = r.url;
    if (cur[FIELD[k]]) src[FIELD[k]] = 'phone';
  }
  return store.patchLead(id, { contacts: sanitizeContacts(cur), contactSrc: src, msgr: { at: Date.now(), res } });
}

function bumpCheck() {
  const c = cfg();
  saveCfg({ checkLog: { day: today(), n: (c.checkLog.n || 0) + 1 } });
}

// очередь проверок: ручные впереди, фоновые по одной с паузой
const chk = { running: false, queue: [], current: null, step: '', done: 0, errors: [], lastAt: 0 };
// какие карточки поменялись (интерфейс забирает их по ?since=)
const recent = [];
let onLead = () => {};
function touched(lead) {
  if (!lead) return;
  recent.push({ id: lead.id, at: Date.now() });
  if (recent.length > 300) recent.splice(0, 100);
  onLead(lead);
}

export function queueCheck(ids, { front = true, auto = false } = {}) {
  const fresh = ids.filter((id) => !chk.queue.includes(id) && chk.current?.id !== id);
  for (const id of fresh) auto ? autoIds.add(id) : autoIds.delete(id);
  if (front) chk.queue.unshift(...fresh);
  else chk.queue.push(...fresh);
  runChecks();
  return fresh.length;
}
/** Новые карточки из поиска: проверить мессенджеры по номеру фоном (настройка autoCheck, дневной лимит) */
export function autoQueue(ids) {
  const c = cfg();
  if (!c.autoCheck || !KEYS.some((k) => c.logged[k])) return 0;
  const want = ids.filter((id) => autoServices(store.getLead(id), c).length);
  return want.length ? queueCheck(want, { front: false, auto: true }) : 0;
}
const autoIds = new Set();

async function runChecks() {
  if (chk.running) return;
  chk.running = true;
  try {
    while (chk.queue.length) {
      if (snd.running && snd.busy) { await sleep(5000); continue; } // во время отправки браузер занят
      if (rw.running && autoIds.has(chk.queue[0])) { await sleep(3000); continue; } // ответы клиентов важнее фоновой проверки номеров
      const id = chk.queue.shift();
      const l = store.getLead(id);
      if (!l) continue;
      // фоновые проверки (из поиска) упираются в дневной лимит номеров, ручные — нет
      let services;
      if (autoIds.has(id)) {
        autoIds.delete(id);
        const c = cfg();
        services = autoServices(l, c);
        if (c.checkLog.n >= c.checkDaily || !services.length) continue;
      }
      chk.current = { id, name: l.name };
      try {
        const upd = await checkLead(id, { services, onStep: (t) => (chk.step = t) });
        touched(upd);
      } catch (e) {
        // запоминаем сбой, иначе фон вечно брал бы эту же карточку, а до остальных очередь не доходила
        if (services) { const f = store.getLead(id); if (f) store.patchLead(id, { msgr: { ...(f.msgr || {}), failAt: Date.now() } }); }
        chk.errors.push({ id, name: l.name, error: e.message });
        if (chk.errors.length > 30) chk.errors.shift();
      }
      chk.done++;
      chk.lastAt = Date.now();
      chk.current = null;
      chk.step = '';
      if (chk.queue.length) await sleep(rnd(8000, 20000));
    }
  } finally {
    chk.running = false;
    chk.current = null;
  }
}

// фон: раз в несколько минут берём одну карточку, которой нужна проверка
let sweepTimer = null;
function sweep() {
  try {
    const c = cfg();
    if (!c.autoCheck || chk.running || rw.running || isBlocked()) return;
    // рассылка идёт: проверяем в её долгих паузах и пока она стоит на паузе
    if (snd.running && (snd.busy || !(manualPause.paused || snd.trial || snd.nextAt - Date.now() > 2 * 60000))) return;
    if (!KEYS.some((k) => c.logged[k])) return;
    if (c.checkLog.n >= c.checkDaily) return;
    const lead = store
      .allLeads()
      .filter((l) => autoServices(l, c).length)
      // сначала те, кого ещё не проверяли, потом повторы
      .sort((a, b) => !!a.msgr?.at - !!b.msgr?.at || (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (lead) queueCheck([lead.id], { front: false, auto: true });
  } catch {}
}
export function startSweep(notify) {
  if (notify) onLead = notify;
  if (sweepTimer) return;
  sweepTimer = setInterval(sweep, rnd(60, 100) * 1000);
  sweepTimer.unref?.();
  setTimeout(sweep, 30000).unref?.();
}

// ───────── автоотправка ─────────
const snd = { running: false, busy: false, stop: false, queue: [], later: [], opts: {}, total: 0, sent: 0, demos: 0, skipped: [], errors: [], current: null, step: '', nextAt: 0, pausedReason: '', startedAt: 0, endedAt: 0, log: [],
  // trial — показанное человеку сообщение, ждём ответа; approved — одобренное, уйдёт слово в слово; brakeFrom — с какого времени считаем отказы
  trial: null, trialOk: false, approved: null, brake: null, brakeFrom: 0 };
const needTrial = () => snd.opts.trial !== false && !snd.trialOk;
const hooks = { onTrial: null, makeDemo: null, makePromo: null, onReply: null, onAlert: null, decorate: null, clientFile: null, checks: {} };
let sendAbort = null;
const manualPause = createQueuePause(store.DATA_DIR);
let pauseLoaded = false, journalError = '';

/** Куда у карточки можно написать: все мессенджеры по порядку (без учёта входа и лимитов) */
function targets(lead, c = cfg()) {
  const ct = sanitizeContacts(lead.contacts);
  const mx = lead.msgr?.res?.max;
  // MAX ищется прямо по номеру при отправке, поэтому мобильный номер — уже цель для MAX,
  // если проверка не сказала твёрдое «нет». Раньше MAX брался только после удачной проверки,
  // и при приоритете MAX сообщение уходило в Telegram, а MAX даже не открывался.
  const mobile = mobileFirst(ct.phones).find((p) => /^79\d{9}$/.test(p));
  const opts = {
    tg: tgPerson({ ...lead, contacts: ct }),
    max: /^\+?\d{10,13}$/.test(ct.max) ? ct.max.replace(/\D/g, '') : mx?.status === 'yes' ? mx.phone : mobile && mx?.status !== 'no' ? mobile : '',
    wa: ct.whatsapp || '',
    vk: /vk\.(com|ru)\/[\w.]+/.test(ct.vk || '') ? ct.vk : '',
  };
  const list = c.order.filter((ch) => opts[ch]).map((ch) => ({ ch, target: opts[ch] }));
  // куда прошлое сообщение не дошло, туда пробуем в последнюю очередь
  const bad = lead.lost?.ch;
  return bad ? [...list.filter((x) => x.ch !== bad), ...list.filter((x) => x.ch === bad)] : list;
}
/** Мессенджер на сегодня закрыт: свой лимит набран или мессенджер сам сказал «хватит» */
const chFull = (ch, c) => !!c.broken[ch] || c.limited[ch] === today() || (c.chLog[ch] || 0) >= guardLimit(c.perDay[ch], c.guard[ch]);
const resting = (ch, c = cfg()) => guardLevel(c.guard[ch]).level === 'pause';

/** Признак риска для аккаунта: сбавить темп или поставить мессенджер на паузу и сказать об этом человеку */
function risk(ch, kind, detail = '') {
  const c = cfg();
  const r = guardSignal(c.guard[ch], kind, Date.now(), detail);
  if (!r.changed) return;
  const guard = { ...c.guard, [ch]: r.state }, hold = !!r.state.hold;
  // один мессенджер заблокировал: тот же темп опасен и в остальных, его сообщения на них не перекладываем
  if (hold) for (const k of SEND) if (k !== ch && c.logged[k]) guard[k] = guardSignal(guard[k], 'neighbor', Date.now(), `в ${NAMES[ch]} похоже на блокировку`).state;
  saveCfg({ guard });
  snd.log.unshift({ id: '', name: `${NAMES[ch]}: ${r.state.why}, ${hold ? 'больше туда не пишу' : r.level === 'pause' ? 'поставил на паузу' : 'пишу вдвое реже'}`, ch, at: Date.now(), note: true });
  alertUser({ ch, level: r.level, hold, why: r.state.why, until: hold ? 0 : r.level === 'pause' ? r.state.pauseUntil : r.state.slowUntil });
}
function alertUser(a) {
  try { Promise.resolve(hooks.onAlert?.({ name: NAMES[a.ch], ...a })).catch(() => {}); } catch {}
}
/** Мессенджер сказал «хватит»: это лимит на время или ограничение аккаунта (messengers.js различает по тексту) */
const limitKind = (e) => (e.banned ? ['banned', e.quote ? `«${String(e.quote).slice(0, 100)}»` : ''] : ['limit']);
/** Вход слетел сам (не человек нажал «Отключить») */
function lostLogin(ch) {
  const was = cfg().logged[ch];
  saveCfg({ logged: { ...cfg().logged, [ch]: 0 } });
  if (!was) return;
  // вышло вскоре после рассылки: так выглядит блокировка, а не случайный выход
  const wrote = store.allLeads().some((l) => (l.touches || []).some((t) => t.auto && t.at > Date.now() - DAY && String(t.ch || '').split('+').includes(ch)));
  risk(ch, wrote ? 'kicked' : 'login');
}
function scanRisk(ch) {
  const c = cfg();
  const s = guardScan(store.allLeads(), ch, c.guard[ch]?.at || 0);
  if (s) risk(ch, s.kind, s.detail);
}
const scanAll = () => { for (const ch of SEND) if (cfg().logged[ch]) scanRisk(ch); };
/** Почему сейчас нельзя писать первым: для кнопок в карточке */
const restWhy = (ch, c = cfg()) => {
  const g = guardLevel(c.guard[ch]);
  if (g.level !== 'pause') return '';
  return `${NAMES[ch]}: ${g.why}. Новым людям туда сейчас не пишу${g.hold ? '' : ` до ${new Date(g.until).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`}, берегу аккаунт. Снять можно в Настройках, раздел «Мессенджеры и рассылка»`;
};

/** Чем и кому отправлять: { ch, target, list } или { skip: 'почему' } или { later: 'почему' } */
export function channelFor(lead, c = cfg()) {
  const ct = sanitizeContacts(lead.contacts);
  const mobile = mobileFirst(ct.phones).find((p) => /^79\d{9}$/.test(p));
  const all = targets(lead, c);
  const logged = all.filter((x) => c.logged[x.ch]);
  const list = logged.filter((x) => !chFull(x.ch, c));
  if (list.length) return { ...list[0], list };
  if (logged.length) return { later: `на сегодня закрыто: ${logged.map((x) => `${NAMES[x.ch]} (${c.broken[x.ch] ? 'не прошёл проверку' : guardLevel(c.guard[x.ch]).hold ? 'похоже на блокировку, жду вас' : resting(x.ch, c) ? 'пауза, берегу аккаунт' : 'лимит'})`).join(', ')}` };
  if (all.length) return { skip: `не выполнен вход в ${NAMES[all[0].ch]}` };
  if (ct.max && !/^\+?\d{10,13}$/.test(ct.max)) return { skip: 'MAX указан ссылкой: отправить можно только вручную' };
  if (mobile && !lead.msgr?.at) return { skip: 'мессенджеры по номеру ещё не проверены', check: true };
  if (lead.msgr?.at) return { skip: 'по номеру мессенджеров не нашлось' };
  return { skip: 'нет Telegram, MAX, WhatsApp или VK' };
}

// again: человек сам отметил «написать и тем, кому уже писали» — тогда «Отправлено» не мешает
// (уйдёт напоминание, а если касаний не было, первое сообщение). Ответившим, сделкам и отказам не пишем никогда.
// отправили, но в чате сообщения не увидели. Касание после этого — человек сам отметил, что написал
const unsure = (l) => !!l?.unsure && !(l.touches || []).some((t) => t.at > l.unsure.at);
const AGAIN_OK = ['new', 'work', 'demo', 'sent'];
function eligible(lead, s = store.settings(), again = false) {
  if (!lead) return 'карточка удалена';
  if (lead.blocked) return 'в чёрном списке';
  if (lead.source === 'demo') return 'пример, не настоящее заведение';
  if (unsure(lead)) return `не знаю, дошло ли прошлое сообщение в ${NAMES[lead.unsure.ch]}: проверьте чат`;
  if (again) return AGAIN_OK.includes(lead.status || 'new') ? '' : `статус «${{ replied: 'Ответили', deal: 'Сделка', rejected: 'Отказали' }[lead.status] || lead.status}»`;
  const t = lead.touches || [];
  if (!t.length) return ['new', 'work', 'demo'].includes(lead.status || 'new') ? '' : lead.status === 'sent' ? 'уже «Отправлено»' : 'статус уже не «новый»';
  const due = followupDue(lead, s);
  if (!due) return 'уже писали, напоминаний больше не нужно';
  if (due > Date.now()) return 'уже писали, напоминание ещё рано';
  return '';
}

/** План: кому и чем уйдёт, кто и почему пропущен. opts.demo — сделать демо тем, у кого нет; opts.check — проверить номера */
export function plan(ids, opts = {}) {
  const c = cfg();
  const go = [], skip = [];
  const canCheck = KEYS.some((k) => c.logged[k]);
  const past = new Map(); // набор подходов → кому что уже досталось, вместе с этим планом
  for (const id of ids) {
    const l = store.getLead(id);
    const why = eligible(l, undefined, !!opts.again);
    if (why) { skip.push({ id, name: l?.name || '', why, again: !opts.again && !!l && !eligible(l, undefined, true) }); continue; }
    if (opts.variant === 'followup' && !(l.touches || []).length) { skip.push({id,name:l.name,why:'Напоминание доступно только после первого сообщения'}); continue; }
    const r = channelFor(l, c);
    const demo = !!opts.demo && !l.demo?.slug;
    if (r.check && opts.check && canCheck) go.push({ id, name: l.name, ch: '?', chName: 'проверю по номеру', demo, followup: !!(l.touches || []).length });
    else if (r.skip) skip.push({ id, name: l.name, why: r.skip });
    else if (r.later) go.push({ id, name: l.name, ch: 'later', chName: 'завтра', demo, followup: !!(l.touches || []).length });
    else go.push({ id, name: l.name, ch: r.ch, chName: c.mode === 'all' ? r.list.map((x) => NAMES[x.ch]).join(' + ') : NAMES[r.ch], demo, followup: !!(l.touches || []).length });
  }
  // как разойдутся подходы. План примерный: перед самой отправкой подход выбирается заново
  if (opts.variant === ROTATE) for (const x of go) {
    const l = store.getLead(x.id), set = rotationSet(l, store.settings(), { willHaveDemo: x.demo });
    if (!set.length) continue;
    const key = set.join(',');
    if (!past.has(key)) past.set(key, assigned(store.allLeads(), set));
    const p = pickVariant(l, SEND.includes(x.ch) ? x.ch : '', set, past.get(key));
    past.get(key).push(p.row);
    x.variant = p.variant;
  }
  const left = Math.max(0, c.daily - c.sentLog.n);
  const prio = c.order.find((k) => c.logged[k]) || c.order[0];
  const prioHit = go.filter((x) => x.ch === prio).length;
  const prioCheck = go.filter((x) => x.ch !== prio && x.ch !== '?' && opts.check && needsCheck(store.getLead(x.id), c).includes(prio)).length;
  const chLeft = Object.fromEntries(SEND.map((k) => [k, c.logged[k] && !c.broken[k] && c.limited[k] !== today() ? Math.max(0, guardLimit(c.perDay[k], c.guard[k]) - (c.chLog[k] || 0)) : 0]));
  const film = opts.promo ? go.filter((x) => { const l = store.getLead(x.id); return !x.followup && (x.demo || l.demo?.slug); }) : [];
  return { trial: opts.trial !== false, promo: film.length, needPromo: film.filter((x) => !promoFresh(store.getLead(x.id))).length, noPromo: opts.promo ? go.filter((x) => !x.followup).length - film.length : 0, canPromo: !!hooks.makePromo, go, skip, prio, prioHit, prioCheck, prioLogged: !!c.logged[c.order[0]], prioWanted: c.order[0], mode: c.mode, guard: guardView(c), leftToday: left, daily: c.daily, perDay: c.perDay, chLeft, order: c.order, broken: Object.fromEntries(Object.entries(c.broken).map(([k, v]) => [k, v.why])), gapMin: c.gapMin, gapMax: c.gapMax, breakEvery: c.breakEvery, breakMin: c.breakMin, breakMax: c.breakMax, from: c.from, to: c.to, logged: c.logged, needDemo: go.filter((x) => x.demo).length, againCount: skip.filter((x) => x.again).length, again: !!opts.again, ai: hasAi(store.settings()), vercel: !!store.settings().vercelToken };
}

const guardView = (c) => Object.fromEntries(SEND.map((k) => [k, guardLevel(c.guard[k])]).filter(([, v]) => v.level !== 'ok'));

function inHours(c) {
  const h = new Date().getHours();
  return h >= c.from && h < c.to;
}

const stopErr = () => Object.assign(new Error('Остановлено'), { code: 'stopped' });
// Не ждать дольше, чем до «Остановить». Сама работа (демо-сайт, текст нейросети) может тихо закончиться в фоне,
// но отправить она ничего не может.
function untilStop(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    if (signal.aborted) reject(stopErr());
    signal.addEventListener('abort', () => reject(stopErr()), { once: true });
    promise.then(resolve, reject);
  });
}

/**
 * Проверка текста перед отправкой (lib/send-check.js). Отдаёт сообщение, которое можно отправлять, или бросает ошибку с check.
 * plain — запасной текст без утверждений о сайте: на случай, когда Яндекс просит капчу и «сайта нет» не проверить.
 */
async function checked(id, msg, { plain, onStep, signal }) {
  const lead = store.getLead(id);
  const look = (text) => { onStep(`Проверяю ссылку и слова о сайте «${lead.name}»`); return untilStop(checkBeforeSend(store.getLead(id) || lead, text, hooks.checks), signal); };
  let r = await look(msg.text);
  if (r.kind === 'unknown' && plain) {
    const alt = await untilStop(Promise.resolve(plain(store.getLead(id) || lead)), signal);
    if (alt?.text?.trim() && alt.variant !== msg.variant) {
      const again = await look(alt.text);
      if (again.ok) return alt;
      if (again.kind !== 'unknown') r = again;
    }
  }
  if (r.ok) return msg;
  if (store.getLead(id)) touched(store.patchLead(id, { sendCheck: { at: Date.now(), kind: r.kind, why: r.why } }));
  throw Object.assign(new Error(r.why), { check: r.kind, net: !!r.net });
}

// Ограничение могло прийти, пока готовили текст, ждали очередь или открывали окно мессенджера.
function sendRestriction() {
  if (isBlocked()) return { http: 423, error: 'Доступ к Витрине закрыт', locked: true };
  if (isOff('send')) return { http: 403, error: offText('send'), off: 'send' };
  return null;
}

// skipCheck: человек увидел, что не прошло, и всё равно решил отправить
async function sendOne(id, { readyMessage, plain, onStep = () => {}, ch: force, text, manual = false, skipCheck = false, promo = null } = {}) {
  const signal = manual ? undefined : sendAbort?.signal;
  const c = cfg();
  const lead = store.getLead(id);
  const why = eligible(lead, undefined, !manual && !!snd.opts.again);
  // кнопка в карточке: человек сам решил написать, мешает только чёрный список
  if (why && !(manual && lead && !lead.blocked && lead.source !== 'demo')) throw Object.assign(new Error(why), { skip: true });
  let r = channelFor(lead, c);
  if (force) {
    const t = targets(lead, c).find((x) => x.ch === force);
    if (!t) throw new Error(`У заведения нет ${NAMES[force]}`);
    if (restWhy(force, c)) throw new Error(restWhy(force, c));
    r = { ch: force, target: t.target, list: [t] };
  } else if (manual && r.later) {
    // человек нажал сам: лимит программы не держит, пробуем по порядку
    const list = targets(lead, c).filter((x) => c.logged[x.ch] && c.limited[x.ch] !== today() && !c.broken[x.ch] && !resting(x.ch, c));
    if (list.length) r = { ...list[0], list };
  }
  if (r.later) throw Object.assign(new Error(r.later), { later: true });
  if (r.skip) throw Object.assign(new Error(r.skip), { skip: true });
  if (c.sentLog.n >= c.daily) throw Object.assign(new Error(`Дневной лимит ${c.daily} сообщений исчерпан`), { limit: true });
  onStep(`Готовлю текст для «${lead.name}»`);
  let msg = text ? { text: String(text).slice(0, 4000), variant: (lead.touches || []).length ? 'followup' : lead.lastVariant || 'demo' } : await untilStop(Promise.resolve(readyMessage(lead, r.ch)), signal);
  if (!msg?.text?.trim()) throw new Error('Не получилось подготовить текст');
  if (!skipCheck) msg = await checked(id, msg, { plain, onStep, signal });
  const m = await msgr();
  // пока готовили текст, сработал стоп-кран: этому заведению уже не пишем
  if (!manual && snd.brake) throw Object.assign(new Error('Рассылка на паузе'), { code: 'brake' });
  // mode one: по порядку, пока не уйдёт (лимит, нет такого, ошибка → следующий мессенджер);
  // mode all: во все свободные, с короткой паузой между ними
  const done = [], inFolder = [], sentTo = [], missed = [];
  let blind = null;
  let lastErr = null, limits = 0;
  for (const x of r.list) {
    if (c.mode !== 'all' && done.length) break;
    if (done.length) { onStep(`Пауза перед ${NAMES[x.ch]}`); await sleep(rnd(20000, 60000), signal); }
    if (signal?.aborted) break;
    onStep(`${NAMES[x.ch]}: отправляю «${lead.name}»${lastErr ? ` (${NAMES[r.list[r.list.indexOf(x) - 1]?.ch] || 'прошлый'} не вышло)` : ''}`);
    if (c.show) await m.setVisible(true, x.ch).catch(() => {});
    if (signal?.aborted) break;
    const restriction = sendRestriction();
    if (restriction) {
      // Первый канал уже получил сообщение: запишем касание, повторять его при продолжении нельзя.
      if (done.length) break;
      throw Object.assign(new Error(restriction.error), { http: restriction.http, ...(!manual && { code: 'brake' }) });
    }
    try {
      const out = await m.sendMessage(x.ch, x.target, msg.text, { signal });
      done.push(x.ch);
      sentTo.push(x);
      odd[x.ch] = 0;
      logSent(id, x.ch, msg.text, x.target);
      if (x.ch === 'max') noteMax(id, x.target, 'yes', out?.chat);
      if (x.ch === 'tg') noteTg(id, x.target, out?.chat);
      const cc = cfg();
      saveCfg({ chLog: { ...cc.chLog, day: today(), [x.ch]: (cc.chLog[x.ch] || 0) + 1 } });
      if (x.ch === 'max' || x.ch === 'tg') inFolder.push(x);
    } catch (e) {
      if (e.code === 'stopped') break;
      if (e.code === 'login') lostLogin(x.ch);
      if (e.code === 'undelivered') { missed.push(x.ch); risk(x.ch, 'undelivered', 'мессенджер не принял сообщение'); }
      if (e.code === 'unsure') {
        // может, и ушло: в другой мессенджер то же самое не шлём
        blind = { at: Date.now(), ch: x.ch, text: msg.text.slice(0, 4000), variant: String(msg.variant || '').slice(0, 20), auto: !manual, ...(msg.ab ? { ab: msg.ab } : {}) };
        const cc = cfg();
        saveCfg({ chLog: { ...cc.chLog, day: today(), [x.ch]: (cc.chLog[x.ch] || 0) + 1 } }); // попытка была: в лимит мессенджера идёт
        odd[x.ch] = (odd[x.ch] || 0) + 1;
        if (odd[x.ch] >= 2) markBroken(x.ch, 'не вижу отправленных сообщений в чатах');
        lastErr = e;
        break;
      }
      if (e.code === 'no' && x.ch === 'max') noteMax(id, x.target, 'no');
      if (e.code === 'channel') noteChannel(id, x.target);
      if (e.code === 'limit') { limits++; saveCfg({ limited: { ...cfg().limited, [x.ch]: today() } }); risk(x.ch, ...limitKind(e)); snd.log.unshift({ id, name: `${NAMES[x.ch]}: лимит на сегодня, пишу в следующий`, ch: x.ch, at: Date.now(), note: true }); }
      // страница не та, что ждали, и сообщение не ушло: второй раз подряд — значит, мессенджер поменял вид
      if (e.debug && !e.sent) {
        odd[x.ch] = (odd[x.ch] || 0) + 1;
        if (odd[x.ch] >= 2) markBroken(x.ch, e.message);
      }
      lastErr = e;
    }
  }
  // что не дошло: видно в карточке и в «Здоровье аккаунтов»
  const lost = missed.length ? { at: Date.now(), ch: missed.at(-1), why: 'refused', touches: missed.map((ch) => ({ at: Date.now(), ch, auto: !manual })) } : null;
  if ((blind || lost) && store.getLead(id)) touched(store.patchLead(id, { ...(blind ? { unsure: blind } : {}), ...(lost ? { lost } : {}) }));
  if (!done.length) {
    if (signal?.aborted && !lastErr) throw stopErr();
    // вместо человека оказался канал: это не сбой отправки. Есть куда писать ещё — вернёмся позже
    if (lastErr?.code === 'channel') throw Object.assign(lastErr, channelFor(store.getLead(id)).skip ? { skip: true } : { later: true });
    if (limits && limits === r.list.length) throw Object.assign(new Error('Во всех мессенджерах заведения лимит на сегодня'), { later: true });
    throw lastErr || new Error('Не отправилось');
  }
  r = { ...r, ch: done.join('+') };
  saveCfg({ sentLog: { day: today(), n: cfg().sentLog.n + 1 } });
  // касание, как кнопка «Отправил»
  const fresh = store.getLead(id) || lead;
  const touches = [...(fresh.touches || [])];
  touches.push({ at: Date.now(), kind: touches.length ? 'follow' : 'first', variant: String(msg.variant || '').slice(0, 20), ch: r.ch, auto: !manual, ...(msg.ab && !touches.length ? { ab: msg.ab } : {}) });
  const patch = { touches, ...(fresh.lost && !lost ? { lost: null } : {}), ...(fresh.unsure && !blind ? { unsure: null } : {}), ...(fresh.sendCheck ? { sendCheck: null } : {}) };
  if (['new', 'work', 'demo'].includes(fresh.status || 'new')) Object.assign(patch, { status: 'sent', statusAt: Date.now() });
  if (touches.length === 1) patch.sentVariant = msg.variant === 'followup' ? '' : touches[0].variant;
  let out = store.patchLead(id, patch);
  // ролик идёт следом за первым сообщением. Не вышло: сообщение всё равно считается отправленным
  if (promo && touches.length === 1) for (const x of sentTo) out = (await sendPromo(id, x, promo, { signal, onStep })) || out;
  // отправка уже записана: что бы ни случилось с папкой, второй раз не напишем
  for (const x of inFolder) { onStep(`${NAMES[x.ch]}: кладу «${lead.name}» в папку «Лиды»`); out = (await toFolder(id, x, signal)) || out; }
  return { lead: out, ch: r.ch };
}

const PROMO_CAPTION = 'Короткое видео: каким может быть ваш сайт';
async function sendPromo(id, { ch, target }, promo, { signal, onStep }) {
  const lead = store.getLead(id);
  const say = (why) => { snd.log.unshift({ id, name: `«${lead?.name || ''}»: ${why}`, ch, at: Date.now(), note: true }); return null; };
  if (!lead || signal?.aborted || sendRestriction()) return null;
  // та же отметка, что у кнопки «Отправить клиенту»: второй раз этот ролик как новый не предложим
  const mark = (unsure) => {
    const cur = store.getLead(id);
    return cur && store.patchLead(id, { sentFiles: { ...cur.sentFiles, promo: { at: Date.now(), ch, file: FILES.promo.at(lead), ...(unsure ? { unsure: true } : {}) } } });
  };
  onStep(`${NAMES[ch]}: отправляю ролик «${lead.name}»`);
  await sleep(rnd(4000, 9000), signal);
  if (signal?.aborted) return null;
  try {
    const m = await msgr();
    if (signal?.aborted || sendRestriction()) return null;
    const r = await m.sendFile(ch, target, promo.file, { caption: PROMO_CAPTION, name: fileTitle(lead, 'promo'), signal });
    if (!r?.verified) say('ролик отправил, но в чате его не увидел, проверьте');
    return mark(!r?.verified);
  } catch (e) {
    const out = e.sent ? mark(true) : null;
    if (e.code === 'stopped') return out;
    if (e.code === 'limit') { saveCfg({ limited: { ...cfg().limited, [ch]: today() } }); risk(ch, ...limitKind(e)); }
    say(`сообщение ушло, а ролик ${e.sent ? 'мог не дойти' : 'не отправился'} (${e.message})`);
    return out;
  }
}

// Папка «Лиды» в MAX и Telegram. Не вышло — не страшно: попробуем при следующем чтении переписки,
// а после двух неудач подряд до перезапуска программы больше не трогаем.
const folderFails = { max: 0, tg: 0 };
async function toFolder(id, { ch, target }, signal) {
  const c = cfg(), lead = store.getLead(id);
  if (!lead || !c[ch + 'Folder'] || folderFails[ch] >= 2 || signal?.aborted) return null;
  const chat = ch === 'max' ? maxChat(lead, target) : tgChat(lead, target);
  if (!chat || (ch === 'max' ? lead.msgr.res.max.folder : lead.tgChat.folder)) return null;
  try {
    const m = await msgr();
    const put = ch === 'max' ? m.maxToFolder : m.tgToFolder;
    if (!put) return null;
    await put(chat, { signal });
    folderFails[ch] = 0;
    const l = store.getLead(id);
    if (ch === 'tg') return l?.tgChat?.id === chat ? store.patchLead(id, { tgChat: { ...l.tgChat, folder: true } }) : null;
    if (!l?.msgr?.res?.max) return null;
    return store.patchLead(id, { msgr: { ...l.msgr, res: { ...l.msgr.res, max: { ...l.msgr.res.max, folder: true } } } });
  } catch (e) {
    if (e.code !== 'stopped') {
      folderFails[ch] = e.full ? 2 : folderFails[ch] + 1;
      if (folderFails[ch] === 2) snd.log.unshift({ id: '', name: `${NAMES[ch]}: папка «Лиды» не получилась (${e.message}), на рассылку это не влияет`, ch, at: Date.now(), note: true });
      console.warn(`[${ch}] папка «Лиды»:`, e.message);
    }
    return null;
  }
}

// Мессенджер ведёт себя не так, как раньше: сегодня больше туда не пишем, человеку показываем предупреждение
const odd = {}; // ch → сколько непонятных страниц подряд
function markBroken(ch, why) {
  odd[ch] = 0;
  saveCfg({ broken: { ...cfg().broken, [ch]: { day: today(), why: String(why || '').slice(0, 200) } } });
  alertUser({ ch, level: 'broken', why: String(why || '').slice(0, 200), until: 0 });
  snd.log.unshift({ id: '', name: `${NAMES[ch]} поменял вид или не отвечает, сегодня туда не пишу`, ch, at: Date.now(), note: true });
}

// ───────── проверка перед запуском ─────────
const tst = { running: false, list: [], results: {}, current: '', at: 0 };
let testAbort = null;
/** Проверить мессенджеры: вход, кнопки и (раз в день) сообщение самому себе */
async function runTest(list, { force = false } = {}) {
  Object.assign(tst, { running: true, list, results: {}, current: '', at: Date.now() });
  testAbort = new AbortController();
  const signal = testAbort.signal;
  try {
    const m = await msgr();
    for (const ch of list) {
      if (signal.aborted || sendRestriction()) break;
      tst.current = ch;
      let r;
      try { r = await m.selfTest(ch, { signal, send: force || cfg().tested[ch] !== today() }); }
      catch (e) { if (signal.aborted) break; r = { status: 'broken', note: e.message }; }
      if (r.status === 'login') lostLogin(ch);
      if (r.status === 'limit') risk(ch, ...limitKind(r));
      const c = cfg(), broken = { ...c.broken }, limited = { ...c.limited };
      delete broken[ch];
      if (r.status === 'broken') broken[ch] = { day: today(), why: String(r.note || '').slice(0, 200) };
      if (r.status === 'limit') limited[ch] = today();
      if (r.status === 'ok') odd[ch] = 0;
      saveCfg({ broken, limited, logged: { ...c.logged, [ch]: r.status === 'login' ? 0 : c.logged[ch] || Date.now() }, tested: r.sent ? { ...c.tested, [ch]: today() } : c.tested });
      tst.results = { ...tst.results, [ch]: { status: r.status, sent: !!r.sent, note: String(r.note || '').slice(0, 200) } };
    }
  } finally {
    Object.assign(tst, { running: false, current: '' });
  }
}

// MAX по номеру: запомнить, нашёлся ли (чтобы в следующий раз не искать зря и показать в карточке)
function noteMax(id, phone, status, chat) {
  const l = store.getLead(id);
  if (!l) return;
  const was = l.msgr?.res?.max;
  const res = { ...(l.msgr?.res || {}), max: { status, phone: String(phone).replace(/\D/g, ''), at: Date.now(), ...(chat ? { chat: String(chat) } : {}), ...(chat && was?.folder && was.chat === String(chat) ? { folder: true } : {}) } };
  store.patchLead(id, { msgr: { ...(l.msgr || {}), at: l.msgr?.at || Date.now(), res } });
}

// Номер чата Telegram: по нему кладём в папку. Контакт поменяли — это уже другой чат
function noteTg(id, target, chat) {
  const l = store.getLead(id);
  if (!l || !chat || (l.tgChat?.id === String(chat) && l.tgChat.target === target)) return;
  store.patchLead(id, { tgChat: { id: String(chat), target, ...(l.tgChat?.id === String(chat) && l.tgChat.folder ? { folder: true } : {}) } });
}
const tgChat = (lead, target) => (lead.tgChat?.target === target ? lead.tgChat.id : '');

/**
 * В Telegram по адресу из контактов канал, а не человек. Запоминаем адрес (lead.tgChannel): больше туда не пишем и не читаем.
 * Если карточка уже приняла посты канала за ответ клиента, возвращаем её как было.
 */
function noteChannel(id, target) {
  const l = store.getLead(id);
  if (l) touched(store.patchLead(id, { ...forget(l, 'tg', true), tgChannel: String(target), tgChat: null }));
}
// Убрать из карточки «ответ», которого не было: в мессенджере ch нет нашей переписки. unsent — и сообщение туда уйти не могло
function forget(l, ch, unsent = false) {
  // наше сообщение там видно: контакт сменили после отправки или писали в группу. Отметку об отправке не снимаем, иначе напишем второй раз
  const seen = loadChat(l, ch).items.some((x) => x.side === 'out');
  const patch = {}, first = l.firstReply || l.reply;
  for (const k of ['reply', 'firstReply', 'autoReply', 'replyCheck', 'chat']) if (l[k]?.ch === ch) patch[k] = null;
  if (patch.reply === null) {
    patch.replyDraft = null;
    if (l.blocked && l.reply.rude) { store.unblockLead(l.id); patch.blocked = false; }
  }
  const has = (t) => t.auto && String(t.ch || '').split('+').includes(ch);
  const bad = unsent && !seen ? (l.touches || []).filter(has) : [];
  const touches = bad.length ? (l.touches || []).map((t) => (has(t) ? { ...t, ch: String(t.ch).split('+').filter((x) => x !== ch).join('+') } : t)).filter((t) => t.ch || !t.auto) : l.touches || [];
  if (bad.length) Object.assign(patch, { touches, lost: { at: Date.now(), ch, touches: bad } });
  // статус возвращаем, только если его по этому «ответу» поставила программа, а не человек
  const ours = first?.ch === ch && ['replied', 'rejected'].includes(l.status) && Math.abs((l.statusAt || 0) - first.at) < 10000;
  if (ours || (bad.length && l.status === 'sent')) {
    if (touches.length) { if (ours) Object.assign(patch, { status: 'sent', statusAt: touches.at(-1).at || l.statusAt }); }
    else Object.assign(patch, { status: l.demo?.slug ? 'demo' : 'new', statusAt: Date.now(), sentVariant: '' });
  }
  if (!seen) try { dropChat(l.id, ch); } catch (e) { console.warn('[переписка]', e.message); }
  return patch;
}

// Ответ клиенту из карточки: человек прочитал текст и нажал «Отправить». Уходит туда, где клиент написал.
// Лимиты холодной рассылки здесь не действуют (это разговор, а не новое сообщение), в касания и напоминания не идёт.
async function sendAnswer(id, { ch, text }) {
  await toChat(id, ch, (m, target) => m.sendMessage(ch, target, text));
  const fresh = store.getLead(id);
  if (!fresh) throw new Error('Ответ отправлен, но карточку за это время удалили');
  const now = Date.now();
  logSent(id, ch, text);
  return store.patchLead(id, { ...answeredPatch(fresh, now), ...endOfTalk(fresh, ch, text, now) });
}
// конец разговора в карточке ведём по одному мессенджеру: ответ в другом к нему не приклеиваем
const endOfTalk = (lead, ch, text, now) => (lead.chat?.ch && lead.chat.ch !== ch ? {} : { chat: chatOf(ch, [...(lead.chat?.items || []), { side: 'out', text }], now) });
// переписка целиком (lib/chat-log.js). Сообщение уже ушло: сбой записи на диск не должен выглядеть как неотправленное
function logSent(id, ch, text, target = '') {
  const l = store.getLead(id);
  try { if (l) pushSent(l, ch, text, target || targets(l).find((x) => x.ch === ch)?.target || ''); } catch (e) { console.warn('[переписка]', e.message); }
}
function logRead(lead, ch, r, target) {
  try { return recordChat(lead, ch, r.older || r.items, { target, full: !!r.full }); } catch (e) { console.warn('[переписка]', e.message); return null; }
}
// Отправка в чат, где уже переписываются: вход, лимиты и сомнительный исход обрабатываются одинаково для текста и файла
async function toChat(id, ch, send) {
  if (store.getLead(id)?.blocked) throw new Error('Заведение в чёрном списке');
  const t = targets(store.getLead(id)).find((x) => x.ch === ch);
  if (!t) throw new Error(`У заведения нет ${NAMES[ch] || 'мессенджера'} для ответа`);
  if (!cfg().logged[ch]) throw new Error(`Не выполнен вход в ${NAMES[ch]}: Настройки → «Мессенджеры и автоотправка»`);
  const m = await msgr();
  const restriction = sendRestriction();
  if (restriction) throw Object.assign(new Error(restriction.error), { http: restriction.http });
  try {
    const out = await send(m, t.target);
    if (ch === 'max') noteMax(id, t.target, 'yes', out?.chat);
    return out;
  } catch (e) {
    if (e.code === 'login') lostLogin(ch);
    if (e.code === 'channel') noteChannel(id, t.target);
    if (e.code === 'undelivered') risk(ch, 'undelivered', 'мессенджер не принял сообщение');
    if (e.code === 'limit') { saveCfg({ limited: { ...cfg().limited, [ch]: today() } }); risk(ch, ...limitKind(e)); }
    // кнопку уже нажали, но подтверждения нет: сами не повторяем, чтобы клиент не получил одно и то же дважды
    if (e.sent && e.code !== 'undelivered') throw Object.assign(new Error(`${e.message}. Проверьте переписку в ${NAMES[ch]}, прежде чем отправлять ещё раз`), { sent: true });
    throw e;
  }
}
/**
 * Видео или PDF в чат с заведением. lead.sentFiles[kind] = { at, ch, file, unsure } — что и когда ушло;
 * file — время записи самого файла: перезаписанное видео можно отправить снова.
 */
async function sendClientFile(id, kind, { file, text }) {
  const lead = store.getLead(id), ch = chatPlace(lead), stamp = FILES[kind].at(lead);
  const note = (unsure) => {
    const cur = store.getLead(id);
    if (!cur) throw new Error('Файл отправлен, но карточку за это время удалили');
    const now = Date.now(), patch = { sentFiles: { ...cur.sentFiles, [kind]: { at: now, ch, file: stamp, ...(unsure ? { unsure: true } : {}) } } };
    // клиент ждал ответа и получил файл: последнее слово за нами
    if (!unsure && cur.reply?.text) Object.assign(patch, answered(cur) ? {} : answeredPatch(cur, now), endOfTalk(cur, ch, text || `[${FILES[kind].name}]`, now));
    if (!unsure) logSent(id, ch, text || `[${FILES[kind].name}]`);
    return store.patchLead(id, patch);
  };
  let out;
  try { out = await toChat(id, ch, (m, target) => m.sendFile(ch, target, file, { caption: text, name: fileTitle(lead, kind) })); }
  catch (e) { if (e.sent) note(true); throw e; }
  if (!out?.verified) {
    note(true);
    throw new Error(`Отправил, но не увидел файл в переписке. Проверьте чат в ${NAMES[ch]}, прежде чем отправлять ещё раз`);
  }
  return note(false);
}
const busyOnly = (e) => { if (e.http) return e; throw e; };
// Ответ человека важнее очереди: ждём, пока закончится текущее действие рассылки, и занимаем отправку
async function withSender(id, fn) {
  answering.add(id);
  try {
    for (const end = Date.now() + 4 * 60e3; snd.busy; await sleep(500)) if (Date.now() > end) throw Object.assign(new Error('Сейчас идёт автоотправка, попробуйте через минуту'), { http: 409 });
    snd.busy = true;
    try { return await fn(); } finally { snd.busy = false; }
  } finally {
    answering.delete(id);
  }
}

// Пока идёт отправка и пауза после неё, заранее собираем демо следующим в очереди: сообщения их не ждут
const DEMO_AHEAD = 2;
function demosAhead() {
  if (!snd.opts.demo || !hooks.makeDemo || snd.stop || manualPause.paused) return;
  for (const id of snd.queue.slice(0, DEMO_AHEAD)) {
    const l = store.getLead(id);
    if (!l || l.demo?.slug || snd.ahead.has(id) || eligible(l, undefined, !!snd.opts.again)) continue;
    snd.ahead.add(id);
    // не вышло: когда дойдёт очередь, prepare() попробует ещё раз и покажет ошибку
    hooks.makeDemo(id).then((x) => { if (x?.demo?.slug && snd.current?.id !== id) { snd.demos++; touched(x); } promoAhead(); }).catch(() => {});
  }
}

// Ролик снимается пару минут: следующему в очереди начинаем снимать, пока идёт пауза после прошлого сообщения
function promoAhead() {
  if (!snd.opts.promo || !hooks.makePromo || snd.stop || manualPause.paused) return;
  const id = snd.queue.find((x) => { const l = store.getLead(x); return l && !eligible(l, undefined, !!snd.opts.again) && !(l.touches || []).length; });
  if (id && store.getLead(id).demo?.slug) hooks.makePromo(id).then((x) => touched(x.lead)).catch(() => {});
}
async function preparePromo(id, onStep, signal) {
  const l = store.getLead(id);
  if (!snd.opts.promo || !hooks.makePromo || !l?.demo?.slug || (l.touches || []).length || eligible(l, undefined, !!snd.opts.again)) return null;
  // писать сегодня некуда: ролик пока не нужен
  if (!channelFor(l, cfg()).ch) return null;
  onStep(`Снимаю ролик для «${l.name}», это пара минут`);
  try {
    const r = await untilStop(hooks.makePromo(id), signal);
    touched(r.lead);
    return r;
  } catch (e) {
    if (signal?.aborted) throw stopErr();
    snd.log.unshift({ id, name: `«${l.name}»: ролик не снялся, отправляю без него (${e.message})`, at: Date.now(), note: true });
    return null;
  }
}

// Подготовка перед отправкой (авторассылка): демо-сайт и мессенджеры по номеру
async function prepare(id, onStep, signal) {
  let l = store.getLead(id);
  if (!l) return;
  if (snd.opts.demo && !l.demo?.slug && hooks.makeDemo) {
    onStep(`Делаю демо-сайт «${l.name}»`);
    await untilStop(hooks.makeDemo(id, { onStep: (t) => { if (!signal?.aborted) onStep(t); } }), signal);
    l = store.getLead(id);
    if (!l?.demo?.slug) throw new Error('Демо-сайт не собрался');
    touched(l);
  }
  if (snd.opts.check) {
    const c = cfg();
    const r = channelFor(l, c);
    const need = needsCheck(l, c).filter((k) => !resting(k, c));
    // приоритетного мессенджера у карточки пока нет, а по номеру его ещё не искали: сначала ищем его,
    // иначе сообщение уйдёт в запасной только потому, что MAX (или другой приоритетный) не проверяли
    const prio = c.order.find((k) => c.logged[k] && !resting(k, c));
    const prioMissing = prio && !targets(l, c).some((x) => x.ch === prio) && need.includes(prio);
    if ((r.check && need.length) || prioMissing) {
      onStep(`Ищу мессенджеры по номеру «${l.name}»`);
      touched(await checkLead(id, { onStep, signal, services: r.check ? undefined : [prio] }));
    }
  }
}

/** Проба: тот же текст с той же проверкой, но не заведению, а человеку. Лимиты и часы не мешают: наружу ничего не уходит */
async function makeTrial(id, { readyMessage, plain, onStep, signal }) {
  const lead = store.getLead(id), c = cfg();
  const why = eligible(lead, undefined, !!snd.opts.again), r = why ? { skip: why } : channelFor(lead, c);
  if (r.skip) throw Object.assign(new Error(r.skip), { skip: true });
  const ch = r.ch || targets(lead, c).find((x) => c.logged[x.ch])?.ch || '';
  onStep(`Готовлю первое сообщение вам на проверку: «${lead.name}»`);
  let msg = await untilStop(Promise.resolve(readyMessage(lead, ch)), signal);
  if (!msg?.text?.trim()) throw new Error('Не получилось подготовить текст');
  msg = await checked(id, msg, { plain, onStep, signal });
  return { key: randomUUID().slice(0, 8), id, name: lead.name, ch, msg, at: Date.now(), promo: !!snd.opts.promo && !!lead.demo?.slug && !(lead.touches || []).length, tg: null };
}
const linkIn = (text) => text.match(/https?:\/\/[^\s<>"]+/)?.[0].replace(/[.,;:!?)»]+$/, '') || '';
// open: с пометкой владельца, чтобы свой просмотр не считался открытием клиента (lib/beacon.js)
// В самом тексте ссылки может и не быть (сначала предлагаем посмотреть): демо всё равно даём открыть
const ownerLink = (url) => (url && !url.includes('#') ? url + '#v-owner' : url);
const trialView = (t) => t && { key: t.key, id: t.id, name: t.name, ch: t.ch, chName: NAMES[t.ch] || '', text: t.msg.text, url: linkIn(t.msg.text), open: ownerLink(linkIn(t.msg.text) || store.getLead(t.id)?.demo?.publishedUrl || ''), promo: t.promo, at: t.at, tg: t.tg, left: snd.queue.length + snd.later.length };
/** Прислать пробу в бот. tg: true — дошло, false — бота нет или он не на связи, тогда смотрят в окне программы */
async function showTrial(t) {
  let ok = false;
  try { ok = (await hooks.onTrial?.(trialView(t))) === true; } catch {}
  t.tg = ok;
}

/** Стоп-кран: зовём после каждого нового отказа */
function brakeCheck() {
  if (!snd.running || snd.stop || manualPause.paused || needTrial() || (!snd.busy && !snd.queue.length && !snd.later.length)) return;
  const r = refusalStreak(store.allLeads(), snd.brakeFrom, cfg().brakeAfter);
  if (!r) return;
  snd.brake = { at: Date.now(), why: r.why };
  // пауза не записалась на диск: тогда просто останавливаемся, очередь остаётся в памяти
  try { pauseSending(); } catch { snd.stop = true; snd.pausedReason = `${r.why}, остановил рассылку`; }
  snd.log.unshift({ id: '', name: `${r.why}: поставил рассылку на паузу`, at: Date.now(), note: true });
  alertUser({ level: 'brake', why: r.why, names: r.names, left: snd.queue.length + snd.later.length });
}

/** Текст для очереди: выбранный подход или, если стоит «по очереди», тот, который похожие заведения получали реже */
async function queueText(readyMessage, lead, ch) {
  const want = snd.opts.variant || '';
  if (want !== ROTATE) return readyMessage(lead, want);
  const set = rotationSet(lead, store.settings());
  if (!set.length) return readyMessage(lead, '');
  const p = pickVariant(lead, ch, set, assigned(store.allLeads(), set));
  const msg = await readyMessage(lead, p.variant);
  return msg?.variant === p.variant ? { ...msg, ab: p.ab } : msg;
}

async function runSend(readyMessage, recovered = false) {
  if (snd.running) return;
  Object.assign(snd, { running: true, stop: false, startedAt: recovered ? snd.startedAt : Date.now(), endedAt: 0, pausedReason: '' });
  snd.retried = new Set();
  snd.ahead = new Set();
  Object.assign(snd, { trial: null, approved: null, brake: null, brakeFrom: Date.now() });
  if (!recovered) { snd.sinceBreak=0; snd.failures=0; snd.trialOk=false; manualPause.resetSchedule(); }
  sendAbort = new AbortController();
  const signal = sendAbort.signal;
  scanAll(); // признаки могли появиться, пока рассылка стояла
  // Cooldowns and error streaks survive an explicitly saved pause.
  try {
    while ((snd.queue.length || snd.later.length) && !snd.stop) {
      if (manualPause.paused) { await manualPause.wait(); continue; }
      if (snd.trial) { await sleep(500, signal); continue; } // ждём «Всё ок»
      const restriction = sendRestriction();
      if (restriction) { snd.pausedReason = restriction.error; await waitUntil(() => !sendRestriction(), signal); continue; }
      const probe = needTrial();
      if (manualPause.notBefore > Date.now()) {
        snd.nextAt=manualPause.notBefore;
        await sleep(snd.nextAt-Date.now(),signal);
        snd.nextAt=0; continue;
      }
      const c = cfg();
      if (!snd.queue.length) {
        // остались только те, у кого во всех мессенджерах лимит: ждём завтра
        const day = today();
        const bad = Object.keys(c.broken).map((k) => NAMES[k]).join(', ');
        const rest = () => SEND.filter((k) => resting(k)).join();
        const was = rest();
        const held = SEND.filter((k) => c.logged[k] && guardLevel(c.guard[k]).hold), n = snd.later.length;
        snd.pausedReason = held.length && !bad ? `${held.map((k) => NAMES[k]).join(', ')}: похоже на блокировку, больше туда не пишу. Ждут: ${n}. Остановите рассылку или, если с аккаунтом всё хорошо, снимите паузу в настройках` : `${bad ? `${bad}: не прошёл проверку, проверьте в настройках.` : was ? `${was.split(',').map((k) => NAMES[k]).join(', ')}: пауза, берегу аккаунт.` : 'Лимиты мессенджеров на сегодня кончились.'} ${snd.later.length} ${snd.later.length === 1 ? 'заведению' : 'заведениям'} напишу завтра, если не остановите`;
        await waitUntil(() => today() !== day || rest() !== was || (bad && !Object.keys(cfg().broken).length), signal);
        if (snd.stop) break;
        snd.queue.push(...snd.later.splice(0));
        continue;
      }
      if (!probe && c.sentLog.n >= c.daily) { snd.pausedReason = `Дневной лимит ${c.daily} сообщений. Остальные отправлю завтра, если не остановите`; await waitUntil(() => cfg().sentLog.n < cfg().daily, signal); continue; }
      if (!probe && !inHours(c)) { snd.pausedReason = `Вне рабочих часов (${c.from}:00–${c.to}:00). Продолжу утром`; await waitUntil(() => inHours(cfg()), signal); continue; }
      snd.pausedReason = '';
      if (answering.size || snd.busy) { await sleep(500, signal); continue; } // человек отвечает клиенту или отправляет одно сообщение из карточки: сначала его
      const id = snd.queue.shift();
      const l = store.getLead(id);
      // попал в чёрный список, пока стоял в очереди: ни демо, ни ролик ему уже не делаем
      if (l?.blocked) { snd.skipped.push({ id, name: l.name, why: 'в чёрном списке' }); manualPause.persist(snd); continue; }
      snd.current = l ? { id, name: l.name } : null;
      snd.busy = true;
      let held = probe; // этому никто не написал: пауза после него не нужна
      if (!probe) demosAhead();
      try {
        const hadDemo = !!l?.demo?.slug;
        try {
          await prepare(id, (t) => (snd.step = t), signal);
        } catch (e) {
          if (signal.aborted) throw stopErr();
          throw Object.assign(new Error('Подготовка: ' + e.message), { prep: true });
        }
        if (!hadDemo && store.getLead(id)?.demo?.slug) snd.demos++;
        const plain = (lead) => readyMessage(lead, 'demo');
        if (probe) {
          const t = await makeTrial(id, { readyMessage: (lead, ch) => queueText(readyMessage, lead, ch), plain, onStep: (x) => (snd.step = x), signal });
          if (signal.aborted) throw stopErr();
          snd.queue.unshift(id);
          snd.trial = t;
          snd.failures = 0;
          showTrial(t);
          continue;
        }
        // Only text selection changes; channel transport and eligibility checks are unchanged.
        const promo = await preparePromo(id, (t) => (snd.step = t), signal);
        promoAhead();
        const ok = snd.approved?.id === id ? snd.approved.msg : null; // человек видел именно этот текст, другим его не заменяем
        const r = await sendOne(id, { readyMessage: (lead, ch) => ok || queueText(readyMessage, lead, ch), plain: ok ? undefined : plain, onStep: (t) => (snd.step = t), promo });
        snd.sent++;
        snd.sinceBreak++;
        snd.failures = 0;
        snd.log.unshift({ id, name: l?.name, ch: r.ch, at: Date.now() });
        touched(r.lead);
      } catch (e) {
        if (e.code === 'stopped') { /* остановил человек: заведению ничего не ушло */ }
        else if (e.code === 'brake') { snd.queue.unshift(id); held = true; manualPause.resetSchedule(); }
        else if (e.check) {
          // ссылка не открылась совсем: может, это интернет. Пробуем ещё раз в конце очереди, а на третьей подряд останавливаемся
          const again = e.net && !snd.retried.has(id);
          if (again) { snd.retried.add(id); snd.queue.push(id); }
          else snd.skipped.push({ id, name: l?.name || '', why: e.message, check: e.check });
          if (e.net && ++snd.failures >= 3) { snd.stop = true; snd.pausedReason = 'Ссылки на демо не открываются три раза подряд, остановил отправку. Проверьте интернет и Vercel, потом запустите снова'; }
        }
        else if (e.skip) snd.skipped.push({ id, name: l?.name || '', why: e.message });
        else if (e.limit) { snd.queue.unshift(id); }
        else if (e.later) { snd.later.push(id); }
        else if (e.prep) snd.errors.push({ id, name: l?.name || '', error: e.message, at: Date.now() });
        else if (e.debug && !e.sent && !snd.retried.has(id)) {
          // страница мессенджера не та, что ждали, сообщение точно не ушло: заведение не теряем, пробуем ещё раз позже
          snd.retried.add(id);
          snd.queue.push(id);
        }
        else {
          snd.failures++;
          snd.errors.push({ id, name: l?.name || '', error: e.message, at: Date.now() });
          // выкинуло после рассылки: это уже пауза одного мессенджера, а не повод просить войти и начать заново
          if (e.code === 'login' && SEND.some((k) => guardLevel(cfg().guard[k]).hold)) snd.later.push(id);
          else if (e.code === 'login') { snd.queue.unshift(id); snd.stop = true; snd.pausedReason = e.message + '. Войдите и запустите снова'; }
          else if (snd.failures >= 3) { snd.stop = true; snd.pausedReason = 'Три ошибки подряд, остановил отправку. Посмотрите окно браузера и снимки в папке data\\msgr-debug'; }
        }
      } finally {
        snd.busy = false;
        snd.current = null;
        snd.step = '';
        if (snd.approved?.id === id && !snd.queue.includes(id) && !snd.later.includes(id)) snd.approved = null;
        manualPause.persist(snd);
        if (snd.log.length > 200) snd.log.length = 200;
      }
      if (snd.queue.length && !snd.stop && !held) {
        const cc = cfg();
        let wait = rnd(cc.gapMin, cc.gapMax) * 1000;
        // осторожный темп: паузы вдвое длиннее и не короче двух минут
        const careful = SEND.some((k) => cc.logged[k] && guardLevel(cc.guard[k]).level === 'slow' && !chFull(k, cc));
        if (careful) wait = Math.max(wait * 2, rnd(...SLOW_GAP) * 1000);
        // длинный перерыв каждые несколько сообщений (настройка)
        const rest = cc.breakEvery > 0 && snd.sinceBreak >= cc.breakEvery && cc.breakMax > 0;
        if (rest) { wait += rnd(cc.breakMin, cc.breakMax) * 60000; snd.sinceBreak = 0; }
        snd.nextAt = Date.now() + wait;
        manualPause.setSchedule(snd.nextAt);
        manualPause.persist(snd);
        snd.step = rest ? `Перерыв после ${cc.breakEvery} сообщ. (меняется в настройках)` : careful ? 'Пауза длиннее обычной, берегу аккаунт' : 'Пауза перед следующим сообщением';
        await sleep(wait, signal);
        snd.nextAt = 0;
        snd.step = '';
      }
    }
  } finally {
    if (cfg().show) (await msgr()).setVisible(false).catch(() => {});
    Object.assign(snd, { running: false, busy: false, current: null, step: '', nextAt: 0, trial: null, approved: null, endedAt: Date.now() });
    if (manualPause.paused && (snd.stop || (!snd.queue.length && !snd.later.length))) manualPause.release();
    if (snd.stop && !snd.pausedReason) { snd.queue = []; snd.later = []; }
  }
}
async function waitUntil(fn, signal) {
  while (!fn() && !signal.aborted && !snd.stop) await sleep(60000, signal);
}

// ───────── ответы ─────────
// Раз в несколько минут берём несколько карточек «Отправлено» и открываем переписку в том мессенджере,
// куда писали. Есть входящее после нашего сообщения → «Ответили» (или «Отказ»), уведомление.
async function replyKind(text) {
  const t = String(text || '');
  if (isRefusal(t)) return 'no';
  const s = store.settings();
  if (hasAi(s)) {
    try {
      const raw = await Promise.race([
        aiChat(s, [
          { role: 'system', content: 'Ты помогаешь веб-студии разбирать ответы заведений на холодное сообщение с предложением демо-сайта. Ответь JSON {"kind":"yes"|"no"|"auto"|"other"}: yes — интерес, вопрос о цене или просьба показать; no — отказ, «не нужно», «уже есть сайт», просьба не писать, грубость («отстаньте», «идите лесом», мат в наш адрес); auto — написал автоответчик: «спасибо за обращение, скоро ответим», визитка с часами работы, меню бота; other — непонятно, приветствие.' },
          { role: 'user', content: t.slice(0, 1500) },
        ], { json: true, temperature: 0, max: 2048 }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 30000)),
      ]);
      const k = parseJsonReply(raw)?.kind;
      if (['yes', 'no', 'auto', 'other'].includes(k)) return k;
    } catch {}
  }
  return plainKind(t);
}

const rw = { running: false, current: null, lastRun: 0, checked: 0, found: 0, errors: [] };
const news = []; // новые ответы для интерфейса: { id, name, kind, text, ch, at }

const bootAt = Date.now(); // при каждом запуске смотрим всех, кто ждёт ответа, а не только «созревших»
// где идёт разговор: ответ нашла программа, или его вписал человек, а писали мы сами
const talkCh = (l) => l.reply?.ch || String((l.touches || []).filter((t) => t.auto && t.ch).at(-1)?.ch || '').split('+')[0];
function watchList(c) {
  const now = Date.now();
  return store
    .allLeads()
    .filter((l) => {
      const t = l.touches || [];
      if (l.blocked || l.source === 'demo') return false;
      if (unsure(l)) return now - l.unsure.at < 3 * DAY && now - (l.unsure.seen || l.unsure.at) > 10 * 60000;
      // разговор уже идёт: смотрим, не написал ли клиент ещё (только там, где сами нашли его ответ)
      const talk = l.status === 'replied' && !!talkCh(l);
      if (!talk && (l.status !== 'sent' || !t.length)) return false;
      const last = talk ? Math.max(l.reply?.at || 0, l.duty?.answeredAt || 0) : t[t.length - 1].at || 0;
      if (now - last > c.watchDays * DAY || now - last < 3 * 60000) return false;
      const seen = l.replyCheck?.at || 0;
      // отвечают чаще всего в первые часы: недавних смотрим чаще
      const every = now - last < 3 * 36e5 ? Math.min(c.watchEvery, 12) : c.watchEvery;
      return now - seen > every * 60000 || seen < bootAt - 5 * 60000;
    })
    .sort((a, b) => (a.replyCheck?.at || 0) - (b.replyCheck?.at || 0));
}
/** Номер чата MAX, если мы его уже знаем для этого телефона */
const maxChat = (lead, phone) => { const r = lead.msgr?.res?.max; return r?.chat && r.phone === String(phone).replace(/\D/g, '') ? r.chat : ''; };
/**
 * Где искать ответ: мессенджеры, куда уходили сообщения (новые сначала). Первый доступный — только если мы не знаем, куда
 * писал человек. Вход слетел — ждём входа: 23.12.2026 MAX вышел сам, и вместо него программа читала Telegram, где
 * у заведения канал, и пустые чаты WhatsApp.
 */
function replyTargets(lead, c) {
  const all = targets(lead, c).filter((x) => c.logged[x.ch]);
  if (unsure(lead)) return all.filter((x) => x.ch === lead.unsure.ch);
  if (lead.status === 'replied') return all.filter((x) => x.ch === talkCh(lead));
  const used = [...new Set((lead.touches || []).slice().reverse().flatMap((t) => String(t.ch || '').split('+')).filter(Boolean))];
  // туда, куда писали, входа нет: в других мессенджерах этого чата не было, открывать его там незачем
  const list = used.length ? used.map((ch) => all.find((x) => x.ch === ch)).filter(Boolean) : all.slice(0, 1);
  // MAX на паузе: читаем только чаты с известным адресом, поиском по номеру аккаунт не дёргаем
  return list.filter((x) => x.ch !== 'max' || !resting('max', c) || maxChat(lead, x.target));
}

/** Сайт этого клиента пока нельзя снимать: ему сейчас пишем (или он в очереди), либо переписку давно не читали */
export function holdsDemo(lead) {
  if (snd.current?.id === lead.id || snd.queue.includes(lead.id) || snd.later.includes(lead.id)) return true;
  const c = cfg(), last = lead.touches?.at(-1)?.at || 0;
  if (!c.watch || lead.status !== 'sent' || lead.blocked || lead.source === 'demo' || !last || Date.now() - last > c.watchDays * DAY) return false;
  if (!SEND.some((k) => c.logged[k])) return false;
  const seen = lead.replyCheck?.at || 0;
  return seen < bootAt || Date.now() - seen > Math.max(12 * 3600e3, 2 * c.watchEvery * 60000);
}

// сколько вкладок читает каждый мессенджер. WhatsApp второй вкладки не терпит, в MAX клиентов больше всего
const READERS = { tg: [''], wa: [''], max: ['', '2'], vk: [''] };
async function runWatch({ force = false, max = 120 } = {}) {
  const c = cfg();
  if (rw.running || (!c.watch && !force) || loginJob.running || isBlocked()) return;
  if (!SEND.some((k) => c.logged[k])) return;
  rw.running = true;
  rw.lastRun = Date.now();
  try {
    scanAll();
    const m = await msgr();
    const byCh = {};
    for (const l of watchList(c).slice(0, max)) { const ch = replyTargets(l, c)[0]?.ch; if (ch) (byCh[ch] ||= []).push(l.id); }
    // каждый мессенджер читается в своей вкладке одновременно с другими. Отправка важнее: на её время чтение само встаёт
    await Promise.all(Object.entries(byCh).flatMap(([ch, ids]) => {
      const st = { gone: 0, blind: 0 };
      return (READERS[ch] || ['']).slice(0, ids.length).map((lane) => readLane(m, c, ids, lane, st, ch).catch((e) => rw.errors.push({ name: '', ch, error: e.message, at: Date.now() })));
    }));
    await m.closeReaders?.();
    await judgeLate(touched);
  } finally {
    rw.running = false;
    rw.current = null;
  }
}

async function readLane(m, c, ids, lane, st, laneCh) {
  {
    // st.gone — чатов, где нашего сообщения нет; st.blind — подряд не прочитали: нет интернета или мессенджер
    // поменял вид, дальше не мучаем
    while (ids.length && st.blind < 3 && !loginJob.running && !tst.running) {
      // человек сейчас сидит в переписке этого мессенджера: вкладку у него не отбираем
      if (!lane && liveOn(laneCh)) { await sleep(2000); continue; }
      const lead = store.getLead(ids.shift());
      if (!lead || (!unsure(lead) && !['sent', 'replied'].includes(lead.status))) continue;
      rw.current = { id: lead.id, name: lead.name };
      const got = []; // что прочитали в каждом мессенджере, куда писали
      const chatAt = lead.chat?.at || 0;
      for (const x of replyTargets(lead, c)) {
        try {
          const r = await m.readChat(x.ch, x.target, { chat: x.ch === 'max' ? maxChat(lead, x.target) : '', lane: x.ch === 'max' ? lane : '', find: !(x.ch === 'max' && resting('max')) });
          if (x.ch === 'max' && r.chat) noteMax(lead.id, x.target, 'yes', r.chat);
          if (x.ch === 'tg' && r.status === 'ok') noteTg(lead.id, x.target, r.chat);
          if (r.status === 'login') lostLogin(x.ch);
          if (r.status === 'channel') { noteChannel(lead.id, x.target); continue; }
          if (r.status === 'ok') logRead(lead, x.ch, r, x.target);
          const said = splitReplies(r.replied ? r.texts : []);
          got.push({ ch: x.ch, res: r, said });
          if (said.human.length) break;
        } catch (e) {
          got.push({ ch: x.ch, res: { status: 'error', error: e.message }, said: splitReplies([]) });
        }
      }
      // важнее всего ответ человека, потом автоответ, потом переписка, где видно наше сообщение
      const best = got.find((x) => x.said.human.length) || got.find((x) => x.said.auto.length) || got.find((x) => x.res.mine) || got[0];
      const res = best?.res || null, ch = best?.ch || '';
      let said = best?.said || splitReplies([]);
      rw.checked++;
      st.blind = res?.status === 'unknown' || res?.status === 'error' ? st.blind + 1 : 0;
      // кому писали раньше, тоже кладём в папку: переписка как раз открыта
      if ((ch === 'max' || (ch === 'tg' && res?.mine)) && res?.status === 'ok') { const x = targets(lead, c).find((t) => t.ch === ch); if (x) await toFolder(lead.id, x); }
      settle(lead.id, ch, res);
      await took(lead.id, { ch, res, said, got, chatAt, st });
      if (ch) scanRisk(ch);
      await sleep(rnd(4000, 10000));
    }
  }
}
/** Прочитали чат, где не знали судьбу сообщения: нашлось — засчитываем, твёрдо нет — отмечаем недошедшим */
function settle(id, ch, res) {
  const l = store.getLead(id), u = l?.unsure;
  if (!unsure(l) || u.ch !== ch) return;
  const flat = (t) => String(t || '').replace(/\s+/g, ''), want = flat(u.text).slice(0, 60);
  const items = res?.status === 'ok' ? res.items || [] : [];
  const mine = items.filter((x) => x.side === 'out' && flat(x.text).startsWith(want)).at(-1);
  if (mine && mine.state !== 'lost' && mine.state !== 'wait') {
    const first = !(l.touches || []).length;
    const touches = [...(l.touches || []), { at: u.at, kind: first ? 'first' : 'follow', variant: u.variant, ch, auto: u.auto, ...(u.ab && first ? { ab: u.ab } : {}) }];
    saveCfg({ sentLog: { day: today(), n: cfg().sentLog.n + 1 } });
    logSent(id, ch, u.text);
    touched(store.patchLead(id, { touches, unsure: null, lost: null, ...(['new', 'work', 'demo'].includes(l.status || 'new') ? { status: 'sent', statusAt: u.at } : {}), ...(first ? { sentVariant: u.variant === 'followup' ? '' : u.variant } : {}) }));
  } else if (mine?.state === 'lost' || items.length || res?.empty) {
    touched(store.patchLead(id, { unsure: null, lost: { at: Date.now(), ch, why: 'refused', touches: [{ at: u.at, ch, auto: u.auto }] } }));
    risk(ch, 'undelivered', 'мессенджер не принял сообщение');
  } else store.patchLead(id, { unsure: { ...u, seen: Date.now() } });
}
// Когда клиент написал сам, а не когда мы это прочитали: по этому времени считается «Когда лучше писать» (best-time.js)
export function wroteAt(items = []) {
  const x = items.slice(items.findLastIndex((i) => i.side === 'out') + 1).find((i) => i.side === 'in' && splitReplies([i.text]).human.length);
  return x?.at ? { wroteAt: x.at } : x?.clock ? { clock: x.clock } : {};
}
/**
 * Что делать с прочитанным: новый ответ, автоответ, «ответили с телефона», сообщение не дошло.
 * live — переписку открыл человек: смотрим и тех, у кого статус уже дальше «Ответили».
 */
async function took(id, { ch, res, said, got, chatAt, st, live = false }) {
  const fresh = store.getLead(id);
  if (!fresh) return;
  const check = { at: Date.now(), ch, status: res?.status || 'none', ...(typeof res?.lost === 'boolean' ? { lost: res.lost } : {}), ...(typeof res?.mine === 'boolean' ? { mine: res.mine } : {}), ...(res?.empty ? { empty: true } : {}) };
  const items = res?.status === 'ok' ? res.items || [] : [];
  // пока читали, из карточки ушёл наш ответ: прочитанное уже устарело, сверим в следующий раз
  const talk = (fresh.status === 'replied' || (live && fresh.status !== 'sent')) && talkCh(fresh) === ch && (fresh.chat?.at || 0) === chatAt;
  const change = talk ? chatChange(fresh, items) : '';
  // в начатом разговоре смотрим только то, что пришло после нашего последнего сообщения
  if (change === 'new') said = splitReplies(items.slice(items.findLastIndex((x) => x.side === 'out') + 1).map((x) => x.text));
  const fits = fresh.status === 'sent' || change === 'new';
  let text = said.human.join('\n').slice(0, 6000);
  let kind = text && fits ? await replyKind(text) : '';
  if (kind === 'auto') { said = { human: [], auto: [...said.auto, ...said.human] }; text = ''; }
  if (text && fits) {
    // «хорошо» и «ок» посреди разговора не отменяют интерес, который клиент уже показал
    if (change && kind === 'other' && fresh.reply?.kind === 'yes') kind = 'yes';
    const reply = { at: Date.now(), ch, text, kind, v: 4, ...wroteAt(items) };
    // первый ответ решает статус; в начатом разговоре статус меняет только человек
    const patch = { replyCheck: check, reply, replyDraft: null, chat: chatOf(ch, items) };
    if (!change) Object.assign(patch, { firstReply: reply, status: kind === 'no' ? 'rejected' : 'replied', statusAt: Date.now() });
    let upd = store.patchLead(fresh.id, patch);
    rw.found++;
    touched(upd);
    // нас послали: заведение уходит в чёрный список, отвечать ему нечего
    const judged = kind === 'no' ? await judgeRefusal(fresh.id).catch(() => null) : null;
    if (judged) touched((upd = judged));
    if (kind === 'no') brakeCheck();
    const rude = !!judged?.reply?.rude;
    news.push({ id: fresh.id, name: fresh.name, kind, rude, text, ch, at: Date.now() });
    if (news.length > 50) news.shift();
    // черновик раньше уведомления: тогда он приходит в Telegram вместе с ответом. Без нейросети сразу уведомляем
    const drafted = upd.blocked ? null : await makeDraft(fresh.id, { decorate: hooks.decorate }).catch(() => null);
    if (drafted) touched((upd = drafted));
    try { await hooks.onReply?.(upd, { ...reply, rude, draft: drafted?.replyDraft?.text || '' }); } catch {}
  } else if (res?.empty && fresh.status === 'sent' && notDelivered(fresh, ch, check)) {
    if (++st.gone === 3) risk(ch, 'notsent', 'в чатах нет наших сообщений');
  } else {
    // писали в несколько мессенджеров, и в одном чат пуст: там не дошло
    for (const x of got) if (x.ch !== ch && x.res.empty && notDelivered(store.getLead(fresh.id), x.ch, check) && ++st.gone === 3) risk(x.ch, 'notsent', 'в чатах нет наших сообщений');
    const patch = { replyCheck: check };
    if (talk && items.length) patch.chat = chatOf(ch, items);
    // ответили с телефона: черновик и дело «Ответить» больше не нужны
    const byHand = change === 'answered' && !answered(fresh);
    if (byHand) Object.assign(patch, answeredPatch(fresh));
    // ответил только автоответчик: это не ответ клиента, статус прежний, напоминания идут дальше
    const auto = fits ? said.auto.join('\n').slice(0, 3000) : '';
    if (auto && auto !== fresh.autoReply?.text) patch.autoReply = { at: Date.now(), ch, text: auto };
    const upd = store.patchLead(fresh.id, patch);
    if (byHand || patch.autoReply) touched(upd);
    if (res?.status === 'unknown' || res?.status === 'error') { rw.errors.push({ id: fresh.id, name: fresh.name, ch, error: res.error || 'не понял переписку', at: Date.now() }); if (rw.errors.length > 20) rw.errors.shift(); }
  }
}

// ───────── переписка, открытая в карточке ─────────
// Пока вкладка «Сообщение» на экране, окно раз в несколько секунд спрашивает, что нового. Чат при этом открыт
// в мессенджере и дописывается сам, страницу заново не грузим (peekChat). Полное открытие — не чаще раза в 25 секунд.
const live = { ch: '', until: 0 };
const liveOn = (ch) => !!ch && live.ch === ch && Date.now() < live.until;
const chatJobs = new Map(); // `id|ch` → чтение, которое уже идёт
const chatSeen = new Map(); // `id|ch` → { opened: когда открывали чат, sig: конец переписки, который уже разобрали }
const sorting = new Set(); // карточки, чей новый ответ сейчас разбирается
const chatView = (lead, ch) => { const c = loadChat(lead, ch); return { ch, at: c.at, full: !!c.full, items: c.items }; };

async function syncChat(id, ch, { force = false, older = false } = {}) {
  const lead = store.getLead(id), key = id + '|' + ch;
  const target = targets(lead).find((x) => x.ch === ch)?.target;
  if (!target) return { state: 'none' };
  if (!cfg().logged[ch]) return { state: 'login' };
  Object.assign(live, { ch, until: Date.now() + 15000 });
  if (snd.busy || chk.current || loginJob.running || tst.running) return { state: 'busy' };
  if (!chatJobs.has(key)) {
    const job = readLive(lead, ch, target, { force, older }).finally(() => { chatJobs.delete(key); if (live.ch === ch) live.until = Math.max(live.until, Date.now() + 15000); });
    chatJobs.set(key, job);
    job.catch(() => {});
  }
  let timer;
  const slow = new Promise((ok) => { timer = setTimeout(() => ok({ state: 'busy' }), 100e3); });
  try { return await Promise.race([chatJobs.get(key), slow]); } finally { clearTimeout(timer); }
}
async function readLive(lead, ch, target, { force, older }) {
  const id = lead.id, key = id + '|' + ch, seen = chatSeen.get(key) || { opened: 0, sig: '' };
  const m = await msgr();
  const chatAt = lead.chat?.at || 0;
  const hold = setInterval(() => { if (live.ch === ch) live.until = Date.now() + 15000; }, 5000);
  let r = null;
  try {
    if (!force && !older) r = await m.peekChat(ch, target).catch(() => null);
    if (!r) {
      if (!force && !older && Date.now() - seen.opened < 25000) return { state: 'wait' };
      seen.opened = Date.now();
      chatSeen.set(key, seen);
      // в первый раз дочитываем переписку до начала, дальше она уже есть на диске
      r = await m.readChat(ch, target, { chat: ch === 'max' ? maxChat(lead, target) : '', deep: older || !loadChat(lead, ch).at, find: !(ch === 'max' && resting('max')) });
      if (older || r.older) seen.opened = 0; // после прокрутки вверх чат сразу откроем заново
    }
  } catch (e) {
    return { state: 'error', note: e.message };
  } finally { clearInterval(hold); }
  if (r.status === 'login') { lostLogin(ch); return { state: 'login' }; }
  if (r.status === 'channel') { noteChannel(id, target); return { state: 'channel' }; }
  if (r.status !== 'ok') return { state: r.status === 'no' ? 'none' : 'error', note: r.status === 'no' ? '' : 'не понял страницу переписки' };
  if (ch === 'max' && r.chat) noteMax(id, target, 'yes', r.chat);
  if (ch === 'tg' && r.chat) noteTg(id, target, r.chat);
  const now = store.getLead(id);
  if (!now) return { state: 'none' };
  if (!r.items.length) return { state: 'ok' };
  logRead(now, ch, r, target);
  const sig = chatOf(ch, r.items).sig;
  // пока читали, отсюда ушёл ответ, или прошлое сообщение ещё разбирается: разберём в следующий раз
  if (sig !== seen.sig && !now.blocked && (now.chat?.at || 0) === chatAt && !sorting.has(id)) {
    chatSeen.set(key, { ...seen, sig });
    sorting.add(id);
    // определить «интерес или отказ» и написать черновик нейросеть может долго: окно с сообщениями этого не ждёт
    const said = splitReplies(r.replied ? r.texts : []);
    took(id, { ch, res: r, said, got: [{ ch, res: r, said }], chatAt, st: { gone: 0, blind: 0 }, live: true })
      .catch((e) => { chatSeen.delete(key); console.warn('[переписка]', e.message); })
      .finally(() => sorting.delete(id));
  }
  return { state: 'ok' };
}
/**
 * Чат открылся и пуст: наше сообщение не дошло (или собеседник стёр переписку). Отметку «Отправлено» снимаем,
 * чтобы заведение не потерялось: lost = { at, ch, touches } — что именно не дошло.
 */
function notDelivered(lead, ch, check) {
  const has = (t) => t.auto && String(t.ch || '').split('+').includes(ch);
  const bad = (lead.touches || []).filter(has);
  if (!bad.length) return false;
  // одному разу не верим: чат мог не успеть загрузиться. Снимаем отметку, когда он пуст и при следующей проверке
  if (!(lead.replyCheck?.empty && lead.replyCheck.ch === ch)) return false;
  const touches = (lead.touches || []).map((t) => (has(t) ? { ...t, ch: String(t.ch).split('+').filter((x) => x !== ch).join('+') } : t)).filter((t) => t.ch || !t.auto);
  const patch = { replyCheck: check, lost: { at: Date.now(), ch, touches: bad }, touches };
  // дошло через другой мессенджер — статус верный
  if (!touches.length) Object.assign(patch, { status: lead.demo?.slug ? 'demo' : 'new', statusAt: Date.now(), sentVariant: '' });
  touched(store.patchLead(lead.id, patch));
  return true;
}

/** Ответы, записанные до появления wroteAt: время берём из сохранённой переписки, если оно там есть */
export function fillReplyTimes() {
  for (const l of store.allLeads()) {
    const r = l.firstReply ?? l.reply, first = l.touches?.[0]?.at;
    if (!r?.ch || !first || r.wroteAt || r.clock) continue;
    // подставное время «когда прочитали» совпадает с reply.at: это не время клиента
    const x = loadChat(l, r.ch).items.find((i) => i.side === 'in' && i.at > first && i.at !== r.at && splitReplies([i.text]).human.length);
    if (!x) continue;
    const t = { wroteAt: x.at };
    store.patchLead(l.id, l.firstReply ? { firstReply: { ...r, ...t } } : { reply: { ...r, ...t } });
  }
}
/** Один раз на каждую версию разбора (v): пересмотреть уже записанные ответы. Перед правкой — копия базы */
export function fixOldReplies() {
  if (store.settings().outreach?.repliesFixedV === 4) return 0;
  // ответ без мессенджера вписал человек: его не трогаем
  const list = store.allLeads().filter((l) => l.reply?.ch && (l.reply.v || 0) < 3);
  // до версии 4 «мне интересно» читалось как «не интересно». Карточку, которой уже занялся человек, не трогаем
  const wrongNo = store.allLeads().filter((l) => l.reply?.ch && (l.reply.v || 0) < 4 && l.reply.kind === 'no' && l.reply.rude !== true && !l.blocked && l.status === 'rejected' && Math.abs((l.statusAt || 0) - l.reply.at) < 10000 && misread(l.reply.text));
  if (list.length || wrongNo.length) store.backupNow('before-replies');
  let n = 0;
  for (const l of list) {
    const r = reviewOld(l.reply);
    if (r.keep) { store.patchLead(l.id, { reply: { ...l.reply, text: r.keep, v: 3 } }); continue; }
    const patch = { reply: null, replyCheck: null, firstReply: null, replyDraft: null, chat: null };
    if (r.auto) patch.autoReply = { at: l.reply.at, ch: l.reply.ch, text: r.auto };
    // статус возвращаем, только если его поставила программа, а не человек
    if (['replied', 'rejected'].includes(l.status) && Math.abs((l.statusAt || 0) - l.reply.at) < 10000) Object.assign(patch, { status: 'sent', statusAt: (l.touches || []).at(-1)?.at || l.statusAt });
    store.patchLead(l.id, patch);
    n++;
  }
  for (const { id } of wrongNo) {
    const l = store.getLead(id);
    if (l.reply?.kind !== 'no') continue; // ответ оказался автоответом, его убрали выше
    const reply = { ...l.reply, kind: misread(l.reply.text), v: 4 };
    delete reply.rude;
    store.patchLead(id, { reply, status: 'replied', ...(l.firstReply?.at === l.reply.at ? { firstReply: reply } : {}) });
    n++;
  }
  store.updateSettings({ outreach: { ...(store.settings().outreach || {}), repliesFixed: Date.now(), repliesFixedV: 4 } });
  if (n) console.log('[ответы] пересмотрено старых отметок:', n);
  return n;
}

/**
 * Карточки, где за ответ клиента приняли чужое: посты канала или переписку в мессенджере, куда мы не писали.
 * Перед правкой — копия базы. Исправленную карточку второй раз не находим, поэтому отметка о проделанной работе не нужна.
 */
export function fixChannels() {
  const chan = [], alien = [];
  for (const l of store.allLeads()) {
    if (String(l.tgChat?.id || '').startsWith('-')) { chan.push(l); continue; }
    const ch = (l.firstReply || l.reply)?.ch, t = l.touches || [];
    // куда писали, знаем точно, и этого мессенджера там нет; наших сообщений в нём тоже нет
    if (!ch || l.reply?.ch !== ch || l.lost?.ch === ch || !t.length || t.some((x) => !x.ch || String(x.ch).split('+').includes(ch))) continue;
    const { items } = loadChat(l, ch);
    if (items.length && !items.some((x) => x.side === 'out') && !l.chat?.items?.some((x) => x.side === 'out')) alien.push([l, ch]);
  }
  if (!chan.length && !alien.length) return 0;
  store.backupNow('before-channels');
  for (const l of chan) noteChannel(l.id, l.tgChat.target);
  for (const [l, ch] of alien) store.patchLead(l.id, forget(l, ch));
  console.log('[каналы] Telegram-каналов вместо людей:', chan.length, 'чужих ответов:', alien.length);
  return chan.length + alien.length;
}

let watchTimer = null;
function startWatch() {
  if (watchTimer) return;
  // при запуске: даём программе открыться и сразу смотрим, кто ответил, пока она была закрыта
  setTimeout(() => { if (cfg().watch) runWatch().catch(() => {}); }, Number(process.env.VITRINA_WATCH_DELAY) || 20000).unref?.();
  watchTimer = setInterval(() => {
    const c = cfg();
    if (!c.watch || rw.running) return;
    // во время автоотправки читаем чаще: ответы на первые сообщения приходят, пока идут следующие
    const every = snd.running ? 4 * 60000 : 6 * 60000;
    if (Date.now() - rw.lastRun > every) runWatch().catch(() => {});
  }, 60000);
  watchTimer.unref?.();
}

const status = (since = 0, withDemoInfo = (l) => l) => {
  const c = cfg();
  return {
    leads: since ? [...new Set(recent.filter((r) => r.at > since).map((r) => r.id))].map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo) : [],
    settings: { ...c },
    check: { running: chk.running, left: chk.queue.length, waiting: cfg().autoCheck ? store.allLeads().filter((l) => !l.msgr?.at && needsCheck(l, cfg()).length).length : 0, current: chk.current, step: chk.step, done: chk.done, errors: chk.errors.slice(-10) },
    watch: { running: rw.running, current: rw.current, lastRun: rw.lastRun, checked: rw.checked, found: rw.found, errors: rw.errors.slice(-5), waiting: store.allLeads().filter((l) => l.status === 'sent' && (l.touches || []).length).length },
    drafting: store.allLeads().filter((l) => drafting(l.id)).map((l) => l.id),
    news: since ? news.filter((n) => n.at > since) : [],
    canPromo: !!hooks.makePromo,
    send: { trial: trialView(snd.trial), brake: manualPause.paused ? snd.brake : null, journalError, manuallyPaused: manualPause.paused, inFlight: snd.busy, uncertain: manualPause.uncertain, stopping: snd.running && snd.stop, running: snd.running, left: snd.queue.length + snd.later.length, later: snd.later.length, demos: snd.demos, opts: snd.opts, total: snd.total, sent: snd.sent, current: snd.current, step: snd.step, nextAt: snd.nextAt, pausedReason: snd.pausedReason, skipped: snd.skipped.slice(-30), held: snd.skipped.filter((x) => x.check).slice(-100), errors: snd.errors.slice(-10), log: snd.log.slice(0, 20), startedAt: snd.startedAt, endedAt: snd.endedAt },
    login: loginJob,
    guard: guardView(c),
    health: health(store.allLeads(), c),
    tooFast: tooFast(c),
    test: { running: tst.running, list: tst.list, current: tst.current, results: tst.results, at: tst.at },
    now: Date.now(),
  };
};

const answering = new Set(); // карточки, куда ответ уходит прямо сейчас
let loginJob = { key: '', running: false, message: '', ok: null };
let loginAbort = null;

// ───────── API: /api/outreach/* ─────────
/** Прямо сейчас уходит сообщение: браузер лучше не занимать. */
export const sendingNow = () => snd.running && !!snd.busy;
/** Поставить очередь на паузу: она сохраняется, дальше только по кнопке «Продолжить». */
export function pauseSending() {
  if (sendRestriction()) testAbort?.abort();
  // A crash mid-item: that item is listed for manual review, not retried.
  if (snd.running && !manualPause.paused) manualPause.pause(snd,snd.busy ? Date.now()+(cfg().gapMax+cfg().breakMax*60)*1000 : snd.nextAt);
}

/** Рассылка идёт или дописывает сообщение. Очередь на паузе не считается: она хранит только номера карточек. */
export const sendBusy = () => snd.busy || (snd.running && !manualPause.paused);

export function createOutreachApi({ json, readBody, readyMessage, withDemoInfo, notify, makeDemo, makePromo, onReply, onAlert, onTrial, clientFile, checks }) {
  if (!pauseLoaded) {
    try { manualPause.restore(snd); } catch { journalError='Сохранённая пауза повреждена. Очередь не запущена; нажмите «Сбросить паузу», чтобы начать заново.'; }
    pauseLoaded=true;
  }
  startSweep((lead) => notify?.(withDemoInfo(lead)));
  if (makeDemo) hooks.makeDemo = makeDemo;
  // ролик уходит файлом: без отправки файлов в messengers.js выключателя не будет
  if (makePromo) msgr().then((m) => { if (m.sendFile) hooks.makePromo = makePromo; }).catch(() => {});
  if (onReply) hooks.onReply = onReply;
  if (clientFile) hooks.clientFile = clientFile;
  if (checks) hooks.checks = checks;
  hooks.decorate = withDemoInfo;
  if (onAlert) hooks.onAlert = onAlert;
  if (onTrial) hooks.onTrial = onTrial;
  try { fixOldReplies(); } catch (e) { console.warn('[ответы]', e.message); }
  try { fixChannels(); } catch (e) { console.warn('[каналы]', e.message); }
  try { fillReplyTimes(); } catch (e) { console.warn('[время ответов]', e.message); }
  setTimeout(() => sweepChats(store.allLeads().map((l) => l.id)), 60000).unref?.();
  startWatch();
  return async function outreachApi(req, res, url) {
    const m = req.method;
    const parts = url.pathname.split('/').filter(Boolean).slice(2);
    const [a, b] = parts;
    const body = m === 'POST' || m === 'PUT' ? await readBody(req) : {};
    if (m === 'POST' && (a === 'file' || (a === 'test' && b !== 'cancel') ||
      (a === 'send' && ['start', 'resume', 'one'].includes(b)) || (['reply', 'chat'].includes(a) && b === 'send'))) {
      const restriction = sendRestriction();
      if (restriction) {
        const { http, ...data } = restriction;
        return json(res, http, data);
      }
    }

    const st = () => status(Number(url.searchParams.get('since')) || Number(body.since) || 0, withDemoInfo);
    if (!a && m === 'GET') return json(res, 200, st());

    if (a === 'settings' && m === 'PUT') {
      const p = {};
      for (const k of ['autoCheck', 'show', 'watch', 'maxFolder', 'tgFolder', 'promo', 'trial']) if (k in body) p[k] = !!body[k];
      for (const k of ['daily', 'gapMin', 'gapMax', 'breakEvery', 'breakMin', 'breakMax', 'checkDaily', 'from', 'to', 'watchEvery', 'watchDays', 'brakeAfter']) if (k in body) p[k] = Number(body[k]);
      if ('variant' in body) {
        if (!validDraft(body.variant)) return json(res,400,{error:'Неизвестный или недоступный шаблон'});
        p.variant=body.variant;
      }
      if ('mode' in body) p.mode = body.mode === 'all' ? 'all' : 'one';
      if (Array.isArray(body.order)) p.order = body.order.filter((k) => SEND.includes(k));
      if (body.perDay && typeof body.perDay === 'object') p.perDay = { ...cfg().perDay, ...Object.fromEntries(SEND.filter((k) => k in body.perDay).map((k) => [k, Number(body.perDay[k])])) };
      if (body.calm) Object.assign(p, calmed(cfg())); // «Поставить бережные»
      if (body.resetLimits) p.limited = {};
      // человек снял защиту: старые признаки больше не считаем, новые — считаем
      if (SEND.includes(body.resetGuard)) {
        const c = cfg(), limited = { ...c.limited };
        delete limited[body.resetGuard];
        Object.assign(p, { limited, guard: { ...c.guard, [body.resetGuard]: guardRelease(c.guard[body.resetGuard]) } });
      }
      if (Array.isArray(body.checkServices)) p.checkServices = body.checkServices.filter((k) => KEYS.includes(k));
      saveCfg(p);
      return json(res, 200, st());
    }

    // вход в мессенджер: окно браузера на экран, ждём QR
    if (a === 'login' && m === 'POST') {
      const key = String(body.service || '');
      if (!KEYS.includes(key)) return json(res, 400, { error: 'Неизвестный мессенджер' });
      if (loginJob.running) return json(res, 409, { error: `Уже идёт вход в ${NAMES[loginJob.key]}` });
      if (snd.busy || chk.current) return json(res, 409, { error: 'Сейчас идёт проверка или отправка, попробуйте через минуту' });
      loginJob = { key, running: true, message: 'Открываю окно…', ok: null };
      loginAbort = new AbortController();
      const my = loginAbort;
      (async () => {
        try {
          const ok = await (await msgr()).login(key, { onStatus: (t) => (loginJob.message = t), signal: my.signal });
          if (ok) saveCfg({ logged: { ...cfg().logged, [key]: Date.now() } });
          if (loginAbort !== my) return; // человек уже нажал «Я вошёл» или «Отмена»
          loginJob = { key, running: false, ok, message: ok ? `Вход в ${NAMES[key]} выполнен` : `Вход в ${NAMES[key]} не случился за 5 минут` };
          if (ok) sweep();
        } catch (e) {
          if (loginAbort === my) loginJob = { key, running: false, ok: false, message: e.message };
        }
      })();
      return json(res, 200, st());
    }
    // «Я вошёл»: программа не узнала экран после входа (вёрстка поменялась) — человек подтверждает сам.
    // «Отмена»: закрыть ожидание без входа.
    if ((a === 'login-done' || a === 'login-cancel') && m === 'POST') {
      // отвечаем сразу, не дожидаясь браузера: он может быть занят другой проверкой
      const key = loginJob.key;
      if (loginAbort) loginAbort.abort({ manual: a === 'login-done' });
      loginAbort = null;
      if (a === 'login-done' && key) {
        saveCfg({ logged: { ...cfg().logged, [key]: Date.now() } });
        loginJob = { key, running: false, ok: true, message: `Вход в ${NAMES[key]} отмечен` };
        (async () => { try { await (await msgr()).setVisible(false, key); } catch {} sweep(); })();
      } else loginJob = { key, running: false, ok: null, message: '' };
      return json(res, 200, st());
    }
    // проверить, жив ли вход (открывает вкладки фоном)
    if (a === 'login-check' && m === 'POST') {
      const keys = KEYS.includes(body.service) ? [body.service] : KEYS.filter((k) => cfg().logged[k]);
      const mm = await msgr();
      const out = {};
      for (const k of keys) {
        out[k] = await mm.loginState(k).catch(() => 'unknown');
        if (out[k] === 'ready') saveCfg({ logged: { ...cfg().logged, [k]: Date.now() } });
        if (out[k] === 'login') lostLogin(k);
      }
      return json(res, 200, { ...st(), states: out });
    }
    if (a === 'logout' && m === 'POST') {
      // только забываем отметку: выйти из самого мессенджера можно в его окне или на телефоне
      const key = String(body.service || '');
      if (KEYS.includes(key)) saveCfg({ logged: { ...cfg().logged, [key]: 0 } });
      return json(res, 200, st());
    }
    // человек посмотрел чат: сообщения там нет, писать можно снова
    if (a === 'unsure' && m === 'POST') {
      const l = store.getLead(String(body.id || ''));
      if (!l) return json(res, 404, { error: 'Карточка не найдена' });
      const u = l.unsure;
      return json(res, 200, { lead: withDemoInfo(u ? store.patchLead(l.id, { unsure: null, lost: { at: Date.now(), ch: u.ch, why: 'refused', touches: [{ at: u.at, ch: u.ch, auto: u.auto }] } }) : l), ...st() });
    }
    if (a === 'show' && m === 'POST') {
      await (await msgr()).setVisible(!!body.on, body.service).catch(() => {});
      return json(res, 200, { ok: true });
    }

    // проверка по номеру: одна карточка сразу (ждём результат) или список в очередь
    if (a === 'check' && m === 'POST') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((id) => store.getLead(id));
      if (body.wait && ids.length === 1) {
        if (chk.current?.id === ids[0]) return json(res, 409, { error: 'Эта карточка уже проверяется' });
        const services = body.force ? cfg().checkServices.filter((k) => cfg().logged[k]) : undefined;
        const upd = await checkLead(ids[0], { services });
        return json(res, 200, { lead: withDemoInfo(upd), ...st() });
      }
      const added = queueCheck(ids);
      return json(res, 200, { added, ...st() });
    }

    // проверка перед запуском: по списку карточек (куда пойдёт рассылка) или все подключённые
    if (a === 'test' && m === 'POST') {
      if (b === 'cancel') { testAbort?.abort(); return json(res, 200, st()); }
      if (tst.running) return json(res, 200, st());
      if (snd.running || loginJob.running) return json(res, 409, { error: 'Сейчас идёт рассылка или вход, проверьте позже' });
      const c = cfg();
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String);
      const used = new Set(ids.flatMap((id) => { const l = store.getLead(id); return l ? targets(l, c).map((x) => x.ch) : []; }));
      const list = c.order.filter((k) => c.logged[k] && (!ids.length || used.has(k)));
      if (!list.length && !ids.length) return json(res, 400, { error: 'Сначала войдите хотя бы в один мессенджер' });
      runTest(list, { force: !!body.force }).catch(() => {});
      return json(res, 200, st());
    }

    // ответы: проверить сейчас
    if (a === 'watch' && m === 'POST') {
      runWatch({ force: true }).catch(() => {});
      return json(res, 200, st());
    }

    // ответ клиенту: draft — написать (ещё раз), send — отправить то, что в поле, done — ответил сам
    if (a === 'reply' && m === 'POST') {
      const id = String(body.id || '');
      const lead = store.getLead(id);
      if (!lead) return json(res, 404, { error: 'Карточка не найдена' });
      if (!lead.reply) return json(res, 400, { error: 'Заведение ещё не отвечало' });
      if (lead.blocked) return json(res, 400, { error: 'Заведение в чёрном списке' });
      if (Number(body.replyAt) !== lead.reply.at) return json(res, 409, { error: 'Клиент написал ещё. Посмотрите новое сообщение и черновик к нему', lead: withDemoInfo(lead) });
      if (b === 'draft') {
        if (!hasAi(store.settings())) return json(res, 400, { error: 'Нейросеть не подключена. Вставьте ключ в Настройках, в карточке «Нейросеть»' });
        if (drafting(id)) return json(res, 409, { error: 'Черновик уже пишется' });
        // «напишите ещё» после отправленного ответа: человек хочет добавить сообщение
        if (answered(lead)) store.patchLead(id, { duty: { ...lead.duty, answeredAt: 0 } });
        const upd = await makeDraft(id, { decorate: withDemoInfo, hint: String(body.hint || '').trim().slice(0, 500), again: true });
        return json(res, 200, { lead: withDemoInfo(upd || store.getLead(id)), ...st() });
      }
      if (b === 'done') return json(res, 200, { lead: withDemoInfo(store.patchLead(id, answeredPatch(lead))), ...st() });
      if (b === 'send') {
        const text = String(body.text || '').trim().slice(0, 4000);
        if (!text) return json(res, 400, { error: 'Напишите текст ответа' });
        if (answering.has(id)) return json(res, 409, { error: 'Этот ответ уже отправляется' });
        const upd = await withSender(id, () => {
          // пока ждали очереди, клиент мог написать ещё
          if (store.getLead(id)?.reply?.at !== lead.reply.at) throw Object.assign(new Error('Клиент написал ещё. Посмотрите новое сообщение и черновик к нему'), { http: 409 });
          return sendAnswer(id, { ch: lead.reply.ch, text });
        }).catch(busyOnly);
        if (upd.http) return json(res, upd.http, { error: upd.message, lead: withDemoInfo(store.getLead(id)) });
        return json(res, 200, { ...st(), lead: withDemoInfo(upd), ch: lead.reply.ch });
      }
    }

    // переписка в карточке: get — что уже знаем, sync — спросить мессенджер, suggest — текст от нейросети, send — отправить
    if (a === 'chat' && m === 'POST') {
      const id = String(body.id || ''), lead = store.getLead(id);
      if (!lead) return json(res, 404, { error: 'Карточка не найдена' });
      const places = chatPlaces(lead), ch = places.includes(body.ch) ? body.ch : places[0];
      if (!ch) return json(res, 400, { error: 'Этому заведению ещё не писали. Сначала отправьте первое сообщение' });
      const view = (extra = {}) => { const l = store.getLead(id); return { ch, places, ...(l ? { chat: chatView(l, ch), lead: withDemoInfo(l) } : {}), ...extra }; };
      if (b === 'get') return json(res, 200, view());
      if (b === 'sync') {
        const r = await syncChat(id, ch, { force: body.force === true, older: body.older === true });
        return json(res, 200, view(r));
      }
      if (b === 'suggest') {
        if (!hasAi(store.settings())) return json(res, 400, { error: 'Нейросеть не подключена. Вставьте ключ в Настройках, в карточке «Нейросеть»' });
        const cut = (v, n) => String(v || '').trim().slice(0, n);
        try { return json(res, 200, await suggest(id, { decorate: withDemoInfo, items: loadChat(lead, ch).items, hint: cut(body.hint, 500), own: cut(body.own, 4000), previous: cut(body.previous, 4000) })); }
        catch (e) { return json(res, 502, { error: e.message }); }
      }
      if (b === 'send') {
        const text = String(body.text || '').trim().slice(0, 4000);
        if (!text) return json(res, 400, { error: 'Напишите текст сообщения' });
        if (lead.blocked) return json(res, 400, { error: 'Заведение в чёрном списке' });
        if (answering.has(id)) return json(res, 409, { error: 'Прошлое сообщение ещё отправляется' });
        // last — последнее сообщение клиента, которое человек видит в окне
        const flat = (t) => String(t || '').replace(/\s+/g, '').slice(0, 300);
        const newer = () => { const l = store.getLead(id); return !!l && flat(loadChat(l, ch).items.findLast((x) => x.side === 'in')?.text) !== flat(body.last); };
        const late = () => Object.assign(new Error('Клиент написал ещё. Прочитайте новое сообщение и отправьте ещё раз'), { http: 409 });
        const r = await withSender(id, async () => {
          if (newer()) throw late();
          if (lead.reply?.text) return sendAnswer(id, { ch, text });
          // клиент ещё молчит: это обычное повторное сообщение, со своими проверками, лимитом и отметкой в касаниях
          return (await sendOne(id, { readyMessage, ch, text, manual: true, skipCheck: body.skipCheck === true })).lead;
        }).catch((e) => e);
        if (r instanceof Error) return json(res, r.http || (r.check ? 409 : 502), view({ error: r.message, ...(r.check ? { check: r.check } : {}), ...(r.sent ? { sent: true } : {}) }));
        return json(res, 200, view());
      }
    }

    // видео или PDF-аудит клиенту: { id, kind, at — какую запись человек видел, text, again — отправить второй раз }
    if (a === 'file' && m === 'POST') {
      const id = String(body.id || ''), kind = String(body.kind || '');
      const lead = store.getLead(id), F = Object.hasOwn(FILES, kind) && FILES[kind];
      if (!lead || !F) return json(res, 404, { error: 'Карточка не найдена' });
      if (lead.blocked) return json(res, 400, { error: 'Заведение в чёрном списке' });
      const ch = chatPlace(lead), file = hooks.clientFile?.(lead, kind);
      if (!ch) return json(res, 400, { error: 'Этому заведению программа ещё не писала. Сначала отправьте первое сообщение' });
      if (!F.at(lead) || !file) return json(res, 400, { error: 'Файла нет, запишите его ещё раз' });
      if (Number(body.at) !== F.at(lead)) return json(res, 409, { error: 'Файл с тех пор переделали. Посмотрите новый и отправьте его', lead: withDemoInfo(lead) });
      if (fileSentAt(lead, kind) && !body.again) return json(res, 409, { error: 'Этот файл клиенту уже отправляли', already: true, lead: withDemoInfo(lead) });
      if (answering.has(id)) return json(res, 409, { error: 'Этому клиенту уже что-то отправляется' });
      const text = String(body.text ?? F.text(lead)).trim().slice(0, 1000); // подпись к файлу в Telegram до 1024 знаков
      const upd = await withSender(id, () => sendClientFile(id, kind, { file, text })).catch((e) => e);
      if (upd instanceof Error) return json(res, upd.http || 502, { error: upd.message, lead: withDemoInfo(store.getLead(id)) }); // в карточке уже отмечено, что исход неясен
      return json(res, 200, { ...st(), lead: withDemoInfo(upd), ch });
    }

    if (a === 'send') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String);
      if (b === 'pause' && m === 'POST') {
        if (!snd.running && !manualPause.paused) return json(res,409,{error:'Нет активной очереди'});
        pauseSending();
        return json(res,200,st());
      }
      if (b === 'resume' && m === 'POST') {
        if (body.confirm!==true) return json(res,400,{error:'Нужно подтверждение'});
        if (journalError || !manualPause.paused) return json(res,409,{error:journalError || 'Очередь не на паузе'});
        if (!validDraft(snd.opts.variant || '')) return json(res,409,{error:'Шаблон больше недоступен. Остановите очередь и выберите другой.'});
        // продолжает человек: прежние отказы он видел, считаем заново
        snd.brake=null; snd.brakeFrom=Date.now();
        manualPause.release();
        if (!snd.running && (snd.queue.length||snd.later.length)) runSend(readyMessage,true);
        return json(res,200,st());
      }
      const variant=body.opts?.variant ?? cfg().variant ?? '';
      if ((b==='start'||b==='plan') && !validDraft(variant)) return json(res,400,{error:'Неизвестный или недоступный шаблон'});
      const opts = { variant, demo: !!body.opts?.demo && !!hooks.makeDemo, check: body.opts?.check !== false, again: !!body.opts?.again, promo: (body.opts?.promo ?? cfg().promo) === true && !!hooks.makePromo, trial: (body.opts?.trial ?? cfg().trial) !== false };
      if (b === 'plan' && m === 'POST') return json(res, 200, plan(ids, opts));
      if (b === 'start' && m === 'POST') {
        if (body.confirm !== true) return json(res, 400, { error: 'Нужно подтверждение' });
        if (journalError || manualPause.paused) return json(res,409,{error:journalError || 'Сначала возобновите или остановите очередь'});
        if (tst.running) return json(res,409,{error:'Идёт проверка мессенджеров, подождите'});
        if (snd.running && snd.stop) return json(res,409,{error:'Прошлая рассылка ещё останавливается, попробуйте через несколько секунд'});
        if (snd.running && opts.variant!==(snd.opts.variant || '')) return json(res,409,{error:'В активной очереди уже выбран другой шаблон'});
        const p = plan(ids, opts);
        const fresh = p.go.map((x) => x.id).filter((id) => !snd.queue.includes(id) && !snd.later.includes(id));
        if (!snd.running) Object.assign(snd, { total: 0, sent: 0, demos: 0, skipped: [], errors: [], later: [], opts });
        else snd.opts = { variant, demo: snd.opts.demo || opts.demo, check: snd.opts.check || opts.check, again: snd.opts.again || opts.again, promo: opts.promo, trial: snd.opts.trial };
        snd.queue.push(...fresh);
        snd.total += fresh.length;
        snd.skipped.push(...p.skip);
        runSend(readyMessage);
        return json(res, 200, { added: fresh.length, ...st() });
      }
      // проба: ok — писать заведениям, again — показать заново (поправили текст или карточку), skip — этому не писать
      if (b === 'trial' && m === 'POST') {
        const t = snd.trial;
        if (!t || t.key !== body.key) return json(res, 409, { error: 'Это сообщение уже неактуально' });
        if (!['ok', 'again', 'skip'].includes(body.action)) return json(res, 400, { error: 'Неизвестное действие' });
        snd.trial = null;
        if (body.action === 'ok') Object.assign(snd, { trialOk: true, approved: { id: t.id, msg: t.msg }, brakeFrom: Date.now() });
        if (body.action === 'skip') {
          snd.queue = snd.queue.filter((x) => x !== t.id);
          snd.skipped.push({ id: t.id, name: t.name, why: 'вы решили не писать после пробы' });
        }
        manualPause.persist(snd);
        return json(res, 200, st());
      }
      if (b === 'stop' && m === 'POST') {
        snd.stop = true;
        snd.queue = [];
        snd.later = [];
        snd.pausedReason = '';
        Object.assign(snd, { trial: null, approved: null, brake: null });
        sendAbort?.abort();
        manualPause.release(); manualPause.resetSchedule(); journalError='';
        // обычно всё обрывается за доли секунды: отвечаем уже с итогом, чтобы плашка не висела
        for (let i = 0; i < 30 && snd.running; i++) await sleep(50);
        return json(res, 200, st());
      }
      // одна карточка прямо сейчас (кнопка в карточке)
      if (b === 'one' && m === 'POST') {
        if (snd.busy) return json(res, 409, { error: 'Сейчас идёт автоотправка, подождите' });
        const id = String(body.id || '');
        if (!store.getLead(id)) return json(res, 404, { error: 'Карточка не найдена' });
        snd.busy = true;
        try {
          const r = await sendOne(id, { readyMessage, ch: SEND.includes(body.ch) ? body.ch : undefined, text: typeof body.text === 'string' && body.text.trim() ? body.text : undefined, manual: true, skipCheck: body.skipCheck === true });
          return json(res, 200, { lead: withDemoInfo(r.lead), ch: r.ch, ...st() });
        } catch (e) {
          if (e.http) return json(res, e.http, { error: e.message });
          if (!e.check) throw e;
          return json(res, 409, { error: e.message, check: e.check, lead: withDemoInfo(store.getLead(id)) });
        } finally {
          snd.busy = false;
        }
      }
    }
    return json(res, 404, { error: 'Нет такого действия' });
  };
}
