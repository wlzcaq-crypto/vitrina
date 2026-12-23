// Мессенджеры по номеру и автоотправка (сервер: lib/outreach.js, браузер: lib/messengers.js).
//  • в карточке: откуда каждый контакт (с карт, с сайта, вписан вручную, найден по номеру), кнопка «Проверить по номеру»
//    и «Отправить автоматически»;
//  • в выделении списка: «Проверить мессенджеры» и «Автоотправка» (с планом и подтверждением);
//  • в настройках: вход в WhatsApp, Telegram, MAX и VK, лимиты, паузы, порядок мессенджеров;
//  • плашка внизу экрана, пока идёт автоотправка.
import { $, esc, icon, api, toast, toastAction, plural } from './util.js';
import { tgPerson } from './client-file.js';
import { bestTimes, timesText } from './best-time.js';
import { state, upsert } from './state.js';
import { rareBlock } from './rare.js';
import { variantsFor, VARIANT_LABEL, ROTATE } from './pitch.js';
import { ENOUGH } from './reply-stats.js';
import { healthHtml, healthNews, healthWhy } from './health.js';
function draftOptions(selected='') {
  return [[ROTATE,'По очереди: сравнить, на какой текст отвечают'],['','По карточке (обычно «Покажу готовое»)'],...variantsFor(state.settings || {}).map(x=>[x.id,x.label]),['followup','Напоминание']].map(([id,label])=>`<option value="${id}" ${selected===id?'selected':''}>${esc(label)}</option>`).join('');
}

const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const FIELD = { wa: 'whatsapp', tg: 'telegram', max: 'max', vk: 'vk' };
const KEY_OF = { whatsapp: 'wa', telegram: 'tg', max: 'max', vk: 'vk' };
const SRC = { maps: 'указан в картах', site: 'с сайта', manual: 'вписан вручную', phone: 'найден по номеру' };

let heldSeen = 0; // итог рассылки с неотправленными человек уже закрыл
let stopping = false; // нажали «Остановить», ждём ответа
const mins = (a, b) => (+a === +b ? `${a} мин` : `${a}–${b} мин`);
export let ost = null; // последнее состояние с сервера
let since = Date.now();
let timer = null;
const subs = new Set();
export const onOutreach = (fn) => (subs.add(fn), () => subs.delete(fn));

export async function refreshOutreach() {
  try {
    const r = await api(`/api/outreach?since=${since}`);
    apply(r);
  } catch {}
  return ost;
}
// Новые ответы заведений: всплывашка в программе и уведомление системы (если разрешено)
const seenNews = new Set();
function announce(list) {
  for (const n of list || []) {
    const key = n.id + '|' + n.at;
    if (seenNews.has(key)) continue;
    seenNews.add(key);
    // эта переписка и так открыта перед глазами
    if (!document.hidden && document.querySelector('.drawer.on #ch-log')?.dataset.key === `${n.id}|${n.ch}`) continue;
    const head = n.rude ? `Грубый отказ, теперь в чёрном списке: «${n.name}»` : n.kind === 'no' ? `Отказ: «${n.name}»` : n.kind === 'yes' ? `Ответили с интересом: «${n.name}»` : `Ответили: «${n.name}»`;
    // кнопка ведёт сразу к переписке и черновику ответа (drawer.js сам импортирует этот файл, поэтому грузим по нажатию)
    toastAction(`${head}${n.ch ? ` (${NAMES[n.ch] || n.ch})` : ''}${n.text ? `: ${n.text.slice(0, 120)}` : ''}`, 'Открыть ответ', async () => (await import('./drawer.js')).openDrawer(n.id, 'msg'), 15000);
    try {
      if ('Notification' in window && Notification.permission === 'granted') new Notification(head, { body: (n.text || '').slice(0, 200) });
    } catch {}
  }
}
// Проба готова или сработал стоп-кран: сказать один раз
let trialHere = false; // рассылку запустили в этом окне: пробу откроем сами, если человек ничем не занят
let saidStop = '';
function announceStop(s) {
  const key = s?.trial ? 't' + s.trial.key : s?.brake ? 'b' + s.brake.at : '';
  if (!key || key === saidStop) return;
  saidStop = key;
  const head = s.trial ? 'Проверьте первое сообщение рассылки' : 'Рассылка на паузе', body = s.trial ? `Для «${s.trial.name}». Заведениям пока ничего не ушло` : s.brake.why;
  if (s.trial && trialHere && !$('#modal-root')?.innerHTML && !document.querySelector('.drawer.on')) showTrial();
  else if (s.brake) toast(`${head}. ${body}`, 'err');
  try {
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(head, { body });
  } catch {}
}
/** Проба: сообщение ровно в том виде, в каком его получит заведение */
async function showTrial() {
  const t = ost?.send?.trial;
  if (!t) return;
  const { show, close } = await import('./modals.js');
  const link = /^https?:\/\//.test(t.open) ? t.open : '';
  show(`<h2>Проверьте первое сообщение</h2><p class="sec m-text">Для «${esc(t.name)}»${t.chName ? `, ${esc(t.chName)}` : ''}. Заведениям пока ничего не ушло. В очереди: ${t.left}.</p>
<div class="m-body"><p class="m-text trial-text">${esc(t.text)}</p>
<p class="hint m-text">${t.url ? 'Откройте ссылку и посмотрите сайт. ' : link ? 'В этом тексте ссылки нет, её шлют после ответа. Сам сайт откройте кнопкой ниже. ' : ''}${t.promo ? 'Следом за сообщением уйдёт ролик. ' : ''}У остальных будут свои названия и ссылки, подход в тексте тоже может отличаться.${t.tg === false ? ' В Telegram не прислал: бот не подключён или не на связи.' : ''}</p>${link ? `<p class="m-text"><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">${icon('globe', 14)}Открыть демо</a></p>` : ''}</div>
<div class="row m-actions"><button class="btn ghost" data-tr="skip" title="Пропустить это заведение и показать следующее">Ему не писать</button><button class="btn" data-tr="again" title="Если поправили текст или карточку">Показать заново</button><button class="btn pri" data-tr="ok">Всё ок, отправляй</button></div>`, (r) => r.querySelectorAll('[data-tr]').forEach((b) => b.addEventListener('click', async () => {
    const all = r.querySelectorAll('[data-tr]'), a = b.dataset.tr;
    all.forEach((x) => (x.disabled = true));
    try {
      const res = await api('/api/outreach/send/trial', { body: { key: t.key, action: a } });
      close();
      trialHere = a !== 'ok'; // следующую пробу тоже откроем сами
      apply(res);
      toast(a === 'ok' ? (res.send.manuallyPaused ? 'Принято. Рассылка на паузе' : 'Начинаю писать заведениям') : 'Готовлю следующее сообщение, покажу его вам');
    } catch (e) {
      close();
      toast(e.message, 'err');
      refreshOutreach();
    }
  })));
}
function askNotify() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch {}
}

function apply(r) {
  if (!r?.settings) return;
  const worse = r.health ? healthNews(ost?.health, r.health) : [];
  if (!r.health && ost) r.health = ost.health;
  ost = r;
  for (const t of worse) toast(t, 'err');
  for (const l of r.leads || []) upsert(l);
  announce(r.news);
  announceStop(r.send);
  if (r.now) since = r.now - 1000;
  if (r.lead) upsert(r.lead);
  for (const f of subs) try { f(r); } catch {}
  paintBar();
  schedule();
}
function schedule() {
  clearTimeout(timer);
  const busy = ost && (ost.send.running || ost.check.running || ost.check.left || ost.login?.running || ost.watch?.running);
  timer = setTimeout(refreshOutreach, busy ? 3000 : 30000);
}

/** Откуда контакт */
export function contactSource(l, field) {
  const s = l.contactSrc?.[field];
  if (s) return s;
  return l.contacts?.[field] ? 'maps' : '';
}
/** Метка источника для списка контактов в карточке */
export function srcTag(l, field) {
  const s = contactSource(l, field);
  if (!s) return '';
  return `<span class="src-tag ${s === 'phone' ? 'found' : ''}" title="${s === 'phone' ? 'Программа нашла этот мессенджер по номеру телефона из карточки' : ''}">${SRC[s] || ''}</span>`;
}

// ───────── блок в карточке ─────────
const checking = new Set();
export function msgrBlock(l) {
  const c = l.contacts || {};
  if (!c.phones?.length) return '';
  const res = l.msgr?.res || {};
  const logged = ost?.settings?.logged || {};
  const anyLogged = Object.values(logged).some(Boolean);
  const row = (k) => {
    const r = res[k];
    const has = c[FIELD[k]];
    const src = contactSource(l, FIELD[k]);
    let v;
    if (has && src !== 'phone') v = `<span class="muted">${SRC[src] || 'есть'}</span>`;
    else if (r?.status === 'yes') v = `<b class="ok">найден по номеру</b>${r.phone ? ` <span class="muted mono">+${esc(r.phone)}</span>` : ''}${r.name ? ` <span class="muted">· ${esc(r.name)}</span>` : ''}`;
    else if (r?.status === 'no') v = `<span class="muted">по номеру нет${r.note ? ` (${esc(r.note)})` : ''}</span>`;
    else if (r?.status === 'login' || (!logged[k] && !r)) v = `<span class="muted">нужен вход в ${NAMES[k]} в настройках</span>`;
    else if (r?.status === 'unknown') v = `<span class="warn">не понял ответ ${NAMES[k]}</span>`;
    else if (r?.status === 'error') v = `<span class="warn" title="${esc(r.error || '')}">ошибка проверки</span>`;
    else v = `<span class="muted">ещё не проверен</span>`;
    return `<li><i class="dot" style="background:var(--${k})"></i><span>${NAMES[k]}</span><span class="v">${v}</span></li>`;
  };
  const busy = checking.has(l.id) || ost?.check?.current?.id === l.id;
  const when = l.msgr?.at ? new Date(l.msgr.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="sect msgr"><div class="sect-h"><h3>Мессенджеры по номеру</h3><span class="grow"></span>
<button class="btn sm" data-act="msgr-check" ${busy || !anyLogged ? 'disabled' : ''} title="${anyLogged ? 'Проверить номер в WhatsApp, Telegram, MAX и VK' : 'Сначала войдите в мессенджеры в настройках'}">${icon(busy ? 'refresh' : 'search', 14)}${busy ? 'Проверяю…' : when ? 'Проверить ещё раз' : 'Проверить по номеру'}</button></div>
<ul class="chlist">${['wa', 'tg', 'max', 'vk'].map(row).join('')}</ul>
<p class="muted small">${when ? `Проверено ${when}. ` : ''}${anyLogged ? 'Новые карточки с телефоном проверяются сами, по одной, с паузами.' : 'Чтобы программа искала мессенджеры по номеру, войдите в них один раз: Настройки → «Мессенджеры и автоотправка».'}</p></div>`;
}

/** Почему программа не отправила сообщение этому заведению (lib/send-check.js) */
export function sendCheckNote(l) {
  const c = l.sendCheck;
  if (!c?.why || (l.touches?.at(-1)?.at || 0) > c.at) return ''; // после этого уже написали
  const when = new Date(c.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `<p class="warn small send-check"><b>Программа не отправила сообщение (${when}).</b> ${esc(c.why)}.</p>`;
}
async function showHeld() {
  const { show, close } = await import('./modals.js');
  const list = ost?.send?.held || [];
  show(`<h2>Не отправил: ${list.length}</h2><p class="sec m-text">Проверка перед отправкой не прошла, этим заведениям ничего не ушло. Поправьте карточку и запустите рассылку для них снова.</p>
<div class="m-body">${list.map((x) => `<div class="m-text"><button class="btn sm ghost" data-held="${esc(x.id)}">${esc(x.name || 'Без названия')}</button><p class="small muted">${esc(x.why)}</p></div>`).join('')}</div>
<div class="row m-actions"><button class="btn" data-close>Закрыть</button></div>`, (r) => r.querySelectorAll('[data-held]').forEach((b) => b.addEventListener('click', async () => {
    close();
    (await import('./drawer.js')).openDrawer(b.dataset.held, 'msg');
  })));
}

/** Кнопка «Отправить автоматически» для вкладки «Сообщение» */
export function autoSendButton(l) {
  const logged = ost?.settings?.logged || {};
  const c = l.contacts || {};
  const can = (logged.tg && tgPerson(l)) || (logged.wa && c.whatsapp) || (logged.vk && /vk\.(com|ru)\//.test(c.vk || '')) || (logged.max && (/^\+?\d{10,13}$/.test(c.max || '') || l.msgr?.res?.max?.status === 'yes'));
  if (!can) return '';
  return `<button class="btn" data-act="auto-send-one" title="Программа сама откроет мессенджер в своём браузере и отправит этот текст">${icon('send', 16)}Отправить автоматически</button>`;
}

/** Обработчик кнопок блока в карточке. Возвращает true, если кнопка наша. */
export async function drawerAction(act, l, { text } = {}) {
  if (act === 'unsure-no') {
    try {
      apply(await api('/api/outreach/unsure', { body: { id: l.id } }));
      toast('Записал: не дошло. Можно написать снова');
    } catch (e) {
      toast(e.message, 'err');
    }
    return true;
  }
  if (act === 'msgr-check') {
    checking.add(l.id);
    upsert({ ...l });
    try {
      const r = await api('/api/outreach/check', { body: { ids: [l.id], wait: true, force: true } });
      apply(r);
      const found = Object.entries(r.lead?.msgr?.res || {}).filter(([, v]) => v.status === 'yes').map(([k]) => NAMES[k]);
      toast(found.length ? `Нашёл по номеру: ${found.join(', ')}` : 'По номеру ничего нового не нашлось');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      checking.delete(l.id);
      const cur = state.leads.get(l.id);
      if (cur) upsert({ ...cur });
    }
    return true;
  }
  if (act === 'auto-send-one') {
    const { confirmModal } = await import('./modals.js');
    const ok = await confirmModal({ title: `Отправить «${l.name}» автоматически?`, text: 'Программа откроет мессенджер в своём браузере и отправит текст из поля выше, как есть. Касание отметится само.', ok: 'Отправить', danger: false });
    if (!ok) return true;
    toast('Проверяю и отправляю…');
    const send = (skipCheck) => api('/api/outreach/send/one', { body: { id: l.id, text: text || '', skipCheck } });
    try {
      const r = await send(false).catch(async (e) => {
        if (!e.data?.check) throw e;
        if (e.data.lead) upsert(e.data.lead);
        const go = await confirmModal({ title: 'Сообщение не отправлено', text: `${e.message}. Лучше поправить текст или карточку.`, ok: 'Отправить всё равно', danger: true });
        return go ? send(true) : null;
      });
      if (!r) return true;
      apply(r);
      toast(`Отправлено в ${NAMES[r.ch]}`);
    } catch (e) {
      toast(e.message, 'err');
    }
    return true;
  }
  return false;
}

// ───────── массовые действия ─────────
export async function bulkCheck(ids) {
  await refreshOutreach();
  if (!Object.values(ost?.settings?.logged || {}).some(Boolean)) return toast('Сначала войдите в мессенджеры: Настройки → «Мессенджеры и автоотправка»', 'err');
  const withPhone = ids.filter((id) => state.leads.get(id)?.contacts?.phones?.length);
  if (!withPhone.length) return toast('У выбранных нет телефонов', 'err');
  const r = await api('/api/outreach/check', { body: { ids: withPhone } });
  apply(r);
  toast(`В очереди на проверку: ${r.added}. Идёт фоном, по одной карточке`);
}

const dur = (sec) => (sec < 120 ? `${sec} с` : `${+(sec / 60).toFixed(1)} мин`);

// Авторассылка: по выбранным — демо тем, у кого нет, проверка номеров, отправка с запасными мессенджерами
const runOpts = { demo: true, check: true, again: false, test: true, promo: false, trial: true };
const testText = (k, r) => `${NAMES[k]}: ${{ ok: r.note || 'работает', login: 'слетел вход, войдите заново в настройках', broken: `не прошёл проверку (${r.note || 'непонятная страница'})`, limit: 'мессенджер говорит, что лимит на сегодня кончился' }[r.status] || r.status}`;
/** Проверить мессенджеры и дождаться итога. onStep(html) — что показать, alive() — ждём ли ещё. → список проблем */
async function runTest(body, onStep, alive = () => true) {
  apply(await api('/api/outreach/test', { body }));
  while (ost.test.running && alive()) {
    onStep(`Проверяю ${NAMES[ost.test.current] || 'мессенджеры'}…`);
    await new Promise((r) => setTimeout(r, 1000));
    await refreshOutreach();
  }
  return Object.entries(ost.test.results);
}
// Что будет при «По очереди»: сколько заведений получит каждый текст и кто в сравнение не попадёт
function rotateHint(p) {
  if (!p.go.length || runOpts.variant === 'followup') return '';
  if (runOpts.variant !== ROTATE) return '<p class="hint"><button type="button" class="btn sm" data-rotate>Слать разные тексты по очереди</button> Программа сравнит, на какой отвечают чаще.</p>';
  const n = {};
  for (const x of p.go) if (x.variant) n[x.variant] = (n[x.variant] || 0) + 1;
  const rest = p.go.filter((x) => !x.variant && !x.followup).length;
  const parts = Object.entries(n).map(([k, v]) => `${VARIANT_LABEL[k]} ${v}`).join(', ');
  return `<p class="hint">${parts ? `Тексты разойдутся поровну между похожими заведениями: ${esc(parts)}. Итог в «Статистике», уверенно сравнивать можно от ${ENOUGH} отправок на каждый текст.` : 'Сравнивать пока не на ком.'}${rest ? ` Ещё ${rest} получат текст по карточке и в сравнение не войдут: у них нет демо-сайта или видимой проблемы, подойдёт не каждый текст.` : ''}</p>`;
}
export async function bulkSend(ids) {
  await refreshOutreach();
  const saved=ost?.settings?.variant || '';
  runOpts.variant=saved==='followup' || saved===ROTATE || variantsFor(state.settings || {}).some(x=>x.id===saved) ? saved : '';
  runOpts.promo = !!ost?.settings?.promo;
  runOpts.trial = ost?.settings?.trial !== false;
  const { show, close } = await import('./modals.js');
  let revision=0, tested = false, warn = [];
  const draw = async (r) => {
    const rev=++revision;
    const p = await api('/api/outreach/send/plan', { body: { ids, opts: runOpts } });
    if (rev!==revision) return;
    const groups = {};
    for (const s of p.skip) (groups[s.why] ||= []).push(s.name);
    const byCh = {};
    for (const g of p.go) byCh[g.chName] = (byCh[g.chName] || 0) + 1;
    const today = Math.min(p.go.length, p.leftToday);
    const caps = p.order.filter((k) => p.logged[k]).map((k) => `${NAMES[k]} ${p.chLeft[k]}`).join(' → ');
    $('.m-body', r).innerHTML = `
${warn.length ? `<div class="m-text warn" role="alert"><b>Проверка нашла проблему, рассылка не запущена.</b><ul class="small">${warn.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="small">Ниже план уже без этих мессенджеров. Можно запустить так или сначала исправить.</p></div>` : ''}
<div class="field m-text"><label for="queue-variant">Текст сообщения</label><select class="sel" id="queue-variant">${draftOptions(runOpts.variant)}</select>
${rotateHint(p)}<p class="hint">Тем, кому пора напомнить, останется напоминание. Предпросмотр ничего не отправляет.</p></div>
${p.go.length ? '<details class="m-text" id="queue-preview"><summary>Предпросмотр шаблона для первой карточки</summary><p class="small" style="white-space:pre-wrap;overflow-wrap:anywhere" data-preview></p></details>' : ''}
<label class="tog m-text"><input type="checkbox" data-ro="demo" ${runOpts.demo ? 'checked' : ''}><span class="sw"></span>Сделать демо-сайт тем, у кого его нет${p.needDemo ? ` (${p.needDemo})` : ''}: стиль подберётся под заведение сам${p.ai ? ', тексты напишет нейросеть' : ''}${p.vercel ? ', сайт сразу выложу на Vercel' : ''}</label>
${p.canPromo ? `<label class="tog m-text"><input type="checkbox" data-ro="promo" ${runOpts.promo ? 'checked' : ''}><span class="sw"></span>Вслед за первым сообщением отправлять личный ролик: разбор карточки и демо-сайта этого заведения, около 40 секунд</label>
${runOpts.promo && p.go.length ? `<p class="small m-text">${p.promo ? `Ролик получат ${p.promo} из ${p.go.length}.${p.needPromo ? ` Снять нужно ${p.needPromo}, по 2–3 минуты на каждый: сниму сам, пока идут паузы. Ролик не снимется или не уйдёт, сообщение всё равно отправится.` : ' Все уже сняты.'}` : 'Ролик никому не уйдёт: он нужен только к первому сообщению и только с демо-сайтом.'}${p.promo && p.noPromo ? ` Без демо-сайта ролика не будет: ${p.noPromo}.` : ''}</p>` : ''}` : ''}
<label class="tog m-text"><input type="checkbox" data-ro="check" ${runOpts.check ? 'checked' : ''}><span class="sw"></span>Найти мессенджеры по номеру, если ещё не искали</label>
<label class="tog m-text"><input type="checkbox" data-ro="trial" ${runOpts.trial ? 'checked' : ''}><span class="sw"></span>Сначала показать первое сообщение мне: пришлю в Telegram-бот и сюда, заведениям начну писать после «Всё ок»</label>
<label class="tog m-text"><input type="checkbox" data-ro="test" ${runOpts.test ? 'checked' : ''}><span class="sw"></span>Сначала проверить мессенджеры: вход, кнопки и тестовое сообщение самому себе (в «Избранное», раз в день)</label>
${p.againCount || p.again ? `<label class="tog m-text"><input type="checkbox" data-ro="again" ${runOpts.again ? 'checked' : ''}><span class="sw"></span>Написать и тем, кому уже писали («Отправлено»${p.againCount ? `, ${p.againCount}` : ''}): уйдёт напоминание, а если касаний не было, первое сообщение. «Ответили», «Сделка» и «Отказ» не трогаю</label>` : ''}
${p.go.length ? `<p class="sec m-text">Напишу ${p.go.length} ${plural(p.go.length, 'заведению', 'заведениям', 'заведениям')}: ${Object.entries(byCh).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}. Сегодня успею до ${today} (всего ${p.daily} в день), остальным завтра.</p>
<p class="small m-text">Осталось на сегодня по мессенджерам: ${esc(caps || 'нет входа ни в один')}. Кончится лимит в одном (свой или мессенджер скажет «слишком много») — пишу в следующий по порядку, если он есть у заведения.</p>
${Object.entries(p.guard || {}).map(([k, g]) => `<p class="small m-text warn">${esc(healthWhy(NAMES[k], g))}</p>`).join('')}
${!p.prioLogged ? `<p class="small m-text warn">Приоритетный мессенджер ${NAMES[p.prioWanted]} не подключён (нет отметки входа), поэтому пишу в следующий. Войдите в ${NAMES[p.prioWanted]}: Настройки → «Мессенджеры и автоотправка».</p>` : ''}
${p.go.length && p.prioHit < p.go.length ? `<p class="small m-text">Приоритет ${NAMES[p.prio]}: туда уйдёт ${p.prioHit} из ${p.go.length}.${p.prioCheck ? ` Ещё у ${p.prioCheck} ${NAMES[p.prio]} по номеру не искали: перед отправкой поищу, найдётся — напишу туда.` : ''} У остальных ${NAMES[p.prio]} не найден, им пишу в запасной.</p>` : ''}
<p class="muted small m-text">Пауза между сообщениями ${dur(p.gapMin)}–${dur(p.gapMax)}, ${p.breakEvery ? `каждые ${p.breakEvery} сообщ. перерыв ${mins(p.breakMin, p.breakMax)}` : 'без длинных перерывов'}, только с ${p.from}:00 до ${p.to}:00. Кто ответил, отмечу сам («Ответили» или «Отказали») и сообщу.</p>` : '<p class="sec m-text">Писать некому.</p>'}
${p.go.length ? `<p class="muted small m-text">${esc(timesText(p.go.map((g) => state.leads.get(g.id)).filter(Boolean), bestTimes([...state.leads.values()])))}</p>` : ''}
${p.skip.length ? `<details class="m-text"><summary>Пропущу ${p.skip.length}</summary><ul class="small">${Object.entries(groups).map(([why, names]) => `<li><b>${esc(why)}</b>: ${esc(names.slice(0, 6).join(', '))}${names.length > 6 ? ` и ещё ${names.length - 6}` : ''}</li>`).join('')}</ul></details>` : ''}
<p class="muted small m-text">Холодные рассылки мессенджеры замечают: при жалобах на спам номер могут ограничить. Держите лимиты небольшими. Остановить можно в любой момент.</p>
<div class="row m-actions"><button class="btn" data-close>Отмена</button>${p.go.length ? `<button class="btn pri" id="m-ok">${icon('send', 16)}Запустить</button>` : ''}</div>`;
    r.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { if (ost?.test?.running) api('/api/outreach/test/cancel', { body: {} }).catch(() => {}); close(); }));
    $('#m-ok', r)?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        askNotify();
        if (runOpts.test && !tested) {
          const res = await runTest({ ids: p.go.map((x) => x.id) }, (t) => { btn.textContent = t; }, () => btn.isConnected);
          if (!btn.isConnected) return; // окно закрыли: не запускаем
          tested = true;
          warn = res.filter(([, x]) => x.status !== 'ok').map(([k, x]) => testText(k, x));
          // есть проблема: не запускаем молча, показываем пересчитанный план
          if (warn.length) return await draw(r);
        }
        const res = await api('/api/outreach/send/start', { body: { ids: p.go.map((x) => x.id), confirm: true, opts: runOpts } });
        close();
        trialHere = !!res.send.opts.trial;
        apply(res);
        toast(trialHere ? 'Готовлю первое сообщение, покажу его вам' : `Авторассылка запущена: ${res.added}`);
      } catch (e) {
        toast(e.message, 'err');
        if (btn.isConnected) draw(r).catch(() => {});
      }
    });
    $('[data-rotate]',r)?.addEventListener('click',()=>{runOpts.variant=ROTATE; draw(r).catch(err=>toast(err.message,'err'));});
    $('#queue-variant',r)?.addEventListener('change',e=>{runOpts.variant=e.target.value; draw(r).catch(err=>toast(err.message,'err'));});
    const details=$('#queue-preview',r);
    details?.addEventListener('toggle',async()=>{
      if (!details.open || details.dataset.loading==='1') return;
      details.dataset.loading='1';
      const box=$('[data-preview]',details); box.textContent='Готовлю предпросмотр…';
      try {const id=encodeURIComponent(p.go[0].id); const v=await api('/api/leads/'+id+'/queue-draft-preview?variant='+encodeURIComponent(runOpts.variant===ROTATE ? p.go[0].variant || '' : runOpts.variant)); if(box.isConnected) box.textContent=(VARIANT_LABEL[v.variant] || '')+' · '+p.go[0].name+'\n\n'+v.text; } catch(e){box.textContent=e.message;delete details.dataset.loading;}
    });
    r.querySelectorAll('[data-ro]').forEach((x) => x.addEventListener('change', () => { runOpts[x.dataset.ro] = x.checked; if (['promo', 'trial'].includes(x.dataset.ro)) api('/api/outreach/settings', { method: 'PUT', body: { [x.dataset.ro]: x.checked } }).then(apply).catch((e) => toast(e.message, 'err')); draw(r).catch((e) => toast(e.message, 'err')); }));
  };
  show(`<h2>Авторассылка</h2><div class="m-body"><p class="muted m-text">Считаю…</p></div>`, (r) => { draw(r).catch((e) => toast(e.message, 'err')); });
}

// ───────── плашка прогресса ─────────
function paintBar() {
  let bar = $('#outreach-bar');
  const s = ost?.send;
  const ch = ost?.check;
  const show = s && (s.running || (s.held?.length && heldSeen !== s.endedAt) || s.pausedReason || s.manuallyPaused || s.journalError);
  if (!show) {
    bar?.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'outreach-bar';
    bar.className = 'outreach-bar';
    document.body.append(bar);
    bar.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-oa]');
      if (!b) return;
      try {
        if (b.dataset.oa === 'pause' || b.dataset.oa === 'resume') {
          b.disabled=true;
          try { apply(await api('/api/outreach/send/'+b.dataset.oa,{body:{confirm:true}})); }
          finally { b.disabled=false; }
        }
        if (b.dataset.oa === 'stop') {
          stopping = true;
          b.disabled = true;
          b.textContent = 'Останавливаю…';
          try { apply(await api('/api/outreach/send/stop', { body: {} })); }
          finally { stopping = false; }
          if (ost.send.stopping) setTimeout(refreshOutreach, 1000);
          paintBar();
        }
        if (b.dataset.oa === 'held') await showHeld();
        if (b.dataset.oa === 'trial') await showTrial();
        if (b.dataset.oa === 'show') await api('/api/outreach/show', { body: { on: true } });
        if (b.dataset.oa === 'hide') heldSeen = ost.send.endedAt;
        if (b.dataset.oa === 'hide') apply(await api('/api/outreach/send/stop', { body: {} }));
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  }
  const left = s.nextAt ? Math.max(0, Math.round((s.nextAt - Date.now()) / 1000)) : 0;
  const step = s.step ? esc(s.step) + (left ? ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '') : '';
  const w = ost.watch || {};
  const extra = [s.demos ? `демо ${s.demos}` : '', w.found ? `ответили ${w.found}` : '', s.later ? `на завтра ${s.later}` : '', s.errors?.length ? `ошибок ${s.errors.length}` : ''].filter(Boolean).join(' · ');
  bar.innerHTML = `${icon('send', 16)}<div class="grow"><b>Авторассылка: ${s.sent} из ${s.total}</b><div class="muted small">${s.stopping ? 'Последнее сообщение уже уходит, дождусь его и остановлюсь' : s.journalError ? esc(s.journalError) : s.manuallyPaused ? (s.brake ? esc(s.brake.why)+'. Посмотрите ответы и текст. ' : '')+(s.inFlight ? 'Пауза после текущей карточки' : 'На паузе. Осталось: '+s.left)+(s.uncertain ? ' · Прерванную карточку проверьте вручную; повторно не поставлена.' : '') : s.trial ? `Жду вашей проверки: сообщение для «${esc(s.trial.name)}»` : s.pausedReason ? esc(s.pausedReason) : step || (s.running ? 'Работаю' : 'Закончил')}${extra ? ` · ${extra}` : ''}${ch?.running ? '' : ''}</div></div>
${s.trial && !s.stopping ? `<button class="btn sm pri" data-oa="trial">Проверить сообщение</button>` : ''}
${(s.running || s.manuallyPaused) && !s.stopping ? `<button class="btn sm" data-oa="${s.manuallyPaused ? 'resume' : 'pause'}">${s.manuallyPaused ? 'Возобновить' : 'Пауза'}</button>` : ''}
${s.held?.length ? `<button class="btn sm ghost" data-oa="held" title="Кому и почему не отправил">${icon('info', 14)}Не отправил: ${s.held.length}</button>` : ''}
<button class="btn sm ghost" data-oa="show" title="Показать окно браузера, в котором идёт отправка">${icon('monitor', 14)}Окно</button>
<button class="btn sm danger" data-oa="${s.running || s.manuallyPaused ? 'stop' : 'hide'}" ${s.stopping || stopping ? 'disabled' : ''}>${s.stopping || stopping ? 'Останавливаю…' : s.journalError ? 'Сбросить паузу' : s.running || s.manuallyPaused ? 'Остановить' : 'Закрыть'}</button>`;
}

// ───────── настройки ─────────
let box = null;
let dirty = false, saveT = null;
export function outreachCardHtml() {
  return '<section class="set-card" id="outreach-card"><h2>Мессенджеры и автоотправка</h2><p class="muted small">Загружаю…</p></section>';
}
export async function mountOutreachCard(root) {
  box = $('#outreach-card', root);
  if (!box) return;
  box.addEventListener('click', onCardClick);
  // поля сохраняются сами при изменении: раньше выбор (например, приоритет MAX) пропадал,
  // если до «Сохранить» успевало прийти обновление с сервера и карточка перерисовывалась
  box.addEventListener('change', (e) => {
    if (!e.target.closest('select, input.inp')) return;
    dirty = true;
    clearTimeout(saveT);
    saveT = setTimeout(() => saveCard().catch((err) => toast(err.message, 'err')), 400);
  });
  onOutreach(() => box?.isConnected && !dirty && !box.contains(document.activeElement) && renderCard());
  await refreshOutreach();
  renderCard();
}
function renderCard() {
  if (!box || !ost) return;
  const c = ost.settings;
  const lg = ost.login || {};
  const svc = (k) => {
    const on = !!c.logged[k];
    const busy = lg.running && lg.key === k;
    return `<div class="msgr-svc"><i class="dot" style="background:var(--${k})"></i><b>${NAMES[k]}</b><span class="res ${on ? 'ok' : ''}">${busy ? 'Жду вход в окне браузера…' : on ? (c.broken?.[k] ? `<span class="warn" title="${esc(c.broken[k].why || '')}">не прошёл проверку</span>` : 'вход выполнен') : 'не подключён'}</span><span class="grow"></span>
${busy ? `<button class="btn sm pri" data-oc="login-done" title="Нажмите, если уже вошли, а программа этого не заметила">Я вошёл</button><button class="btn sm ghost" data-oc="show-win" data-k="${k}" title="Вывести окно браузера на экран">Показать окно</button><button class="btn sm ghost" data-oc="login-cancel">Отмена</button>` : `<button class="btn sm" data-oc="login" data-k="${k}" ${lg.running ? 'disabled' : ''}>${on ? 'Войти заново' : 'Войти'}</button>`}${on ? `<button class="btn sm ghost" data-oc="logout" data-k="${k}" title="Забыть вход в программе">Отключить</button>` : ''}</div>`;
  };
  const order = c.order.map((k) => NAMES[k]).join(' → ');
  box.innerHTML = `<h2>Мессенджеры и автоотправка</h2>
<p class="hint">Программа заходит в веб-версии мессенджеров в своём браузере. Войдите в каждый один раз: откроется окно с QR-кодом, отсканируйте его телефоном (как «Связанные устройства»). Приложения на компьютере для этого не нужны и продолжат работать.</p>
${['tg', 'max', 'wa', 'vk'].map(svc).join('')}
${healthHtml(ost)}
<p class="hint"><button class="btn sm" data-oc="test" ${ost.test?.running ? 'disabled' : ''}>${ost.test?.running ? 'Проверяю…' : 'Проверить рассылку'}</button> Проверю вход и кнопки и отправлю тестовое сообщение самому себе. Заведениям ничего не уйдёт.${Object.entries(ost.test?.results || {}).map(([k, x]) => `<br><span class="${x.status === 'ok' ? 'ok' : 'warn'}">${esc(testText(k, x))}</span>`).join('')}</p>
${lg.message && !lg.running ? `<p class="small ${lg.ok ? 'ok' : 'muted'}">${esc(lg.message)}</p>` : lg.running ? `<p class="small">${esc(lg.message || '')}</p>` : ''}
<label class="tog"><input type="checkbox" data-oc-set="autoCheck" ${c.autoCheck ? 'checked' : ''}><span class="sw"></span>Искать мессенджеры по номеру сразу во время поиска заведений и у новых карточек (фоном, по одной, до ${c.checkDaily} номеров в день)</label>
<p class="hint">VK по номеру человека не ищет никто: программа ищет сообщество заведения с этим номером. MAX ищет номер в поиске веб-версии.</p>
<h3 class="small">Автоотправка</h3>
<div class="field"><label for="oa-variant">Текст сообщения по умолчанию</label><select class="sel" id="oa-variant">${draftOptions(c.variant || '')}</select><p class="hint">Перед запуском можно выбрать другой шаблон и посмотреть пример.</p></div>
<div class="row2"><div class="field"><label for="oa-daily">Сообщений в день, не больше</label><input class="inp mono" id="oa-daily" type="number" min="1" max="50" value="${c.daily}"></div>
<div class="field"><label for="oa-prio">Приоритетный мессенджер</label><select class="sel" id="oa-prio">${['max', 'tg', 'wa', 'vk'].map((k) => `<option value="${k}" ${c.order[0] === k ? 'selected' : ''}>${NAMES[k]}</option>`).join('')}</select></div></div>
<div class="field"><label>Новых сообщений в день в каждый мессенджер: кончился лимит, пишу в следующий</label><div class="row2">${['max', 'tg', 'wa', 'vk'].map((k) => `<div class="field"><label for="oa-pd-${k}" class="small">${NAMES[k]}${c.limited?.[k] ? ' · <span class="warn">сегодня лимит</span>' : ''} · ушло ${c.chLog?.[k] || 0}</label><input class="inp mono" id="oa-pd-${k}" type="number" min="0" max="50" value="${c.perDay?.[k] ?? 0}"></div>`).join('')}</div></div>
${Object.keys(c.limited || {}).length ? `<p class="hint">Сегодня мессенджер сам сказал про лимит: ${Object.keys(c.limited).map((k) => NAMES[k]).join(', ')}. Завтра отметка снимется. <button class="btn sm ghost" data-oc="reset-limits">Снять сейчас</button></p>` : ''}
<div class="row2"><div class="field"><label for="oa-from">Писать с, часов</label><input class="inp mono" id="oa-from" type="number" min="0" max="23" value="${c.from}"></div><div class="field"><label for="oa-to">до, часов</label><input class="inp mono" id="oa-to" type="number" min="1" max="24" value="${c.to}"></div></div>
<label class="tog"><input type="checkbox" data-oc-set="watch" ${c.watch ? 'checked' : ''}><span class="sw"></span>Следить за ответами: открывать переписки с теми, кому писали, и отмечать «Ответили» или «Отказали» (с уведомлением)</label>
<p class="hint">При каждом запуске программы проверяю всех, кто ещё не ответил. Дальше каждую переписку смотрю не чаще раза в ${c.watchEvery} мин, ${c.watchDays} ${plural(c.watchDays, 'день', 'дня', 'дней')} после последнего сообщения. ${ost.watch?.lastRun ? `Последняя проверка ${new Date(ost.watch.lastRun).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}, ждут ответа ${ost.watch.waiting}.` : ''} <button class="btn sm ghost" data-oc="watch-now" ${ost.watch?.running ? 'disabled' : ''}>${ost.watch?.running ? 'Проверяю…' : 'Проверить ответы сейчас'}</button></p>
<label class="tog"><input type="checkbox" data-oc-set="trial" ${c.trial ? 'checked' : ''}><span class="sw"></span>Первое сообщение рассылки сначала показывать мне: в Telegram-боте и в окне программы. Заведениям пишу после «Всё ок»</label>
<div class="field"><label for="oa-brake">Ставить рассылку на паузу после отказов подряд</label><input class="inp mono" id="oa-brake" type="number" min="0" max="20" value="${c.brakeAfter}"><p class="hint">Жалоба на спам или грубость считается за два отказа. Любой другой ответ начинает счёт заново. 0 выключает.${c.watch ? '' : ' <span class="warn">Сейчас не сработает: включите «Следить за ответами».</span>'}</p></div>
<p class="hint">Сегодня отправлено ${c.sentLog.n} из ${c.daily}, проверено номеров ${c.checkLog.n} из ${c.checkDaily}${ost?.check?.waiting ? `, ждут проверки: ${ost.check.waiting}` : ''}. Порядок: ${esc(order)}${c.mode === 'all' ? ', во все сразу' : ''}. Запуск: выделите заведения в списке и нажмите «Авторассылка». Что-то пошло не так: снимки экрана лежат в папке data\\msgr-debug.</p>
${rareBlock('outreach', 'куда писать, паузы, перерывы, папки', `<div class="field"><label for="oa-mode">Куда писать</label><select class="sel" id="oa-mode"><option value="one" ${c.mode !== 'all' ? 'selected' : ''}>В один: приоритетный, а если его нет или там кончился лимит, следующий (советую)</option><option value="all" ${c.mode === 'all' ? 'selected' : ''}>Во все мессенджеры, которые есть у заведения</option></select></div>
<p class="hint">Советую писать в один: одно и то же сообщение сразу в три мессенджера выглядит как рассылка, на него чаще жалуются, и номер быстрее блокируют. В режиме «во все» между мессенджерами пауза 20–60 секунд, а в дневной лимит заведение засчитывается один раз.</p>
<div class="row2"><div class="field"><label for="oa-gmin">Пауза от, секунд</label><input class="inp mono" id="oa-gmin" type="number" min="10" step="5" value="${c.gapMin}"></div><div class="field"><label for="oa-gmax">до, секунд</label><input class="inp mono" id="oa-gmax" type="number" min="10" step="5" value="${c.gapMax}"></div></div>
<p class="hint">Сейчас ${dur(c.gapMin)}–${dur(c.gapMax)}, не меньше 10 секунд. Чем короче пауза, тем быстрее мессенджер решит, что это спам: для MAX и WhatsApp советую от 60 секунд.</p>
<div class="row2"><div class="field"><label for="oa-bevery">Перерыв после стольких сообщений</label><input class="inp mono" id="oa-bevery" type="number" min="0" max="100" value="${c.breakEvery}"></div><div class="field"><label for="oa-bmin">Перерыв от, минут</label><input class="inp mono" id="oa-bmin" type="number" min="0" max="240" value="${c.breakMin}"></div><div class="field"><label for="oa-bmax">до, минут</label><input class="inp mono" id="oa-bmax" type="number" min="0" max="240" value="${c.breakMax}"></div></div>
<p class="hint">${c.breakEvery ? `Сейчас каждые ${c.breakEvery} сообщ. перерыв ${mins(c.breakMin, c.breakMax)}, он добавляется к обычной паузе.` : 'Сейчас без длинных перерывов, только обычная пауза.'} 0 сообщений выключает перерыв. С перерывами рассылка меньше похожа на спам.</p>
<label class="tog"><input type="checkbox" data-oc-set="show" ${c.show ? 'checked' : ''}><span class="sw"></span>Показывать окно браузера во время отправки</label>
${ost.canPromo ? `<label class="tog"><input type="checkbox" data-oc-set="promo" ${c.promo ? 'checked' : ''}><span class="sw"></span>Вслед за первым сообщением отправлять личный ролик заведения (сниму сам, 2–3 минуты на каждый). Переключается и в окне запуска</label>` : ''}
<label class="tog"><input type="checkbox" data-oc-set="tgFolder" ${c.tgFolder ? 'checked' : ''}><span class="sw"></span>В Telegram складывать всех, кому написала программа, в папку «Лиды» слева, рядом с другими папками (создам сама)</label>
<label class="tog"><input type="checkbox" data-oc-set="maxFolder" ${c.maxFolder ? 'checked' : ''}><span class="sw"></span>В MAX складывать всех, кому написала программа, в папку «Лиды» (создам сама)</label>`)}
<div><button class="btn" data-oc="save">Сохранить</button></div>`;
}
async function onCardClick(e) {
  const b = e.target.closest('[data-oc],[data-oc-set]');
  if (!b) return;
  try {
    if (b.dataset.ocSet) {
      apply(await api('/api/outreach/settings', { method: 'PUT', body: { [b.dataset.ocSet]: b.checked } }));
      return toast('Сохранено');
    }
    const a = b.dataset.oc, k = b.dataset.k;
    if (a === 'login') {
      apply(await api('/api/outreach/login', { body: { service: k } }));
      toast(`Окно ${NAMES[k]} открыто: войдите по QR-коду`);
      renderCard();
    }
    if (a === 'show-win') { await api('/api/outreach/show', { body: { on: true, service: k } }); return; }
    if (a === 'login-done' || a === 'login-cancel') { apply(await api('/api/outreach/' + a, { body: {} })); setTimeout(refreshOutreach, 800); return; }
    if (a === 'logout') apply(await api('/api/outreach/logout', { body: { service: k } }));
    if (a === 'reset-guard') { apply(await api('/api/outreach/settings', { method: 'PUT', body: { resetGuard: k } })); renderCard(); }
    if (a === 'calm') { apply(await api('/api/outreach/settings', { method: 'PUT', body: { calm: true } })); renderCard(); toast('Поставил бережные лимиты и паузы'); }
    if (a === 'reset-limits') { apply(await api('/api/outreach/settings', { method: 'PUT', body: { resetLimits: true } })); renderCard(); }
    if (a === 'test') {
      b.disabled = true;
      const res = await runTest({ force: true }, (t) => { b.textContent = t; });
      const bad = res.filter(([, x]) => x.status !== 'ok').length;
      toast(bad ? `Проблем: ${bad}, подробности под кнопкой` : 'Мессенджеры работают', bad ? 'err' : undefined);
      renderCard();
    }
    if (a === 'watch-now') { apply(await api('/api/outreach/watch', { body: {} })); toast('Смотрю переписки, ответы появятся сами'); setTimeout(refreshOutreach, 1500); }
    if (a === 'save') { clearTimeout(saveT); await saveCard(); }
  } catch (err) {
    toast(err.message, 'err');
  }
}

async function saveCard() {
  const v = (id) => $(id, box).value;
  const c0 = ost.settings;
  const prio = v('#oa-prio');
  try {
    apply(await api('/api/outreach/settings', { method: 'PUT', body: { variant:v('#oa-variant'), daily: +v('#oa-daily'), perDay: Object.fromEntries(['max', 'tg', 'wa', 'vk'].map((k) => [k, +v('#oa-pd-' + k)])), order: [prio, ...c0.order.filter((k) => k !== prio)], mode: v('#oa-mode'), brakeAfter: +v('#oa-brake'), gapMin: Math.round(+v('#oa-gmin')), gapMax: Math.round(+v('#oa-gmax')), breakEvery: +v('#oa-bevery'), breakMin: +v('#oa-bmin'), breakMax: +v('#oa-bmax'), from: +v('#oa-from'), to: +v('#oa-to') } }));
  } finally {
    dirty = false;
  }
  if (!box.contains(document.activeElement) || document.activeElement?.dataset?.oc === 'save') renderCard();
  toast('Сохранено');
}

export function initOutreach() {
  refreshOutreach();
}
export { KEY_OF };
