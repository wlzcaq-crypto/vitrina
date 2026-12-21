// Обслуживание клиентов: проверка, что их сайты открываются, и напоминание об оплате.
// Проверяются только сайты, которые хозяин сам отметил «на обслуживании».
import { careInfo } from '../public/js/order-math.js';

const EVERY = 30 * 60e3; // обычная проверка раз в полчаса
const RETRY = 60e3; // не открылся: перепроверяем через минуту, прежде чем тревожить
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const CONTROL = ['https://ya.ru/', 'https://www.google.com/generate_204'];

function reason(e) {
  const code = String(e?.cause?.code || e?.code || '');
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError' || /TIMEDOUT|TIMEOUT/.test(code)) return 'не отвечает больше 20 секунд';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return 'адрес не найден, проверьте домен';
  if (/CERT|SSL|TLS|ALTNAME/.test(code)) return 'проблема с сертификатом безопасности';
  if (/ECONNREFUSED|ECONNRESET|SOCKET/.test(code)) return 'сервер не принимает соединение';
  return 'нет соединения';
}

/** Открывается ли страница: { ok, status, ms, error } */
export async function probe(url, fetchFn = fetch) {
  const t = Date.now();
  try {
    const r = await fetchFn(url, { redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20000) });
    await r.body?.cancel?.().catch(() => {});
    // 401, 403 и 429 отдаёт защита от роботов: у людей такой сайт обычно открывается
    const ok = r.status < 400 || [401, 403, 429].includes(r.status);
    return { ok, status: r.status, ms: Date.now() - t, error: ok ? '' : r.status === 404 ? 'страница не найдена (404)' : r.status === 402 ? 'хостинг отключил сайт (402)' : `ошибка сервера ${r.status}` };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t, error: reason(e) };
  }
}

/** Есть ли вообще интернет: без него нельзя говорить, что упал сайт клиента. */
export async function online(fetchFn = fetch) {
  const tries = CONTROL.map((u) => fetchFn(u, { signal: AbortSignal.timeout(10000) }).then((r) => r.body?.cancel?.().catch(() => {})));
  return Promise.any(tries).then(() => true, () => false);
}

export function createCare({ store, notify = async () => false, fetchFn = (...a) => fetch(...a), retryMs = RETRY }) {
  const busy = new Map();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms).unref?.());
  // своё поле карточки, мимо patchLead: проверка не должна поднимать карточку в «недавно изменённых»
  const put = (id, uptime) => {
    const l = store.getLead(id);
    if (l) { l.uptime = uptime; store.save(); }
  };

  async function run(id, { quick }) {
    const url = careInfo(store.getLead(id)?.deal)?.url;
    if (!url) return null;
    let r = await probe(url, fetchFn);
    if (!r.ok) {
      if (!(await online(fetchFn))) return { offline: true };
      if (r.status !== 404) {
        await wait(quick ? Math.min(retryMs, 2000) : retryMs);
        r = await probe(url, fetchFn);
        if (!r.ok && !(await online(fetchFn))) return { offline: true };
      }
    }
    const lead = store.getLead(id);
    // пока проверяли, карточку удалили, сняли с обслуживания или сменили адрес
    if (!lead || careInfo(lead.deal)?.url !== url) return null;
    const was = lead.uptime?.url === url ? lead.uptime : null;
    const now = Date.now();
    const next = { url, ...r, at: now, since: was && was.ok === r.ok ? was.since : now, told: was?.told || '' };
    put(id, next);
    await tell(id);
    return next;
  }

  // Сообщаем один раз о поломке и один раз о том, что сайт снова работает
  async function tell(id) {
    const l = store.getLead(id), u = l?.uptime;
    if (!u) return;
    const want = u.ok ? (u.told === 'down' ? 'up' : '') : u.told === 'down' ? '' : 'down';
    if (!want) return;
    const sent = await Promise.resolve(notify(want, { id, name: l.name, url: u.url, error: u.error })).catch(() => false);
    if (sent && l.uptime?.url === u.url) put(id, { ...l.uptime, told: want === 'down' ? 'down' : '' });
  }

  function check(id, opts = {}) {
    if (busy.has(id)) return busy.get(id);
    const p = run(id, opts).finally(() => busy.delete(id));
    busy.set(id, p);
    return p;
  }

  const active = () => store.allLeads().filter((l) => l.status !== 'rejected' && careInfo(l.deal));

  // Оплата: один раз на каждый месяц, днём, одним сообщением на всех
  async function remindPay(now = Date.now()) {
    const h = new Date(now).getHours();
    if (h < 9 || h > 20) return 0;
    const due = active().map((l) => ({ l, c: careInfo(l.deal, now) })).filter(({ l, c }) => c.days <= 0 && c.rate && l.careTold !== c.next);
    if (!due.length) return 0;
    const sent = await Promise.resolve(notify('pay', { list: due.map(({ l, c }) => ({ id: l.id, name: l.name, sum: c.rate, days: c.days })) })).catch(() => false);
    if (!sent) return 0;
    for (const { l, c } of due) l.careTold = c.next;
    store.save();
    return due.length;
  }

  let ticking = false;
  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      for (const l of active()) {
        const c = careInfo(l.deal);
        if (!c.url || (l.uptime?.url === c.url && Date.now() - l.uptime.at < EVERY - 5000)) { await tell(l.id); continue; }
        const r = await check(l.id).catch(() => null);
        if (r?.offline) break; // интернета нет: остальных проверим в следующий раз
      }
      await remindPay();
    } finally {
      ticking = false;
    }
  }

  return {
    check, tick, remindPay,
    uptimes: () => Object.fromEntries(active().filter((l) => l.uptime).map((l) => [l.id, l.uptime])),
    start() {
      const safe = () => tick().catch((e) => console.error('Обслуживание:', e.message));
      setTimeout(safe, 20000).unref();
      setInterval(safe, 5 * 60e3).unref();
    },
  };
}
