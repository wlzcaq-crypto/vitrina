// Обновление Витрины из Telegram-бота: какая версия стоит, есть ли новее, скачать и поставить без подхода к компьютеру.
// Идущая рассылка не обрывается: пока файл качается, она работает, перед установкой встаёт на паузу
// (начатое сообщение дописывается), очередь лежит на диске, а новая версия продолжает её сама.
//
// D: local, show, send, status() из updater.js, version, busy() чем занята программа, leave() перед закрытием,
//    get()/set(x) запись о начатой установке, hubOld() устарел ли сборщик.
import { cmpVersion } from './version.js';

const B = (text, data) => ({ text, callback_data: data });
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const HOME = B('🏠 Меню', 'm');
const RESUME_FOR = 3600e3; // если программа вернулась позже, рассылку без человека не продолжаем
const HUB = B('☁️ Обновить сборщик', 'pH');

export function botUpdate(D, { every = 3000, letterWait = 6 * 60e3 } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let working = false;

  function screen() {
    const u = D.status(), l = u.latest;
    const lines = ['🔄 <b>Обновление Витрины</b>', '', `Стоит версия: <b>${esc(u.current)}</b>`];
    const kb = [];
    if (u.available && l) {
      lines.push(`Вышла новая: <b>${esc(l.version)}</b>`);
      if (l.notes) lines.push('', esc(cut(l.notes.replace(/[#*_`>]/g, '').trim(), 900)));
      if (u.canInstall && u.installKind === 'auto') {
        lines.push('', 'Поставлю сама: Витрина закроется и откроется уже новой. База и настройки останутся, рассылка продолжится с того же места.');
        kb.push([B(`⬆️ Установить ${l.version}`, 'pU')]);
      } else if (l.url) kb.push([{ text: '⬇️ Открыть страницу загрузки', url: l.url }]);
    } else if (u.error) lines.push('', `⚠️ Проверить не вышло: ${esc(u.error)}`);
    else if (l && cmpVersion(l.version, u.current) > 0) lines.push(`Версия ${esc(l.version)} уже вышла, но файл для вашей системы ещё собирается. Загляните чуть позже.`);
    else if (u.checkedAt) lines.push('✅ Это последняя версия.');
    lines.push('', 'Новую версию я проверяю каждую минуту и пишу, когда она выходит.');
    if (D.hubOld()) {
      lines.push('', '☁️ Сборщик на Vercel старее программы: без него новое в боте с выключенным компьютером не заработает.');
      kb.push([HUB]);
    }
    kb.push([B('🔄 Проверить ещё раз', 'pu'), HOME]);
    return [lines.join('\n'), kb];
  }

  async function check(msgId) {
    await D.local('/api/update/check', { method: 'POST', body: {}, timeout: 60000 });
    await D.show(msgId, ...screen());
  }

  const send = async () => (await D.local('/api/outreach')).send;
  const resume = () => D.local('/api/outreach/send/resume', { method: 'POST', body: { confirm: true } });

  async function run(msgId) {
    let paused = false;
    try {
      let st = await D.local('/api/update/download', { method: 'POST', body: {} });
      const to = st.latest.version;
      for (let shown = ''; st.download.state === 'loading'; st = await D.local('/api/update')) {
        const pct = `${Math.floor(((st.download.got || 0) / (st.download.total || 1)) * 10) * 10}%`;
        if (pct !== shown) await D.show(msgId, `⬇️ Скачиваю версию ${esc(to)}: ${(shown = pct)}`, []);
        await sleep(every);
      }
      if (st.download.state !== 'done') throw new Error(st.download.error || 'Файл не скачался');

      let s = await send();
      if (s.running && !s.manuallyPaused) {
        await D.local('/api/outreach/send/pause', { method: 'POST', body: {} });
        paused = true;
      }
      // начатое сообщение дописываем, и своё, и отправленное из карточки: иначе непонятно, ушло оно или нет
      for (const until = Date.now() + letterWait; (s = await send()).inFlight; await sleep(every)) {
        if (Date.now() > until) throw new Error('Рассылка не дописала начатое сообщение. Попробуйте чуть позже');
      }
      D.set({ from: D.version, to, at: Date.now(), resume: paused && !!s.manuallyPaused });
      await D.show(msgId, `⬆️ Ставлю версию ${esc(to)}. Витрина закроется и откроется сама, это пара минут. Напишу, когда вернусь.`, []);
      await D.leave();
      await D.local('/api/update/install', { method: 'POST', body: {} });
    } catch (e) {
      D.set(null);
      if (paused) await resume().catch(() => {});
      await D.show(msgId, `⚠️ Обновление не поставилось: ${esc(e.message)}\n\nСтоит прежняя версия, всё работает как раньше.`, [[B('🔄 Ещё раз', 'pu'), HOME]]);
      working = false;
    }
  }

  async function install(msgId, sure) {
    if (working) return 'Уже обновляю';
    const u = D.status();
    if (!u.available) { await check(msgId); return ''; }
    const busy = D.busy();
    if (busy && !sure) {
      await D.show(msgId, `⬆️ <b>Поставить ${esc(u.latest.version)} сейчас?</b>\n\n⚠️ ${esc(busy)}. Обновление это прервёт.`, [[B('Да, поставить', 'pU:ok'), B('Позже', 'pu')]]);
      return '';
    }
    working = true;
    run(msgId).catch((e) => { working = false; console.error('Обновление из бота:', e.message); });
    return 'Начинаю обновление';
  }

  async function hub(msgId) {
    await D.show(msgId, '☁️ Обновляю сборщик на Vercel, это до минуты…', []);
    const r = await D.local('/api/hub/check', { method: 'POST', body: {} });
    const bad = !r.ok ? r.message : D.hubOld() ? 'Vercel не принял новую версию, проверьте ключ в Настройках' : '';
    // после обновления сборщика бот переподключается, поэтому пишем отдельным сообщением
    await D.send(bad ? `⚠️ Сборщик не обновился: ${esc(bad)}` : '✅ Сборщик обновлён.', [[...(bad ? [HUB] : []), HOME]]);
  }

  /** Раз в минуту: чем кончилась установка, начатая из бота. */
  async function news() {
    const j = D.get();
    if (!j || working) return null;
    D.set(null);
    const ok = cmpVersion(D.version, j.to) >= 0;
    const lines = [ok ? `✅ <b>Готово, теперь стоит Витрина ${esc(D.version)}</b>` : `⚠️ Версия ${esc(j.to)} не встала, работает прежняя ${esc(D.version)}. Попробуйте ещё раз или поставьте её на компьютере.`];
    if (j.resume) {
      const went = Date.now() - j.at < RESUME_FOR && (await resume().then(() => true, () => false));
      lines.push('', went ? '📨 Рассылка продолжилась с того же места.' : '📨 Рассылка стоит на паузе, очередь цела. Продолжить можно в «Авторассылке».');
    }
    const kb = [];
    if (D.hubOld()) { lines.push('', '☁️ Осталось обновить сборщик на Vercel, это одна кнопка.'); kb.push([HUB]); }
    kb.push([...(ok ? [] : [B('🔄 Ещё раз', 'pu')]), ...(j.resume ? [B('📨 Авторассылка', 'o')] : []), HOME]);
    return [lines.join('\n'), kb];
  }
  return { screen, check, install, hub, news };
}
