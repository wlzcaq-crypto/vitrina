import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { exec, execFile, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as store from './lib/store.js';
import { findPlace } from './lib/find-place.js';
import { decorate, availability, hostOf, checkSite, mergeMobile, normalizeContacts, emptyContacts, normPhone, hasMessenger, sanitizeContacts, mergeContacts, isBotHandle } from './lib/analyze.js';
import { GROUPS, EXCLUDE_RE, STATUSES, KIND_LABEL, PROVIDERS, SITE_FILTERS, detectKind, groupOfKind } from './lib/taxonomy.js';
import { writeMessage, templateMessage } from './lib/ai.js';
import { AI_PROVIDERS, AI_KEY_FIELDS, aiConfig, hasAi, pingAi, listModels, setAiGate } from './lib/aiprov.js';
import { unpublishFromVercel, pingVercel, slugify } from './lib/publish.js';
import { publishPublicDemo, publishToVercel } from './lib/publish-public.js';
import { createDemoLinks } from './lib/demo-links.js';
import { publicDemoProof, verifiedDemoUrl } from './lib/public-demo-record.js';
import { priceLevel } from './lib/sitegen/content.js';
import { nextDesign } from './lib/sitegen/autodesign.js';
import { renderSite } from './lib/sitegen/render.js';
import { APP_DIR, IS_EXE, readEmbedded } from './lib/paths.js';
import { followupMessage as plainFollowup, followupDue } from './lib/followup.js';
import { hotMessage } from './public/js/hot.js';
import { hotOf } from './public/js/today-rules.js';
import { createExpire, expireAt } from './lib/demo-expire.js';
import { createRaid, flyerLink, RAID_MAX } from './lib/raid.js';
import { dutyPatch } from './lib/duty.js';
import { callScript } from './lib/callscript.js';
import { normVariant } from './public/js/pitch.js';
import { cleanPay } from './public/js/pay.js';
import { cleanVideo } from './public/js/video-math.js';
import { auditPlan, auditHtml, auditMessage } from './lib/audit.js';
import { cleanDeal as dealOf, docFor } from './lib/docspec.js';
import { leadOps } from './lib/cloud/ops.js';
import { ownerOf } from './public/js/owner.js';
import { composeDemo } from './lib/demo-compose.js';
import { siteBrand, WHY as LOGO_WHY } from './lib/logo.js';
import { applyBrand } from './lib/sitegen/logo.js';
import { checkPhotos } from './lib/photo-check.js';
import { createBulkDemo, demoParallel, cleanParallel } from './lib/bulk-demo.js';
import { createSlots } from './lib/slots.js';
import { buildPack, packName } from './lib/leadpack.js';
import { buildHosting, hostName } from './lib/hosting.js';
import { siteOrigin } from './lib/hosting-search.js';
import { newOrder, orderDir, removeOrderDir } from './lib/order.js';
import { createCare } from './lib/care.js';
import { createScout, cleanScout } from './lib/scout.js';
import { DEFAULT_PRICELIST, cleanPricelist, pricelistOf, fontCss, cardHtml as priceCardHtml0, pdfHtml as pricePdfHtml0 } from './lib/pricelist.js';
// шрифт прайса прямо в странице: /demo/ отдаётся в песочнице, и внешний шрифт там не грузится
const priceFonts = () => fontCss((f) => { try { return readEmbedded('public/vendor/fonts/' + f) || fs.readFileSync(path.join(APP_DIR, 'public', 'vendor', 'fonts', f)); } catch { return null; } });
const priceCardHtml = (p, s) => priceCardHtml0(p, s, priceFonts());
const pricePdfHtml = (p, s) => pricePdfHtml0(p, s, priceFonts());
import { buildXlsx } from './lib/xlsx.js';
import { parseLeadTable } from './lib/import-table.js';
import { setupHub, checkHub, pullEvents, registerSite, notify as hubNotify, startHubLoop, refreshHubKeys } from './lib/hub.js';
import { withBeacon } from './lib/hubsrc.js';
import { wantOffer, withWantPreview } from './lib/want.js';
import { applyEdit } from './lib/edit.js';
import { planWords } from './lib/sitewords.js';
import { weakPoints } from './lib/weak.js';
import { pickQuotes, rateStaff } from './lib/sitegen/quotes.js';
import { promoPlan, promoLines, promoMessage, promoFresh, needsCheck } from './lib/promo.js';
import { record as marketRecord, competitors } from './lib/market.js';
import { createExtApi } from './lib/extapi.js';
import { createSiteFinder, needsSiteSearch, needsSiteRecheck, confirmedSite, recheckFound, recheckPatch, sitePatch, isFreePage } from './lib/findsite.js';
import { createOutreachApi, markSource, manualSource, autoQueue, holdsDemo, pauseSending, sendingNow, sendBusy } from './lib/outreach.js';
import { check as checkUpdate, updateApi, startUpdateLoop, REPO as UPDATE_REPO, install as installUpdate, status as updStatus } from './lib/updater.js';
import { accessInfo, appeal, check as checkAccess, forget as forgetInstall, deletionPending, isBlocked, isOff, offText, readMessage, rememberDeviceChoice, requestAccess, setKey, startUsage } from './lib/usage.js';
import { updateHold } from './lib/update-hold.js';
import { VERSION } from './lib/version.js';
import { startDiscord, refreshDiscord, discordStatus, stopDiscord } from './lib/discord.js';
import * as autostart from './lib/autostart.js';
import { createShotSync } from './lib/shotsync.js';
import { startBot, stopBot, restartBot, tgbotApi, event as botEvent, takeOffline } from './lib/tgbot.js';
import { assistantApi } from './lib/assistant.js';
// Для локальных тестов исполняемой сборки. Не разрешаем внешние запросы
// даже если в тестовую карточку случайно внесён интернет-адрес.
if (process.env.VITRINA_OFFLINE === '1') {
  const request = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input?.url || input);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Включён локальный режим');
    return request(input, { ...options, redirect: 'error' });
  };
}

// Корень исходников (при запуске из exe интерфейс и lib/sitegen отдаются из встроенных файлов)
const ROOT = APP_DIR;
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 4173;
// В сборке (Vitrina.exe) все модули уже внутри одного файла: esbuild подставляет true
const BUNDLED = typeof __VITRINA_BUNDLED__ !== 'undefined' && !!__VITRINA_BUNDLED__;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
const readBody = (req, max = 8e6) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let over = false;
    req.on('data', (c) => {
      if (over) return;
      size += c.length;
      if (size > max) {
        // дальше не копим: слишком большой запрос не должен съесть память
        over = true;
        chunks.length = 0;
        reject(new Error('Слишком большой запрос'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (over) return;
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('Некорректный JSON'));
      }
    });
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Сколько точек с таким названием в городе (поиск по Яндекс Картам). Ключ «название|город», живёт до перезапуска.
const chainCache = new Map();
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg || 'Превышено время ожидания')), ms))]);

// Несохранённые поля формы нейросети: проверить и загрузить модели до сохранения
const aiOver = (b = {}) => {
  const o = {};
  if (b.provider) o.provider = String(b.provider);
  if (typeof b.url === 'string' && b.url.trim()) o.url = b.url.trim();
  if (b.format) o.format = b.format === 'anthropic' ? 'anthropic' : 'openai';
  if (typeof b.model === 'string' && b.model.trim()) o.model = b.model.trim();
  if (typeof b.key === 'string' && b.key.trim()) o.key = b.key.trim();
  return o;
};

function publicSettings() {
  const s = store.settings();
  const mask = (v) => (v ? '•••• ' + v.slice(-4) : '');
  return {
    ...s,
    dgisKey: '',
    ...Object.fromEntries(AI_KEY_FIELDS.map((k) => [k, ''])),
    vercelToken: '',
    ghToken: '',
    tgToken: '',
    hubSecret: '',
    hubKeysHash: '',
    demoParallelAuto: demoParallel(0),
    has: { dgisKey: !!s.dgisKey, ...Object.fromEntries(AI_KEY_FIELDS.map((k) => [k, !!s[k]])), ai: hasAi(s), vercelToken: !!s.vercelToken, ghToken: !!s.ghToken, tgToken: !!s.tgToken, hub: !!(s.hubUrl && s.hubSecret) },
    masked: { dgisKey: mask(s.dgisKey), ...Object.fromEntries(AI_KEY_FIELDS.map((k) => [k, mask(s[k])])), vercelToken: mask(s.vercelToken), ghToken: mask(s.ghToken || ''), tgToken: mask(s.tgToken) },
    ai: { ...(({ key, ...c }) => c)(aiConfig(s)), providers: AI_PROVIDERS.map(({ id, name, keyField, format, url, model, keyUrl, ph }) => ({ id, name, keyField, format, url, model, keyUrl, ph })) },
  };
}

let videoBusy = false;
let searching = 0; // сколько поисков идёт прямо сейчас
const searches = new Set(); // они же с подписью, для экрана «Что запущено» в боте
// Для текста сообщения: конкуренты рядом с сайтом (из того, что поиск видел на картах)
const msgInfo = (lead) => {
  const d = withDemoInfo(lead);
  try { d.rivals = competitors(lead, { extra: store.allLeads() }); } catch { d.rivals = []; }
  return d;
};
const withDemoInfo = (lead) => ({ ...decorate(lead), followupAt: followupDue(lead, store.settings()), demoExpire: expireAt(lead, store.settings()) });

// ───────── модули других частей программы (грузим осторожно: сервер работает и без них) ─────────

const modCache = new Map();
const modFailed = new Set();
// Для сборки в exe: те же модули, но через статические import(), которые esbuild кладёт в бандл
const BUNDLED_MODULES = {
  'lib/providers/yandex.js': () => import('./lib/providers/yandex.js'),
  'lib/providers/dgisweb.js': () => import('./lib/providers/dgisweb.js'),
  'lib/providers/dgis.js': () => import('./lib/providers/dgis.js'),
  'lib/providers/demo.js': () => import('./lib/providers/demo.js'),
  'lib/enrich.js': () => import('./lib/enrich.js'),
  'lib/browser/cdp.js': () => import('./lib/browser/cdp.js'),
  'lib/printer.js': () => import('./lib/printer.js'),
  'lib/sitecheck.js': () => import('./lib/sitecheck.js'),
  'lib/promo-record.js': () => import('./lib/promo-record.js'),
  'lib/demoshot.js': () => import('./lib/demoshot.js'),
};
async function loadModule(rel) {
  if (modCache.has(rel)) return { mod: modCache.get(rel) };
  if (BUNDLED) {
    if (!BUNDLED_MODULES[rel]) return { error: 'модуль не входит в сборку', missing: true };
    try {
      const mod = await BUNDLED_MODULES[rel]();
      modCache.set(rel, mod);
      return { mod };
    } catch (e) {
      console.error(`Не загрузился ${rel}:`, e.message);
      return { error: e.message };
    }
  }
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return { error: 'модуль ещё не установлен', missing: true };
  try {
    // первая попытка без параметров, чтобы модуль был общим с другими импортами (один браузер на всех);
    // после ошибки пробуем свежую версию файла
    const url = pathToFileURL(file).href + (modFailed.has(rel) ? `?v=${fs.statSync(file).mtimeMs}` : '');
    const mod = await import(url);
    modCache.set(rel, mod);
    modFailed.delete(rel);
    return { mod };
  } catch (e) {
    modFailed.add(rel);
    console.error(`Не загрузился ${rel}:`, e.message);
    return { error: e.message };
  }
}
const PROVIDER_IDS = PROVIDERS.map((p) => p.id);
const providerFile = (id) => `lib/providers/${PROVIDERS.find((p) => p.id === id)?.file}`;
const providerName = (id) => PROVIDERS.find((p) => p.id === id)?.name || id;
const loadProvider = (id) => loadModule(providerFile(id));
const loadEnrich = () => loadModule('lib/enrich.js');
const loadBrowser = () => loadModule('lib/browser/cdp.js');
async function printer() {
  const { mod, error } = await loadModule('lib/printer.js');
  if (!mod) throw new Error(`Снимки и PDF недоступны: ${error}`);
  return mod;
}
// адрес этого сервера для браузера, который делает снимки и PDF
const selfUrl = (rel) => `http://127.0.0.1:${PORT}${rel}`;
const hold = updateHold({
  local: async (u, o = {}) => {
    const r = await fetch(selfUrl(u), o.method ? { method: o.method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o.body || {}) } : {});
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Ошибка ' + r.status);
    return j;
  },
  get: () => store.settings().updating,
  set: (x) => store.updateSettings({ updating: x }),
  version: VERSION,
});
const DOCS_DIR = () => {
  const d = path.join(store.SITES_DIR, '_docs');
  fs.mkdirSync(d, { recursive: true });
  return d;
};
// ───────── проверка сайтов на телефоне (lib/sitecheck.js) ─────────
const CHECKS_DIR = (id) => path.join(store.SITES_DIR, '_checks', String(id).replace(/[^\w-]/g, ''));
// одна проверка за раз: вручную из карточки или очередью «проверить все»
const sc = { running: false, stop: false, queue: [], total: 0, done: 0, current: null, step: '', errors: [], finished: [], startedAt: 0, endedAt: 0 };
let scChain = Promise.resolve();
async function runMobileCheck(id, onStep = () => {}) {
  const run = scChain.then(async () => {
    const lead = store.getLead(id);
    if (!lead) throw new Error('Лид не найден');
    const website = sanitizeContacts(lead.contacts).website;
    if (!website) throw new Error('У заведения нет сайта');
    const { mod, error } = await loadModule('lib/sitecheck.js');
    if (!mod) throw new Error(`Проверка на телефоне недоступна: ${error}`);
    onStep('Проверяю адрес сайта');
    let site = lead.site;
    if (!site || Date.now() - (site.checkedAt || 0) > 864e5) site = await checkSite(website).catch(() => lead.site);
    const mobile = await mod.mobileCheck(website, { shotsDir: CHECKS_DIR(id), shotsUrl: `/demo/_checks/${CHECKS_DIR(id).split(path.sep).pop()}`, onStep });
    const fresh = store.getLead(id);
    if (!fresh) throw new Error('Лид удалён во время проверки');
    // пока проверяли, сайт в карточке поменяли: результат не про него
    if ((sanitizeContacts(fresh.contacts).website || '') !== website) throw new Error('Сайт в карточке поменялся во время проверки');
    return store.patchLead(id, { mobile, site: mergeMobile(site, mobile) });
  });
  scChain = run.catch(() => {});
  return run;
}
async function scLoop() {
  if (sc.running) return;
  Object.assign(sc, { running: true, stop: false, startedAt: Date.now(), endedAt: 0 });
  try {
    while (sc.queue.length && !sc.stop) {
      const id = sc.queue.shift();
      const l = store.getLead(id);
      sc.current = l ? { id, name: l.name } : null;
      sc.step = '';
      if (!l) { sc.done++; continue; }
      try {
        await runMobileCheck(id, (t) => (sc.step = t));
      } catch (e) {
        sc.errors.push({ id, name: l.name, error: e.message });
      }
      sc.done++;
      sc.finished.push({ id, at: Date.now() });
      if (sc.finished.length > 500) sc.finished.splice(0, 100);
    }
  } finally {
    Object.assign(sc, { running: false, current: null, step: '', endedAt: Date.now(), queue: sc.stop ? [] : sc.queue });
  }
}
const scStatus = (since = 0) => ({
  running: sc.running, total: sc.total, done: sc.done, left: sc.queue.length, current: sc.current, step: sc.step,
  errors: sc.errors.slice(-20), startedAt: sc.startedAt, endedAt: sc.endedAt, now: Date.now(),
  leads: [...new Set(sc.finished.filter((f) => f.at > since).map((f) => f.id))].map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo),
});

// ───────── сайт, которого нет в карточке на картах (lib/findsite.js) ─────────
// Ищем в Яндексе по названию, адресу и телефону. Тихо сами после запуска, перед демо и по кнопке на странице «Сайты».
const SEARCH_WEB = process.env.VITRINA_OFFLINE !== '1' || process.env.VITRINA_SITESEARCH === '1';
const ws = { running: false, stop: false, auto: false, queue: [], total: 0, done: 0, found: 0, current: null, blocked: false, error: '', finished: [] };
/** Сохранить найденное. Возвращает карточку. Пока искали, человек мог вписать сайт сам: его не трогаем. */
async function saveFoundSite(id, found) {
  const cur = store.getLead(id);
  if (!cur) return null;
  if (sanitizeContacts(cur.contacts).website) return cur;
  const patch = sitePatch(cur, found);
  if (patch.contacts) {
    const src = markSource(cur, sanitizeContacts(cur.contacts), patch.contacts, 'site');
    if (src) patch.contactSrc = src;
    patch.site = await checkSite(found.site).catch(() => null);
    const now = store.getLead(id);
    if (!now) return null;
    if (sanitizeContacts(now.contacts).website) return now;
  }
  return store.patchLead(id, patch);
}
/** Сайт, найденный по старому правилу (хватало одного телефона), открываем ещё раз. Чужой из карточки уходит. */
const confirming = new Map();
function confirmSite(id) {
  const l = store.getLead(id);
  if (!SEARCH_WEB || !needsSiteRecheck(l)) return Promise.resolve(l);
  if (!confirming.has(id)) confirming.set(id, (async () => {
    const patch = recheckPatch(l, await recheckFound(l).catch(() => 'unknown'));
    const cur = store.getLead(id);
    // пока открывали, человек мог поменять сайт: его правку не трогаем
    if (!patch || !needsSiteRecheck(cur) || cur.webSearch.site !== l.webSearch.site) return cur;
    return store.patchLead(id, patch.contacts ? recheckPatch(cur, 'wrong') : patch);
  })().finally(() => confirming.delete(id)));
  return confirming.get(id);
}
/** Вся база, один раз после обновления: сначала копия, потом по четыре страницы сразу. */
async function confirmSites() {
  const ids = store.allLeads().filter(needsSiteRecheck).map((l) => l.id);
  if (!ids.length || isBlocked()) return;
  store.backupNow('before-sites');
  let wrong = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let id; (id = ids.pop()) && !isBlocked();) {
      const l = await confirmSite(id).catch(() => null);
      if (l && !l.webSearch?.site) wrong++;
      await sleep(400);
    }
  }));
  if (wrong) console.log(`Проверил найденные сайты: чужих убрано ${wrong}`);
}
async function wsLoop() {
  if (ws.running) return;
  Object.assign(ws, { running: true, stop: false, blocked: false, error: '' });
  const ctl = new AbortController();
  ws.ctl = ctl;
  const finder = createSiteFinder({ quiet: ws.auto, signal: ctl.signal });
  let fails = 0;
  try {
    while (ws.queue.length && !ws.stop && !isBlocked()) {
      if (searching) { await sleep(3000); continue; } // поиск на картах сам ищет сайты своим заведениям
      const id = ws.queue.shift();
      const l = store.getLead(id);
      if (l && needsSiteSearch(l)) {
        ws.current = { id, name: l.name };
        try {
          const upd = await saveFoundSite(id, await finder.find(l));
          if (ws.stop) break;
          if (upd?.webSearch?.site) ws.found++;
          fails = 0;
        } catch (e) {
          ws.error = e.message;
          if (finder.blocked || ++fails >= 3) { ws.blocked = finder.blocked; break; }
        }
        ws.finished.push({ id, at: Date.now() });
        if (ws.finished.length > 1000) ws.finished.splice(0, 200);
        if (ws.auto && ws.queue.length) await sleep(5000 + Math.random() * 5000);
      }
      ws.done++;
    }
  } finally {
    await finder.close();
    Object.assign(ws, { running: false, current: null, queue: [], ctl: null });
  }
}
function wsStart(auto = false) {
  if (!SEARCH_WEB) return 0;
  if (ws.running) { if (!auto) ws.auto = false; return 0; }
  // сначала те, кому ещё не писали
  const rank = (l) => (CONTACTED.has(l.status) ? 1 : 0);
  const ids = store.allLeads().filter((l) => !['deal', 'rejected'].includes(l.status) && needsSiteSearch(l)).sort((a, b) => rank(a) - rank(b) || (b.createdAt || 0) - (a.createdAt || 0)).map((l) => l.id);
  if (!ids.length) return 0;
  Object.assign(ws, { auto, queue: ids, total: ids.length, done: 0, found: 0 });
  wsLoop().catch((e) => { ws.error = e.message; });
  return ids.length;
}
const wsStatus = (since = 0) => ({
  running: ws.running, auto: ws.auto, total: ws.total, done: ws.done, found: ws.found, current: ws.current, blocked: ws.blocked, error: ws.error, now: Date.now(),
  waiting: store.allLeads().filter((l) => !['deal', 'rejected'].includes(l.status) && needsSiteSearch(l)).length,
  leads: [...new Set(ws.finished.filter((f) => f.at > since).map((f) => f.id))].map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo),
});
/** Одно заведение перед демо или по «Найти контакты». Ошибка или капча не мешают: карточка просто останется непроверенной. */
let siteChain = Promise.resolve(); // демо готовятся по нескольку сразу, а в Яндекс идём по одному
let siteRest = 0; // после капчи час не беспокоим
function findSiteFor(id) {
  const run = siteChain.then(async () => {
    const l = store.getLead(id);
    if (!SEARCH_WEB || !needsSiteSearch(l) || Date.now() < siteRest) return l;
    const finder = createSiteFinder({ quiet: true });
    try {
      return (await saveFoundSite(id, await withTimeout(finder.find(l), 90000))) || l;
    } catch {
      if (finder.blocked) siteRest = Date.now() + 3600e3;
      return store.getLead(id) || l;
    } finally {
      await finder.close();
    }
  });
  siteChain = run.catch(() => {});
  return run;
}

/** Чем рассылка проверяет текст перед отправкой (lib/send-check.js) */
const sendChecks = {
  findSite: SEARCH_WEB ? findSiteFor : null,
  confirmSite: SEARCH_WEB ? confirmSite : null,
  recheckSite: SEARCH_WEB ? async (id) => {
    const url = sanitizeContacts(store.getLead(id)?.contacts).website;
    const site = url && (await withTimeout(checkSite(url), 60000).catch(() => null));
    if (!site || sanitizeContacts(store.getLead(id)?.contacts).website !== url) return { ...store.getLead(id), site: null };
    return store.patchLead(id, { site });
  } : null,
};

const CONTACTED = new Set(['sent', 'replied', 'deal', 'rejected']);
const PROVIDER_BY_SOURCE = { yandex: 'yandex', '2gis-web': '2gis-web', '2gis': '2gis', demo: 'demo' };

// Выбор браузера из настроек передаём модулю браузера через VITRINA_BROWSER (путь к exe).
// Модуль читает переменную при первой загрузке, поэтому смена браузера применяется после перезапуска.
const BROWSER_PATHS = {
  edge: [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
  ],
  chrome: [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean),
};
const ENV_BROWSER = process.env.VITRINA_BROWSER || '';
function applyBrowserPref() {
  const want = store.settings().browser;
  const exe = (BROWSER_PATHS[want] || []).find((p) => fs.existsSync(p));
  if (exe) process.env.VITRINA_BROWSER = exe;
  else if (ENV_BROWSER) process.env.VITRINA_BROWSER = ENV_BROWSER;
  else delete process.env.VITRINA_BROWSER;
}
applyBrowserPref();

function providersInfo() {
  return PROVIDERS.map((p) => ({ id: p.id, name: p.name, hint: p.hint, available: BUNDLED ? !!BUNDLED_MODULES[providerFile(p.id)] : fs.existsSync(path.join(ROOT, providerFile(p.id))) }));
}

// Ограничитель параллельных задач
function limiter(n) {
  let active = 0;
  const q = [];
  const all = [];
  const next = () => {
    while (active < n && q.length) {
      const [fn, done] = q.shift();
      active++;
      Promise.resolve()
        .then(fn)
        .catch(() => {})
        .finally(() => {
          active--;
          done();
          next();
        });
    }
  };
  return {
    add(fn) {
      const p = new Promise((done) => q.push([fn, done]));
      all.push(p);
      next();
      return p;
    },
    get pending() {
      return active + q.length;
    },
    wait: (ms) => Promise.race([Promise.allSettled(all), sleep(ms)]),
  };
}

// Нужно ли искать мессенджеры по ссылкам (сайт, таплинк и т.п.)
const needsMessengers = (c) => !hasMessenger(c) && !!(c.website || c.instagram || (c.other && c.other.length));

function verification(input = {}) {
  const flag = k => typeof input?.[k] === 'boolean' ? input[k] : null;
  return { website: flag('website') === false ? false : null, yclients: flag('yclients'), dikidi: flag('dikidi'), maps: flag('maps'), online: flag('online') };
}

// Что нового пришло из повторной находки того же заведения
function mergeDraft(lead, draft) {
  const patch = {};
  const c = mergeContacts(lead.contacts, draft.contacts);
  if (JSON.stringify(c) !== JSON.stringify(sanitizeContacts(lead.contacts))) patch.contacts = c;
  if (draft.contactsKnown && lead.contactsKnown === false) patch.contactsKnown = true;
  if (draft.verification && !lead.verification) patch.verification = draft.verification;
  if (!lead.photos?.length && draft.photos?.length) patch.photos = draft.photos;
  if (!lead.goods?.length && draft.goods?.length) patch.goods = draft.goods;
  for (const k of ['hours', 'description']) if (!lead[k] && draft[k]) patch[k] = draft[k];
  if (!lead.features?.length && draft.features?.length) patch.features = draft.features;
  if (!lead.schedule && draft.schedule) patch.schedule = draft.schedule;
  if (!lead.point && draft.point) patch.point = draft.point;
  const links = { ...(lead.links || {}) };
  let linksChanged = false;
  for (const [k, v] of Object.entries(draft.links || {})) {
    // прямая ссылка на организацию лучше ссылки на поиск
    if (v && (!links[k] || (/[?&]text=/.test(links[k]) && !/[?&]text=/.test(v)))) {
      links[k] = v;
      linksChanged = true;
    }
  }
  if (linksChanged) patch.links = links;
  if ((draft.reviews || 0) > (lead.reviews || 0)) Object.assign(patch, { reviews: draft.reviews, rating: draft.rating || lead.rating });
  return patch;
}

// Применить найденные подробности (товары, фото, контакты) к лиду
function applyDetails(lead, d) {
  const patch = {};
  if (!d || typeof d !== 'object') return patch;
  if (Array.isArray(d.goods) && d.goods.length) patch.goods = d.goods.slice(0, 200);
  if (Array.isArray(d.photos) && d.photos.length) patch.photos = [...new Set([...d.photos, ...(lead.photos || [])])].slice(0, 24);
  for (const k of ['description', 'hours']) if (typeof d[k] === 'string' && d[k].trim()) patch[k] = d[k].trim();
  if (Array.isArray(d.features) && d.features.length) patch.features = d.features;
  if (d.schedule) patch.schedule = d.schedule;
  if (d.contacts) {
    patch.contacts = mergeContacts(lead.contacts, d.contacts);
    patch.contactsKnown = true;
  }
  if (d.links) patch.links = { ...(lead.links || {}), ...Object.fromEntries(Object.entries(d.links).filter(([, v]) => v)) };
  for (const k of ['rating', 'reviews']) if (Number(d[k]) > 0) patch[k] = Number(d[k]);
  if (d.booking !== undefined) patch.booking = d.booking && typeof d.booking === 'object' ? { via: String(d.booking.via || 'yandex').slice(0, 20), url: String(d.booking.url || '').slice(0, 300) } : null;
  // мастера из онлайн-записи для формы на демо-сайте
  if (Array.isArray(d.staff) && d.staff.length) patch.staff = d.staff.slice(0, 12).map((x) => ({ name: String(x.name || '').slice(0, 40), role: String(x.role || '').slice(0, 40), photo: /^https?:/.test(x.photo || '') ? String(x.photo).slice(0, 400) : '' }));
  if (d.chain) patch.chain = typeof d.chain === 'string' ? d.chain.slice(0, 80) : true;
  if (Number(d.branchCount) > (lead.branchCount || 1)) patch.branchCount = Number(d.branchCount);
  // все отзывы не храним: только найденные жалобы с короткой цитатой и до 12 хороших для демо-сайта
  if (Array.isArray(d.reviewTexts) && d.reviewTexts.length) {
    patch.weak = weakPoints(d.reviewTexts);
    patch.quotes = pickQuotes(d.reviewTexts, patch.staff || lead.staff || []);
    const staff = patch.staff || lead.staff || [];
    if (staff.length) patch.staff = rateStaff(staff, d.reviewTexts);
    patch.reviewsReadAt = Date.now();
    patch.reviewsRead = d.reviewTexts.length;
  }
  return patch;
}

const cleanDeal = (d, prev) => dealOf(d, prev, store.settings());

const ORDERS_DIR = path.join(store.DATA_DIR, 'orders');
const ordering = new Set(); // заказы, для которых сейчас собираются документы
const care = createCare({ store, notify: (kind, data) => botEvent('care', { ...data, what: kind }) });

/** Собрать документ сделки. reuse: тот же счёт на ту же сумму не выставлять второй раз. */
async function makeDoc(id, b) {
  const s = store.settings();
  const lead = store.getLead(id);
  const deal = cleanDeal(lead.deal || {}, lead.deal);
  const { html, file, nice, inv } = docFor(withDemoInfo(lead), deal, s, b, store.nextDocNo);
  // номера записываем до печати: пока браузер делает PDF, сделку могут изменить
  store.patchLead(id, { deal });
  const write = (ext, data) => fs.writeFileSync(path.join(DOCS_DIR(), `${file}.${ext}`), data);
  write('html', html);
  let pdf = false, folder = false;
  try {
    if (b.noPdf) throw new Error('браузер не запустился');
    const pr = await printer();
    write('pdf', await pr.pdf(selfUrl(`/demo/_docs/${file}.html`)));
    pdf = true;
  } catch (e) {
    console.error('PDF не получился, отдаю страницу для печати:', e.message);
  }
  const fresh = store.getLead(id);
  if (!fresh) throw new Error('Карточку удалили, пока собирались документы');
  try {
    const dir = orderDir(ORDERS_DIR, fresh);
    const ext = pdf ? 'pdf' : 'html';
    fs.copyFileSync(path.join(DOCS_DIR(), `${file}.${ext}`), path.join(dir, `${nice}.${ext}`));
    fs.rmSync(path.join(dir, `${nice}.${pdf ? 'html' : 'pdf'}`), { force: true });
    folder = true;
  } catch (e) {
    console.error('Файл не попал в папку заказа:', e.message); // чаще всего открыт в другой программе
  }
  if (b.kind === 'contract') store.patchLead(id, { deal: { ...fresh.deal, contractPdf: pdf } });
  else if (inv) store.patchLead(id, { deal: { ...fresh.deal, invoices: (fresh.deal.invoices || []).map((x) => (x.no === inv.no ? { ...x, pdf } : x)) } });
  return { name: nice, url: `/demo/_docs/${file}.${pdf ? 'pdf' : 'html'}`, html: `/demo/_docs/${file}.html`, pdf, folder };
}

function removeSiteDir(lead) {
  const slug = lead?.demo?.slug;
  if (!slug || !/^[\w.-]+$/.test(slug) || slug.startsWith('.')) return;
  try {
    fs.rmSync(path.join(store.SITES_DIR, slug), { recursive: true, force: true });
  } catch {}
}

// Карточку удалили: убираем всё, что от неё осталось. Папка демо (сайт, видео-превью), снимки проверки
// на телефоне, аудит/договор/счета и опубликованное демо на Vercel. Vercel удаляем в фоне; если нет сети
// или токена, проект ждёт в settings.vercelTrash и снимается при следующем запуске.
function removeLeadFiles(lead) {
  if (!lead) return;
  removeSiteDir(lead);
  try {
    removeOrderDir(ORDERS_DIR, lead.id);
  } catch {}
  try {
    fs.rmSync(CHECKS_DIR(lead.id), { recursive: true, force: true });
  } catch {}
  try {
    const safe = String(lead.id).replace(/[^\w-]/g, '');
    const dir = path.join(store.SITES_DIR, '_docs');
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (new RegExp(`^(audit|contract|invoice|materials)-${safe}(\\.|-)`).test(f)) fs.rmSync(path.join(dir, f), { force: true });
    }
  } catch {}
  const d = lead.demo || {};
  if (d.slug && d.publishedUrl) {
    const trash = store.settings().vercelTrash || [];
    if (!trash.some((t) => t.slug === d.slug)) store.updateSettings({ vercelTrash: [...trash, { slug: d.slug, project: d.project || '', name: lead.name || '', at: Date.now() }] });
    scheduleVercelTrash();
  }
}

/** Карточки вернулись из копии, а папки их демо стёрты: собираем заново по одной, чтобы программа не замирала. */
async function rebuildSites(ids) {
  for (const id of ids) {
    const lead = store.getLead(id), d = lead?.demo;
    if (!d?.config || !d.slug || fs.existsSync(path.join(store.SITES_DIR, d.slug, 'index.html'))) continue;
    try { writeSiteFiles(lead, d.config); } catch (e) { console.error(`Демо «${lead.name}» не собралось: ${e.message}`); }
    await new Promise((r) => setImmediate(r));
  }
}

let trashTimer = null, trashBusy = false;
function scheduleVercelTrash(delay = 300) {
  clearTimeout(trashTimer);
  trashTimer = setTimeout(drainVercelTrash, delay);
  trashTimer.unref?.();
}
async function drainVercelTrash() {
  if (trashBusy) return scheduleVercelTrash(2000);
  const token = store.settings().vercelToken;
  if (!token || !(store.settings().vercelTrash || []).length) return;
  trashBusy = true;
  let failed = 0;
  try {
    for (const t of [...(store.settings().vercelTrash || [])]) {
      // карточку с тем же демо вернули (импорт, отмена)? тогда не трогаем
      const back = store.allLeads().some((l) => l.demo?.slug === t.slug && l.demo?.publishedUrl);
      let done = back;
      if (!back) {
        try {
          await withTimeout(unpublishFromVercel(token, t.slug, t.project), 20000);
          done = true;
          console.log(`Демо «${t.name || t.slug}» снято с Vercel`);
        } catch (e) {
          if (/не проект демо/.test(e.message) || Date.now() - (t.at || 0) > 30 * 864e5) done = true; // не наш или висит больше месяца: не пытаемся вечно
          else failed++;
          console.error(`Не удалось снять демо «${t.name || t.slug}» с Vercel: ${e.message}`);
        }
      }
      if (done) store.updateSettings({ vercelTrash: (store.settings().vercelTrash || []).filter((x) => x.slug !== t.slug) });
    }
  } finally {
    trashBusy = false;
  }
  if (failed) scheduleVercelTrash(10 * 60e3);
}

// время действия из бота, сделанного при выключенном компьютере: только прошлое, не старше двух месяцев
const pastTime = (t) => (Number.isFinite(t) && t > Date.now() - 60 * 864e5 && t < Date.now() ? t : Date.now());

// Автоудаление демо: клиент молчит или отказал (lib/demo-expire.js)
const demoExpire = createExpire({
  store,
  unpublish: (token, slug, project) => withTimeout(unpublishFromVercel(token, slug, project), 20000),
  warn: (batch) => botEvent('expire', { what: 'warn', batch }),
  done: (leads) => botEvent('expire', { what: 'done', leads }),
  // заявка с демо или кнопка «Оставить», нажатая без компьютера, важнее срока
  ready: async () => {
    const s = store.settings();
    if (s.hubUrl && s.hubSecret && s.hubState?.redis) await pullEvents();
    return takeOffline();
  },
  busy: (l) => isBlocked() || holdsDemo(l), // доступ закрыт: ничего у человека не удаляем
});

// Наблюдение за картами: новые заведения и свежие жалобы (lib/scout.js)
const scout = createScout({
  store,
  search: async function* (o) {
    const p = await loadProvider('2gis-web');
    if (p.error) throw new Error(p.error);
    yield* p.mod.search(o);
  },
  reviews: async (l, o) => {
    const p = await loadProvider(l.source === 'yandex' ? 'yandex' : '2gis-web');
    if (p.error) throw new Error(p.error);
    return p.mod.recentReviews(l, o);
  },
  busy: () => searching > 0 || sc.running || ws.running || bulkDemo.running || videoBusy || sendingNow(),
  allowed: () => process.env.VITRINA_OFFLINE !== '1' && !isBlocked() && !isOff('search') && (!!store.settings().terms || process.env.VITRINA_NO_TERMS === '1'),
  hasSite: async (id) => !!sanitizeContacts((await findSiteFor(id))?.contacts || {}).website,
  onAdded: (id) => { try { autoQueue([id]); } catch {} },
  notify: (what, leads) => botEvent('scout', { what, leads, text: what === 'bad' ? templateMessage(msgInfo(leads[0]), store.settings(), 'mix', leads[0].demo?.publishedUrl || '') : '' }).catch(() => false),
  closeIdle: async () => { if (!searching && !ws.running && !sc.running) await (await import('./lib/browser/cdp.js')).closeIfIdle(); },
});

// Старые ссылки на демо, которые просят войти в Vercel, меняем на открытые (lib/demo-links.js)
const demoLinks = createDemoLinks({ store });

const scoutView = (url) => {
  const v = scout.view(Number(url.searchParams.get('since')) || 0);
  return { ...v, suggest: scout.suggest(), leads: [...new Set(v.finds.map((x) => x.id))].map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo) };
};

function statusPatch(lead, status, at = Date.now()) {
  const patch = status === lead.status ? {} : { status, statusAt: at };
  if (status === 'sent' && !lead.touches?.length) {
    patch.sentVariant = lead.lastVariant === 'followup' ? '' : lead.lastVariant || '';
    patch.touches = [{ at, kind: 'first', variant: patch.sentVariant }];
  }
  return patch;
}

function checkNewLead(draft) {
  if (store.isBlocked(draft)) return 'blocked';
  const existing = store.findDuplicate(draft);
  if (existing?.blocked) return 'blocked';
  return existing ? 'duplicate' : '';
}

// ───────── поиск (поток NDJSON) ─────────

async function runSearch(req, res, body, me = {}) {
  const s = store.settings();
  const cities = (body.cities || []).map((c) => String(c).trim()).filter(Boolean);
  const queries = (body.queries || []).map((q) => String(q).trim()).filter(Boolean);
  const limit = Math.max(5, Math.min(Number(body.limit) || 50, 500));
  const minRating = Number(body.minRating) || 0;
  const minReviews = Number(body.minReviews) || 0;
  const excludeChains = body.excludeChains !== false;
  const checkSites = body.checkSites !== false;
  const pid0 = PROVIDER_IDS.includes(body.provider) ? body.provider : PROVIDER_IDS.includes(s.provider) ? s.provider : 'yandex';
  // Несколько источников сразу (например, Яндекс Карты и 2ГИС): одно заведение из двух источников попадает в базу один раз.
  const pids = [...new Set((Array.isArray(body.providers) ? body.providers : [pid0]).filter((x) => PROVIDER_IDS.includes(x)))];
  if (!pids.length) pids.push(pid0);
  const pid = pids[0];
  // Сколько заведений нужно всего: поиск останавливается, когда набралось. 0 = без общего предела.
  const target = Math.max(0, Math.min(Number(body.target) || 0, 2000));
  const siteFilter = body.find ? 'all' : SITE_FILTERS.some((f) => f.id === body.siteFilter) ? body.siteFilter : 'none';
  // Фильтры записи: без YCLIENTS, без DIKIDI, без записи в Картах, без любой онлайн-записи. Работают вместе (И).
  const BOOKING_KEYS = ['yclients', 'dikidi', 'maps', 'online'];
  const noBooking = [...new Set([...(Array.isArray(body.noBooking) ? body.noBooking : []), body.noYclients === true && 'yclients', body.noMaps === true && 'maps'])].filter((k) => BOOKING_KEYS.includes(k));
  const needMessenger = body.needMessenger === true;
  // Одно заведение по номеру или названию: человек знает, кого ищет, поэтому фильтры поиска не действуют
  const find = String(body.find || '').trim().slice(0, 100);
  // Поиск из бота: предел считает только новые заведения, те, что уже в базе, в него не входят
  const onlyNew = body.onlyNew === true && !body.find;

  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const send = (o) => {
    if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n');
  };
  const ctl = new AbortController();
  const signal = ctl.signal;
  res.on('close', () => ctl.abort());
  me.stop = () => ctl.abort();

  if (!find && (!cities.length || !queries.length)) {
    send({ type: 'error', message: 'Выберите город и хотя бы один запрос' });
    return res.end();
  }
  if (find) {
    // у 2ГИС API поиск только внутри города, а демо-данные ни при чём: берём сами карты
    const maps = pids.filter((x) => x === 'yandex' || x === '2gis-web');
    pids.splice(0, pids.length, ...(maps.length ? maps : ['yandex', '2gis-web']));
  }
  if (pids.includes('2gis') && !s.dgisKey) {
    send({ type: 'error', message: 'Для источника «2ГИС API» нужен ключ: Настройки, 2ГИС. Или выберите Яндекс Карты, там ключ не нужен.' });
    return res.end();
  }
  const provs = [];
  for (const id of pids) {
    const pr = await loadProvider(id);
    if (pr.error) send({ type: 'error', message: `Источник «${providerName(id)}» сейчас недоступен (${pr.error}).` });
    else provs.push([id, pr]);
  }
  if (!provs.length) {
    send({ type: 'error', message: 'Ни один источник сейчас не работает. Выберите другой источник.' });
    return res.end();
  }
  const enrich = await loadEnrich();
  const findMessengers = enrich.mod?.findMessengers;

  const state = { regions: {}, contacts: undefined };
  const stats = { seen: 0, kept: 0, added: 0, skipped: 0 };
  const skippedBy = { booking: 0, bookingUnknown: 0, nomsg: 0, hidden: 0, site: 0, site_ok: 0, site_unk: 0, excluded: 0, rating: 0, reviews: 0, chain: 0, blocked: 0, contacted: 0, dup: 0, known: 0 };
  const runKept = new Set(); // заведения, уже показанные в этом поиске: второй источник их не повторяет
  const full = () => target > 0 && stats.kept >= target;
  // Несколько городов: общий предел делим поровну, чтобы первый город не забирал всё.
  // В первом круге каждый город набирает свою долю, во втором недобор одного города добирают другие.
  const byCity = Object.fromEntries(cities.map((c) => [c, { seen: 0, kept: 0 }]));
  const quota = target > 0 && cities.length > 1 ? Math.ceil(target / cities.length) : 0;
  let pass = 1;
  const cityFull = (c) => pass === 1 && quota > 0 && (byCity[c]?.kept || 0) >= quota;
  // Предел общий на всё, а запросов несколько: в первом круге каждый берёт свою долю, чтобы первый не забрал всё
  const share = onlyNew && target > 0 && queries.length > 1 ? Math.max(1, Math.ceil(target / (cities.length * queries.length))) : 0;
  const byQuery = new Map();
  const queryFull = (c, q) => pass === 1 && share > 0 && (byQuery.get(c + '|' + q) || 0) >= share;
  const seenIn = (c) => {
    stats.seen++;
    if (byCity[c]) byCity[c].seen++;
  };
  // хороший или непроверяемый сайт (защита от роботов, сеть не пускает) в режиме «без сайта или с плохим» не берём
  const siteSkip = (st) => (st === 'ok' ? 'site_ok' : st === 'unknown' ? 'site_unk' : '');
  const skip = (why) => {
    stats.skipped++;
    skippedBy[why]++;
  };
  const sites = limiter(4);
  const finder = limiter(3);
  // сайта в карточке нет: ищем его в Яндексе, по одному заведению, и только у тех, кто прошёл остальные фильтры
  const webq = limiter(1);
  const webFinder = SEARCH_WEB && checkSites && body.plannedSearch !== true ? createSiteFinder({ onStatus: (ev) => onStatus(ev), signal }) : null;
  let webOff = '';
  const lookSite = async (draft) => {
    const dup = store.findDuplicate(draft);
    if (!webFinder || webOff || signal.aborted || !needsSiteSearch(dup ? { ...dup, contacts: mergeContacts(dup.contacts, draft.contacts) } : draft)) return draft;
    try {
      const patch = sitePatch(draft, await webFinder.find(draft));
      if (signal.aborted) return draft;
      return { ...draft, ...patch, contacts: patch.contacts || draft.contacts };
    } catch (e) {
      if (signal.aborted) return draft;
      if (webFinder.blocked || ++webFails >= 3) {
        webOff = e.message;
        send({ type: 'status', message: 'Поиск сайтов в Яндексе остановлен, продолжаю по картам. Этих заведений программа проверит позже' });
      }
      return draft;
    }
  };
  let webFails = 0;
  const onStatus = (ev = {}) => {
    if (ev.type === 'captcha') send({ type: 'captcha', message: ev.message || 'Пройдите проверку в окне браузера' });
    else if (ev.type === 'captcha-solved') send({ type: 'captcha-solved', message: ev.message || 'Проверка пройдена' });
    else if (ev.message) send({ type: 'status', message: ev.message });
  };

  const afterKeep = (lead) => {
    // A confirmed remote search is discovery only: never implicitly enqueue post-search jobs.
    if (body.plannedSearch === true) return;
    // мессенджеры по номеру: в очередь фоновой проверки (по одной, с паузами, лимит в день; настройка в «Мессенджеры и автоотправка»)
    if (lead.source !== 'demo') try { autoQueue([lead.id]); } catch {}
    if (lead.source !== 'demo' && siteFilter === 'all' && checkSites && lead.contacts?.website && !lead.site) {
      sites.add(async () => {
        if (signal.aborted) return;
        const site = await checkSite(lead.contacts.website);
        send({ type: 'update', lead: withDemoInfo(store.patchLead(lead.id, { site })) });
      });
    }
    if (lead.source !== 'demo' && findMessengers && !lead.enrichedAt && needsMessengers(sanitizeContacts(lead.contacts))) {
      finder.add(async () => {
        if (signal.aborted) return;
        const cur = store.getLead(lead.id);
        if (!cur) return;
        const extra = await withTimeout(Promise.resolve(findMessengers(sanitizeContacts(cur.contacts))), 30000).catch(() => ({}));
        const contacts = mergeContacts(cur.contacts, extra || {});
        const contactSrc = markSource(cur, sanitizeContacts(cur.contacts), contacts, 'site');
        const upd = store.patchLead(lead.id, { contacts, messengersCheckedAt: Date.now(), ...(contactSrc ? { contactSrc } : {}) });
        send({ type: 'update', lead: withDemoInfo(upd) });
      });
    }
  };

  // ── сети ──
  // Отметки «Все филиалы сети» в Яндексе часто нет в выдаче, поэтому сеть узнаём ещё тремя способами:
  // то же название в этом городе (в этом поиске или в базе), общий сайт у разных точек и,
  // для Яндекса, отдельный поиск по названию заведения: сколько точек с таким именем в городе.
  const runPoints = new Map(); // ключ названия → Set точек
  const pointOf = (d) => d.extId || `${(d.address || '').toLowerCase()}|${d.point ? d.point.lat.toFixed(4) + ',' + d.point.lon.toFixed(4) : ''}`;
  const siteKey = (d) => {
    const h = hostOf(sanitizeContacts(d.contacts).website || '').replace(/^www\./, '');
    return h && !/(^|\.)(clients\.site|business\.site|tilda\.ws|taplink\.(cc|ws))$/.test(h) ? h : '';
  };
  const isChainDraft = async (draft, pid) => {
    if (draft.chain || (draft.branchCount || 1) >= 2) return true;
    const nn = store.nameKey(draft.name), city = String(draft.city || '').toLowerCase();
    const key = nn && nn.length >= 3 ? `${nn}|${city}` : '';
    const me = pointOf(draft), site = siteKey(draft);
    const points = new Set([me]);
    if (key) for (const p of runPoints.get(key) || []) points.add(p);
    for (const l of store.allLeads()) {
      if (String(l.city || '').toLowerCase() !== city) continue;
      if (key && store.nameKey(l.name) === nn) points.add(pointOf(l));
      else if (site && siteKey(l) === site && pointOf(l) !== me) points.add(pointOf(l));
    }
    if (key) runPoints.set(key, points);
    if (points.size >= 2) return draft.branchCount = points.size, true;
    const yandexMod = provs.find(([id]) => id === 'yandex')?.[1]?.mod;
    if (!key || pid !== 'yandex' || !yandexMod) return false;
    if (!chainCache.has(key)) {
      const probe = (async () => {
        let n = 0, chain = false;
        for await (const d of yandexMod.search({ city: draft.city, query: draft.name, maxItems: 25, onePage: true, signal })) {
          if (d.chain || (d.branchCount || 1) >= 2) chain = true;
          if (store.nameKey(d.name) === nn) n++;
        }
        return chain ? Math.max(n, 2) : n;
      })();
      chainCache.set(key, withTimeout(probe, 45000).catch(() => 0));
    }
    const n = await chainCache.get(key);
    if (n >= 2) return draft.branchCount = n, true;
    return false;
  };

  // Быстрые фильтры (запись, мессенджер) по самой карточке: до проверки сайта и поиска филиалов, чтобы не тратить на них время
  const prefilter = (draft) => {
    if (!noBooking.length && !needMessenger) return '';
    const dup = store.findDuplicate(draft);
    const merged = dup ? { ...dup, ...mergeDraft(dup, draft) } : draft;
    const checked = availability(merged);
    if (noBooking.some((key) => checked[key] === true)) return 'booking';
    if (noBooking.some((key) => checked[key] !== false)) return 'bookingUnknown';
    if (needMessenger && !hasMessenger(sanitizeContacts(merged.contacts))) return 'nomsg';
    return '';
  };

  // Поиск из бота: заведение уже было в базе до этого поиска. Дополняем карточку, но новым не считаем
  const isKnown = (draft) => {
    const old = onlyNew && store.findDuplicate(draft);
    if (!old || runKept.has(old.id)) return false;
    const patch = mergeDraft(old, draft);
    if (Object.keys(patch).length) store.patchLead(old.id, patch);
    runKept.add(old.id);
    return true;
  };
  // Пока проверяли сайт, город набрал свою долю. Боту обещали ровно столько, сколько просили, поэтому готовое не выбрасываем
  const late = (city) => !onlyNew && cityFull(city);

  let perQuery = 0;
  const keep = async (draft, pid, city, query = '') => {
    // чёрный список: таким уже писали или они отказали
    if (store.isBlocked(draft) && !(find && store.findDuplicate(draft))) return skip('blocked');
    if (full() || late(city)) return;
    if (isKnown(draft)) return skip('known');
    if (!find && excludeChains && (await isChainDraft(draft, pid))) return skip('chain');
    if (signal.aborted || full()) return;
    let lead = store.findDuplicate(draft);
    if (!find && (noBooking.length || needMessenger)) {
      const merged = lead ? { ...lead, ...mergeDraft(lead, draft) } : draft;
      const checked = availability(merged);
      if (noBooking.some((key) => checked[key] === true)) return skip('booking');
      if (noBooking.some((key) => checked[key] !== false)) return skip('bookingUnknown');
      if (needMessenger && !hasMessenger(sanitizeContacts(merged.contacts))) return skip('nomsg');
    }
    stats.kept++;
    perQuery++;
    let fresh = false;
    if (!lead) {
      lead = store.addLead(draft);
      stats.added++;
      fresh = true;
    } else {
      // уже нашли в этом поиске через другой источник: дополняем данными, но второй раз не показываем
      if (runKept.has(lead.id)) {
        const patch = mergeDraft(lead, draft);
        if (Object.keys(patch).length) send({ type: 'update', lead: withDemoInfo(store.patchLead(lead.id, patch)) });
        stats.kept--;
        perQuery--;
        return skip('dup');
      }
      const patch = mergeDraft(lead, draft);
      if (draft.webSearch) Object.assign(patch, { webSearch: draft.webSearch }, draft.site && patch.contacts ? { site: draft.site } : {}, draft.booking && !lead.booking ? { booking: draft.booking } : {});
      if (Object.keys(patch).length) lead = store.patchLead(lead.id, patch);
      // база помнит, что это сеть (например, после «Найти контакты»)
      if (!find && excludeChains && (lead.chain || (lead.branchCount || 1) >= 2)) {
        stats.kept--;
        perQuery--;
        return skip('chain');
      }
      // дубль того, с кем уже идёт переписка: в выдачу не возвращаем
      if (!find && (lead.blocked || lead.touches?.length || CONTACTED.has(lead.status))) {
        stats.kept--;
        perQuery--;
        return skip('contacted');
      }
      // заведение уже было в базе, и там у него указан сайт
      const knownSite = sanitizeContacts(lead.contacts).website;
      if (knownSite && (siteFilter === 'none' || (siteFilter === 'none_or_bad' && !draft.contacts.website && (!lead.site?.status || siteSkip(lead.site.status))))) {
        stats.kept--;
        perQuery--;
        return skip('site');
      }
    }
    runKept.add(lead.id);
    byQuery.set(city + '|' + query, (byQuery.get(city + '|' + query) || 0) + 1);
    if (byCity[city]) byCity[city].kept++;
    send({ type: 'lead', lead: withDemoInfo(lead), fresh });
    afterKeep(lead);
    if (full()) send({ type: 'status', message: `Набралось ${stats.kept}, как вы просили. Останавливаю поиск.` });
  };

  if (find) {
    let failed = 0;
    for (const [id, prov] of provs) {
      if (signal.aborted) break;
      try {
        for await (const draft of findPlace({ mod: prov.mod, text: find, cities, signal, onStatus })) {
          stats.seen++;
          await keep({ ...draft, contacts: sanitizeContacts(draft.contacts) }, id, draft.city);
        }
      } catch (e) {
        if (signal.aborted) break;
        failed++;
        send({ type: 'error', message: `${providerName(id)}: ${e?.message || e}` });
      }
    }
    if (!signal.aborted && (sites.pending || finder.pending)) {
      send({ type: 'status', message: 'Нашлось. Проверяю сайт и ищу мессенджеры' });
      await sites.wait(60000);
      if (!signal.aborted) await finder.wait(60000);
    }
    send({ type: 'done', find, ...stats, skippedBy, failed, aborted: signal.aborted });
    return res.end();
  }

  send({ type: 'start', provider: pid, providers: provs.map(([id]) => id), siteFilter, target, cities, quota });
  if (cities.length > 1) send({ type: 'status', message: `Ищу в ${cities.length} городах: ${cities.join(', ')}${quota ? `, примерно по ${quota} в каждом` : ''}` });
  let lastErr = '';
  // Запросов много (например, 18 рубрик): сначала по каждому смотрим понемногу, чтобы один запрос с плохим
  // выходом (барбершопы в Москве почти все с записью) не съел всё время. Не набралось — второй круг, уже глубже.
  const nq = cities.length * queries.length * provs.length;
  const firstBudget = target > 0 && nq > 1 ? Math.max(80, Math.min(600, Math.ceil((target * 10) / nq))) : Infinity;
  const runSeen = new Set();
  let why = '';
  outer: for (pass of [1, 2]) {
  if (pass === 2 && ((firstBudget === Infinity && !quota && !share) || full())) break;
  if (pass === 2) send({ type: 'status', message: `Набралось ${stats.kept}, смотрю запросы глубже` });
  for (const city of cities) {
    for (const query of queries) {
     for (const [pid, prov] of provs) {
      if (signal.aborted || full()) break outer;
      if (cityFull(city) || queryFull(city, query)) continue; // этот город свою долю набрал, остальное возьмут другие
      const budget = pass === 1 ? firstBudget : Infinity;
      let scanned = 0;
      const group = GROUPS.find((g) => g.queries.includes(query))?.id || 'home';
      if (provs.length > 1) send({ type: 'status', message: `${providerName(pid)}: «${query}», ${city}` });
      send({ type: 'progress', city, query, ...stats, skippedBy, byCity });
      perQuery = 0;
      // в режиме «с плохим сайтом» большинство сайтов оказываются нормальными, поэтому просматриваем больше
      const maxItems = Math.min(onlyNew ? 500 : siteFilter === 'all' ? limit : Math.min(limit * (siteFilter === 'none_or_bad' ? 12 : 4), 600), budget);
      // Яндекс и 2ГИС через сайт умеют сами отбрасывать заведения с сайтом и листать дальше
      const webAccept =
        siteFilter === 'none' && pid !== '2gis' && pid !== 'demo'
          ? (d) => {
              const k = d.extId || `${d.name}|${d.address}`;
              if (runSeen.has(k)) return false;
              try { marketRecord({ ...d, kind: d.kind || detectKind(d.rubrics, d.name), group: d.group || group, city: d.city || city }); } catch {}
              if (!sanitizeContacts(d.contacts).website) return true;
              runSeen.add(k);
              seenIn(city);
              skip('site');
              return false;
            }
          : undefined;
      try {
        const gen =
          pid === '2gis'
            ? prov.mod.search({ key: s.dgisKey, tier: s.dgisTier, city, query, group, maxItems, state, signal })
            : prov.mod.search({ city, query, group, maxItems: onlyNew ? Math.min(500, budget) : webAccept ? limit : maxItems, signal, onStatus, accept: webAccept, maxScan: webAccept ? Math.min(500, onlyNew ? 500 : limit * 10, budget) : undefined });
        for await (const raw of gen) {
          if (signal.aborted) break outer;
          scanned++;
          const rk = raw.extId || `${raw.name}|${raw.address}`;
          if (runSeen.has(rk)) continue; // второй круг: это заведение уже разобрали
          runSeen.add(rk);
          seenIn(city);
          const draft = { ...raw, contacts: sanitizeContacts(raw.contacts), city: raw.city || city, group: raw.group || group };
          draft.kind ||= detectKind(draft.rubrics, draft.name);
          try { marketRecord(draft); } catch {}
          const hay = `${draft.name} ${(draft.rubrics || []).join(' ')}`;
          if (EXCLUDE_RE.test(hay)) skip('excluded');
          else if ((draft.reviews || 0) < minReviews) skip('reviews');
          else if (draft.rating && draft.rating < minRating) skip('rating');
          else if (excludeChains && (draft.chain || (draft.branchCount || 1) >= 2)) skip('chain');
          else if (draft.contacts.website && siteFilter === 'none') skip('site');
          else if ((why = prefilter(draft))) skip(why);
          else if (isKnown(draft)) skip('known'); // в Яндекс за сайтом ради него не ходим
          else if (!draft.contacts.website && webFinder && !webOff && siteFilter !== 'all') {
            webq.add(async () => {
              if (signal.aborted || full() || late(city) || store.isBlocked(draft)) return;
              if (excludeChains && (await isChainDraft(draft, pid))) return skip('chain');
              const d = await lookSite(draft);
              if (signal.aborted) return;
              const found = prefilter(d); // запись нашлась только в поиске
              if (found) return skip(found);
              const w = d.contacts.website;
              // бесплатная страница Яндекса своим сайтом не считается: такому заведению сайт нужен
              if (!w || (siteFilter === 'none' && isFreePage(hostOf(w)))) return keep(d, pid, city, query);
              if (siteFilter === 'none') return skip('site');
              const site = await checkSite(w);
              if (signal.aborted) return;
              if (siteSkip(site.status)) skip(siteSkip(site.status));
              else await keep({ ...d, site }, pid, city, query);
            });
            // не убегаем по карте далеко вперёд, пока эти не проверены
            if (webq.pending > 5) send({ type: 'status', message: 'Ищу сайты этих заведений в Яндексе' });
            while (webq.pending > 5 && !signal.aborted && !full()) await sleep(300);
          } else if (draft.contacts.website && siteFilter === 'none_or_bad') {
            if (draft.site?.status) {
              if (siteSkip(draft.site.status)) skip(siteSkip(draft.site.status));
              else await keep(draft, pid, city, query);
            } else {
              const dup = store.findDuplicate(draft);
              if (dup?.site?.status && Date.now() - (dup.site.checkedAt || 0) < 7 * 864e5) {
                if (siteSkip(dup.site.status)) skip(siteSkip(dup.site.status));
                else await keep({ ...draft, site: dup.site }, pid, city, query);
              } else {
                sites.add(async () => {
                  if (signal.aborted) return;
                  const site = await checkSite(draft.contacts.website);
                  if (signal.aborted) return;
                  if (siteSkip(site.status)) skip(siteSkip(site.status));
                  else await keep({ ...draft, site }, pid, city, query);
                });
              }
            }
          } else await keep(draft, pid, city, query);
          if (stats.seen % 10 === 0) send({ type: 'progress', city, query, ...stats, skippedBy, byCity });
          if (perQuery >= limit || full() || cityFull(city) || queryFull(city, query) || scanned >= budget) break;
        }
      } catch (e) {
        if (signal.aborted) break outer;
        const msg = e?.message || String(e);
        send({ type: 'error', message: `${query}, ${city}: ${msg}` });
        if (msg === lastErr || e?.fatal) break outer; // одна и та же ошибка дважды: дальше нет смысла
        lastErr = msg;
      }
     }
    }
  }
  }
  if (pids.includes('2gis') && state.contacts === false)
    send({ type: 'notice', code: 'no-contacts', message: 'Ключ 2ГИС не отдаёт контакты. Сайт и мессенджеры можно подтянуть кнопкой «Найти контакты» или выбрать источник «Яндекс Карты».' });

  if (!signal.aborted && webq.pending && !full()) {
    send({ type: 'status', message: `Ищу сайты последних заведений в Яндексе: ${webq.pending}` });
    while (webq.pending && !signal.aborted && !full()) await sleep(300);
  }
  await webFinder?.close();
  // дождаться проверок сайтов и поиска мессенджеров
  if (!signal.aborted && (sites.pending || finder.pending)) {
    send({ type: 'status', message: `Проверяю сайты и ищу мессенджеры: ${sites.pending + finder.pending}` });
    await sites.wait(60000);
    if (!signal.aborted) await finder.wait(60000);
  }
  store.logSearch({ cities, queries, ...stats, skippedBy, provider: provs.map(([id]) => id).join('+'), siteFilter, noBooking, target });
  send({ type: 'done', ...stats, skippedBy, target, byCity: cities.length > 1 ? byCity : undefined, aborted: signal.aborted });
  if (!signal.aborted) botEvent('search', { ...stats, cities, queries, fromBot: body.fromBot === true }).catch(() => {});
  res.end();
}

// ───────── экспорт в Excel ─────────
const PRES_TEXT = { nothing: 'Сайта нет', phone: 'Сайта нет, только телефон', socials: 'Сайта нет, только соцсети', site_dead: 'Сайт не открывается', site_bad: 'Плохой сайт', site_unchecked: 'Сайт не проверен', site_ok: 'Сайт нормальный', unknown: 'Контакты не получены' };
function exportXlsx(leads) {
  const st = Object.fromEntries(STATUSES.map((x) => [x.id, x.name]));
  const paid = (l) => (l.deal?.payments || []).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const columns = [
    { title: 'Название', width: 30 }, { title: 'Ниша', width: 18 }, { title: 'Город', width: 14 }, { title: 'Адрес', width: 34 },
    { title: 'Потенциал', type: 'number', width: 11 }, { title: 'Рейтинг', type: 'number', width: 9 }, { title: 'Отзывов', type: 'number', width: 9 },
    { title: 'Статус', width: 14 }, { title: 'Сайт', width: 24 }, { title: 'Адрес сайта', width: 26 }, { title: 'Запись онлайн', width: 14 }, { title: 'Сеть', width: 8 },
    { title: 'Телефон', width: 18 }, { title: 'Telegram', width: 18 }, { title: 'WhatsApp', width: 16 }, { title: 'VK', width: 22 }, { title: 'MAX', width: 18 }, { title: 'Instagram', width: 20 }, { title: 'Почта', width: 24 },
    { title: 'Демо', width: 34 }, { title: 'Касаний', type: 'number', width: 9 }, { title: 'Последнее касание', type: 'date', width: 14 }, { title: 'Напомнить', type: 'date', width: 12 },
    { title: 'Цена сделки', type: 'number', width: 12 }, { title: 'Оплачено', type: 'number', width: 11 }, { title: 'Поддержка в месяц', type: 'number', width: 12 },
    { title: 'Заметки', width: 40 }, { title: 'Яндекс Карты', width: 30 }, { title: '2ГИС', width: 30 }, { title: 'Добавлено', type: 'date', width: 12 },
  ];
  const rows = leads
    .sort((a, b) => (b.potential || 0) - (a.potential || 0))
    .map((l) => {
      const c = sanitizeContacts(l.contacts);
      const t = l.touches || [];
      return [
        l.name, KIND_LABEL[l.kind] || (l.rubrics || [])[0] || '', l.city, l.address,
        l.potential ?? '', l.rating || '', l.reviews || '',
        st[l.status] || l.status, PRES_TEXT[l.presence] || '', c.website, l.booking ? (l.booking.via && l.booking.via !== 'yandex' && l.booking.via !== 'other' ? l.booking.via : 'есть') : '', (l.branchCount || 1) >= 3 || l.chain ? 'да' : '',
        (c.phones || []).join(', '), c.telegram ? '@' + String(c.telegram).replace(/^@/, '') : '', c.whatsapp, c.vk, c.max, c.instagram, c.email,
        l.demo?.publishedUrl || '', t.length || '', t.length ? t[t.length - 1].at : '', l.followupAt || '',
        l.deal?.price || '', paid(l) || '', l.deal?.support || '',
        l.notes || '', l.links?.yandex || '', l.links?.dgis || '', l.createdAt || '',
      ];
    });
  return buildXlsx({ sheet: 'Заведения', columns, rows });
}

// ───────── готовое сообщение для быстрой отправки ─────────
// Карточка одновременно открывает мессенджер (через /go) и копирует текст в буфер: оба запроса должны получить один текст,
// поэтому держим его 10 минут и не генерируем ИИ дважды.
// Текст к демо говорит, есть ли у заведения фото: сначала смотрим, открываются ли они (раз в 12 часов).
async function withPhotoCheck(lead) {
  if (!lead.demo?.slug) return lead;
  const patch = await checkPhotos(lead).catch(() => null);
  return (patch && store.getLead(lead.id) && store.patchLead(lead.id, patch)) || lead;
}
const readyCache = new Map();
// несколько раз открывал демо и молчит: вместо обычного напоминания текст, на который легко ответить
const followupMessage = (lead, s, link) => hotMessage(lead, s) || plainFollowup(lead, s, link);

function readyMessage(lead, requestedVariant = '') {
  const s = store.settings();
  const link = lead.demo?.publishedUrl || '';
  const dueAt = followupDue(lead, s);
  // уже писали и срок напоминания подошёл: шлём напоминание; уже писали, но рано: всё равно напоминание, а не первое сообщение
  const hot = !!hotOf(lead);
  const due = hot || (!!dueAt && (lead.touches || []).length > 0);
  // A genuinely due follow-up remains a follow-up; an explicit choice affects fresh drafts only.
  const variant = due ? 'followup' : requestedVariant ? normVariant(requestedVariant) : lead.lastVariant && lead.lastVariant !== 'followup' ? normVariant(lead.lastVariant) : 'demo';
  const key = `${lead.id}|${variant}|${lead.demo?.slug || ''}|${link}|${!!s.linkFirst}|${lead.touches?.length || 0}${hot ? 'h' : ''}|${s.shortMsg ? 's' : s.msgTone || ''}|${ownerOf(lead)?.first || ''}|${lead.contacts?.website || ''}|${lead.site?.status || ''}|${lead.booking?.url || lead.booking?.via || ''}|${lead.badReview?.id || ''}`; // нашёлся сайт или запись: старый текст уже неправда
  const hit = readyCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60000) return hit.p;
  const p = (async () => {
    const d = msgInfo(await withPhotoCheck((await confirmSite(lead.id)) || lead));
    if (variant === 'followup') return { text: followupMessage(d, s, link), variant, link, ai: false };
    const out = await withTimeout(writeMessage(d, s, variant, link), 25000).catch(() => ({ text: templateMessage(d, s, variant, link), ai: false }));
    return { text: out.text, variant, link, ai: !!out.ai };
  })();
  readyCache.set(key, { at: Date.now(), p });
  if (readyCache.size > 200) readyCache.delete(readyCache.keys().next().value);
  return p;
}

// ───────── дозагрузка подробностей: товары, фото, мессенджеры ─────────

async function enrichLead(lead) {
  const report = { details: 'skipped', messengers: 'skipped', message: '', found: [] };
  let cur = lead;
  const pid = PROVIDER_BY_SOURCE[lead.source];
  if (pid) {
    const prov = await loadProvider(pid);
    if (prov.error || typeof prov.mod?.fetchDetails !== 'function') {
      report.details = 'missing';
      report.message = `Источник «${providerName(pid)}» недоступен`;
    } else {
      try {
        const s = store.settings();
        const d = await withTimeout(Promise.resolve(prov.mod.fetchDetails(lead, { key: s.dgisKey })), 120000, 'Карты не ответили за 2 минуты');
        const patch = { ...applyDetails(lead, d), detailsAt: Date.now() };
        cur = store.patchLead(lead.id, patch);
        report.details = 'ok';
        if (patch.goods) report.found.push(`товаров и услуг: ${patch.goods.length}`);
        if (patch.photos) report.found.push(`фото: ${patch.photos.length}`);
      } catch (e) {
        report.details = 'error';
        report.message = e.message;
      }
    }
  }
  const enrich = await loadEnrich();
  if (typeof enrich.mod?.findMessengers !== 'function') report.messengers = 'missing';
  else {
    try {
      const before = sanitizeContacts(cur.contacts);
      const extra = await withTimeout(Promise.resolve(enrich.mod.findMessengers(before)), 45000).catch(() => ({}));
      const contacts = mergeContacts(before, extra || {});
      for (const [k, n] of [['telegram', 'Telegram'], ['whatsapp', 'WhatsApp'], ['max', 'MAX'], ['vk', 'VK'], ['instagram', 'Instagram'], ['email', 'почта'], ['website', 'сайт']])
        if (!before[k] && contacts[k]) report.found.push(n);
      if (contacts.phones.length > before.phones.length) report.found.push('телефон');
      report.messengers = 'ok';
      const patch = { contacts, messengersCheckedAt: Date.now() };
      const contactSrc = markSource(cur, before, contacts, 'site');
      if (contactSrc) patch.contactSrc = contactSrc;
      if (before.website !== contacts.website) patch.site = null;
      cur = store.patchLead(lead.id, patch);
    } catch (e) {
      report.messengers = 'error';
    }
  }
  cur = store.patchLead(lead.id, { enrichedAt: Date.now() });
  if (needsSiteSearch(cur)) {
    cur = await findSiteFor(lead.id);
    if (cur.webSearch?.site && cur.webSearch.at > cur.enrichedAt) report.found.push('сайт');
  }
  return { ...withDemoInfo(cur), enrichReport: report };
}

// ───────── карточка целиком для настоящего сайта ─────────

const packing = new Set();
/** Свежие данные с карт, все фото и прайс в папку заведения и в один архив. Карты не ответили: берём то, что уже есть в базе. */
async function packLead(id) {
  let lead = store.getLead(id);
  let full = {}, note = '';
  // добавленные вручную тоже можно выгрузить с карт, если в карточке есть прямая ссылка на организацию
  const pid = PROVIDER_BY_SOURCE[lead.source] || (/\/maps\/org\//.test(lead.links?.yandex || '') ? 'yandex' : '');
  if (pid && pid !== 'demo') {
    const stop = new AbortController();
    try {
      const prov = await loadProvider(pid);
      if (prov.error || typeof prov.mod?.fetchDetails !== 'function') throw new Error(`Источник «${providerName(pid)}» недоступен`);
      full = (await withTimeout(Promise.resolve(prov.mod.fetchDetails(lead, { key: store.settings().dgisKey, full: true, signal: stop.signal })), 300000, 'Карты не ответили за 5 минут')) || {};
      if (!store.getLead(id)) throw Object.assign(new Error('Карточку удалили, пока собиралась выгрузка'), { gone: true });
      // в базе, как и раньше, короткий набор: полный нужен только в файле
      const short = { ...full, ...(full.goods ? { goods: full.goods.slice(0, 60) } : {}), ...(full.photos ? { photos: full.photos.slice(0, 12) } : {}) };
      lead = store.patchLead(id, { ...applyDetails(store.getLead(id), short), detailsAt: Date.now() });
      if (!full.goods?.length && !full.photos?.length) note = 'Карты не отдали свежие данные, взято то, что уже было в карточке';
    } catch (e) {
      stop.abort();
      if (e.gone) throw e;
      note = `${e.message}. Взято то, что уже было в карточке`;
    }
  }
  const out = await buildPack({ lead: withDemoInfo(lead), full, dir: orderDir(ORDERS_DIR, lead) });
  return { ...out, note };
}

// ───────── демо-сайт ─────────

const localTexts = createSlots(1);
async function ensureConfig(lead, { regenerate = false, ai = true } = {}) {
  if (lead.demo?.config && !regenerate) {
    // отзывы с карт появились позже самого демо: добавляем их, если пользователь список ещё не трогал
    const c = lead.demo.config;
    return { config: c.quotes || !lead.quotes?.length ? c : { ...c, quotes: lead.quotes, staff: c.staff?.length ? c.staff : lead.staff || [] }, aiError: null };
  }
  const s = store.settings();
  // нейросеть на этом же компьютере тянет один текст за раз: несколько сразу не ускорят, а упрутся во время ожидания
  const local = ai && hasAi(s) && /^(https?:\/\/)?(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(aiConfig(s).url || '');
  const r = await (local ? localTexts.run(() => composeDemo(lead, s, { ai })) : composeDemo(lead, s, { ai }));
  // логотип: прежний оставляем, снятый человеком не возвращаем, новый берём только с разрешения (settings.brandOk)
  const old = lead.demo?.config || {};
  if (old.logo) r.config = applyBrand(r.config, { logo: old.logo }, { paint: false });
  else if (old.noLogo) r.config.noLogo = true;
  else if (s.brandOk) {
    const b = await brandOf(lead).catch(() => null);
    if (b?.logo) r.config = applyBrand(r.config, b);
  }
  return r;
}

/** Логотип, цвет и фото с собственного сайта заведения (lib/logo.js). Чужой сайт не открываем: сначала проверка, что он их. */
async function brandOf(lead) {
  const l = (await confirmSite(lead.id)) || lead, site = confirmedSite(l);
  if (!site || isFreePage(hostOf(site))) return { logo: null, color: '', photos: [], why: 'nosite' };
  return withTimeout(siteBrand(/^https?:/i.test(site) ? site : 'https://' + site, l.name), 60000);
}

// Сохранить демо: файлы на диск, статус «Демо», по желанию сразу на Vercel. Общий для конструктора и «Демо всем».
async function saveDemo(lead, config, { publish = false, publisher = publishToVercel } = {}) {
  // Пока составляли сайт, автор мог приостановить выпуск демо.
  if (isBlocked() || isOff('demo')) throw new Error(isBlocked() ? 'Доступ к Витрине закрыт' : offText('demo'));
  const { slug } = writeSiteFiles(lead, config);
  const changed = JSON.stringify(lead.demo?.config) !== JSON.stringify(config);
  if (changed) {
    const dir = path.join(store.SITES_DIR, slug);
    for (const name of ['phone.png', 'phone.html', 'shot-phone.jpg', 'shot-desktop.jpg']) fs.rmSync(path.join(dir, name), { force: true });
  }
  let upd = store.patchLead(lead.id, { demo: { ...(lead.demo || {}), ...(changed ? { shotAt: null, videoAt: null, videoInfo: null, videoDeskAt: null, videoDeskInfo: null, promoAt: null, promoInfo: null } : {}), config, slug, savedAt: Date.now() }, ...(lead.status === 'new' || lead.status === 'work' ? { status: 'demo', statusAt: Date.now() } : {}) });
  const s = store.settings();
  let publishError = '';
  if (s.vercelToken && publish) {
    try {
      const r = await withTimeout(publisher(s.vercelToken, slug, withBeacon(renderSite(config), s.hubUrl, slug, wantOffer(lead, s, config))), 95000); // до 40 с на проверку вида (она ждёт своей очереди) и до 41 с на ссылку
      upd = store.patchLead(lead.id, { demo: { ...upd.demo, publishedUrl: r.url, publishedAt: Date.now(), project: r.project, beacon: !!s.hubUrl, ...(publisher === publishPublicDemo || r.verified ? { publicLink: publicDemoProof(r) } : upd.demo.publicLink ? { publicLink: null } : {}) } });
      await registerSite(slug, lead.name);
    } catch (e) {
      publishError = e.message;
    }
  }
  return { lead: upd, slug, publishError };
}

// ───────── видео демо: телефон (вертикальное) и компьютер (горизонтальное) ─────────
const VIDEO_FILES = { phone: 'preview.mp4', desktop: 'preview-desktop.mp4' };
const videoState = { id: '', name: '', mode: '', step: '', p: 0, startedAt: 0 };
const readMuxer = () => (readEmbedded('public/vendor/mp4-muxer.js') || fs.readFileSync(path.join(PUBLIC, 'vendor', 'mp4-muxer.js'))).toString('utf8');
// bitrate: предел потока, чтобы ролик влез в Telegram (боту можно отправлять файлы до 50 МБ)
async function recordVideos(lead, modes = ['phone', 'desktop'], { bitrate } = {}) {
  if (!lead.demo?.slug) throw new Error('Сначала сохраните демо');
  if (videoBusy) throw Object.assign(new Error('Уже записываю другое видео, подождите'), { code: 409 });
  videoBusy = true;
  Object.assign(videoState, { id: lead.id, name: lead.name, mode: modes[0], p: 0, startedAt: Date.now() });
  try {
    const slug = lead.demo.slug;
    const muxerSrc = readMuxer();
    const pr = await printer();
    const out = {};
    for (const mode of modes) {
      videoState.mode = mode;
      videoState.p = 0;
      const r = await withTimeout(
        pr.scrollVideo(selfUrl(`/demo/${slug}/?clean`), { muxerSrc, device: mode, onProgress: (p) => (videoState.p = p), ...(bitrate ? { bitrate } : {}) }),
        900000,
        'Видео записывалось слишком долго',
      );
      fs.writeFileSync(path.join(store.SITES_DIR, slug, VIDEO_FILES[mode]), r.mp4);
      out[mode] = { seconds: r.seconds, size: r.mp4.length, codec: r.codec, width: r.width, height: r.height };
    }
    const cur = store.getLead(lead.id) || lead;
    const patch = { ...cur.demo };
    if (out.phone) Object.assign(patch, { videoAt: Date.now(), videoInfo: out.phone });
    if (out.desktop) Object.assign(patch, { videoDeskAt: Date.now(), videoDeskInfo: out.desktop });
    return store.patchLead(lead.id, { demo: patch });
  } finally {
    videoBusy = false;
    Object.assign(videoState, { id: '', name: '', mode: '', p: 0, startedAt: 0 });
  }
}

// ───────── снимки демо: телефон в рамке и экран компьютера ─────────
const SHOT_V = 2; // до второй версии сайт в рамке снимался в четверть экрана: такие снимки переделываем
async function makeShots(id) {
  const lead = store.getLead(id);
  if (!lead?.demo?.slug) throw new Error('Сначала сохраните демо');
  const { slug, savedAt } = lead.demo;
  const { mod, error } = await loadModule('lib/demoshot.js');
  if (!mod) throw new Error(`Снимки недоступны: ${error}`);
  const r = await mod.demoShots(selfUrl(`/demo/${slug}/?clean`), lead.name);
  const cur = store.getLead(id);
  if (!cur?.demo?.slug || cur.demo.savedAt !== savedAt) throw Object.assign(new Error('Демо изменилось, повторите снимок'), { code: 409 });
  const dir = path.join(store.SITES_DIR, slug);
  fs.writeFileSync(path.join(dir, 'phone.png'), r.png);
  fs.writeFileSync(path.join(dir, 'shot-phone.jpg'), r.phone);
  fs.writeFileSync(path.join(dir, 'shot-desktop.jpg'), r.desktop);
  store.markDemo(id, { shotAt: Date.now(), shotV: SHOT_V });
  return store.getLead(id);
}
const shotSync = createShotSync({
  makeShots,
  fresh: (d) => d.shotV === SHOT_V && d.shotAt > (d.savedAt || 0),
  busy: () => videoBusy || bulkDemo.running || searching > 0,
  browser: async () => (await loadBrowser()).mod,
});

// ───────── личное видео для клиента: карты, проблема сайта, новый сайт с заявкой (lib/promo.js) ─────────
async function recordPromo(id, { problem = true, price = false } = {}) {
  let lead = store.getLead(id);
  if (!lead?.demo?.slug) throw new Error('Сначала сохраните демо');
  if (videoBusy) throw Object.assign(new Error('Уже записываю другое видео, подождите'), { code: 409 });
  videoBusy = true;
  const step = (t) => (videoState.step = t);
  Object.assign(videoState, { id, name: lead.name, mode: 'promo', step: '', p: 0, startedAt: Date.now() });
  try {
    // проблему сайта показываем только по свежей проверке: владелец мог всё починить
    if (problem && needsCheck(lead)) {
      step('Проверяю нынешний сайт заведения');
      try { lead = await withTimeout(runMobileCheck(id, step), 300000, 'Сайт проверялся слишком долго'); } catch (e) { console.error('Видео, проверка сайта:', e.message); }
      lead = store.getLead(id);
      if (!lead?.demo?.slug) throw new Error('Демо удалили во время съёмки');
    }
    const { slug } = lead.demo;
    const plan = promoPlan(lead, store.settings(), { problem, price });
    const shot = plan.problem?.shot ? path.join(CHECKS_DIR(id), path.basename(plan.problem.shot)) : '';
    const { mod, error } = await loadModule('lib/promo-record.js');
    if (!mod) throw new Error(`Видео недоступно: ${error}`);
    step('Снимаю сайт');
    const r = await withTimeout(
      mod.makePromo({ demoUrl: selfUrl(`/demo/${slug}/?clean`), stageUrl: selfUrl('/promo.html'), plan, shotFile: shot, muxerSrc: readMuxer(), onProgress: (p, t) => { videoState.p = p; step(t); } }),
      900000,
      'Видео записывалось слишком долго',
    );
    const cur = store.getLead(id);
    // пока снимали, демо поменяли или удалили: ролик уже не про него
    if (!cur?.demo?.slug || JSON.stringify(cur.demo.config) !== JSON.stringify(lead.demo.config)) throw new Error('Демо поменялось во время съёмки, запишите видео ещё раз');
    fs.writeFileSync(path.join(store.SITES_DIR, slug, 'promo.mp4'), r.mp4);
    return store.patchLead(id, { demo: { ...cur.demo, promoAt: Date.now(), promoInfo: { seconds: r.seconds, size: r.mp4.length, codec: r.codec, website: lead.contacts?.website || '', lines: promoLines(plan, r), message: promoMessage(lead, r.seconds, plan) } } });
  } finally {
    videoBusy = false;
    Object.assign(videoState, { id: '', name: '', mode: '', step: '', p: 0, startedAt: 0 });
  }
}

// Ролик для авторассылки: готовый свежий или новый. Видео пишется по одному, поэтому ждём своей очереди.
// Один и тот же ролик могут попросить дважды: заранее, пока идёт пауза, и перед самой отправкой
const promoJobs = new Map();
function promoFileFor(id) {
  if (promoJobs.has(id)) return promoJobs.get(id);
  const job = (async () => {
    const until = Date.now() + 30 * 60000;
    while (videoBusy && Date.now() < until) await new Promise((r) => setTimeout(r, 1000));
    let lead = store.getLead(id);
    // в ролике сказано «сайта нет»: как и перед отправкой текста, сначала ищем сайт (lib/send-check.js)
    if (sendChecks.findSite && needsSiteSearch(lead)) {
      lead = (await sendChecks.findSite(id)) || lead;
      if (needsSiteSearch(lead)) throw new Error('не вышло проверить в Яндексе, есть ли у заведения сайт');
    }
    const file = () => path.join(store.SITES_DIR, lead.demo.slug, 'promo.mp4');
    if (!promoFresh(lead) || !fs.existsSync(file())) lead = await recordPromo(id);
    return { file: file(), lead };
  })().finally(() => promoJobs.delete(id));
  promoJobs.set(id, job);
  return job;
}

// ───────── PDF-разбор для клиента: подробная пара к видео (lib/audit.js) ─────────
const auditing = new Set();
async function makeAudit(id, { price = false } = {}) {
  // про сайт пишем только по свежей проверке: владелец мог всё починить
  if (needsCheck(store.getLead(id))) {
    try { await withTimeout(runMobileCheck(id), 300000, 'Сайт проверялся слишком долго'); } catch (e) { console.error('Разбор, проверка сайта:', e.message); }
  }
  const lead = store.getLead(id);
  if (!lead) throw new Error('Лид не найден');
  const s = store.settings();
  const plan = auditPlan(lead, s, { price });
  const pr = await printer();
  const { mod } = await loadModule('lib/promo-record.js');
  const shots = {};
  const take = async (key, fn) => { try { shots[key] = (await fn()) || ''; } catch (e) { console.error(`Разбор, снимок ${key}:`, e.message); } };
  const tries = [take('photo', () => mod?.photoData(plan.photo))];
  if (['bad', 'good'].includes(plan.site.state)) {
    const vp = (lead.mobile?.viewports || []).find((v) => v.key === '390' && v.shot) || (lead.mobile?.viewports || []).find((v) => v.shot);
    tries.push(take('old', () => (vp ? 'data:image/jpeg;base64,' + fs.readFileSync(path.join(CHECKS_DIR(id), path.basename(vp.shot))).toString('base64') : '')));
  }
  if (plan.offer) {
    const demo = selfUrl(`/demo/${lead.demo.slug}/?clean`);
    for (const [key, at] of [['top', ''], ['services', '#services'], ['booking', '#booking']]) tries.push(take(key, () => pr.screenshotJpeg(demo, { width: 390, height: 780, scale: 2, mobile: true, at })));
  }
  await Promise.all(tries);
  const file = path.join(DOCS_DIR(), `audit-${id}`);
  fs.writeFileSync(file + '.html', auditHtml(plan, shots, s, priceFonts()));
  const buf = await pr.pdf(selfUrl(`/demo/_docs/audit-${id}.html`));
  if (!store.getLead(id)) throw new Error('Лид удалён, пока собирался разбор');
  fs.writeFileSync(file + '.pdf', buf);
  const pages = (buf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
  return store.patchLead(id, { auditAt: Date.now(), auditInfo: { state: plan.site.state, title: plan.title, pages, size: buf.length, message: auditMessage(plan, pages) } });
}

// ───────── рейд по улице: листовки с кодом на демо и маршрутный лист (lib/raid.js, lib/flyers.js) ─────────
const raid = createRaid({
  store,
  fonts: priceFonts,
  link: (demo) => flyerLink(demo, store.settings().vercelToken),
  shot: async (slug) => (await printer()).screenshotJpeg(selfUrl(`/demo/${slug}/?clean`), { width: 390, height: 780, scale: 2, mobile: true }),
  pdf: async (html, name) => {
    const file = path.join(DOCS_DIR(), name);
    fs.writeFileSync(file + '.html', html);
    fs.writeFileSync(file + '.pdf', await (await printer()).pdf(selfUrl(`/demo/_docs/${name}.html`)));
    return `/demo/_docs/${name}.pdf`;
  },
});

// ───────── «Демо всем»: по несколько сразу, в фоне (lib/bulk-demo.js) ─────────
const demoSlots = createSlots(2); // общий предел для «Демо всем» и авторассылки
const setDemoSlots = () => (demoSlots.limit = demoParallel(store.settings().demoParallel));
const bulkDemo = createBulkDemo({
  slots: demoSlots,
  getLead: store.getLead,
  settings: store.settings,
  hasAi,
  enrich: enrichLead,
  compose: ensureConfig,
  save: saveDemo,
  publishers: { plain: publishToVercel, checked: publishPublicDemo },
  verifiedUrl: verifiedDemoUrl,
  record: recordVideos,
  videoBusy: () => videoBusy,
  videoState: () => videoState,
  videoModes: Object.keys(VIDEO_FILES),
});

// Демо для авторассылки (lib/outreach.js): как «Демо всем» — прайс и фото с карт, автоподбор стиля под заведение,
// тексты нейросети, публикация на Vercel (если есть ключ), чтобы в сообщении была живая ссылка.
const makingDemo = new Map(); // одно заведение дважды не собираем: рассылка готовит демо заранее
function makeDemoFor(id, opts) {
  if (!makingDemo.has(id)) {
    setDemoSlots();
    makingDemo.set(id, demoSlots.run(() => makeDemoNow(id, opts)).finally(() => makingDemo.delete(id)));
  }
  return makingDemo.get(id);
}
async function makeDemoNow(id, { onStep = () => {} } = {}) {
  let lead = store.getLead(id);
  if (!lead) throw new Error('Карточки нет в базе');
  if (lead.demo?.slug) return lead;
  if (isOff('demo')) throw new Error(offText('demo'));
  const s = store.settings();
  if (SEARCH_WEB && needsSiteSearch(lead)) {
    onStep(`Проверяю, нет ли у «${lead.name}» своего сайта`);
    lead = await findSiteFor(id);
  }
  if (!lead.detailsAt && !(lead.goods || []).length && lead.source === '2gis' && s.dgisKey) {
    onStep(`Подтягиваю прайс и фото «${lead.name}»`);
    try { await enrichLead(lead); lead = store.getLead(id) || lead; } catch {}
  }
  onStep(hasAi(s) ? `Нейросеть пишет тексты сайта «${lead.name}»` : `Собираю сайт «${lead.name}»`);
  const r = await ensureConfig(lead, { regenerate: true, ai: true });
  onStep(s.vercelToken ? `Публикую демо «${lead.name}»` : `Сохраняю демо «${lead.name}»`);
  const saved = await saveDemo(lead, r.config, { publish: !!s.vercelToken });
  return saved.lead;
}

// Ответ заведения (lib/outreach.js нашёл его в переписке): уведомление в Telegram-пульт
function onOutreachAlert(a) {
  return botEvent('guard', a).catch(() => {});
}
// Проба рассылки: первое сообщение в Telegram-пульт. true — дошло до человека
const onOutreachTrial = (t) => botEvent('trial', t);
/** Готовый файл для клиента на диске: видео демо, личное видео, PDF-аудит. '' — файла нет */
function clientFile(lead, kind) {
  const name = { promo: 'promo.mp4', ...VIDEO_FILES }[kind];
  const f = kind === 'audit' ? path.join(DOCS_DIR(), `audit-${lead.id}.pdf`) : lead.demo?.slug ? path.join(store.SITES_DIR, lead.demo.slug, name) : '';
  return f && fs.existsSync(f) ? f : '';
}
function onLeadReply(lead, reply) {
  return botEvent('reply', { id: lead.id, name: lead.name, ...reply }).catch(() => {});
}

function writeSiteFiles(lead, config) {
  const slug = lead.demo?.slug || slugify(lead.name, lead.id);
  const html = renderSite(config);
  const dir = path.join(store.SITES_DIR, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  return { slug, html };
}

// ───────── роутер ─────────

let extApi = null;
let outreachApi = null;
async function api(req, res, url) {
  const m = req.method;
  const p = url.pathname;
  // автор закрыл доступ этой установке (lib/usage.js): работает только экран с объяснением и выгрузка своей базы
  if (p === '/api/access' && m === 'GET') return json(res, 200, accessInfo());
  if (p === '/api/access/check' && m === 'POST') return json(res, 200, { ok: await checkAccess(), blocked: isBlocked() });
  // ключ доступа (lib/hubkeys.js): после него обновления проверяем сразу
  if (p === '/api/access/key' && m === 'POST') {
    try {
      await setKey((await readBody(req)).key);
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
    if (process.env.VITRINA_NO_UPDATES !== '1') checkUpdate().catch(() => {});
    return json(res, 200, accessInfo());
  }
  if (p === '/api/access/request' && m === 'POST') {
    try {
      await requestAccess((await readBody(req)).text);
      return json(res, 200, accessInfo());
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }
  // закрыли доступ: написать автору в бот. Другое отсюда не отправить
  if (p === '/api/access/appeal' && m === 'POST') {
    if (!isBlocked()) return json(res, 400, { error: 'Доступ уже открыт. Нажмите «Проверить снова».' });
    try {
      await appeal((await readBody(req)).text);
      return json(res, 200, { ok: true });
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }
  if (p === '/api/access/read' && m === 'POST') {
    readMessage((await readBody(req)).id);
    return json(res, 200, { ok: true });
  }
  if (p === '/api/access/forget' && m === 'POST') {
    const deleted = await forgetInstall();
    return json(res, deleted ? 200 : 202, { ok: true, deleted });
  }
  if (isBlocked() && !(m === 'POST' && p === '/api/terms/accept' && !store.settings().terms?.data) && !(m === 'GET' && ['/api/backup', '/api/export.xlsx'].includes(p))) return json(res, 423, { error: 'Доступ к Витрине закрыт', locked: true });
  const parts = p.split('/').filter(Boolean); // ['api', ...]
  // автор отключил часть функций этой установке (lib/usage.js): остальное работает как обычно
  const gate = m === 'GET' || m === 'DELETE' ? ''
    : p === '/api/search' || p === '/api/scout/run' ? 'search'
    : /^\/api\/outreach\/(file|send\/(start|resume|one))$/.test(p) ? 'send'
    : ['/api/tgbot/test', '/api/tgbot/pair', '/api/tgbot/restart', '/api/tgbot/draft'].includes(p) ? 'bot'
    : p === '/api/demo/bulk' || /^\/api\/leads\/[^/]+\/demo(\/(publish|edits|words|design|brand))?$/.test(p) ? 'demo'
    : '';
  if (gate && isOff(gate)) return json(res, 403, { error: offText(gate), off: gate });
  // расширение браузера (lib/extapi.js)
  if (p.startsWith('/api/ext/')) return (extApi ||= createExtApi({ json, readBody, withDemoInfo, enrichLead }))(req, res, url);
  // обновления программы из GitHub Releases (lib/updater.js)
  if (p === '/api/update/install' && m === 'POST') {
    const b = await readBody(req).catch(() => ({}));
    // рассылку придерживаем, только если правда есть что ставить
    if (updStatus().installKind === 'auto' && updStatus().download.state === 'done') {
      try {
        return json(res, 200, await hold.around(() => installUpdate(shutdown), { to: updStatus().latest?.version, bot: b?.bot === true }));
      } catch (e) { return json(res, 400, { error: e.message }); }
    }
  }
  if (p === '/api/update' || p.startsWith('/api/update/')) return updateApi(req, res, url, { json, shutdown });
  // Telegram-бот: пульт программы (lib/tgbot.js)
  if (p === '/api/tgbot' || p.startsWith('/api/tgbot/')) return tgbotApi(req, res, url, { json, readBody });
  // автозапуск вместе с Windows (lib/autostart.js)
  if (p === '/api/autostart') {
    try {
      return json(res, 200, m === 'POST' ? await autostart.set((await readBody(req)).on === true) : await autostart.status());
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }
  // чат-помощник в углу программы (lib/assistant.js)
  if (p === '/api/assistant' || p.startsWith('/api/assistant/')) return assistantApi(req, res, url, { json, readBody, decorate: withDemoInfo });
  // мессенджеры по номеру и автоотправка (lib/outreach.js, lib/messengers.js)
  if (p === '/api/outreach' || p.startsWith('/api/outreach/')) return (outreachApi ||= createOutreachApi({ json, readBody, readyMessage, withDemoInfo, makeDemo: makeDemoFor, makePromo: promoFileFor, onReply: onLeadReply, onAlert: onOutreachAlert, onTrial: onOutreachTrial, clientFile, checks: sendChecks }))(req, res, url);

  if (p === '/api/state' && m === 'GET') {
    return json(res, 200, {
      settings: publicSettings(),
      // skip: проверочные запуски (scripts/verify-*) с пустой базой, окно условий им мешало бы
      terms: { app: VERSION, accepted: store.settings().terms, deletionPending: deletionPending(), skip: process.env.VITRINA_NO_TERMS === '1' },
      groups: GROUPS,
      statuses: STATUSES,
      kinds: KIND_LABEL,
      providers: providersInfo(),
      siteFilters: SITE_FILTERS,
      leads: store.allLeads().map(withDemoInfo),
      blacklist: store.blacklist().length,
      recovered: store.recovered,
    });
  }

  // согласие с условиями (public/terms.md, окно: public/js/terms.js). Работу сервера оно не держит
  if (p === '/api/terms/accept' && m === 'POST') {
    const b = await readBody(req);
    const terms = { edition: String(b.edition || '').replace(/\D/g, '').slice(0, 6), app: VERSION, at: Date.now(), data: b.data === true };
    if (terms.data && b.device === true && b.privacy === '5' && terms.edition === '5') {
      terms.device = true;
      terms.privacy = b.privacy;
    }
    store.updateSettings({ terms });
    rememberDeviceChoice(terms);
    // первый запуск: сразу узнаём, нужен ли ключ. Нет связи: долго не держим
    await Promise.race([checkAccess().catch(() => {}), sleep(6000)]);
    return json(res, 200, { ...terms, locked: isBlocked() });
  }

  if (p === '/api/settings' && m === 'PUT') {
    const b = await readBody(req);
    const patch = { ...b };
    const prevTok = store.settings().tgToken;
    const KEYS = ['dgisKey', ...AI_KEY_FIELDS, 'vercelToken', 'ghToken', 'tgToken'];
    for (const k of KEYS) if (!patch[k]) delete patch[k]; // пустое поле не затирает ключ
    for (const k of AI_KEY_FIELDS) if (patch[k]) patch[k] = String(patch[k]).trim();
    if (Array.isArray(b.clear)) for (const k of b.clear) if (KEYS.includes(k)) patch[k] = '';
    if ('aiProvider' in patch && !AI_PROVIDERS.some((x) => x.id === patch.aiProvider)) delete patch.aiProvider;
    if ('aiFormat' in patch) patch.aiFormat = patch.aiFormat === 'anthropic' ? 'anthropic' : 'openai';
    if ('aiUrl' in patch) patch.aiUrl = String(patch.aiUrl || '').trim().slice(0, 300);
    if ('aiModels' in patch) {
      const cur = { ...(store.settings().aiModels || {}) };
      for (const [k, v] of Object.entries(patch.aiModels || {})) if (AI_PROVIDERS.some((x) => x.id === k)) cur[k] = String(v || '').trim().slice(0, 120);
      patch.aiModels = cur;
    }
    for (const k of ['hubSecret', 'hubUrl', 'hubCursor', 'hubState', 'hubVersion', 'hubDeployedAt', 'hubKeysHash', 'vercelTrash', 'tgOwner', 'tgOwnerName', 'tgPair', 'tgProfileFor', 'tgKeys', 'tgDigestAt', 'tgUpdateSeen', 'updating', 'tgBotName', 'outreach', 'autostart', 'terms', 'scout']) delete patch[k]; // их ведёт только сервер
    if (patch.tgToken) patch.tgToken = String(patch.tgToken).trim();
    if (patch.ghToken) patch.ghToken = String(patch.ghToken).trim();
    for (const k of ['priceFrom', 'priceSupport', 'minRating', 'minReviews', 'followupDays', 'followupMax', 'prepayPercent', 'devDays']) if (k in patch) patch[k] = Number(patch[k]) || 0;
    if ('salesGoal' in patch) patch.salesGoal = Math.min(50, Math.max(0, Math.round(Number(patch.salesGoal)) || 0));
    if ('demoExpire' in patch) patch.demoExpire = !!patch.demoExpire;
    if ('demoExpireDays' in patch) patch.demoExpireDays = Math.min(60, Math.max(1, Math.round(Number(patch.demoExpireDays)) || 3));
    if ('wantButton' in patch) patch.wantButton = patch.wantButton !== false;
    if ('demoTour' in patch) patch.demoTour = patch.demoTour !== false;
    if ('demoParallel' in patch) patch.demoParallel = cleanParallel(patch.demoParallel);
    if ('autoPublish' in patch) patch.autoPublish = !!patch.autoPublish;
    if ('brandOk' in patch) patch.brandOk = patch.brandOk === true;
    if ('cloudKeys' in patch) patch.cloudKeys = patch.cloudKeys !== false;
    if ('linkFirst' in patch) patch.linkFirst = !!patch.linkFirst;
    if ('shortMsg' in patch) patch.shortMsg = !!patch.shortMsg;
    if ('msgTone' in patch) patch.msgTone = ['business', 'friendly'].includes(patch.msgTone) ? patch.msgTone : '';
    if ('discordRpc' in patch) patch.discordRpc = !!patch.discordRpc;
    if ('discordStats' in patch) patch.discordStats = !!patch.discordStats;
    if ('tiktokMode' in patch) patch.tiktokMode = !!patch.tiktokMode;
    if ('tiktokStats' in patch) patch.tiktokStats = cleanVideo(patch.tiktokStats);
    if ('pay' in patch) patch.pay = cleanPay(patch.pay);
    if ('pricelist' in patch) patch.pricelist = cleanPricelist(patch.pricelist);
    if ('discordAppId' in patch) patch.discordAppId = String(patch.discordAppId || '').replace(/\D/g, '').slice(0, 24);
    if ('provider' in patch && !PROVIDER_IDS.includes(patch.provider)) delete patch.provider;
    if ('browser' in patch && !['auto', 'edge', 'chrome'].includes(patch.browser)) delete patch.browser;
    store.updateSettings(patch);
    if ('browser' in patch) applyBrowserPref();
    if (['vercelToken', 'ghToken', 'cloudKeys', 'aiProvider', 'aiModels', 'aiUrl', 'aiFormat', ...AI_KEY_FIELDS].some((k) => k in patch)) refreshHubKeys();
    if (patch.vercelToken) scheduleVercelTrash(1000);
    if (['discordRpc', 'discordStats', 'discordAppId'].some((k) => k in patch)) refreshDiscord();
    if (patch.tgToken || (Array.isArray(b.clear) && b.clear.includes('tgToken'))) {
      if (patch.tgToken !== undefined && patch.tgToken !== prevTok) store.updateSettings({ tgOwner: '', tgOwnerName: '', tgProfileFor: '' });
      restartBot().catch(() => {});
    }
    return json(res, 200, { ...publicSettings(), browserRestart: 'browser' in patch && modCache.has('lib/browser/cdp.js') });
  }

  if (p === '/api/demo-expire' && m === 'GET') return json(res, 200, { items: demoExpire.list(), unsure: demoExpire.unsure() });

  if (p === '/api/discord' && m === 'GET') return json(res, 200, discordStatus());

  // ───────── прайс: карточка-картинка и PDF (lib/pricelist.js) ─────────
  if (p === '/api/pricelist' && m === 'GET') {
    const dir = path.join(store.SITES_DIR, '_docs');
    const at = (f) => { try { return fs.statSync(path.join(dir, f)).mtimeMs; } catch { return 0; } };
    return json(res, 200, { pricelist: pricelistOf(store.settings()), custom: !!store.settings().pricelist, defaults: DEFAULT_PRICELIST, cardAt: at('pricelist-card.png'), pdfAt: at('pricelist.pdf') });
  }
  // предпросмотр без сохранения: { pricelist, kind: 'card' | 'pdf' } → HTML
  if (p === '/api/pricelist/preview' && m === 'POST') {
    const b = await readBody(req);
    const pl = cleanPricelist(b.pricelist) || pricelistOf(store.settings());
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(b.kind === 'pdf' ? pricePdfHtml(pl, store.settings()) : priceCardHtml(pl, store.settings()));
  }
  if ((p === '/api/pricelist/card' || p === '/api/pricelist/pdf') && m === 'POST') {
    const b = await readBody(req);
    if (b.pricelist) store.updateSettings({ pricelist: cleanPricelist(b.pricelist) });
    const s = store.settings();
    const pl = pricelistOf(s);
    const card = p.endsWith('/card');
    const file = card ? 'pricelist-card' : 'pricelist';
    fs.writeFileSync(path.join(DOCS_DIR(), file + '.html'), card ? priceCardHtml(pl, s) : pricePdfHtml(pl, s));
    const html = `/demo/_docs/${file}.html`;
    try {
      const pr = await printer();
      const buf = card ? await pr.screenshot(selfUrl(html), { width: 1080, height: 1350, scale: 2, fullHeight: true, maxHeight: 4000 }) : await pr.pdf(selfUrl(html));
      fs.writeFileSync(path.join(DOCS_DIR(), file + (card ? '.png' : '.pdf')), buf);
      return json(res, 200, { ok: true, url: `/demo/_docs/${file}${card ? '.png' : '.pdf'}?t=${Date.now()}`, html });
    } catch (e) {
      return json(res, 200, { ok: false, message: `Браузер для снимков не запустился (${e.message}). Откройте страницу и сохраните через Ctrl+P или снимок экрана.`, html });
    }
  }

  if (p === '/api/test/dgis' && m === 'POST') {
    try {
      const b = await readBody(req);
      const key = b.key || store.settings().dgisKey;
      if (!key) throw new Error('Ключ не указан');
      return json(res, 200, await dgisPing(key));
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }
  if (p === '/api/test/provider' && m === 'POST') {
    const b = await readBody(req);
    const pid = PROVIDER_IDS.includes(b.provider) ? b.provider : store.settings().provider;
    if (pid === '2gis') {
      const key = store.settings().dgisKey;
      if (!key) return json(res, 200, { ok: false, message: 'Нужен ключ 2ГИС' });
      return json(res, 200, await dgisPing(key).catch((e) => ({ ok: false, message: e.message })));
    }
    const prov = await loadProvider(pid);
    if (prov.error || typeof prov.mod?.ping !== 'function') return json(res, 200, { ok: false, message: `Источник «${providerName(pid)}» недоступен: ${prov.error || 'нет проверки'}` });
    try {
      const r = await withTimeout(Promise.resolve(prov.mod.ping()), 90000);
      return json(res, 200, { ok: !!r?.ok, message: r?.message || (r?.ok ? 'Работает' : 'Не работает') });
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }
  // Проверка нейросети. Можно передать несохранённые provider/url/format/model/key: проверится то, что введено в форме
  if ((p === '/api/test/ai' || p === '/api/test/deepseek') && m === 'POST') {
    try {
      const b = await readBody(req);
      const over = p === '/api/test/deepseek' ? { provider: 'deepseek', key: b.key } : aiOver(b);
      return json(res, 200, await pingAi(store.settings(), over));
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }
  if (p === '/api/ai/models' && m === 'POST') {
    try {
      const b = await readBody(req);
      return json(res, 200, { ok: true, models: await listModels(store.settings(), aiOver(b)) });
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message, models: [] });
    }
  }
  // Сборщик заявок и Telegram-бот в вашем Vercel
  if (p.startsWith('/api/hub/') && m === 'POST') {
    const act = p.slice(9);
    try {
      if (act === 'setup') {
        const r = await setupHub();
        const st = await checkHub({ redeploy: false }).catch((e) => ({ error: e.message }));
        restartBot().catch(() => {}); // бот переезжает в сборщик на Vercel
        return json(res, 200, { ok: true, url: r.url, state: st, settings: publicSettings() });
      }
      if (act === 'check') {
        const st = await checkHub();
        restartBot().catch(() => {});
        return json(res, 200, { ok: true, state: st, settings: publicSettings() });
      }
      if (act === 'pull') { const r = await pullEvents(); return json(res, 200, { ok: true, events: r.events, opens: r.opens || 0, inq: r.leads || 0, news: r.news || [], leads: (r.ids || []).map((x) => store.getLead(x)).filter(Boolean).map(withDemoInfo) }); }
      if (act === 'test') return json(res, 200, await hubNotify('Проверка связи из Витрины. Уведомления работают.'));
      if (act === 'seen') {
        const b = await readBody(req);
        const l = store.getLead(String(b.id || ''));
        if (l) store.patchLead(l.id, { seenOpen: true, seenInquiry: true });
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Нет такого действия' });
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message, settings: publicSettings() });
    }
  }

  // токен GitHub для раздачи обновлений: видит ли он релизы
  if (p === '/api/test/github' && m === 'POST') {
    try {
      const b = await readBody(req);
      const key = String(b.key || store.settings().ghToken || '').trim();
      if (!key) throw new Error('Токен не указан');
      const r = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, { headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'user-agent': 'Vitrina' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(r.status === 401 ? 'GitHub не принял токен' : r.status === 404 ? 'Токен не видит репозиторий vitrina: проверьте, что он выбран и есть право Contents: Read-only' : `GitHub ответил ${r.status}`);
      return json(res, 200, { ok: true });
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }

  if (p === '/api/test/vercel' && m === 'POST') {
    try {
      const b = await readBody(req);
      const key = b.key || store.settings().vercelToken;
      if (!key) throw new Error('Токен не указан');
      return json(res, 200, await pingVercel(key));
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }

  // Окно браузера, в котором идёт поиск по картам: показать (для проверки «я не робот») или спрятать
  if (parts[1] === 'browser' && m === 'POST' && ['show', 'hide', 'close'].includes(parts[2])) {
    const br = await loadBrowser();
    const fn = br.mod?.[{ show: 'showWindow', hide: 'hideWindow', close: 'closeBrowser' }[parts[2]]];
    if (typeof fn !== 'function') return json(res, 200, { ok: false, message: 'Управление браузером недоступно' });
    try {
      await withTimeout(Promise.resolve(fn()), 15000);
      return json(res, 200, { ok: true });
    } catch (e) {
      return json(res, 200, { ok: false, message: e.message });
    }
  }

  if (p === '/api/search' && m === 'POST') {
    const b = await readBody(req);
    searching++;
    const list = (x) => (Array.isArray(x) ? x : []).map(String).slice(0, 3).join(', ');
    const me = { what: [list(b.queries), list(b.cities)].filter(Boolean).join(', ').slice(0, 120), bot: b.fromBot === true };
    searches.add(me);
    try { return await runSearch(req, res, b, me); } finally { searching--; searches.delete(me); }
  }
  // что программа делает прямо сейчас (рассылка и мессенджеры: /api/outreach, поиск из бота знает сам бот)
  if (p === '/api/running' && m === 'GET') {
    const { mode, name, step, p: done } = videoState;
    return json(res, 200, { searches: [...searches].filter((x) => !x.bot).map(({ what }) => ({ what })), bulk: bulkDemo.view(), video: videoBusy ? { name, mode, step, p: Math.round(done * 100) } : null });
  }

  if (p === '/api/leads' && m === 'POST') {
    const b = await readBody(req);
    b.name = String(b.name || '').trim();
    if (!b.name) return json(res, 400, { error: 'Нужно название' });
    const c = sanitizeContacts({ ...emptyContacts(), ...(b.contacts || {}) });
    const kind = b.kind || detectKind([], b.name);
    const draft = {
      source: 'manual',
      name: b.name,
      kind,
      group: groupOfKind(kind),
      rubrics: [],
      city: b.city || '',
      address: b.address || '',
      rating: Number(b.rating) || 0,
      reviews: Number(b.reviews) || 0,
      branchCount: 1,
      links: b.links || { dgis: '', yandex: '' },
      contacts: c,
      contactsKnown: true,
      verification: verification(b.verification),
    };
    const issue = checkNewLead(draft);
    if (issue) return json(res, 409, { code: issue, error: issue === 'blocked' ? 'Заведение в чёрном списке' : 'Такое заведение уже есть в базе' });
    const lead = store.addLead(draft);
    return json(res, 200, withDemoInfo(lead));
  }

  if (p === '/api/leads/bulk-delete' && m === 'POST') {
    const b = await readBody(req);
    const all = store.allLeads();
    let ids;
    if (Array.isArray(b.ids)) ids = b.ids.map(String);
    else if (b.status) ids = all.filter((l) => l.status === b.status).map((l) => l.id);
    else if (b.kind) ids = all.filter((l) => l.kind === b.kind).map((l) => l.id);
    else if (b.source) ids = all.filter((l) => l.source === b.source).map((l) => l.id);
    else if (b.all === true) ids = all.map((l) => l.id);
    else return json(res, 400, { error: 'Укажите, что удалять: ids, status, kind или all' });
    if (b.block) store.blockMany(ids, b.reason || 'удалён с запретом');
    const removed = store.removeMany(ids);
    removed.forEach(removeLeadFiles);
    return json(res, 200, { deleted: removed.length, ids: removed.map((l) => l.id), unpublished: removed.filter((l) => l.demo?.publishedUrl).length });
  }

  // Рейд по улице: собрать листовки, ход сборки, отметка «отдал»
  if (p === '/api/raid/flyers' && m === 'GET') {
    const st = raid.view();
    return json(res, 200, { ...st, leads: (st.result?.ids || []).map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo) });
  }
  if (p === '/api/raid/flyers' && m === 'POST') {
    const b = await readBody(req);
    const ids = [...new Set(Array.isArray(b.ids) ? b.ids.map(String) : [])].filter((id) => store.getLead(id));
    if (!ids.length) return json(res, 400, { error: 'Не выбрано ни одного заведения' });
    if (ids.length > RAID_MAX) return json(res, 400, { error: `За один раз не больше ${RAID_MAX} заведений` });
    try {
      return json(res, 200, raid.start(ids, { color: b.color !== false, per: Number(b.per) === 4 ? 4 : 2, title: String(b.title || 'Маршрут').slice(0, 120) }));
    } catch (e) {
      return json(res, 409, { error: e.message });
    }
  }
  if (p === '/api/raid/given' && m === 'POST') {
    const b = await readBody(req);
    const l = store.getLead(String(b.id || ''));
    if (!l?.flyer) return json(res, 400, { error: 'Листовка этому заведению ещё не напечатана' });
    return json(res, 200, withDemoInfo(store.patchLead(l.id, { flyer: { ...l.flyer, given: b.on === false ? 0 : Date.now() } })));
  }

  // «Демо всем»: запуск, ход, отмена
  if (p === '/api/demo/bulk' && m === 'GET') {
    // leads=a,b: свежие карточки тех, что только что готовы
    const want = (url.searchParams.get('leads') || '').split(',').filter(Boolean).slice(0, 50);
    return json(res, 200, { ...bulkDemo.view(), leads: want.map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo) });
  }
  if (p === '/api/demo/bulk' && m === 'DELETE') {
    bulkDemo.stop();
    return json(res, 200, bulkDemo.view());
  }
  // уже собираются: новые встают в ту же очередь
  if (p === '/api/demo/bulk' && m === 'POST') {
    const b = await readBody(req);
    const leads = [...new Set(Array.isArray(b.ids) ? b.ids.map(String) : [])].map((id) => store.getLead(id)).filter(Boolean).slice(0, 200);
    if (!leads.length) return json(res, 400, { error: 'Не выбрано ни одного заведения' });
    if ('parallel' in b) store.updateSettings({ demoParallel: cleanParallel(b.parallel) });
    setDemoSlots();
    const opts = { ai: b.ai !== false, publish: !!b.publish, verifyPublic: !!b.publish && url.searchParams.get('verifyPublic') === '1', video: !!b.video, rebuild: !!b.rebuild, videoModes: Array.isArray(b.videoModes) ? b.videoModes : Object.keys(VIDEO_FILES) };
    try {
      const added = bulkDemo.add(leads.map(({ id, name }) => ({ id, name })), opts);
      return json(res, 200, { added, ...bulkDemo.view() });
    } catch (e) {
      return json(res, 409, { error: e.message, ...bulkDemo.view() });
    }
  }

  if (p === '/api/leads/bulk-status' && m === 'POST') {
    const b = await readBody(req);
    if (!STATUSES.some((s) => s.id === b.status)) return json(res, 400, { error: 'Нет такого статуса' });
    const out = [];
    for (const id of new Set(Array.isArray(b.ids) ? b.ids.map(String) : [])) {
      const lead = store.getLead(String(id));
      if (!lead) continue;
      const patch = statusPatch(lead, b.status);
      out.push(withDemoInfo(Object.keys(patch).length ? store.patchLead(lead.id, patch) : lead));
    }
    return json(res, 200, { updated: out.length, leads: out });
  }

  // ── чёрный список ──
  // GET без ids — вся база; выборка передаётся POST-ом, чтобы не упираться в предел длины URL.
  if (p === '/api/export.xlsx' && (m === 'GET' || m === 'POST')) {
    const selected = m === 'POST' || url.searchParams.has('ids');
    const raw = m === 'POST' ? (await readBody(req))?.ids : (url.searchParams.get('ids') || '').split(',');
    const ids = Array.isArray(raw) ? [...new Set(raw.filter(id => typeof id === 'string').map(id => id.trim()).filter(Boolean))] : [];
    if (selected && !ids.length) return json(res, 400, { error: 'Не выбрано ни одного заведения для экспорта' });
    const leads = (selected ? ids.map(id => store.getLead(id)).filter(Boolean) : store.allLeads()).map(withDemoInfo);
    if (selected && !leads.length) return json(res, 404, { error: 'Выбранные заведения больше не найдены' });
    const buf = exportXlsx(leads);
    const d = new Date();
    const name = `vitrina-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.xlsx`;
    res.writeHead(200, {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${name}"`,
      'content-length': buf.length,
      'cache-control': 'no-store',
    });
    return res.end(buf);
  }
  // Резервная копия базы файлом. ?keys=1: вместе с ключами DeepSeek, 2ГИС и Vercel
  if (p === '/api/backup' && m === 'GET') {
    const withKeys = url.searchParams.get('keys') === '1';
    const body = Buffer.from(JSON.stringify(store.snapshot({ withKeys })));
    const d = new Date();
    const name = `vitrina-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="${name}"`, 'content-length': body.length, 'cache-control': 'no-store' });
    return res.end(body);
  }
  const backupState = () => ({ items: store.listBackups(), ...store.backupInfo() });
  if (p === '/api/backups' && m === 'GET') return json(res, 200, backupState());
  if (p === '/api/backups' && m === 'POST') return json(res, 200, { name: store.backupNow('manual'), ...backupState() });
  // Что вернёт копия: { name } → счёт, база не меняется
  if (p === '/api/backups/preview' && m === 'POST') {
    try { return json(res, 200, store.previewBack(String((await readBody(req)).name || ''))); } catch (e) { return json(res, 400, { error: e.message }); }
  }
  // ?name=: вернуть карточки и переписку из копии, &full=1: и прежний вид изменённых. Без имени: заменить базу присланным файлом
  if (p === '/api/restore' && m === 'POST') {
    // только из самой программы: чужая страница не может отправить application/json без разрешения CORS
    if (!/application\/json/i.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'Нужен application/json' });
    const name = url.searchParams.get('name');
    const obj = name ? null : await readBody(req, 200e6);
    // начатое сообщение отметится в карточке, которой после возврата может не быть
    if (sendBusy()) return json(res, 409, { error: 'Идёт рассылка. Поставьте её на паузу, дождитесь конца начатого сообщения и повторите' });
    try {
      if (!name) return json(res, 200, store.restore(obj));
      const r = store.bringBack(name, { full: url.searchParams.get('full') === '1' });
      r.dropped.forEach(removeLeadFiles);
      rebuildSites(r.returned);
      scheduleVercelTrash(); // ссылки вернувшихся карточек снимать уже не надо
      return json(res, 200, { leads: r.leads, ...r.count });
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }

  if (p === '/api/blacklist' && m === 'GET') return json(res, 200, { items: store.blacklist().map(({ keys, ...e }) => e) });
  if (p === '/api/blacklist' && m === 'POST') {
    // { ids, reason, remove }: занести заведения в список; remove: true ещё и убрать их из базы
    const b = await readBody(req);
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String);
    const n = store.blockMany(ids, b.reason || '');
    let removed = [];
    if (b.remove) {
      removed = store.removeMany(ids);
      removed.forEach(removeLeadFiles);
    } else for (const id of ids) store.patchLead(id, { ...(store.getLead(id)?.status === 'new' ? { status: 'rejected', statusAt: Date.now() } : {}) });
    return json(res, 200, { blocked: n, removed: removed.map((l) => l.id), leads: b.remove ? [] : ids.map((id) => store.getLead(id)).filter(Boolean).map(withDemoInfo), total: store.blacklist().length });
  }
  // вернуть из карточки: { id } карточки
  if (p === '/api/blacklist/unblock' && m === 'POST') {
    const lead = store.unblockLead(String((await readBody(req)).id || ''));
    return lead ? json(res, 200, { lead: withDemoInfo(lead), total: store.blacklist().length }) : json(res, 404, { error: 'Карточка не найдена' });
  }
  if (parts[1] === 'blacklist' && parts[2] && m === 'DELETE') {
    const id = parts[2];
    const n = store.unblock(id);
    return json(res, 200, { removed: n, total: store.blacklist().length });
  }

  if (p === '/api/import' && m === 'POST') {
    const b = await readBody(req);
    let rows;
    try { rows = parseLeadTable(b.text); } catch (e) { return json(res, 400, { error: e.message }); }
    const created = [], skipped = { duplicate: 0, blocked: 0 };
    for (const cells of rows) {
      if (/^(название|name)$/i.test(cells[0])) continue;
      const [name, city, phone, site, tg] = cells;
      if (!name) continue;
      const c = emptyContacts();
      if (phone) c.phones = [normPhone(phone)];
      if (site) {
        const n = normalizeContacts([{ contacts: [{ type: 'website', value: site }] }]);
        Object.assign(c, { website: n.website, vk: n.vk, telegram: n.telegram, instagram: n.instagram, max: n.max, whatsapp: n.whatsapp, other: n.other });
      }
      if (tg) c.telegram = tg.replace(/^.*t\.me\//, '').replace(/^@/, '');
      const kind = b.kind || detectKind([], name);
      const draft = { source: 'import', name, kind, group: groupOfKind(kind), rubrics: [], city: city || b.city || '', address: '', rating: 0, reviews: 0, branchCount: 1, links: { dgis: '', yandex: '' }, contacts: sanitizeContacts(c), contactsKnown: !!c.website };
      const issue = checkNewLead(draft);
      if (issue) { skipped[issue]++; continue; }
      created.push(withDemoInfo(store.addLead(draft)));
    }
    return json(res, 200, { created, skipped });
  }

  // Проверка сайтов на телефоне очередью: { ids } или { all: true, fresh: дни } — только у кого есть сайт
  if (p === '/api/sitecheck/run' && m === 'POST') {
    const b = await readBody(req);
    const fresh = Number(b.skipFreshDays ?? 7) * 864e5;
    let ids = Array.isArray(b.ids) ? b.ids.map(String) : store.allLeads().map((l) => l.id);
    ids = ids.filter((id) => {
      const l = store.getLead(id);
      if (!l || !sanitizeContacts(l.contacts).website) return false;
      if (!Array.isArray(b.ids) && l.mobile && Date.now() - (l.mobile.checkedAt || 0) < fresh) return false;
      return !sc.queue.includes(id) && sc.current?.id !== id;
    });
    if (!sc.running) Object.assign(sc, { total: 0, done: 0, errors: [] });
    sc.queue.push(...ids);
    sc.total += ids.length;
    if (ids.length) scLoop();
    return json(res, 200, { added: ids.length, ...scStatus(Number(b.since) || Date.now()) });
  }
  if (p === '/api/sitecheck/status' && m === 'GET') return json(res, 200, scStatus(Number(url.searchParams.get('since')) || 0));
  if (p === '/api/sitecheck/stop' && m === 'POST') {
    sc.stop = true;
    sc.queue = [];
    return json(res, 200, scStatus(Date.now()));
  }

  // Сайты, которых нет в карточке на картах: поиск в Яндексе по базе
  if (p === '/api/sitesearch/run' && m === 'POST') return json(res, 200, { added: wsStart(), ...wsStatus(Date.now()) });
  if (p === '/api/sitesearch/status' && m === 'GET') return json(res, 200, wsStatus(Number(url.searchParams.get('since')) || 0));
  if (p === '/api/sitesearch/stop' && m === 'POST') {
    ws.stop = true;
    ws.ctl?.abort();
    return json(res, 200, wsStatus(Date.now()));
  }

  // Наблюдение за картами: настройки, находки, «Проверить сейчас»
  if (p === '/api/scout' && m === 'GET') return json(res, 200, scoutView(url));
  if (p === '/api/scout' && m === 'POST') {
    const was = store.settings().scout, next = cleanScout(await readBody(req), was);
    if (next.on && next.fresh && !next.bad && !(next.cities.length && next.queries.length)) return json(res, 400, { error: 'Выберите город и рубрики' });
    store.updateSettings({ scout: next });
    if (was?.on && !next.on) scout.halt();
    return json(res, 200, scoutView(url));
  }
  if (p === '/api/scout/run' && m === 'POST') {
    const r = scout.runNow();
    return r.error ? json(res, 409, r) : json(res, 200, scoutView(url));
  }
  if (p === '/api/scout/stop' && m === 'POST') {
    scout.halt();
    return json(res, 200, scoutView(url));
  }

  // Обслуживание: какие сайты клиентов открываются (интерфейс спрашивает раз в пару минут)
  if (p === '/api/care' && m === 'GET') return json(res, 200, { uptime: care.uptimes() });

  // /api/leads/:id[/...]
  if (parts[1] === 'leads' && parts[2]) {
    const id = parts[2];
    const lead = store.getLead(id);
    if (!lead) return json(res, 404, { error: 'Лид не найден' });
    const sub = parts[3];

    if (!sub && m === 'PATCH') {
      const b = await readBody(req);
      const patch = {};
      for (const k of ['status', 'notes', 'name', 'city', 'address', 'kind', 'rating', 'reviews', 'links', 'goods', 'photos', 'hours', 'description', 'features', 'deal', 'owner']) if (k in b) patch[k] = b[k];
      if ('verification' in b) patch.verification = verification({ ...lead.verification, ...b.verification });
      // закреп: время закрепления (новые закреплённые выше), 0 = не закреплено
      if ('pinned' in b) patch.pinned = b.pinned ? Date.now() : 0;
      if (b.contacts) {
        const c = sanitizeContacts({ ...emptyContacts(), ...b.contacts });
        patch.contacts = c;
        const contactSrc = manualSource(lead, sanitizeContacts(lead.contacts), c);
        if (contactSrc) patch.contactSrc = contactSrc;
        // контакты поправил человек: теперь они известны
        patch.contactsKnown = true;
        // человек стёр найденный поиском сайт: он чужой, больше его не предлагаем
        const w = lead.webSearch, gone = hostOf(sanitizeContacts(lead.contacts).website || '');
        if (gone && !c.website && w?.site && hostOf(w.site) === gone) patch.webSearch = { ...w, site: '', by: '', wrong: [...new Set([...(w.wrong || []), gone])], banned: [...new Set([...(w.banned || []), gone])] };
        if (c.website) patch.verification = { ...(patch.verification || lead.verification), website: null };
        // сменился сайт → старая проверка не годится
        if ((sanitizeContacts(lead.contacts).website || '') !== (c.website || '')) Object.assign(patch, { site: null, mobile: null });
      }
      if ('status' in patch) {
        if (!STATUSES.some((s) => s.id === patch.status)) return json(res, 400, { error: 'Нет такого статуса' });
        Object.assign(patch, statusPatch(lead, patch.status, pastTime(b.at)));
      }
      // напомнить в заданный день: { at, set }, 0 = убрать
      if ('remind' in b) {
        const at = Number(b.remind) || 0;
        patch.remind = at > 0 ? { at, set: pastTime(b.at) } : null;
      }
      if (patch.deal) patch.deal = cleanDeal(patch.deal, lead.deal);
      return json(res, 200, withDemoInfo(store.patchLead(id, patch)));
    }

    // Записать касание: первое сообщение или повторное. { variant, text }
    if (sub === 'touch' && m === 'POST') {
      const b = await readBody(req);
      const touches = [...(lead.touches || [])];
      const at = pastTime(b.at);
      touches.push({ at, kind: touches.length ? 'follow' : 'first', variant: String(b.variant || '').slice(0, 20) });
      const patch = { touches };
      if (['new', 'work', 'demo'].includes(lead.status)) Object.assign(patch, { status: 'sent', statusAt: at });
      if (touches.length === 1) patch.sentVariant = b.variant === 'followup' ? '' : touches[0].variant;
      return json(res, 200, withDemoInfo(store.patchLead(id, patch)));
    }
    if (sub === 'touch' && m === 'DELETE') {
      const touches = (lead.touches || []).slice(0, -1);
      return json(res, 200, withDemoInfo(store.patchLead(id, { touches, sentVariant: touches[0]?.variant || '' })));
    }

    // Правки из бота операциями (lib/cloud/ops.js): { ops, at }. Что в программе успели поменять после, не перетираем
    if (sub === 'ops' && m === 'POST') {
      const b = await readBody(req);
      const at = pastTime(b.at);
      const r = leadOps(lead, Array.isArray(b.ops) ? b.ops.slice(0, 50) : [], at);
      const patch = r.patch;
      if (patch.deal) patch.deal = cleanDeal(patch.deal, lead.deal);
      if (patch.contacts) {
        patch.contacts = sanitizeContacts(patch.contacts);
        const src = manualSource(lead, sanitizeContacts(lead.contacts), patch.contacts);
        if (src) patch.contactSrc = src;
      }
      if (patch.demo) {
        if (isOff('demo')) return json(res, 403, { error: offText('demo'), off: 'demo' });
        const { slug } = writeSiteFiles({ ...lead, demo: patch.demo }, patch.demo.config);
        for (const name of ['phone.png', 'phone.html', 'shot-phone.jpg', 'shot-desktop.jpg']) fs.rmSync(path.join(store.SITES_DIR, slug, name), { force: true });
        if (patch.demo.publishedUrl) registerSite(slug, lead.name);
      }
      return json(res, 200, { lead: withDemoInfo(Object.keys(patch).length ? store.patchLead(id, patch) : lead), skipped: r.skipped.map((x) => ({ why: x.why })) });
    }

    // Экран «Сегодня»: ответил, написал, позвонил, отложил, вернуть (lib/duty.js)
    if (sub === 'duty' && m === 'POST') {
      const r = dutyPatch(lead, await readBody(req));
      return r.error ? json(res, 400, { error: r.error }) : json(res, 200, withDemoInfo(store.patchLead(id, r.patch)));
    }

    // Разбор для клиента в PDF (lib/audit.js): { price }. Работает и без сайта, и без демо
    if (sub === 'audit' && m === 'POST') {
      const b = await readBody(req);
      if (auditing.has(id)) return json(res, 409, { error: 'Аудит этого заведения уже собирается' });
      auditing.add(id);
      try {
        return json(res, 200, { lead: withDemoInfo(await makeAudit(id, { price: !!b.price })), url: `/demo/_docs/audit-${id}.pdf` });
      } finally {
        auditing.delete(id);
      }
    }

    // Счёт, договор и список материалов: { kind: 'invoice' | 'contract' | 'materials', part: 'prepay' | 'final' | 'full' | 'support' }
    if (sub === 'doc' && m === 'POST') {
      const b = await readBody(req);
      const out = await makeDoc(id, b);
      return json(res, 200, { ...out, lead: withDemoInfo(store.getLead(id)) });
    }

    // Клиент согласен: договор, счёт и список материалов одной кнопкой. Повторный вызов обновляет файлы и не плодит номера.
    if (sub === 'order' && !parts[4] && m === 'POST') {
      if (ordering.has(id)) return json(res, 409, { error: 'Документы уже собираются' });
      ordering.add(id);
      try {
        const deal = cleanDeal(lead.deal || {}, lead.deal);
        if (!deal.price) return json(res, 400, { error: 'Сначала укажите цену сайта' });
        deal.order ||= newOrder(lead, deal.client);
        // пока оплаты нет, это «Ответили»; в «Сделку» переводит первая оплата
        store.patchLead(id, { deal, ...(['replied', 'deal'].includes(lead.status) ? {} : statusPatch(lead, 'replied')) });
        const files = [];
        // браузер для PDF не запустился один раз: остальные файлы сразу делаем страницами, не ждём ещё дважды
        for (const kind of ['contract', 'invoice', 'materials']) files.push(await makeDoc(id, { kind, reuse: true, noPdf: files.some((f) => !f.pdf) }));
        return json(res, 200, { lead: withDemoInfo(store.getLead(id)), pdf: files.every((f) => f.pdf), folder: files.every((f) => f.folder) });
      } finally {
        ordering.delete(id);
      }
    }
    // Карточка целиком для настоящего сайта: папка и архив. Долго: до пары минут.
    if (sub === 'pack' && !parts[4] && m === 'POST') {
      if (packing.has(id)) return json(res, 409, { error: 'Карточка уже выгружается' });
      packing.add(id);
      try {
        const out = await packLead(id);
        const cur = store.patchLead(id, { packAt: Date.now() });
        return json(res, 200, { ...out, lead: withDemoInfo(cur) });
      } finally {
        packing.delete(id);
      }
    }
    // Тот же архив скачать
    if (sub === 'pack' && parts[4] === 'file' && m === 'GET') {
      const f = path.join(orderDir(ORDERS_DIR, lead), `${packName}.zip`);
      if (!fs.existsSync(f)) return json(res, 404, { error: 'Сначала выгрузите карточку' });
      res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="site-${id}.zip"; filename*=UTF-8''${encodeURIComponent(path.basename(path.dirname(f)).replace(/ \([^)]*\)$/, '') + '.zip').replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16))}`, 'content-length': fs.statSync(f).size, 'cache-control': 'no-store' });
      return fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
    }
    // Сайт для обычного хостинга: страница, приём заявок и занятость, см. lib/hosting.js
    if (sub === 'hosting' && !parts[4] && m === 'POST') {
      if (!lead.demo?.config) return json(res, 400, { error: 'Сначала соберите сайт в конструкторе' });
      const site = String((await readBody(req))?.site ?? lead.hosting?.site ?? '').trim();
      if (site && !siteOrigin(site)) return json(res, 400, { error: 'Адрес сайта не похож на настоящий. Пример: moysalon.ru' });
      if (packing.has('h' + id)) return json(res, 409, { error: 'Сайт уже собирается' });
      packing.add('h' + id);
      try {
        const out = await buildHosting({ lead, config: (await ensureConfig(lead)).config, dir: orderDir(ORDERS_DIR, lead), code: lead.hosting?.code || '', site });
        const cur = store.patchLead(id, { hosting: { at: Date.now(), code: out.code, site: out.site } });
        return json(res, 200, { ...out, lead: withDemoInfo(cur) });
      } finally {
        packing.delete('h' + id);
      }
    }
    if (sub === 'hosting' && parts[4] === 'file' && m === 'GET') {
      const f = path.join(orderDir(ORDERS_DIR, lead), `${hostName}.zip`);
      if (!fs.existsSync(f)) return json(res, 404, { error: 'Сначала соберите сайт' });
      res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="hosting-${id}.zip"; filename*=UTF-8''${encodeURIComponent(hostName + '.zip')}` });
      return fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
    }
    // Папка с файлами заказа в проводнике
    if (sub === 'order' && parts[4] === 'reveal' && m === 'POST') {
      const dir = orderDir(ORDERS_DIR, lead);
      if (process.platform === 'win32') execFile('explorer.exe', [dir], () => {});
      else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [dir], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
      return json(res, 200, { ok: true, path: dir });
    }
    // Проверить сайт клиента на обслуживании прямо сейчас
    if (sub === 'care' && m === 'POST') {
      const r = await care.check(id, { quick: true });
      if (!r) return json(res, 400, { error: 'Укажите адрес сайта клиента' });
      if (r.offline) return json(res, 503, { error: 'Нет интернета, проверить не получилось' });
      return json(res, 200, withDemoInfo(store.getLead(id)));
    }
    if (!sub && m === 'DELETE') {
      const gone = store.removeLead(id);
      removeLeadFiles(gone);
      return json(res, 200, { ok: true, unpublished: !!gone?.demo?.publishedUrl });
    }

    if (sub === 'analyze' && m === 'POST') {
      const website = sanitizeContacts(lead.contacts).website;
      if (!website) return json(res, 400, { error: 'У заведения нет сайта' });
      const site = await checkSite(website);
      // результаты проверки на телефоне сохраняются при повторной обычной проверке
      return json(res, 200, withDemoInfo(store.patchLead(id, { site: lead.mobile && lead.mobile.url === (/^https?:/i.test(website) ? website : 'http://' + website) ? mergeMobile(site, lead.mobile) : site })));
    }

    // Проверка сайта на телефоне: несколько разрешений, нажатия, ссылки. Долго: до 2–3 минут.
    if (sub === 'mobile' && m === 'POST') {
      if (sc.current?.id === id) return json(res, 409, { error: 'Этот сайт уже проверяется в очереди' });
      const upd = await runMobileCheck(id);
      return json(res, 200, withDemoInfo(upd));
    }

    if (sub === 'enrich' && m === 'POST') {
      return json(res, 200, await enrichLead(lead));
    }

    if (sub === 'queue-draft-preview' && m === 'GET') {
      const s=store.settings(), d=msgInfo(await withPhotoCheck((await confirmSite(lead.id)) || lead)), link=lead.demo?.publishedUrl || '';
      const q=url.searchParams.get('variant') || '';
      const due=followupDue(lead,s) && (lead.touches || []).length;
      const v=due ? 'followup' : q ? normVariant(q) : lead.lastVariant && lead.lastVariant!=='followup' ? normVariant(lead.lastVariant) : 'demo';
      // Deterministic local sample. Do not call AI, change the card, or send anything.
      return json(res,200,{variant:v,text:v==='followup' ? followupMessage(d,s,link) : templateMessage(d,s,v,link)});
    }

    // Готовое сообщение для быстрой отправки из карточки: один и тот же текст и для ссылки в мессенджер, и для буфера обмена
    if (sub === 'ready-message' && m === 'GET') {
      const r = await readyMessage(lead);
      return json(res, 200, r);
    }
    // Переход в мессенджер с вставленным текстом: /api/leads/:id/go/wa|tg|max|vk
    if (sub === 'go' && m === 'GET') {
      const ch = parts[4];
      if (lead.blocked) {
        res.writeHead(403, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<p style="font:16px sans-serif">Заведение в чёрном списке, писать ему нельзя. Убрать из списка можно в карточке, вкладка «Сообщение».</p>');
      }
      const c = sanitizeContacts(lead.contacts);
      const r = await readyMessage(lead);
      const t = encodeURIComponent(r.text);
      const tgUser = String(c.telegram || '').replace(/^@/, '').replace(/^.*t\.me\//, '').replace(/[/?#].*$/, '');
      const url =
        ch === 'wa' && c.whatsapp ? `https://wa.me/${String(c.whatsapp).replace(/\D/g, '')}?text=${t}`
        : ch === 'tg' && tgUser ? (/^\+?\d{10,}$/.test(tgUser) ? `https://t.me/+${tgUser.replace(/\D/g, '')}` : `https://t.me/${tgUser}?text=${t}`)
        : ch === 'max' && c.max ? (/^https?:/i.test(c.max) ? c.max : /^\+?\d{10,13}$/.test(c.max) ? 'https://web.max.ru/' : 'https://max.ru/' + c.max)
        : ch === 'vk' && c.vk ? (/^https?:/i.test(c.vk) ? c.vk : 'https://vk.com/' + c.vk)
        : '';
      if (!url) {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<p style="font:16px sans-serif">У заведения нет такого контакта.</p>');
      }
      res.writeHead(302, { location: url, 'cache-control': 'no-store' });
      return res.end();
    }

    if (sub === 'insights' && m === 'GET') {
      let rivals = [];
      try { rivals = competitors(lead, { extra: store.allLeads(), limit: 5 }); } catch {}
      return json(res, 200, { weak: lead.weak || [], reviewsReadAt: lead.reviewsReadAt || 0, reviewsRead: lead.reviewsRead || 0, rivals });
    }

    // Скрипт звонка под это заведение (lib/callscript.js)
    if (sub === 'call' && m === 'GET') return json(res, 200, callScript(msgInfo(lead), store.settings(), lead.demo?.publishedUrl || ''));

    if (sub === 'message' && m === 'POST') {
      const b = await readBody(req);
      const d = msgInfo(await withPhotoCheck((await confirmSite(lead.id)) || lead));
      const link = lead.demo?.publishedUrl || '';
      if (b.variant === 'followup') return json(res, 200, { text: followupMessage(d, store.settings(), link), ai: false, due: followupDue(lead, store.settings()) });
      if (b.variant && b.variant !== lead.lastVariant) store.patchLead(id, { lastVariant: String(b.variant).slice(0, 20) });
      if (b.ai === false) return json(res, 200, { text: templateMessage(d, store.settings(), b.variant || 'demo', link), ai: false });
      const out = await writeMessage(d, store.settings(), b.variant || 'demo', link);
      return json(res, 200, out);
    }

    if (sub === 'demo') {
      const act = parts[4];
      if (!act && m === 'POST') {
        const b = await readBody(req);
        const r = await ensureConfig(lead, { regenerate: !!b.regenerate, ai: b.ai !== false });
        if (isBlocked()) return json(res, 423, { error: 'Доступ к Витрине закрыт', locked: true });
        if (isOff('demo')) return json(res, 403, { error: offText('demo'), off: 'demo' });
        const config = r.config || r;
        if (!lead.demo?.config || (b.regenerate && !r.aiError)) store.patchLead(id, { demo: { ...(lead.demo || {}), config } });
        return json(res, 200, { config, aiError: r.aiError || null, saved: !!lead.demo?.slug, publishedUrl: lead.demo?.publishedUrl || '' });
      }
      if (!act && m === 'PUT') {
        const b = await readBody(req);
        // сразу выкладываем на Vercel: в сообщение уйдёт готовая ссылка
        const s = store.settings();
        const r = await saveDemo(lead, b.config, { publish: s.autoPublish === true && b.publish === true, publisher: url.searchParams.get('verifyPublic') === '1' ? publishPublicDemo : publishToVercel });
        return json(res, 200, { lead: withDemoInfo(r.lead), localUrl: `/demo/${r.slug}/`, publishedUrl: r.lead.demo.publishedUrl || '', publishError: r.publishError });
      }
      // «Напишите, что поменять»: только готовит список правок, сохраняет их конструктор после подтверждения (lib/sitewords.js)
      if (act === 'words' && m === 'POST') {
        const b = await readBody(req), s = store.settings();
        if (!hasAi(s)) return json(res, 400, { error: 'Подключите нейросеть в настройках' });
        const config = b.config && typeof b.config === 'object' ? b.config : lead.demo?.config;
        if (!config) return json(res, 400, { error: 'Сначала сохраните демо' });
        try {
          return json(res, 200, await planWords(s, config, b.text, b.past));
        } catch (e) {
          return json(res, 502, { error: e.message });
        }
      }
      // Автоподбор оформления под это заведение: следующий вариант из списка (лучший первым)
      if (act === 'design' && m === 'POST') {
        const b = await readBody(req);
        const d = decorate(lead);
        // ниша заведения, а не шаблона: шаблон автоподбор выбирает сам (кондитерская в «кафе» получает «Печь»)
        const pick = nextDesign(d, priceLevel(lead.goods, lead.kind), b.current || {});
        if (!pick) return json(res, 404, { error: 'Нет вариантов' });
        return json(res, 200, pick);
      }
      // «Взять с сайта»: логотип, цвет и фото. Ничего не сохраняет, ставит конструктор
      if (act === 'brand' && m === 'POST') {
        if (!store.settings().brandOk) return json(res, 400, { error: 'Сначала поставьте галочку про право на логотип' });
        try {
          const b = await brandOf(lead);
          return json(res, 200, { logo: b.logo, color: b.color, photos: b.photos, note: b.logo ? '' : LOGO_WHY[b.why] || LOGO_WHY.none });
        } catch (e) {
          return json(res, 502, { error: 'Не получилось открыть сайт: ' + e.message });
        }
      }
      // «Оставить»: само с Vercel не снимется. { on: false } возвращает обычный срок
      if (act === 'keep' && m === 'POST') {
        if (!lead.demo?.slug) return json(res, 400, { error: 'Демо ещё не создано' });
        const b = await readBody(req);
        return json(res, 200, withDemoInfo(demoExpire.keep(id, b.on !== false)));
      }
      // «Перенести в демо»: правки, которые клиент сделал сам кнопкой «Редактировать» (lib/edit.js)
      if (act === 'edits' && m === 'POST') {
        const b = await readBody(req), edit = (lead.demo?.edits || []).find((x) => x.sid === String(b.sid || ''));
        if (!edit || !lead.demo?.config) return json(res, 404, { error: 'Правки не найдены' });
        const r = applyEdit(lead.demo.config, edit);
        if (!r.done) return json(res, 409, { error: 'Эти тексты в демо уже другие, переносить нечего' });
        const saved = await saveDemo(lead, r.config), d = saved.lead.demo;
        const upd = store.patchLead(id, { demo: { ...d, edits: d.edits.map((x) => (x.sid === edit.sid ? { ...x, done: Date.now() } : x)) } });
        return json(res, 200, { lead: withDemoInfo(upd), done: r.done, skipped: r.skipped });
      }
      if (act === 'publish' && m === 'POST') {
        const s = store.settings();
        if (!s.vercelToken) return json(res, 400, { error: 'Нужен токен Vercel: Настройки, «Демо-сайты»' });
        if (!lead.demo?.config) return json(res, 400, { error: 'Сначала сохраните демо' });
        if (isBlocked()) return json(res, 423, { error: 'Доступ к Витрине закрыт', locked: true });
        if (isOff('demo')) return json(res, 403, { error: offText('demo'), off: 'demo' });
        const { slug, html } = writeSiteFiles(lead, lead.demo.config);
        try {
          const publisher = url.searchParams.get('verifyPublic') === '1' ? publishPublicDemo : publishToVercel;
          const r = await publisher(s.vercelToken, slug, withBeacon(html, s.hubUrl, slug, wantOffer(lead, s)));
          const upd = store.patchLead(id, { demo: { ...lead.demo, slug, publishedUrl: r.url, publishedAt: Date.now(), project: r.project, beacon: !!s.hubUrl, ...(publisher === publishPublicDemo || r.verified ? { publicLink: publicDemoProof(r) } : lead.demo.publicLink ? { publicLink: null } : {}) } });
          await registerSite(slug, lead.name);
          return json(res, 200, { lead: withDemoInfo(upd), url: r.url });
        } catch (e) {
          return json(res, 502, { error: e.message });
        }
      }
      // Видео демо: телефон и компьютер, 60 кадров в секунду. Ход записи: GET .../demo/video
      if (act === 'video' && m === 'GET') return json(res, 200, { busy: videoBusy, ...(videoState.id === id ? { mode: videoState.mode, step: videoState.step, p: Math.round(videoState.p * 100) } : {}) });
      if (act === 'video' && m === 'POST') {
        const b = await readBody(req);
        if (b.mode === 'promo') {
          try {
            return json(res, 200, { lead: withDemoInfo(await recordPromo(id, { problem: b.problem !== false, price: !!b.price })) });
          } catch (e) {
            return json(res, e.code === 409 ? 409 : 500, { error: e.message });
          }
        }
        const modes = b.mode === 'phone' || b.mode === 'desktop' ? [b.mode] : ['phone', 'desktop'];
        try {
          const upd = await recordVideos(lead, modes, b.forTelegram ? { bitrate: 7e6 } : {});
          return json(res, 200, { lead: withDemoInfo(upd), url: `/demo/${upd.demo.slug}/preview.mp4?t=${Date.now()}`, ...(upd.demo.videoInfo || {}) });
        } catch (e) {
          return json(res, e.code === 409 ? 409 : 500, { error: e.message });
        }
      }
      // Показать файл в папке (Windows): чтобы перетащить видео в мессенджер
      if (act === 'reveal' && m === 'POST') {
        const b = await readBody(req);
        const name = b.file === 'video' ? 'preview.mp4' : b.file === 'video-desktop' ? 'preview-desktop.mp4' : b.file === 'promo' ? 'promo.mp4' : 'phone.png';
        const f = path.join(store.SITES_DIR, lead.demo?.slug || '_', name);
        if (!fs.existsSync(f)) return json(res, 404, { error: 'Файла ещё нет' });
        if (process.platform === 'win32') execFile('explorer.exe', [`/select,${f}`], () => {});
        else if (process.platform === 'darwin') spawn('open', ['-R', f], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
        else spawn('xdg-open', [path.dirname(f)], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
        return json(res, 200, { ok: true, path: f });
      }
      // Картинка демо на телефоне: отправить в мессенджер вместе со ссылкой
      if (act === 'shot' && m === 'POST') {
        if (!lead.demo?.slug) return json(res, 400, { error: 'Сначала сохраните демо' });
        try {
          const upd = await makeShots(id);
          return json(res, 200, { lead: withDemoInfo(upd), url: `/demo/${upd.demo.slug}/phone.png?t=${Date.now()}` });
        } catch (e) {
          return json(res, e.code === 409 ? 409 : 500, { error: e.message });
        }
      }
      if (act === 'html' && m === 'GET') {
        if (!lead.demo?.config) return json(res, 404, { error: 'Демо ещё не создано' });
        // плашку «демо» убрали, значит файл берут для настоящего сайта: форма ждёт рядом zayavka.php
        const html = renderSite({ ...lead.demo.config, ...(lead.demo.config.meta?.ribbon === false ? { live: 'zayavka.php' } : {}) });
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'content-disposition': `attachment; filename="${lead.demo.slug || 'site'}.html"`,
        });
        return res.end(html);
      }
    }
  }

  return json(res, 404, { error: 'Нет такого метода' });
}

async function dgisPing(key) {
  const { mod, error } = await loadProvider('2gis');
  if (error) throw new Error(error);
  return mod.ping(key);
}

// Файл интерфейса: из exe (встроенный) или с диска
function serveApp(res, rel) {
  if (IS_EXE) {
    const buf = readEmbedded(rel);
    if (!buf) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Не найдено');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    return res.end(buf);
  }
  const f = safeJoin(ROOT, rel);
  return f ? serveFile(res, f) : json(res, 403, {});
}

// Окно программы: выполняются только её собственные скрипты. Если в названии заведения или в ответе клиента
// окажется код, браузер его не запустит, даже когда где-то забыли esc(). Одноразовая метка нужна предпросмотру
// в конструкторе: рамка srcdoc живёт по правилам этой же страницы (public/js/builder.js).
const uiCsp = (nonce) => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}'`, "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https: http:", "media-src 'self' data: blob:", "connect-src 'self'", "frame-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'",
].join('; ');
function servePage(res) {
  let html = '';
  try { html = String((IS_EXE && readEmbedded('public/index.html')) || fs.readFileSync(path.join(PUBLIC, 'index.html'))); } catch { return serveApp(res, 'public/index.html'); }
  const nonce = randomBytes(16).toString('hex');
  res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store', 'content-security-policy': uiCsp(nonce) });
  res.end(html.replace('<head>', `<head>\n<meta name="page-nonce" content="${nonce}">`));
}

function serveFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Не найдено');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(buf);
  });
}

const safeJoin = (base, rel) => {
  const f = path.normalize(path.join(base, rel));
  return f === base || f.startsWith(base + path.sep) ? f : null;
};

// ───────── защита локального сервера от чужих сайтов ─────────
// Витрина слушает только 127.0.0.1, но любой открытый в браузере сайт может слать запросы на localhost.
// 1) Host: только localhost/127.0.0.1. Это закрывает «DNS rebinding», когда чужой домен
//    подменяется на 127.0.0.1 и читает базу как «свой».
// 2) Запросы к /api/ принимаем только от самой программы (тот же адрес и порт), от расширения
//    Витрины (только /api/ext/) и от программ на этом компьютере без браузера (Telegram-пульт).
//    Чужая страница не сможет ни прочитать базу, ни запустить отправку, ни привязать свой Telegram.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const hostnameOf = (h) => {
  try {
    return new URL('http://' + h).hostname;
  } catch {
    return '';
  }
};
const ownPort = () => String(server.address()?.port || PORT);
function blockReason(req, url) {
  const host = String(req.headers.host || '');
  if (host && !LOCAL_HOSTS.has(hostnameOf(host))) return 'host';
  if (!url.pathname.startsWith('/api/')) return '';
  const isExt = url.pathname.startsWith('/api/ext/');
  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (/^(chrome|moz)-extension:\/\/[\w-]+$/i.test(origin)) return isExt ? '' : 'origin';
    let o;
    try {
      o = new URL(origin);
    } catch {
      return 'origin';
    }
    if (o.protocol === 'http:' && LOCAL_HOSTS.has(o.hostname) && (o.port || '80') === ownPort()) return '';
    return 'origin';
  }
  // без Origin: обычная навигация, картинка или программа без браузера
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site === 'cross-site' || site === 'same-site') {
    // свой заголовок расширения чужая страница без разрешения CORS отправить не может
    if (isExt && req.headers['x-vitrina-ext']) return '';
    return 'origin';
  }
  return '';
}
// Общие заголовки: страницы программы нельзя встроить в чужой сайт, браузер не угадывает тип файла
function baseHeaders(res) {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    baseHeaders(res);
    const blocked = blockReason(req, url);
    if (blocked) {
      if (blocked === 'origin') console.warn(`Отклонён запрос с чужой страницы: ${req.method} ${url.pathname} (${req.headers.origin || req.headers['sec-fetch-site'] || '?'})`);
      return json(res, 403, { error: 'Запрос не из Витрины' });
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);

    // Клиентский конструктор импортирует общие модули прямо из lib/ (нужен живой предпросмотр сайта)
    if (url.pathname.startsWith('/lib/')) {
      const rel = path.posix.normalize(decodeURIComponent(url.pathname));
      // в браузер отдаём только генератор сайтов (там нет ключей и серверного кода)
      if (!rel.startsWith('/lib/sitegen/')) return json(res, 403, {});
      return serveApp(res, rel.slice(1));
    }
    if (url.pathname.startsWith('/demo/')) {
      let rel = decodeURIComponent(url.pathname.slice(6));
      if (rel.endsWith('/') || !rel) rel += 'index.html';
      const f = safeJoin(store.SITES_DIR, rel);
      if (!f) return json(res, 403, {});
      // Демо-сайты и документы собраны из чужих данных (названия, отзывы с карт). Открываем их
      // в «песочнице»: их скрипты не получают доступ к программе и её /api/.
      if (/\.(html?|svg|xml)$/i.test(f)) {
        res.setHeader('content-security-policy', "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-top-navigation-by-user-activation; frame-ancestors 'self'");
      }
      // «Открыть» из карточки и конструктора: показываем и кнопки «Хочу такой сайт», которые клиент видит на опубликованном демо
      if (url.searchParams.has('me') && path.basename(f) === 'index.html' && fs.existsSync(f)) {
        const slug = path.basename(path.dirname(f)), lead = store.allLeads().find((l) => l.demo?.slug === slug), s = store.settings();
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(withWantPreview(fs.readFileSync(f, 'utf8'), lead ? wantOffer(lead, s) : null, !!s.hubUrl));
      }
      return serveFile(res, f);
    }
    res.setHeader('content-security-policy', "frame-ancestors 'self'");
    let rel = path.posix.normalize(decodeURIComponent(url.pathname));
    if (rel === '/') rel = '/index.html';
    if (rel.includes('..')) return json(res, 403, {});
    if (rel === '/index.html') return servePage(res);
    return serveApp(res, 'public' + rel);
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message });
    else res.end();
  }
});

// ready: адрес, когда сервер слушает порт (нужен окну-приложению из app.js)
export const ready = new Promise((resolve, reject) => {
  server.once('error', reject);
  // копия базы раз в день: при запуске и вскоре после полуночи
  store.autoBackup();
  setInterval(() => store.autoBackup(), 20 * 60e3).unref();
  startHubLoop();
  scheduleVercelTrash(15000); // демо, которые не успели снять с Vercel в прошлый раз
  // отметка для автора и закрытие доступа: рассылка встаёт на паузу, бот отключается, база не меняется
  setAiGate(() => (isOff('ai') ? offText('ai') : ''));
  startUsage((blocked) => {
    // найденное уже в базе: поиск останавливаем и сразу пишем базу на диск, чтобы ничего не пропало
    if (blocked) { pauseSending(); bulkDemo.stop(); scout.halt(); for (const x of searches) x.stop?.(); store.flushNow(); }
    Promise.resolve(blocked && stopBot()).catch(() => {}).then(() => restartBot()).catch(() => {});
  }, (off, botChanged) => {
    if (off.includes('search')) { scout.halt(); for (const x of searches) x.stop?.(); store.flushNow(); }
    if (off.includes('send')) pauseSending();
    if (off.includes('demo')) bulkDemo.stop();
    if (botChanged) restartBot().catch(() => {});
  });
  demoExpire.start(); // демо молчащих и отказавших клиентов снимаем с Vercel (lib/demo-expire.js)
  demoLinks.start(); // ссылки на демо, которые просят войти в Vercel, заменить на открытые
  startUpdateLoop(); // проверка новой версии на GitHub каждую минуту
  // карточки «без сайта», которые поиском ещё не проверены: тихо, без окон; капча останавливает до завтра
  if (SEARCH_WEB) {
    setTimeout(() => confirmSites().catch((e) => console.error('Проверка найденных сайтов:', e.message)), process.env.VITRINA_SITESEARCH === '1' ? 500 : 60e3).unref();
    let last = 0;
    const tick = () => {
      if (ws.running || searching || isBlocked() || Date.now() - last < (ws.blocked || ws.stop ? 20 : 0.5) * 3600e3) return;
      if (!store.settings().terms && process.env.VITRINA_NO_TERMS !== '1') return;
      last = Date.now();
      wsStart(true);
    };
    setTimeout(tick, 3 * 60e3).unref();
    setInterval(tick, 5 * 60e3).unref();
  }
  setTimeout(() => hold.after().catch((e) => console.error('Рассылка после обновления:', e.message)), 10000); // вернуть рассылку, которую придержало обновление
  scout.start(); // новые заведения и свежие жалобы на картах (lib/scout.js)
  care.start(); // сайты клиентов на обслуживании и напоминания об оплате (lib/care.js)
  startDiscord(); // статус «Играет в Storefront Tycoon» в Discord (lib/discord.js)
  server.listen(PORT, '127.0.0.1', () => {
    server.off('error', reject);
    const url = `http://localhost:${PORT}`;
    console.log(`Витрина запущена: ${url}`);
    if (process.env.NO_OPEN !== '1' && process.platform === 'win32') exec(`start "" ${url}`);
    // снимки до версии 2 были кривыми: забываем о них, программа сделает новые
    for (const l of store.allLeads()) if (l.demo?.shotAt && l.demo.shotV !== SHOT_V) store.markDemo(l.id, { shotAt: null });
    shotSync.start();
    autostart.init().catch((e) => console.error('Автозапуск:', e.message));
    startBot({ base: `http://127.0.0.1:${PORT}`, shutdown }); // Telegram-бот: пульт, пока программа открыта
    outreachApi ||= createOutreachApi({ json, readBody, readyMessage, withDemoInfo, makeDemo: makeDemoFor, makePromo: promoFileFor, onReply: onLeadReply, onAlert: onOutreachAlert, onTrial: onOutreachTrial, clientFile, checks: sendChecks }); // фоновая проверка мессенджеров по номеру
    // боты в контактах (Telegram на «bot», ссылки ?start=) из старых карточек: убрать из мессенджеров
    try {
      for (const l of store.allLeads()) {
        const t = l.contacts?.telegram, mx = l.contacts?.max;
        if ((t && isBotHandle(t)) || (mx && /max\.ru\//i.test(mx) && isBotHandle(mx))) store.patchLead(l.id, { contacts: sanitizeContacts(l.contacts) });
      }
    } catch (e) { console.error('Боты в контактах:', e.message); }
    resolve(url);
  });
});
ready.catch((e) => {
  console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят. Закройте другую копию Витрины или запустите с PORT=другой_порт.` : `Сервер не запустился: ${e.message}`);
  if (!process.env.VITRINA_APP) process.exit(1);
});

// При закрытии программы закрываем и окно браузера, которым ходили по картам
let quitting = false;
export async function shutdown() {
  if (quitting) return;
  quitting = true;
  stopDiscord();
  // бот на Vercel должен сразу узнать, что компьютер выключается
  try { await withTimeout(Promise.resolve(stopBot()), 2500); } catch {}
  const br = (await loadBrowser()).mod;
  try {
    if (br?.closeBrowser) await withTimeout(Promise.resolve(br.closeBrowser()), 3000);
  } catch {}
  process.exit(0);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) {
  try {
    process.on(sig, shutdown);
  } catch {}
}
