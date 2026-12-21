import { $, $$, esc, icon, api, toast, copyText, debounce } from './util.js';
import { state, upsert } from './state.js';
import { verifiedDemoUrl } from './public-demo-link.js';
import { renderSite, normalizeConfig } from '/lib/sitegen/render.js';
import { TEMPLATES, PRESETS, PALETTES, FONT_PAIRS, RADII, BUTTONS, SECTIONS, CALM, CALM_FONTS, MOODS, moodOf, isHex, autoDesign, palettesFor, templateFor } from '/lib/sitegen/themes.js';
import { sectionOrder } from '/lib/sitegen/defaults.js';
import { openDrawer, invalidateMessage } from './drawer.js';

let B = null, resizeObs = null, openGeneration = 0;

// Схемы шаблонов для выбора: у каждого свой первый экран
const TPL_SVG = (() => {
  const W = (body, bg = '#232325') => `<svg width="64" height="44" viewBox="0 0 64 44" aria-hidden="true"><rect width="64" height="44" rx="4" fill="${bg}"/>${body}</svg>`;
  const t = '#a1a1a6', m = '#5a5a5e', a = '#e8a33d';
  return {
    barber: W(`<rect width="64" height="30" fill="#3a3a3d"/><rect x="5" y="12" width="34" height="6" fill="#ededed"/><rect x="5" y="20" width="26" height="6" fill="#ededed"/><rect y="30" width="64" height="5" fill="${a}"/><rect x="5" y="38" width="22" height="2" fill="${t}"/><rect x="37" y="38" width="22" height="2" fill="${t}"/>`, '#161412'),
    nails: W(`<rect x="5" y="10" width="22" height="5" rx="1" fill="${t}"/><rect x="5" y="18" width="16" height="2" fill="${m}"/><rect x="5" y="25" width="10" height="4" rx="2" fill="${a}"/><path d="M38 40V18a9 9 0 0 1 18 0v22z" fill="${m}"/><circle cx="38" cy="36" r="5" fill="#77777b" stroke="#232325" stroke-width="2"/>`),
    beauty: W(`<rect x="5" y="5" width="34" height="8" rx="1" fill="${t}"/><rect x="44" y="7" width="15" height="2" fill="${m}"/><rect x="44" y="11" width="9" height="3" fill="${a}"/><rect x="3" y="18" width="58" height="18" rx="2" fill="${m}"/><rect x="5" y="39" width="54" height="1" fill="${t}"/>`),
    cafe: W(`<rect x="5" y="12" width="20" height="5" rx="1" fill="${t}"/><rect x="5" y="20" width="16" height="2" fill="${m}"/><rect x="5" y="26" width="12" height="4" rx="1" fill="${a}"/><rect x="32" y="0" width="32" height="44" fill="${m}"/>`),
    bakery: W(`<rect x="4" y="4" width="56" height="36" rx="7" fill="${m}"/><rect x="8" y="18" width="26" height="18" rx="3" fill="#ededed"/><rect x="11" y="22" width="16" height="4" fill="#5a5a5e"/><rect x="11" y="29" width="9" height="3" rx="1.5" fill="${a}"/><circle cx="52" cy="12" r="5" fill="${a}"/>`),
    fitness: W(`<rect width="64" height="34" fill="#0d0d0e"/><rect x="5" y="7" width="30" height="5" fill="#ededed"/><rect x="5" y="14" width="24" height="5" fill="#ededed"/><rect x="5" y="22" width="10" height="4" fill="${a}"/><rect x="43" y="7" width="15" height="20" fill="${a}"/><rect x="41" y="5" width="15" height="20" fill="${m}"/><rect y="34" width="64" height="6" fill="${a}"/>`),
    yoga: W(`<circle cx="32" cy="12" r="11" fill="#3a3a3d"/><rect x="22" y="9" width="20" height="4" rx="1" fill="${t}"/><rect x="27" y="16" width="10" height="3" rx="1.5" fill="${a}"/><path d="M6 44V38A26 14 0 0 1 58 38V44z" fill="${m}"/>`),
    auto: W(`<rect x="5" y="9" width="26" height="5" rx="1" fill="${t}"/><rect x="5" y="16" width="20" height="5" rx="1" fill="${t}"/><rect x="5" y="25" width="12" height="4" fill="${a}"/><rect x="38" y="6" width="20" height="24" fill="${m}"/><path d="M36 4h4M36 4v4M60 4h-4M60 4v4M36 32h4M36 32v-4M60 32h-4M60 32v-4" stroke="${a}" stroke-width="1"/><rect x="5" y="35" width="54" height="5" fill="none" stroke="${m}"/>`),
    relief: W(`<rect x="5" y="7" width="24" height="3" fill="${t}"/><rect x="5" y="15" width="24" height="7" fill="${t}"/><rect x="5" y="28" width="14" height="3" fill="${m}"/><path d="M33 5h26v34H33z" fill="${m}"/><path d="M34 34 57 9m-23 31L58 14m-18 25 18-19" stroke="${a}"/>`),
    generic: W(`<rect x="5" y="6" width="32" height="10" rx="1" fill="${t}"/><rect x="44" y="8" width="15" height="2" fill="${m}"/><rect x="44" y="12" width="9" height="3" fill="${a}"/><rect x="5" y="19" width="54" height="1" fill="${t}"/><rect x="5" y="23" width="34" height="17" rx="2" fill="${m}"/><rect x="44" y="24" width="15" height="1" fill="${m}"/><rect x="44" y="29" width="15" height="1" fill="${m}"/><rect x="44" y="34" width="15" height="1" fill="${m}"/>`),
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
      editVersion: 0, id: leadId, cfg: normalizeConfig(out.config), tab: 'data', device: 'desktop', dirty: false, renders: 0, listMode: false,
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
}

export function closeBuilder() {
  ++openGeneration;
  resizeObs?.disconnect();
  $('#builder-root').innerHTML = '';
  B = null;
}
document.addEventListener('keydown', (e) => e.key === 'Escape' && B && !$('#modal-root')?.firstElementChild && back());

const lead = () => state.leads.get(B.id) || {};
const TABS = [['data', 'Тексты'], ['design', 'Дизайн'], ['blocks', 'Блоки'], ['pub', 'Публикация']];

function draw() {
  const el = $('#builder-root').firstElementChild;
  el.innerHTML = `
<div class="b-head"><button class="btn ghost" data-act="back">${icon('back')}К карточке</button><h2>${esc(lead().name || B.cfg.name)}: демо-сайт</h2>
<span class="muted b-state" id="b-state"></span>
<button class="btn" data-act="ai" ${B.busy ? 'disabled' : ''} title="Переписать тексты и подобрать оформление через нейросеть">${icon('pen')}Тексты через ИИ</button>
<button class="btn pri" data-act="save" ${B.busy ? 'disabled' : ''}>${state.settings?.autoPublish && state.settings?.has?.vercelToken ? 'Сохранить и опубликовать' : 'Сохранить'}</button></div>
<div class="b-body"><div class="b-side"><div class="b-tabs b-tabs4">${TABS.map(([k, n]) => `<button data-act="btab" data-v="${k}" class="${B.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="b-pane" id="b-pane"></div></div>
<div class="b-view"><div class="b-bar"><div class="seg icons"><button data-act="dev" data-v="desktop" class="${B.device === 'desktop' ? 'on' : ''}" title="Компьютер">${icon('monitor')}</button><button data-act="dev" data-v="mobile" class="${B.device === 'mobile' ? 'on' : ''}" title="Телефон">${icon('phoneui')}</button></div>
<div class="addr" id="b-addr"></div><button class="btn sm ghost" data-act="replay" title="Проиграть анимации первого экрана">${icon('play', 14)}Анимация</button><a class="btn sm" id="b-open" target="_blank" rel="noopener" href="${B.localUrl || '#'}" ${B.localUrl ? '' : 'hidden'}>${icon('ext', 14)}Открыть</a></div>
<div class="stage" id="b-stage"><div class="frame-wrap" id="b-fw"><iframe id="b-frame" title="Предпросмотр сайта" sandbox="allow-scripts allow-modals allow-popups allow-forms"></iframe></div></div></div></div>`;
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

const schedulePreview = debounce(() => preview(), 160);
// Первый показ с анимациями, дальше без них, чтобы правки не дёргали страницу
// Предпросмотр живёт в песочнице без доступа к программе (в сайте чужие тексты с карт),
// поэтому прокрутку он сообщает сам через postMessage, а мы возвращаем её после перерисовки.
let previewY = 0;
window.addEventListener('message', (e) => {
  const fr = document.getElementById('b-frame');
  if (fr && e.source === fr.contentWindow && typeof e.data?.vScroll === 'number') previewY = e.data.vScroll;
});
const scrollKeeper = (y) => `<script>(function(){var y=${Math.max(0, Math.round(Number(y) || 0))};function go(){if(y)scrollTo({top:y,behavior:'instant'})}if(document.readyState==='complete')go();else addEventListener('load',go);var t=0;addEventListener('scroll',function(){if(t)return;t=setTimeout(function(){t=0;parent.postMessage({vScroll:scrollY},'*')},80)},{passive:true});` +
  // srcdoc берёт адрес у страницы программы, поэтому ссылка «#цены» или отправка формы грузили бы в рамку саму Витрину.
  // Якоря прокручиваем сами, формы не отправляем (сайт сам открывает мессенджер в новом окне).
  `addEventListener('click',function(e){if(e.defaultPrevented)return;var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(/^(tel:|mailto:|sms:)/i.test(h))return;if(/^https?:/i.test(h)&&a.target==='_blank')return;e.preventDefault();if(h.charAt(0)==='#'){var id=h.slice(1),el=id&&document.getElementById(id);if(el)el.scrollIntoView({behavior:'smooth'});else scrollTo({top:0,behavior:'smooth'})}else if(/^https?:/i.test(h))window.open(h,'_blank','noopener')});` +
  `addEventListener('submit',function(e){e.preventDefault()})})()</` + `script>`;
function preview(replay = false) {
  const fr = $('#b-frame');
  if (!fr) return;
  const still = B.renders > 0 && !replay;
  if (replay || !B.renders) previewY = 0;
  const html = renderSite({ ...B.cfg, _preview: still });
  const keep = scrollKeeper(previewY);
  fr.srcdoc = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, keep + '</body>') : html + keep;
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
  p.innerHTML = { data: paneData, design: paneDesign, blocks: paneBlocks, pub: panePub }[B.tab]();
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
<div class="grp"><div class="row b-grp-h"><h3>Услуги и цены <span class="muted">${sv.length}</span></h3><div class="seg"><button data-act="list-mode" data-v="0" class="${B.listMode ? '' : 'on'}">Строками</button><button data-act="list-mode" data-v="1" class="${B.listMode ? 'on' : ''}">Текстом</button></div></div>
${fromMaps ? `<p class="b-hint">Позиции и цены взяты с карточки на картах. Поправьте, если что-то устарело.</p>` : `<p class="b-hint">Показаны примеры для ниши. Укажите свои позиции и цены перед публикацией.</p>`}
${services}
<div class="row"><button class="btn sm" data-act="row-add" data-list="services">${icon('plus', 14)}Добавить позицию</button>${sv.length ? `<button class="btn sm ghost" data-act="svc-clear">${icon('trash', 14)}Очистить</button>` : ''}</div></div>
<div class="grp"><h3>Фотографии</h3>${photosBlock()}</div>
<div class="grp"><h3>Преимущества</h3><div class="list-rows">${(c.features || []).map((s, i, a) => `<div class="b-row2" data-list="features" data-i="${i}"><div class="b-row2-1"><input class="inp" data-f="t" value="${esc(s.t)}" placeholder="Коротко">${moveBtns('features', i, a.length)}${delBtn('features', i)}</div><input class="inp" data-f="d" value="${esc(s.d)}" placeholder="Пояснение"></div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="features">${icon('plus', 14)}Добавить</button></div></div>
<div class="grp"><h3>О заведении</h3>${area('about.0', 'Первый абзац', 3)}${area('about.1', 'Второй абзац', 3)}</div>
<div class="grp"><h3>Шаги записи</h3><div class="list-rows">${(c.steps || []).map((s, i, a) => `<div class="b-row2" data-list="steps" data-i="${i}"><div class="b-row2-1"><input class="inp" data-f="t" value="${esc(s.t)}" placeholder="Шаг">${moveBtns('steps', i, a.length)}${delBtn('steps', i)}</div><input class="inp" data-f="d" value="${esc(s.d)}" placeholder="Пояснение"></div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="steps">${icon('plus', 14)}Добавить шаг</button></div></div>
<div class="grp"><h3>Бегущая строка</h3><div class="field"><label for="f-mq">Слова через запятую</label><input class="inp" id="f-mq" data-act-input="marquee" value="${esc((c.marquee || []).join(', '))}"></div></div>
<div class="grp"><h3>Контакты</h3>${inp('phone', 'Телефон')}${inp('address', 'Адрес')}${inp('city', 'Город')}
<div class="lbl">Часы работы</div><div class="list-rows">${(c.hours || []).map((h, i) => `<div class="lr hours" data-list="hours" data-i="${i}"><input class="inp" data-f="d" value="${esc(h.d)}" placeholder="Пн–Пт"><input class="inp" data-f="t" value="${esc(h.t)}" placeholder="10:00–21:00">${delBtn('hours', i)}</div>`).join('')}</div><div><button class="btn sm" data-act="row-add" data-list="hours">${icon('plus', 14)}Добавить строку</button></div>
${inp('socials.whatsapp', 'WhatsApp', 'номер, например 79001234567')}${inp('socials.telegram', 'Telegram', 'имя без @')}${inp('socials.max', 'MAX', 'ссылка')}${inp('socials.vk', 'ВКонтакте', 'ссылка')}${inp('email', 'Почта')}${inp('reviewsUrl', 'Ссылка на отзывы', 'https://yandex.ru/maps/org/…')}${inp('yandexUrl', 'Карточка в Яндекс Картах', 'https://yandex.ru/maps/org/…')}${inp('dgisUrl', 'Карточка в 2ГИС', 'https://2gis.ru/…/firm/…')}</div>`;
}

function photosBlock() {
  const ph = B.cfg.photos || [];
  const hero = B.cfg.theme.heroImage || ph[0] || '';
  return `<p class="b-hint">Первое фото идёт на первый экран, второе в блок «О нас», остальные в галерею. Без фото шаблон рисует иллюстрацию.</p>
<div class="b-photos">${ph
    .map((u, i) => `<div class="b-photo${u === hero ? ' hero' : ''}"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.classList.add('err')"><div class="b-photo-a"><button class="ibtn" data-act="ph-hero" data-i="${i}" title="На первый экран">${icon('star', 14)}</button>${moveBtns('photos', i, ph.length)}${delBtn('photos', i)}</div>${u === hero ? '<span class="b-photo-t">Первый экран</span>' : ''}</div>`)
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
<div class="color-row"><input type="color" id="accent-in" value="${isHex(t.accent) ? t.accent : PALETTES.find((p) => p.id === t.palette)?.accent || '#000000'}" aria-label="Свой акцентный цвет"><span class="sec" style="font-size:13px;flex:1">Свой цвет акцента</span>${t.accent ? `<button class="btn sm ghost" data-act="accent-reset">Сбросить</button>` : ''}</div></div>
<div class="grp"><h3>Шрифты</h3><div class="fonts">${fonts.map((f) => `<button data-act="set" data-k="font" data-v="${f.id}" class="${t.font === f.id ? 'on' : ''}"><span>${esc(f.name)}</span>${t.font === f.id ? icon('check', 14) : ''}</button>`).join('')}</div></div>
<div class="grp"><h3>Скругления</h3><div class="seg">${RADII.map((r) => `<button data-act="set" data-k="radius" data-v="${r.id}" class="${t.radius === r.id ? 'on' : ''}">${r.name}</button>`).join('')}</div></div>
<div class="grp"><h3>Кнопки</h3><div class="seg">${BUTTONS.map((r) => `<button data-act="set" data-k="button" data-v="${r.id}" class="${t.button === r.id ? 'on' : ''}">${r.name}</button>`).join('')}</div></div>`;
}
const NICHE_NAMES = { barber: 'барбершоп', nails: 'маникюр', beauty: 'салон', cafe: 'кафе', bakery: 'пекарня', fitness: 'фитнес', yoga: 'йога', auto: 'автосервис', generic: 'любая ниша' };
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
<div class="grp"><h3>Подпись на демо</h3>${check('meta.ribbon', 'Плашка «Демо-версия» сверху')}${inp('meta.author', 'Ваше имя', 'Тимур')}${inp('meta.authorContact', 'Как с вами связаться', '@telegram или телефон')}</div>
<div class="pub-box"><b style="font-weight:500">Куда выложить</b>
<div class="row"><button class="btn" data-act="save-local">${icon('check')}Сохранить локально</button><a class="btn" href="/api/leads/${B.id}/demo/html" ${l.demo?.config || B.localUrl ? '' : 'hidden'}>${icon('download')}Скачать HTML</a></div>
<button class="btn pri" data-act="publish" ${B.busy ? 'disabled' : ''}>${icon('upload')}Опубликовать на Vercel</button>
${hasTok ? '' : `<p class="muted" style="font-size:12px;line-height:16px">Нужен токен Vercel, добавьте его в <a href="#/settings?s=sites" data-act="to-settings" style="color:var(--accent)">настройках</a>. Токен создаётся в Vercel: Account Settings, Tokens.</p>`}
${B.published ? `<div class="link-line"><span>${esc(B.published)}</span><button class="ibtn" data-act="copy-pub" title="Копировать">${icon('copy', 14)}</button><a class="ibtn" href="${esc(B.published)}" target="_blank" rel="noopener" title="Открыть">${icon('ext', 14)}</a></div>` : l?.demo?.publishedUrl ? '<p class="muted small">Старая ссылка сохранена в истории, но не подтверждена. Опубликуйте заново, чтобы получить публичную ссылку.</p>' : ''}</div>
<div class="pub-box"><b style="font-weight:500">Дальше</b><p class="sec" style="font-size:13px;line-height:20px">Когда ссылка готова, вернитесь к карточке: сообщение владельцу подставит её само.</p><button class="btn" data-act="to-msg">${icon('send')}Перейти к сообщению</button></div>`;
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
  stateLabel();
  if (redrawPane) drawPane();
  schedulePreview();
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'accent-in') {
    B.cfg.theme.accent = t.value;
    return touch();
  }
  if (t.id === 'ph-new') return;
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
    if (o && B.localUrl) { o.href = B.localUrl; o.hidden = false; }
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
  switch (act) {
    case 'back': return back();
    case 'btab': B.tab = v; $('#b-pane').scrollTop = 0; drawPane(); return;
    case 'dev': B.device = v; $$('[data-act=dev]').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); fit(); return;
    case 'replay': preview(true); return;
    case 'style': {
      const [layout, palette, font] = B.styles[Number(v)];
      const tpl = templateFor(layout);
      Object.assign(t, { layout, palette, font, radius: tpl.radius, button: tpl.button, accent: '' });
      return touch(true);
    }
    case 'set': t[b.dataset.k] = v; B.autoWhy = ''; return touch(true);
    case 'mood': {
      // спокойный: родные спокойные палитра и шрифт шаблона; яркий: как было раньше у шаблона
      B.autoWhy = '';
      const tpl = templateFor(t.layout || B.cfg.kind);
      const cm = CALM[tpl.id] || CALM.generic;
      if (v === 'calm') Object.assign(t, { mood: 'calm', palette: cm.pals[0], font: cm.fonts[0], radius: tpl.radius === 'round' ? 'soft' : tpl.radius, button: tpl.button === 'pill' ? 'solid' : tpl.button, accent: '' });
      else Object.assign(t, { mood: 'bright', palette: tpl.palette, font: tpl.font, radius: tpl.radius, button: tpl.button, accent: '' });
      B.styles = styleOptions(B.cfg);
      drawPane();
      return touch(true);
    }
    case 'tpl': {
      B.autoWhy = '';
      const tpl = TEMPLATES.find((x) => x.id === v);
      // своя палитра и шрифт шаблона, если текущие ему не подходят
      const pal = PALETTES.find((p) => p.id === t.palette);
      if (moodOf(t) === 'calm') {
        const cm = CALM[v] || CALM.generic;
        Object.assign(t, { layout: v, palette: cm.pals[0], font: cm.fonts[0], radius: tpl.radius === 'round' ? 'soft' : tpl.radius, button: tpl.button === 'pill' ? 'solid' : tpl.button });
        B.styles = styleOptions(B.cfg);
      } else {
        Object.assign(t, { layout: v, font: tpl.font, radius: tpl.radius, button: tpl.button });
        if (!pal?.kinds?.includes(tpl.kind) && !pal?.kinds?.includes(B.cfg.kind)) t.palette = tpl.palette;
      }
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
        Object.assign(B.cfg.theme, theme);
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
      location.hash = '#/settings?s=sites';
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
