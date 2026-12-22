// Демо из карточки: оформление и тексты. Общий код программы (server.js) и бота на Vercel (lib/cloud).
import { decorate } from './analyze.js';
import { hasAi } from './aiprov.js';
import { writeSiteContent } from './ai.js';
import { buildConfig, priceLevel } from './sitegen/content.js';
import { designOptions } from './sitegen/autodesign.js';
import { templateFor } from './sitegen/themes.js';

/** Собрать настройки демо: автоподбор вида и тексты от нейросети. Без ключа или при сбое остаются тексты шаблона. */
export async function composeDemo(lead, s, { ai = true } = {}) {
  const cfg = buildConfig(decorate(lead), s);
  let aiError = null;
  if (ai && hasAi(s)) {
    try {
      const extra = await writeSiteContent(decorate(lead), s, cfg);
      if (extra) {
        for (const k of ['tagline', 'sub', 'about', 'features', 'services', 'steps', 'marquee']) if (extra[k]?.length || typeof extra[k] === 'string') cfg[k] = extra[k];
        const d = extra.design || {};
        if (cfg.theme) {
          // выбор нейросети берём, только если он среди лучших вариантов автоподбора:
          // так она уточняет характер, но не ставит кафе чужой шаблон или случайную палитру
          const top = designOptions(decorate(lead), priceLevel(lead.goods, lead.kind), { limit: 4, mood: cfg.theme.mood });
          const okLayout = new Set([cfg.theme.layout, ...(cfg.theme.layout === 'showroom' ? [] : [templateFor(cfg.kind).id])]);
          if (d.palette && top.some((o) => o.palette === d.palette)) {
            cfg.theme.palette = d.palette;
            if (d.font) cfg.theme.font = d.font;
          }
          if (d.layout && d.layout !== cfg.theme.layout && okLayout.has(d.layout)) {
            // у каждого шаблона свои скругления и кнопки
            const t = templateFor(d.layout);
            Object.assign(cfg.theme, { layout: t.id, radius: t.radius, button: t.button });
          }
        }
      }
    } catch (e) {
      aiError = e.message;
    }
  }
  return { config: cfg, aiError };
}
