// Снимки страниц и PDF через тот же браузер, которым программа ходит по картам (lib/browser/cdp.js).
// Вкладка открывается за краем экрана и закрывается сразу после снимка.
import * as cdp from './browser/cdp.js';

export const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// По одной вкладке за раз: параллельные вкладки делили бы одну пустую стартовую. Проверка сайтов (lib/sitecheck.js) встаёт в ту же очередь
let queue = Promise.resolve();
export function withPage(fn) {
  const run = queue.then(async () => {
    const page = await cdp.newPage();
    try {
      return await fn(page);
    } finally {
      await release(page);
    }
  });
  queue = run.catch(() => {});
  return run;
}

// Последнюю вкладку не закрываем: вместе с ней закрылся бы весь браузер (и поиск по картам)
async function release(page) {
  try {
    const { targetInfos } = await page.conn.send('Target.getTargets');
    if (targetInfos.filter((t) => t.type === 'page').length > 1) return await page.close();
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await page.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
    page.closed = true;
    page.conn.listeners.delete(page._listener);
    await page.conn.send('Target.detachFromTarget', { sessionId: page.sessionId }).catch(() => {});
  } catch {
    await page.close().catch(() => {});
  }
}

// ждём шрифты, картинки и iframe, потом даём анимациям появления доиграть
export const SETTLE = `(async () => {
  try { await document.fonts.ready; } catch {}
  const waitImg = (doc) => Promise.all([...doc.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 6000); })));
  await waitImg(document);
  for (const f of document.querySelectorAll('iframe')) {
    try {
      // сайт внутри рамки открыт в песочнице: заглянуть внутрь нельзя, но его загрузку браузер и так ждёт
      if (!f.contentDocument) continue;
      if (f.contentDocument.readyState !== 'complete') await new Promise((r) => { f.addEventListener('load', r, { once: true }); setTimeout(r, 8000); });
      await waitImg(f.contentDocument);
    } catch {}
  }
  await new Promise((r) => setTimeout(r, 1800));
  return true;
})()`;

/**
 * PNG-снимок страницы. width/height: размер окна, scale: плотность пикселей, mobile: как телефон.
 * fullHeight: снять страницу целиком (не больше maxHeight).
 */
export async function screenshot(url, { width = 1280, height = 800, scale = 1, mobile = false, fullHeight = false, maxHeight = 6000, timeout = 40000 } = {}) {
  return withPage(async (page) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) {
      await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    }
    await page.navigate(url, { timeout });
    await page.evaluate(SETTLE, { timeout: 20000 }).catch(() => {});
    let clip;
    if (fullHeight) {
      const h = await page.evaluate('Math.min(document.documentElement.scrollHeight, ' + maxHeight + ')').catch(() => height);
      clip = { x: 0, y: 0, width, height: Math.max(height, Number(h) || height), scale: 1 };
    }
    const r = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!fullHeight, ...(clip ? { clip } : {}) }, 30000);
    return Buffer.from(r.data, 'base64');
  });
}

/** JPEG поменьше для вставки в PDF. at: селектор блока, к которому прокрутить; нет такого блока, вернётся пусто */
export async function screenshotJpeg(url, opts = {}) {
  return withPage(async (page) => {
    const { width = 1280, height = 800, scale = 1, mobile = false, timeout = 40000, at = '' } = opts;
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
    await page.navigate(url, { timeout });
    await page.evaluate(SETTLE, { timeout: 20000 }).catch(() => {});
    if (at) {
      const ok = await page.evaluate(`(async () => { const e = document.querySelector(${JSON.stringify(at)}); if (!e) return false; window.scrollTo({ top: scrollY + e.getBoundingClientRect().top, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 1600)); return true; })()`).catch(() => false);
      if (!ok) return '';
    }
    const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 78 }, 30000);
    return 'data:image/jpeg;base64,' + r.data;
  });
}

/** PDF из страницы (A4, с фоном) */
export async function pdf(url, { timeout = 40000 } = {}) {
  return withPage(async (page) => {
    await page.navigate(url, { timeout });
    await page.evaluate(SETTLE, { timeout: 20000 }).catch(() => {});
    const r = await page.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 }, 60000);
    return Buffer.from(r.data, 'base64');
  });
}

// ───────── Видео-превью: сайт на телефоне, ровно 60 кадров в секунду ─────────
// Время на странице виртуальное: каждый кадр мы сами сдвигаем часы на 1/60 секунды,
// прокручиваем страницу и снимаем кадр. Поэтому видео плавное даже на слабом ПК.
// Кодирует сам браузер (WebCodecs, H.264), упаковка в MP4 библиотекой mp4-muxer.
export const VCLOCK = `(() => {
  if (window.__vt) return;
  const realNow = performance.now.bind(performance);
  const rRAF = window.requestAnimationFrame.bind(window), rCAF = window.cancelAnimationFrame.bind(window);
  let virt = false, now = 0, id = 1e6, q = [];
  performance.now = () => (virt ? now : realNow());
  window.requestAnimationFrame = (cb) => { if (!virt) return rRAF(cb); const i = ++id; q.push([i, cb]); return i; };
  window.cancelAnimationFrame = (i) => { const k = q.findIndex((x) => x[0] === i); if (k >= 0) q.splice(k, 1); else rCAF(i); };
  const frame = () => new Promise((r) => rRAF(() => r()));
  window.__vt = {
    start() {
      now = realNow(); virt = true;
      document.documentElement.style.scrollBehavior = 'auto';
      return document.documentElement.scrollHeight;
    },
    async step(dt, y) {
      window.scrollTo({ top: y, behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
      await frame(); // наблюдатели появления срабатывают в настоящем кадре
      now += dt;
      const cur = q.splice(0);
      for (const [, cb] of cur) { try { cb(now); } catch (e) {} }
      for (const a of document.getAnimations()) {
        if (a.timeline !== document.timeline) continue; // привязанные к прокрутке двигает сама прокрутка
        try {
          if (!a.__vt) { a.__vt = 1; a.__t = Number(a.currentTime) || 0; a.pause(); }
          a.__t += dt; a.currentTime = a.__t;
        } catch (e) {}
      }
      await frame();
      return true;
    },
  };
})();`;

export const ENCODER = `(() => {
  if (window.__enc) return;
  let muxer, ve, err = null, out = null;
  window.__enc = {
    async init(w, h, fps, bitrate = 6e6) {
      const tries = [['avc1.64002A', 'avc'], ['avc1.4D002A', 'avc'], ['avc1.42002A', 'avc'], ['vp09.00.41.08', 'vp9']];
      let pick = null;
      for (const [codec, kind] of tries) {
        const cfg = { codec, width: w, height: h, bitrate, framerate: fps, ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
        try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) { pick = [cfg, kind]; break; } } catch (e) {}
      }
      if (!pick) throw new Error('Браузер не умеет кодировать видео. Обновите Edge или Chrome');
      muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: pick[1], width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
      ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (err = e) });
      ve.configure(pick[0]);
      this.fps = fps;
      return pick[0].codec;
    },
    async add(b64, i) {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin], { type: 'image/jpeg' }));
      try { return await this.addImage(bmp, i); } finally { bmp.close(); }
    },
    // картинка или холст (личное видео рисуется прямо на холсте)
    async addImage(src, i) {
      if (err) throw err;
      const us = 1e6 / this.fps;
      const f = new VideoFrame(src, { timestamp: Math.round(i * us), duration: Math.round(us) });
      ve.encode(f, { keyFrame: i % (this.fps * 2) === 0 });
      f.close();
      while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 5));
      return true;
    },
    async finish() {
      await ve.flush();
      if (err) throw err;
      muxer.finalize();
      out = new Uint8Array(muxer.target.buffer);
      return out.length;
    },
    chunk(from, size) {
      let s = '';
      const part = out.subarray(from, from + size);
      for (let i = 0; i < part.length; i += 0x8000) s += String.fromCharCode.apply(null, part.subarray(i, i + 0x8000));
      return btoa(s);
    },
  };
})();`;

const ease = (t) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2;

// Остановки прокрутки: начало каждого блока страницы, длинные блоки (прайс, галерея) по частям.
// На каждой остановке видео стоит, пока доигрывают анимации появления и видны услуги.
const STOPS = `(() => {
  const H = innerHeight, max = Math.max(0, document.documentElement.scrollHeight - H);
  const ys = [];
  const els = document.querySelectorAll('section, footer, [data-sec], .sec, main > div');
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.height < 140 || r.width < innerWidth * 0.5) continue;
    const top = r.top + scrollY;
    ys.push(top - H * 0.06);
    // длинный блок: ещё остановки через три четверти экрана
    for (let y = top + H * 0.72; y < top + r.height - H * 0.55; y += H * 0.72) ys.push(y);
  }
  const out = [];
  for (const y of ys.map((v) => Math.round(Math.min(max, Math.max(0, v)))).sort((a, b) => a - b)) {
    if (!out.length ? y > H * 0.3 : y - out[out.length - 1] > H * 0.4) out.push(y);
  }
  if (max > 0 && (!out.length || max - out[out.length - 1] > H * 0.25)) out.push(max);
  return out;
})()`;

// План прокрутки: стоим на первом экране, потом от остановки к остановке с паузами.
// Если выходит длиннее maxSeconds, паузы и переезды пропорционально сжимаются.
function scrollPlan(stops, { speed, pause, hold, tail, maxSeconds }) {
  const segs = [];
  let y = 0;
  for (const s of stops) {
    const d = Math.abs(s - y);
    if (d < 4) continue;
    segs.push({ from: y, to: s, move: Math.max(0.7, d / speed), pause });
    y = s;
  }
  const total = () => hold + tail + segs.reduce((a, x) => a + x.move + x.pause, 0);
  const t0 = total();
  if (t0 > maxSeconds && segs.length) {
    const k = Math.max(0.35, (maxSeconds - hold - tail) / (t0 - hold - tail));
    for (const x of segs) { x.move *= k; x.pause *= k; }
  }
  return { segs, hold, seconds: total() };
}
function yAt(plan, t) {
  let at = plan.hold;
  if (t < at) return 0;
  let y = 0;
  for (const x of plan.segs) {
    if (t < at + x.move) return Math.round(x.from + (x.to - x.from) * ease((t - at) / x.move));
    at += x.move;
    y = x.to;
    if (t < at + x.pause) return y;
    at += x.pause;
  }
  return y;
}

// Экран телефона и экран компьютера
const DEVICES = {
  phone: { width: 390, height: 844, scale: 2, mobile: true, speed: 520, pause: 1.25, hold: 2.4, tail: 1.6, maxSeconds: 50, bitrate: 8e6 },
  desktop: { width: 1280, height: 720, scale: 1.5, mobile: false, speed: 620, pause: 1.4, hold: 2.6, tail: 1.6, maxSeconds: 45, bitrate: 12e6 },
};

/**
 * MP4 с прокруткой сайта, 60 кадров в секунду. device: 'phone' (вертикальное 780×1688) или 'desktop' (1920×1080).
 * Прокрутка неспешная, с остановками на каждом блоке, чтобы успевали анимации и было видно услуги.
 * muxerSrc: текст public/vendor/mp4-muxer.js. onProgress(0..1).
 */
export async function scrollVideo(url, { muxerSrc, device = 'phone', fps = 60, onProgress = () => {}, timeout = 40000, ...over } = {}) {
  const D = { ...(DEVICES[device] || DEVICES.phone), ...over };
  const { width, height, scale, mobile } = D;
  return withPage(async (page) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) {
      await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    }
    // окно за краем экрана тоже должно рисовать кадры
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await page.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: VCLOCK });
    try {
      await page.navigate(url, { timeout });
      await page.evaluate(SETTLE, { timeout: 20000 }).catch(() => {});
      await page.evaluate('window.scrollTo(0,0)');
      // кодировщик в отдельном мире: скрипты сайта его не видят и не мешают
      const { frameTree } = await page.send('Page.getFrameTree');
      const { executionContextId: ctx } = await page.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'vitrina-encoder', grantUniveralAccess: true });
      const inWorld = async (expression, t = 30000) => {
        const r = await page.send('Runtime.evaluate', { expression, contextId: ctx, returnByValue: true, awaitPromise: true }, t);
        if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'ошибка кодирования').slice(0, 300));
        return r.result?.value;
      };
      await inWorld(muxerSrc + '\n;window.Mp4Muxer = Mp4Muxer;' + ENCODER);
      const W = Math.round((width * scale) / 2) * 2, H = Math.round((height * scale) / 2) * 2;
      const codec = await inWorld(`__enc.init(${W}, ${H}, ${fps}, ${D.bitrate})`);

      const stops = (await page.evaluate(STOPS).catch(() => null)) || [];
      await page.evaluate('__vt.start()');
      const plan = scrollPlan(Array.isArray(stops) ? stops.map(Number).filter(Number.isFinite) : [], D);
      const total = Math.round(plan.seconds * fps);
      const dt = 1000 / fps;
      for (let i = 0; i < total; i++) {
        const y = yAt(plan, i / fps);
        await page.evaluate(`__vt.step(${dt}, ${y})`, { timeout: 15000 });
        const shot = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, optimizeForSpeed: true }, 30000);
        await inWorld(`__enc.add(${JSON.stringify(shot.data)}, ${i})`);
        if (i % 15 === 0) onProgress(i / total);
      }
      const size = await inWorld('__enc.finish()', 120000);
      const parts = [];
      const step = 1 << 20;
      for (let from = 0; from < size; from += step) parts.push(Buffer.from(await inWorld(`__enc.chunk(${from}, ${step})`), 'base64'));
      onProgress(1);
      return { mp4: Buffer.concat(parts), codec, frames: total, seconds: total / fps, width: W, height: H, device };
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    }
  });
}
