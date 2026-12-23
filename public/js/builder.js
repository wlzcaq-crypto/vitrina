import { $, $$, esc, icon, api, toast, copyText, debounce } from './util.js';
import { state, upsert } from './state.js';
import { verifiedDemoUrl } from './public-demo-link.js';
import { renderSite, normalizeConfig } from '/lib/sitegen/render.js';
import { TEMPLATES, PRESETS, PALETTES, FONT_PAIRS, RADII, BUTTONS, SECTIONS, CALM, CALM_FONTS, MOODS, moodOf, isHex, autoDesign, palettesFor, templateFor, withTemplate, resolveTheme } from '/lib/sitegen/themes.js';
import { placeThumbs, PLACE_THUMB_NAMES } from '/lib/sitegen/place-theme.js';
import { sectionOrder } from '/lib/sitegen/defaults.js';
import { applyBrand, brandColor, logoMode } from '/lib/sitegen/logo.js';
import { cleanLogo, readLogo } from '/lib/sitegen/logo-pixels.js';
import { applyChanges, describeChange } from '/lib/sitegen/words.js';
import { openDrawer, invalidateMessage } from './drawer.js';

let B = null, resizeObs = null, openGeneration = 0;

// Схемы шаблонов для выбора: у каждого свой первый экран
// миниатюры в цветах самих шаблонов: композиция первого экрана в пять-шесть фигур
const TPL_SVG = (() => {
  const W = (bg, body) => `<svg width="64" height="44" viewBox="0 0 64 44" aria-hidden="true"><rect width="64" height="44" fill="${bg}"/>${body}</svg>`;
  const r = (x, y, w, h, f, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ''}/>`;
  const c = (x, y, q, f) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"/>`;
  const nail = (x, f) => `<path d="M${x} 40v-5a2.5 3 0 0 1 5 0v5z" fill="${f}"/>`;
  return {
    barber: W('#14223A', r(0, 0, 57, 24, '#4A5A76') + r(57, 0, 7, 24, '#F7F9F9') + '<path d="M57 6l7-5v5l-7 5zM57 18l7-5v5l-7 5z" fill="#CF3A29"/>' + r(5, 20, 50, 9, '#F3F0E7') + r(5, 34, 20, 2, '#A9B3C4') + r(5, 38, 12, 3, '#CF3A29')),
    nails: W('#F1DAD7', r(5, 8, 27, 7, '#4A0E1E') + r(5, 18, 18, 2, '#80485A') + r(5, 23, 11, 4, '#9B1B34', 1) + r(41, 5, 18, 22, '#80485A', 9) + nail(5, '#9B1B34') + nail(14, '#D8362B') + nail(23, '#F0705E') + nail(32, '#5B1F4B') + nail(41, '#1E2A52') + nail(50, '#3E5A40')),
    beauty: W('#DDD5DD', r(5, 5, 54, 8, '#2B1228') + r(21, 17, 24, 27, '#8F6A86') + r(49, 17, 10, 13, '#B79FB4') + r(5, 32, 12, 2, '#655064') + r(5, 37, 9, 3, '#6A2460')),
    cafe: W('#FFFFFF', r(12, 6, 40, 8, '#1D4A2B') + r(22, 17, 20, 2, '#55735D') + r(0, 24, 64, 20, '#DDE7DD') + [0, 1, 2, 3, 4, 5].map((i) => r(i * 12, 24, 6, 20, '#8FAE97')).join('') + r(0, 29, 64, 5, '#1D4A2B55') + r(0, 39, 64, 5, '#1D4A2B55') + r(18, 27, 28, 17, '#1D4A2B')),
    bakery: W('#F7DC94', r(5, 5, 50, 8, '#42210F') + r(5, 18, 23, 16, '#8A5A2E', 1) + r(30, 21, 17, 13, '#A8713C', 1) + r(49, 24, 11, 10, '#C08A4E', 1) + r(0, 34, 64, 3, '#42210F') + r(6, 37, 12, 5, '#FFF4D3') + r(31, 37, 11, 5, '#FFF4D3')),
    fitness: W('#1E2FD0', r(0, 0, 64, 25, '#5D69E8') + c(32, 11, 6, '#C9CFFF') + r(22, 17, 20, 8, '#C9CFFF', 3) + r(5, 29, 52, 7, '#FFFFFF') + r(5, 39, 18, 2, '#CDD2FA')),
    yoga: W('#D5E0E2', r(5, 12, 24, 8, '#17343B') + r(5, 24, 17, 2, '#4B666C') + r(5, 30, 11, 4, '#17545F', 1) + c(47, 21, 15, '#E8EFF0') + c(47, 21, 11, '#7FA2A8')),
    auto: W('#232628', r(5, 5, 50, 11, '#F1F2EF') + r(0, 20, 38, 24, '#5A6165') + r(38, 20, 26, 24, '#FFC400') + r(42, 25, 14, 3, '#16191B') + r(42, 32, 18, 1, '#16191B') + r(42, 35, 18, 1, '#16191B') + r(42, 39, 9, 3, '#16191B')),
    ceiling: W('#34304F', '<path d="M0 0h64L50 10H14z" fill="#F4F2FA"/><path d="M8 2h48l-7 6H15z" fill="none" stroke="#FFD98A" stroke-width="1.5"/>' + r(14, 10, 36, 15, '#8C86B0') + '<path d="M0 0v32l14-7V10zM64 0v32l-14-7V10z" fill="#28243F"/>' + r(5, 35, 44, 5, '#F3F0FA')),
    furniture: W('#BECBD5', r(5, 4, 46, 6, '#22201F') + [5, 18, 31, 44].map((x) => r(x, 14, 12, 9, '#C99A5B') + r(x, 28, 12, 11, '#C99A5B')).join('') + r(5, 26, 51, 2, '#22201F') + r(5, 39, 51, 2, '#22201F')),
    repair: W('#8A3420', r(5, 5, 40, 6, '#FFF3EA') + r(28, 15, 32, 24, '#FFF3EA') + r(29, 16, 18, 9, '#8A3420') + r(48, 16, 11, 14, '#FFC46B') + r(29, 26, 18, 4, '#8A3420') + r(29, 31, 11, 7, '#8A3420') + r(41, 31, 18, 7, '#8A3420') + r(5, 17, 16, 2, '#F0C9B8') + r(5, 23, 10, 4, '#FFC46B')),
    windows: W('#D3E2B8', r(5, 11, 20, 6, '#1C3018') + r(5, 21, 15, 2, '#4B6142') + r(5, 27, 10, 4, '#2C6A22', 1) + r(31, 6, 28, 28, '#FFFFFF') + r(33, 8, 11, 24, '#A9D3EA') + r(46, 8, 11, 24, '#A9D3EA') + r(29, 35, 32, 3, '#FFFFFF')),
    master: W('#1F5C5A', r(5, 6, 27, 32, '#EAF2F0', 1) + r(5, 15, 27, 3, '#C98B57') + [9, 17, 25].map((x) => r(x, 10, 3, 7, '#C93B2B') + r(x - 1, 24, 5, 9, '#12312F')).join('') + r(37, 7, 22, 8, '#F4F1E6') + r(37, 20, 16, 2, '#B9D2CD') + r(37, 26, 11, 4, '#F0A36B', 1)),
    clean: W('#F9E64F', r(5, 4, 52, 8, '#17275E') + r(0, 16, 30, 23, '#A9D8E2') + r(6, 29, 24, 10, '#FFFFFF') + r(12, 24, 9, 5, '#17275E') + r(30, 16, 34, 23, '#A79C85') + r(30, 16, 2, 23, '#17275E') + r(32, 25, 6, 3, '#F9E64F')),
    floor: W('#39432B', r(5, 6, 34, 8, '#F3EFDD') + r(5, 18, 11, 4, '#E0A95E') + r(45, 5, 14, 15, '#D8D3C0') + r(0, 26, 64, 2, '#F3EFDD') + r(0, 28, 64, 16, '#C98F4E') + '<path d="M0 34h64M0 39h64M20 28l-4 6M44 28l4 6M8 34l-4 5M32 34v5M56 34l5 5M18 39l-4 5M46 39l4 5" stroke="#7A4E22"/>'),
    garden: W('#C9DC76', r(5, 5, 30, 7, '#17301B') + r(43, 5, 14, 4, '#1F5A34') + '<path d="M0 26q20-8 40-3t24-2v23H0z" fill="#5C9E4B"/><path d="M42 27h6L40 44H24q4-10 18-17z" fill="#D8CFBD"/>' + r(12, 24, 2, 11, '#5A3A22') + c(13, 20, 7, '#2F7A3A') + r(41, 17, 14, 11, '#FBF6E9') + '<path d="M38 18l10-8 10 8z" fill="#8E3B26"/>'),
    flowers: W('#F58A6B', r(5, 7, 26, 7, '#2E0A18') + r(5, 18, 18, 2, '#5C1525') + r(5, 24, 11, 4, '#7A0F36', 1) + '<path d="M37 24h20l-8 18h-4z" fill="#FFF1E4"/>' + c(41, 20, 5, '#7A0F36') + c(53, 19, 5, '#FFFFFF') + c(53, 19, 1.7, '#F2A900') + c(47, 13, 5, '#F7B6C8') + c(47, 23, 4, '#7A0F36')),
    pets: W('#A5D0EE', r(5, 4, 46, 8, '#14263B') + r(5, 17, 14, 2, '#3B5570') + r(5, 23, 11, 4, '#B12F17', 1) + r(30, 21, 20, 9, '#D98A3D', 4) + r(32, 27, 3, 10, '#D98A3D', 1) + r(45, 27, 3, 10, '#D98A3D', 1) + c(51, 19, 5, '#D98A3D') + r(53, 19, 6, 3, '#EBB06C', 1) + r(27, 17, 3, 8, '#D98A3D', 1) + r(0, 37, 64, 2, '#14263B') + r(0, 39, 64, 5, '#CDE5F6')),
    photo: W('#D4D5D7', r(5, 4, 34, 7, '#17181A') + r(5, 15, 34, 26, '#17181A', 1) + r(7, 17, 30, 22, '#6F93AE') + c(22, 26, 4, '#EBC3A6') + r(16, 31, 12, 8, '#BC2B15', 3) + '<path d="M16 23v-3h3M28 23v-3h-3M16 29v3h3M28 29v3h-3" fill="none" stroke="#FFFFFF"/>' + r(43, 17, 15, 2, '#505357') + r(43, 25, 16, 1, '#17181A') + c(48, 25.5, 2, '#17181A') + r(43, 32, 11, 4, '#BC2B15')),
    sauna: W('#1C2350', r(0, 0, 27, 44, '#C97A35') + '<path d="M0 11h27M0 22h27M0 33h27" stroke="#A8602A"/>' + r(5, 6, 11, 10, '#141A3D') + r(20, 24, 7, 20, '#4A3A36') + r(31, 5, 4, 34, '#F6F1E6', 2) + r(32, 20, 2, 18, '#FF9A4D', 1) + r(39, 8, 20, 6, '#F6F1E6') + r(39, 17, 14, 6, '#F6F1E6') + r(39, 28, 11, 4, '#FF9A4D')),
    ...placeThumbs(W, r, c),
    generic: W('#FFFFFF', r(5, 5, 52, 8, '#131416') + r(5, 17, 17, 21, '#D0361A') + r(25, 17, 34, 21, '#9AA0A6')),
    relief: W('#BFB8AE', r(0, 0, 42, 25, '#7C7468') + r(42, 0, 22, 25, '#D3CDC4') + `<g fill="none" stroke="#211D18">${[4, 8, 12].map((q) => `<circle cx="64" cy="0" r="${q}"/>`).join('')}</g>` + r(5, 29, 48, 9, '#211D18')),
    showroom: W('#1F1F20', r(0, 0, 64, 36, '#4B4743') + '<path d="M53 5h6M53 8h6" stroke="#F2F0EC"/>' + r(5, 14, 44, 8, '#F2F0EC') + r(5, 26, 10, 3, '#CC9468') + '<path d="M5 33h12M20 33h12M35 33h12M50 33h9" stroke="#F2F0EC"/>' + r(0, 38, 64, 6, '#6A625A')),
  };
})();
const UP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

export async function openBuilder(leadId) {
  // Уже открыт другой сайт с правками (например, помощник открывает демо): сначала сохраняем его
  if (B?.dirty) { try { await save(true, false); } catch { return; } }
  const opening = ++openGeneration;
  resizeObs?.disconnect();
  B = null;
  const lead = state.leads.get(leadId);
  const root = $('#builder-root');
  root.innerHTML = `<div class="builder on"><div class="b-head"><h2>Загружаю конструктор</h2></div><div></div></div>`;
  // Товары, цены и фото с карт подтягиваем сами перед первой сборкой демо, чтобы сайт сразу был с настоящим прайсом
  if (lead && !lead.demo?.config && !lead.detailsAt && !(lead.goods || []).length && lead.source === '2gis' && state.settings?.has?.dgisKey) {
    const h = $('.b-head h2', root);
    if (h) h.textContent = 'Подтягиваю товары, цены и фото с карт';
    try {
      const r = await api(`/api/leads/${leadId}/enrich`, { method: 'POST', body: {} });
      if (r?.id) upsert(r);
      if (opening !== openGeneration) return;
      const n = r?.enrichReport?.found?.length;
      if (n) toast(`С карт: ${r.enrichReport.found.join(', ')}`);
    } catch {}
    if (opening !== openGeneration) return;
    if (h) h.textContent = 'Собираю сайт';
  }
  try {
    const out = await api(`/api/leads/${leadId}/demo`, { body: {} });
    if (opening !== openGeneration) return;
    B = {
      editVersion: 0, id: leadId, cfg: normalizeConfig(out.config), tab: 'data', device: 'desktop', dirty: false, renders: 0, listMode: false, words: newWords(), undo: [],
      styles: styleOptions(out.config),
      localUrl: lead?.demo?.slug ? `/demo/${lead.demo.slug}/` : '', published: verifiedDemoUrl(lead?.demo), busy: '',
    };
    if (out.aiError) toast('ИИ не ответил: ' + out.aiError, 'err');
  } catch (e) {
    if (opening !== openGeneration) return;
    root.innerHTML = '';
    return toast(e.message, 'err');
  }
  draw();
  const el = root.firstElementChild;
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  el.addEventListener('keydown', (e) => { if (e.target.id === 'w-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); wordsAsk(); } });
}

export function closeBuilder() {
  ++openGeneration;
  resizeObs?.disconnect();
  $('#builder-root').innerHTML = '';
  B = null;
}
document.addEventListener('keydown', (e) => e.key === 'Escape' && B && !$('#modal-root')?.firstElementChild && (B.words.plan ? wordsDrop() : back()));

const lead = () => state.leads.get(B.id) || {};
const TABS = [['data', 'Тексты'], ['design', 'Дизайн'], ['blocks', 'Блоки'], ['pub', 'Публикация']];

function draw() {
  const el = $('#builder-root').firstElementChild;
  el.innerHTML = `
<div class="b-head"><button class="btn ghost" data-act="back">${icon('back')}К карточке</button><h2>${esc(lead().name || B.cfg.name)}: демо-сайт</h2>
<span class="muted b-state" id="b-state"></span>
<button class="btn" data-act="ai" ${B.busy ? 'disabled' : ''} title="Переписать тексты и подобрать оформление через нейросеть">${icon('pen')}Тексты через ИИ</button>
<button class="btn pri" data-act="save" ${B.busy ? 'disabled' : ''}>${state.settings?.autoPublish && state.settings?.has?.vercelToken ? 'Сохранить и опубликовать' : 'Сохранить'}</button></div>
<div class="b-body"><div class="b-side"><div class="b-words" id="b-words"></div><div class="b-tabs b-tabs4">${TABS.map(([k, n]) => `<button data-act="btab" data-v="${k}" class="${B.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="b-pane" id="b-pane"></div></div>
<div class="b-view"><div class="b-bar"><div class="seg icons"><button data-act="dev" data-v="desktop" class="${B.device === 'desktop' ? 'on' : ''}" title="Компьютер">${icon('monitor')}</button><button data-act="dev" data-v="mobile" class="${B.device === 'mobile' ? 'on' : ''}" title="Телефон">${icon('phoneui')}</button></div>
<div class="addr" id="b-addr"></div><button class="btn sm ghost" data-act="replay" title="Проиграть анимации первого экрана">${icon('play', 14)}Анимация</button><a class="btn sm" id="b-open" target="_blank" rel="noopener" href="${B.localUrl ? B.localUrl + '?me' : '#'}" ${B.localUrl ? '' : 'hidden'}>${icon('ext', 14)}Открыть</a></div>
<div class="stage" id="b-stage"><div class="frame-wrap" id="b-fw"><iframe id="b-frame" title="Предпросмотр сайта" sandbox="allow-scripts allow-modals allow-popups allow-forms"></iframe></div></div></div></div>`;
  drawWords();
  drawPane();
  preview();
  fit();
  resizeObs?.disconnect();
  resizeObs = new ResizeObserver(fit);
  resizeObs.observe($('#b-stage'));
  stateLabel();
}

function stateLabel() {
  const s = $('#b-state');
  if (!s) return;
  s.textContent = B.busy || (B.dirty ? 'Есть несохранённые правки' : B.localUrl ? 'Сохранено' : '');
  $('#b-addr').textContent = B.published || (B.localUrl ? location.origin + B.localUrl : 'предпросмотр');
}

function fit() {
  const st = $('#b-stage'), fw = $('#b-fw');
  if (!st || !fw || !B) return;
  const W = B.device === 'mobile' ? 390 : 1280;
  const availW = st.clientWidth - 32, availH = st.clientHeight - 32;
  const scale = B.device === 'mobile' ? Math.min(1, availH / 844, availW / 390) : Math.min(1, availW / W);
  const H = B.device === 'mobile' ? 844 : availH / scale;
  fw.style.width = W + 'px';
  fw.style.height = H + 'px';
  fw.style.transform = `scale(${scale})`;
}

// уже перерисовали раньше срока (например, показали место правки): второй раз не нужно, он сбил бы прокрутку
const laterPreview = debounce(() => B?.stale && preview(), 160);
const schedulePreview = () => { B.stale = true; laterPreview(); };
// Первый показ с анимациями, дальше без них, чтобы правки не дёргали страницу
// Предпросмотр живёт в песочнице без доступа к программе (в сайте чужие тексты с карт),
// поэтому прокрутку он сообщает сам через postMessage, а мы возвращаем её после перерисовки.
let previewY = 0;
// фото не открылось: прячем битую картинку в списке (ошибка загрузки не всплывает, поэтому ловим на погружении)
document.addEventListener('error', (e) => e.target.matches?.('.b-photo img') && e.target.classList.add('err'), true);
window.addEventListener('message', (e) => {
  const fr = document.getElementById('b-frame');
  if (fr && e.source === fr.contentWindow && typeof e.data?.vScroll === 'number') previewY = e.data.vScroll;
});
// to: к какому блоку прокрутить (правка словами показывает своё место), пустая строка значит верх страницы
const scrollKeeper = (y, to) => `<script>(function(){var y=${Math.max(0, Math.round(Number(y) || 0))},to=${/^[a-z]+$/.test(to || '') ? `'${to}'` : 'null'};function go(){var s=to&&document.getElementById(to);if(s)scrollTo({top:s.getBoundingClientRect().top+scrollY-90,behavior:'instant'});else if(y)scrollTo({top:y,behavior:'instant'})}if(document.readyState==='complete')go();else addEventListener('load',go);var t=0;addEventListener('scroll',function(){if(t)return;t=setTimeout(function(){t=0;parent.postMessage({vScroll:scrollY},'*')},80)},{passive:true});` +
  // srcdoc берёт адрес у страницы программы, поэтому ссылка «#цены» или отправка формы грузили бы в рамку саму Витрину.
  // Якоря прокручиваем сами, формы не отправляем (сайт сам открывает мессенджер в новом окне).
  `addEventListener('click',function(e){if(e.defaultPrevented)return;var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(/^(tel:|mailto:|sms:)/i.test(h))return;if(/^https?:/i.test(h)&&a.target==='_blank')return;e.preventDefault();if(h.charAt(0)==='#'){var id=h.slice(1),el=id&&document.getElementById(id);if(el)el.scrollIntoView({behavior:'smooth'});else scrollTo({top:0,behavior:'smooth'})}else if(/^https?:/i.test(h))window.open(h,'_blank','noopener')});` +
  `addEventListener('submit',function(e){e.preventDefault()})})()</` + `script>`;
// обработчики onerror у картинок сайта в рамке не работают, делаем то же самое сами: запасная картинка или пустое место
const IMG_GUARD = `<script>addEventListener('error',function(e){var i=e.target;if(!i||i.tagName!=='IMG'||!i.hasAttribute('onerror'))return;var a=i.getAttribute('data-alt');if(a){i.removeAttribute('data-alt');i.src=a}else i.remove()},true)</` + `script>`;
function preview(replay = false, to = null) {
  const fr = $('#b-frame');
  if (!fr) return;
  B.stale = false;
  const still = B.renders > 0 && !replay;
  if (replay || !B.renders || to === '') previewY = 0;
  const html = renderSite({ ...(B.words.plan?.show ? B.words.plan.next : B.cfg), _preview: still });
  const keep = scrollKeeper(previewY, to);
  const page = (/<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => keep + '</body>') : html + keep).replace(/<head[^>]*>/i, (m) => m + IMG_GUARD);
  // рамка живёт по правилам окна программы: скрипты самого сайта помечаем одноразовой меткой страницы (server.js, uiCsp)
  const nonce = document.querySelector('meta[name=page-nonce]')?.content;
  fr.srcdoc = nonce ? page.replace(/<script(?=[\s>])/gi, '<script nonce=' + nonce) : page;
  B.renders++;
}

// ───────── панели ─────────
const val = (path) => path.split('.').reduce((o, k) => o?.[k], B.cfg) ?? '';
const inp = (path, label, ph = '') => `<div class="field"><label for="f-${path}">${label}</label><input class="inp" id="f-${path}" data-path="${path}" value="${esc(val(path))}" placeholder="${esc(ph)}"></div>`;
const area = (path, label, rows = 3) => `<div class="field"><label for="f-${path}">${label}</label><textarea class="txt" id="f-${path}" data-path="${path}" style="min-height:${rows * 20 + 20}px">${esc(val(path))}</textarea></div>`;
const check = (path, label) => `<label class="tog"><input type="checkbox" data-path="${path}" ${val(path) ? 'checked' : ''}><span class="sw"></span>${label}</label>`;
const moveBtns = (list, i, n) => `<button class="ibtn" data-act="row-up" data-list="${list}" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Выше">${UP}</button><button class="ibtn" data-act="row-down" data-list="${list}" data-i="${i}" ${i === n - 1 ? 'disabled' : ''} aria-label="Ниже">${DOWN}</button>`;
const delBtn = (list, i) => `<button class="ibtn" data-act="row-del" data-list="${list}" data-i="${i}" aria-label="Удалить">${icon('x', 14)}</button>`;

function drawPane() {
  const p = $('#b-pane');
  if (!p) return;
  const st = p.scrollTop;
  $('.b-tabs')?.classList.toggle('off', !!B.words.plan);
  p.innerHTML = B.words.plan ? panePlan() : { data: paneData, design: paneDesign, blocks: paneBlocks, pub: panePub }[B.tab]();
  p.scrollTop = st;
  $$('.b-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === B.tab));
}

const LINE_SEP = ' | ';
const servicesText = () => (B.cfg.services || []).map((s) => [s.cat || '', s.name || '', s.price || '', s.desc || ''].join(LINE_SEP).replace(/(\s\|\s)+$/, '')).join('\n');
function parseServicesText(text) {
  const old = B.cfg.services || [];
  const rows = text
    .split('\n')
    .map((l) => l.split('|').map((x) => x.trim()))
    .filter((p) => p.some(Boolean))
    .map(p => {
      const [cat = '', name = '', price = '', ...extra] = p.length === 1 ? ['', p[0]] : p;
      return { cat, name, price, desc: extra.join(' | ') };
    });
  // Identify unchanged services first: an insertion or a move must not steal another row's photo.
  const source = Array(rows.length).fill(-1), used = new Set();
  function take(i, j) { source[i] = j; used.add(j); }
  for (const fields of [['name','cat','price','desc'], ['name','cat']]) {
    rows.forEach((r, i) => {
      if (source[i] !== -1) return;
      const j = old.findIndex((o, k) => !used.has(k) && fields.every(f => (o[f] || '') === r[f]));
      if (j >= 0) take(i, j);
    });
  }
  rows.forEach((r, i) => {
    if (source[i] !== -1) return;
    const matches = old.map((o,k) => o.name === r.name && !used.has(k) ? k : -1).filter(k => k >= 0);
    if (matches.length === 1 && rows.filter((x,k) => source[k] === -1 && x.name === r.name).length === 1) take(i, matches[0]);
  });
  return rows.map((r, i) => {
    if (source[i] === -1 && rows.length === old.length && !used.has(i) &&
        ['cat','price','desc'].every(f => (old[i][f] || '') === r[f])) take(i,i);
    return { photo: '', ...old[source[i]], ...r };
  });
}

// Три стартовых сочетания без подмены композиции и содержимого другой нишей.
function styleOptions(cfg) {
  const layout = templateFor(cfg.kind).id;
  if (moodOf(cfg.theme) === 'calm') {
    const lay = cfg.theme?.layout && CALM[cfg.theme.layout] ? cfg.theme.layout : layout;
    const cm = CALM[lay];
    return [[lay, cm.pals[0], cm.fonts[0]], [lay, cm.pals[1], cm.fonts[0]], [lay, cm.pals[0], cm.fonts[1]]];
  }
  const presets = PRESETS[layout].filter(([id]) => id === layout);
  const preferred = presets.find(([,p]) => p === cfg.theme?.palette) || presets[0];
  const mode = id => PALETTES.find(p => p.id === id)?.mode;
  const opposite = presets.find(([,p]) => mode(p) !== mode(preferred[1]));
  return [...new Set([preferred, opposite, ...presets].filter(Boolean))].slice(0, 3);
}
function stylePicker() {
  const mood = moodOf(B.cfg.theme);
  return `<div class="grp"><h3>Стиль сайта</h3><div class="seg">${MOODS.map((m) => `<button data-act="mood" data-v="${m.id}" class="${mood === m.id ? 'on' : ''}" title="${esc(m.desc)}">${esc(m.name)}</button>`).join('')}</div><p class="b-hint">${esc(MOODS.find((m) => m.id === mood).desc)}</p><div class="pals">` + B.styles.map(([layout, palette, font], i) => {
    const p = PALETTES.find(x => x.id === palette), t = B.cfg.theme;
    const active = t.layout === layout && t.palette === palette && t.font === font && !t.accent;
    return `<button class="pal ${active ? 'on' : ''}" aria-pressed="${active}" data-act="style" data-v="${i}" title="${esc(FONT_PAIRS.find(x => x.id === font)?.name || font)}"><i style="background:${p.bg};--ac:${p.accent};--sf:${p.surface};--ink:${p.ink}"></i><span>${esc(p.name)}</span></button>`;
  }).join('') + '</div></div>';
}
function paneData() {
  const c = B.cfg;
  const sv = c.services || [];
  const fromMaps = c.meta?.goodsFromMaps;
  const services = B.listMode
    ? `<div class="field"><label for="svc-text">Каждая строка: категория | название | цена | описание</label><textarea class="txt mono b-list-txt" id="svc-text" data-act-input="svc-text" spellcheck="false">${esc(servicesText())}</textarea></div>`
    : `<div class="list-rows">${sv
        .map(
          (s, i) => `<div class="b-svc" data-list="services" data-i="${i}">
<div class="b-svc-1"><input class="inp" data-f="name" value="${esc(s.name)}" placeholder="Название" aria-label="Название"><input class="inp b-price" data-f="price" value="${esc(s.price)}" placeholder="Цена" aria-label="Цена"></div>
<div class="b-svc-2"><input class="inp" data-f="cat" value="${esc(s.cat || '')}" placeholder="Категория" list="b-cats" aria-label="Категория"><input class="inp" data-f="desc" value="${esc(s.desc || '')}" placeholder="Описание" aria-label="Описание">${moveBtns('services', i, sv.length)}${delBtn('services', i)}</div>
<details class="b-more"${s.photo ? ' open' : ''}><summary>Фото позиции</summary><input class="inp" data-f="photo" value="${esc(s.photo || '')}" placeholder="https://… ссылка на картинку"></details></div>`,
        )
        .join('')}</div><datalist id="b-cats">${[...new Set(sv.map((s) => s.cat).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
  return `
${stylePicker()}
<div class="grp"><h3>Главное</h3>${inp('name', 'Название')}${inp('tagline', 'Заголовок первого экрана')}${area('sub', 'Подзаголовок', 2)}${inp('cta', 'Текст главной кнопки', 'Записаться')}</div>
${brandBlock()}
<div class="grp"><div class="row b-grp-h"><h3>Услуги и цены <span class="muted">${sv.length}</span></h3><div class="seg"><button data-act="list-mode" data-v="0" class="${B.listMode ? '' : 'on'}">Строками</button><button data-act="list-mode" data-v="1" class="${B.listMode ? 'on' : ''}">Текстом</button></div></div>
${fromMaps ? `<p class="b-hint">Позиции и цены взяты с карточки на картах. Поправьте, если что-то устарело.</p>` : `<p class="b-hint">Показаны примеры для ниши. Укажите свои позиции и цены перед публикацией.</p>`}
${services}
<div class="row"><button class="btn sm" data-act="row-add" data-list="services">${icon('plus', 14)}Добавить позицию</button>${sv.length ? `<button class="btn sm ghost" data-act="svc-clear">${icon('trash', 14)}Очистить</button>` : ''}</div></div>
<div class="grp"><h3>Фотографии</h3>${photosBlock()}</div>
<div class="grp"><h3>Преимущества</h3><div class="list-rows">${(c.features || []).map((s, i, a) => `<div class="b-row2" data-list="features" data-i="${i}"><div class="b-row2-1"><input class="inp" data-f="t" value="${esc(s.t)}" placeholder="Коротко">${moveBtns('features', i, a.length)}${delBtn('features', i)}</div><input class="inp" data-f="d" value="${esc(s.d)}" placeholder="Пояснение"></div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="features">${icon('plus', 14)}Добавить</button></div></div>
${(c.quotes || []).length ? `<div class="grp"><h3>Отзывы с карт</h3><p class="b-hint">Настоящие отзывы, на сайте видно до трёх. Текст не правится, лишний можно убрать.</p><div class="list-rows">${c.quotes.map((q, i, a) => `<div class="b-row2"><div class="b-row2-1"><span class="sec" style="flex:1;font-size:13px;line-height:18px">${esc(q.text)}${q.author ? ` <b>${esc(q.author)}</b>` : ''}</span>${moveBtns('quotes', i, a.length)}${delBtn('quotes', i)}</div></div>`).join('')}</div></div>` : ''}
<div class="grp"><h3>О заведении</h3>${area('about.0', 'Первый абзац', 3)}${area('about.1', 'Второй абзац', 3)}</div>
<div class="grp"><h3>Шаги записи</h3><div class="list-rows">${(c.steps || []).map((s, i, a) => `<div class="b-row2" data-list="steps" data-i="${i}"><div class="b-row2-1"><input class="inp" data-f="t" value="${esc(s.t)}" placeholder="Шаг">${moveBtns('steps', i, a.length)}${delBtn('steps', i)}</div><input class="inp" data-f="d" value="${esc(s.d)}" placeholder="Пояснение"></div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="steps">${icon('plus', 14)}Добавить шаг</button></div></div>
<div class="grp"><h3>Бегущая строка</h3><div class="field"><label for="f-mq">Слова через запятую</label><input class="inp" id="f-mq" data-act-input="marquee" value="${esc((c.marquee || []).join(', '))}"></div></div>
<div class="grp"><h3>Контакты</h3>${inp('phone', 'Телефон')}${inp('address', 'Адрес')}${inp('city', 'Город')}
<div class="lbl">Часы работы</div><div class="list-rows">${(c.hours || []).map((h, i) => `<div class="lr hours" data-list="hours" data-i="${i}"><input class="inp" data-f="d" value="${esc(h.d)}" placeholder="Пн–Пт"><input class="inp" data-f="t" value="${esc(h.t)}" placeholder="10:00–21:00">${delBtn('hours', i)}</div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="hours">${icon('plus', 14)}Добавить строку</button></div>
${inp('socials.whatsapp', 'WhatsApp', 'номер, например 79001234567')}${inp('socials.telegram', 'Telegram', 'имя без @')}${inp('socials.max', 'MAX', 'ссылка')}${inp('socials.vk', 'ВКонтакте', 'ссылка')}${inp('email', 'Почта')}${inp('reviewsUrl', 'Ссылка на отзывы', 'https://yandex.ru/maps/org/…')}${inp('yandexUrl', 'Карточка в Яндекс Картах', 'https://yandex.ru/maps/org/…')}${inp('dgisUrl', 'Карточка в 2ГИС', 'https://2gis.ru/…/firm/…')}</div>`;
}

const LOGO_NO = { small: 'Файл слишком маленький: нужен хотя бы 24 пикселя в высоту', background: 'На картинке фон из разных цветов, чисто его не убрать. Возьмите логотип на белом или прозрачном фоне', photo: 'Это похоже на фотографию, а не на логотип', shape: 'Картинка слишком вытянутая для логотипа', empty: 'На картинке пусто', broken: 'Файл не открылся как картинка' };
function brandBlock() {
  const l = B.cfg.logo, t = B.cfg.theme, ok = state.settings?.brandOk === true, b = B.brand || {};
  const T = resolveTheme(t, B.cfg.kind), mode = l ? logoMode(l, T.pal.bg) : '', color = b.color || brandColor(l);
  const site = lead().contacts?.website;
  return `<div class="grp"><h3>Логотип и цвет</h3>
${l ? `<div class="b-logo" style="background:${T.pal.bg};color:${T.pal.ink}">${mode === 'ink' ? `<i style="width:${Math.round((44 * l.w) / l.h)}px;-webkit-mask-image:url(${l.src});mask-image:url(${l.src})"></i>` : `<img src="${l.src}" alt="Логотип">`}</div>
<p class="b-hint">${mode ? `${l.from ? `Взят с ${esc(l.from)}. ` : ''}Фон убран. Посмотрите, тот ли это логотип${mode === 'ink' ? '. На этом фоне его родной цвет не виден, поэтому он показан цветом текста' : ''}.` : 'На этом фоне логотип не читается, поэтому в шапке стоит название. Выберите другую палитру, и он появится.'}</p>` : `<p class="b-hint">${b.note ? esc(b.note) + '. В шапке останется название.' : `Сейчас в шапке название текстом.${site ? '' : ' Своего сайта у заведения нет, но логотип можно выбрать файлом.'}`}</p>`}
<label class="b-check"><input type="checkbox" id="b-brand-ok"${ok ? ' checked' : ''}><span>У меня есть право использовать логотип и фото заведения. Новые демо будут брать логотип с его сайта сами.</span></label>
<div class="row">${site ? `<button class="btn sm" data-act="brand-site"${B.brandBusy || !ok ? ' disabled' : ''}>${B.brandBusy ? 'Смотрю сайт…' : 'Взять с сайта'}</button>` : ''}<label class="btn sm${ok ? '' : ' off'}">Выбрать файл<input type="file" id="b-logo-file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden${ok ? '' : ' disabled'}></label>${l ? `<button class="btn sm ghost" data-act="brand-off">Убрать</button>` : ''}${color && t.accent !== color ? `<button class="btn sm ghost" data-act="brand-color" data-v="${color}"><i class="b-dot" style="background:${color}"></i>Взять цвет логотипа</button>` : ''}</div>
${b.photos?.length ? `<p class="b-hint">Фото с сайта. Нажмите, чтобы добавить.</p><div class="b-photos">${b.photos.filter((u) => !(B.cfg.photos || []).includes(u)).slice(0, 9).map((u) => `<button class="b-photo" data-act="brand-photo" data-v="${esc(u)}" aria-label="Добавить фото"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>` : ''}</div>`;
}
async function brandAllow(on) {
  try {
    const out = await api('/api/settings', { method: 'PUT', body: { brandOk: on } });
    state.settings = { ...state.settings, ...out, brandOk: on };
  } catch (e) { toast(e.message, 'err'); }
  if (B) drawPane();
}
async function brandFromSite() {
  const b = B;
  b.brandBusy = true; drawPane();
  try {
    const r = await api(`/api/leads/${b.id}/demo/brand`, { method: 'POST', body: {} });
    if (B !== b) return;
    b.brand = r;
    if (r.logo) { b.cfg = applyBrand(b.cfg, r); delete b.cfg.noLogo; toast('Логотип поставлен. Проверьте, тот ли он'); }
    else toast(r.note, 'err');
  } catch (e) { toast(e.message, 'err'); }
  b.brandBusy = false;
  if (B === b) touch(true);
}
async function brandFromFile(file) {
  const b = B;
  if (!file) return;
  if (file.size > 4e6) return toast('Файл больше 4 МБ', 'err');
  const src = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(''); f.readAsDataURL(file); });
  const r = await readLogo(src, cleanLogo).catch(() => ({ ok: false, why: 'broken' }));
  if (B !== b) return;
  if (!r.ok) return toast(LOGO_NO[r.why] || LOGO_NO.broken, 'err');
  b.brand = { ...(b.brand || {}), color: '', note: '' };
  b.cfg = applyBrand(b.cfg, { logo: r.logo }, { paint: false }); delete b.cfg.noLogo;
  touch(true);
}

function photosBlock() {
  const ph = B.cfg.photos || [];
  const hero = B.cfg.theme.heroImage || ph[0] || '';
  return `<p class="b-hint">Первое фото идёт на первый экран, второе в блок «О нас», остальные в галерею. Без фото шаблон рисует иллюстрацию.</p>
<div class="b-photos">${ph
    .map((u, i) => `<div class="b-photo${u === hero ? ' hero' : ''}"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"><div class="b-photo-a"><button class="ibtn" data-act="ph-hero" data-i="${i}" title="На первый экран">${icon('star', 14)}</button>${moveBtns('photos', i, ph.length)}${delBtn('photos', i)}</div>${u === hero ? '<span class="b-photo-t">Первый экран</span>' : ''}</div>`)
    .join('')}</div>
<div class="row b-add-ph"><input class="inp" id="ph-new" placeholder="https://… ссылка на фото"><button class="btn sm" data-act="ph-add">${icon('plus', 14)}Добавить</button></div>`;
}

function paneDesign() {
  const t = B.cfg.theme;
  const kind = B.cfg.kind;
  const mood = moodOf(t);
  const { own, rest } = palettesFor(kind, mood);
  const fonts = FONT_PAIRS.filter((f) => (mood === 'calm' ? CALM_FONTS.has(f.id) : !f.calm));
  const pal = (p) => `<button class="pal ${t.palette === p.id ? 'on' : ''}" data-act="set" data-k="palette" data-v="${p.id}" title="${esc(p.name)}"><i style="background:${p.bg};--ac:${p.accent};--sf:${p.surface};--ink:${p.ink}"></i><span>${esc(p.name)}</span></button>`;
  const fit = templateFor(kind).id;
  return `
<div class="b-auto"><div><b>Подобрать автоматически</b><span>${B.autoWhy ? esc(B.autoWhy) : `Шаблон, палитра, шрифт и цвет под это заведение: название, рубрики, описание, прайс и цены. Варианты идут от самого подходящего, нажмите ещё раз для следующего.`}</span></div><button class="btn acc" data-act="auto" ${B.autoBusy ? 'disabled' : ''}>${icon('shuffle', 14)}Подобрать</button></div>
<div class="grp"><h3>Шаблон</h3><div class="b-tpls">${TEMPLATES.map((x) => `<button data-act="tpl" data-v="${x.id}" class="${t.layout === x.id ? 'on' : ''}" title="${esc(x.desc)}">${TPL_SVG[x.id]}<b>${esc(x.name)}</b><small>${x.id === fit ? 'для этой ниши' : esc(nicheName(x.kind))}</small></button>`).join('')}</div>
<p class="b-hint">${esc(TEMPLATES.find((x) => x.id === t.layout)?.desc || '')}</p></div>
<div class="grp"><h3>Палитра</h3>${own.length ? `<div class="lbl">Подходят нише</div><div class="pals">${own.map(pal).join('')}</div><div class="lbl">Другие</div>` : ''}<div class="pals">${rest.map(pal).join('')}</div>
<div class="color-row"><input type="color" id="accent-in" value="${isHex(t.accent) ? t.accent : PALETTES.find((p) => p.id === t.palette)?.accent || '#000000'}" aria-label="Свой акцентный цвет"><span class="sec" style="font-size:13px;flex:1">Свой цвет акцента</span>${t.accent ? `<button class="btn sm ghost" data-act="accent-reset">Сбросить</button>` : ''}</div>
<div class="color-row"><input type="color" id="bg-in" value="${resolveTheme(t, kind).pal.bg}" aria-label="Свой цвет фона"><span class="sec" style="font-size:13px;flex:1">Свой цвет фона</span>${t.bg ? `<button class="btn sm ghost" data-act="bg-reset">Сбросить</button>` : ''}</div></div>
<div class="grp"><h3>Шрифты</h3><div class="fonts">${fonts.map((f) => `<button data-act="set" data-k="font" data-v="${f.id}" class="${t.font === f.id ? 'on' : ''}"><span>${esc(f.name)}</span>${t.font === f.id ? icon('check', 14) : ''}</button>`).join('')}</div></div>
<div class="grp"><h3>Скругления</h3><div class="seg">${RADII.map((r) => `<button data-act="set" data-k="radius" data-v="${r.id}" class="${t.radius === r.id ? 'on' : ''}">${r.name}</button>`).join('')}</div></div>
<div class="grp"><h3>Кнопки</h3><div class="seg">${BUTTONS.map((r) => `<button data-act="set" data-k="button" data-v="${r.id}" class="${t.button === r.id ? 'on' : ''}">${r.name}</button>`).join('')}</div></div>`;
}
const NICHE_NAMES = { barber: 'барбершоп', nails: 'маникюр', beauty: 'салон', cafe: 'кафе', bakery: 'пекарня', fitness: 'фитнес', yoga: 'йога', auto: 'автосервис', ceiling: 'потолки', furniture: 'мебель', repair: 'ремонт', windows: 'окна', interior: 'дизайн', master: 'мастер на час', clean: 'клининг', floor: 'полы и плитка', garden: 'сад', flowers: 'цветы', pets: 'груминг', photo: 'фотостудия', sauna: 'баня', ...PLACE_THUMB_NAMES, generic: 'любая ниша' };
const nicheName = (k) => NICHE_NAMES[k] || '';

function paneBlocks() {
  const c = B.cfg;
  const order = sectionOrder(c);
  const name = (k) => SECTIONS.find((s) => s.id === k)?.name || k;
  return `
<div class="grp"><div class="row b-grp-h"><h3>Блоки страницы</h3>${c.order ? `<button class="btn sm ghost" data-act="order-reset">Порядок шаблона</button>` : ''}</div>
<p class="b-hint">Первый экран и подвал всегда на месте. Остальные блоки можно скрыть, переставить и переименовать.</p>
<div class="b-blocks">${order
    .map(
      (k, i) => `<div class="b-block${c.sections[k] === false ? ' off' : ''}"><label class="tog"><input type="checkbox" data-path="sections.${k}" ${c.sections[k] !== false ? 'checked' : ''}><span class="sw"></span></label><div class="b-block-n"><b>${esc(name(k))}</b>${k !== 'marquee' ? `<input class="inp" data-path="titles.${k}" value="${esc(c.titles?.[k] || '')}" placeholder="Заголовок по умолчанию">` : ''}</div><button class="ibtn" data-act="sec-up" data-k="${k}" ${i === 0 ? 'disabled' : ''} aria-label="Выше">${UP}</button><button class="ibtn" data-act="sec-down" data-k="${k}" ${i === order.length - 1 ? 'disabled' : ''} aria-label="Ниже">${DOWN}</button></div>`,
    )
    .join('')}</div></div>`;
}

function panePub() {
  const l = lead();
  const hasTok = state.settings?.has?.vercelToken;
  return `
<div class="grp"><h3>Подпись на демо</h3>${check('meta.ribbon', 'Плашка «Демо-версия» сверху')}${check('meta.styles', 'Три вида на выбор: клиент переключает прямо на демо')}${inp('meta.author', 'Ваше имя', 'Тимур')}${inp('meta.authorContact', 'Как с вами связаться', '@telegram или телефон')}</div>
<div class="pub-box"><b style="font-weight:500">Куда выложить</b>
<div class="row"><button class="btn" data-act="save-local">${icon('check')}Сохранить локально</button><a class="btn" href="/api/leads/${B.id}/demo/html" ${l.demo?.config || B.localUrl ? '' : 'hidden'}>${icon('download')}Скачать HTML</a></div>
<button class="btn pri" data-act="publish" ${B.busy ? 'disabled' : ''}>${icon('upload')}Опубликовать на Vercel</button>
${hasTok ? '' : `<p class="muted" style="font-size:12px;line-height:16px">Нужен токен Vercel, добавьте его в <a href="#/settings?s=sites" data-act="to-settings" style="color:var(--accent)">настройках</a>. Токен создаётся в Vercel: Account Settings, Tokens.</p>`}
${B.published ? `<div class="link-line"><span>${esc(B.published)}</span><button class="ibtn" data-act="copy-pub" title="Копировать">${icon('copy', 14)}</button><a class="ibtn" href="${esc(B.published)}" target="_blank" rel="noopener" title="Открыть">${icon('ext', 14)}</a></div>` : l?.demo?.publishedUrl ? '<p class="muted small">Старая ссылка сохранена в истории, но не подтверждена. Опубликуйте заново, чтобы получить публичную ссылку.</p>' : ''}</div>
<div class="pub-box"><b style="font-weight:500">Дальше</b><p class="sec" style="font-size:13px;line-height:20px">Когда ссылка готова, вернитесь к карточке: сообщение владельцу подставит её само.</p><button class="btn" data-act="to-msg">${icon('send')}Перейти к сообщению</button></div>`;
}

// ───────── правки обычными словами ─────────
// Просьба уходит нейросети (lib/sitewords.js), она возвращает список правок. На сайте в предпросмотре их видно сразу,
// но в данные они попадают только по кнопке «Применить». plan: { list, off, next, show }.
function newWords() { return { text: '', busy: 0, plan: null, past: [], ask: '', note: '', error: '' }; }

function drawWords() {
  const el = $('#b-words');
  if (!el) return;
  const w = B.words;
  if (!state.settings?.has?.ai) {
    el.innerHTML = `<p class="b-hint">Сайт можно править обычными словами: «сделай фон темнее, поменяй телефон». Для этого <a href="#/settings?s=ai" data-act="to-settings" data-v="ai">подключите нейросеть</a>.</p>`;
    return;
  }
  const said = w.error ? `<p class="b-say err" role="alert">${esc(w.error)}</p>` : `${w.ask ? `<p class="b-say">${esc(w.ask)}</p>` : ''}${w.note ? `<p class="b-say dim">${esc(w.note)}</p>` : ''}`;
  const undo = !w.plan && !w.busy && B.undo.at(-1)?.at === B.editVersion;
  el.innerHTML = `<label for="w-text">${w.ask ? 'Ваш ответ' : w.plan ? 'Уточнить правки' : 'Напишите, что поменять'}</label>
<div aria-live="polite">${said}</div>
<textarea class="txt" id="w-text" data-act-input="words" rows="2" ${w.busy ? 'readonly' : ''} placeholder="${w.ask ? 'Ответ' : w.plan ? 'Например: фон ещё темнее' : 'Сделай фон темнее, поменяй телефон на 8 900 123-45-67'}">${esc(w.text)}</textarea>
<div class="row"><button class="btn sm ${w.plan ? '' : 'pri'}" data-act="w-ask" ${w.busy ? 'disabled' : ''}>${w.busy ? 'Готовлю правки…' : w.plan ? 'Переделать' : 'Подготовить правки'}</button>${w.busy ? '<button class="btn sm ghost" data-act="w-stop">Отменить</button>' : ''}${undo ? `<button class="btn sm ghost" data-act="w-undo">Вернуть как было</button>` : ''}</div>`;
}

function panePlan() {
  const { list, off, show } = B.words.plan;
  const val1 = (x, v) => (x.color ? `<i class="b-dot" style="background:${esc(v)}"></i>${esc(v)}` : esc(v));
  const rows = list.map((c, i) => {
    const x = describeChange(B.cfg, c), on = !off.has(i);
    return `<li class="b-chg${on ? '' : ' off'}"><label class="tog"><input type="checkbox" data-act-input="w-on" data-i="${i}" ${on ? 'checked' : ''} aria-label="${esc(x.t)}"><span class="sw"></span></label><button data-act="w-go" data-i="${i}" title="Показать это место на сайте"><small>${esc(x.t)}</small>${x.was ? `<s>${val1(x, x.was)}</s>` : ''}${x.to ? `<b>${val1(x, x.to)}</b>` : x.was ? '<b>убрать</b>' : ''}${c.warn ? `<em>${esc(c.warn)}</em>` : ''}</button></li>`;
  });
  const n = list.length - off.size;
  return `<div class="grp"><div class="row b-grp-h"><h3>Правки перед применением</h3><div class="seg"><button data-act="w-show" data-v="0" class="${show ? '' : 'on'}" aria-pressed="${!show}">Было</button><button data-act="w-show" data-v="1" class="${show ? 'on' : ''}" aria-pressed="${!!show}">Станет</button></div></div>
<ul class="b-chgs">${rows.join('')}</ul>
<p class="b-hint">Пока это только предпросмотр. Лишнее выключите, нажмите на правку, чтобы увидеть её на сайте.</p>
<div class="row"><button class="btn pri" data-act="w-apply" ${n ? '' : 'disabled'}>${icon('check')}Применить${n && n < list.length ? `: ${n} из ${list.length}` : ''}</button><button class="btn ghost" data-act="w-drop">Не надо</button></div></div>`;
}

const chosen = (p) => p.list.filter((_, i) => !p.off.has(i));
const replan = (p) => (p.next = applyChanges(B.cfg, chosen(p)).config);

async function wordsAsk() {
  const session = B, w = B.words, text = w.text.trim();
  if (w.busy) return;
  if (!text) { $('#w-text')?.focus(); return; }
  const turn = (w.busy = Date.now() + Math.random());
  w.error = '';
  drawWords();
  let out = null, error = '';
  try { out = await api(`/api/leads/${B.id}/demo/words`, { body: { text, config: B.cfg, past: w.past } }); } catch (e) { error = e.message; }
  if (B !== session || w.busy !== turn) return; // закрыли сайт или нажали «Отменить»
  w.busy = 0;
  if (error) { w.error = error; return drawWords(); }
  w.past.push({ q: text, ask: out.ask, made: out.changes });
  Object.assign(w, { text: '', ask: out.ask || '', note: out.note || '' });
  if (out.changes.length) {
    w.plan = { list: out.changes, off: new Set(), show: true };
    // пока нейросеть думала, что-то поправили руками: такие места не трогаем
    const { skipped } = applyChanges(B.cfg, out.changes);
    if (skipped.length) { w.plan.list = out.changes.filter((_, i) => !skipped.includes(i)); toast('Часть мест вы уже поправили сами, их не трогаю'); }
    if (!w.plan.list.length) w.plan = null;
    else replan(w.plan);
  } else {
    w.plan = null;
    if (!out.ask && !out.note) w.note = 'Не понял, что поменять. Напишите подробнее.';
  }
  if (!w.ask && !w.plan) { w.past.pop(); w.text = text; }
  drawWords();
  $('#b-pane').scrollTop = 0;
  drawPane();
  preview(false, w.plan ? describeChange(B.cfg, w.plan.list[0]).sec : null);
}

function wordsDrop() {
  B.words = newWords();
  drawWords();
  drawPane();
  preview();
}

function wordsApply() {
  const w = B.words, list = chosen(w.plan);
  B.undo.push({ cfg: B.cfg, at: 0 });
  B.cfg = w.plan.next;
  B.styles = styleOptions(B.cfg);
  B.autoWhy = '';
  w.plan = null;
  w.note = '';
  // вопрос остался без ответа: помним разговор, иначе начинаем с чистого листа
  if (w.ask) w.past = w.past.map((x) => ({ ...x, made: list, done: true }));
  else w.past = [];
  touch(true);
  B.undo.at(-1).at = B.editVersion;
  drawWords();
  toast('Правки на сайте. Сохраните, когда всё готово');
}

function wordsUndo() {
  const last = B.undo.pop();
  if (!last || last.at !== B.editVersion) return;
  B.cfg = last.cfg;
  B.styles = styleOptions(B.cfg);
  B.words = newWords();
  if (B.undo.length) B.undo.at(-1).at = 0;
  touch(true);
  if (B.undo.length) B.undo.at(-1).at = B.editVersion;
  drawWords();
}

// ───────── события ─────────
function setPath(path, value) {
  const keys = path.split('.');
  let o = B.cfg;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]] ??= /^\d+$/.test(keys[i + 1]) ? [] : {};
  o[keys.at(-1)] = value;
}
function touch(redrawPane = false) {
  B.editVersion++;
  B.dirty = true;
  // после ручной правки «Вернуть как было» стёрло бы и её
  if (B.undo.length && B.undo.at(-1).at && B.undo.at(-1).at !== B.editVersion) { B.undo = []; drawWords(); }
  stateLabel();
  if (redrawPane) drawPane();
  schedulePreview();
}

function onInput(e) {
  const t = e.target;
  if (t.dataset.actInput === 'words') { B.words.text = t.value; return; }
  if (t.dataset.actInput === 'w-on') {
    const p = B.words.plan, i = +t.dataset.i;
    if (!p || p.off.has(i) === !t.checked) return;
    if (t.checked) p.off.delete(i); else p.off.add(i);
    p.show = true;
    replan(p);
    drawPane();
    $(`[data-act-input=w-on][data-i="${i}"]`)?.focus();
    return schedulePreview();
  }
  if (t.id === 'accent-in' || t.id === 'bg-in') {
    B.cfg.theme[t.id === 'bg-in' ? 'bg' : 'accent'] = t.value;
    return touch();
  }
  if (t.id === 'ph-new') return;
  if (t.id === 'b-brand-ok') {
    if (e.type === 'change') brandAllow(t.checked);
    return;
  }
  if (t.id === 'b-logo-file') {
    if (e.type === 'change') { brandFromFile(t.files[0]); t.value = ''; }
    return;
  }
  if (t.dataset.actInput === 'svc-text') {
    B.cfg.services = parseServicesText(t.value);
    return touch();
  }
  if (t.dataset.actInput === 'marquee') {
    B.cfg.marquee = t.value.split(',').map((x) => x.trim()).filter(Boolean);
    return touch();
  }
  if (t.dataset.path) {
    setPath(t.dataset.path, t.type === 'checkbox' ? t.checked : t.value);
    if (t.type === 'checkbox' && t.dataset.path.startsWith('sections.')) t.closest('.b-block')?.classList.toggle('off', !t.checked);
    return touch();
  }
  if (t.dataset.f) {
    const row = t.closest('[data-list]');
    const item = B.cfg[row.dataset.list][+row.dataset.i];
    item[t.dataset.f] = t.value;
    touch();
  }
}

async function save(silent, publish = !silent) {
  const session = B, version = session.editVersion;
  B.busy = 'Сохраняю';
  stateLabel();
  try {
    const out = await api(`/api/leads/${B.id}/demo${publish && !silent ? '?verifyPublic=1' : ''}`, { method: 'PUT', body: { config: B.cfg, publish } });
    if (out.lead) upsert(out.lead);
    if (B !== session) return;
    B.localUrl = out.localUrl || B.localUrl;
    B.dirty = B.editVersion !== version;
    B.busy = '';
    const checkedUrl = verifiedDemoUrl(out.lead?.demo);
    if (checkedUrl && !out.publishError) {
      B.published = checkedUrl;
      invalidateMessage(B.id);
    }
    if (out.publishError) toast('Сохранено локально. Публикация не удалась: ' + out.publishError, 'err');
    else if (!silent) toast(publish && state.settings.autoPublish && checkedUrl ? 'Сохранено и опубликовано' : 'Сохранено на компьютере');
    if (!silent) drawPane();
    const o = $('#b-open');
    if (o && B.localUrl) { o.href = B.localUrl + '?me'; o.hidden = false; }
  } catch (e) {
    if (B !== session) return;
    B.busy = '';
    stateLabel();
    toast(e.message, 'err');
    throw e;
  }
  stateLabel();
}

async function back() {
  const session = B;
  if (!session || session.busy) return;
  if (B?.dirty) {
    try { await save(true, false); } catch { return; }
  }
  if (B !== session || B.dirty) return;
  const id = B.id;
  closeBuilder();
  if (id) openDrawer(id);
}

const swap = (arr, i, j) => { if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  const session = B;
  if (!b || b.disabled || !session || session.busy) return;
  const act = b.dataset.act, v = b.dataset.v;
  const t = B.cfg.theme;
  if (B.words.plan && !/^(w-|back$|dev$|replay$)/.test(act)) return toast('Сначала примените правки или нажмите «Не надо»');
  switch (act) {
    case 'w-ask': return wordsAsk();
    case 'w-stop': B.words.busy = 0; return drawWords();
    case 'w-drop': return wordsDrop();
    case 'w-apply': return wordsApply();
    case 'w-undo': return wordsUndo();
    case 'w-show': B.words.plan.show = v === '1'; drawPane(); return preview();
    case 'w-go': {
      const p = B.words.plan, x = p.list[+b.dataset.i];
      if (!p.show) { p.show = true; drawPane(); }
      return preview(false, describeChange(B.cfg, x).sec);
    }
    case 'back': return back();
    case 'btab': B.tab = v; $('#b-pane').scrollTop = 0; drawPane(); return;
    case 'dev': B.device = v; $$('[data-act=dev]').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); fit(); return;
    case 'replay': preview(true); return;
    case 'style': {
      const [layout, palette, font] = B.styles[Number(v)];
      const tpl = templateFor(layout);
      Object.assign(t, { layout, palette, font, radius: tpl.radius, button: tpl.button, accent: '', bg: '' });
      return touch(true);
    }
    case 'set': t[b.dataset.k] = v; if (b.dataset.k === 'palette') t.bg = ''; B.autoWhy = ''; return touch(true);
    case 'mood': {
      // спокойный: родные спокойные палитра и шрифт шаблона; яркий: как было раньше у шаблона
      B.autoWhy = '';
      if (v === 'calm') Object.assign(t, withTemplate({ ...t, mood: 'calm' }, templateFor(t.layout || B.cfg.kind).id, B.cfg.kind), { accent: '' });
      else { const tpl = templateFor(t.layout || B.cfg.kind); Object.assign(t, { mood: 'bright', palette: tpl.palette, font: tpl.font, radius: tpl.radius, button: tpl.button, accent: '', bg: '' }); }
      B.styles = styleOptions(B.cfg);
      drawPane();
      return touch(true);
    }
    case 'tpl': {
      B.autoWhy = '';
      Object.assign(t, withTemplate(t, v, B.cfg.kind));
      if (moodOf(t) === 'calm') B.styles = styleOptions(B.cfg);
      B.cfg.order = null;
      return touch(true);
    }
    case 'auto': {
      // подбор на сервере: там все данные заведения (рубрики, прайс, описание), варианты от лучшего к худшему
      if (B.autoBusy) return;
      B.autoBusy = true;
      try {
        const o = await api(`/api/leads/${B.id}/demo/design`, { body: { kind: B.cfg.kind, current: { layout: t.layout, palette: t.palette, font: t.font, mood: moodOf(t) } } });
        if (B !== session) return;
        const { reason, index, total, score, paletteName, fontName, ...theme } = o;
        Object.assign(B.cfg.theme, theme, { bg: '' });
        B.autoWhy = `Вариант ${index + 1} из ${total}: ${paletteName}, ${fontName}.${reason ? ' ' + reason + '.' : ''}`;
      } catch {
        if (B !== session) return;
        if (moodOf(t) === 'bright') Object.assign(t, autoDesign(B.cfg.kind, t));
        B.autoWhy = '';
      }
      B.autoBusy = false;
      B.cfg.order = null;
      return touch(true);
    }
    case 'accent-reset': t.accent = ''; return touch(true);
    case 'bg-reset': t.bg = ''; return touch(true);
    case 'brand-site': return brandFromSite();
    case 'brand-off': B.cfg.logo = null; B.cfg.noLogo = true; return touch(true);
    case 'brand-color': B.cfg = applyBrand(B.cfg, { logo: B.cfg.logo, color: v }); return touch(true);
    case 'brand-photo': (B.cfg.photos ||= []).push(v); return touch(true);
    case 'list-mode': B.listMode = v === '1'; drawPane(); return;
    case 'svc-clear': if (confirm('Удалить все позиции прайса?')) { B.cfg.services = []; touch(true); } return;
    case 'row-add': {
      const tpl = { services: { cat: B.cfg.services?.at(-1)?.cat || '', name: 'Новая позиция', price: 'от 1 000 ₽', desc: '', photo: '' }, features: { t: 'Преимущество', d: '' }, hours: { d: 'Пн–Вс', t: '10:00–21:00' }, steps: { t: 'Шаг', d: '' } }[b.dataset.list];
      (B.cfg[b.dataset.list] ||= []).push({ ...tpl });
      return touch(true);
    }
    case 'row-del': B.cfg[b.dataset.list].splice(+b.dataset.i, 1); return touch(true);
    case 'row-up': swap(B.cfg[b.dataset.list], +b.dataset.i, +b.dataset.i - 1); return touch(true);
    case 'row-down': swap(B.cfg[b.dataset.list], +b.dataset.i, +b.dataset.i + 1); return touch(true);
    case 'ph-add': {
      const u = $('#ph-new').value.trim();
      if (!/^https?:\/\//i.test(u)) return toast('Нужна ссылка, начинающаяся с https://', 'err');
      (B.cfg.photos ||= []).push(u);
      return touch(true);
    }
    case 'ph-hero': {
      const i = +b.dataset.i;
      const [u] = B.cfg.photos.splice(i, 1);
      B.cfg.photos.unshift(u);
      t.heroImage = '';
      return touch(true);
    }
    case 'sec-up':
    case 'sec-down': {
      const order = sectionOrder(B.cfg);
      const i = order.indexOf(b.dataset.k);
      swap(order, i, act === 'sec-up' ? i - 1 : i + 1);
      B.cfg.order = order;
      return touch(true);
    }
    case 'order-reset': B.cfg.order = null; return touch(true);
    case 'save-local': return save(false, false).catch(() => {});
    case 'save': return save().catch(() => {});
    case 'ai': {
      if (!state.settings?.has?.ai) return toast('Подключите нейросеть в настройках', 'err');
      if (!confirm('Тексты и оформление будут заменены новыми. Прайс с карт останется. Продолжить?')) return;
      const version = B.editVersion;
      B.busy = 'ИИ пишет тексты';
      draw();
      try {
        const out = await api(`/api/leads/${B.id}/demo`, { body: { regenerate: true, ai: true } });
        if (B !== session) return;
        if (out.aiError) toast('ИИ не ответил, ваши тексты остались: ' + out.aiError, 'err');
        else if (B.editVersion === version) {
          const { photos, theme } = B.cfg; // добавленные вручную фото нейросеть не трогает
          B.cfg = normalizeConfig(out.config);
          if (photos?.length) { B.cfg.photos = photos; B.cfg.theme.heroImage = theme.heroImage || ''; }
          B.editVersion++;
          B.dirty = true;
          toast('Тексты обновлены');
        } else toast('Вы продолжили редактирование. Оставил ваши правки.');
      } catch (err) {
        if (B !== session) return;
        toast(err.message, 'err');
      }
      B.busy = '';
      B.renders = 0;
      draw();
      return;
    }
    case 'publish': {
      if (!state.settings?.has?.vercelToken) return toast('Нужен токен Vercel в настройках', 'err');
      B.busy = 'Публикую на Vercel';
      stateLabel();
      drawPane();
      try {
        await save(true, false);
        if (B !== session) return;
        if (B.dirty) throw new Error('В демо появились новые правки. Повторите публикацию, чтобы они попали на сайт.');
        B.busy = 'Публикую на Vercel';
        stateLabel();
        const out = await api(`/api/leads/${B.id}/demo/publish?verifyPublic=1`, { method: 'POST', body: {} });
        if (out.lead) upsert(out.lead);
        if (B !== session) return;
        B.published = verifiedDemoUrl(out.lead?.demo);
        if (!B.published) throw new Error('Демо сохранено локально. Публичная ссылка не подтверждена.');
        invalidateMessage(B.id);
        toast('Опубликовано');
      } catch (err) {
        if (B !== session) return;
        toast(err.message, 'err');
      }
      B.busy = '';
      stateLabel();
      drawPane();
      return;
    }
    case 'copy-pub': return copyText(B.published);
    case 'to-settings': {
      e.preventDefault();
      if (B.dirty) { try { await save(true, false); } catch { return; } }
      if (B !== session || B.dirty) return;
      closeBuilder();
      location.hash = '#/settings?s=' + (v === 'ai' ? 'ai' : 'sites');
      return;
    }
    case 'to-msg': {
      if (B.dirty) { try { await save(true, false); } catch { return; } }
      if (B !== session || B.dirty) return;
      const id = B.id;
      closeBuilder();
      invalidateMessage(id);
      openDrawer(id, 'msg');
      return;
    }
  }
}
