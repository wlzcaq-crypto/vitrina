// Статистика: сколько отправлено, сколько ответили и купили, по нишам и по тону первого сообщения.
// Считается в браузере из базы: отдельного хранилища нет, всё берётся из статусов, касаний и оплат.
import { esc, icon, plural, api, toast } from './util.js';
import { VARIANT_LABEL, ROTATE } from './pitch.js';
import { state, on } from './state.js';
import { supportInfo } from './deal-math.js';
import { setNum } from './fx.js';
import { ENOUGH, isTouched as touched, isReplied as replied, isRefused, byChannel, compareVariants, range } from './reply-stats.js';
import { goalCard, bindGoal } from './goal.js';
import { ost, refreshOutreach } from './outreach.js';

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
// Цифры от суммы: вписали, сколько заработали на сайтах, остальное считается по правдоподобной воронке.
// Средний чек = «Цена сайта от» из настроек (+10%), из ответивших покупает ~22%, отвечает ~18% от отправленных.
const TT_RATE = { reply: 0.18, close: 0.22, work: 1.2, found: 2.8, waiting: 0.14, due: 0.35, support: 0.4 };
const TT_KINDS = [['Барбершопы', 30], ['Маникюр', 25], ['Кофейни', 20], ['Автосервисы', 15], ['Фитнес', 10]];
const TT_TONES = [['Готовое демо', 42], ['Готовое + проблема', 30], ['Проблема', 20], ['Автоматизация', 8]];
const ttCheck = () => Math.max(1000, Math.round(((Number(state.settings?.priceFrom) || 15000) * 1.1) / 500) * 500);

// Делит целое число по весам так, чтобы сумма сошлась точно
function split(total, weights) {
  const sum = weights.reduce((x, y) => x + y, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((x, y) => x + y, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => left-- > 0 && out[i]++);
  return out;
}

function fromEarned(earned) {
  earned = Math.max(0, Math.round(Number(earned) || 0));
  const check = ttCheck();
  const won = earned ? Math.max(1, Math.round(earned / check)) : 0;
  const replied = won ? Math.max(won + 1, Math.round(won / TT_RATE.close)) : 0;
  const sent = replied ? Math.max(replied + 2, Math.round(replied / TT_RATE.reply)) : 0;
  const work = Math.round(sent * TT_RATE.work);
  const support = Number(state.settings?.priceSupport) || 990;
  const rows = (list) => {
    const w = list.map((x) => x[1]);
    const W = split(won, w), R = split(replied, w), S = split(sent, w);
    // деньги там, где сделки, круглыми тысячами; остаток до точной суммы уходит в самую большую строку
    const M = split(Math.floor(earned / 1000), W.some(Boolean) ? W : w).map((x) => x * 1000);
    M[M.indexOf(Math.max(...M))] += earned - M.reduce((x, y) => x + y, 0);
    return list.map(([label], i) => {
      const wn = W[i], rp = Math.max(wn, R[i]);
      return { label, sent: Math.max(rp, S[i]), replied: rp, won: wn, money: M[i] };
    }).filter((r) => r.sent || r.won);
  };
  return {
    earned, found: Math.round(work * TT_RATE.found), work, sent, replied, won,
    waiting: Math.round(sent * TT_RATE.waiting), due: Math.round(sent * TT_RATE.waiting * TT_RATE.due),
    money: earned, mrr: Math.round(won * TT_RATE.support) * support,
    kinds: rows(TT_KINDS), tones: rows(TT_TONES),
  };
}
const TT_DEFAULT_EARNED = 60000;
// старый пример с большими цифрами (до 20.12) считаем «не заполнено»
const oldExample = (t) => t.found === 1240 && t.sent === 418 && t.money === 412000;
const ttData = () => {
  const t = state.settings?.tiktokStats;
  return t && typeof t === 'object' && !oldExample(t) ? t : fromEarned(TT_DEFAULT_EARNED);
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
  const ev = t.earned ?? '';
  return `<div class="tt-top"><div><h2>Свои цифры для видео</h2><p class="muted small">Видите их только вы на этой странице. База, Discord и Telegram показывают настоящие. Цифры сохраняются сами.</p></div>
<div class="tt-acts"><button class="btn" data-tt-act="example">${icon('shuffle', 14)}Пример</button><button class="btn" data-tt-act="real">${icon('download', 14)}Взять мои настоящие</button><button class="btn" data-tt-act="replay">${icon('refresh', 14)}Анимация заново</button><button class="btn pri" data-tt-act="rec">${icon('play', 14)}Кадр для записи</button><button class="btn ghost" data-tt-act="hide" title="Свернуть панель">${icon('chevd', 14)}Свернуть</button></div></div>
<div class="tt-earn"><label class="field"><span>Заработал всего на сайтах, ₽</span><input class="inp mono" data-earned type="number" min="0" step="1000" value="${ev}" placeholder="например 60000"></label><p class="muted small">Впишите сумму, и остальное посчитается само: сделок = сумма / средний чек ${money(ttCheck())} (цена сайта из настроек), ответов в ~4,5 раза больше сделок, отправлено в ~5,5 раза больше ответов, плюс ниши и подходы. Любую цифру ниже можно поправить руками.</p></div>
<div data-tt-fields>${fieldsHtml(t)}</div>`;
}

const fieldsHtml = (t) => `<div class="tt-nums">${TT_NUMS.map(([k, n]) => `<label class="field"><span class="muted small">${n}</span><input class="inp mono" data-k="${k}" type="number" min="0" ${k === 'money' || k === 'mrr' ? 'step="1000"' : ''} value="${Number(t[k]) || 0}"></label>`).join('')}</div>
<div class="tt-two">${rowsEditor('kinds', 'По нишам', t.kinds || [])}${rowsEditor('tones', 'По подходу', t.tones || [])}</div>`;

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
  if ('earned' in el.dataset) {
    ttCur = fromEarned(el.value);
    if (el.value === '') ttCur.earned = '';
    const f = root.querySelector('[data-tt-fields]'); // поле суммы не перерисовываем, чтобы не сбить ввод
    if (f) f.innerHTML = fieldsHtml(ttCur);
    ttSave();
    clearTimeout(drawT);
    drawT = setTimeout(() => render(true), 400);
    return;
  }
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
${fake ? '' : goalCard() + compareCard(d.compare)}
<div class="st-grid">
<section class="st-card st-main"><h2>Воронка</h2>${funnel(d)}<p class="muted small">Здесь показаны заведения, добавленные за период. В сводке и таблицах учитываются первые сообщения и оплаты за период.</p></section>
<section class="st-card"><h2>Поддержка</h2>${
    d.overdue.length
      ? `<ul class="docs">${d.overdue.map((l) => `<li><a href="#" data-open="${l.id}">${esc(l.name)}</a><span class="mono">${money(l.deal.support)}</span><span class="bad small">просрочено</span></li>`).join('')}</ul>`
      : `<p class="muted small">${d.mrr ? 'Все абонплаты оплачены.' : 'Абонплату за поддержку можно указать во вкладке «Сделка» у заведения.'}</p>`
  }</section>
</div>
${table(d.byKind, 'По нишам', 'Ниша', !fake)}
${fake ? '' : channelCard(d.byCh)}
${table(d.byTone, fake ? 'По подходу первого сообщения' : 'Все первые сообщения, вместе с отправленными вручную', 'Подход', !fake)}`;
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
  bindGoal(root, () => !ttOn() && render());
  root.addEventListener('input', ttInput);
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-rotate]')) {
      api('/api/outreach/settings', { method: 'PUT', body: { variant: ROTATE } }).then(refreshOutreach).then(() => { toast('Сравнение включено'); render(); }).catch((err) => toast(err.message, 'err'));
      return;
    }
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
      ttCur = act === 'example' ? fromEarned(TT_DEFAULT_EARNED) : ttFromReal();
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
// пока человек вписывает цель, фоновое обновление экран не перерисовывает
const quiet = () => root?.isConnected && !ttOn() && !document.activeElement?.matches('[data-goal]') && render();
on('lead', quiet);
on('leads', quiet);
