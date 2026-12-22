// Подсчёт ответов: по подходу, нише и мессенджеру. Без интерфейса, чтобы проверять тестами (tests/reply-stats.test.mjs).
import { VARIANTS } from './pitch.js';

export const ENOUGH = 200; // отправок на строку: при 3–8 ответах из 100 раньше сравнивать нечего
export const CH_LABEL = { max: 'MAX', tg: 'Telegram', wa: 'WhatsApp', vk: 'VK' };

export const isTouched = (l) => (l.touches || []).length > 0 || ['sent', 'replied', 'deal'].includes(l.status);
export const isReplied = (l) => ['replied', 'deal'].includes(l.status) || (l.status === 'rejected' && (l.touches || []).length > 0);
// «С интересом»: сделка или ответ, который программа разобрала как интерес. Отказы сюда не попадают
// reply обновляется с каждым сообщением клиента, firstReply хранит самый первый ответ: интерес в любом из них считается
export const isKeen = (l) => l.status === 'deal' || l.firstReply?.kind === 'yes' || l.reply?.kind === 'yes';

export const isRefused = (l) => l.status === 'rejected' && (l.touches || []).length > 0;

const chsOf = (t) => String(t.ch || t.via || '').split('+').filter((c) => CH_LABEL[c]);

/** Мессенджеры, в которые писали заведению, и тот, где ответили */
export function channelsOf(l) {
  const used = [...new Set((l.touches || []).flatMap(chsOf))];
  if (!isReplied(l)) return { used, answered: '' };
  const ch = (l.firstReply ?? l.reply)?.ch;
  if (CH_LABEL[ch]) return { used: used.includes(ch) ? used : [...used, ch], answered: ch };
  // статус поставил человек: считаем, что ответили там, куда писали последним
  return { used, answered: (l.touches || []).flatMap(chsOf).pop() || '' };
}

/** Ответа нет, но и переписку программа прочитать не смогла: возможно, ответ пропущен */
export const isUnread = (l) => l.status === 'sent' && (l.touches || []).length > 0 && l.replyCheck?.status !== 'ok';

/** Строки по мессенджерам. Если писали в два, заведение есть в обеих строках, а ответ только там, где он пришёл */
export function byChannel(leads) {
  const m = new Map();
  const row = (key) => m.get(key) || m.set(key, { key, label: CH_LABEL[key] || 'Не записан', sent: 0, replied: 0, refused: 0, keen: 0, won: 0, unread: 0 }).get(key);
  for (const l of leads) {
    const { used, answered } = channelsOf(l);
    for (const ch of used.length ? used : ['']) {
      const g = row(ch);
      g.sent++;
      if (isUnread(l)) g.unread++;
      if (used.length ? ch === answered : isReplied(l)) {
        g.replied++;
        if (isRefused(l)) g.refused++;
        if (isKeen(l)) g.keen++;
        if (l.status === 'deal') g.won++;
      }
    }
  }
  return [...m.values()].sort((a, b) => b.sent - a.sent);
}

/** Границы, в которых вероятнее всего лежит настоящая доля ответов (Уилсон, 95%), в процентах */
export function range(hit, n) {
  if (!n) return [0, 100];
  const z = 1.96, p = hit / n, d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, Math.round((mid - half) * 100)), Math.min(100, Math.round((mid + half) * 100))];
}

/** Вероятность получить такую или большую разницу случайно (точный тест Фишера, двусторонний) */
export function chance(a, n, b, m) {
  const lf = [0];
  for (let i = 1; i <= n + m; i++) lf[i] = lf[i - 1] + Math.log(i);
  const c = (x, y) => lf[x] - lf[y] - lf[x - y];
  const hits = a + b, all = c(n + m, hits);
  const p = (x) => Math.exp(c(n, x) + c(m, hits - x) - all);
  const seen = p(a) * (1 + 1e-9);
  let sum = 0;
  for (let x = Math.max(0, hits - m); x <= Math.min(n, hits); x++) if (p(x) <= seen) sum += p(x);
  return Math.min(1, sum);
}

/** Честное сравнение подходов: только первые сообщения, которые программа раздала по очереди (touches[0].ab) */
export function compareVariants(leads) {
  const m = new Map();
  for (const l of leads) {
    const t = (l.touches || [])[0];
    if (!t?.ab) continue;
    for (const v of t.ab.split(',')) if (!m.has(v)) m.set(v, { key: v, sent: 0, replied: 0, refused: 0, keen: 0, won: 0 });
    const g = m.get(t.variant);
    if (!g) continue;
    g.sent++;
    if (isReplied(l)) g.replied++;
    if (isRefused(l)) g.refused++;
    if (isKeen(l)) g.keen++;
    if (l.status === 'deal') g.won++;
  }
  const rows = VARIANTS.filter((v) => m.has(v.id)).map((v) => ({ ...m.get(v.id), label: v.label }));
  const sent = rows.reduce((n, r) => n + r.sent, 0);
  const need = rows.reduce((n, r) => n + Math.max(0, ENOUGH - r.sent), 0);
  const rate = (r) => (r.sent ? r.replied / r.sent : 0);
  const top = [...rows].sort((a, b) => rate(b) - rate(a))[0];
  let state = 'empty', best = '';
  if (sent) state = need ? 'few' : 'same';
  if (state === 'same' && rows.length > 1) {
    // подходов несколько, поэтому порог строже: 5% делим на число сравнений
    const limit = 0.05 / (rows.length - 1);
    if (rows.every((r) => r === top || chance(top.replied, top.sent, r.replied, r.sent) < limit)) { state = 'best'; best = top.key; }
  }
  // текст, на который отказывают заметно чаще, чем на остальные вместе. Тоже только на полных данных
  let worst = '';
  if (!need && rows.length > 1) {
    const no = rows.reduce((n, r) => n + r.refused, 0);
    const bad = rows.filter((r) => r.refused / r.sent > (no - r.refused) / (sent - r.sent) && chance(r.refused, r.sent, no - r.refused, sent - r.sent) < 0.05 / rows.length);
    worst = bad.sort((a, b) => b.refused / b.sent - a.refused / a.sent)[0]?.key || '';
  }
  return { rows, sent, need, state, best, worst };
}
