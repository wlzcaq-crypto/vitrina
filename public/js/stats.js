// Статистика: сколько отправлено, сколько ответили и купили, по нишам и по тону первого сообщения.
// Считается в браузере из базы: отдельного хранилища нет, всё берётся из статусов, касаний и оплат.
import { esc, api, toast } from './util.js';
import { VARIANT_LABEL, ROTATE } from './pitch.js';
import { state, on } from './state.js';
import { supportInfo } from './deal-math.js';
import { setNum } from './fx.js';
import { ENOUGH, isTouched as touched, isReplied as replied, isRefused, byChannel, compareVariants, range } from './reply-stats.js';
import { goalCard, bindGoal } from './goal.js';
import { ost, refreshOutreach } from './outreach.js';
import { bestTimes, slotText, SLOTS } from './best-time.js';
import { bindVideo, isCalc, isRec, videoButton, videoData, videoNote, videoPanel } from './video-stats.js';

let root = null;
let period = 'all'; // all | 30 | 7
const DAY = 864e5;
const TONE = { ...VARIANT_LABEL, '': 'Не записан' };
const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ₽`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

const won = (l) => l.status === 'deal';
const firstAt = (l) => (l.touches || [])[0]?.at || l.statusAt || l.updatedAt || l.createdAt;
const tone = l => l.touches?.[0]?.variant || (l.sentVariant === 'followup' ? '' : l.sentVariant) || '';

function compute() {
  const from = period === 'all' ? 0 : Date.now() - Number(period) * DAY;
  const all = [...state.leads.values()];
  const sentL = all.filter((l) => touched(l) && firstAt(l) >= from);
  const cohort = all.filter(l => l.createdAt >= from);
  const found = cohort.length;
  const pays = all.flatMap((l) => (l.deal?.payments || []).map((p) => ({ ...p, lead: l }))).filter((p) => p.at >= from);
  const deals = all.filter((l) => l.status === 'deal' || (l.deal?.payments || []).length);
  const subscriptions = deals.map(l => ({ lead: l, info: supportInfo(l.deal) })).filter(x => x.info);
  const mrr = subscriptions.reduce((sum, {lead, info}) => sum + (info.overdue ? 0 : Number(lead.deal.support)), 0);
  const overdue = subscriptions.filter(x => x.info.overdue).map(x => x.lead);
  const group = (keyFn, labelFn) => {
    const m = new Map();
    for (const l of sentL) {
      const k = keyFn(l);
      const g = m.get(k) || { key: k, label: labelFn(k), sent: 0, replied: 0, won: 0, money: 0 };
      g.sent++;
      if (replied(l)) g.replied++;
      if (isRefused(l)) g.refused = (g.refused || 0) + 1;
      if (won(l)) g.won++;
      m.set(k, g);
    }
    for (const { lead, amount } of pays) {
      const k = keyFn(lead);
      const g = m.get(k) || { key: k, label: labelFn(k), sent: 0, replied: 0, won: 0, money: 0 };
      g.money += Number(amount) || 0;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.won - a.won || b.replied - a.replied || b.sent - a.sent);
  };
  return {
    found,
    work: cohort.filter(l => touched(l) || !['new','rejected'].includes(l.status)).length,
    funnelSent: cohort.filter(touched).length,
    funnelReplied: cohort.filter(replied).length,
    funnelWon: cohort.filter(won).length,
    demo: all.filter((l) => l.createdAt >= from && l.demo?.slug).length,
    sent: sentL.length,
    replied: sentL.filter(replied).length,
    won: sentL.filter(won).length,
    waiting: all.filter((l) => l.status === 'sent').length,
    due: all.filter((l) => l.followupAt && l.followupAt <= Date.now()).length,
    money: pays.reduce((a, p) => a + (Number(p.amount) || 0), 0),
    mrr,
    overdue,
    byKind: group((l) => l.kind || 'generic', (k) => state.kinds[k] || 'Другое'),
    byTone: group(tone, (k) => TONE[k] ?? k),
    byCh: byChannel(sentL),
    compare: compareVariants(sentL),
    times: bestTimes(sentL),
  };
}

// Счёт с нуля: для записи видео цифры «набегают»
function countUp(el, to, fmt = String, dur = 1400) {
  if (!el) return;
  const target = Number(to) || 0;
  cancelAnimationFrame(Number(el.dataset.raf || 0));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (el.textContent = fmt(target));
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - k, 4))));
    if (k < 1) el.dataset.raf = String(requestAnimationFrame(step));
  };
  el.textContent = fmt(0);
  el.dataset.raf = String(requestAnimationFrame(step));
}

const tile = (label, value, sub, attr = '') => `<div class="st-tile"><span class="muted">${label}</span><b class="mono" ${attr}>${value}</b><small class="muted">${sub}</small></div>`;

function funnel(d) {
  const steps = [
    ['Найдено', d.found],
    ['В работе и дальше', d.work],
    ['Отправлено', d.funnelSent],
    ['Ответили', d.funnelReplied],
    ['Сделка', d.funnelWon],
  ];
  const max = Math.max(1, ...steps.map((s) => s[1]));
  return `<div class="fnl">${steps
    .map(([n, v], i) => {
      const prev = i ? steps[i - 1][1] : 0;
      const tip = i ? `${n}: ${v}, это ${pct(v, prev)}% от шага «${steps[i - 1][0]}»` : `${n}: ${v}`;
      return `<div class="fnl-r" title="${esc(tip)}"><span>${n}</span><div class="fnl-b"><i class="${i === steps.length - 1 ? 'acc' : ''}" style="--w:${Math.max(v ? 1.5 : 0, (v / max) * 100)}%"></i></div><b class="mono">${v}</b><small class="mono muted">${i ? pct(v, prev) + '%' : ''}</small></div>`;
    })
    .join('')}</div>`;
}

function table(rows, title, first, real) {
  if (!rows.length) return `<section class="st-card"><h2>${title}</h2><p class="muted small">Появится, когда вы отметите первые отправленные сообщения.</p></section>`;
  const maxRate = Math.max(1, ...rows.map((r) => pct(r.replied, r.sent)));
  return `<section class="st-card"><h2>${title}</h2><table class="tbl st-tbl"><thead><tr><th>${first}</th><th class="num">Отправлено</th><th class="num">Ответили</th>${real ? '<th class="num">Отказали</th>' : ''}<th class="st-bar-h">Доля ответов</th><th class="num">Сделки</th><th class="num">Деньги</th></tr></thead><tbody>
${rows
  .map((r) => {
    const rate = pct(r.replied, r.sent);
    return `<tr title="${esc(`${r.label}: ответили ${r.replied} из ${r.sent}, сделок ${r.won}`)}"><td>${esc(r.label)}${real ? few(r.sent) : ''}</td><td class="num">${r.sent}</td><td class="num">${r.replied}</td>${real ? `<td class="num">${r.refused || 0}</td>` : ''}<td><div class="st-bar"><i style="--w:${(rate / maxRate) * 100}%"></i><span class="mono">${rate}%</span></div></td><td class="num">${r.won}</td><td class="num">${r.money ? money(r.money) : '–'}</td></tr>`;
  })
  .join('')}</tbody></table></section>`;
}

const few = (n) => (n < ENOUGH ? `<small class="muted st-few">мало данных: ${n} из ${ENOUGH}</small>` : '');
const rateCell = (r, max) => `<div class="st-bar"><i style="--w:${(pct(r.replied, r.sent) / max) * 100}%"></i><span class="mono">${pct(r.replied, r.sent)}%</span></div>`;

// Включено ли сравнение: видно сразу, включается здесь же
function rotateState() {
  if (!ost) return '';
  return ost.settings.variant === ROTATE
    ? '<p class="small ok">Включено: следующая авторассылка раздаст разные тексты сама.</p>'
    : `<p class="row"><button class="btn sm pri" data-rotate>Включить сравнение</button><span class="small muted">Сейчас рассылка шлёт один вид текста: «${esc(VARIANT_LABEL[ost.settings.variant] || 'По карточке')}».</span></p>`;
}

// Какой текст работает лучше: только сообщения, которые авторассылка раздала по очереди между похожими заведениями
function compareCard(c) {
  const head = '<h2>Какое сообщение приносит ответы</h2>';
  if (c.state === 'empty') return `<section class="st-card">${head}<p class="muted small">Программа раздаст разные тексты поровну между похожими заведениями и посчитает, на какой отвечают чаще.</p>${rotateState()}</section>`;
  const best = c.rows.find((r) => r.key === c.best), worst = c.rows.find((r) => r.key === c.worst);
  const say = {
    few: `Выводы делать рано: до ${ENOUGH} отправок на каждый текст осталось ещё ${c.need}. Пока разница может быть случайной.`,
    same: 'Данных достаточно, но явного лидера нет: такая разница может быть случайной.',
    best: `Чаще всего отвечают на «${esc(best?.label || '')}», и на случайность это не похоже.`,
  }[c.state];
  const max = Math.max(1, ...c.rows.map((r) => pct(r.replied, r.sent)));
  return `<section class="st-card">${head}<p class="sec">${say}${worst ? ` На «${esc(worst.label)}» отказывают заметно чаще, чем на остальные.` : ''}</p>${rotateState()}<table class="tbl st-tbl"><thead><tr><th>Текст</th><th class="num">Отправлено</th><th class="num">Ответили</th><th class="num">Отказали</th><th class="st-bar-h">Доля ответов</th><th class="num" title="В этих границах, скорее всего, лежит настоящая доля ответов">Вероятно от и до</th><th class="num">С интересом</th><th class="num">Сделки</th></tr></thead><tbody>
${c.rows.map((r) => `<tr><td>${esc(r.label)}${few(r.sent)}</td><td class="num">${r.sent}</td><td class="num">${r.replied}</td><td class="num">${r.refused}</td><td>${rateCell(r, max)}</td><td class="num">${r.sent ? range(r.replied, r.sent).join('–') + '%' : '–'}</td><td class="num">${r.keen}</td><td class="num">${r.won}</td></tr>`).join('')}</tbody></table>
<p class="muted small">Ответ засчитывается первому сообщению, даже если пришёл после напоминания. «Ответили» включает и отказы, автоответы не считаются. «С интересом» это сделки и ответы, где программа распознала интерес. Удалённые карточки не считаются.</p></section>`;
}

// В какие часы лучше писать: по доле ответов, время местное для заведения
function timeCard(all) {
  const rows = all.filter((g) => g.sent || g.timed);
  const head = '<h2>Когда лучше писать</h2>';
  if (!rows.length) return `<section class="st-card">${head}<p class="muted small">Программа посчитает, в какие часы салоны, кафе и сервисы чаще отвечают. Нужны отправленные сообщения старше 3 дней.</p></section>`;
  const say = (g) => ({
    best: `<b>${slotText(SLOTS[g.slot])}</b><small class="muted st-few">на случайность не похоже</small>`,
    same: '<span>Час не важен</span><small class="muted st-few">разница может быть случайной</small>',
    few: `<span class="sec">${slotText(SLOTS[g.slot])}</span><small class="muted st-few">мало данных, это общий совет</small>`,
  }[g.state]);
  const cell = (x) => (x.sent ? `${pct(x.replied, x.sent)}%<small class="muted st-few">${x.replied} из ${x.sent}</small>` : '–');
  const peak = (g) => {
    const top = Math.max(...g.hours);
    // два-три ответа в один час ещё не закономерность: показываем только счёт
    return g.timed >= 10 ? `${g.hours.map((n, h) => (n === top ? `${h}:00` : '')).filter(Boolean).slice(0, 3).join(', ')}<small class="muted st-few">${top} из ${g.timed}</small>` : `<span class="muted">${g.timed ? `известно ${g.timed}` : '–'}</span>`;
  };
  return `<section class="st-card">${head}<p class="sec">Доля ответов на первое сообщение по часам, когда вы его отправили. Время местное, по городу заведения.</p><div class="st-wide"><table class="tbl st-tbl"><thead><tr><th>Заведения</th><th>Лучше писать</th>${SLOTS.map((x) => `<th class="num">${slotText(x)}</th>`).join('')}<th class="num" title="В какой час клиенты сами пишут ответ">Чаще пишут в</th></tr></thead><tbody>
${rows.map((g) => `<tr><td>${esc(g.name)}${g.need ? `<small class="muted st-few">${g.sent} из ${ENOUGH}</small>` : ''}</td><td>${say(g)}</td>${g.slots.map((x) => `<td class="num">${cell(x)}</td>`).join('')}<td class="num">${peak(g)}</td></tr>`).join('')}</tbody></table></div>
<p class="muted small">Пока отправок меньше ${ENOUGH}, программа показывает общий совет по распорядку дня, а не вашу статистику. Сообщения младше 3 дней не считаются: на них ещё могут ответить.</p></section>`;
}

function channelCard(rows) {
  if (!rows.length) return '';
  const max = Math.max(1, ...rows.map((r) => pct(r.replied, r.sent)));
  const unread = rows.filter((r) => r.key && r.unread).map((r) => `${r.label} ${r.unread}`).join(', ');
  return `<section class="st-card"><h2>По мессенджерам</h2><table class="tbl st-tbl"><thead><tr><th>Мессенджер</th><th class="num">Написали</th><th class="num">Ответили</th><th class="num">Отказали</th><th class="st-bar-h">Доля ответов</th><th class="num">С интересом</th><th class="num">Сделки</th></tr></thead><tbody>
${rows.map((r) => `<tr><td>${esc(r.label)}${few(r.sent)}</td><td class="num">${r.sent}</td><td class="num">${r.replied}</td><td class="num">${r.refused}</td><td>${rateCell(r, max)}</td><td class="num">${r.keen}</td><td class="num">${r.won}</td></tr>`).join('')}</tbody></table>
${unread ? `<p class="muted small">Переписку ещё не удалось прочитать: ${esc(unread)}. Там могут быть ответы, которых нет в таблице.</p>` : ''}</section>`;
}

function render(replay = false) {
  if (!root?.isConnected) return;
  const calc = isCalc(), rec = isRec();
  const clean = calc || rec; // кадр для видео: без подсказок и названий заведений
  const d = calc ? videoData() : compute();
  const body = root.querySelector('[data-stats]');
  body.innerHTML = `
<div class="st-tiles">
${tile('Отправлено', '<span data-n="sent"></span>', d.waiting ? `ждут ответа ${d.waiting}${d.due ? `, пора напомнить ${d.due}` : ''}` : clean ? '&nbsp;' : 'отметьте «Отправил» в сообщении')}
${tile('Ответили', '<span data-n="replied"></span>', d.sent ? `${pct(d.replied, d.sent)}% от отправленных` : '–')}
${tile('Сделки', '<span data-n="won"></span>', d.sent ? `${pct(d.won, d.sent)}% от отправленных` : '–')}
${tile('Получено', '<span data-money></span>', d.mrr ? `поддержка ${money(d.mrr)} в месяц` : clean ? '&nbsp;' : 'оплаты записываются во вкладке «Сделка»')}
</div>
${clean ? '' : goalCard() + compareCard(d.compare)}
<div class="st-grid ${clean ? 'one' : ''}">
<section class="st-card st-main"><h2>Воронка</h2>${funnel(d)}${clean ? '' : `<p class="muted small">Здесь показаны заведения, добавленные за период. В сводке и таблицах учитываются первые сообщения и оплаты за период.</p>`}</section>
${clean ? '' : `<section class="st-card"><h2>Поддержка</h2>${
    d.overdue.length
      ? `<ul class="docs">${d.overdue.map((l) => `<li><a href="#" data-open="${l.id}">${esc(l.name)}</a><span class="mono">${money(l.deal.support)}</span><span class="bad small">просрочено</span></li>`).join('')}</ul>`
      : `<p class="muted small">${d.mrr ? 'Все абонплаты оплачены.' : 'Абонплату за поддержку можно указать во вкладке «Сделка» у заведения.'}</p>`
  }</section>`}
</div>
${table(d.byKind, 'По нишам', 'Ниша', !clean)}
${clean ? '' : timeCard(d.times) + channelCard(d.byCh)}
${table(d.byTone, clean ? 'По подходу первого сообщения' : 'Все первые сообщения, вместе с отправленными вручную', 'Подход', !clean)}`;
  for (const k of ['sent', 'replied', 'won']) {
    const el = body.querySelector(`[data-n="${k}"]`);
    if (replay) countUp(el, d[k]);
    else setNum(el, d[k]);
  }
  const m = body.querySelector('[data-money]');
  if (m) replay ? countUp(m, d.money, money, 1600) : (m.textContent = money(d.money));
  if (replay) body.querySelectorAll('.fnl-r b').forEach((b) => countUp(b, Number(b.textContent) || 0));
  body.classList.toggle('replay', replay);
}

export function mountStats(el) {
  root = el;
  root.innerHTML = `<div class="head"><h1>Статистика</h1>${videoNote}${videoButton()}<div class="seg" role="group" aria-label="Период" data-period>${[['7', '7 дней'], ['30', '30 дней'], ['all', 'Всё время']].map(([v, n]) => `<button data-p="${v}" class="${period === v ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="stats-page">${videoPanel}<div class="st-body" data-stats></div></div>`;
  bindVideo(root, render);
  bindGoal(root, () => !isCalc() && !isRec() && render());
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-rotate]')) {
      api('/api/outreach/settings', { method: 'PUT', body: { variant: ROTATE } }).then(refreshOutreach).then(() => { toast('Сравнение включено'); render(); }).catch((err) => toast(err.message, 'err'));
      return;
    }
    const p = e.target.closest('[data-p]');
    if (p) {
      period = p.dataset.p;
      root.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b === p));
      render();
    }
    const o = e.target.closest('[data-open]');
    if (o) {
      e.preventDefault();
      import('./drawer.js').then((m) => m.openDrawer(o.dataset.open, 'deal'));
    }
  });
  render();
}
// пока человек вписывает цель, фоновое обновление экран не перерисовывает
const quiet = () => root?.isConnected && !isCalc() && !isRec() && !document.activeElement?.matches('[data-goal]') && render();
on('lead', quiet);
on('leads', quiet);
