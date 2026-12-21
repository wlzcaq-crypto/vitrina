// Снимки демо для бота, когда компьютер выключен. Сборщик на Vercel сам сайт снять не может,
// поэтому программа понемногу, в свободное время, делает снимки и кладёт их в базу сборщика.
// На демо остаётся пометка demo.shotHub: время сохранения того демо, чей снимок уже лежит в сборщике.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as relay from './hubrelay.js';
import { status as botStatus } from './tgbot.js';

const KEEP = 300; // около 0,3 МБ на демо, в бесплатной базе 256 МБ
const PER_TICK = 3;

/** Кому нужен новый снимок: самые свежие демо, у которых в сборщике снимка нет или он от прежнего вида. */
export function shotQueue(leads, keep = KEEP) {
  return leads
    .filter((l) => l.demo?.slug && l.demo.config && l.status !== 'rejected')
    .sort((a, b) => (b.demo.savedAt || 0) - (a.demo.savedAt || 0))
    .slice(0, keep)
    .filter((l) => l.demo.shotHub !== (l.demo.savedAt || 1));
}
/** Чьи снимки из сборщика пора убрать, чтобы база не переполнилась. */
export function shotExtra(leads, keep = KEEP) {
  const marked = leads.filter((l) => l.demo?.shotHub);
  return marked.sort((a, b) => (b.demo.savedAt || 0) - (a.demo.savedAt || 0)).slice(keep);
}

export function createShotSync({ makeShots, fresh, busy, browser }) {
  let running = false, checked = false, timer = null;
  const failed = new Map(); // id → savedAt: не вышло, повторим после следующего запуска или правки демо

  async function tick() {
    if (running || busy() || !botStatus().shots) return 0;
    running = true;
    let done = 0;
    try {
      if (!checked) {
        // базу сборщика могли создать заново: верим только тому, что в ней правда лежит
        const marked = store.allLeads().filter((l) => l.demo?.shotHub).map((l) => l.id);
        const have = await relay.haveShots(marked);
        for (const id of marked) if (!have.has(id)) store.markDemo(id, { shotHub: 0 });
        checked = true;
      }
      const extra = shotExtra(store.allLeads());
      if (extra.length) {
        await relay.dropShots(extra.map((l) => l.id));
        for (const l of extra) store.markDemo(l.id, { shotHub: 0 });
      }
      const list = shotQueue(store.allLeads()).filter((l) => failed.get(l.id) !== l.demo.savedAt).slice(0, PER_TICK);
      if (!list.length) return 0;
      const br = await browser();
      const wasOpen = br?.isOpen?.();
      for (const l of list) {
        if (busy()) break;
        const at = l.demo.savedAt || 1;
        try {
          const file = (n) => path.join(store.SITES_DIR, l.demo.slug, n);
          if (!fresh(l.demo) || !fs.existsSync(file('shot-desktop.jpg'))) await makeShots(l.id);
          await relay.saveShot(l.id, { phone: fs.readFileSync(file('shot-phone.jpg')), desktop: fs.readFileSync(file('shot-desktop.jpg')) });
          if ((store.getLead(l.id)?.demo?.savedAt || 1) === at) store.markDemo(l.id, { shotHub: at });
          done++;
        } catch (e) {
          failed.set(l.id, l.demo.savedAt);
          console.warn('Снимок демо для бота:', e.message);
        }
      }
      // браузер открывали только ради снимков: закрываем, чтобы не висел в памяти
      if (!wasOpen && !busy()) await br?.closeIfIdle?.();
    } catch (e) {
      console.warn('Снимки демо для бота:', e.message);
    } finally {
      running = false;
    }
    return done;
  }
  return {
    tick,
    start() {
      timer ||= setInterval(() => tick().catch(() => {}), Number(process.env.VITRINA_SHOT_EVERY) || 60000);
      timer.unref?.();
    },
  };
}
