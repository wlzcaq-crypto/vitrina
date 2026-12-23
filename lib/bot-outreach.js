// Авторассылка из Telegram-бота: ход, пауза, остановка, новый запуск и основные лимиты.
// Всё идёт через тот же /api/outreach, что и в окне программы, поэтому защита аккаунтов, рабочие часы
// и дневные лимиты действуют и здесь. Работает, только пока Витрина открыта на компьютере.
//
// D: local(path, opts) запрос к программе, show(msgId, text, kb), leads(filter) карточки.
import { randomInt } from 'node:crypto';

const NAMES = { tg: 'Telegram', max: 'MAX', wa: 'WhatsApp', vk: 'ВКонтакте' };
const CH = Object.keys(NAMES);
const WHO = { new: '🆕 Новые', due: '🔁 Пора напомнить', pinned: '📌 Закреплённые', found: '🔍 Последний поиск' };
const COUNTS = [5, 10, 20, 40, 100];
const FRESH = 10 * 60e3; // план старше десяти минут не запускаем: база могла измениться

const B = (text, data) => ({ text, callback_data: data });
const HOME = [B('🏠 Меню', 'm')];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
const on = (v) => (v ? '✅' : '▫️');
const time = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function botOutreach(D) {
  const draft = { who: 'new', n: 10, demo: true, check: true };
  let ready = null; // показанный план: { key, ids, opts, at }

  const get = () => D.local('/api/outreach');
  const post = (path, body = {}) => D.local('/api/outreach/' + path, { method: 'POST', body });
  const put = (body) => D.local('/api/outreach/settings', { method: 'PUT', body });

  function channels(st) {
    const c = st.settings;
    return c.order.map((k) => {
      const g = st.guard?.[k];
      const note = !c.logged[k] ? 'нет входа' : c.broken?.[k] ? 'не прошёл проверку' : g?.hold ? '⛔️ похоже на блокировку, не пишу' : g?.level === 'pause' ? 'пауза, берегу аккаунт' : c.limited?.[k] ? 'лимит на сегодня' : `${c.chLog?.[k] || 0} из ${c.perDay[k]}${g?.level === 'slow' ? ', осторожно' : ''}`;
      return `${c.logged[k] ? '•' : '▫️'} ${NAMES[k]}: ${note}`;
    });
  }

  function mainScreen(st) {
    const s = st.send, c = st.settings;
    const active = s.running || s.manuallyPaused;
    const lines = ['📨 <b>Авторассылка</b>', ''];
    if (s.journalError) lines.push('⚠️ ' + esc(s.journalError));
    else if (s.stopping) lines.push('⏹ Останавливаю…');
    else if (s.manuallyPaused) lines.push(s.brake ? `🛑 <b>Поставил на паузу сам</b>\n${esc(s.brake.why)}. Посмотрите ответы и текст, потом решите, продолжать ли.` : '⏸ <b>На паузе</b>');
    else if (s.trial) lines.push('👀 <b>Жду вашей проверки</b>', `Первое сообщение для «${esc(cut(s.trial.name, 50))}» готово, заведениям пока ничего не ушло.`);
    else if (s.running) lines.push(s.pausedReason ? '🌙 <b>Ждёт</b>' : '▶️ <b>Идёт</b>');
    else lines.push(s.endedAt ? `Последняя закончилась в ${time(s.endedAt)}` : 'Сейчас не запущена.');
    if (active || s.endedAt) lines.push(`Отправлено <b>${s.sent}</b> из ${s.total}${s.left ? `, осталось ${s.left}` : ''}${s.demos ? `, сделано демо: ${s.demos}` : ''}`);
    if (s.current) lines.push(`Сейчас: «${esc(cut(s.current.name, 50))}»${s.step ? '. ' + esc(cut(s.step, 120)) : ''}`);
    else if (s.running && !s.manuallyPaused && s.nextAt > Date.now()) lines.push(`Следующее сообщение в ${time(s.nextAt)}`);
    if (s.pausedReason) lines.push('ℹ️ ' + esc(s.pausedReason));
    if (s.uncertain) lines.push('⚠️ Программа закрылась во время отправки одному заведению. Проверьте его чат вручную.');
    if (s.errors?.length) lines.push(`⚠️ Ошибок: ${s.errors.length}. Последняя: «${esc(cut(s.errors.at(-1).name, 40))}», ${esc(cut(s.errors.at(-1).error, 160))}`);
    if (s.held?.length) lines.push(`✋ Не отправил после проверки: ${s.held.length}. Последнее: «${esc(cut(s.held.at(-1).name, 40))}», ${esc(cut(s.held.at(-1).why, 160))}`);
    const last = (s.log || []).filter((x) => !x.note).slice(0, 5);
    if (last.length) lines.push('', ...last.map((x) => `✅ ${time(x.at)} ${esc(cut(x.name, 40))}${NAMES[x.ch] ? ' · ' + NAMES[x.ch] : ''}`));
    lines.push('', `Сегодня: <b>${c.sentLog?.n || 0}</b> из ${c.daily}, часы ${c.from}:00–${c.to}:00`, ...channels(st));
    const kb = [];
    if (s.journalError) kb.push([B('Сбросить паузу', 'o:stop?')]);
    else if (s.manuallyPaused) kb.push([B('▶️ Продолжить', 'o:resume'), B('⏹ Остановить', 'o:stop?')]);
    else if (s.running && !s.stopping) kb.push([B('⏸ Пауза', 'o:pause'), B('⏹ Остановить', 'o:stop?')]);
    else if (!s.running) kb.push([B('🚀 Новая рассылка', 'o:new')]);
    if (s.trial) kb.unshift([B('👀 Проверить первое сообщение', 'o:try')]);
    kb.push([B('💬 Проверить ответы', 'o:watch'), B('🔄 Обновить', 'o')]);
    kb.push([B('🩺 Здоровье аккаунтов', 'o:h'), B('⚙️ Лимиты и часы', 'o:set')], HOME);
    return [lines.join('\n'), kb];
  }

  /** Проба: сообщение ровно в том виде, в каком его получит заведение */
  function trialCard(t) {
    const body = esc(cut(t.text, 2500)), link = esc(t.url || '');
    // ссылка в тексте выглядит как есть, но ведёт с пометкой владельца
    const shown = link ? body.replace(link, () => `<a href="${esc(t.open)}">${link}</a>`) : body;
    const text = ['👀 <b>Проверьте первое сообщение</b>', `Для «${esc(cut(t.name, 60))}»${t.chName ? ', ' + esc(t.chName) : ''}. Заведениям пока ничего не ушло.`, '', `<blockquote>${shown}</blockquote>`, '', `${t.url ? 'Откройте ссылку и посмотрите сайт.' : t.open ? 'В этом тексте ссылки нет, её шлют после ответа. Сам сайт откройте кнопкой ниже.' : 'Ссылки в этом сообщении нет.'}${t.promo ? ' Следом за сообщением уйдёт ролик.' : ''} В очереди: ${t.left}. У остальных свои названия и ссылки, подход в тексте тоже может отличаться.`].join('\n');
    return [text, [
      ...(t.open ? [[{ text: '🌐 Открыть демо', url: t.open }]] : []),
      [B('✅ Всё ок, отправляй', 'o:ok:' + t.key)],
      [B('🔄 Показать заново', 'o:again:' + t.key), B('⏭ Ему не писать', 'o:skip:' + t.key)],
      [B('⏹ Остановить рассылку', 'o:stop?')],
    ]];
  }
  /** Стоп-кран сработал */
  function brakeCard(a) {
    return [`🛑 <b>Поставил рассылку на паузу</b>\n${esc(a.why)}: ${a.names.slice(0, 5).map((n) => `«${esc(cut(n, 40))}»`).join(', ')}.\n\nПосмотрите, что ответили, и текст сообщения. В очереди осталось: ${a.left}. Сама рассылка не продолжится.`, [[B('▶️ Продолжить', 'o:resume'), B('⏹ Остановить', 'o:stop?')], [B('📨 Открыть рассылку', 'o')]]];
  }

  const pick = () => {
    // «Новые»: и те, кому уже сделали демо, но ещё не писали
    if (draft.who === 'new') return D.leads('all').filter((l) => ['new', 'work', 'demo'].includes(l.status || 'new') && !(l.touches || []).length);
    return D.leads(draft.who);
  };
  function newScreen() {
    const have = pick().length;
    const text = ['🚀 <b>Новая рассылка</b>', '', `Кому: <b>${WHO[draft.who]}</b>, в базе таких ${have}`, `Сколько за раз: <b>${Math.min(draft.n, have)}</b>`, '', 'Дальше покажу, кому и куда уйдёт. Пока вы не нажмёте «Запустить», никому ничего не отправится.'].join('\n');
    const who = Object.entries(WHO).map(([k, v]) => B((k === draft.who ? '✓ ' : '') + v, 'o:who:' + k));
    return [text, [
      who.slice(0, 2), who.slice(2),
      COUNTS.map((n) => B(n === draft.n ? `· ${n} ·` : String(n), 'o:n:' + n)),
      [B(`${on(draft.demo)} Сделать демо, у кого нет`, 'o:t:demo')],
      [B(`${on(draft.check)} Искать мессенджеры по номеру`, 'o:t:check')],
      ...(have ? [[B('Показать план', 'o:plan')]] : []),
      [B('⬅️ Рассылка', 'o'), ...HOME],
    ]];
  }
  async function planScreen() {
    const ids = pick().map((l) => l.id);
    const opts = { demo: draft.demo, check: draft.check, again: false };
    const p = await post('send/plan', { ids, opts });
    const go = p.go.slice(0, draft.n);
    ready = go.length ? { key: String(randomInt(1e6, 1e7)), ids: go.map((x) => x.id), opts, at: Date.now() } : null;
    const by = {}, why = {};
    for (const x of go) by[x.chName] = (by[x.chName] || 0) + 1;
    for (const x of p.skip) why[x.why] = (why[x.why] || 0) + 1;
    const lines = ['📋 <b>План рассылки</b>', '', go.length ? `Уйдёт сообщений: <b>${go.length}</b>` : 'Сейчас писать некому.'];
    for (const [k, n] of Object.entries(by)) lines.push(`• ${esc(k)}: ${n}`);
    const demos = go.filter((x) => x.demo).length;
    if (go.length && p.trial) lines.push('👀 Сначала пришлю первое сообщение вам. Заведениям начну писать после «Всё ок»');
    if (demos) lines.push(`🎨 Перед отправкой сделаю демо: ${demos}`);
    if (go.length && p.promo) lines.push('🎬 Вслед за первым сообщением уйдёт личный ролик (включено в программе)');
    if (go.length) lines.push('', ...go.slice(0, 12).map((x) => `${esc(cut(x.name, 40))} → ${esc(x.chName)}`), ...(go.length > 12 ? [`и ещё ${go.length - 12}`] : []));
    if (p.skip.length) lines.push('', `Пропущу ${p.skip.length}:`, ...Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `• ${esc(k)}: ${n}`));
    lines.push('', `Сегодня можно ещё ${p.leftToday} из ${p.daily}, остальные уйдут завтра. Пауза между сообщениями ${Math.round(p.gapMin / 60 * 10) / 10}–${Math.round(p.gapMax / 60 * 10) / 10} мин.`);
    return [lines.join('\n'), [...(ready ? [[B(`🚀 Запустить: ${go.length}`, 'o:go:' + ready.key)]] : []), [B('⬅️ Изменить', 'o:new'), ...HOME]]];
  }
  function setScreen(st) {
    const c = st.settings;
    const row = (label, k) => [B(`${label} −`, `o:v:${k}:-1`), B(`${label} +`, `o:v:${k}:1`)];
    const lines = ['⚙️ <b>Лимиты рассылки</b>', '', `Всего в день: <b>${c.daily}</b>`, ...CH.map((k) => `${NAMES[k]}: <b>${c.perDay[k]}</b> в день${c.logged[k] ? '' : ' (нет входа)'}`), `Рабочие часы: <b>${c.from}:00–${c.to}:00</b>`, `Сначала пишу в <b>${NAMES[c.order[0]]}</b>, потом в ${c.order.slice(1).map((k) => NAMES[k]).join(', ')}`, `Слежу за ответами: <b>${c.watch ? 'да' : 'нет'}</b>`, `Первое сообщение сначала вам: <b>${c.trial ? 'да' : 'нет'}</b>`, `Пауза после отказов подряд: <b>${c.brakeAfter || 'выключена'}</b>${c.brakeAfter && !c.watch ? ' (не сработает, пока не слежу за ответами)' : ''}`, '', 'Чем меньше сообщений в день, тем меньше риск блокировки. Вход в мессенджеры, паузы и тексты меняются в программе.'];
    return [lines.join('\n'), [
      row('Всего', 'daily'), row('TG', 'tg'), row('MAX', 'max'), row('WA', 'wa'), row('ВК', 'vk'),
      row('Начало', 'from'), row('Конец', 'to'),
      CH.map((k) => B((c.order[0] === k ? '✓ ' : '') + (k === 'vk' ? 'ВК' : k.toUpperCase()), 'o:first:' + k)),
      [B(`${on(c.watch)} Следить за ответами`, 'o:w')],
      [B(`${on(c.trial)} Первое сообщение сначала мне`, 'o:wt')],
      row('Отказов', 'brakeAfter'),
      [B('⬅️ Рассылка', 'o'), ...HOME],
    ]];
  }

  const till = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  function healthScreen(st) {
    const ICON = { stop: '⛔️', pause: '⏸', slow: '🟡', ok: '🟢', off: '▫️' };
    const lines = ['🩺 <b>Здоровье аккаунтов</b>', 'Цифры за неделю'];
    for (const h of st.health || []) {
      const w = h.week;
      const nums = [w.sent ? `отправлено ${w.sent}` : 'не писал', w.replied ? `ответили ${w.replied}` : '', w.refused ? `отказов ${w.refused}` : '', w.angry ? `жалоб ${w.angry}` : '', w.silent ? `молчат ${w.silent}` : '', w.lost ? `не дошло ${w.lost}` : ''].filter(Boolean).join(', ');
      lines.push('', `${ICON[h.state]} <b>${NAMES[h.ch]}</b>, сегодня ${h.today}${h.limit ? ` из ${h.limit}` : ''}${h.state === 'off' ? ' (нет входа)' : ''}`, nums);
      if (h.why) lines.push(`${esc(cut(h.why, 200))}. ${h.hold ? 'Не пишу, пока вы не разрешите.' : h.state === 'pause' ? `Отдыхает до ${till(h.until)}.` : `Пишу реже до ${till(h.until)}.`}`);
    }
    if (!st.health?.length) lines.push('', 'Пока никуда не вошли.');
    if (st.tooFast?.length) lines.push('', `⚠️ С такими настройками блокируют чаще: ${esc(st.tooFast.join(', '))}.`);
    return [lines.join('\n'), [
      ...(st.health || []).filter((h) => h.hold).map((h) => [B(`${NAMES[h.ch]} работает, разрешить`, 'o:hr?:' + h.ch)]),
      ...(st.tooFast?.length ? [[B('🐢 Поставить бережные', 'o:calm')]] : []),
      [B('⬅️ Рассылка', 'o'), ...HOME],
    ]];
  }

  /** Кнопка o… Возвращает подпись (toast). */
  async function handle(data, msgId) {
    const [, a, b, c] = data.split(':');
    const main = async (st) => D.show(msgId, ...mainScreen(st || (await get())));
    switch (a || '') {
      case '': await main(); return '';
      case 'pause': await main(await post('send/pause')); return 'Поставил на паузу';
      case 'resume': await main(await post('send/resume', { confirm: true })); return 'Продолжаю';
      case 'stop?':
        await D.show(msgId, '⏹ <b>Остановить рассылку?</b>\nОчередь очистится, продолжить её будет нельзя. Чтобы прерваться на время, есть пауза.', [[B('Да, остановить', 'o:stop'), B('Нет', 'o')]]);
        return '';
      case 'stop': await main(await post('send/stop')); return 'Остановил';
      case 'watch': await main(await post('watch')); return 'Проверяю ответы, найденные пришлю сюда';
      case 'who': if (WHO[b]) draft.who = b; await D.show(msgId, ...newScreen()); return '';
      case 'n': if (COUNTS.includes(+b)) draft.n = +b; await D.show(msgId, ...newScreen()); return '';
      case 't': if (b === 'demo' || b === 'check') draft[b] = !draft[b]; await D.show(msgId, ...newScreen()); return '';
      case 'new': ready = null; await D.show(msgId, ...newScreen()); return '';
      case 'plan': await D.show(msgId, ...(await planScreen())); return '';
      case 'go': {
        // план одноразовый: второе нажатие или кнопка из старого сообщения ничего не запустит
        const p = ready;
        if (!p || p.key !== b || Date.now() - p.at > FRESH) { await D.show(msgId, ...(await planScreen())); return 'План устарел, показываю свежий'; }
        ready = null;
        const r = await post('send/start', { ids: p.ids, opts: p.opts, confirm: true });
        await main(r);
        return r.send?.opts?.trial ? 'Готовлю первое сообщение вам на проверку' : 'Рассылка запущена';
      }
      case 'try': {
        const st = await get();
        if (!st.send.trial) { await main(st); return 'Проверять сейчас нечего'; }
        await D.show(msgId, ...trialCard(st.send.trial));
        return '';
      }
      case 'ok': case 'again': case 'skip': {
        // ключ у каждой пробы свой: кнопка из старого сообщения ничего не запустит
        const st = await post('send/trial', { key: b, action: a }).catch(() => null);
        await main(st);
        return !st ? 'Это сообщение уже неактуально' : a === 'ok' ? (st.send.manuallyPaused ? 'Принято. Рассылка на паузе' : 'Начинаю писать заведениям') : a === 'again' ? 'Готовлю заново, пришлю сюда' : 'Ему не пишу. Готовлю следующее';
      }
      case 'h': await D.show(msgId, ...healthScreen(await get())); return '';
      case 'calm': await D.show(msgId, ...healthScreen(await put({ calm: true }))); return 'До 15 в день в каждый, паузы от двух минут';
      case 'hr?':
        if (CH.includes(b)) await D.show(msgId, `🩺 <b>Разрешить писать в ${NAMES[b]}?</b>\nСначала проверьте на телефоне, что ограничений нет. Начну с трёх сообщений в день и буду понемногу прибавлять.`, [[B('Да, разрешить', 'o:hr:' + b), B('Нет', 'o:h')]]);
        return '';
      case 'hr': if (CH.includes(b)) await D.show(msgId, ...healthScreen(await put({ resetGuard: b }))); return 'Начну понемногу';
      case 'set': await D.show(msgId, ...setScreen(await get())); return '';
      case 'v': {
        const s = (await get()).settings, d = c === '-1' ? -1 : 1;
        const patch = b === 'daily' ? { daily: clamp(s.daily + 5 * d, 5, 100) }
          : CH.includes(b) ? { perDay: { [b]: clamp(s.perDay[b] + 5 * d, 0, 50) } }
          : b === 'brakeAfter' ? { brakeAfter: clamp(s.brakeAfter + d, 0, 20) }
          : b === 'from' ? { from: clamp(s.from + d, 0, s.to - 1) }
          : b === 'to' ? { to: clamp(s.to + d, s.from + 1, 24) } : {};
        await D.show(msgId, ...setScreen(await put(patch)));
        return '';
      }
      case 'first': {
        const s = (await get()).settings;
        if (CH.includes(b)) await D.show(msgId, ...setScreen(await put({ order: [b, ...s.order.filter((k) => k !== b)] })));
        return '';
      }
      case 'wt': await D.show(msgId, ...setScreen(await put({ trial: !(await get()).settings.trial }))); return '';
      case 'w': await D.show(msgId, ...setScreen(await put({ watch: !(await get()).settings.watch }))); return '';
      default: return '';
    }
  }

  // Сообщить, когда рассылка закончилась или встала сама. Зовут раз в минуту.
  let seen = null;
  async function news() {
    const s = (await get()).send;
    const now = { run: s.running, why: s.pausedReason || '', end: s.endedAt || 0 };
    const was = seen;
    seen = now;
    if (!was) return null;
    const kb = [[B('📨 Открыть рассылку', 'o')]];
    if (now.end > was.end && s.sent + s.errors.length + s.skipped.length > 0) return [`${now.why ? '⚠️ <b>Рассылка остановилась</b>\n' + esc(now.why) : '🏁 <b>Рассылка закончена</b>'}\nОтправлено ${s.sent} из ${s.total}${s.errors.length ? `, ошибок ${s.errors.length}` : ''}${s.skipped.length ? `, пропущено ${s.skipped.length}` : ''}${s.held?.length ? `\nНе прошли проверку перед отправкой: ${s.held.length}. ${esc(cut(s.held.at(-1).name, 40))}: ${esc(cut(s.held.at(-1).why, 160))}` : ''}`, kb];
    if (now.run && now.why && now.why !== was.why) return ['ℹ️ <b>Рассылка ждёт</b>\n' + esc(now.why), kb];
    return null;
  }
  return { handle, news, trialCard, brakeCard };
}
