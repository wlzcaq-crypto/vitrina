// Конкуренты рядом: всё, что поиск видел на картах (в том числе заведения с сайтом,
// которые в базу не попадают), складываем в data/market.json. Потом для лида
// находим ближайшие заведения той же ниши, у которых сайт уже есть.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './paths.js';

const FILE = path.join(DATA_DIR, 'market.json');
const MAX = 20000;
let items = null;
let timer = null;

function load() {
  if (items) return items;
  try {
    items = new Map(Object.entries(JSON.parse(fs.readFileSync(FILE, 'utf8'))));
  } catch {
    items = new Map();
  }
  return items;
}
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      const tmp = FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(items)));
      fs.renameSync(tmp, FILE);
    } catch {}
  }, 1500);
  timer.unref?.();
}

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`.,!?()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const hostOf = (u) => {
  try {
    return new URL(/^https?:/i.test(u) ? u : 'http://' + u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
// сайт, который не сайт: соцсети, агрегаторы, конструкторы записи
const NOT_SITE = /(^|\.)(vk\.com|vk\.ru|instagram\.com|t\.me|wa\.me|ok\.ru|facebook\.com|yandex\.ru|2gis\.ru|dikidi\.\w+|yclients\.com|taplink\.\w+|linktr\.ee)$/i;

/** Запомнить заведение из выдачи карт. */
export function record(d) {
  const p = d?.point;
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !d.name) return;
  const m = load();
  const host = hostOf(d.contacts?.website || '');
  const key = d.extId || `${norm(d.name)}@${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  m.set(key, {
    n: String(d.name).slice(0, 80),
    k: d.kind || '',
    g: d.group || '',
    c: d.city || '',
    lat: +p.lat.toFixed(6),
    lon: +p.lon.toFixed(6),
    s: host && !NOT_SITE.test(host) ? host : '',
    r: Number(d.rating) || 0,
    rc: Number(d.reviews) || 0,
    ch: (d.branchCount || 1) >= 3 ? 1 : 0,
    at: Date.now(),
  });
  if (m.size > MAX) {
    const old = [...m.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, m.size - MAX);
    for (const [k] of old) m.delete(k);
  }
  save();
}

function meters(a, b) {
  const R = 6371e3, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/**
 * Ближайшие заведения той же ниши с сайтом. extra: лиды из базы (у них может быть сайт).
 * Возвращает до limit штук: { name, dist, site, rating }, сначала ближние.
 */
export function competitors(lead, { extra = [], limit = 3, radius = 1500, wide = 3000 } = {}) {
  const p = lead?.point;
  if (!p || !Number.isFinite(p.lat)) return [];
  const me = norm(lead.name);
  const pool = [...load().values()];
  for (const l of extra) {
    if (!l.point || l.id === lead.id) continue;
    const host = hostOf(l.contacts?.website || '');
    if (l.presence === 'site_ok' && host) pool.push({ n: l.name, k: l.kind, g: l.group, lat: l.point.lat, lon: l.point.lon, s: host, r: l.rating || 0, rc: l.reviews || 0, ch: (l.branchCount || 1) >= 3 ? 1 : 0 });
  }
  const same = (x) => (lead.kind && x.k ? x.k === lead.kind : !!lead.group && x.g === lead.group);
  const seen = new Set();
  const near = [];
  for (const x of pool) {
    if (!x.s || !same(x)) continue;
    const nn = norm(x.n);
    if (!nn || nn === me || me.includes(nn) || nn.includes(me) || seen.has(nn)) continue;
    const dist = meters(p, x);
    if (dist < 25 || dist > wide) continue;
    seen.add(nn);
    near.push({ name: x.n, dist: Math.round(dist), site: x.s, rating: x.r, reviews: x.rc, chain: !!x.ch });
  }
  near.sort((a, b) => a.dist - b.dist);
  const close = near.filter((x) => x.dist <= radius);
  return (close.length >= 2 ? close : near).slice(0, limit);
}

export function marketSize() {
  return load().size;
}
