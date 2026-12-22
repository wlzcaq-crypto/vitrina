// Автоудаление демо с Vercel: клиент молчит или отказал, и прошёл срок из настроек.
// Снимается только сайт на Vercel. Карточка и файлы демо на компьютере остаются, поэтому демо можно вернуть.
// Порядок: предупреждение (бот или, если бота нет, программа) → не меньше суток на «Оставить» → удаление.
import { randomUUID } from 'node:crypto';
import { followupDue } from './followup.js';

const DAY = 864e5, MIN = 60e3;
const WARN = DAY; // между предупреждением и удалением
const WARMUP = 15 * MIN; // после запуска: сначала успеть узнать об ответах, пришедших без компьютера
const TEST_DELAY = Number(process.env.VITRINA_EXPIRE_DELAY) || 0; // только для проверок
const GIVE_UP = 2 * DAY; // столько ждём связи со сборщиком и ботом сверх срока

export const expireDays = (s) => Math.min(60, Math.max(1, Math.round(Number(s.demoExpireDays)) || 3));

/** Клиент платил, есть документы или заказ: такой сайт сами не трогаем никогда, даже после отказа. */
export function isOrder(l) {
  const d = l.deal || {};
  return l.status === 'deal' || !!(d.payments?.length || d.invoices?.length || d.contractNo || d.order || d.care?.on);
}

/**
 * Дошло ли последнее сообщение. Записи «отправлено» мало: программа должна увидеть наше сообщение в чате после отправки.
 * Отмеченное человеком («написал») считаем дошедшим: он отправлял сам.
 */
export function delivered(l) {
  const last = l.touches?.at(-1), c = l.replyCheck;
  if (!last || l.lost) return false;
  if (!last.auto) return true;
  return c?.status === 'ok' && c.mine === true && !c.lost && c.at >= last.at && (!last.ch || String(last.ch).split('+').includes(c.ch));
}

/** Когда снимать демо: { due, why: 'silent' | 'rejected', since } или null, если снимать не нужно. */
export function expireInfo(l, s) {
  const d = l.demo;
  if (!d?.slug || !d.publishedUrl || d.keep || isOrder(l)) return null;
  const term = expireDays(s) * DAY;
  const touches = l.touches || [];
  const last = touches.at(-1)?.at || 0;
  if (l.status === 'rejected') {
    const since = l.statusAt || last;
    // опубликовали уже после отказа: значит, демо снова понадобилось, срок заново
    // листовку отдали уже после отказа: код на ней должен открываться до напечатанной даты
    const held = l.flyer?.at > since ? l.flyer.until || 0 : 0;
    return since ? { due: Math.max(Math.max(since, d.publishedAt || 0) + term, held), why: 'rejected', since } : null;
  }
  // не знаем, дошло ли сообщение: молчание ничего не значит
  if (l.status !== 'sent' || !delivered(l)) return null;
  // заявка с демо или правки сайта после сообщения и есть ответ
  if ([...(l.inquiries || []), ...(d.edits || [])].some((q) => q.at > touches[0].at)) return null;
  // видео и аудит, отправленные кнопкой, тоже зовут на демо
  const filed = Math.max(0, ...Object.values(l.sentFiles || {}).map((f) => f.at || 0));
  let due = Math.max(last, filed, l.statusAt || 0, d.publishedAt || 0, l.duty?.calledAt || 0) + term;
  // Напоминание приходится на этот же срок: ждём его и отсчитываем заново, иначе позовём на удалённый сайт
  const next = followupDue(l, s);
  if (next && next <= due) due = Math.max(due, next + term);
  // человек сам отложил дело или напоминание на день: до него и ещё срок после не трогаем
  const plan = Math.max(l.duty?.plan?.at || 0, (l.remind?.set || 0) > last ? l.remind.at || 0 : 0);
  if (plan) due = Math.max(due, plan + term);
  // на руках листовка с кодом: раньше даты, которая на ней напечатана, не снимаем
  due = Math.max(due, l.flyer?.until || 0);
  return { due, why: 'silent', since: last };
}

/** Когда демо реально исчезнет, с учётом предупреждения. Для экрана. */
export function expireAt(l, s, now = Date.now()) {
  if (!s.demoExpire || !s.vercelToken) return null;
  const x = expireInfo(l, s);
  if (!x) return null;
  const w = l.demo.warned;
  return { ...x, at: Math.max(x.due, w?.due === x.due ? w.at + WARN : now + WARN), warned: w?.due === x.due };
}

/**
 * unpublish(token, slug, project): снять с Vercel
 * warn(batch): предупредить в боте. 'off': бота нет, предупреждает программа; false: не дошло, повторим
 * done(leads): сообщить, что снято
 * ready(): забрать всё, что пришло без компьютера (кнопки бота, заявки). false: связи нет
 * busy(lead): ему сейчас пишем или ещё не прочитали переписку
 */
export function createExpire({ store, unpublish, warn, done, ready, busy }) {
  const errors = new Map(); // id → почему не снялось, показываем в настройках
  const started = Date.now();
  let running = false;

  const demoPatch = (id, patch) => {
    const l = store.getLead(id);
    return l?.demo ? store.patchLead(id, { demo: { ...l.demo, ...patch } }) : null;
  };

  // предупреждение не правка карточки: дату изменения не трогаем, чтобы список не перемешивался
  const mark = (id, warned) => {
    const l = store.getLead(id);
    if (l?.demo) { l.demo = { ...l.demo, warned }; store.save(); }
  };

  async function sweep(now = Date.now(), { warmup = TEST_DELAY || WARMUP } = {}) {
    const s = store.settings();
    if (running) return;
    if (!s.demoExpire || !s.vercelToken) {
      // выключили: старые предупреждения не должны сработать сразу после включения
      for (const l of store.allLeads()) if (l.demo?.warned) mark(l.id, null);
      return;
    }
    running = true;
    try {
      const due = (l) => { const x = expireInfo(l, s); return x && now >= x.due - WARN ? x : null; };
      const isWarned = (l, x) => l.demo.warned?.due === x.due;

      const fresh = store.allLeads().filter((l) => { const x = due(l); return x && !isWarned(l, x); });
      if (fresh.length) {
        const batch = randomUUID().slice(0, 8);
        const before = new Map(fresh.map((l) => [l.id, l.demo.warned || null]));
        for (const l of fresh) mark(l.id, { at: now, due: expireInfo(l, s).due, batch });
        // не дошло: предупреждения как будто не было, срок не идёт
        if ((await warn(batch).catch(() => false)) === false) {
          for (const [id, w] of before) if (store.getLead(id)?.demo?.warned?.batch === batch) mark(id, w);
        }
      }

      const ripe = (l) => { const x = due(l); return x && now >= x.due && isWarned(l, x) && now >= l.demo.warned.at + WARN ? x : null; };
      if (now - started < warmup || !store.allLeads().some(ripe)) return;
      const linked = await ready().catch(() => false);
      const gone = [];
      for (const { id } of store.allLeads().filter(ripe)) {
        // пока снимали предыдущие, клиент мог ответить, а вы нажать «Оставить»
        const l = store.getLead(id), x = l && ripe(l);
        if (!x || busy(l) || (!linked && now < x.due + GIVE_UP)) continue;
        const { slug, project, publishedAt, publishedUrl } = l.demo;
        try {
          await unpublish(s.vercelToken, slug, project);
        } catch (e) {
          errors.set(id, e.message);
          console.error(`Не удалось снять демо «${l.name}» с Vercel: ${e.message}`);
          continue;
        }
        errors.delete(id);
        // за это время опубликовали заново: новую ссылку не стираем
        if (store.getLead(id)?.demo?.publishedAt !== publishedAt) continue;
        const upd = demoPatch(id, { publishedUrl: '', project: '', publicLink: null, warned: null, takenDown: { at: now, why: x.why, url: publishedUrl } });
        if (upd) gone.push(upd);
      }
      if (gone.length) await Promise.resolve(done(gone)).catch(() => {});
    } finally {
      running = false;
    }
  }

  return {
    sweep,
    /** «Оставить»: больше не снимать само. false возвращает обычный срок. */
    keep: (id, on = true) => demoPatch(id, { keep: on ? Date.now() : 0, warned: null }),
    list: (now = Date.now()) =>
      store.allLeads()
        .map((l) => { const x = expireAt(l, store.settings(), now); return x && { id: l.id, name: l.name, why: x.why, at: x.at, error: errors.get(l.id) || '' }; })
        .filter(Boolean)
        .sort((a, b) => a.at - b.at),
    /** Молчат, но доставка не подтверждена: их демо не снимаем */
    unsure: () => store.allLeads().filter((l) => l.status === 'sent' && l.demo?.publishedUrl && !l.demo.keep && !isOrder(l) && !delivered(l)).length,
    start() {
      const run = () => sweep().catch((e) => console.error('Автоудаление демо:', e.message));
      setTimeout(run, TEST_DELAY || 2 * MIN).unref?.();
      setInterval(run, TEST_DELAY || 10 * MIN).unref?.();
    },
  };
}
