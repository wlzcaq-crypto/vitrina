import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildConfig } from '../lib/sitegen/content.js';
import { renderSite } from '../lib/sitegen/render.js';

const lead = { id: 'm', name: 'Бритва', kind: 'barber', city: 'Казань', address: 'ул. Баумана, 24', point: { lat: 55.7887, lon: 49.1221 } };

test('карта демо: основная плитка OpenStreetMap, запасная 2ГИС, под ними схема', () => {
  const html = renderSite(buildConfig(lead, {}));
  const img = /<img src="https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png"[^>]*>/.exec(html)?.[0] || '';
  assert.match(img, /referrerpolicy="strict-origin-when-cross-origin"/);
  assert.match(img, /data-alt="https:\/\/tile\d\.maps\.2gis\.com\//);
  assert.match(html, /class="map-bg"/);
  assert.match(html, /openstreetmap\.org\/copyright/);
});

test('ни одна карта не берёт плитки CARTO: без ключа там надпись вместо карты', () => {
  const map = fs.readFileSync(new URL('../public/js/map.js', import.meta.url), 'utf8');
  assert.doesNotMatch(map + renderSite(buildConfig(lead, {})), /cartocdn/);
});
