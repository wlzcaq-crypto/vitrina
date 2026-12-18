// Открытия демо и заявки с сайтов: раз в 3 минуты спрашиваем сборщик в Vercel,
// обновляем карточки и показываем короткое уведомление.
import { api, toastAction } from './util.js';
import { state, emit } from './state.js';
import { openDrawer } from './drawer.js';

let timer = null;

async function tick() {
  if (!state.settings?.has?.hub || document.hidden) return;
  try {
    const r = await api('/api/hub/pull', { body: {} });
    if (!r.ok || !r.events) return;
    for (const l of r.leads || []) state.leads.set(l.id, l);
    emit('leads');
    const news = r.news || [];
    const lead = news.find((x) => x.t === 'lead');
    const open = news.find((x) => x.t === 'open');
    const pick = lead || open;
    if (!pick) return;
    const more = news.length > 1 ? ` и ещё ${news.length - 1}` : '';
    const msg = lead ? `Заявка с сайта «${lead.name}»${more}` : `${open.first ? 'Впервые открыли' : 'Снова открыли'} демо «${open.name}»${more}`;
    toastAction(msg, 'Открыть', () => openDrawer(pick.id), 12000);
  } catch {
    /* нет сети: попробуем позже */
  }
}

export function initHubPoll() {
  if (timer) return;
  setTimeout(tick, 4000);
  timer = setInterval(tick, 180e3);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
}
