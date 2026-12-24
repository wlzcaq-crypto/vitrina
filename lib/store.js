// Простое JSON-хранилище: один файл data/db.json, запись атомарная и с задержкой.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// VITRINA_DATA_DIR позволяет запустить копию с отдельной базой (тесты, второй профиль)
// Рядом с Vitrina.exe, когда программа собрана в exe (см. lib/paths.js)
import { DATA_DIR, IS_PACKAGED } from './paths.js';
import os from 'node:os';
import { createBackups, isBackup, readChats, writeChats } from './backup.js';
import { mergeBack } from './backup-merge.js';
import { fillBooking } from './analyze.js';
import { slugify } from './publish.js';
export { DATA_DIR };
export const SITES_DIR = path.join(DATA_DIR, 'sites');
const FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(SITES_DIR, { recursive: true });

export const DEFAULT_SETTINGS = {
  provider: 'yandex', // yandex | 2gis-web | 2gis | demo
  browser: 'auto', // auto | edge | chrome: каким браузером ходить на карты
  dgisKey: '',
  dgisTier: 'demo', // demo: 10 на страницу, 5 страниц; full: 50 на страницу
  deepseekKey: '',
  // нейросеть: deepseek | openai | anthropic | gemini | custom; у каждой свой ключ и своя модель
  aiProvider: 'deepseek',
  aiModels: {},
  aiUrl: '', // адрес своего провайдера
  aiFormat: 'openai', // openai | anthropic: в каком формате говорит свой провайдер
  openaiKey: '',
  anthropicKey: '',
  geminiKey: '',
  customAiKey: '',
  brandOk: false, // «У меня есть право использовать логотип и фото заведения»: без галочки со своего сайта ничего не берём
  vercelToken: '',
  ghToken: '', // только у автора: токен GitHub, которым сборщик раздаёт обновления по ключу (lib/hubkeys.js)
  // Telegram-бот для уведомлений и сборщик заявок в вашем Vercel
  tgToken: '',
  // пульт в Telegram (lib/tgbot.js): чей это бот, уведомления, настройки поиска из бота
  tgBot: true,
  // бот живёт в сборщике на Vercel и отвечает, даже когда компьютер выключен (нужен сборщик с базой)
  tgVercel: true,
  tgOwner: '',
  tgOwnerName: '',
  tgKeys: 0, // какой набор нижних кнопок уже показан в чате
  tgPair: '',
  tgBotName: '',
  tgApi: '', // свой адрес Telegram API, если api.telegram.org не открывается
  tgNotify: null,
  tgDigestHour: 9,
  tgDigestAt: '',
  tgUpdateSeen: '',
  updating: null, // начатая установка обновления (lib/update-hold.js, lib/bot-update.js)
  tgProfileFor: '',
  tgSearch: null,
  hubUrl: '',
  hubSecret: '',
  hubCursor: 0,
  hubState: null,
  hubVersion: 0,
  hubDeployedAt: 0,
  // бот на Vercel сам делает демо и пишет ответы: ключ нейросети и токен лежат в переменных вашего Vercel (lib/hub.js)
  cloudKeys: true,
  hubKeysHash: '', // отпечаток выложенных ключей: по нему видно, что их пора обновить
  autostart: null, // запускать вместе с Windows (lib/autostart.js); null: ещё не решали, включится само
  senderName: '',
  senderContact: '',
  priceFrom: 4990,
  priceSupport: 490,
  showRibbon: true,
  // кнопки «Хочу такой сайт» и «Что ещё можно добавить» на опубликованных демо (lib/want.js)
  wantButton: true,
  demoTour: true, // демо само проводит владельца по себе (lib/tour.js)
  // подходы к первому сообщению: ссылка сразу или после ответа; своя работа для подхода «Опыт»
  linkFirst: false,
  // короткие сообщения и ответы: одна-две фразы вместо трёх-четырёх
  shortMsg: false,
  msgTone: '', // '' | business | friendly: тон сообщений от нейросети
  // опубликованные демо удалённых карточек, которые ещё надо снять с Vercel (ведёт сервер)
  vercelTrash: [],
  caseWork: '',
  caseUrl: '',
  defaultCity: 'Москва',
  minRating: 4.2,
  minReviews: 10,
  // повторные касания: через сколько дней напомнить и сколько раз максимум
  followupDays: 3,
  followupMax: 2,
  salesGoal: 0, // сколько продаж хотим в месяц (public/js/sales-goal.js), 0: не задано
  // демо сразу публикуется на Vercel при сохранении, если есть токен
  autoPublish: true,
  // сколько демо собирать одновременно (lib/bulk-demo.js), 0: по мощности компьютера
  demoParallel: 0,
  // снимать с Vercel демо, если клиент молчит или отказал: через сколько дней (lib/demo-expire.js)
  demoExpire: true,
  demoExpireDays: 3,
  // реквизиты для счёта и договора
  bizName: '',
  bizInn: '',
  bizStatus: 'Самозанятый',
  bizBank: '', // свободный текст об оплате
  pay: null, // счёт в банке и переводы по телефону или карте (public/js/pay.js)
  bizCity: '',
  prepayPercent: 50,
  devDays: 7,
  // статус в Discord «Играет в Storefront Tycoon» (lib/discord.js): ID приложения из Discord Developer Portal
  discordRpc: true,
  discordAppId: '',
  discordStats: true,
  // режим «для TikTok» в статистике: кнопка видна, если включено; tiktokStats хранит только введённое (сумма, цена, доли, ниши), расчёт в public/js/video-math.js
  tiktokMode: false,
  tiktokStats: null,
  // мессенджеры по номеру и автоотправка (lib/outreach.js): вход, лимиты, паузы, счётчики за день; ведёт сервер
  outreach: null,
  // прайс для карточки-картинки и PDF (lib/pricelist.js); null = примерные рыночные цены
  pricelist: null,
  // наблюдение за картами: новые заведения и свежие жалобы (lib/scout.js); ведёт сервер через /api/scout
  scout: null,
  // согласие с условиями пользования: { edition, app, at }; ставит только /api/terms/accept
  terms: null,
};

// ───────── копии базы (lib/backup.js) ─────────
// Вторая папка вне программы только у установленной Витрины: запуск из исходников и проверки туда не пишут
const outerDir = process.env.VITRINA_COPY_DIR || (IS_PACKAGED && !process.env.VITRINA_DATA_DIR ? path.join(os.homedir(), 'Витрина, копии базы') : '');
const backups = createBackups({ inner: path.join(DATA_DIR, 'backups'), outer: outerDir });

const CHATS = path.join(DATA_DIR, 'chats');
const shape = (raw) => ({ leads: raw.leads || {}, settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) }, searches: raw.searches || [], blacklist: raw.blacklist || [], docSeq: raw.docSeq || 0 });
let db = shape({});
/** База не прочиталась, открыли копию: { at, copyAt, broken }. Окно покажет это один раз (public/js/backups.js) */
export let recovered = null;
try {
  const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (!isBackup(raw)) throw new Error('Неверный формат базы');
  db = shape(raw);
} catch (error) {
  if (error.code !== 'ENOENT') {
    // не прочиталась с диска (занята, нет прав): файл цел, подменять его копией нельзя
    const copy = error.code ? null : backups.latest();
    if (!copy) throw new Error('Не удалось прочитать базу. Исходный файл оставлен без изменений.', { cause: error });
    const broken = `db-broken-${Date.now()}.json`;
    fs.copyFileSync(FILE, path.join(DATA_DIR, broken));
    db = shape(copy.data);
    db.settings.terms = null; // старая копия не должна восстановить отозванное согласие
    writeChats(CHATS, copy.data.chatFiles);
    db.settings.updating = null; // рассылку, начатую до поломки, сами не продолжаем
    recovered = { at: Date.now(), copyAt: copy.data.at, broken };
    console.error(`База не прочиталась (${error.message}). Открыта копия ${copy.name}, испорченный файл сохранён: ${broken}`);
    save();
  }
}

// Карточки 2ГИС до 0.5.6 сохранялись без отметки о записи, хотя ссылка DIKIDI или YCLIENTS в них есть
for (const l of Object.values(db.leads)) fillBooking(l);

var timer = null; // var: save() нужен уже при чтении базы
function flush() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 300);
}
process.on('exit', () => {
  try {
    flush();
  } catch {}
});

export const settings = () => db.settings;
export function updateSettings(patch) {
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in patch) db.settings[k] = patch[k];
  save();
  return db.settings;
}

export const allLeads = () => Object.values(db.leads);
export const getLead = (id) => db.leads[id];

export function addLead(draft) {
  const now = Date.now();
  const lead = {
    id: randomUUID().slice(0, 8),
    status: 'new',
    notes: '',
    createdAt: now,
    updatedAt: now,
    ...draft,
  };
  fillBooking(lead);
  db.leads[lead.id] = lead;
  markBlocked([lead]);
  save();
  return lead;
}

export function patchLead(id, patch) {
  const lead = db.leads[id];
  if (!lead) return null;
  Object.assign(lead, patch, { updatedAt: Date.now() });
  fillBooking(lead);
  if ('contacts' in patch) {
    // нашёлся новый контакт: запомним его в чёрном списке или узнаем по нему того, кто там уже есть
    const own = lead.blocked && db.blacklist.find((b) => b.leadId === id);
    if (own) { own.keys = [...new Set([...own.keys, ...blockKeys(lead)])]; markBlocked(); }
    else markBlocked([lead]);
  }
  save();
  return lead;
}

/** Служебная пометка на демо: карточка не считается изменённой и не прыгает вверх списков. */
export function markDemo(id, patch) {
  const lead = db.leads[id];
  if (!lead?.demo) return null;
  Object.assign(lead.demo, patch);
  save();
  return lead;
}

export function removeLead(id) {
  const lead = db.leads[id];
  delete db.leads[id];
  save();
  return lead || null;
}

// Удаляет сразу много лидов, возвращает удалённые (чтобы убрать их демо-сайты)
export function removeMany(ids) {
  const out = [];
  for (const id of new Set(ids || [])) {
    const lead = db.leads[id];
    if (!lead) continue;
    delete db.leads[id];
    out.push(lead);
  }
  if (out.length) save();
  return out;
}

// Ключ для поиска дублей: тот же объект из того же источника или то же имя по тому же адресу
// Название без кавычек, «салон», ООО и т.п.: «Colorteka, салон красоты» и «COLORTEKA» совпадут.
export const normName = (s) =>
  String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"'`.,()|/\\-]/g, ' ')
    .replace(/(^|\s)(ооо|ип|салон красоты|салон|студия|барбершоп|кафе|ресторан|центр)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
// Ключ названия для поиска сетей: без пробелов и в латинице, чтобы «Догма» = «Dogma», «ТвойБарбер» = «Твой Барбер»
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export const nameKey = (s) =>
  normName(s).replace(/[а-яё]/g, (c) => TR[c] ?? c).replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f').replace(/kh/g, 'h').replace(/ck/g, 'k').replace(/x/g, 'ks').replace(/[yj]/g, 'i').replace(/w/g, 'v').replace(/[cq]/g, 'k').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');
const metersBetween = (a, b) => {
  const dy = (a.lat - b.lat) * 111000;
  const dx = (a.lon - b.lon) * 111000 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
};
const phones10 = (l) => new Set((l?.contacts?.phones || []).map((p) => String(p).replace(/\D/g, '').slice(-10)).filter((p) => p.length === 10));
// У записей без адреса используем совпадающий канал, либо имя и город
// для двух одинаковых ручных строк без каких-либо контактов.
function contactKeys(lead) {
  const c = lead.contacts || {};
  return ['telegram', 'whatsapp', 'vk', 'max', 'email', 'website'].filter((k) => c[k])
    .map((k) => k + ':' + low(c[k]).replace(/^@/, '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
}
function localKey(l) {
  if (!['manual','import'].includes(l.source) || l.address || phones10(l).size || contactKeys(l).length) return '';
  return 'local:' + low(l.name) + '|' + low(l.city);
}

export function findDuplicate(draft) {
  const dn = normName(draft.name);
  const dp = phones10(draft);
  const keys = new Set(contactKeys(draft)), local = localKey(draft);
  for (const l of Object.values(db.leads)) {
    if (draft.extId && l.extId === draft.extId && l.source === draft.source) return l;
    const sameCity = !draft.city || !l.city || low(l.city) === low(draft.city);
    if (sameCity && l.address && low(l.address) === low(draft.address) && low(l.name) === low(draft.name)) return l;
    if (local && local === localKey(l)) return l;
    if (sameCity && (!l.address || !draft.address) && dn && normName(l.name) === dn && keys.size && contactKeys(l).some(k => keys.has(k))) return l;
    // то же заведение из другого источника (Яндекс и 2ГИС): похожее имя и точки ближе 120 м, или общий телефон рядом
    if (l.point && draft.point) {
      const m = metersBetween(l.point, draft.point);
      if (m > 400) continue;
      const ln = normName(l.name);
      if (ln && dn && (ln === dn || (Math.min(ln.length, dn.length) >= 4 && (ln.includes(dn) || dn.includes(ln)))) && m < 120) return l;
      if (dp.size && [...phones10(l)].some((p) => dp.has(p)) && m < 400) return l;
    } else if (dp.size && normName(l.name) === dn && [...phones10(l)].some((p) => dp.has(p))) return l;
  }
  return null;
}

export const searches = () => db.searches;
export function logSearch(entry) {
  db.searches.unshift({ ...entry, at: Date.now() });
  db.searches = db.searches.slice(0, 30);
  save();
}

// ───────── чёрный список ─────────
// Заведения, которым больше не пишем ни в одном мессенджере: в выдаче поиска они тоже не появляются.
// Совпадение по id источника, по названию с адресом, по телефону или любому другому контакту.
const low = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const digits = (p) => String(p || '').replace(/\D/g, '').replace(/^8(\d{10})$/, '7$1').slice(-10);

export const blacklist = () => db.blacklist;

// Один и тот же контакт записывают по-разному (@имя и t.me/имя, номер в телефоне и в WhatsApp): приводим к одному виду.
// Через это же при загрузке базы проходят ключи старых записей.
function canonKey(k) {
  const m = /^(telegram|whatsapp|max|vk):(.*)$/.exec(k);
  if (!m) return k;
  const v = m[2].replace(/^(https?:\/\/)?(www\.|m\.)?(t\.me|telegram\.me|wa\.me|vk\.com|vk\.ru)\//, '').replace(/[?#].*$/, '').replace(/^@/, '').replace(/\/$/, '');
  if (m[1] !== 'vk' && /^\+?[\d\s()-]+$/.test(v)) { const d = digits(v); if (d.length === 10) return 'tel:' + d; }
  return m[1] + ':' + v;
}
function blockKeys(l) {
  const phones = (l.contacts?.phones || []).map(digits).filter((x) => x.length === 10);
  const local = localKey(l);
  return new Set([
    ...(l.extId ? [`${l.source}:${l.extId}`] : []),
    ...contactKeys(l).map(canonKey),
    ...(local ? [local] : []),
    ...(l.address ? [`addr:${low(l.city)}|${low(l.name)}|${low(l.address)}`] : []),
    ...phones.map((p) => 'tel:' + p),
  ]);
}
function matches(entry, keys, l) {
  const oldAddress = l.address ? `${low(l.name)}|${low(l.address)}` : '';
  return entry.keys.some((k) => keys.has(k) ||
    (oldAddress && k === oldAddress && (!entry.city || !l.city || low(entry.city) === low(l.city))));
}

/**
 * Отметка lead.blocked: её смотрят рассылка, напоминания, «Сегодня» и бот. Ставится всем карточкам, которые совпали
 * со списком, даже если заведение нашлось заново под другим именем или номер у него появился позже.
 */
function markBlocked(leads = Object.values(db.leads)) {
  if (!db.blacklist.length) return;
  const all = new Set(db.blacklist.flatMap((b) => b.keys));
  const old = db.blacklist.filter((b) => b.keys.some((k) => !k.includes(':'))); // самые старые записи: «название|адрес» без города
  for (const l of leads) {
    if (l.blocked || l.source === 'demo') continue;
    const keys = blockKeys(l);
    if ([...keys].some((k) => all.has(k)) || old.some((b) => matches(b, keys, l))) l.blocked = true;
  }
}
function loadBlacklist() {
  for (const b of db.blacklist) b.keys = [...new Set((b.keys || []).map(canonKey))];
  markBlocked();
}

export function blockMany(ids, reason = '') {
  let n = 0;
  for (const id of ids) if (blockLead(db.leads[id], reason, { mark: false })) n++;
  markBlocked();
  return n;
}
/** auto: занесла программа (грубый отказ, lib/rude.js), а не человек */
export function blockLead(lead, reason = '', { auto = false, mark = true } = {}) {
  if (!lead) return null;
  const keys = blockKeys(lead);
  const addr = [...keys].find((k) => k.startsWith('addr:'));
  const was = db.blacklist.find((b) => b.leadId === lead.id || (addr && b.keys.includes(addr)));
  const entry = was || { id: randomUUID().slice(0, 8), leadId: lead.id, at: Date.now(), keys: [], ...(auto ? { auto: true } : {}) };
  Object.assign(entry, { name: lead.name, city: lead.city || '', address: lead.address || '', reason: reason || entry.reason || '', status: lead.status });
  entry.keys = [...new Set([...entry.keys, ...keys])];
  if (!was) db.blacklist.unshift(entry);
  if (db.leads[lead.id]) db.leads[lead.id].blocked = true;
  if (mark) markBlocked();
  save();
  return entry;
}

/** Снять запрет: по записи списка. Отметка уходит и с остальных карточек того же заведения. */
export function unblock(id) {
  const entry = db.blacklist.find((b) => b.id === id);
  if (!entry) return 0;
  db.blacklist = db.blacklist.filter((b) => b !== entry);
  for (const l of Object.values(db.leads)) if (l.blocked && (l.id === entry.leadId || matches(entry, blockKeys(l), l)) && !isBlocked(l)) l.blocked = false;
  save();
  return 1;
}
/** То же по карточке: убирает все записи, из-за которых ей нельзя писать */
export function unblockLead(id) {
  const lead = db.leads[id];
  if (!lead) return null;
  for (let b; (b = db.blacklist.find((x) => x.leadId === id) || isBlocked(lead)); ) unblock(b.id);
  return patchLead(id, { blocked: false });
}

/** Найденное на картах заведение в чёрном списке? Возвращает запись или null. */
export function isBlocked(draft) {
  if (!db.blacklist.length) return null;
  const keys = blockKeys(draft);
  return db.blacklist.find((b) => matches(b, keys, draft)) || null;
}
loadBlacklist();

/** Номер для счёта и договора: растёт на 1 при каждом новом документе */
export const docSeq = () => db.docSeq || 0;
/** Номера, которые без компьютера выдал бот: следующий документ не должен их повторить. */
export function raiseDocSeq(n) {
  if (Number(n) > docSeq()) { db.docSeq = Number(n); save(); }
}
export function nextDocNo() {
  db.docSeq = (db.docSeq || 0) + 1;
  save();
  return db.docSeq;
}

// ───────── резервные копии ─────────
// Раз в день сами (14 последних), плюс вручную, из бота и перед возвратом (10 последних).
export const BACKUP_DIR = backups.inner;
const SECRET_KEYS = ['dgisKey', 'deepseekKey', 'openaiKey', 'anthropicKey', 'geminiKey', 'customAiKey', 'vercelToken', 'tgToken', 'hubSecret', 'ghToken'];
// ключ и то, что нельзя менять отдельно от него
const TIED = [['hubSecret', 'hubUrl', 'hubVersion', 'hubState', 'hubCursor'], ['tgToken', 'tgOwner', 'tgOwnerName', 'tgApi'], ['customAiKey', 'aiUrl', 'aiFormat']];

export function snapshot({ withKeys = true } = {}) {
  const settings = { ...db.settings };
  if (!withKeys) for (const k of SECRET_KEYS) settings[k] = '';
  return { app: 'vitrina', version: 1, at: Date.now(), withKeys, ...db, settings, chatFiles: readChats(CHATS) };
}

/** Записать базу сразу, не дожидаясь паузы. */
export function flushNow() {
  clearTimeout(timer);
  try { flush(); } catch {}
}

export const backupNow = (tag = '') => backups.write(snapshot, tag);
export const listBackups = () => backups.list();
export const readBackup = (name) => backups.read(name);
export const backupInfo = () => ({ dir: backups.inner, outer: backups.outer, ...backups.last, recovered });
export const autoBackup = () => backups.daily(snapshot, Object.keys(db.leads).length);

// Программу только поставили: ни карточек, ни имени, ни ключей. Тогда из копии берём и настройки
const isFresh = () => !Object.keys(db.leads).length && !db.settings.senderName && !SECRET_KEYS.some((k) => db.settings[k]);

/** Что даст возврат из копии name: счёт без изменений в базе. */
export function previewBack(name) {
  const copy = readBackup(name), undo = /-before-restore/.test(name);
  return { at: copy.at, undo, fresh: isFresh(), total: Object.keys(copy.leads).length, ...merged(copy, { undo }).count };
}
function merged(copy, opts) {
  // карточка подходит под запись, но не под запретом: запрет с неё сняли после копии
  const open = new Set(Object.values(db.leads).filter((l) => !l.blocked && l.source !== 'demo').flatMap((l) => [...blockKeys(l)]));
  const freed = (b) => (b.keys || []).some((k) => open.has(canonKey(k)));
  return mergeBack(db, copy, { ...opts, trash: db.settings.vercelTrash || [], findDup: findDuplicate, freed });
}

/** Вернуть карточки и переписку из копии на диске (правила: lib/backup-merge.js). */
export function bringBack(name, { full = false } = {}) {
  const raw = readBackup(name), copy = { ...raw, leads: safeLeads(raw.leads) }, undo = /-before-restore/.test(name);
  if (isFresh()) return { ...restore(copy), returned: Object.keys(copy.leads), count: { returned: Object.keys(copy.leads).length }, dropped: [] };
  const r = merged(copy, { full, undo });
  backupNow('before-restore');
  writeChats(CHATS, copy.chatFiles);
  Object.assign(db, { leads: r.leads, blacklist: r.blacklist, docSeq: r.docSeq });
  loadBlacklist();
  flushNow();
  try { backupNow('restored'); } catch {} // иначе самой свежей осталась бы копия с базой до возврата
  return { leads: Object.keys(db.leads).length, returned: r.returned, count: r.count, dropped: r.dropped };
}

// Файл копии может быть чужим или исправленным руками: имена карточек и папок сайтов уходят в пути на диске
const SAFE_NAME = /^[\w-][\w.-]*$/;
function safeLeads(leads) {
  const out = {};
  for (const [id, l] of Object.entries(leads || {})) {
    if (!SAFE_NAME.test(id) || !l || typeof l !== 'object') continue;
    out[id] = { ...l, id };
    if (l.demo?.slug && !SAFE_NAME.test(l.demo.slug)) out[id].demo = { ...l.demo, slug: slugify(l.name, id) };
  }
  return out;
}

/** Заменить базу целиком файлом (переезд на другой компьютер). Текущая сначала сохраняется. Ключи из файла берутся, только если они там есть. */
export function restore(obj) {
  if (!isBackup(obj)) throw new Error('Это не резервная копия Витрины');
  if (Object.keys(db.leads).length) backupNow('before-restore');
  const was = db.settings, keys = Object.fromEntries(SECRET_KEYS.map((k) => [k, was[k]]));
  db = shape({ ...obj, leads: safeLeads(obj.leads) });
  // Согласие и выбор передачи сведений относятся только к этой установке.
  db.settings.terms = was.terms || null;
  // ключа в файле нет, остаётся прежний: значит и адрес, куда он уходит, и хозяин бота остаются прежними
  for (const [secret, ...tied] of TIED) if (!db.settings[secret] && keys[secret]) for (const k of tied) db.settings[k] = was[k];
  writeChats(CHATS, obj.chatFiles);
  for (const k of SECRET_KEYS) if (!db.settings[k]) db.settings[k] = keys[k] || '';
  loadBlacklist();
  flushNow();
  return { leads: Object.keys(db.leads).length };
}
