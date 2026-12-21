// Заказ после «да»: чистка полей сделки и папка с файлами для клиента.
import fs from 'node:fs';
import path from 'node:path';
import { defaultItems, STEP_KEYS } from '../public/js/order-math.js';

const cut = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const time = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 8.64e15 ? Math.round(n) : 0; };

function cleanUrl(v) {
  let url = cut(v, 300);
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { return url ? new URL(url).href : ''; } catch { return ''; }
}

/** Данные заказчика для договора и счёта. Имена полей общие с договором. */
export function cleanClient(c) {
  if (!c || typeof c !== 'object') return null;
  const out = {};
  for (const [k, n] of [['name', 200], ['inn', 20], ['ogrn', 20], ['person', 200], ['basis', 200], ['address', 300], ['email', 120], ['phone', 60]]) out[k] = cut(c[k], n);
  return Object.values(out).some(Boolean) ? out : null;
}

export function cleanOrder(o) {
  if (!o || typeof o !== 'object' || !time(o.startedAt)) return null;
  const seen = new Set();
  const items = (Array.isArray(o.items) ? o.items : [])
    .map((x) => ({ id: cut(x?.id, 24).replace(/[^\w-]/g, ''), label: cut(x?.label, 200), state: ['got', 'skip'].includes(x?.state) ? x.state : '', at: time(x?.at) }))
    .filter((x) => x.id && x.label && !seen.has(x.id) && seen.add(x.id))
    .slice(0, 40);
  const out = { startedAt: time(o.startedAt), items, site: cleanUrl(o.site) };
  for (const k of STEP_KEYS) out[k] = time(o[k]);
  return out;
}

export function cleanCare(c) {
  if (!c || typeof c !== 'object') return null;
  return { on: !!c.on, from: time(c.from), since: time(c.since), url: cleanUrl(c.url) };
}

export function newOrder(lead, client) {
  const now = Date.now();
  // имя и ИНН уже вписали в карточку: просить их у клиента не нужно
  const items = defaultItems(lead).map((x) => (x.id === 'client' && client?.name && client?.inn ? { ...x, state: 'got', at: now } : x));
  return { startedAt: now, items };
}

/** Папка заказа: файлы с понятными именами, чтобы перетащить их в чат с клиентом. */
export function orderDir(root, lead) {
  const id = String(lead.id).replace(/[^\w-]/g, '');
  const name = String(lead.name || 'Клиент').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'Клиент';
  fs.mkdirSync(root, { recursive: true });
  // заведение могли переименовать: ищем прежнюю папку по id
  const was = fs.readdirSync(root).find((x) => x.endsWith(` (${id})`));
  const dir = path.join(root, was || `${name} (${id})`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
export function removeOrderDir(root, leadId) {
  const id = String(leadId).replace(/[^\w-]/g, '');
  if (!id || !fs.existsSync(root)) return;
  for (const x of fs.readdirSync(root)) if (x.endsWith(` (${id})`)) fs.rmSync(path.join(root, x), { recursive: true, force: true });
}
