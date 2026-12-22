// Редкие настройки: свёрнутый блок внизу раздела или карточки. Поиск по настройкам сам его раскрывает.
// Что раскрыл человек, помним, пока открыта программа: карточки перерисовываются, и блок не должен захлопываться.
import { esc, icon } from './util.js';

const byHand = new Set(), bySearch = new Set();
const isOpen = (key) => byHand.has(key) || bySearch.has(key);

/** hint: что внутри, парой слов. */
export const rareBlock = (key, hint, html) =>
  `<details class="set-rare" data-rare="${esc(key)}" ${isOpen(key) ? 'open' : ''}><summary>${icon('chevd', 16)}<b>Редко нужное</b><span>${esc(hint)}</span></summary><div class="set-rare-b">${html}</div></details>`;

/** Раскрыть на время поиска (found) или вернуть, как было у человека. */
export function rareFound(d, found) {
  const key = d.dataset.rare;
  if (found) bySearch.add(key);
  else bySearch.delete(key);
  d.open = isOpen(key);
}

// toggle не всплывает, поэтому ловим на пути вниз
document.addEventListener('toggle', (e) => {
  const key = e.target.dataset?.rare;
  if (!key || bySearch.has(key)) return;
  if (e.target.open) byHand.add(key);
  else byHand.delete(key);
}, true);
