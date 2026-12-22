// Видео демо из Telegram-бота: программа записывает прокрутку сайта с телефона и с компьютера и присылает файлом.
// Запись идёт несколько минут, поэтому заявки стоят в очереди, а бот тем временем отвечает на другие кнопки.
//
// D: local, show, send, sendVideo(file, params), lead(id), dir(slug) папка сайта, exists(file), size(file).
import path from 'node:path';

export const MODES = {
  phone: { name: '📱 С телефона', file: 'preview.mp4', at: 'videoAt', info: 'videoInfo' },
  desktop: { name: '💻 С компьютера', file: 'preview-desktop.mp4', at: 'videoDeskAt', info: 'videoDeskInfo' },
  promo: { name: '⭐ Личный ролик для клиента', file: 'promo.mp4', at: 'promoAt', info: 'promoInfo' },
};
const MAX_SIZE = 49e6; // Telegram принимает от бота файлы до 50 МБ
const B = (text, data) => ({ text, callback_data: data });
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function botVideo(D) {
  const jobs = []; // { id, mode, msg }
  let busy = null;
  const every = Number(process.env.VITRINA_VIDEO_POLL) || 5000;
  const has = (l, mode) => !!l.demo?.[MODES[mode].at] && D.exists(path.join(D.dir(l.demo.slug), MODES[mode].file));

  function menu(id) {
    const l = D.lead(id);
    if (!l?.demo?.slug) return ['Сначала сделайте демо.', [[B('⬅️ К карточке', 'l:' + id)]]];
    const kb = [[B(MODES.phone.name, `vr:${id}:phone`), B(MODES.desktop.name, `vr:${id}:desktop`)], [B('🎬 Оба видео', `vr:${id}:both`)], [B(MODES.promo.name, `vr:${id}:promo`)]];
    const got = Object.keys(MODES).filter((m) => has(l, m));
    if (got.length) kb.push(got.map((m) => B('📤 ' + { phone: 'Готовое: телефон', desktop: 'Готовое: компьютер', promo: 'Готовый ролик' }[m], `vs:${id}:${m}`)));
    kb.push([B('⬅️ К карточке', 'l:' + id)]);
    return [`🎬 <b>Видео демо: «${esc(l.name)}»</b>\n\nПрограмма откроет сайт на компьютере, сама его пролистает и пришлёт видео сюда. Это несколько минут на каждое, ботом можно пользоваться дальше.${got.length ? '\n\nУже записанные можно прислать сразу.' : ''}`, kb];
  }

  async function deliver(id, mode) {
    const l = D.lead(id), M = MODES[mode];
    if (!l?.demo?.slug || !has(l, mode)) throw new Error('Файла видео нет, запишите его ещё раз');
    const file = path.join(D.dir(l.demo.slug), M.file), size = D.size(file), i = l.demo[M.info] || {};
    if (size > MAX_SIZE) throw new Error(`Видео весит ${Math.round(size / 1e6)} МБ, а Telegram берёт от бота до 50. Запишите его заново кнопкой в боте, оно выйдет легче`);
    const dim = mode === 'promo' ? { width: 1080, height: 1920 } : i.width ? { width: i.width, height: i.height } : {};
    await D.sendVideo(file, { caption: `${M.name}: ${l.name}`.slice(0, 200) + (l.demo.publishedUrl ? '\n' + l.demo.publishedUrl : ''), supports_streaming: true, ...dim, ...(i.seconds ? { duration: Math.round(i.seconds) } : {}) });
    if (mode === 'promo' && i.message) await D.send(`Текст к ролику, нажмите, чтобы скопировать:\n\n<code>${esc(i.message)}</code>`);
  }

  async function record({ id, mode, msg }) {
    const l = D.lead(id), M = MODES[mode];
    if (!l?.demo?.slug) throw new Error('Демо больше нет');
    const before = l.demo[M.at] || 0, url = `/api/leads/${id}/demo/video`;
    // программа могла начать другое видео из своего окна: ждём, пока закончит
    for (let i = 0; i < 360 && (await D.local(url)).busy; i++) await sleep(every);
    let out = null;
    D.local(url, { method: 'POST', body: { mode, forTelegram: true }, timeout: 30 * 60e3 }).then(() => (out = { ok: true }), (e) => (out = { error: e }));
    let shown = '', lost = 0;
    for (;;) {
      await sleep(every);
      if (out?.ok) break;
      const st = await D.local(url).catch(() => null);
      // запрос на запись живёт минуты и может оборваться сам по себе: верим состоянию программы, а не ему
      const mine = !!st?.busy && st.mode === mode;
      if (out?.error && !mine) {
        if ((D.lead(id)?.demo?.[M.at] || 0) > before) break;
        throw out.error;
      }
      if (!st && ++lost > 20) throw new Error('Программа не отвечает');
      const pct = mine ? `${st.p || 0}%${st.step ? ', ' + esc(st.step) : ''}` : '';
      if (pct && pct !== shown) {
        shown = pct;
        await D.show(msg, `🎬 Записываю: ${M.name}, «${esc(l.name)}»\n${pct}`, []);
      }
    }
    await D.show(msg, `📤 Отправляю: ${M.name}, «${esc(l.name)}»…`, []);
    await deliver(id, mode);
    await D.show(msg, `✅ Видео готово: ${M.name}, «${esc(l.name)}»`, [[B('⬅️ К карточке', 'l:' + id)]]);
  }

  async function work() {
    if (busy) return;
    while ((busy = jobs.shift())) {
      try { await record(busy); } catch (e) {
        await D.show(busy.msg, `⚠️ Видео не записалось: ${esc(e.message)}`, [[B('🔄 Ещё раз', `vr:${busy.id}:${busy.mode}`), B('⬅️ К карточке', 'l:' + busy.id)]]).catch(() => {});
      }
    }
    busy = null;
  }

  /** Кнопки vd (меню), vr (записать), vs (прислать готовое). Возвращает подпись. */
  async function handle(data, msgId) {
    const [cmd, id, mode] = data.split(':');
    if (cmd === 'vd') { await D.show(msgId, ...menu(id)); return ''; }
    if (cmd === 'vs' && MODES[mode]) { await deliver(id, mode); return ''; }
    const l = D.lead(id);
    if (!l?.demo?.slug) throw new Error('Сначала сделайте демо');
    const modes = mode === 'both' ? ['phone', 'desktop'] : MODES[mode] ? [mode] : [];
    let added = 0;
    for (const m of modes) {
      if ([busy, ...jobs].some((j) => j?.id === id && j.mode === m)) continue;
      const sent = await D.send(`🎬 ${MODES[m].name}, «${esc(l.name)}»: в очереди на запись`);
      jobs.push({ id, mode: m, msg: sent?.message_id || 0 });
      added++;
    }
    work().catch((e) => console.error('Видео для бота:', e.message));
    return added ? 'Записываю, пришлю сюда' : 'Это видео уже записывается';
  }
  return { handle, left: () => jobs.length, busy: () => (busy ? 1 : 0) + jobs.length };
}
