// API для расширения браузера «Витрина» (папка extension/): Яндекс Карты, 2ГИС, WhatsApp Web, Telegram Web, VK.
// Все адреса начинаются с /api/ext/. Расширение ходит сюда из своего фонового скрипта и всегда шлёт
// заголовок x-vitrina-ext: обычная страница из интернета такой заголовок к localhost отправить не может
// (браузер требует разрешения CORS, а сервер его не даёт), поэтому чужие сайты базу не прочитают.
//
// Подключается в server.js одной строкой: if (p.startsWith('/api/ext/')) return extApi(req, res, url);
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { decorate, sanitizeContacts, mergeContacts, checkSite, fmtPhone, PRESENCE_LABEL } from './analyze.js';
import { STATUSES, KIND_LABEL, EXCLUDE_RE, detectKind } from './taxonomy.js';
import { templateMessage, writeMessage } from './ai.js';
import { hasAi } from './aiprov.js';
import { variantsFor, normVariant } from '../public/js/pitch.js';
import { followupMessage, followupDue } from './followup.js';
import { hotMessage } from '../public/js/hot.js';
import { APP_DIR } from './paths.js';

const DAY = 864e5;
const STATUS_NAME = Object.fromEntries(STATUSES.map((s) => [s.id, s.name]));
const CONTACTED = new Set(['sent', 'replied', 'deal']);
const money = (n) => Number(n || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ₽';
const low = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"'`]/g, '').replace(/\s+/g, ' ').trim();
const digits10 = (p) => String(p || '').replace(/\D/g, '').replace(/^8(\d{10})$/, '7$1').slice(-10);

// ───────── версия расширения в папке программы (чтобы подсказать, что пора обновить) ─────────
let extVer = { at: 0, v: '' };
function extVersion() {
  if (Date.now() - extVer.at < 60000) return extVer.v;
  let v = '';
  try {
    v = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'extension', 'manifest.json'), 'utf8')).version || '';
  } catch {}
  extVer = { at: Date.now(), v };
  return v;
}

// ───────── разбор карточек карт в черновик лида ─────────
// Расширение присылает сырой объект из ответа самих карт (как его видит провайдер поиска),
// поэтому разбор тот же, что и при поиске из программы: те же контакты, фото, часы, id.
let conv = null;
async function converters() {
  if (conv) return conv;
  const out = {};
  try {
    out.yandex = (await import('./providers/yandex.js')).toDraft;
  } catch (e) {
    console.error('Расширение: разбор Яндекса не загрузился:', e.message);
  }
  try {
    out['2gis-web'] = (await import('./providers/dgisweb.js')).toDraft;
  } catch (e) {
    console.error('Расширение: разбор 2ГИС не загрузился:', e.message);
  }
  return (conv = out);
}

function chainOf(source, raw) {
  if (source === 'yandex' && raw?.chain) return { name: raw.chain.name || '', count: Number(raw.chain.quantity || raw.chain.count || raw.chain.size) || 0 };
  if (source === '2gis-web' && Number(raw?.org?.branch_count) > 1) return { name: raw.org.name || '', count: Number(raw.org.branch_count) };
  return null;
}

async function toDraft(item) {
  const source = item?.source === '2gis' ? '2gis-web' : item?.source;
  const raw = item?.raw;
  if (!raw || typeof raw !== 'object') return null;
  const fn = (await converters())[source];
  if (typeof fn !== 'function') return null;
  let d;
  try {
    d = fn(raw, { city: String(item.city || ''), group: '', chainSeen: new Map() });
  } catch (e) {
    return null;
  }
  if (!d?.name) return null;
  d.contacts = sanitizeContacts(d.contacts);
  // 2ГИС в city кладёт то, что передали: берём город из адреса страницы, если его прислали
  if (!d.city && item.city) d.city = String(item.city);
  if (source === '2gis-web' && !d.city && raw.adm_div) d.city = (raw.adm_div.find((a) => a.type === 'city') || {}).name || '';
  const ch = chainOf(source, raw);
  if (ch && ch.count >= 3) d.branchCount = Math.max(d.branchCount || 1, ch.count);
  d.kind ||= detectKind(d.rubrics, d.name);
  return { draft: d, chain: ch };
}

// ───────── краткие сведения для расширения ─────────

function lastTouch(lead) {
  const t = lead.touches || [];
  return t.length ? t[t.length - 1].at : 0;
}

function leadBrief(lead) {
  const d = decorate(lead);
  const s = store.settings();
  return {
    id: lead.id,
    name: lead.name,
    city: lead.city || '',
    address: lead.address || '',
    kind: lead.kind,
    kindName: KIND_LABEL[lead.kind] || '',
    status: lead.status,
    statusName: STATUS_NAME[lead.status] || lead.status,
    blocked: !!lead.blocked,
    rating: lead.rating || 0,
    reviews: lead.reviews || 0,
    potential: d.potential,
    presence: d.presence,
    presenceName: PRESENCE_LABEL[d.presence] || '',
    contacts: d.contacts,
    phones: d.contacts.phones.map(fmtPhone),
    links: lead.links || {},
    touches: (lead.touches || []).length,
    lastTouchAt: lastTouch(lead),
    followupAt: followupDue(lead, s),
    demoUrl: lead.demo?.publishedUrl || '',
    demoLocal: lead.demo?.slug ? `/demo/${lead.demo.slug}/` : '',
    notes: lead.notes || '',
    createdAt: lead.createdAt,
    source: lead.source,
  };
}

// Оценка заведения, которого может и не быть в базе
function assess(draft, extra = {}) {
  const d = decorate({ ...draft, site: extra.site || draft.site || null });
  const c = d.contacts;
  const channels = ['whatsapp', 'telegram', 'vk', 'max', 'instagram'].filter((k) => c[k]);
  return {
    name: draft.name,
    extId: draft.extId,
    source: draft.source,
    address: draft.address || '',
    city: draft.city || '',
    kind: d.kind,
    kindName: KIND_LABEL[d.kind] || '',
    rubrics: (draft.rubrics || []).slice(0, 3),
    rating: draft.rating || 0,
    reviews: draft.reviews || 0,
    potential: d.potential,
    parts: d.potentialParts,
    presence: d.presence,
    presenceName: PRESENCE_LABEL[d.presence] || '',
    website: c.website || '',
    site: d.site ? { status: d.site.status, score: d.site.score, issues: (d.site.issues || []).filter((i) => i.w > 0).slice(0, 3).map((i) => i.t) } : null,
    phones: c.phones.map(fmtPhone),
    channels,
    contactsKnown: draft.contactsKnown !== false,
    photos: (draft.photos || []).length,
    excluded: EXCLUDE_RE.test(`${draft.name} ${(draft.rubrics || []).join(' ')}`),
  };
}

function statusOf(draft) {
  const bl = store.isBlocked(draft);
  const dup = store.findDuplicate(draft);
  return {
    lead: dup ? leadBrief(dup) : null,
    blocked: bl ? { reason: bl.reason || '', at: bl.at, status: bl.status || '' } : dup?.blocked ? { reason: '', at: 0 } : null,
  };
}

// Проверка сайта открытой карточки: кэш на сутки, чтобы не дёргать один сайт много раз
const siteCache = new Map();
async function cachedSite(url) {
  const hit = siteCache.get(url);
  if (hit && Date.now() - hit.at < DAY) return hit.site;
  const p = checkSite(url).catch(() => null);
  const site = await Promise.race([p, new Promise((r) => setTimeout(() => r(null), 9000))]);
  if (site) {
    siteCache.set(url, { at: Date.now(), site });
    if (siteCache.size > 300) siteCache.delete(siteCache.keys().next().value);
  }
  return site;
}

// ───────── поиск лида по чату в мессенджере ─────────

function findLeads({ phone, tg, vk, name, q, max }) {
  const all = store.allLeads();
  const out = [];
  const push = (l, why) => {
    if (l && !out.some((x) => x.lead.id === l.id)) out.push({ lead: l, why });
  };
  const ph = digits10(phone);
  if (ph.length === 10) for (const l of all) if ((l.contacts?.phones || []).some((p) => digits10(p) === ph) || digits10(l.contacts?.whatsapp) === ph) push(l, 'phone');
  const t = String(tg || '').replace(/^@/, '').toLowerCase();
  if (t) for (const l of all) if (String(l.contacts?.telegram || '').toLowerCase() === t) push(l, 'telegram');
  const v = String(vk || '').toLowerCase().replace(/^https?:\/\/(m\.)?vk\.(com|ru)\//, '').replace(/[/?#].*$/, '');
  if (v) for (const l of all) if (String(l.contacts?.vk || '').toLowerCase().replace(/^https?:\/\/(m\.)?vk\.(com|ru)\//, '').replace(/[/?#].*$/, '') === v) push(l, 'vk');
  const m = String(max || '').toLowerCase();
  if (m) for (const l of all) if (l.contacts?.max && String(l.contacts.max).toLowerCase().includes(m)) push(l, 'max');
  const n = low(name);
  if (n.length >= 3) {
    for (const l of all) if (low(l.name) === n) push(l, 'name');
    for (const l of all) {
      const ln = low(l.name);
      if (ln.length >= 4 && (n.includes(ln) || ln.includes(n))) push(l, 'name~');
    }
  }
  const qq = low(q);
  if (qq.length >= 2) {
    const qd = qq.replace(/\D/g, '');
    for (const l of all) {
      const hay = low(`${l.name} ${l.city} ${l.address} ${l.contacts?.telegram || ''}`);
      if (hay.includes(qq) || (qd.length >= 4 && (l.contacts?.phones || []).some((p) => String(p).includes(qd)))) push(l, 'search');
      if (out.length >= 12) break;
    }
  }
  return out.slice(0, 12).map((x) => ({ ...leadBrief(x.lead), why: x.why }));
}

// ───────── ответы на возражения ─────────

// Тексты из программы (public/js/objections.js, те же, что во вкладке «Сообщение»), плюс несколько своих
let progObj = null;
async function loadProgObjections() {
  if (progObj) return progObj;
  try {
    progObj = await import('../public/js/objections.js');
  } catch {
    progObj = {};
  }
  return progObj;
}
const PROG_MAP = { price: 'price', noneed: 'noneed', later: 'think', socials: 'insta', who: 'who', time: 'busy' };

function objections(lead, s) {
  const link = lead.demo?.publishedUrl || '';
  const me = s.senderName ? s.senderName : '';
  const where = lead.source === '2gis' || lead.source === '2gis-web' ? 'в 2ГИС' : 'на Яндекс Картах';
  const days = Number(s.devDays) || 7;
  const prepay = Number(s.prepayPercent) || 0;
  const demo = link ? `Пример уже готов, посмотрите: ${link}` : 'Пример я уже собрал, могу прислать ссылку.';
  return [
    {
      id: 'price',
      q: 'Дорого',
      a: `Понимаю. Сайт стоит от ${money(s.priceFrom)} один раз, дальше ${money(s.priceSupport)} в месяц за хостинг, домен и правки. Если сайт приведёт хотя бы пару новых клиентов в месяц, он себя окупит. Могу начать с одной страницы с ценами и записью, а остальное добавить потом.`,
    },
    {
      id: 'socials',
      q: 'У нас есть Instagram или VK',
      a: 'Соцсети остаются, сайт их не заменяет. Он нужен тем, кто ищет вас в Яндексе и на картах: открывают ссылку, сразу видят цены, адрес и кнопку записи, без регистрации в соцсети. Ссылку на сайт можно поставить в карточку на картах и в шапку профиля.',
    },
    {
      id: 'time',
      q: 'Нет времени этим заниматься',
      a: `От вас почти ничего не нужно: для примера я взял данные из вашей карточки ${where}. Если решитесь, пришлёте фото и цены, и через ${days} ${days === 1 ? 'день' : days < 5 ? 'дня' : 'дней'} сайт будет работать.`,
    },
    {
      id: 'examples',
      q: 'Пришлите примеры',
      a: `${demo}\n\nЭто пример на данных из карточки ${where}. Сам сайт сделаю под вас: можно в этом виде, можно в другом.`,
    },
    {
      id: 'later',
      q: 'Подумаю, напишите позже',
      a: 'Конечно, не тороплю. Пример пока полежит по ссылке. Удобно, если я напомню через неделю?',
    },
    {
      id: 'where',
      q: 'Откуда у вас мой номер?',
      a: `Номер указан в вашей карточке ${where}, я нашёл вас там. Если неудобно, что написал, скажите, больше не побеспокою.`,
    },
    {
      id: 'noneed',
      q: 'Сайт не нужен, клиентов хватает',
      a: 'Рад, что клиентов хватает. Тогда сайт может просто разгрузить вас: запись и ответы на частые вопросы без звонков. Если не актуально, без проблем, удалю пример. Спасибо за ответ.',
    },
    {
      id: 'what',
      q: 'Сколько стоит и что входит?',
      a: `Сайт под ключ от ${money(s.priceFrom)}: дизайн, тексты, цены, фото, форма записи в WhatsApp или Telegram, домен и подключение к картам. Срок ${days} ${days < 5 ? 'дня' : 'дней'}${prepay ? `, предоплата ${prepay}%` : ''}. Поддержка ${money(s.priceSupport)} в месяц: хостинг, домен, мелкие правки.`,
    },
    {
      id: 'hassite',
      q: 'У нас уже есть сайт',
      a: `Да, видел${lead.site?.issues?.[0]?.t ? `, но ${lead.site.issues[0].t.charAt(0).toLowerCase() + lead.site.issues[0].t.slice(1)}` : ''}. Пример нового сайта можно сравнить со старым: если понравится, переделаю, домен останется ваш.`,
    },
    {
      id: 'who',
      q: 'Вы кто? Компания?',
      a: `${me ? `Меня зовут ${me}, ` : ''}я делаю сайты для местного бизнеса сам, без агентства, поэтому дешевле. Работаю по договору${s.bizStatus ? ` как ${String(s.bizStatus).toLowerCase()}` : ''}, чек и документы даю.`,
    },
    {
      id: 'no',
      q: 'Не интересно',
      a: 'Понял, спасибо, что ответили. Больше не побеспокою. Хорошего дня!',
      status: 'rejected',
    },
  ];
}

// ───────── фоновая дозагрузка контактов (2ГИС из списка отдаёт заведения без телефонов) ─────────
const enrichQueue = [];
let enrichBusy = false;
function queueEnrich(ids, enrichLead) {
  for (const id of ids) if (!enrichQueue.includes(id)) enrichQueue.push(id);
  if (enrichBusy || typeof enrichLead !== 'function') return;
  enrichBusy = true;
  (async () => {
    while (enrichQueue.length) {
      const lead = store.getLead(enrichQueue.shift());
      if (!lead) continue;
      try {
        await enrichLead(lead);
      } catch (e) {
        console.error('Расширение: не удалось дозагрузить', lead.name, e.message);
      }
    }
    enrichBusy = false;
  })();
}

// ───────── добавление ─────────

function mergeInto(lead, d) {
  const patch = {};
  const c = mergeContacts(lead.contacts, d.contacts);
  if (JSON.stringify(c) !== JSON.stringify(sanitizeContacts(lead.contacts))) patch.contacts = c;
  if (d.contactsKnown && lead.contactsKnown === false) patch.contactsKnown = true;
  for (const k of ['photos', 'features', 'goods']) if (!lead[k]?.length && d[k]?.length) patch[k] = d[k];
  for (const k of ['hours', 'description', 'schedule', 'point', 'address', 'city']) if (!lead[k] && d[k]) patch[k] = d[k];
  const links = { ...(lead.links || {}) };
  for (const [k, v] of Object.entries(d.links || {})) if (v && !links[k]) links[k] = v;
  if (JSON.stringify(links) !== JSON.stringify(lead.links || {})) patch.links = links;
  if ((d.reviews || 0) > (lead.reviews || 0)) Object.assign(patch, { reviews: d.reviews, rating: d.rating || lead.rating });
  return Object.keys(patch).length ? store.patchLead(lead.id, patch) : lead;
}

function addDraft(d, { force = false } = {}) {
  const bl = store.isBlocked(d);
  if (bl && !force) return { skipped: 'blocked', blocked: { reason: bl.reason || '', at: bl.at } };
  const dup = store.findDuplicate(d);
  if (dup) return { lead: mergeInto(dup, d), created: false };
  return { lead: store.addLead({ ...d, addedBy: 'extension' }), created: true };
}

// ───────── роутер ─────────

export function createExtApi({ json, readBody, withDemoInfo, enrichLead }) {
  return async function extApi(req, res, url) {
    const m = req.method;
    const parts = url.pathname.split('/').filter(Boolean).slice(2); // после /api/ext/
    if (!req.headers['x-vitrina-ext']) return json(res, 403, { error: 'Только для расширения Витрины' });
    const s = store.settings();
    const body = m === 'POST' || m === 'PUT' ? await readBody(req) : {};
    const [a, b, c] = parts;

    if (a === 'ping' && m === 'GET') {
      const leads = store.allLeads();
      const now = Date.now();
      const due = leads.filter((l) => {
        const t = followupDue(l, s);
        return t && t <= now;
      }).length;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const t0 = today.getTime();
      return json(res, 200, {
        ok: true,
        app: 'vitrina',
        extVersion: extVersion(),
        total: leads.length,
        due,
        addedToday: leads.filter((l) => l.createdAt >= t0).length,
        sentToday: leads.filter((l) => (l.touches || []).some((t) => t.at >= t0)).length,
        settings: { senderName: s.senderName || '', minRating: s.minRating, minReviews: s.minReviews, priceFrom: s.priceFrom, hasAi: hasAi(s) },
        statuses: STATUSES,
      });
    }

    // Статус и оценка для заведений с карт: { items: [{ source, raw, city }], deep }
    if (a === 'check' && m === 'POST') {
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 200);
      const out = [];
      for (const it of items) {
        const r = await toDraft(it);
        if (!r) {
          out.push({ key: it.key || '', error: 'не разобрать' });
          continue;
        }
        const d = r.draft;
        let site = null;
        if (body.deep && d.contacts.website) {
          const dup = store.findDuplicate(d);
          site = dup?.site && Date.now() - (dup.site.checkedAt || 0) < 7 * DAY ? dup.site : await cachedSite(d.contacts.website);
        }
        out.push({ key: it.key || d.extId, ...assess(d, { site }), chain: r.chain, ...statusOf(d) });
      }
      return json(res, 200, { results: out });
    }

    // Добавить одно заведение: { source, raw, city, force, enrich }
    if (a === 'add' && m === 'POST') {
      const r = await toDraft(body);
      if (!r) return json(res, 400, { error: 'Не удалось прочитать карточку. Обновите страницу карты и попробуйте ещё раз' });
      const d = r.draft;
      const out = addDraft(d, { force: !!body.force });
      if (out.skipped) return json(res, 200, out);
      // проверка сайта, если есть: чтобы в программе сразу было видно, плохой он или нормальный
      const site = d.contacts.website ? siteCache.get(d.contacts.website)?.site : null;
      if (site && !out.lead.site) out.lead = store.patchLead(out.lead.id, { site });
      if (body.enrich !== false && (out.lead.contactsKnown === false || !(out.lead.photos || []).length)) queueEnrich([out.lead.id], enrichLead);
      return json(res, 200, { created: out.created, lead: leadBrief(out.lead) });
    }

    // Массовый сбор из выдачи: { items: [{ source, raw, city }], enrich }
    if (a === 'import' && m === 'POST') {
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 500);
      const res1 = { added: 0, merged: 0, blocked: 0, contacted: 0, bad: 0, ids: [] };
      const toEnrich = [];
      for (const it of items) {
        const r = await toDraft(it);
        if (!r) {
          res1.bad++;
          continue;
        }
        const dup = store.findDuplicate(r.draft);
        if (dup && CONTACTED.has(dup.status)) {
          res1.contacted++;
          continue;
        }
        const out = addDraft(r.draft);
        if (out.skipped) {
          res1.blocked++;
          continue;
        }
        if (out.created) res1.added++;
        else res1.merged++;
        res1.ids.push(out.lead.id);
        if (out.lead.contactsKnown === false) toEnrich.push(out.lead.id);
      }
      if (body.enrich && toEnrich.length) queueEnrich(toEnrich, enrichLead);
      return json(res, 200, { ...res1, enriching: body.enrich ? toEnrich.length : 0 });
    }

    // Кто это в мессенджере: ?phone=&tg=&vk=&max=&name=&q=
    if (a === 'find' && m === 'GET') {
      const g = (k) => url.searchParams.get(k) || '';
      return json(res, 200, { leads: findLeads({ phone: g('phone'), tg: g('tg'), vk: g('vk'), max: g('max'), name: g('name'), q: g('q') }) });
    }

    // Свои точки на карте: ближайшие к центру карты заведения из базы. ?lat=&lon=&limit=
    if (a === 'points' && m === 'GET') {
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 99));
      const has = Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon);
      const k = Math.cos(((has ? lat : 55) * Math.PI) / 180);
      const all = store.allLeads().filter((l) => !l.blocked && l.point && Number.isFinite(Number(l.point.lat)) && Number.isFinite(Number(l.point.lon)));
      const dist = (l) => (has ? Math.hypot((Number(l.point.lat) - lat) * 111.2, (Number(l.point.lon) - lon) * 111.2 * k) : 0);
      const points = all
        .map((l) => ({ l, km: dist(l) }))
        .sort((x, y) => x.km - y.km)
        .slice(0, limit)
        .map(({ l, km }) => {
          const d = decorate(l);
          return {
            id: l.id,
            name: l.name,
            lat: Number(l.point.lat),
            lon: Number(l.point.lon),
            km: Math.round(km * 10) / 10,
            status: l.status,
            statusName: STATUS_NAME[l.status] || l.status,
            potential: d.potential,
            links: l.links || {},
            touches: (l.touches || []).length,
          };
        });
      return json(res, 200, { total: all.length, points });
    }

    // Кому пора напомнить
    if (a === 'due' && m === 'GET') {
      const now = Date.now();
      const list = store
        .allLeads()
        .map((l) => ({ l, t: followupDue(l, s) }))
        .filter((x) => x.t && x.t <= now)
        .sort((x, y) => x.t - y.t)
        .slice(0, 30)
        .map((x) => leadBrief(x.l));
      return json(res, 200, { leads: list });
    }

    if (a === 'lead' && b) {
      const lead = store.getLead(b);
      if (!lead) return json(res, 404, { error: 'Заведение не найдено в Витрине (возможно, удалено)' });
      const d = withDemoInfo(lead);
      const link = lead.demo?.publishedUrl || '';

      if (!c && m === 'GET') return json(res, 200, { lead: leadBrief(lead) });

      // Всё для переписки: тексты, ответы на возражения
      if (c === 'kit' && m === 'GET') {
        const po = await loadProgObjections();
        let objs = objections(lead, s);
        if (typeof po.objectionText === 'function' && Array.isArray(po.OBJECTIONS)) {
          // ответы программы (как во вкладке «Сообщение»), плюс свои, которых там нет
          const mine = po.OBJECTIONS.map((o) => ({ id: o.id, q: o.label, a: po.objectionText(o.id, d, s, link) })).filter((o) => o.a);
          objs = [...mine, ...objs.filter((o) => !PROG_MAP[o.id] && !['examples', 'what'].includes(o.id))];
        }
        const messages = {};
        for (const v of variantsFor(s)) messages[v.id] = templateMessage(d, s, v.id, link);
        // для расширения старой версии (кнопки «Тепло/Коротко/Деловой»)
        Object.assign(messages, { warm: messages.demo, short: messages.problem, direct: messages.auto });
        if ((lead.touches || []).length) messages.followup = hotMessage(d, s) || followupMessage(d, s, link);
        const lv = lead.lastVariant ? normVariant(lead.lastVariant) : '';
        const prefer = (lead.touches || []).length ? 'followup' : lv && messages[lv] ? lv : 'demo';
        return json(res, 200, { lead: leadBrief(lead), messages, prefer, objections: objs, hasAi: hasAi(s) });
      }
      if (c === 'ai' && m === 'POST') {
        const variant = normVariant(body.variant === 'followup' ? '' : body.variant);
        const out = await writeMessage(d, s, variant, link);
        return json(res, 200, out);
      }
      if (c === 'touch' && m === 'POST') {
        const touches = [...(lead.touches || [])];
        touches.push({ at: Date.now(), kind: touches.length ? 'follow' : 'first', variant: String(body.variant || '').slice(0, 20), via: String(body.via || '').slice(0, 20) });
        const patch = { touches };
        if (['new', 'work', 'demo'].includes(lead.status)) Object.assign(patch, { status: 'sent', statusAt: Date.now() });
        if (touches.length === 1) patch.sentVariant = body.variant === 'followup' ? '' : touches[0].variant;
        if (body.variant) patch.lastVariant = String(body.variant).slice(0, 20);
        return json(res, 200, { lead: leadBrief(store.patchLead(lead.id, patch)) });
      }
      if (c === 'untouch' && m === 'POST') return json(res, 200, { lead: leadBrief(store.patchLead(lead.id, { touches: (lead.touches || []).slice(0, -1) })) });
      if (c === 'status' && m === 'POST') {
        if (!STATUS_NAME[body.status]) return json(res, 400, { error: 'Нет такого статуса' });
        const patch = { status: body.status, statusAt: Date.now() };
        if (body.status === 'sent' && !lead.touches?.length) {
          patch.sentVariant = lead.lastVariant === 'followup' ? '' : lead.lastVariant || '';
          patch.touches = [{ at: Date.now(), kind: 'first', variant: patch.sentVariant }];
        }
        return json(res, 200, { lead: leadBrief(lead.status === body.status ? lead : store.patchLead(lead.id, patch)) });
      }
      if (c === 'note' && m === 'POST') {
        const text = String(body.text || '').trim().slice(0, 2000);
        if (!text) return json(res, 400, { error: 'Пустая заметка' });
        const stamp = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        const notes = `${lead.notes ? lead.notes.trimEnd() + '\n' : ''}${stamp}: ${text}`;
        return json(res, 200, { lead: leadBrief(store.patchLead(lead.id, { notes })) });
      }
      if (c === 'block' && m === 'POST') {
        store.blockLead(lead, String(body.reason || 'из расширения').slice(0, 200));
        const patch = { blocked: true };
        if (['new', 'work', 'demo'].includes(lead.status)) Object.assign(patch, { status: 'rejected', statusAt: Date.now() });
        return json(res, 200, { lead: leadBrief(store.patchLead(lead.id, patch)) });
      }
      if (c === 'enrich' && m === 'POST') {
        queueEnrich([lead.id], enrichLead);
        return json(res, 200, { queued: true });
      }
    }

    return json(res, 404, { error: 'Нет такого метода расширения' });
  };
}
