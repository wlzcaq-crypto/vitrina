// Расчёт для режима TikTok: из суммы и цены сайта получаем всю статистику так, чтобы цифры сходились между собой.
// Общий для окна и сервера. Настоящая база здесь не участвует и не меняется.

export const KINDS = ['Барбершопы', 'Маникюр', 'Кофейни', 'Автосервисы', 'Фитнес'];
const TONES = ['Готовое демо', 'Готовое + проблема', 'Проблема', 'Автоматизация'];
// Осторожный ориентир, пока своих данных мало: 5 ответов на 100 сообщений, покупает каждый четвёртый ответивший
export const WARY = { reply: 5, close: 25 };
const MIN_SENT = 200, MIN_REPLIED = 20;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const rate = (v) => (num(v) > 0 ? Math.round(clamp(num(v), 0.5, 100) * 10) / 10 : null);

/** Что хранится в settings.tiktokStats: только введённое человеком. Старый вид (готовые цифры) сводится к сумме. */
export function cleanVideo(t) {
  if (!t || typeof t !== 'object') return null;
  const kinds = (Array.isArray(t.kinds) ? t.kinds : []).map((k) => String((typeof k === 'object' ? k?.label : k) ?? '').trim().slice(0, 40)).filter(Boolean);
  return {
    earned: Math.round(clamp(num(t.earned ?? t.money), 0, 1e9)),
    price: num(t.price) > 0 ? Math.round(clamp(num(t.price), 100, 1e8)) : null,
    reply: rate(t.reply),
    close: rate(t.close),
    kinds: [...new Set(kinds)].slice(0, 8),
  };
}

/** Доли из своей статистики, если данных хватает; иначе осторожный ориентир. */
export function ownRates({ sent, replied, won }) {
  const reply = sent >= MIN_SENT ? rate((replied / sent) * 100) : null;
  const close = replied >= MIN_REPLIED ? rate((won / replied) * 100) : null;
  return { reply: reply ?? WARY.reply, close: close ?? WARY.close, own: { reply: reply !== null, close: close !== null } };
}

/** Делит целое по весам так, чтобы сумма сошлась точно. */
export function split(total, weights) {
  const sum = weights.reduce((x, y) => x + y, 0);
  if (!sum) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((v) => Math.floor(v + 1e-9));
  let left = total - out.reduce((x, y) => x + y, 0);
  raw.map((v, i) => [v - out[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => left-- > 0 && out[i]++);
  return out;
}

function rows(labels, { sent, replied, won, money }) {
  const w = labels.map((_, i) => labels.length - i + 1);
  const W = split(won, w);
  // сначала сделки, к ним остальные ответившие, к ним остальные отправленные: в каждой строке сделок не больше ответов
  const R = split(replied - won, w).map((x, i) => x + W[i]);
  const S = split(sent - replied, w).map((x, i) => x + R[i]);
  const M = split(money, W);
  return labels.map((label, i) => ({ key: label, label, sent: S[i], replied: R[i], won: W[i], money: M[i] })).filter((r) => r.sent);
}

/** Вся страница статистики из суммы, цены сайта и двух долей. */
export function calcVideo({ earned, price, reply, close, support = 0, kinds }) {
  const money = Math.max(0, Math.round(num(earned)));
  const won = money ? Math.max(1, Math.round(money / Math.max(1, num(price)))) : 0;
  const replied = Math.max(won, Math.round(won / (close / 100)));
  const sent = Math.max(replied, Math.round(replied / (reply / 100)));
  const waiting = sent - replied;
  const work = Math.round(sent * 1.1);
  const all = { sent, replied, won, money };
  return {
    ...all, check: won ? Math.round(money / won) : 0,
    found: Math.round(work * 2.2), work, funnelSent: sent, funnelReplied: replied, funnelWon: won,
    waiting, due: Math.round(waiting * 0.2), mrr: Math.round(won * 0.4) * Math.max(0, num(support)), overdue: [],
    byKind: rows(kinds?.length ? kinds : KINDS, all), byTone: rows(TONES, all),
  };
}
