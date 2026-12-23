// Быстрая отправка из карточки: кнопка мессенджера (когда демо готово) открывает чат по ссылке /api/leads/:id/go/...,
// а здесь тот же текст кладётся в буфер обмена (Telegram, MAX и VK не умеют вставлять текст сами)
// и появляется кнопка «Отправил», которая записывает касание.
import { api, copyText, toast, toastAction } from './util.js';
import { state, upsert } from './state.js';

const texts = new Map(); // id -> Promise<{text, variant, link}>
const NAMES = { wa: 'WhatsApp', tg: 'Telegram', max: 'MAX', vk: 'VK' };

function ready(id) {
  const lead = state.leads.get(id);
  const key = JSON.stringify([lead?.demo?.slug, lead?.demo?.publishedUrl, lead?.lastVariant, lead?.touches?.length, state.settings?.linkFirst, state.settings?.shortMsg, state.settings?.msgTone, lead?.owner, lead?.site?.owner?.first]);
  if (texts.get(id)?.key !== key) {
    const p = api(`/api/leads/${id}/ready-message`).catch((e) => {
      if (texts.get(id)?.p === p) texts.delete(id);
      throw e;
    });
    texts.set(id, { key, p });
    setTimeout(() => { if (texts.get(id)?.p === p) texts.delete(id); }, 9 * 60000);
  }
  return texts.get(id).p;
}

export function initSend() {
  // текст готовим заранее, пока курсор над кнопкой: к клику он уже есть и копируется без задержки
  document.addEventListener('pointerover', (e) => {
    const a = e.target.closest?.('[data-send]');
    if (a) ready(a.dataset.send).catch(() => {});
  });
  document.addEventListener(
    'click',
    async (e) => {
      const a = e.target.closest?.('[data-send]');
      if (!a) return;
      const id = a.dataset.send, ch = a.dataset.ch;
      const lead = state.leads.get(id);
      let r;
      try {
        r = await ready(id);
      } catch (err) {
        return toast('Не получилось подготовить текст: ' + err.message, 'err');
      }
      await copyText(r.text, { quiet: true });
      const where = NAMES[ch] || 'мессенджер';
      const hint = ch === 'wa' ? 'Текст уже в чате, проверьте и отправьте' : `Текст скопирован, вставьте его в чат ${where} (Ctrl+V)`;
      const warn = r.link || ['demo', 'mix', 'problem', 'auto', 'case', 'followup'].includes(r.variant) ? '' : '. Ссылки на демо в тексте нет: опубликуйте демо';
      toastAction(hint + warn, r.variant === 'followup' ? 'Отправил напоминание' : 'Отправил', async () => {
        const upd = await api(`/api/leads/${id}/touch`, { body: { variant: r.variant } });
        upsert(upd);
        texts.delete(id); // следующий клик даст уже напоминание
        toast(lead ? `«${lead.name}»: отмечено, напомню, если не ответят` : 'Отмечено');
      });
    },
    true,
  );
}
