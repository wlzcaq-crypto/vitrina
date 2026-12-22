// Видео демо из Telegram-бота: программа записывает прокрутку сайта с телефона и с компьютера и присылает файлом.
// Запись идёт несколько минут, поэтому заявки стоят в очереди, а бот тем временем отвечает на другие кнопки.
//
// D: local, show, send, sendVideo(file, params), sendDoc(url, name, params), lead(id), dir(slug) папка сайта, exists(file), size(file).
import path from 'node:path';
import { FILES, chatPlace, fileSentAt, fileTitle } from '../public/js/client-file.js';

export const MODES = {
  phone: { name: '📱 С телефона', file: 'preview.mp4', at: 'videoAt', info: 'videoInfo' },
  desktop: { name: '💻 С компьютера', file: 'preview-desktop.mp4', at: 'videoDeskAt', info: 'videoDeskInfo' },
  promo: { name: '⭐ Личный ролик для клиента', file: 'promo.mp4', at: 'promoAt', info: 'promoInfo' },
};
const MAX_SIZE = 49e6; // Telegram принимает от бота файлы до 50 МБ
const CH = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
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
    kb.push([B('📄 PDF-аудит', 'va:' + id)], [B('⬅️ К карточке', 'l:' + id)]);
    return [`🎬 <b>Видео демо: «${esc(l.name)}»</b>\n\nПрограмма откроет сайт на компьютере, сама его пролистает и пришлёт видео сюда. Это несколько минут на каждое, ботом можно пользоваться дальше.${got.length ? '\n\nУже записанные можно прислать сразу.' : ''}`, kb];
  }

  // кнопка «Отправить клиенту»: уходит в тот чат, где заведению уже писали, и только та запись, что показана здесь
  const toClient = (l, mode, again) => { const ch = chatPlace(l); return ch ? [[B(`📤 Отправить клиенту${again ? ' ещё раз' : ''} · ${CH[ch]}`, `vc:${l.id}:${mode}:${Number(FILES[mode].at(l)).toString(36)}${again ? ':a' : ''}`)]] : []; };
  const withText = (l, text) => `Текст, который уйдёт вместе с файлом (нажмите, чтобы скопировать):\n\n<code>${esc(text)}</code>${chatPlace(l) ? '' : '\n\nКнопка «Отправить клиенту» появится, когда программа напишет заведению первое сообщение.'}`;
  const sending = new Set();
  /** Нажали «Отправить клиенту»: отправка идёт минуты, поэтому отвечаем сразу, а итог пишем отдельным сообщением */
  function sendToClient(id, mode, at, again) {
    const l = D.lead(id), F = FILES[mode];
    if (!l || !F) throw new Error('Этого заведения уже нет в базе');
    if (Number(F.at(l) || 0).toString(36) !== at) throw new Error('Файл с тех пор переделали. Откройте новый и отправьте его');
    if (sending.has(id)) return 'Уже отправляю';
    const ch = CH[chatPlace(l)], sent = fileSentAt(l, mode), who = `«${esc(l.name)}»`;
    if (sent && !again) {
      D.send(`${F.name} для ${who} уже ${sent.unsure ? 'отправляли, но дошло ли, неизвестно. Проверьте чат в ' + CH[sent.ch] : 'отправляли в ' + CH[sent.ch]}.`, [...toClient(l, mode, true), [B('⬅️ К карточке', 'l:' + id)]]);
      return '';
    }
    sending.add(id);
    (async () => {
      const m = (await D.send(`⏳ Отправляю клиенту: ${F.name}, ${who}, ${ch}. Это до нескольких минут.`))?.message_id;
      try {
        await D.local('/api/outreach/file', { method: 'POST', body: { id, kind: mode, at: F.at(l), again }, timeout: 20 * 60e3 });
        await D.show(m, `✅ Отправил клиенту: ${F.name}, ${who}, ${ch}`, [[B('⬅️ К карточке', 'l:' + id)]]);
      } catch (e) {
        const cur = D.lead(id);
        await D.show(m, `⚠️ ${F.name}, ${who}: ${esc(e.message)}`, [...(cur ? toClient(cur, mode, !!fileSentAt(cur, mode)) : []), [B('⬅️ К карточке', 'l:' + id)]]);
      } finally { sending.delete(id); }
    })().catch((e) => console.error('Файл клиенту:', e.message));
    return 'Отправляю клиенту';
  }

  async function deliverAudit(id) {
    const l = D.lead(id), i = l?.auditInfo || {};
    if (!l?.auditAt) throw new Error('Аудита нет, соберите его');
    await D.sendDoc(`/demo/_docs/audit-${id}.pdf`, fileTitle(l, 'audit'), { caption: `📄 PDF-аудит: ${l.name}`.slice(0, 200) });
    await D.send(withText(l, FILES.audit.text(l)), [...toClient(l, 'audit', !!fileSentAt(l, 'audit')), [B('🔄 Собрать заново', `va:${id}:n`), B('⬅️ К карточке', 'l:' + id)]]);
  }
  const auditing = new Set();
  function audit(id, fresh) {
    const l = D.lead(id);
    if (!l) throw new Error('Этого заведения уже нет в базе');
    if (auditing.has(id)) return 'Аудит уже собирается';
    auditing.add(id);
    (async () => {
      let m = 0;
      try {
        if (fresh || !l.auditAt) {
          m = (await D.send(`📄 Собираю PDF-аудит для «${esc(l.name)}». Если сайт давно не проверяли, это до трёх минут.`))?.message_id;
          await D.local(`/api/leads/${id}/audit`, { method: 'POST', body: {}, timeout: 10 * 60e3 });
          await D.show(m, `✅ Аудит готов: «${esc(l.name)}». Прочитайте перед отправкой.`, []);
        }
        await deliverAudit(id);
      } catch (e) { await D.show(m, `⚠️ Аудит не получился: ${esc(e.message)}`, [[B('🔄 Ещё раз', `va:${id}:n`), B('⬅️ К карточке', 'l:' + id)]]); } finally { auditing.delete(id); }
    })().catch((e) => console.error('Аудит для бота:', e.message));
    return '';
  }

  async function deliver(id, mode) {
    const l = D.lead(id), M = MODES[mode];
    if (!l?.demo?.slug || !has(l, mode)) throw new Error('Файла видео нет, запишите его ещё раз');
    const file = path.join(D.dir(l.demo.slug), M.file), size = D.size(file), i = l.demo[M.info] || {};
    if (size > MAX_SIZE) throw new Error(`Видео весит ${Math.round(size / 1e6)} МБ, а Telegram берёт от бота до 50. Запишите его заново кнопкой в боте, оно выйдет легче`);
    const dim = mode === 'promo' ? { width: 1080, height: 1920 } : i.width ? { width: i.width, height: i.height } : {};
    await D.sendVideo(file, { caption: `${M.name}: ${l.name}`.slice(0, 200) + (l.demo.publishedUrl ? '\n' + l.demo.publishedUrl : ''), supports_streaming: true, ...dim, ...(i.seconds ? { duration: Math.round(i.seconds) } : {}) });
    await D.send(withText(l, FILES[mode].text(l)), [...toClient(l, mode, !!fileSentAt(l, mode)), [B('⬅️ К карточке', 'l:' + id)]]);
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

  /** Кнопки vd (меню), vr (записать), vs (прислать готовое), va (аудит), vc (отправить клиенту). Возвращает подпись. */
  async function handle(data, msgId) {
    const [cmd, id, mode, at, again] = data.split(':');
    if (cmd === 'vc') return sendToClient(id, mode, at, again === 'a');
    if (cmd === 'va') return audit(id, mode === 'n');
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
