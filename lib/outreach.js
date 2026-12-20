// Мессенджеры по номеру и автоотправка (браузерная часть в lib/messengers.js).
//  • Проверка по номеру: у карточки есть телефон → смотрим, есть ли по нему WhatsApp, Telegram, MAX и сообщество VK,
//    найденное дописываем в контакты с пометкой «найден по номеру» (lead.contactSrc[поле] = 'phone').
//    Сама проверка идёт фоном по одной карточке, с паузами и дневным лимитом: частые запросы по номерам
//    мессенджеры считают спамом.
//  • Автоотправка: по выбранным карточкам программа сама отправляет готовое сообщение (тот же текст, что
//    кнопки быстрой отправки) через Telegram, MAX или WhatsApp, с паузами 2–5 минут, лимитом в день,
//    только в рабочие часы, и отмечает касание. Запускает только человек, после подтверждения.
import * as store from './store.js';
import { sanitizeContacts } from './analyze.js';
import { followupDue } from './followup.js';

const DAY = 864e5;
const KEYS = ['wa', 'tg', 'max', 'vk'];
const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const FIELD = { wa: 'whatsapp', tg: 'telegram', max: 'max', vk: 'vk' };
export const DEFAULTS = {
  logged: {}, // wa/tg/max/vk → время, когда видели вход
  autoCheck: true, // проверять новые карточки с телефоном фоном
  checkServices: ['wa', 'tg', 'max', 'vk'],
  checkDaily: 60, // номеров в день
  order: ['tg', 'max', 'wa'], // первый — приоритетный мессенджер, дальше запасные
  mode: 'one', // one: только в один (приоритетный, если его нет — следующий); all: во все найденные
  daily: 15, // сообщений в день
  gapMin: 120, // пауза между сообщениями, секунд
  gapMax: 300,
  from: 9, // рабочие часы (по часам компьютера)
  to: 20,
  show: false, // показывать окно браузера во время отправки
  sentLog: { day: '', n: 0 },
  checkLog: { day: '', n: 0 },
};
const HARD = { daily: 50, gapMin: 45, checkDaily: 200 };

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener?.('abort', () => { clearTimeout(t); r(); }, { once: true }); });
const today = () => new Date().toLocaleDateString('sv-SE');
const rnd = (a, b) => a + Math.random() * (b - a);

export function cfg() {
  const o = store.settings().outreach || {};
  const c = { ...DEFAULTS, ...o, logged: { ...(o.logged || {}) } };
  c.daily = Math.max(1, Math.min(HARD.daily, Number(c.daily) || DEFAULTS.daily));
  c.gapMin = Math.max(HARD.gapMin, Number(c.gapMin) || DEFAULTS.gapMin);
  c.gapMax = Math.max(c.gapMin, Number(c.gapMax) || DEFAULTS.gapMax);
  c.checkDaily = Math.max(1, Math.min(HARD.checkDaily, Number(c.checkDaily) || DEFAULTS.checkDaily));
  c.from = Math.max(0, Math.min(23, Number.isFinite(+c.from) ? +c.from : 9));
  c.to = Math.max(c.from + 1, Math.min(24, Number.isFinite(+c.to) ? +c.to : 20));
  c.order = (Array.isArray(c.order) ? c.order : DEFAULTS.order).filter((k) => ['tg', 'max', 'wa'].includes(k));
  if (!c.order.length) c.order = [...DEFAULTS.order];
  for (const k of DEFAULTS.order) if (!c.order.includes(k)) c.order.push(k);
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
    if (ct[FIELD[k]] && contactSource(lead, FIELD[k]) !== 'phone') return false; // уже есть с карт или сайта
    const r = done[k];
    if (!r) return true;
    if (r.status === 'yes' || r.status === 'no') return Date.now() - (r.at || 0) > 30 * DAY;
    return Date.now() - (r.at || 0) > DAY; // login/unknown/error — повторим завтра
  });
}

/** Проверить одну карточку сейчас. Возвращает обновлённую карточку. */
export async function checkLead(id, { onStep, services } = {}) {
  const c = cfg();
  const lead = store.getLead(id);
  if (!lead) throw new Error('Карточка не найдена');
  const ct = sanitizeContacts(lead.contacts);
  if (!ct.phones.length) throw new Error('В карточке нет телефона');
  const want = services || needsCheck(lead, c);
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
    const r = await m.checkPhone(phone, left, { onStep });
    bumpCheck();
    for (const [k, v] of Object.entries(r)) {
      if (v.status === 'login') saveCfg({ logged: { ...cfg().logged, [k]: 0 } });
      // «да» по любому номеру важнее «нет» по другому
      if (!res[k] || res[k].status !== 'yes' || v.status === 'yes') res[k] = { ...v, phone };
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
  const want = ids.filter((id) => needsCheck(store.getLead(id), c).length);
  return want.length ? queueCheck(want, { front: false, auto: true }) : 0;
}
const autoIds = new Set();

async function runChecks() {
  if (chk.running) return;
  chk.running = true;
  try {
    while (chk.queue.length) {
      if (snd.running && snd.busy) { await sleep(5000); continue; } // во время отправки браузер занят
      const id = chk.queue.shift();
      const l = store.getLead(id);
      if (!l) continue;
      // фоновые проверки (из поиска) упираются в дневной лимит номеров, ручные — нет
      if (autoIds.has(id)) {
        autoIds.delete(id);
        const c = cfg();
        if (c.checkLog.n >= c.checkDaily || !needsCheck(l, c).length) continue;
      }
      chk.current = { id, name: l.name };
      try {
        const upd = await checkLead(id, { onStep: (t) => (chk.step = t) });
        touched(upd);
      } catch (e) {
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
    if (!c.autoCheck || chk.running || snd.running) return;
    if (!KEYS.some((k) => c.logged[k])) return;
    if (c.checkLog.n >= c.checkDaily) return;
    const lead = store
      .allLeads()
      .filter((l) => needsCheck(l, c).length)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (lead) queueCheck([lead.id], { front: false });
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
const snd = { running: false, busy: false, stop: false, queue: [], total: 0, sent: 0, skipped: [], errors: [], current: null, step: '', nextAt: 0, pausedReason: '', startedAt: 0, endedAt: 0, log: [] };
let sendAbort = null;

/** Чем и кому отправлять: { ch, target } или { skip: 'почему' } */
export function channelFor(lead, c = cfg()) {
  const ct = sanitizeContacts(lead.contacts);
  const mobile = mobileFirst(ct.phones).find((p) => /^79\d{9}$/.test(p));
  const opts = {
    tg: ct.telegram ? ct.telegram : '',
    max: /^\+?\d{10,13}$/.test(ct.max) ? ct.max.replace(/\D/g, '') : lead.msgr?.res?.max?.status === 'yes' ? lead.msgr.res.max.phone : '',
    wa: ct.whatsapp || '',
  };
  const list = c.order.filter((ch) => opts[ch] && c.logged[ch]).map((ch) => ({ ch, target: opts[ch] }));
  if (list.length) return { ...list[0], list: c.mode === 'all' ? list : [list[0]] };
  const any = c.order.find((ch) => opts[ch]);
  if (any) return { skip: `не выполнен вход в ${NAMES[any]}` };
  if (ct.max && !opts.max) return { skip: 'MAX указан ссылкой: отправить можно только вручную' };
  if (mobile && !lead.msgr?.at) return { skip: 'мессенджеры по номеру ещё не проверены' };
  if (lead.msgr?.at) return { skip: 'по номеру мессенджеров не нашлось' };
  return { skip: 'нет Telegram, MAX или WhatsApp' };
}

function eligible(lead, s = store.settings()) {
  if (!lead) return 'карточка удалена';
  if (lead.blocked) return 'в чёрном списке';
  if (lead.source === 'demo') return 'пример, не настоящее заведение';
  const t = lead.touches || [];
  if (!t.length) return ['new', 'work', 'demo'].includes(lead.status || 'new') ? '' : 'статус уже не «новый»';
  const due = followupDue(lead, s);
  if (!due) return 'уже писали, напоминаний больше не нужно';
  if (due > Date.now()) return 'уже писали, напоминание ещё рано';
  return '';
}

/** План: кому и чем уйдёт, кто и почему пропущен */
export function plan(ids) {
  const c = cfg();
  const go = [], skip = [];
  for (const id of ids) {
    const l = store.getLead(id);
    const why = eligible(l);
    if (why) { skip.push({ id, name: l?.name || '', why }); continue; }
    const r = channelFor(l, c);
    if (r.skip) skip.push({ id, name: l.name, why: r.skip });
    else go.push({ id, name: l.name, ch: r.ch, chName: r.list.map((x) => NAMES[x.ch]).join(' + '), followup: !!(l.touches || []).length });
  }
  const left = Math.max(0, c.daily - c.sentLog.n);
  return { go, skip, mode: c.mode, leftToday: left, daily: c.daily, gapMin: c.gapMin, gapMax: c.gapMax, from: c.from, to: c.to, logged: c.logged };
}

function inHours(c) {
  const h = new Date().getHours();
  return h >= c.from && h < c.to;
}

async function sendOne(id, { readyMessage, onStep = () => {}, ch: force, text, manual = false } = {}) {
  const c = cfg();
  const lead = store.getLead(id);
  const why = eligible(lead);
  // кнопка в карточке: человек сам решил написать, мешает только чёрный список
  if (why && !(manual && lead && !lead.blocked && lead.source !== 'demo')) throw Object.assign(new Error(why), { skip: true });
  let r = channelFor(lead, c);
  if (force) {
    const ct = sanitizeContacts(lead.contacts);
    const t = force === 'tg' ? ct.telegram : force === 'wa' ? ct.whatsapp : /^\+?\d{10,13}$/.test(ct.max) ? ct.max.replace(/\D/g, '') : lead.msgr?.res?.max?.phone || '';
    if (!t) throw new Error(`У заведения нет ${NAMES[force]}`);
    r = { ch: force, target: t, list: [{ ch: force, target: t }] };
  }
  if (r.skip) throw Object.assign(new Error(r.skip), { skip: true });
  if (c.sentLog.n >= c.daily) throw Object.assign(new Error(`Дневной лимит ${c.daily} сообщений исчерпан`), { limit: true });
  onStep(`Готовлю текст для «${lead.name}»`);
  const msg = text ? { text: String(text).slice(0, 4000), variant: (lead.touches || []).length ? 'followup' : lead.lastVariant || 'demo' } : await readyMessage(lead);
  if (!msg?.text?.trim()) throw new Error('Не получилось подготовить текст');
  const m = await msgr();
  // в один мессенджер или во все найденные (настройка mode); во все — с короткой паузой между ними
  const done = [];
  let lastErr = null;
  for (const [i, x] of r.list.entries()) {
    if (i) { onStep(`Пауза перед ${NAMES[x.ch]}`); await sleep(rnd(20000, 60000), manual ? undefined : sendAbort?.signal); if (!manual && snd.stop) break; }
    onStep(`${NAMES[x.ch]}: отправляю «${lead.name}»`);
    if (c.show) await m.setVisible(true, x.ch).catch(() => {});
    try {
      await m.sendMessage(x.ch, x.target, msg.text);
      done.push(x.ch);
    } catch (e) {
      if (e.code === 'login') saveCfg({ logged: { ...cfg().logged, [x.ch]: 0 } });
      lastErr = e;
    }
  }
  if (!done.length) throw lastErr || new Error('Не отправилось');
  r = { ...r, ch: done.join('+') };
  saveCfg({ sentLog: { day: today(), n: cfg().sentLog.n + 1 } });
  // касание, как кнопка «Отправил»
  const fresh = store.getLead(id) || lead;
  const touches = [...(fresh.touches || [])];
  touches.push({ at: Date.now(), kind: touches.length ? 'follow' : 'first', variant: String(msg.variant || '').slice(0, 20), ch: r.ch, auto: true });
  const patch = { touches };
  if (['new', 'work', 'demo'].includes(fresh.status || 'new')) Object.assign(patch, { status: 'sent', statusAt: Date.now() });
  if (touches.length === 1) patch.sentVariant = msg.variant === 'followup' ? '' : touches[0].variant;
  return { lead: store.patchLead(id, patch), ch: r.ch };
}

async function runSend(readyMessage) {
  if (snd.running) return;
  Object.assign(snd, { running: true, stop: false, startedAt: Date.now(), endedAt: 0, pausedReason: '' });
  sendAbort = new AbortController();
  const signal = sendAbort.signal;
  let fails = 0;
  let sinceBreak = 0;
  try {
    while (snd.queue.length && !snd.stop) {
      const c = cfg();
      if (c.sentLog.n >= c.daily) { snd.pausedReason = `Дневной лимит ${c.daily} сообщений. Остальные отправлю завтра, если не остановите`; await waitUntil(() => cfg().sentLog.n < cfg().daily, signal); continue; }
      if (!inHours(c)) { snd.pausedReason = `Вне рабочих часов (${c.from}:00–${c.to}:00). Продолжу утром`; await waitUntil(() => inHours(cfg()), signal); continue; }
      snd.pausedReason = '';
      const id = snd.queue.shift();
      const l = store.getLead(id);
      snd.current = l ? { id, name: l.name } : null;
      snd.busy = true;
      try {
        const r = await sendOne(id, { readyMessage, onStep: (t) => (snd.step = t) });
        snd.sent++;
        sinceBreak++;
        fails = 0;
        snd.log.unshift({ id, name: l?.name, ch: r.ch, at: Date.now() });
        touched(r.lead);
      } catch (e) {
        if (e.skip) snd.skipped.push({ id, name: l?.name || '', why: e.message });
        else if (e.limit) { snd.queue.unshift(id); }
        else {
          fails++;
          snd.errors.push({ id, name: l?.name || '', error: e.message, at: Date.now() });
          if (e.code === 'login') { snd.queue.unshift(id); snd.stop = true; snd.pausedReason = e.message + '. Войдите и запустите снова'; }
          else if (fails >= 3) { snd.stop = true; snd.pausedReason = 'Три ошибки подряд, остановил отправку. Посмотрите окно браузера и снимки в папке data\\msgr-debug'; }
        }
      } finally {
        snd.busy = false;
        snd.current = null;
        snd.step = '';
        if (snd.log.length > 200) snd.log.length = 200;
      }
      if (snd.queue.length && !snd.stop) {
        const cc = cfg();
        let wait = rnd(cc.gapMin, cc.gapMax) * 1000;
        if (sinceBreak >= 5) { wait += rnd(5, 10) * 60000; sinceBreak = 0; } // длинный перерыв каждые 5 сообщений
        snd.nextAt = Date.now() + wait;
        snd.step = 'Пауза перед следующим сообщением';
        await sleep(wait, signal);
        snd.nextAt = 0;
        snd.step = '';
      }
    }
  } finally {
    if (cfg().show) (await msgr()).setVisible(false).catch(() => {});
    Object.assign(snd, { running: false, busy: false, current: null, step: '', nextAt: 0, endedAt: Date.now() });
    if (snd.stop && !snd.pausedReason) snd.queue = [];
  }
}
async function waitUntil(fn, signal) {
  while (!fn() && !signal.aborted && !snd.stop) await sleep(60000, signal);
}

const status = (since = 0, withDemoInfo = (l) => l) => {
  const c = cfg();
  return {
    leads: since ? [...new Set(recent.filter((r) => r.at > since).map((r) => r.id))].map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo) : [],
    settings: { ...c },
    check: { running: chk.running, left: chk.queue.length, current: chk.current, step: chk.step, done: chk.done, errors: chk.errors.slice(-10) },
    send: { running: snd.running, left: snd.queue.length, total: snd.total, sent: snd.sent, current: snd.current, step: snd.step, nextAt: snd.nextAt, pausedReason: snd.pausedReason, skipped: snd.skipped.slice(-30), errors: snd.errors.slice(-10), log: snd.log.slice(0, 20), startedAt: snd.startedAt, endedAt: snd.endedAt },
    login: loginJob,
    now: Date.now(),
  };
};

let loginJob = { key: '', running: false, message: '', ok: null };
let loginAbort = null;

// ───────── API: /api/outreach/* ─────────
export function createOutreachApi({ json, readBody, readyMessage, withDemoInfo, notify }) {
  startSweep((lead) => notify?.(withDemoInfo(lead)));
  return async function outreachApi(req, res, url) {
    const m = req.method;
    const parts = url.pathname.split('/').filter(Boolean).slice(2);
    const [a, b] = parts;
    const body = m === 'POST' || m === 'PUT' ? await readBody(req) : {};

    const st = () => status(Number(url.searchParams.get('since')) || Number(body.since) || 0, withDemoInfo);
    if (!a && m === 'GET') return json(res, 200, st());

    if (a === 'settings' && m === 'PUT') {
      const p = {};
      for (const k of ['autoCheck', 'show']) if (k in body) p[k] = !!body[k];
      for (const k of ['daily', 'gapMin', 'gapMax', 'checkDaily', 'from', 'to']) if (k in body) p[k] = Number(body[k]);
      if ('mode' in body) p.mode = body.mode === 'all' ? 'all' : 'one';
      if (Array.isArray(body.order)) p.order = body.order.filter((k) => ['tg', 'max', 'wa'].includes(k));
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
        if (out[k] === 'login') saveCfg({ logged: { ...cfg().logged, [k]: 0 } });
      }
      return json(res, 200, { ...st(), states: out });
    }
    if (a === 'logout' && m === 'POST') {
      // только забываем отметку: выйти из самого мессенджера можно в его окне или на телефоне
      const key = String(body.service || '');
      if (KEYS.includes(key)) saveCfg({ logged: { ...cfg().logged, [key]: 0 } });
      return json(res, 200, st());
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

    if (a === 'send') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String);
      if (b === 'plan' && m === 'POST') return json(res, 200, plan(ids));
      if (b === 'start' && m === 'POST') {
        if (body.confirm !== true) return json(res, 400, { error: 'Нужно подтверждение' });
        const p = plan(ids);
        const fresh = p.go.map((x) => x.id).filter((id) => !snd.queue.includes(id));
        if (!snd.running) Object.assign(snd, { total: 0, sent: 0, skipped: [], errors: [] });
        snd.queue.push(...fresh);
        snd.total += fresh.length;
        snd.skipped.push(...p.skip);
        runSend(readyMessage);
        return json(res, 200, { added: fresh.length, ...st() });
      }
      if (b === 'stop' && m === 'POST') {
        snd.stop = true;
        snd.queue = [];
        snd.pausedReason = '';
        sendAbort?.abort();
        return json(res, 200, st());
      }
      // одна карточка прямо сейчас (кнопка в карточке)
      if (b === 'one' && m === 'POST') {
        if (snd.busy) return json(res, 409, { error: 'Сейчас идёт автоотправка, подождите' });
        const id = String(body.id || '');
        if (!store.getLead(id)) return json(res, 404, { error: 'Карточка не найдена' });
        snd.busy = true;
        try {
          const r = await sendOne(id, { readyMessage, ch: ['tg', 'max', 'wa'].includes(body.ch) ? body.ch : undefined, text: typeof body.text === 'string' && body.text.trim() ? body.text : undefined, manual: true });
          return json(res, 200, { lead: withDemoInfo(r.lead), ch: r.ch, ...st() });
        } finally {
          snd.busy = false;
        }
      }
    }
    return json(res, 404, { error: 'Нет такого действия' });
  };
}
