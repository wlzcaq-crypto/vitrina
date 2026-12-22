// Сборка листовок в фоне: проверить каждую ссылку, снять экран демо, сложить PDF.
// Листовка печатается только с кодом, который ведёт на открытую страницу: на бумаге его уже не поправить.
import { findLink } from './demo-links.js';
import { probeAlias } from './publish-public.js';
import { flyerPlan, flyersHtml, flyerUntil, routeHtml } from './flyers.js';

export const RAID_MAX = 60;

/** Адрес для кода: { url } или { why }. С компьютера vercel.app может не открываться, тогда верим ответу Vercel. */
export async function flyerLink(demo, token, { find = findLink, probe = probeAlias, fetcher = globalThis.fetch } = {}) {
  if (!demo?.slug) return { why: 'нет демо' };
  if (!demo.publishedUrl) return { why: demo.takenDown ? 'демо снято с Vercel, опубликуйте заново' : 'демо не опубликовано' };
  if (token) {
    try {
      const r = await find(token, demo, { fetcher });
      return r?.url ? { url: r.url } : { why: 'демо не открывается без входа, опубликуйте заново' };
    } catch { /* Vercel не ответил: проверяем саму страницу */ }
  }
  let host = '';
  try { host = new URL(demo.publishedUrl).hostname; } catch {}
  const st = host ? await probe(host, '', Date.now() + 8000, fetcher) : 'pending';
  return st === 'verified' ? { url: 'https://' + host } : { why: st === 'protected' ? 'ссылка просит войти в Vercel' : 'не удалось проверить ссылку, проверьте интернет' };
}

/** d: store, link(demo), shot(slug), pdf(html, name), fonts() */
export function createRaid(d) {
  const st = { running: false, step: '', done: 0, total: 0, result: null, error: '' };
  // снимок сайта: несколько секунд на каждый. Поменяли цвет или размер листовки, заново не снимаем
  const shots = new Map();
  async function shotOf({ slug, savedAt }) {
    const key = `${slug}|${savedAt || 0}`;
    if (!shots.get(key)) shots.set(key, await d.shot(slug).catch(() => ''));
    while (shots.size > RAID_MAX) shots.delete(shots.keys().next().value);
    return shots.get(key) || '';
  }
  const view = () => ({ ...st });

  async function build(ids, { color, per, title }) {
    const leads = ids.map((id) => d.store.getLead(id)).filter(Boolean);
    const until = flyerUntil(), skipped = [], ready = [], before = new Map();
    const setFlyer = (id, flyer) => { const l = d.store.getLead(id); if (l) { l.flyer = flyer; d.store.save(); } };
    try {
      st.step = 'Проверяю ссылки';
      const queue = [...leads], links = new Map();
      await Promise.all([0, 1, 2].map(async () => {
        for (let l; (l = queue.shift()); ) {
          // сначала держим демо, потом проверяем: иначе автоудаление могло бы снять его между проверкой и печатью
          if (l.demo?.publishedUrl) { before.set(l.id, l.flyer || null); setFlyer(l.id, { ...l.flyer, at: Date.now(), until }); }
          links.set(l.id, await d.link(l.demo));
        }
      }));
      for (const l of leads) {
        const r = links.get(l.id);
        if (r.url) ready.push({ lead: l, url: r.url });
        else { skipped.push({ id: l.id, name: l.name, why: r.why }); if (before.has(l.id)) { setFlyer(l.id, before.get(l.id)); before.delete(l.id); } }
      }
      st.total = ready.length;
      const list = [];
      for (const { lead, url } of ready) {
        st.step = `Снимаю сайт: ${lead.name}`;
        list.push({ plan: flyerPlan(lead, { url, until }), shot: await shotOf(lead.demo) });
        st.done++;
      }
      st.step = 'Собираю PDF';
      const s = d.store.settings(), fonts = d.fonts(), stamp = Date.now();
      const flyers = list.length ? await d.pdf(flyersHtml(list, s, { color, per, fonts }), 'raid-flyers') : '';
      const route = await d.pdf(routeHtml(leads, { title, fonts, printed: new Set(ready.map((x) => x.lead.id)) }), 'raid-route');
      before.clear();
      st.result = { flyers: flyers && `${flyers}?t=${stamp}`, route: `${route}?t=${stamp}`, count: list.length, sheets: Math.ceil(list.length / per), until, color, skipped, ids: ready.map((x) => x.lead.id) };
    } catch (e) {
      st.error = e.message;
    } finally {
      // PDF не вышел: листовок нет, держать демо незачем
      for (const [id, was] of before) setFlyer(id, was);
      st.running = false;
      st.step = '';
    }
  }

  return {
    view,
    start(ids, opts) {
      if (st.running) throw Object.assign(new Error('Листовки уже собираются'), { code: 409 });
      Object.assign(st, { running: true, step: 'Начинаю', done: 0, total: ids.length, result: null, error: '' });
      build(ids, opts);
      return view();
    },
  };
}
