// Связь с вашим сборщиком на Vercel: создать, проверить, забрать открытия и заявки,
// отправить список сайтов и напоминаний. Основной токен Vercel остаётся в программе,
// на сайты попадает только адрес сборщика.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { hubFiles, HUB_VERSION } from './hubsrc.js';
import { cleanEdit, colorName, editLabel } from './edit.js';
import { cloudFiles } from './cloud-files.js';
import { cloudSecrets } from './cloud/ops.js';
import { APP_DIR, readEmbedded } from './paths.js';
import { followupDue } from './followup.js';
import { remindAt } from './bot-work.js';
import { isClientOpen, clientOpens } from '../public/js/today-rules.js';

const API = 'https://api.vercel.com';
const PROJECT = 'vitrina-hub';

async function vc(token, method, url, body) {
  const res = await fetch(API + url, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Vercel: ${data?.error?.message || res.status}`);
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const readSource = (rel) => readEmbedded(rel) || fs.readFileSync(path.join(APP_DIR, rel));

async function deployFiles(token, files) {
  const d = await vc(token, 'POST', '/v13/deployments?skipAutoDetectionConfirmation=1', {
    name: PROJECT,
    target: 'production',
    files,
    projectSettings: { framework: null },
  });
  // ждём сборку: адрес проекта появляется, когда деплой готов. С браузером для PDF она идёт пару минут
  let cur = d;
  for (let i = 0; i < 120 && !['READY', 'ERROR', 'CANCELED'].includes(cur.readyState); i++) {
    await sleep(2000);
    cur = await vc(token, 'GET', `/v13/deployments/${d.id}`);
  }
  return cur;
}

async function deployHub(token) {
  let cloud = null;
  // бот важнее новых экранов: если их файлов почему-то нет, выкладываем сборщик без них
  try { cloud = cloudFiles(readSource); } catch (e) { console.error('Сборщик: нет файлов новых экранов бота:', e.message); }
  let cur = await deployFiles(token, hubFiles({ cloud, pdf: !!cloud }));
  if (cur.readyState === 'ERROR' && cloud) cur = await deployFiles(token, hubFiles({ cloud }));
  if (cur.readyState !== 'READY') throw new Error(`Сборщик не собрался на Vercel (${cur.readyState || 'нет ответа'})`);
  return cur;
}

const SECRETS = ['AI_CONF', 'DEMO_TOKEN', 'GH_TOKEN'];
/**
 * Ключ нейросети и токен Vercel для бота: лежат в скрытых переменных проекта vitrina-hub в вашем же Vercel.
 * Возвращает true, если что-то поменялось: тогда сборщик надо выложить заново, иначе он не увидит новые значения.
 */
async function pushSecrets() {
  const s = store.settings(), want = cloudSecrets(s);
  const h = crypto.createHash('sha256').update(JSON.stringify(want)).digest('hex').slice(0, 24);
  if (h === s.hubKeysHash) return false;
  const have = (await vc(s.vercelToken, 'GET', `/v10/projects/${PROJECT}/env`)).envs || [];
  for (const e of have) if (SECRETS.includes(e.key) && !want[e.key]) await vc(s.vercelToken, 'DELETE', `/v9/projects/${PROJECT}/env/${e.id}`);
  const list = Object.entries(want).map(([key, value]) => ({ key, value, type: 'encrypted', target: ['production', 'preview'] }));
  if (list.length) await vc(s.vercelToken, 'POST', `/v10/projects/${PROJECT}/env?upsert=true`, list);
  store.updateSettings({ hubKeysHash: h });
  return true;
}

let keysTimer = null;
/** Поменяли ключ или нейросеть в настройках: через минуту тишины обновить их и у бота. */
export function refreshHubKeys(delay = 60e3) {
  clearTimeout(keysTimer);
  keysTimer = setTimeout(async () => {
    const s = store.settings();
    if (!s.hubUrl || !s.vercelToken || (Number(s.hubVersion) || 0) < 13) return;
    try {
      if (await pushSecrets()) await deployHub(s.vercelToken);
    } catch (e) {
      store.updateSettings({ hubKeysHash: '' }); // не вышло: повторим при следующей проверке сборщика
      console.error('Сборщик: ключи для бота не обновились:', e.message);
    }
  }, delay);
  keysTimer.unref?.();
}

async function productionUrl(token, dep) {
  const pick = (list) =>
    (list || [])
      .filter((h) => /\.vercel\.app$/.test(h) && !/-git-/.test(h))
      .sort((a, b) => a.length - b.length)[0];
  let host = pick(dep.alias);
  if (!host) {
    const r = await vc(token, 'GET', `/v9/projects/${PROJECT}/domains`).catch(() => ({}));
    host = pick((r.domains || []).map((x) => x.name));
  }
  return host ? 'https://' + host : '';
}

/** Создать или обновить сборщик в вашем Vercel. Повторный вызов безопасен. */
export async function setupHub() {
  const s = store.settings();
  if (!s.vercelToken) throw new Error('Нужен токен Vercel: Настройки, «Демо-сайты»');
  const secret = s.hubSecret || crypto.randomBytes(24).toString('hex');
  // проект появляется после первого деплоя, ключ подставляем после и выкладываем ещё раз
  let dep = await deployHub(s.vercelToken);
  await vc(s.vercelToken, 'POST', `/v10/projects/${PROJECT}/env?upsert=true`, [
    { key: 'HUB_SECRET', value: secret, type: 'encrypted', target: ['production', 'preview'] },
    { key: 'CRON_SECRET', value: secret, type: 'encrypted', target: ['production', 'preview'] },
  ]);
  store.updateSettings({ hubKeysHash: '' });
  await pushSecrets();
  dep = await deployHub(s.vercelToken);
  const url = await productionUrl(s.vercelToken, dep);
  if (!url) throw new Error('Не удалось узнать адрес сборщика на Vercel');
  store.updateSettings({ hubUrl: url, hubSecret: secret, hubVersion: HUB_VERSION, hubDeployedAt: Date.now() });
  return { url, dashboard: `https://vercel.com/dashboard` };
}

async function hub(method, p, body) {
  const s = store.settings();
  if (!s.hubUrl || !s.hubSecret) throw new Error('Сборщик ещё не создан');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const res = await fetch(s.hubUrl + p, {
      method,
      headers: { 'x-hub-key': s.hubSecret, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('Сборщик не принял ключ. Нажмите «Создать сборщик» ещё раз');
    if (!res.ok) throw new Error(`Сборщик: ${data.error || res.status}`);
    return data;
  } finally {
    clearTimeout(t);
  }
}

function sitesMap() {
  const out = {};
  for (const l of store.allLeads()) if (l.demo?.slug && l.demo?.publishedUrl) out[l.demo.slug] = l.name || l.demo.slug;
  return out;
}

// Проданные сайты: на них нет кнопки «Хочу такой сайт», и о каждом посетителе бот не пишет.
const soldList = () => store.allLeads().filter((l) => l.status === 'deal' && l.demo?.slug && l.demo?.publishedUrl).map((l) => l.demo.slug).sort();
let soldSent = null;
async function syncSold() {
  const list = soldList(), key = list.join();
  if (key === soldSent) return;
  await hub('POST', '/api/sync', { sold: list });
  soldSent = key;
}

function followList() {
  const s = store.settings();
  const out = [];
  for (const l of store.allLeads()) {
    const at = remindAt(l, followupDue(l, s));
    if (at) out.push({ n: l.name || 'без названия', at, ph: l.phone || '' });
  }
  return out.sort((a, b) => a.at - b.at);
}

function setState(patch) {
  store.updateSettings({ hubState: { ...(store.settings().hubState || {}), ...patch } });
  return store.settings().hubState;
}

/**
 * «Проверить»: пересобрать сборщик (чтобы подхватилась база из Storage),
 * отдать токен бота, найти чат, прислать пробное сообщение.
 */
export async function checkHub({ redeploy = true } = {}) {
  const s = store.settings();
  if (!s.hubUrl) throw new Error('Сначала нажмите «Создать сборщик»');
  let deployError = '';
  if (redeploy && s.vercelToken) {
    await pushSecrets().catch((e) => console.error('Сборщик: ключи для бота не обновились:', e.message));
    const d = await deployHub(s.vercelToken).catch((e) => { deployError = e.message; console.error(e.message); return null; });
    if (!d) store.updateSettings({ hubKeysHash: '' });
    if (d) store.updateSettings({ hubVersion: HUB_VERSION, hubDeployedAt: Date.now() });
  }
  const r = await hub('POST', '/api/sync', {
    sites: sitesMap(),
    replaceSites: true,
    sold: soldList(),
    follow: followList(),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    tgToken: s.tgToken || '',
    // бот-пульт (lib/tgbot.js) сам читает сообщения и знает чат: искать его через getUpdates не нужно
    ...(s.tgOwner ? { tgChat: String(s.tgOwner) } : {}),
    // чат ищется через getUpdates, а при боте на Vercel он не работает: тогда только привязка из программы
    findChat: !!s.tgToken && !s.tgOwner && !(s.tgVercel !== false && s.hubState?.redis),
  });
  const st = setState({ redis: !!r.redis, tg: !!r.tg, bot: r.bot || '', tgError: r.tgError || '', deployError, checkedAt: Date.now(), version: r.version || 0 });
  if (r.redis) await pullEvents().catch(() => null);
  return st;
}

/** Сообщить сборщику о новом опубликованном сайте. */
export async function registerSite(slug, name) {
  const s = store.settings();
  if (!s.hubUrl || !slug) return;
  await hub('POST', '/api/sync', { sites: { [slug]: name || slug } }).catch(() => null);
}

/** Сказать сборщику, в какой чат писать (после привязки бота-пульта). */
export async function setHubChat(chat) {
  const s = store.settings();
  if (!s.hubUrl || !s.hubSecret || !chat) return null;
  const r = await hub('POST', '/api/sync', { tgToken: s.tgToken || '', tgChat: String(chat) }).catch(() => null);
  if (r) setState({ tg: !!r.tg });
  return r;
}

export async function notify(text) {
  return hub('POST', '/api/notify', { text });
}

/** Забрать новые события и разложить по лидам. Возвращает, что нового. */
export async function pullEvents() {
  const s = store.settings();
  if (!s.hubUrl || !s.hubSecret) return { events: 0 };
  const r = await hub('GET', `/api/pull?after=${Number(s.hubCursor) || 0}`);
  if (!r.redis) {
    setState({ redis: false });
    return { events: 0, redis: false };
  }
  const bySlug = new Map();
  for (const l of store.allLeads()) if (l.demo?.slug) bySlug.set(l.demo.slug, l);
  let cursor = r.reset ? 0 : Number(s.hubCursor) || 0;
  let opens = 0, leads = 0;
  const touched = new Set();
  const news = [];
  for (const e of r.events || []) {
    cursor = Math.max(cursor, e.id || 0);
    const l = bySlug.get(e.s);
    if (!l) continue;
    const cur = store.getLead(l.id);
    touched.add(l.id);
    const demo = { ...(cur.demo || {}) };
    if (e.t === 'open') {
      demo.opens = (demo.opens || 0) + 1;
      demo.openedAt = demo.openedAt || e.at;
      demo.lastOpenAt = e.at;
      // первые открытия создаёт сама публикация; похожие на клиента запоминаем отдельно (экран «Сегодня»)
      if (isClientOpen(cur, e.at, demo.opens)) { demo.clientOpens = clientOpens(cur) + 1; demo.clientOpenAt = e.at; }
      if (e.city) demo.openCity = e.city;
      store.patchLead(l.id, { demo, seenOpen: false });
      opens++;
      news.push({ id: l.id, t: 'open', name: l.name, opens: demo.opens });
    } else if (e.t === 'lead') {
      const inquiries = [...(cur.inquiries || []), { at: e.at, f: e.f || {}, text: e.text || '' }].slice(-50);
      store.patchLead(l.id, { inquiries, seenInquiry: false });
      leads++;
      news.push({ id: l.id, t: 'lead', name: l.name });
    } else if (e.t === 'want') {
      // владелец нажал «Хочу такой сайт»: это заявка и ответ сразу, автоматические напоминания больше не нужны
      const inquiries = [...(cur.inquiries || []), { at: e.at, f: {}, text: e.text || 'Хочет такой сайт', want: e.ch || 'msg' }].slice(-50);
      store.patchLead(l.id, { inquiries, seenInquiry: false, ...(['deal', 'replied'].includes(cur.status) ? {} : { status: 'replied', statusAt: e.at }) });
      leads++;
      news.push({ id: l.id, t: 'want', name: l.name, text: e.text || '' });
    } else if (e.t === 'edit' && e.x?.sid) {
      // владелец сам менял сайт: храним последний список правок каждого человека
      const x = { sid: String(e.x.sid), at: e.x.at || e.at, st: String(e.x.st || ''), ...cleanEdit(e.x) };
      x.e = x.e.map((r) => [...r, editLabel(r[0])]); // подпись для карточки: сам генератор ей не нужен
      if (x.c) x.cn = colorName(x.c);
      const old = (demo.edits || []).find((y) => y.sid === x.sid);
      demo.edits = [...(demo.edits || []).filter((y) => y.sid !== x.sid), x].slice(-5);
      demo.clientOpenAt = e.at;
      store.patchLead(l.id, { demo, seenOpen: false });
      if (!old) news.push({ id: l.id, t: 'edit', name: l.name, n: x.e.length + (x.c ? 1 : 0) + x.ph });
    } else if (e.t === 'view' && e.x?.sid) {
      // визит приходит несколько раз, каждый раз с полным итогом: храним последнюю версию
      const was = (demo.visits || []).some((x) => x.sid === e.x.sid);
      demo.visits = [...(demo.visits || []).filter((x) => x.sid !== e.x.sid), e.x].slice(-20);
      const wrote = (cur.touches || [])[0]?.at;
      if (wrote && e.at > wrote) demo.clientOpenAt = e.at;
      store.patchLead(l.id, { demo, ...(wrote && !was ? { seenOpen: false } : {}) });
      if (wrote && !was) news.push({ id: l.id, t: 'view', name: l.name, sec: e.x.d || 0 });
    } else if (e.t === 'act') {
      demo.acts = { ...(demo.acts || {}), [e.ch || 'x']: ((demo.acts || {})[e.ch || 'x'] || 0) + 1 };
      store.patchLead(l.id, { demo });
    }
  }
  store.updateSettings({ hubCursor: cursor });
  setState({ redis: true, tg: !!r.tg, pulledAt: Date.now(), version: r.version || 0 });
  if (news.length) import('./tgbot.js').then((m) => m.event('hub', { news })).catch(() => {});
  return { events: (r.events || []).length, opens, leads, ids: [...touched], news };
}

let timer = null;
let lastFollowSync = 0;
/** Фоновая проверка каждые 3 минуты, пока программа открыта. */
export function startHubLoop() {
  if (timer) return;
  const tick = async () => {
    const s = store.settings();
    if (!s.hubUrl || !s.hubSecret) return;
    await syncSold().catch(() => {});
    // окно программы открыто и само забирает события: не дублируем
    if (Date.now() - (s.hubState?.pulledAt || 0) < 150e3) return;
    try {
      await pullEvents();
      if (Date.now() - lastFollowSync > 3600e3) {
        lastFollowSync = Date.now();
        await hub('POST', '/api/sync', { follow: followList(), sites: sitesMap() });
      }
    } catch {
      /* нет сети: попробуем позже */
    }
  };
  setTimeout(tick, 15000).unref?.();
  timer = setInterval(tick, 180e3);
  timer.unref?.();
}

/** Сборщик старой версии: выложить новую (бот на Vercel появился в версии 4). Безопасно повторять. */
export async function ensureHubVersion() {
  const s = store.settings();
  if (!s.hubUrl || !s.hubSecret || !s.vercelToken) return false;
  if ((Number(s.hubVersion) || 0) >= HUB_VERSION) return true;
  await pushSecrets().catch(() => {});
  await deployHub(s.vercelToken);
  store.updateSettings({ hubVersion: HUB_VERSION, hubDeployedAt: Date.now() });
  return true;
}

/** Включить приём отметок пользователей: только в сборщике автора программы (lib/usage.js). */
export async function registerAuthor(id) {
  return (await hub('POST', '/api/sync', { author: id })).author === true;
}
/** Экран «Пользователи» для бота: { text, kb, toast }. */
export const usersAct = (data) => hub('POST', '/api/u', { do: data });

/** Адрес и ключ базы сборщика: программа забирает сообщения бота напрямую из Redis. */
export async function relayInfo() {
  const r = await hub('GET', '/api/relay');
  return r && r.ok && r.url && r.token ? { url: String(r.url).replace(/\/$/, ''), token: r.token, version: r.version || 0 } : null;
}

/** Отдать сборщику токен бота, чат и часовой пояс (для бота на Vercel). */
export async function syncBotCfg() {
  const s = store.settings();
  if (!s.hubUrl || !s.hubSecret) return null;
  return hub('POST', '/api/sync', {
    tgToken: s.tgToken || '',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    ...(s.tgOwner ? { tgChat: String(s.tgOwner) } : {}),
  });
}
