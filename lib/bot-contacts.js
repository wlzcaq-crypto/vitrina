// «Контакты текстом» в Telegram-боте: список заведений, по которому удобно писать вручную.
// Строка мессенджера: прямая ссылка на чат, если контакт известен; иначе мобильный номер
// с пометкой «по номеру» (есть ли там мессенджер, ещё не проверено); иначе «нет».
import { sanitizeContacts, normPhone } from './analyze.js';
import { tgIsChannel, tgPerson } from '../public/js/client-file.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const isPhone = (v) => /^\+?\d{10,13}$/.test(v);
const digits = (v) => String(v).replace(/\D/g, '');

/** Ссылка сразу на переписку с сообществом или человеком; незнакомый адрес ВК оставляем как есть. */
function vkChat(v) {
  const name = v.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.)?(vk\.(com|ru|me)|vkontakte\.ru)\//i, '').replace(/^@/, '').replace(/[/?#]*$/, '');
  if (/^[a-z][\w.]*$/i.test(name) && !/^(wall|photo|album|video|topic|market|event|app)-?\d/i.test(name)) return 'https://vk.me/' + name.replace(/^public(?=\d+$)/i, 'club');
  return /^https?:\/\//i.test(v) ? v : 'https://' + (/^(www\.|m\.)?vk/i.test(v) ? v : 'vk.com/' + v);
}

/** Блок одного заведения для сообщения с parse_mode HTML, без порядкового номера. */
export function contactBlock(l) {
  const c = sanitizeContacts(l.contacts);
  const phones = [...new Set([...c.phones, normPhone(l.phone)].filter(Boolean))];
  const mobile = phones.find((p) => /^79\d{9}$/.test(p));
  const res = l.msgr?.res || {};
  const byPhone = (key, link) => (mobile && res[key]?.status !== 'no' ? link + ' · по номеру' : 'нет');

  const me = tgPerson({ ...l, contacts: c });
  const tg = me ? (isPhone(me) ? 'https://t.me/+' + normPhone(me) : 'https://t.me/' + me)
    : tgIsChannel(l) ? 'https://t.me/' + c.telegram + ' · канал, не личный'
    : byPhone('tg', 'https://t.me/+' + mobile);
  const wa = c.whatsapp ? 'https://wa.me/' + normPhone(c.whatsapp) : byPhone('wa', 'https://wa.me/' + mobile);
  const vk = c.vk ? vkChat(c.vk) : 'нет';
  // у MAX нет ссылки, открывающей чат по номеру: даём сам номер для «Найти по номеру»
  const max = isPhone(c.max) ? '+' + normPhone(c.max)
    : c.max ? (/^https?:\/\//i.test(c.max) ? c.max : 'https://' + (/^([\w-]+\.)?max\.ru\//i.test(c.max) ? c.max : 'max.ru/' + c.max.replace(/^@/, '')))
    : res.max?.status === 'yes' && res.max.phone ? '+' + digits(res.max.phone)
    : byPhone('max', '+' + mobile);

  const lines = [
    `«${cut(String(l.name || 'без названия'), 80)}»${phones.length ? ' ' + phones.slice(0, 3).map((p) => '+' + p).join(', ') : ''}`,
    ...[['TG', tg], ['WH', wa], ['VK', vk], ['MAX', max]].map(([k, v]) => `(${k}: ${cut(v, 200)})`),
  ];
  // нажатие на такую команду в чате сразу открывает карточку заведения в боте
  if (/^\w{1,40}$/.test(l.id || '')) lines.push('', 'Карточка: /card_' + l.id);
  return esc(lines.join('\n'));
}

/** Какие мессенджеры есть в готовом блоке контактов: «tg,wa,vk,max». По номеру тоже считаем, если проверка не сказала «нет». */
export const blockChannels = (ct) => [['tg', 'TG'], ['wa', 'WH'], ['vk', 'VK'], ['max', 'MAX']].filter(([, k]) => new RegExp('^\\(' + k + ': (?!нет\\)$)', 'm').test(ct)).map(([ch]) => ch).join(',');

/**
 * Прислать очередную порцию списка. Общая часть для программы и бота на Vercel: туда функция
 * уходит текстом (lib/hubsrc.js), поэтому не должна ссылаться ни на что снаружи себя.
 *   all: [{ i: id, ca: когда добавлено }] вся база; ids: id подходящих под фильтр;
 *   after, n: последнее показанное заведение и сколько уже показано;
 *   blocks(ids): тексты блоков; say(text, kb): отправка, при неудаче бросает ошибку или даёт null.
 * Порядок по дате добавления, а место помним по заведению: пока человек пишет и меняет статусы,
 * список под рукой не сдвигается и никого не пропускает.
 */
export async function sendContactList({ all, ids, filter, after, n, blocks, say, note }) {
  const PORTION = 50, LIMIT = 3800;
  const B = (text, data) => ({ text, callback_data: data });
  const HOME = [B('📇 База', 'L:' + filter + ':0'), B('🏠 Меню', 'm')];
  const cmp = (a, b) => (b.ca || 0) - (a.ca || 0) || (String(a.i) < String(b.i) ? -1 : String(a.i) > String(b.i) ? 1 : 0);
  const want = new Set(ids.map(String));
  const list = all.filter((x) => want.has(String(x.i))).sort(cmp);
  const last = after && all.find((x) => String(x.i) === String(after));
  const rest = last ? list.filter((x) => cmp(last, x) < 0) : list.slice(after ? n : 0);
  if (!after) n = 0;
  if (!rest.length) return say(n ? 'Это были все контакты.' : 'Здесь пока пусто.', [HOME]);

  const part = rest.slice(0, PORTION);
  const texts = await blocks(part.map((x) => String(x.i)));
  const messages = [];
  part.forEach((x, k) => {
    const text = n + k + 1 + '. ' + texts[k];
    const m = messages[messages.length - 1];
    if (m && m.text.length + text.length + 2 <= LIMIT) { m.text += '\n\n' + text; m.id = x.i; m.count++; }
    else messages.push({ text, id: x.i, count: 1 });
  });
  let done = 0, lastId = after || '';
  for (const m of messages) {
    const ok = await Promise.resolve(say(m.text)).catch(() => null);
    if (!ok) break;
    done += m.count;
    lastId = m.id;
  }
  const next = 'ct:' + filter + ':' + lastId + ':' + (n + done);
  const left = rest.length - done;
  const kb = left ? [[B(done < part.length ? '🔄 Продолжить' : '▶️ Дальше · ещё ' + left, next)], HOME] : [HOME];
  const head = done < part.length ? '⚠️ Telegram принял не всё. Показано ' + (n + done) + ', осталось ' + left + '.'
    : left ? '📋 Показано ' + (n + done) + ', осталось ' + left + '.' : '📋 Это все контакты: ' + (n + done) + '.';
  return say(head + (note ? '\n\n' + note : ''), kb);
}
