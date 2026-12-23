// «Здоровье аккаунтов»: карточка в настройках рассылки. Цифры и состояние считает сервер (lib/health.js, lib/guard.js).
import { esc, plural } from './util.js';
const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const LABEL = { stop: 'Остановлен', pause: 'Отдыхает', slow: 'Осторожно', ok: 'Спокойно', off: 'Нет входа' };
const DOT = { stop: 'bad', pause: 'warn', slow: 'warn', ok: 'ok', off: '' };

/** Что происходит, одной фразой */
export function healthWhy(name, g) {
  if (g.hold) return `${name}: ${g.why}. Новым людям туда больше не пишу, пока вы сами не разрешите.`;
  if (g.level === 'pause' || g.state === 'pause') return `${name}: ${g.why}. Отдыхает до ${when(g.until)}, потом начну осторожно.`;
  return `${name}: ${g.why}. Пишу туда реже и с паузами от двух минут до ${when(g.until)}.`;
}
function row(h) {
  const w = h.week, n = (k, one, few, many) => (w[k] ? `${w[k]} ${plural(w[k], one, few, many)}` : '');
  const nums = [n('replied', 'ответил', 'ответили', 'ответили'), w.refused ? `из них отказов ${w.refused}` : '', w.angry ? `<b class="bad">жалоб ${w.angry}</b>` : '', w.silent ? `молчат ${w.silent}` : '', w.waiting ? `ещё ждут ${w.waiting}` : '', w.lost ? `<b class="bad">не дошло ${w.lost}</b>` : ''].filter(Boolean).join(', ');
  return `<div class="hl-row${h.hold ? ' hold' : ''}" data-hl="${h.ch}"><i class="dot ${DOT[h.state]}"></i><div class="hl-b"><div class="hl-t"><b>${NAMES[h.ch]}</b><span class="hl-s ${h.state}">${LABEL[h.state]}</span><span class="muted small">сегодня ${h.today}${h.limit ? ` из ${h.limit}` : ''}</span></div>
<p class="small muted">За неделю ${w.sent ? `отправил ${w.sent}${nums ? `: ${nums}` : ''}` : 'сюда не писал'}.</p>
${h.why ? `<p class="small">${esc(healthWhy(NAMES[h.ch], h))}</p>` : ''}
${h.hold ? '<p class="small sec">Откройте мессенджер на телефоне и посмотрите, нет ли там сообщения об ограничении. Лучше не писать новым людям несколько дней. Когда аккаунт снова работает как обычно, разрешите: начну с трёх сообщений в день и буду понемногу прибавлять.</p>' : ''}</div>
${h.why ? `<button class="btn sm ${h.hold ? '' : 'ghost'}" data-oc="reset-guard" data-k="${h.ch}" title="На ваш риск">${h.hold ? 'Аккаунт работает, разрешить' : 'Снять'}</button>` : ''}</div>`;
}
export function healthHtml(o) {
  const list = o.health || [];
  if (!list.length) return '';
  return `<h3 class="small">Здоровье аккаунтов</h3>
<p class="hint">Слежу за признаками блокировки: выкинуло из аккаунта, мессенджер перестал находить людей, жалобы, сообщения не доходят. Замечу такое и сам сбавлю темп или остановлюсь. Гарантии от блокировки это не даёт.</p>
<div class="hl">${list.map(row).join('')}</div>
${o.tooFast?.length ? `<div class="hl-tip"><p class="small"><span class="warn">С такими настройками блокируют чаще:</span> ${esc(o.tooFast.join(', '))}.</p><button class="btn sm" data-oc="calm" title="До 40 в день, до 15 в каждый мессенджер, паузы 2–5 минут">Поставить бережные</button></div>` : ''}`;
}
/** Стало хуже, чем было: что сказать всплывашкой. Первый показ молчит, кроме остановленных */
export function healthNews(was, now) {
  const hold = (l) => new Set((l || []).filter((h) => h.hold).map((h) => h.ch)), old = hold(was);
  return (now || []).filter((h) => h.hold && !old.has(h.ch)).map((h) => healthWhy(NAMES[h.ch], h));
}
