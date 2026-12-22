// Съёмка личного видео для клиента по сценарию из lib/promo.js. Два прохода в браузере программы:
// 1) открываем демо как на телефоне, листаем и заполняем заявку, снимая каждый кадр (заявка никуда не уходит);
// 2) рисуем ролик на холсте (public/js/promo-stage.js), вставляем кадры сайта в телефон и кодируем в MP4.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { withPage, MOBILE_UA, SETTLE, VCLOCK, ENCODER } from './printer.js';

const VIEW = { width: 360, height: 620 };
const SCALE = 2.4; // 864×1488, ровно экран телефона в ролике: кадр сайта не растягивается и остаётся резким
const FPS = 60;
const CUT = 0.8; // столько длится смена экрана, столько же её рисует promo-stage.js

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

// Шаги прокрутки по кадрам. Браузер листает только на целые точки, поэтому и шаги целые: плавный разгон 1, 2, 3, 4,
// ровный ход по 5 точек на кадр (300 в секунду, текст успевают прочитать) и такое же торможение. Дробная скорость
// давала шаги то 7, то 8 точек, и сайт в ролике дрожал.
export function scrollSteps(dist, { top = 5, each = 5 } = {}) {
  let left = Math.round(Math.abs(dist)), v = top;
  const ramp = (n) => each * n * (n - 1); // путь разгона и торможения вместе
  while (v > 1 && ramp(v) + v > left) v--;
  const up = [];
  for (let s = 1; s < v; s++) for (let i = 0; i < each; i++) up.push(s);
  left -= ramp(v);
  const down = [...up].reverse(), rest = left % v;
  // остаток встаёт в торможение к шагам своего размера и потому не заметен
  if (rest) down.splice(down.indexOf(rest), 0, rest);
  return [...up, ...Array(Math.floor(left / v)).fill(v), ...down].map((s) => s * Math.sign(dist));
}

// Листаем страницу заранее, чтобы все блоки уже появились: в кадре они не выскакивают посреди прокрутки.
// Полупрозрачное окно «Заявка готова» размывает фон, а на снимке размытия нет и сквозь него видна форма: делаем его плотным
const PREPARE = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const css = document.createElement('style');
  css.textContent = '.bf-ok{background:var(--surface)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}html{scroll-behavior:auto!important;overflow-anchor:none!important}::-webkit-scrollbar{display:none!important}';
  document.head.append(css);
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.6) { scrollTo(0, y); await wait(90); }
  await wait(1300);
  scrollTo(0, 0);
  await wait(500);
  return true;
})()`;

/** Проход 1: сайт на телефоне. Кадры пишет в dir. Возвращает { seconds, frames: [номер файла на каждый кадр], marks, taps, cuts, message } */
export async function recordSite(url, dir, { onProgress = () => {}, timeout = 40000 } = {}) {
  return withPage(async (page) => {
    await page.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: SCALE, mobile: true });
    await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await page.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: VCLOCK + CATCH });
    const out = { frames: [], marks: [], taps: [], cuts: [], message: '' };
    let y = 0, saved = 0;
    const now = () => out.frames.length / FPS;
    const js = (code, ms = 15000) => page.evaluate(code, { timeout: ms });
    const S = JSON.stringify;

    const frame = async (still = false) => {
      // ничего не движется: повторяем прошлый кадр, это в разы ускоряет съёмку пауз
      if (still && saved) { out.frames.push(saved - 1); return; }
      await js(`__vt.step(${1000 / FPS}, ${y})`);
      const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 98, optimizeForSpeed: true }, 30000);
      await fs.promises.writeFile(path.join(dir, `${saved}.jpg`), Buffer.from(r.data, 'base64'));
      out.frames.push(saved++);
      if (saved % 15 === 0) onProgress(Math.min(0.99, now() / 24));
    };
    const hold = async (sec) => {
      const n = Math.round(sec * FPS);
      let still = false;
      for (let i = 0; i < n; i++) {
        if (!still && i > 6 && i % 6 === 0) still = !(await js('__pr.busy()'));
        await frame(still);
      }
    };
    const moveTo = async (to) => {
      const max = await js('Math.max(0, document.documentElement.scrollHeight - innerHeight)');
      const end = Math.round(Math.min(max, Math.max(0, to)));
      if (Math.abs(end - y) < 6) return;
      for (const d of scrollSteps(end - y)) { y += d; await frame(); }
    };
    // к далёкому блоку не пролистываем полсайта: старый экран уезжает, новый приезжает за ним (рисует promo-stage.js).
    // Пока новый экран не успокоился, кадры не снимаем, поэтому он приезжает уже готовым
    const goTo = async (to) => {
      if (Math.abs(to - y) <= VIEW.height * 0.6) return moveTo(to);
      const max = await js('Math.max(0, document.documentElement.scrollHeight - innerHeight)');
      const bar = () => js(`(() => { const e = document.querySelector('.mbar.show'); return e ? Math.max(0, innerHeight - e.getBoundingClientRect().top) : 0; })()`);
      const was = await bar(), dir = to > y ? 1 : -1;
      y = Math.round(Math.min(max, Math.max(0, to)));
      for (let i = 0; i < 50; i++) await js(`__vt.step(${1000 / FPS}, ${y})`);
      const now = await bar();
      out.cuts.push({ i: out.frames.length, dir, bar: was && now ? now : 0 });
      await frame();
      await hold(CUT);
    };
    const box = (sel) => js(`__pr.box(${S(sel)})`);
    const mark = (id) => { if (out.marks.at(-1)?.id !== id) out.marks.push({ id, at: now() }); };
    // нажать: сначала подвести элемент в середину экрана
    const tap = async (sel, after = 0.55) => {
      let b = await box(sel);
      if (!b) return false;
      if (b.y < 110 || b.y > VIEW.height - 170) { await moveTo(b.top - VIEW.height * 0.4); b = await box(sel); if (!b) return false; }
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
      if (b.y < 130 || b.y > VIEW.height - 230) await moveTo(b.top - VIEW.height * 0.4);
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
      await js(PREPARE, 30000).catch(() => {});
      await js('scrollTo(0,0); __vt.start()');

      mark('hero');
      await hold(2.2);
      await moveTo(230);
      await hold(0.7);

      const cart = !!(await js(`!!document.querySelector('[data-order]') && !!document.querySelector('[data-add]')`));
      const sv = await box('#services');
      if (sv) {
        mark('services');
        // у некоторых шаблонов заголовок стоит у самого верха блока: оставляем над ним воздух
        const hd = await box('#services h2');
        await goTo(Math.min(sv.top + 2, hd ? hd.top - 36 : Infinity));
        await hold(1.7);
        if (sv.h > VIEW.height * 1.3) { await moveTo(y + VIEW.height * 0.55); await hold(1.3); }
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
      // фото показываем, если они по дороге к заявке
      if (ga && !cart && await js(`document.querySelectorAll('#gallery img').length >= 2 && [...document.querySelectorAll('#gallery img')].slice(0, 2).every((i) => i.naturalWidth > 0)`) && (!bk || ga.top < bk.top)) {
        mark('gallery');
        await goTo(ga.top + 2);
        await hold(1.9);
      }
      if (bk) {
        mark(cart ? 'cart' : 'booking');
        // корзина уже в самой форме, кнопка с ней закрывала бы поля
        await js(`(() => { const c = document.querySelector('.cart-fab'); if (c) c.style.display = 'none'; return true; })()`);
        await goTo(bk.top - 24);
        await hold(0.7);
        if (!cart && (await tap('#booking [data-spc]', 0.45))) await tap('#booking .sp-it', 0.6);
        else if (!cart) await tap('#booking .sp-it', 0.6);
        await tap('#booking [data-days] .chip:nth-child(2)', 0.3);
        await js(`(() => { const t = [...document.querySelectorAll('#booking [data-time]')]; const v = t.filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.right < innerWidth - 34; }); const e = v[v.length - 1] || t[0]; if (e) e.setAttribute('data-pr-time', ''); return true; })()`);
        await tap('#booking [data-pr-time]', 0.35);
        await type('#booking [name=name]', 'Анна', 0.5);
        await type('#booking [name=phone]', '+7 900 000-00-00', 0.8);
        // «Заявка готова» встаёт посередине видимой части формы: листать к ней назад не нужно
        const sb = await box('#booking [data-send]');
        if (sb && (sb.y < 110 || sb.y > VIEW.height - 170)) await moveTo(sb.top - VIEW.height * 0.45);
        await js(`(() => { const o = document.querySelector('#booking .bf-ok'), f = o && o.parentElement.getBoundingClientRect(); if (o) { o.style.placeContent = 'start center'; o.style.paddingTop = Math.max(32, 150 - f.top) + 'px'; } return true; })()`);
        if (await tap('#booking [data-send]', 0.2)) {
          // на демо открывается один мессенджер, а настоящий сайт подключим к любому удобному
          await js(`(() => { const p = document.querySelector('#booking .bf-ok p'); if (p) p.textContent = 'Открылся мессенджер с готовым сообщением. Осталось нажать «Отправить».'; return true; })()`);
          await hold(1.5);
          const sent = (await js('window.__sent')) || {};
          out.message = String(sent.text || '').trim().slice(0, 900);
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
export async function renderPromo(stageUrl, { plan, clip, dir, images = {}, muxerSrc, bitrate = 12e6, onProgress = () => {} }) {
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
      await page.evaluate(`(async () => { ${shot ? `await promo.setClipFrame(${JSON.stringify(shot)}, ${info.cuts.some((c) => c.i === i - at)});` : ''} for (let i = ${i}; i < ${i + k}; i++) { promo.draw(i / ${FPS}); await __enc.addImage(promo.canvas, i); } return true; })()`, { timeout: 60000 });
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
    const clip = await recordSite(demoUrl, dir, { onProgress: (p) => onProgress(p * 0.7, 'Снимаю сайт') });
    return await renderPromo(stageUrl, { plan, clip, dir, images, muxerSrc, onProgress: (p) => onProgress(0.7 + p * 0.3, 'Собираю ролик') });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
