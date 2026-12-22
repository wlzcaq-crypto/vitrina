// Ответ клиенту из Telegram-бота: заведение ответило, под черновиком нейросети кнопка «Отправить клиенту».
// Уходит ровно тот текст, что человек видит в сообщении: в кнопке время черновика, и если он с тех пор
// другой или клиент написал ещё, вместо отправки бот показывает новый.
//
// D: local, show, send, lead(id), patch(id, patch), wait(what) следующее сообщение человека
const CH = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };
const B = (text, data) => ({ text, callback_data: data });
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
const MAX_TEXT = 2500; // длиннее в одно сообщение бота вместе с ответом клиента не влезет
const answered = (l) => (l.duty?.answeredAt || 0) >= (l.reply?.at || 0);

export function botReply(D) {
  const sending = new Set();

  /** Карточка ответа: что написал клиент, черновик и кнопки. top — строка над ней */
  function card(id, top = '') {
    const l = D.lead(id);
    if (!l?.reply?.text) return ['Этого ответа уже нет в базе.', [[B('🏠 Меню', 'm')]]];
    const r = l.reply, d = l.replyDraft?.replyAt === r.at ? l.replyDraft : null, ch = CH[r.ch];
    const head = r.rude ? '⛔ <b>Грубый отказ</b>' : r.kind === 'no' ? '🚫 <b>Отказ</b>' : r.kind === 'yes' ? '🔥 <b>Ответили, есть интерес</b>' : '💬 <b>Ответили</b>';
    const lines = [...(top ? [top, ''] : []), `${head}: «${esc(l.name)}»${ch ? ` · ${ch}` : ''}`, '', `<i>${esc(cut(r.text, 600))}</i>`];
    const open = [B('Открыть карточку', `l:${id}`)];
    if (l.blocked) return [[...lines, '', 'Заведение в чёрном списке, больше ему не пишу. Если это ошибка, уберите его из списка.'].join('\n'), [[B('↩️ Убрать из чёрного списка', `ru:${id}`)], open]];
    if (answered(l)) return [[...lines, '', '✅ Вы уже ответили.'].join('\n'), [open]];
    if (d?.text) lines.push('', '✍️ Черновик ответа (нажмите, чтобы скопировать):', `<code>${esc(cut(d.text, MAX_TEXT))}</code>`);
    else if (d?.error) lines.push('', `Черновик не получился: ${esc(cut(d.error, 200))}`);
    const notes = [...(d?.warn || []), d?.note].filter(Boolean);
    if (d?.text && notes.length) lines.push('', ...notes.map((x) => '⚠️ ' + esc(cut(x, 200))));
    const kb = [];
    if (d?.text && ch && d.text.length <= MAX_TEXT) kb.push([B(`📤 Отправить клиенту · ${ch}`, `ry:${id}:${d.at.toString(36)}`)]);
    kb.push([B(d?.text ? '🔄 Другой вариант' : '✨ Предложить ответ', `rd:${id}:${r.at.toString(36)}`), B('✏️ Свой текст', `re:${id}`)]);
    kb.push([B('✅ Уже ответил', `rx:${id}:${r.at.toString(36)}`), ...open]);
    return [lines.join('\n'), kb];
  }

  function sendDraft(id, at, msgId) {
    const l = D.lead(id), d = l?.replyDraft;
    if (sending.has(id)) return 'Уже отправляю';
    if (!l?.reply || answered(l) || !d?.text || d.replyAt !== l.reply.at || d.at.toString(36) !== at) {
      D.show(msgId, ...card(id)).catch(() => {});
      return l?.reply && !answered(l) ? 'Ответ с тех пор изменился, проверьте новый' : '';
    }
    const ch = CH[l.reply.ch], shown = `<i>${esc(cut(l.reply.text, 300))}</i>\n\n<code>${esc(d.text)}</code>`;
    sending.add(id);
    (async () => {
      const m = (await D.show(msgId, `⏳ Отправляю в ${ch}: «${esc(l.name)}»…\n\n${shown}`, []))?.message_id || msgId;
      try {
        await D.local('/api/outreach/reply/send', { method: 'POST', body: { id, replyAt: l.reply.at, text: d.text }, timeout: 12 * 60e3 });
        await D.show(m, `✅ Отправил клиенту в ${ch}: «${esc(l.name)}»\n\n${shown}`, [[B('Открыть карточку', `l:${id}`)]]);
      } catch (e) {
        await D.show(m, ...card(id, `⚠️ <b>Не подтвердилось:</b> ${esc(e.message)}`));
      } finally { sending.delete(id); }
    })().catch((e) => console.error('Ответ клиенту из бота:', e.message));
    return 'Отправляю';
  }

  /** Кнопки ry (отправить), rd (другой вариант), re (свой текст), rx (уже ответил). Возвращает подпись. */
  async function handle(data, msgId) {
    const [cmd, id, at] = data.split(':');
    const l = D.lead(id);
    if (cmd === 'ry') return sendDraft(id, at, msgId);
    if (cmd === 'ru') {
      if (l?.blocked) await D.local('/api/blacklist/unblock', { method: 'POST', body: { id } });
      await D.show(msgId, ...card(id));
      return 'Убрал из чёрного списка';
    }
    if (!l?.reply) throw new Error('Этого ответа уже нет в базе');
    if (cmd === 're') {
      D.wait({ kind: 'reply', id, at: l.reply.at });
      await D.send(`✏️ Напишите ответ для «${esc(l.name)}» одним сообщением. Я покажу его, и вы нажмёте «Отправить клиенту».`, [[B('Отмена', 'x')]]);
      return '';
    }
    if (l.reply.at.toString(36) !== at) { await D.show(msgId, ...card(id)); return 'Клиент написал ещё'; }
    if (cmd === 'rx') {
      await D.local('/api/outreach/reply/done', { method: 'POST', body: { id, replyAt: l.reply.at } });
      await D.show(msgId, ...card(id));
      return 'Отметил';
    }
    if (cmd === 'rd') {
      D.local('/api/outreach/reply/draft', { method: 'POST', body: { id, replyAt: l.reply.at }, timeout: 120e3 })
        .then(() => D.show(msgId, ...card(id)), (e) => D.show(msgId, ...card(id, '⚠️ ' + esc(e.message))))
        .catch((e) => console.error('Черновик для бота:', e.message));
      return 'Пишу другой вариант';
    }
    return '';
  }

  /** Готовый текст становится черновиком: его показываем и отправляем только кнопкой */
  function setDraft(id, text, { warn = [], note = '' } = {}) {
    const l = D.lead(id);
    if (!l?.reply?.at || answered(l)) return null;
    return D.patch(id, { replyDraft: { at: Date.now(), replyAt: l.reply.at, text: String(text).trim().slice(0, 4000), note, warn } });
  }
  /** Человек прислал свой текст */
  async function typed(w, text) {
    const l = D.lead(w.id);
    if (!l?.reply) return D.send('Этого ответа уже нет в базе.');
    if (l.reply.at !== w.at) return D.send(...card(w.id, 'Пока вы писали, клиент ответил ещё. Ваш текст я не сохранил.'));
    if (text.length > MAX_TEXT) return D.send(`Слишком длинно: ${text.length} знаков, а можно до ${MAX_TEXT}. Сократите и пришлите ещё раз через «Свой текст».`);
    setDraft(w.id, text);
    return D.send(...card(w.id));
  }
  /** Кнопка отправки под ответом, который бот написал на отдельном экране «Ответ клиенту» */
  function button(id, text, extra) {
    const l = setDraft(id, text, extra), ch = CH[l?.reply?.ch];
    return ch && text.length <= MAX_TEXT ? B(`📤 Отправить клиенту · ${ch}`, `ry:${id}:${l.replyDraft.at.toString(36)}`) : null;
  }
  return { card, handle, typed, button };
}
