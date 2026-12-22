// Кнопка «Отправить клиенту» у готового видео и PDF-аудита: файл уходит в тот чат, где заведению уже писали.
// Отправляет сервер (POST /api/outreach/file), только по нажатию.
import { esc, icon, api, toast } from './util.js';
import { state, upsert } from './state.js';
import { ost, refreshOutreach } from './outreach.js';
import { FILES, chatPlace, fileSentAt } from './client-file.js';

const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const edits = new Map(); // «id|вид|время записи» → правка текста: к перезаписанному видео старая не относится
const busy = new Set(); // карточки, откуда файл уходит прямо сейчас
const opened = new Set();
const keyOf = (l, kind) => `${l.id}|${kind}|${FILES[kind].at(l) || 0}`;
const textOf = (l, kind) => edits.get(keyOf(l, kind)) ?? FILES[kind].text(l);
const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

document.addEventListener('input', (e) => {
  const kind = e.target.dataset?.sendText, l = kind && state.leads.get(e.target.dataset.id);
  if (l) edits.set(keyOf(l, kind), e.target.value);
});
document.addEventListener('toggle', (e) => { const k = e.target.dataset?.sendOpen; if (k) opened[e.target.open ? 'add' : 'delete'](k); }, true);

/** Кнопки под готовыми файлами. kinds: какие файлы в этом блоке */
export function sendBlock(l, kinds) {
  const ready = kinds.filter((k) => FILES[k].at(l));
  if (!ready.length) return '';
  const ch = chatPlace(l), name = NAMES[ch];
  if (!ch) return '<p class="muted small">Кнопка «Отправить клиенту» появится, когда программа напишет заведению первое сообщение.</p>';
  if (!ost?.settings?.logged?.[ch]) return `<p class="muted small">Чтобы отправить клиенту отсюда, войдите в ${name}: Настройки → «Мессенджеры и автоотправка».</p>`;
  const now = busy.has(l.id);
  const one = (k) => {
    const sent = fileSentAt(l, k), what = ready.length > 1 || kinds.length > 1 ? `: ${FILES[k].tail.replace('сайт на ', '')}` : '';
    const note = sent ? `<p class="small ${sent.unsure ? 'bad' : 'muted'}">${sent.unsure ? `${FILES[k].name}: отправка ${when(sent.at)} не подтвердилась. Проверьте чат в ${NAMES[sent.ch]}.` : `${FILES[k].name}: отправлено ${when(sent.at)} в ${NAMES[sent.ch]}.`}</p>` : '';
    return `<div class="row"><button class="btn sm ${sent ? '' : 'pri'}" data-act="send-${k}" ${now ? 'disabled' : ''} title="Уйдёт в ${name}, в чат, где вы уже писали">${icon('send', 14)}${now ? 'Отправляю…' : `Отправить клиенту${sent ? ' ещё раз' : ''}${what}`}</button></div>${note}`;
  };
  const texts = ready.map((k) => `<textarea class="txt" rows="${k === 'promo' || k === 'audit' ? 5 : 2}" data-send-text="${k}" data-id="${esc(l.id)}" maxlength="1000" aria-label="Текст к файлу: ${esc(FILES[k].name)}" ${now ? 'disabled' : ''}>${esc(textOf(l, k))}</textarea>`).join('');
  const key = `${l.id}|${kinds[0]}`;
  return `<div class="send-f">${ready.map(one).join('')}<details class="promo-l small" data-send-open="${esc(key)}" ${opened.has(key) ? 'open' : ''}><summary>Текст, который уйдёт вместе с файлом в ${name}</summary>${texts}</details></div>`;
}

/** true, если кнопка наша */
export async function sendAction(act, l) {
  const kind = act.startsWith('send-') ? act.slice(5) : '';
  if (!Object.hasOwn(FILES, kind)) return false;
  if (busy.has(l.id)) return true;
  busy.add(l.id);
  upsert({ ...l });
  let out = null;
  try {
    out = await api('/api/outreach/file', { body: { id: l.id, kind, at: FILES[kind].at(l), text: textOf(l, kind), again: !!fileSentAt(l, kind) } });
    toast(`${FILES[kind].name}: отправлено в ${NAMES[out.ch]}`);
  } catch (e) {
    toast(e.message, 'err');
    refreshOutreach();
    // отметка «не подтвердилось» хранится в карточке
    out = e.data;
  } finally {
    busy.delete(l.id);
    const cur = out?.lead?.id ? out.lead : state.leads.get(l.id);
    if (cur) upsert({ ...cur });
  }
  return true;
}
