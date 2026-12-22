// Карта лидов: все найденные заведения на карте города, цвет и размер по потенциалу.
// Leaflet лежит в public/vendor/leaflet и грузится только при первом открытии карты.
// Подложка OpenStreetMap, в тёмный графит её перекрашивает фильтр .leaflet-tile-pane в features.css.
// CARTO с 2026 требует ключ и вместо карты отдаёт плитки «API KEY REQUIRED». Без интернета видны только точки.
import { esc } from './util.js';
import { state } from './state.js';

let loading = null;
export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/vendor/leaflet/leaflet.css';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = '/vendor/leaflet/leaflet.js';
    js.onload = () => resolve(window.L);
    js.onerror = () => {
      loading = null;
      reject(new Error('Карта не загрузилась'));
    };
    document.head.append(js);
  });
  return loading;
}

// потенциал → цвет: от приглушённого серого к янтарному акценту, сильные лиды заметнее
function color(p) {
  if (p >= 80) return '#e8a33d';
  if (p >= 65) return '#b98a45';
  if (p >= 50) return '#85858b';
  return '#5b5b60';
}
const radius = (p) => 5 + Math.round((Math.max(0, p - 30) / 70) * 7);

// Track only tiles intersecting this viewport, not Leaflet's offscreen buffer.
function watchBasemap(host, map, tiles) {
  const hint = document.createElement('div');
  hint.className = 'map-offline-hint';
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-live', 'polite');
  hint.setAttribute('aria-atomic', 'true');
  host.append(hint);

  const states = new Map();
  let frame = 0;
  const refresh = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!host.isConnected) return;
      const view = host.getBoundingClientRect();
      let loaded = false, failed = false, pending = false;
      for (const [tile, state] of states) {
        if (!host.contains(tile)) continue;
        const box = tile.getBoundingClientRect();
        if (box.right <= view.left || box.left >= view.right || box.bottom <= view.top || box.top >= view.bottom) continue;
        if (state === 'loaded') loaded = true;
        else if (state === 'failed') failed = true;
        else pending = true;
      }
      const text = loaded || !failed ? ''
        : pending ? hint.textContent : 'Подложка карты недоступна. Точки заведений по-прежнему видны.';
      if (hint.textContent !== text) hint.textContent = text;
    });
  };
  const set = state => ({ tile }) => { states.set(tile, state); refresh(); };
  tiles.on('tileloadstart', set('pending'));
  tiles.on('tileload', set('loaded'));
  tiles.on('tileerror', set('failed'));
  tiles.on('tileunload', ({ tile }) => { states.delete(tile); refresh(); });
  map.on('moveend zoomend resize', refresh);
}

/** Пустая карта с подложкой: для точек заведений и для рейда (raid.js) */
export function baseMap(L, host) {
  host.innerHTML = '';
  const map = L.map(host, { zoomControl: true, attributionControl: true, preferCanvas: true, worldCopyJump: true }).setView([55.75, 37.62], 10);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    // OpenStreetMap просит Referer, а у страниц Витрины политика same-origin
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  });
  watchBasemap(host, map, tiles);
  tiles.addTo(map);
  // карта появляется в контейнере, который только что получил размер
  setTimeout(() => map.invalidateSize(), 60);
  return map;
}

const views = new WeakMap(); // контейнер -> { map, layer, sig }

/** Нарисовать лиды на карте внутри host. onOpen(id) открывает карточку. */
export async function renderMap(host, leads, { onOpen } = {}) {
  const L = await loadLeaflet();
  if (!host?.isConnected) return { shown: 0, without: 0 };
  let v = views.get(host);
  if (!v) {
    const map = baseMap(L, host);
    v = { map, layer: L.layerGroup().addTo(map), sig: '' };
    views.set(host, v);
  }
  const pts = leads.filter((l) => l.point && Number.isFinite(l.point.lat) && Number.isFinite(l.point.lon));
  v.layer.clearLayers();
  // слабые снизу, сильные сверху
  for (const l of pts.slice().sort((a, b) => a.potential - b.potential)) {
    const m = L.circleMarker([l.point.lat, l.point.lon], {
      radius: radius(l.potential),
      color: '#141415',
      weight: 2,
      fillColor: color(l.potential),
      fillOpacity: l.status === 'new' ? 0.92 : 0.55,
    });
    const st = state.statuses.find((s) => s.id === l.status)?.name || '';
    m.bindTooltip(`<b>${esc(l.name)}</b><span>${esc(state.kinds[l.kind] || '')} · потенциал ${l.potential}${st && l.status !== 'new' ? ` · ${esc(st)}` : ''}</span>`, { direction: 'top', offset: [0, -6], className: 'map-tt' });
    m.on('click', () => onOpen?.(l.id));
    m.addTo(v.layer);
  }
  // подгоняем вид под точки, когда набор заметно поменялся (фильтр, новый город)
  const sig = pts.map((l) => l.id).sort().join(',');
  if (pts.length && sig !== v.sig) {
    const b = L.latLngBounds(pts.map((l) => [l.point.lat, l.point.lon]));
    v.map.fitBounds(b.pad(0.12), { maxZoom: 14, animate: !!v.sig });
  }
  v.sig = sig;
  return { shown: pts.length, without: leads.length - pts.length };
}
