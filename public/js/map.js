// Карта лидов: все найденные заведения на карте города, цвет и размер по потенциалу.
// Leaflet лежит в public/vendor/leaflet и грузится только при первом открытии карты.
// Подложка CARTO (тёмная, на данных OpenStreetMap), нужен интернет; без него видны только точки.
import { esc } from './util.js';
import { state } from './state.js';

let loading = null;
function loadLeaflet() {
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

const views = new WeakMap(); // контейнер -> { map, layer, fitted }

/** Нарисовать лиды на карте внутри host. onOpen(id) открывает карточку. */
export async function renderMap(host, leads, { onOpen } = {}) {
  const L = await loadLeaflet();
  if (!host?.isConnected) return { shown: 0, without: 0 };
  let v = views.get(host);
  if (!v) {
    host.innerHTML = '';
    const map = L.map(host, { zoomControl: true, attributionControl: true, preferCanvas: true, worldCopyJump: true }).setView([55.75, 37.62], 10);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap, &copy; CARTO',
    }).addTo(map);
    v = { map, layer: L.layerGroup().addTo(map), sig: '' };
    views.set(host, v);
    // карта появляется в контейнере, который только что получил размер
    setTimeout(() => map.invalidateSize(), 60);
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
