// «Демо всем»: несколько заведений одной кнопкой, по несколько сразу, в фоне.
// Сайты собираются параллельно (сколько сразу, решает slots), видео пишется строго по одному:
// для него нужна вкладка браузера, и вторая запись только замедлила бы первую.
import os from 'node:os';
import { createSlots } from './slots.js';

export const DEMO_MAX = 5;
/** Настройка: 0 (программа решает сама) или от 1 до 5 */
export const cleanParallel = (n) => Math.min(DEMO_MAX, Math.max(0, Math.round(Number(n)) || 0));
/** Сколько демо собирать сразу на этом компьютере */
export const demoParallel = (n, { cores = os.cpus().length, mem = os.totalmem() } = {}) =>
  cleanParallel(n) || (cores <= 4 || mem < 7.5e9 ? 2 : 3);

const LIMIT_RE = /\b(429|529|503)\b|rate.?limit|too many requests|quota|overloaded|слишком много запросов|лимит запросов/i;
const MONEY_RE = /insufficient|balance|billing|credit|баланс|средств/i;
/** Нейросеть просит подождать (а не закончились деньги): есть смысл повторить */
export const aiBusy = (msg) => LIMIT_RE.test(msg || '') && !MONEY_RE.test(msg || '');

const FINAL = ['ok', 'skip', 'err'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * d: getLead, settings, hasAi, enrich(lead), compose(lead, { regenerate, ai }), save(lead, config, { publish, publisher }),
 * publishers { plain, checked }, verifiedUrl(demo), record(lead, modes), videoBusy(), videoModes, videoState(), slots.
 */
export function createBulkDemo(d, { retryWaits = [15000, 35000], poll = 1500 } = {}) {
  const st = { items: [], active: 0, open: 0, startedAt: 0, finishedAt: 0, cancel: false };
  const slots = d.slots || createSlots(2);
  const videoLane = createSlots(1);
  const texts = createSlots(DEMO_MAX); // нейросеть упёрлась в лимит: остальные тексты пишем по одному
  const running = () => st.open > 0;

  const view = () => {
    const v = d.videoState?.();
    return {
      running: running(),
      stopping: running() && st.cancel,
      parallel: slots.limit,
      startedAt: st.startedAt,
      finishedAt: st.finishedAt,
      total: st.items.length,
      done: st.items.filter((x) => FINAL.includes(x.state)).length,
      items: st.items.map(({ id, name, state, step, error, url }) => ({ id, name, state, step, error, url })),
      video: v?.id ? { id: v.id, mode: v.mode, p: Math.round(v.p * 100) } : null,
    };
  };

  // Лимит запросов у нейросети: ждём и повторяем, иначе вместо живых текстов на сайт попал бы шаблон
  function compose(it, lead, ai) {
    return texts.run(async () => {
      let r = await d.compose(lead, { regenerate: true, ai });
      for (const ms of retryWaits) {
        if (!aiBusy(r.aiError) || st.cancel) break;
        texts.limit = 1;
        it.step = 'Нейросеть просит подождать, повторю';
        await sleep(ms);
        it.step = 'Нейросеть пишет тексты';
        r = await d.compose(lead, { regenerate: true, ai });
      }
      return r;
    });
  }

  async function assemble(it) {
    const o = it.opts, s = d.settings();
    let lead = d.getLead(it.id);
    if (!lead) return void Object.assign(it, { state: 'skip', step: 'Нет в базе' });
    const publisher = o.verifyPublic ? d.publishers.checked : d.publishers.plain;
    const has = !!lead.demo?.slug;
    const did = [];
    let failed = '';
    const save = async (config) => {
      const saved = await d.save(lead, config, { publish: !!o.publish, publisher });
      lead = saved.lead || lead;
      if (!saved.publishError) return true;
      it.error = 'Vercel: ' + saved.publishError;
      if (o.verifyPublic) failed = saved.publishError;
      return false;
    };
    if (!has || o.rebuild) {
      // товары, цены и фото с карт, как при первом открытии конструктора
      if (!lead.detailsAt && !(lead.goods || []).length && lead.source === '2gis' && s.dgisKey) {
        it.step = 'Подтягиваю прайс и фото с карт';
        try { await d.enrich(lead); lead = d.getLead(it.id) || lead; } catch {}
      }
      it.step = o.ai && d.hasAi(s) ? 'Нейросеть пишет тексты' : 'Собираю сайт';
      const r = await compose(it, lead, !!o.ai);
      if (!d.getLead(it.id)) return void Object.assign(it, { state: 'skip', step: 'Карточку удалили' });
      if (r.aiError) it.error = 'ИИ: ' + r.aiError;
      it.step = o.publish && s.vercelToken ? 'Сохраняю и публикую' : 'Сохраняю';
      const live = await save(r.config);
      did.push(has ? 'пересобрано' : 'демо готово');
      if (o.publish && lead.demo?.publishedUrl && live) did.push('опубликовано');
    } else if (o.publish && !(o.verifyPublic ? d.verifiedUrl(lead.demo) : lead.demo.publishedUrl) && s.vercelToken && lead.demo.config) {
      it.step = 'Публикую';
      if (await save(lead.demo.config)) did.push('опубликовано');
    }
    it.url = (o.verifyPublic ? d.verifiedUrl(lead.demo) : lead.demo?.publishedUrl) || (lead.demo?.slug ? `/demo/${lead.demo.slug}/` : '');
    return { lead, did, failed };
  }

  function record(it, r) {
    it.step = 'Ждёт записи видео';
    return videoLane.run(async () => {
      while (d.videoBusy() && !st.cancel) await sleep(poll); // идёт запись, которую начали из карточки
      if (st.cancel) return void r.did.push('видео не записано');
      it.step = 'Записываю видео';
      const modes = (it.opts.videoModes || d.videoModes).filter((x) => d.videoModes.includes(x));
      await d.record(d.getLead(it.id) || r.lead, modes);
      r.did.push('видео записано');
    });
  }

  function finish(it, { did, failed }) {
    if (failed) Object.assign(it, { state: 'err', step: 'Демо сохранено локально', error: 'Демо сохранено локально. ' + failed });
    else if (did.length) Object.assign(it, { state: 'ok', step: did.join(', ').replace(/^./, (c) => c.toUpperCase()) });
    else Object.assign(it, { state: 'skip', step: 'Демо уже было' });
  }

  async function one(it) {
    let r = null, freed = false;
    // место освобождаем сразу после сборки: пока пишется видео, собирается следующий сайт
    const free = () => { if (!freed) { freed = true; st.active--; pump(); } };
    try {
      r = await slots.run(() => {
        if (st.cancel) return void Object.assign(it, { state: 'skip', step: 'Отменено' });
        return assemble(it);
      });
      free();
      if (!r) return;
      if (it.opts.video) await record(it, r);
      finish(it, r);
    } catch (e) {
      Object.assign(it, r ? { state: 'err', step: 'Демо готово, видео не записалось', error: 'Видео: ' + e.message } : { state: 'err', step: 'Ошибка', error: e.message });
    } finally {
      free();
      if (--st.open === 0) st.finishedAt = Date.now();
    }
  }

  function pump() {
    for (const it of st.items) {
      if (it.state !== 'wait') continue;
      if (st.cancel) { Object.assign(it, { state: 'skip', step: 'Отменено' }); st.open--; continue; }
      if (st.active >= slots.limit) break;
      Object.assign(it, { state: 'work', step: 'Начинаю' });
      st.active++;
      one(it);
    }
    if (st.open === 0 && !st.finishedAt) st.finishedAt = Date.now();
  }

  return {
    view,
    get running() { return running(); },
    /** Запустить или добавить к тем, что уже собираются. leads: [{ id, name }]. Возвращает, сколько добавлено */
    add(leads, opts) {
      if (running() && st.cancel) throw Object.assign(new Error('Прошлая сборка ещё останавливается, попробуйте через минуту'), { code: 409 });
      if (!running()) { Object.assign(st, { items: [], cancel: false, startedAt: Date.now(), finishedAt: 0 }); texts.limit = DEMO_MAX; }
      const fresh = leads.filter((l) => !st.items.some((x) => x.id === l.id && !FINAL.includes(x.state)));
      st.items = st.items.filter((x) => !fresh.some((l) => l.id === x.id));
      st.items.push(...fresh.map((l) => ({ id: l.id, name: l.name, opts, state: 'wait', step: 'В очереди', error: '', url: '' })));
      st.open += fresh.length;
      pump();
      return fresh.length;
    },
    /** Начатые доделать, остальные не начинать */
    stop() {
      if (running()) { st.cancel = true; pump(); }
    },
  };
}
