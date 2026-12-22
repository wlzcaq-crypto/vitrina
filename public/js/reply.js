// Ответ клиенту во вкладке «Сообщение»: последние сообщения переписки, готовый черновик от нейросети
// (сервер: lib/reply-draft.js), поле для правок и отправка в тот мессенджер, где клиент написал.
import { esc, icon, api, toast, copyText } from './util.js';
import { state, upsert } from './state.js';
import { ost, refreshOutreach } from './outreach.js';

const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const edits = new Map(); // id → { key, text, hint }: правки человека живут, пока не пришёл новый ответ или новый вариант
const busy = new Map(); // id → 'draft' | 'send'

const keyOf = (l) => `${l.reply?.at || 0}|${l.replyDraft?.at || 0}`;
const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Клиент ждёт ответа на своё последнее сообщение */
export const waitsAnswer = (l) => !!l?.reply?.text && (l.duty?.answeredAt || 0) < l.reply.at;
const writing = (l) => busy.get(l.id) === 'draft' || (ost?.drafting || []).includes(l.id);

document.addEventListener('input', (e) => {
  const f = e.target.dataset?.reply;
  const l = f && state.leads.get(e.target.dataset.id);
  if (!l) return;
  const cur = edits.get(l.id);
  edits.set(l.id, { ...(cur?.key === keyOf(l) ? cur : {}), key: keyOf(l), [f]: e.target.value });
});
const editOf = (l) => { const e = edits.get(l.id); return e?.key === keyOf(l) ? e : {}; };

function talkHtml(l) {
  const items = l.chat?.items?.length ? l.chat.items.slice(-6) : [{ side: 'in', text: l.reply.text }];
  return `<ol class="rp-talk">${items.map((x) => `<li class="${x.side === 'out' ? 'out' : ''}"><b class="small">${x.side === 'out' ? 'Вы' : 'Клиент'}</b><span>${esc(x.text)}</span></li>`).join('')}</ol>`;
}

export function replyBlock(l) {
  if (!l.reply?.text) return '';
  const ch = NAMES[l.reply.ch] || '';
  const no = l.reply.kind === 'no';
  const head = `<div class="sect-h"><h3>${no ? (l.reply.rude ? 'Грубый отказ' : 'Отказ') : 'Ответ клиенту'}${ch ? ` · ${ch}` : ''}</h3><span class="grow"></span><span class="muted small">Клиент написал ${when(l.reply.at)}</span></div>`;
  // писать ему нельзя: ни поля, ни черновика. Почему и как вернуть, сказано выше (blockedNote в drawer.js)
  if (l.blocked) return `<div class="sect rp">${head}${talkHtml(l)}</div>`;
  const ai = !!state.settings.has?.ai;
  const now = busy.get(l.id);
  if (!waitsAnswer(l)) {
    return `<div class="sect rp">${head}${talkHtml(l)}<div class="row"><span class="muted small">Вы ответили ${when(l.duty.answeredAt)}. Если клиент напишет ещё, здесь появится новый черновик.</span><span class="grow"></span>${ai ? `<button class="btn sm" data-act="rp-draft" ${now ? 'disabled' : ''}>${icon('pen', 14)}${writing(l) ? 'Пишу…' : 'Написать ещё'}</button>` : ''}</div></div>`;
  }
  const d = l.replyDraft?.replyAt === l.reply.at ? l.replyDraft : null;
  const e = editOf(l);
  const wait = writing(l);
  const text = e.text ?? d?.text ?? '';
  const can = !!ch && !!ost?.settings?.logged?.[l.reply.ch];
  const hint = wait ? 'Нейросеть читает переписку и пишет ответ.'
    : !ai ? 'Подключите нейросеть в Настройках, и черновик появится сам. Пока можно написать ответ вручную.'
    : d?.error ? `Черновик не получился: ${d.error}`
    : d?.text ? 'Черновик написала нейросеть. Прочитайте и поправьте: без вашей кнопки ничего не уйдёт.'
    : d ? 'Нейросеть считает, что отвечать не нужно.' : 'Черновика ещё нет: напишите сами или попросите нейросеть.';
  const notes = wait ? [] : [...(d?.warn || []), ...(d?.note ? [d.note] : [])];
  return `<div class="sect rp">${head}${talkHtml(l)}
${notes.length ? `<div class="notice" style="margin:0">${icon('info')}<div>${notes.map((x) => `<div>${esc(x)}</div>`).join('')}</div></div>` : ''}
<textarea class="txt msg-ta" id="reply-text" data-reply="text" data-id="${esc(l.id)}" aria-label="Ответ клиенту" ${wait || now ? 'disabled' : ''} placeholder="Ваш ответ клиенту">${esc(wait ? 'Пишу черновик…' : text)}</textarea>
<div class="small ${d?.error && !wait ? 'bad' : 'muted'}">${esc(hint)}</div>
<div class="row">
${can ? `<button class="btn pri" data-act="rp-send" ${wait || now ? 'disabled' : ''} title="Программа отправит текст из поля в переписку с клиентом">${icon('send', 16)}${now === 'send' ? 'Отправляю…' : `Отправить в ${ch}`}</button>` : ''}
<button class="btn" data-act="rp-copy" ${wait ? 'disabled' : ''}>${icon('copy', 16)}Копировать</button>
<button class="btn" data-act="rp-done" ${wait || now ? 'disabled' : ''} title="Вы уже ответили клиенту с телефона или решили не отвечать">${icon('check', 16)}Уже ответил</button></div>
${ch && !can ? `<p class="muted small">Чтобы отправлять отсюда, войдите в ${ch}: Настройки → «Мессенджеры и автоотправка».</p>` : ''}
${ai ? `<div class="rp-again"><textarea class="txt" rows="1" data-reply="hint" data-id="${esc(l.id)}" aria-label="Пожелание к ответу" placeholder="Что учесть, например: предложи созвониться завтра" ${wait || now ? 'disabled' : ''}>${esc(e.hint || '')}</textarea><button class="btn" data-act="rp-draft" ${wait || now ? 'disabled' : ''}>${icon('pen', 14)}${d?.text ? 'Другой вариант' : 'Написать черновик'}</button></div>` : ''}</div>`;
}

/** Кнопки блока. true, если кнопка наша. */
export async function replyAction(act, l) {
  if (!act.startsWith('rp-')) return false;
  const text = (document.querySelector('#reply-text')?.value ?? '').trim();
  if (act === 'rp-copy') { if (text) await copyText(text); else toast('Поле пустое', 'err'); return true; }
  if (busy.has(l.id)) return true;
  if (act === 'rp-send' && !text) { toast('Напишите текст ответа', 'err'); return true; }
  const kind = { 'rp-send': 'send', 'rp-draft': 'draft', 'rp-done': 'done' }[act];
  if (!kind) return true;
  const hint = kind === 'draft' ? editOf(l).hint || '' : '';
  // правки не пропадут, если отправка сорвётся
  if (kind === 'send') edits.set(l.id, { ...editOf(l), key: keyOf(l), text });
  if (kind !== 'done') { busy.set(l.id, kind); upsert({ ...l }); }
  let out = null;
  try {
    out = await api(`/api/outreach/reply/${kind}`, { body: { id: l.id, replyAt: l.reply.at, text, hint } });
    if (kind !== 'draft') edits.delete(l.id);
    if (kind === 'send') toast(`Ответ отправлен в ${NAMES[out.ch]}`);
    if (kind === 'done') toast('Отмечено: вы ответили');
  } catch (e) {
    toast(e.message, 'err');
    refreshOutreach();
  } finally {
    busy.delete(l.id);
    const cur = out?.lead || state.leads.get(l.id);
    if (cur) upsert({ ...cur });
  }
  return true;
}
