// Наблюдение за картами: кто недавно открылся (2ГИС, порядок «По новизне») и у кого из базы появился
// свежий отзыв «не дозвониться, не записаться» (Яндекс Карты и 2ГИС).
// Работает только при запущенной программе, по одной странице раз в несколько минут и не больше дневного предела.
// Клиенту ничего не отправляет: только сохраняет повод в карточку и сообщает хозяину.
import fs from 'node:fs';
import path from 'node:path';
import { weakPoints } from './weak.js';
import { EXCLUDE_RE, GROUPS, detectKind } from './taxonomy.js';
import { hasMessenger, sanitizeContacts } from './analyze.js';
import { OPEN_DAYS, REVIEW_DAYS, BAD_THEMES } from '../public/js/scout-rules.js';

const MIN = 60e3, HOUR = 36e5, DAY = 864e5;
export const PER_DAY = [40, 80, 150];
const LIMITS = { cities: 10, queries: 40 };
const NEW_REVIEWS = 20; // у только что открывшихся отзывов ещё мало; больше похоже на переезд или новую карточку старого места
const NEW_PER_PAGE = 6; // сколько карточек открывать за один заход
const RECHECK = 4 * DAY; // одно заведение смотрим не чаще
const FRESH_EVERY = DAY; // один город с одной рубрикой не чаще
const BURST = 8; // страниц по кнопке «Проверить сейчас»

export const DEFAULTS = { on: false, fresh: true, bad: true, cities: [], queries: [], perDay: 80 };

const strings = (a, n) => [...new Set((Array.isArray(a) ? a : []).map((x) => String(x || '').trim().slice(0, 60)).filter(Boolean))].slice(0, n);
export function cleanScout(b = {}, prev = {}) {
  const o = { ...DEFAULTS, ...(prev || {}), ...(b || {}) };
  return {
    on: o.on === true,
    fresh: o.fresh !== false,
    bad: o.bad !== false,
    cities: strings(o.cities, LIMITS.cities),
    queries: strings(o.queries, LIMITS.queries),
    perDay: PER_DAY.includes(Number(o.perDay)) ? Number(o.perDay) : DEFAULTS.perDay,
  };
}

/** Подходит ли заведение как новичок: дата из 2ГИС, без сайта, не сеть, отзывов мало. */
export function isNewPlace(d, now = Date.now()) {
  if (!d?.openedAt || d.openedAt > now + DAY || now - d.openedAt > OPEN_DAYS * DAY) return false;
  if (d.chain || (d.branchCount || 1) >= 2 || (d.reviews || 0) > NEW_REVIEWS) return false;
  if (sanitizeContacts(d.contacts || {}).website) return false;
  return !EXCLUDE_RE.test(`${d.name} ${(d.rubrics || []).join(' ')}`);
}

/** Самая свежая жалоба, которую решает сайт. Только настоящий отзыв на 1–3 звезды с датой. */
export function badFrom(reviews, now = Date.now()) {
  let best = null;
  for (const r of reviews || []) {
    if (!(r.rating >= 1 && r.rating <= 3) || !r.at || r.at > now + DAY || now - r.at > REVIEW_DAYS * DAY) continue;
    const w = weakPoints([r]).find((x) => BAD_THEMES[x.id]);
    if (w && (!best || r.at > best.date)) best = { id: r.id, theme: w.id, quote: w.quote, rating: r.rating, date: r.at };
  }
  return best;
}

const reachable = (l) => !!l.contacts?.phones?.length || hasMessenger(sanitizeContacts(l.contacts || {}));
const mapOf = (l) => (l.source === 'yandex' ? 'yandex' : ['2gis-web', '2gis'].includes(l.source) ? '2gis' : '');

/** Чьи отзывы смотреть и в каком порядке: ещё не писали, есть куда написать. Сначала те, кого не смотрели. */
export function reviewQueue(leads, checked, now = Date.now()) {
  return leads
    .filter((l) => mapOf(l) && !l.blocked && !l.touches?.length && ['new', 'work', 'demo'].includes(l.status) && l.reviews > 0 && l.site?.status !== 'ok' && !l.chain && (l.branchCount || 1) < 2 && reachable(l) && now - (checked[l.id] || 0) >= RECHECK)
    // на такое уже жаловались раньше: шанс свежей жалобы выше
    .map((l) => ({ l, at: checked[l.id] || 0, was: (l.weak || []).some((w) => BAD_THEMES[w.id]) ? 1 : 0 }))
    .sort((a, b) => (a.at ? 1 : 0) - (b.at ? 1 : 0) || b.was - a.was || a.at - b.at || (b.l.reviews || 0) - (a.l.reviews || 0))
    .map((x) => x.l);
}

const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

/**
 * search(args): поиск 2ГИС. reviews(lead, opts): свежие отзывы или null. busy(): карты сейчас нужны человеку.
 * hasSite(id): нашёлся ли у нового заведения свой сайт. notify(kind, leads): true ушло, 'off' сообщать некуда, false позже.
 */
export function createScout({ store, search, reviews, busy = () => false, allowed = () => true, hasSite = async () => false, onAdded = () => {}, notify = async () => 'off', closeIdle = async () => {}, now = Date.now, rand = Math.random, wait = (ms) => new Promise((r) => setTimeout(r, ms)), file = path.join(store.DATA_DIR, 'scout.json') }) {
  const blank = { day: '', used: 0, jobs: {}, checked: {}, restUntil: 0, restWhy: '', fails: 0, last: 'bad', finds: [], pending: [], flushedNew: 0, lastAt: 0 };
  let st = { ...blank };
  try { st = { ...blank, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch {}
  let running = false, manual = false, stop = false, current = '', nextAt = 0, burst = null, ctl = null, lastErr = '';

  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(st));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { lastErr = e.message; }
  };
  const cfg = () => cleanScout(store.settings().scout || {});
  const roll = () => { const d = dayKey(now()); if (st.day !== d) Object.assign(st, { day: d, used: 0 }); };

  function pickFresh(c) {
    if (!c.fresh) return null;
    let best = null;
    for (const city of c.cities) for (const query of c.queries) {
      const key = `${city}|${query}`, at = st.jobs[key] || 0;
      if (now() - at >= FRESH_EVERY && (!best || at < best.at)) best = { type: 'new', key, city, query, at };
    }
    return best;
  }
  const pickBad = (c) => { const l = c.bad ? reviewQueue(store.allLeads(), st.checked, now())[0] : null; return l ? { type: 'bad', id: l.id, name: l.name } : null; };
  const pick = (c) => (st.last === 'new' ? pickBad(c) || pickFresh(c) : pickFresh(c) || pickBad(c));

  const found = (kind, lead) => {
    st.finds = [{ kind, id: lead.id, at: now() }, ...st.finds.filter((x) => x.id !== lead.id || x.kind !== kind)].slice(0, 200);
    st.pending.push({ kind, id: lead.id, at: now() });
  };

  async function lookNew(j, quiet) {
    let kept = 0, more = false;
    const group = GROUPS.find((g) => g.queries.includes(j.query))?.id || 'home';
    const fits = (d) => isNewPlace(d, now()) && !store.isBlocked(d) && !store.findDuplicate(d);
    for await (const raw of search({
      city: j.city, query: j.query, group, onePage: true, newest: true, quiet, signal: ctl.signal, maxItems: NEW_PER_PAGE,
      skip: (d) => !fits(d),
    })) {
      if (stop) return;
      const d = { ...raw, contacts: sanitizeContacts(raw.contacts), city: raw.city || j.city, group: raw.group || group };
      d.kind ||= detectKind(d.rubrics, d.name);
      if (!fits(d) || !reachable(d)) continue; // сайт или совпадение с базой видны только в открытой карточке
      const { openedAt, ...draft } = d;
      const lead = store.addLead({ ...draft, lastVariant: 'mix', fresh: { at: now(), openedAt, src: '2gis' } });
      if (await hasSite(lead.id).catch(() => false)) { store.removeLead(lead.id); continue; } // свой сайт нашёлся в поиске: это не наш клиент
      kept++;
      if (kept >= NEW_PER_PAGE) more = true;
      onAdded(lead.id);
      found('new', lead);
    }
    if (!stop) st.jobs[j.key] = more ? now() - FRESH_EVERY + 2 * HOUR : now();
  }

  async function lookBad(j, quiet) {
    const l = store.getLead(j.id);
    if (!l) return;
    const list = await reviews(l, { quiet, signal: ctl.signal });
    if (stop) return;
    st.checked[j.id] = now();
    const cur = store.getLead(j.id);
    const bad = badFrom(list, now());
    // пока читали, человек мог уже написать: повод первого сообщения больше не нужен
    if (!bad || !cur || cur.touches?.length || cur.badReview?.id === bad.id || (cur.badReview?.date || 0) >= bad.date) return;
    const lead = store.patchLead(j.id, { badReview: { ...bad, at: now(), src: mapOf(cur) }, lastVariant: 'mix' });
    found('bad', lead);
  }

  /** Одна страница карт. false: сейчас делать нечего. */
  async function step({ quiet = true } = {}) {
    roll();
    const c = cfg();
    if (st.used >= c.perDay) return false;
    const j = pick(c);
    if (!j) return false;
    running = true;
    ctl = new AbortController();
    current = j.type === 'new' ? `${j.city}: ${j.query}` : `Отзывы: ${j.name}`;
    st.used++;
    st.last = j.type;
    st.lastAt = now();
    try {
      await (j.type === 'new' ? lookNew(j, quiet) : lookBad(j, quiet));
      st.fails = 0;
      lastErr = '';
    } catch (e) {
      if (!stop) {
        lastErr = e?.message || String(e);
        // не застревать на одном заведении или запросе, который не открывается
        if (j.type === 'new') st.jobs[j.key] = now() - FRESH_EVERY + 3 * HOUR;
        else st.checked[j.id] = now() - RECHECK + DAY;
        if (e?.blocked) Object.assign(st, { restUntil: now() + 20 * HOUR, restWhy: 'captcha', fails: 0 });
        else if (++st.fails >= 3) Object.assign(st, { restUntil: now() + 3 * HOUR, restWhy: 'error', fails: 0 });
      }
    } finally {
      running = false;
      current = '';
      ctl = null;
      save();
    }
    return true;
  }

  // ───────── сообщить хозяину ─────────
  const dayTime = () => { const h = new Date(now()).getHours(); return h >= 9 && h < 21; };
  let flushing = false;
  async function flush() {
    if (flushing || !st.pending.length || !dayTime()) return;
    flushing = true;
    try {
      const drop = new Set();
      const live = (x) => { const l = store.getLead(x.id); return l && !l.blocked && !l.touches?.length && now() - x.at < 3 * DAY ? l : null; };
      for (const x of st.pending) if (!live(x)) drop.add(x);
      for (const x of st.pending) {
        if (x.kind !== 'bad' || drop.has(x)) continue;
        if (!(await notify('bad', [store.getLead(x.id)]))) break;
        drop.add(x);
      }
      // новичков копим и присылаем одним сообщением, чтобы не дёргать каждые пять минут
      const fresh = st.pending.filter((x) => x.kind === 'new' && !drop.has(x));
      if (fresh.length && (fresh.length >= 8 || now() - st.flushedNew > 3 * HOUR) && (await notify('new', fresh.map((x) => store.getLead(x.id))))) {
        fresh.forEach((x) => drop.add(x));
        st.flushedNew = now();
      }
      if (drop.size) { st.pending = st.pending.filter((x) => !drop.has(x)); save(); }
    } finally { flushing = false; }
  }

  async function tick() {
    const c = cfg();
    if (!allowed()) return;
    await flush().catch(() => {});
    if (!c.on || running || manual || now() < nextAt || now() < st.restUntil || busy()) return;
    stop = false;
    // раз в 3,5–6 минут: за картами следим, а не выкачиваем их
    nextAt = now() + 3.5 * MIN + rand() * 2.5 * MIN;
    if (await step()) await closeIdle().catch(() => {});
  }

  /** Кнопка «Проверить сейчас»: несколько страниц подряд. Если карты просят проверку, откроется окно, как в обычном поиске. */
  function runNow() {
    if (!allowed()) return { error: 'Поиск сейчас недоступен' };
    roll();
    const c = cfg();
    if (manual || running) return { error: 'Проверка уже идёт' };
    if (busy()) return { error: 'Карты сейчас заняты поиском или рассылкой. Нажмите, когда они закончат' };
    if (st.used >= c.perDay) return { error: 'Дневной предел уже потрачен. Продолжу завтра' };
    if (!pick(c)) return { error: c.fresh && !(c.cities.length && c.queries.length) ? 'Выберите город и рубрики' : 'Всё уже проверено, смотреть пока нечего' };
    manual = true;
    stop = false;
    st.restUntil = 0;
    const seen = st.finds.length ? st.finds[0].at : 0;
    burst = { total: BURST, done: 0, found: 0, endedAt: 0 };
    (async () => {
      try {
        for (let i = 0; i < BURST && !stop && !st.restUntil && !busy(); i++) {
          if (i) await wait(8000 + rand() * 7000);
          if (stop || !allowed() || !(await step({ quiet: false }))) break;
          burst.done++;
          burst.found = st.finds.filter((x) => x.at > seen).length;
        }
      } finally {
        manual = false;
        burst.endedAt = now();
        nextAt = now() + 5 * MIN;
        await closeIdle().catch(() => {});
        await flush().catch(() => {});
      }
    })();
    return {};
  }
  function halt() {
    stop = true;
    ctl?.abort();
  }

  function view(since = 0) {
    roll();
    const c = cfg(), leads = store.allLeads();
    const wait = c.bad ? reviewQueue(leads, st.checked, now()).length : 0;
    const base = c.bad ? reviewQueue(leads, {}, now()).length : 0;
    return {
      ...c, saved: !!store.settings().scout, choices: PER_DAY, running: running || manual, manual, current, burst, used: st.used, lastAt: st.lastAt, waiting: wait, base,
      jobs: c.fresh ? c.cities.length * c.queries.length : 0,
      restUntil: st.restUntil > now() ? st.restUntil : 0, restWhy: st.restWhy, error: lastErr, now: now(),
      finds: st.finds.filter((x) => x.at > since).slice(0, 100),
    };
  }

  /** Города и рубрики из последних поисков: чтобы в первый раз не выбирать заново. */
  function suggest() {
    const cities = [], queries = [];
    for (const s of store.searches?.() || []) { cities.push(...(s.cities || [])); queries.push(...(s.queries || [])); }
    return { cities: strings(cities, 3), queries: strings(queries, 12) };
  }

  let timer = null;
  function start() {
    if (timer) return;
    nextAt = now() + 3 * MIN; // после запуска компьютеру есть чем заняться
    timer = setInterval(() => tick().catch((e) => { lastErr = e.message; }), 30e3);
    timer.unref?.();
  }
  return { start, tick, step, flush, runNow, halt, view, suggest, state: () => st };
}
