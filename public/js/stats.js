// Статистика: сколько отправлено, сколько ответили и купили, по нишам и по тону первого сообщения.
// Считается в браузере из базы: отдельного хранилища нет, всё берётся из статусов, касаний и оплат.
import { esc, icon, plural, api, toast } from './util.js';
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

// ───────── режим для TikTok ─────────
// Кнопка видна, если в Настройках включён «Режим для TikTok». Цифры вписываете сами, они хранятся в settings.tiktokStats
// и подставляются только в эту страницу: база, Discord и Telegram продолжают видеть настоящие.
let tt = false; // показываем свои цифры
let ttPanel = true; // панель ввода открыта
let rec = false; // «кадр для записи»: без боковой панели и кнопок
const TT_NUMS = [
  ['found', 'Найдено заведений'],
  ['work', 'В работе и дальше'],
  ['sent', 'Отправлено сообщений'],
  ['replied', 'Ответили'],
  ['won', 'Сделки'],
  ['waiting', 'Ждут ответа'],
  ['due', 'Пора напомнить'],
  ['money', 'Получено, ₽'],
  ['mrr', 'Поддержка в месяц, ₽'],
];
const TT_EXAMPLE = {
  found: 1240, work: 486, sent: 418, replied: 97, won: 23, waiting: 64, due: 18, money: 412000, mrr: 21780,
  kinds: [
    { label: 'Барбершопы', sent: 132, replied: 38, won: 9, money: 171000 },
    { label: 'Маникюр', sent: 118, replied: 27, won: 6, money: 96000 },
    { label: 'Кофейни', sent: 84, replied: 17, won: 4, money: 78000 },
    { label: 'Автосервисы', sent: 52, replied: 9, won: 3, money: 52000 },
    { label: 'Фитнес', sent: 32, replied: 6, won: 1, money: 15000 },
  ],
  tones: [
    { label: 'Готовое демо', sent: 168, replied: 49, won: 13, money: 236000 },
    { label: 'Готовое + проблема', sent: 120, replied: 26, won: 6, money: 104000 },
    { label: 'Проблема', sent: 90, replied: 17, won: 3, money: 57000 },
    { label: 'Автоматизация', sent: 40, replied: 5, won: 1, money: 15000 },
  ],
};
const ttData = () => {
  const t = state.settings?.tiktokStats;
  return t && typeof t === 'object' ? t : structuredClone(TT_EXAMPLE);
};
let ttCur = null; // то, что сейчас в полях
let saveT = 0;
let drawT = 0;
const ttOn = () => tt && !!state.settings?.tiktokMode;

function ttCompute() {
  const t = ttCur || (ttCur = ttData());
  const N = (k) => Math.max(0, Number(t[k]) || 0);
  const rows = (a) => (a || []).filter((r) => r.label).map((r) => ({ key: r.label, label: r.label, sent: +r.sent || 0, replied: +r.replied || 0, won: +r.won || 0, money: +r.money || 0 }));
  return {
    found: N('found'), work: N('work'), funnelSent: N('sent'), funnelReplied: N('replied'), funnelWon: N('won'),
    sent: N('sent'), replied: N('replied'), won: N('won'), waiting: N('waiting'), due: N('due'),
    money: N('money'), mrr: N('mrr'), overdue: [],
    byKind: rows(t.kinds), byTone: rows(t.tones),
  };
}

// Настоящие цифры за выбранный период как отправная точка
function ttFromReal() {
  const d = compute();
  const rows = (a) => a.map(({ label, sent, replied, won, money: m }) => ({ label: String(label).slice(0, 40), sent, replied, won, money: m }));
  return { found: d.found, work: d.work, sent: d.sent, replied: d.replied, won: d.won, waiting: d.waiting, due: d.due, money: d.money, mrr: d.mrr, kinds: rows(d.byKind), tones: rows(d.byTone) };
}

const rowsEditor = (key, title, rows) => `<div class="tt-rows" data-rows="${key}"><div class="tt-rows-h"><b>${title}</b><span>Отправлено</span><span>Ответили</span><span>Сделки</span><span>Деньги, ₽</span><i></i></div>
${rows.map((r, i) => `<div class="tt-row" data-i="${i}"><input class="inp" data-f="label" value="${esc(r.label)}" maxlength="40" placeholder="Название"><input class="inp mono" data-f="sent" type="number" min="0" value="${+r.sent || 0}"><input class="inp mono" data-f="replied" type="number" min="0" value="${+r.replied || 0}"><input class="inp mono" data-f="won" type="number" min="0" value="${+r.won || 0}"><input class="inp mono" data-f="money" type="number" min="0" step="1000" value="${+r.money || 0}"><button class="btn ghost" data-tt-del="${key}:${i}" title="Убрать строку">${icon('x', 14)}</button></div>`).join('')}
<button class="btn ghost tt-add" data-tt-add="${key}">${icon('plus', 14)}Строка</button></div>`;

function panelHtml() {
  const t = ttCur || (ttCur = ttData());
  return `<div class="tt-top"><div><h2>Свои цифры для видео</h2><p class="muted small">Видите их только вы на этой странице. База, Discord и Telegram показывают настоящие. Цифры сохраняются сами.</p></div>
<div class="tt-acts"><button class="btn" data-tt-act="example">${icon('shuffle', 14)}Пример</button><button class="btn" data-tt-act="real">${icon('download', 14)}Взять мои настоящие</button><button class="btn" data-tt-act="replay">${icon('refresh', 14)}Анимация заново</button><button class="btn pri" data-tt-act="rec">${icon('play', 14)}Кадр для записи</button><button class="btn ghost" data-tt-act="hide" title="Свернуть панель">${icon('chevd', 14)}Свернуть</button></div></div>
<div class="tt-nums">${TT_NUMS.map(([k, n]) => `<label class="field"><span class="muted small">${n}</span><input class="inp mono" data-k="${k}" type="number" min="0" ${k === 'money' || k === 'mrr' ? 'step="1000"' : ''} value="${Number(t[k]) || 0}"></label>`).join('')}</div>
<div class="tt-two">${rowsEditor('kinds', 'По нишам', t.kinds || [])}${rowsEditor('tones', 'По подходу', t.tones || [])}</div>`;
}

function drawPanel() {
  const p = root?.querySelector('[data-tt-panel]');
  if (!p) return;
  p.hidden = !ttOn() || !ttPanel;
  if (!p.hidden) p.innerHTML = panelHtml();
  const op = root.querySelector('[data-tt-open]');
  if (op) op.hidden = !ttOn() || ttPanel;
}

function ttSave() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try {
      const r = await api('/api/settings', { method: 'PUT', body: { tiktokStats: ttCur } });
      state.settings.tiktokStats = r.tiktokStats ?? ttCur;
    } catch (e) {
      toast(e.message, 'err');
    }
  }, 600);
}

function ttInput(e) {
  const el = e.target;
  if (!ttCur || !el.closest('[data-tt-panel]')) return;
  if (el.dataset.k) ttCur[el.dataset.k] = Math.max(0, Number(el.value) || 0);
  const row = el.closest('.tt-row');
  if (row && el.dataset.f) {
    const list = ttCur[row.closest('[data-rows]').dataset.rows];
    const r = list[Number(row.dataset.i)];
    r[el.dataset.f] = el.dataset.f === 'label' ? el.value.slice(0, 40) : Math.max(0, Number(el.value) || 0);
  }
  ttSave();
  clearTimeout(drawT);
  drawT = setTimeout(() => render(), 250);
}

function setRec(v) {
  rec = v;
  document.body.classList.toggle('tt-rec', rec);
  root?.querySelector('[data-tt-hint]')?.remove();
  if (rec) {
    root.insertAdjacentHTML('beforeend', '<div class="tt-hint" data-tt-hint>Пробел: анимация заново · Esc: выйти</div>');
    setTimeout(() => render(true), 350);
  }
}

function onKey(e) {
  if (!rec) return;
  if (!root?.isConnected) return setRec(false);
  if (e.key === 'Escape') setRec(false);
  else if (e.key === ' ' && !e.target.closest('input,textarea')) {
    e.preventDefault();
    render(true);
  }
}
document.addEventListener('keydown', onKey);
window.addEventListener('hashchange', () => rec && setRec(false));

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

function render(replay = false) {
  if (!root?.isConnected) return;
  const fake = ttOn();
  const d = fake ? ttCompute() : compute();
  const body = root.querySelector('[data-stats]');
  body.innerHTML = `
<div class="st-tiles">
${tile('Отправлено', '<span data-n="sent"></span>', d.waiting ? `ждут ответа ${d.waiting}${d.due ? `, пора напомнить ${d.due}` : ''}` : 'отметьте «Отправил» в сообщении')}
${tile('Ответили', '<span data-n="replied"></span>', d.sent ? `${pct(d.replied, d.sent)}% от отправленных` : '–')}
${tile('Сделки', '<span data-n="won"></span>', d.sent ? `${pct(d.won, d.sent)}% от отправленных` : '–')}
${tile('Получено', fake ? '<span data-money></span>' : money(d.money), d.mrr ? `поддержка ${money(d.mrr)} в месяц` : 'оплаты записываются во вкладке «Сделка»')}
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
  if (!state.settings?.tiktokMode) tt = false;
  ttCur = null;
  const ttBtn = state.settings?.tiktokMode ? `<button class="btn ghost tt-hide-rec" data-tt-open hidden>${icon('pen', 14)}Цифры</button><button class="btn tt-btn tt-hide-rec ${tt ? 'on' : ''}" data-tt aria-pressed="${tt}" title="Режим для TikTok: свои цифры для записи видео">${icon('play', 14)}TikTok</button>` : '';
  root.innerHTML = `<div class="head"><h1>Статистика</h1>${ttBtn}<div class="seg" role="group" aria-label="Период">${[['7', '7 дней'], ['30', '30 дней'], ['all', 'Всё время']].map(([v, n]) => `<button data-p="${v}" class="${period === v ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="stats-page"><section class="st-card tt-panel" data-tt-panel hidden></section><div class="st-body" data-stats></div></div>`;
  root.addEventListener('input', ttInput);
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-tt]')) {
      tt = !tt;
      const b = root.querySelector('[data-tt]');
      b.classList.toggle('on', tt);
      b.setAttribute('aria-pressed', String(tt));
      drawPanel();
      return render(true);
    }
    if (e.target.closest('[data-tt-open]')) return (ttPanel = true), drawPanel();
    const del = e.target.closest('[data-tt-del]');
    if (del) {
      const [k, i] = del.dataset.ttDel.split(':');
      ttCur[k].splice(Number(i), 1);
      ttSave();
      drawPanel();
      return render();
    }
    const add = e.target.closest('[data-tt-add]');
    if (add) {
      (ttCur[add.dataset.ttAdd] ||= []).push({ label: 'Новая строка', sent: 0, replied: 0, won: 0, money: 0 });
      drawPanel();
      root.querySelector(`[data-rows="${add.dataset.ttAdd}"] .tt-row:last-of-type input`)?.select();
      ttSave();
      return render();
    }
    const act = e.target.closest('[data-tt-act]')?.dataset.ttAct;
    if (act === 'example' || act === 'real') {
      ttCur = act === 'example' ? structuredClone(TT_EXAMPLE) : ttFromReal();
      ttSave();
      drawPanel();
      return render(true);
    }
    if (act === 'replay') return render(true);
    if (act === 'rec') return setRec(true);
    if (act === 'hide') return (ttPanel = false), drawPanel();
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
  drawPanel();
  render(ttOn());
}
on('lead', () => root?.isConnected && !ttOn() && render());
on('leads', () => root?.isConnected && !ttOn() && render());
