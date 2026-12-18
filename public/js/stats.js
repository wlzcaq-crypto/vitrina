// Статистика: сколько отправлено, сколько ответили и купили, по нишам и по тону первого сообщения.
// Считается в браузере из базы: отдельного хранилища нет, всё берётся из статусов, касаний и оплат.
import { esc, icon, plural } from './util.js';
import { VARIANT_LABEL } from './pitch.js';
import { state, on } from './state.js';
import { setNum } from './fx.js';

let root = null;
let period = 'all'; // all | 30 | 7
const DAY = 864e5;
const TONE = { ...VARIANT_LABEL, '': 'Не записан' };
const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ₽`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

const touched = (l) => (l.touches || []).length > 0 || ['sent', 'replied', 'deal'].includes(l.status);
const replied = (l) => ['replied', 'deal'].includes(l.status) || (l.status === 'rejected' && (l.touches || []).length > 0);
const won = (l) => l.status === 'deal';
const firstAt = (l) => (l.touches || [])[0]?.at || l.statusAt || l.updatedAt || l.createdAt;
const tone = l => l.touches?.[0]?.variant || (l.sentVariant === 'followup' ? '' : l.sentVariant) || '';

function supportOf(d) {
  const pays = (d?.payments || []).filter((p) => p.kind === 'support').sort((a, b) => a.at - b.at);
  if (!d?.support || !pays.length) return null;
  const until = new Date(pays[0].at);
  until.setMonth(until.getMonth() + pays.reduce((a, p) => a + Math.max(1, Math.round(p.amount / d.support)), 0));
  return { until: until.getTime(), overdue: until.getTime() < Date.now() };
}

function compute() {
  const from = period === 'all' ? 0 : Date.now() - Number(period) * DAY;
  const all = [...state.leads.values()];
  const sentL = all.filter((l) => touched(l) && firstAt(l) >= from);
  const cohort = all.filter(l => l.createdAt >= from);
  const found = cohort.length;
  const pays = all.flatMap((l) => (l.deal?.payments || []).map((p) => ({ ...p, lead: l }))).filter((p) => p.at >= from);
  const deals = all.filter((l) => l.status === 'deal' || (l.deal?.payments || []).length);
  const mrr = deals.reduce((a, l) => a + (l.deal?.support && supportOf(l.deal) && !supportOf(l.deal).overdue ? l.deal.support : 0), 0);
  const overdue = deals.filter((l) => supportOf(l.deal)?.overdue);
  const group = (keyFn, labelFn) => {
    const m = new Map();
    for (const l of sentL) {
      const k = keyFn(l);
      const g = m.get(k) || { key: k, label: labelFn(k), sent: 0, replied: 0, won: 0, money: 0 };
      g.sent++;
      if (replied(l)) g.replied++;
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
    money: pays.reduce((a, p) => a + p.amount, 0),
    mrr,
    overdue,
    byKind: group((l) => l.kind || 'generic', (k) => state.kinds[k] || 'Другое'),
    byTone: group(tone, (k) => TONE[k] ?? k),
  };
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

function table(rows, title, first) {
  if (!rows.length) return `<section class="st-card"><h2>${title}</h2><p class="muted small">Появится, когда вы отметите первые отправленные сообщения.</p></section>`;
  const maxRate = Math.max(1, ...rows.map((r) => pct(r.replied, r.sent)));
  return `<section class="st-card"><h2>${title}</h2><table class="tbl st-tbl"><thead><tr><th>${first}</th><th class="num">Отправлено</th><th class="num">Ответили</th><th class="st-bar-h">Доля ответов</th><th class="num">Сделки</th><th class="num">Деньги</th></tr></thead><tbody>
${rows
  .map((r) => {
    const rate = pct(r.replied, r.sent);
    return `<tr title="${esc(`${r.label}: ответили ${r.replied} из ${r.sent}, сделок ${r.won}`)}"><td>${esc(r.label)}${r.sent < 5 ? '<small class="muted"> мало данных</small>' : ''}</td><td class="num">${r.sent}</td><td class="num">${r.replied}</td><td><div class="st-bar"><i style="--w:${(rate / maxRate) * 100}%"></i><span class="mono">${rate}%</span></div></td><td class="num">${r.won}</td><td class="num">${r.money ? money(r.money) : '–'}</td></tr>`;
  })
  .join('')}</tbody></table></section>`;
}

function render() {
  if (!root?.isConnected) return;
  const d = compute();
  const body = root.querySelector('[data-stats]');
  body.innerHTML = `
<div class="st-tiles">
${tile('Отправлено', '<span data-n="sent"></span>', d.waiting ? `ждут ответа ${d.waiting}${d.due ? `, пора напомнить ${d.due}` : ''}` : 'отметьте «Отправил» в сообщении')}
${tile('Ответили', '<span data-n="replied"></span>', d.sent ? `${pct(d.replied, d.sent)}% от отправленных` : '–')}
${tile('Сделки', '<span data-n="won"></span>', d.sent ? `${pct(d.won, d.sent)}% от отправленных` : '–')}
${tile('Получено', money(d.money), d.mrr ? `поддержка ${money(d.mrr)} в месяц` : 'оплаты записываются во вкладке «Сделка»')}
</div>
<div class="st-grid">
<section class="st-card st-main"><h2>Воронка</h2>${funnel(d)}<p class="muted small">Здесь показаны заведения, добавленные за период. В сводке и таблицах учитываются первые сообщения и оплаты за период.</p></section>
<section class="st-card"><h2>Поддержка</h2>${
    d.overdue.length
      ? `<ul class="docs">${d.overdue.map((l) => `<li><a href="#" data-open="${l.id}">${esc(l.name)}</a><span class="mono">${money(l.deal.support)}</span><span class="bad small">просрочено</span></li>`).join('')}</ul>`
      : `<p class="muted small">${d.mrr ? 'Все абонплаты оплачены.' : 'Абонплату за поддержку можно указать во вкладке «Сделка» у заведения.'}</p>`
  }</section>
</div>
${table(d.byKind, 'По нишам', 'Ниша')}
${table(d.byTone, 'По подходу первого сообщения', 'Подход')}`;
  for (const k of ['sent', 'replied', 'won']) setNum(body.querySelector(`[data-n="${k}"]`), d[k]);
}

export function mountStats(el) {
  root = el;
  root.innerHTML = `<div class="head"><h1>Статистика</h1><div class="seg" role="group" aria-label="Период">${[['7', '7 дней'], ['30', '30 дней'], ['all', 'Всё время']].map(([v, n]) => `<button data-p="${v}" class="${period === v ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="stats-page" data-stats></div>`;
  root.addEventListener('click', (e) => {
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
on('lead', () => root?.isConnected && render());
on('leads', () => root?.isConnected && render());
