// Съёмка личного видео для клиента по сценарию из lib/promo.js. Два прохода в браузере программы:
// 1) открываем демо как на телефоне, листаем и заполняем заявку, снимая каждый кадр (заявка никуда не уходит);
// 2) рисуем ролик на холсте (public/js/promo-stage.js), вставляем кадры сайта в телефон и кодируем в MP4.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { withPage, MOBILE_UA, SETTLE, VCLOCK, ENCODER } from './printer.js';

const VIEW = { width: 360, height: 700 }; // ×2 = 720×1400, ровно экран телефона в ролике
const FPS = 60;

// Нажатие «Отправить» на демо открывает мессенджер: перехватываем и забираем готовый текст заявки
const CATCH = `(() => {
  window.__sent = null;
  const keep = (x) => { window.__sent = { ...(window.__sent || {}), ...x }; };
  window.open = (u) => { try { const q = new URL(String(u), location.href); keep({ url: q.href, ...(q.searchParams.get('text') ? { text: q.searchParams.get('text') } : {}) }); } catch (e) {} return null; };
  const clip = { writeText: async (t) => keep({ text: String(t) }) };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => clip }); } catch (e) {}
  addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a && !/^#/.test(a.getAttribute('href'))) e.preventDefault(); }, true);
})();`;

const HELPERS = `(() => {
  const seen = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  window.__pr = {
    el(sel) { return [...document.querySelectorAll(sel)].find(seen) || null; },
    box(sel) { const e = this.el(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top + scrollY, h: r.height }; },
    busy() { return document.getAnimations().some((a) => { try { const e = a.effect.getComputedTiming().endTime; return e === Infinity || Number(a.currentTime) < Number(e); } catch (x) { return false; } }); },
  };
  return true;
})()`;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Проход 1: сайт на телефоне. Кадры пишет в dir. Возвращает { seconds, frames: [номер файла на каждый кадр], marks, taps, message, via } */
export async function recordSite(url, dir, { gallery = true, onProgress = () => {}, timeout = 40000 } = {}) {
  return withPage(async (page) => {
    await page.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 2, mobile: true });
    await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await page.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: VCLOCK + CATCH });
    const out = { frames: [], marks: [], taps: [], message: '', via: '' };
    let y = 0, saved = 0;
    const now = () => out.frames.length / FPS;
    const js = (code, ms = 15000) => page.evaluate(code, { timeout: ms });
    const S = JSON.stringify;

    const frame = async (still = false) => {
      // ничего не движется: повторяем прошлый кадр, это в разы ускоряет съёмку пауз
      if (still && saved) { out.frames.push(saved - 1); return; }
      await js(`__vt.step(${1000 / FPS}, ${y})`);
      const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true }, 30000);
      await fs.promises.writeFile(path.join(dir, `${saved}.jpg`), Buffer.from(r.data, 'base64'));
      out.frames.push(saved++);
      if (saved % 15 === 0) onProgress(Math.min(0.99, now() / 21));
    };
    const hold = async (sec) => {
      const n = Math.round(sec * FPS);
      let still = false;
      for (let i = 0; i < n; i++) {
        if (!still && i > 6 && i % 6 === 0) still = !(await js('__pr.busy()'));
        await frame(still);
      }
    };
    const moveTo = async (to, sec) => {
      const max = await js('Math.max(0, document.documentElement.scrollHeight - innerHeight)');
      const from = y, end = Math.round(Math.min(max, Math.max(0, to)));
      if (Math.abs(end - from) < 6) return;
      const n = Math.round((sec || Math.min(1.5, Math.max(0.6, Math.abs(end - from) / 1500))) * FPS);
      for (let i = 1; i <= n; i++) { y = Math.round(from + (end - from) * ease(i / n)); await frame(); }
    };
    const box = (sel) => js(`__pr.box(${S(sel)})`);
    const mark = (id) => { if (out.marks.at(-1)?.id !== id) out.marks.push({ id, at: now() }); };
    // нажать: сначала подвести элемент в середину экрана
    const tap = async (sel, after = 0.55) => {
      let b = await box(sel);
      if (!b) return false;
      if (b.y < 130 || b.y > VIEW.height - 190) { await moveTo(b.top - VIEW.height * 0.45, 0.7); b = await box(sel); if (!b) return false; }
      out.taps.push({ at: now() + 0.22, x: b.x, y: b.y });
      await hold(0.22);
      await js(`(() => { const e = __pr.el(${S(sel)}); if (e) e.click(); return !!e; })()`);
      // страница могла подвинуться сама: дальше листаем от настоящего места
      for (let i = 0; i < 3; i++) await frame();
      await hold(after);
      return true;
    };
    const type = async (sel, text, sec) => {
      let b = await box(sel);
      if (!b) return false;
      if (b.y < 130 || b.y > VIEW.height - 230) await moveTo(b.top - VIEW.height * 0.5, 0.6);
      const n = Math.round(sec * FPS);
      let was = 0;
      for (let i = 1; i <= n; i++) {
        const k = Math.ceil((i / n) * text.length);
        if (k !== was) await js(`(() => { const e = __pr.el(${S(sel)}); e.value = ${S(text.slice(0, k))}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await frame(k === was);
        was = k;
      }
      return true;
    };

    try {
      await page.navigate(url, { timeout });
      // плашка «Демо-версия» нужна на самой ссылке, а в ролике об этом говорит последняя сцена.
      // Мастеров-заглушек с пометкой «нет фото» в ролике тоже не показываем
      await js(HELPERS + `; (() => { const b = document.querySelector('.ribbon button'); if (b) b.click(); document.querySelectorAll('[data-msbox]').forEach((m) => { if (m.querySelector('.stub')) m.style.display = 'none'; }); document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; }); return true; })()`);
      await js(SETTLE, 25000).catch(() => {});
      await js('scrollTo(0,0); __vt.start()');

      mark('hero');
      await hold(2.6);

      const cart = !!(await js(`!!document.querySelector('[data-order]') && !!document.querySelector('[data-add]')`));
      const sv = await box('#services');
      if (sv) {
        await moveTo(sv.top - 8, 1.2);
        mark('services');
        await hold(1.6);
        if (sv.h > VIEW.height * 1.3) { await moveTo(y + VIEW.height * 0.55, 0.9); await hold(1); }
        if (cart) {
          // кафе и пекарня: кладём две позиции в заказ
          await js(`(() => { const r = [...document.querySelectorAll('[data-add]')].filter((e) => { const b = e.getBoundingClientRect(); return b.top > 120 && b.bottom < innerHeight - 110; }); [r[0], r[1]].forEach((e, i) => e && e.setAttribute('data-pr', i)); return r.length; })()`);
          mark('cart');
          await tap('[data-pr="0"]', 0.6);
          await tap('[data-pr="1"]', 0.8);
        }
      }
      const ga = await box('#gallery');
      const bk = await box('#booking [data-bf]');
      // фото показываем, если ролик и без них не длинный (нет сцены с проблемой) и они по дороге к заявке
      if (gallery && ga && !cart && await js(`document.querySelectorAll('#gallery img').length >= 2 && [...document.querySelectorAll('#gallery img')].slice(0, 2).every((i) => i.naturalWidth > 0)`) && (!bk || ga.top < bk.top)) {
        await moveTo(ga.top - 8, 1.1);
        mark('gallery');
        await hold(1.3);
      }
      if (bk) {
        await moveTo(bk.top - 30, 1.3);
        mark(cart ? 'cart' : 'booking');
        await hold(0.6);
        if (!cart && (await tap('#booking [data-spc]', 0.45))) await tap('#booking .sp-it', 0.6);
        else if (!cart) await tap('#booking .sp-it', 0.6);
        await tap('#booking [data-days] .chip:nth-child(2)', 0.3);
        await js(`(() => { const t = [...document.querySelectorAll('#booking [data-time]')]; const e = t[Math.floor(t.length / 2)]; if (e) e.setAttribute('data-pr-time', ''); return true; })()`);
        await tap('#booking [data-pr-time]', 0.35);
        await type('#booking [name=name]', 'Анна', 0.5);
        await type('#booking [name=phone]', '+7 900 000-00-00', 0.8);
        if (await tap('#booking [data-send]', 0.45)) {
          const ok = await box('#booking .bf-ok b');
          if (ok) await moveTo(ok.top - VIEW.height * 0.4, 0.5);
          await hold(0.9);
          const sent = (await js('window.__sent')) || {};
          out.message = String(sent.text || '').trim().slice(0, 900);
          out.via = /wa\.me|whatsapp/i.test(sent.url || '') ? 'WhatsApp' : /t\.me|telegram/i.test(sent.url || '') ? 'Telegram' : /max\.ru/i.test(sent.url || '') ? 'MAX' : /vk\.(me|com|ru)/i.test(sent.url || '') ? 'ВК' : '';
        }
      } else await hold(0.8);
      out.seconds = now();
      onProgress(1);
      return out;
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    }
  });
}

/** Проход 2: рисуем ролик и кодируем. stageUrl: адрес promo.html этой же программы */
export async function renderPromo(stageUrl, { plan, clip, dir, images = {}, muxerSrc, bitrate = 3.5e6, onProgress = () => {} }) {
  return withPage(async (page) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 1, mobile: false });
    await page.navigate(stageUrl);
    if (!(await page.waitFor('window.promoReady === true', { timeout: 15000 }))) throw new Error('Не открылась страница сборки видео');
    const { frames, ...info } = clip;
    const st = await page.evaluate(`promo.init(${JSON.stringify(plan)}, ${JSON.stringify(info)}, ${JSON.stringify(images)})`, { timeout: 40000 });
    await page.evaluate(muxerSrc + '\n;window.Mp4Muxer = Mp4Muxer;' + ENCODER + ';true');
    const codec = await page.evaluate(`__enc.init(1080, 1920, ${FPS}, ${bitrate})`);
    const total = Math.round(st.seconds * FPS), at = Math.round(st.siteAt * FPS);
    let cur = -1;
    for (let i = 0; i < total; ) {
      const n = frames[Math.min(frames.length - 1, Math.max(0, i - at))];
      const shot = n === cur ? '' : (await fs.promises.readFile(path.join(dir, `${n}.jpg`))).toString('base64');
      cur = n;
      // сколько следующих кадров можно нарисовать с этой же картинкой сайта за один вызов
      let k = 1;
      while (i + k < total && k < 30 && frames[Math.min(frames.length - 1, Math.max(0, i + k - at))] === n) k++;
      await page.evaluate(`(async () => { ${shot ? `await promo.setClipFrame(${JSON.stringify(shot)});` : ''} for (let i = ${i}; i < ${i + k}; i++) { promo.draw(i / ${FPS}); await __enc.addImage(promo.canvas, i); } return true; })()`, { timeout: 60000 });
      i += k;
      onProgress(i / total);
    }
    const size = await page.evaluate('__enc.finish()', { timeout: 120000 });
    const parts = [], step = 1 << 20;
    for (let from = 0; from < size; from += step) parts.push(Buffer.from(await page.evaluate(`__enc.chunk(${from}, ${step})`), 'base64'));
    return { mp4: Buffer.concat(parts), codec, seconds: total / FPS, width: 1080, height: 1920, scenes: st.scenes, marks: clip.marks.map((m) => m.id), order: !!clip.message };
  });
}

// Фото заведения с карт: в ролик оно попадает уже скачанным. Не скачалось, снимаем без фото
export async function photoData(url) {
  if (!url) return '';
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp|avif)$/.test(type)) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > 200 && buf.length < 12e6 ? `data:${type};base64,${buf.toString('base64')}` : '';
  } catch {
    return '';
  }
}

/** Весь ролик целиком. onProgress(доля 0..1, что сейчас делаем) */
export async function makePromo({ demoUrl, stageUrl, plan, shotFile = '', muxerSrc, onProgress = () => {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-promo-'));
  try {
    const images = { photo: await photoData(plan.photo), shot: shotFile && fs.existsSync(shotFile) ? 'data:image/jpeg;base64,' + fs.readFileSync(shotFile).toString('base64') : '' };
    const clip = await recordSite(demoUrl, dir, { gallery: !plan.problem, onProgress: (p) => onProgress(p * 0.7, 'Снимаю сайт') });
    return await renderPromo(stageUrl, { plan, clip, dir, images, muxerSrc, onProgress: (p) => onProgress(0.7 + p * 0.3, 'Собираю ролик') });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
