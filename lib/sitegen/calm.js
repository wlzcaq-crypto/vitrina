// Спокойный стиль сайта (theme.mood = 'calm', по умолчанию): общая основа.
// Без градиентов, свечений, теней, стекла, 3D, эмодзи и меток с номерами над заголовками.
// Движение спокойное и своё у каждой ниши: таблица MOTION, стили motionCss, запуск в LOOK_SCRIPT.
// Лицо каждой ниши (первый экран, прайс, фирменная деталь, свои стили) лежит в looks.js.
import { esc, num, img, stars, reviewsWord } from './html.js';
import { quotesHtml } from './quotes.js';
import { PLACE_MOTION } from './place-theme.js';
import { shapeOf } from './layouts.js';
import { HAIR_SCRIPT } from './hair.js';

// ── чистка общих стилей от эффектов ──
// Убирает из CSS градиенты, тени, свечения, размытие и бесконечные анимации, остальное оставляет как есть.
export function calmCss(css) {
  return String(css)
    .replace(/box-shadow:[^;}]+/g, 'box-shadow:none')
    .replace(/text-shadow:[^;}]+/g, 'text-shadow:none')
    .replace(/(-webkit-)?backdrop-filter:[^;}]+/g, '$1backdrop-filter:none')
    .replace(/filter:[^;}]*(drop-shadow|blur)[^;}]*/g, 'filter:none')
    .replace(/background(-image)?:[^;}]*gradient\([^;}]*/g, (m) => (/^background-image/.test(m) ? 'background-image:none' : 'background:transparent'))
    .replace(/animation:[^;}]*infinite[^;}]*/g, 'animation:none');
}

// Убирает из готовой разметки следы ярких эффектов: 3D-наклон, стекло, светящиеся рамки, «северное сияние»
export function calmHtml(html) {
  return String(html)
    // эффекты яркого стиля не нужны (своё движение в motionCss), цифры не «накручиваются»
    .replace(/\sdata-r(?=[\s>])(\sstyle="--i:\d+")?/g, '')
    .replace(/\sdata-count="[^"]*"/g, '')
    .replace(/ reveal-img/g, '')
    // цена не рвётся посреди числа
    .replace(/(class="[^"]*\bprice\b[^>]*>)([^<]*)/g, (m, tag, t) => tag + t.replace(/(\d) (?=\d{3}(?!\d))/g, '$1&nbsp;').replace(/ ₽/g, '&nbsp;₽'))
    // в форме заявки без нумерации разделов: это не последовательность
    .replace(/(<button type="button" class="sp-cat[^>]*>)<em>[^<]*<\/em>/g, '$1')
    .replace(/(<small>[^<]*) · /g, '$1, ')
    .replace(/\sdata-tilt(="[^"]*")?/g, '')
    .replace(/<div class="aur"[^>]*>(?:<i><\/i>)*<\/div>/g, '')
    .replace(/class="([^"]*)"/g, (m, cls) => {
      const out = cls.split(/\s+/).filter((k) => k && !['glass', 'gb', 'sheen', 'spot'].includes(k));
      return `class="${out.join(' ')}"`;
    });
}

// ───────── общие детали ─────────
export const shortHours = (t = '') => String(t).replace(/(\d{2}):00/g, '$1');

export function calmHead(X, key, side = '') {
  return `<div class="sec-head"><h2 class="h2">${esc(X.title(key))}</h2>${side}</div>`;
}

// Название на первом экране. data-fill: скрипт растягивает его на всю ширину колонки (короткое крупнее, длинное мельче)
export const title = (X, cls = '', max = 420) => `<h1 class="nm ${cls}" data-fill="${max}">${esc(X.c.name)}</h1>`;

export function actions(X, { ghost = true } = {}) {
  const { c, tel } = X;
  const second = !ghost ? '' : tel ? `<a class="btn ghost" href="${tel}"><span class="tn">${esc(c.phone)}</span></a>` : c.sections.services && c.services.length ? '<a class="btn ghost" href="#services">Цены</a>' : '';
  return `<div class="acts"><a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}</a>${second}</div>`;
}

// Факты о заведении: только то, что есть в данных
export function facts(X, cls = '', { place = true } = {}) {
  const { c } = X;
  const h0 = c.hours?.[0];
  const rows = [];
  if (h0) rows.push(`<div><dt>${esc(h0.d || 'Часы работы')}</dt><dd><span class="tn">${esc(h0.t)}</span><small class="open" data-open></small></dd></div>`);
  if (c.rating) rows.push(`<div><dt>${esc(c.sourceLabel ? 'На ' + c.sourceLabel : 'Оценка')}</dt><dd><a href="#rating"><span class="tn">${num(c.rating)}</span>${c.reviews ? `<small>${c.reviews} ${reviewsWord(c.reviews)}</small>` : ''}</a></dd></div>`);
  if (place && c.address) rows.push(`<div><dt>${esc(c.city || 'Адрес')}</dt><dd><a href="#contacts">${esc(c.address)}</a></dd></div>`);
  return rows.length ? `<dl class="fx ${cls}">${rows.join('')}</dl>` : '';
}

export const pic = (X, src, cls = '', alt = '', eager = false) => (src ? `<figure class="ph ${cls}">${img(src, alt || X.c.name, { eager })}</figure>` : '');

// Доводы без повтора рейтинга: он показан отдельно
export function featureList(c) {
  let f = (c.features || []).filter((x) => x && x.t);
  if (c.rating) f = f.filter((x) => !/^рейтинг\s*\d/i.test(x.t) && !/^\d[.,]\d$/.test(String(x.t).trim()) && !/оценк|отзыв/i.test(x.d || ''));
  return f;
}

// ───────── общие блоки ─────────
export const CALM_SEC = {
  // доводы: один крупно, остальные строками
  features(X) {
    const f = featureList(X.c);
    if (!f.length) return '';
    const [main, ...rest] = f;
    return `<section id="features" class="sec sec-features"><div class="wrap">${calmHead(X, 'features')}<div class="fe fv-${shapeOf(X.T.tpl.id).features}">
<div class="fe-main"><p class="fe-big">${esc(main.t)}</p>${main.d ? `<p>${esc(main.d)}</p>` : ''}</div>
<ul class="fe-list">${rest.map((x) => `<li><h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</li>`).join('')}</ul>
</div></div></section>`;
  },
  about(X) {
    const { c } = X;
    const paras = (c.about || []).filter((p) => String(p || '').trim());
    if (!paras.length) return '';
    const am = c.amenities?.length ? `<p class="ab-am"><span>Есть на месте</span>${c.amenities.map(esc).join(', ')}</p>` : '';
    return `<section id="about" class="sec sec-about${X.aboutSrc ? ' has-ph' : ''}"><div class="wrap ab"><div class="ab-t">${calmHead(X, 'about')}<p class="ab-lead">${esc(paras[0])}</p>${paras.slice(1).map((p) => `<p>${esc(p)}</p>`).join('')}${am}</div>${pic(X, X.aboutSrc, 'ab-ph')}</div></section>`;
  },
  rating(X, link = '') {
    const { c } = X;
    if (!c.rating) return '';
    const n = c.reviews || 0;
    const where = esc(c.sourceLabel || 'картах');
    const q = quotesHtml(c);
    return `<section id="rating" class="sec sec-rating"><div class="wrap"><div class="ra ra-${shapeOf(X.T.tpl.id).rating}"><p class="ra-n tn">${num(c.rating)}</p><div class="ra-t">${stars(c.rating, 24)}<p class="ra-b">${n ? `${n} ${reviewsWord(n)} на ${where}` : `Оценка на ${where}`}</p><p>${q ? 'Ниже слова гостей. Остальные отзывы открыты на карте.' : 'Отзывы открыты, их можно прочитать на карте.'}</p>${link ? `<a class="link" href="${link}" target="_blank" rel="noopener">Читать отзывы</a>` : ''}</div></div></div>${q ? `<div class="wrap">${q}</div>` : ''}</section>`;
  },
};

// Галерея: раскладка задаётся классом, картинка открывается на весь экран (LOOK_SCRIPT)
export function calmGallery(X, list, v) {
  const nav = v === 'strip' ? `<div class="gal-nav"><button type="button" data-prev aria-label="Назад">${X.icons.prev}</button><button type="button" aria-label="Вперёд">${X.icons.next}</button></div>` : '';
  const max = v === 'stack' ? 3 : v === 'strip' ? 12 : 9;
  const fig = (u, i) => `<figure class="ph" data-drop><button type="button" class="zoom" data-zoom aria-label="Открыть фото ${i + 1}">${img(u, `${X.c.name}, фото ${i + 1}`, { drop: true })}</button></figure>`;
  const figs = list.slice(0, max).map(fig);
  const cols = figs.length === 2 || figs.length === 4 ? 2 : 3;
  const inner = v === 'masonry' ? Array.from({ length: cols }, (_, k) => figs.filter((_f, i) => i % cols === k).join('')).filter(Boolean).map((x) => `<div class="gl-col">${x}</div>`).join('') : figs.join('');
  const body = `<div class="gl gl-${v} n${Math.min(list.length, max)}${v === 'strip' ? ' gal-strip' : ''}">${inner}</div>`;
  const wide = v === 'strip' || v === 'stack';
  return `<section id="gallery" class="sec sec-gallery"><div class="wrap">${calmHead(X, 'gallery', nav)}${wide ? '' : body}</div>${wide ? body : ''}</section>`;
}

// Переменные палитры: для страницы и для контрастных блоков (класс flip)
const varsOf = (p) => `--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--accent:${p.accent};--on:${p.on};--at:${p.text};--deep:${p.deep};--soft:${p.soft};--line:${p.line};--glow:transparent;--glow2:${p.soft}`;

// ───────── движение ─────────
// Характер ниши: длительность, сдвиг текста, с какого края открываются фото и с какой прозрачности.
// Барбер и зал двигаются быстро и вбок, салон и шоурум медленно открывают кадр, йога только проявляется.
const MOTION = {
  ...PLACE_MOTION,
  barber: ['.6s', '14px', 'inset(0 100% 0 0)', 1],
  fitness: ['.5s', '12px', 'inset(0 100% 0 0)', 1],
  auto: ['.5s', '10px', 'inset(0 0 100% 0)', 1],
  nails: ['.9s', '16px', 'inset(100% 0 0 0)', 1],
  beauty: ['1.1s', '20px', 'inset(100% 0 0 0)', 1],
  cafe: ['.7s', '14px', 'inset(0 0 100% 0)', 1],
  bakery: ['.7s', '14px', 'inset(100% 0 0 0)', 1],
  yoga: ['1.6s', '8px', 'inset(0)', 0],
  ceiling: ['1s', '18px', 'inset(0 0 100% 0)', 1],
  furniture: ['.9s', '16px', 'inset(0 0 0 100%)', 1],
  repair: ['.6s', '12px', 'inset(100% 0 0 0)', 1],
  windows: ['.8s', '14px', 'inset(0 50%)', 1],
  relief: ['.9s', '16px', 'inset(0 100% 0 0)', 1],
  showroom: ['1.2s', '24px', 'inset(0 0 100% 0)', 1],
  master: ['.5s', '10px', 'inset(0 0 100% 0)', 1],
  clean: ['.8s', '12px', 'inset(0 100% 0 0)', 1],
  floor: ['.9s', '14px', 'inset(100% 0 0 0)', 1],
  garden: ['1.2s', '16px', 'inset(100% 0 0 0)', 1],
  flowers: ['1s', '20px', 'inset(100% 0 0 0)', 1],
  pets: ['.6s', '14px', 'inset(0 0 100% 0)', 1],
  photo: ['.4s', '0px', 'inset(50% 0)', 1],
  sauna: ['1.4s', '10px', 'inset(0)', 0],
  generic: ['.7s', '16px', 'inset(0 0 100% 0)', 1],
};
// Всё под .js:not(.still): без скрипта, в предпросмотре и на снимках страница сразу целая.
// prefers-reduced-motion гасит анимации в общих стилях, скрипт тогда блоки не прячет.
function motionCss(id) {
  const [t, y, clip, o] = MOTION[id] || MOTION.generic;
  const on = '.js:not(.still)';
  const first = `${on}:not(.sw) .hero`;
  return `
:root{--mt:${t};--my:${y};--mc:${clip};--mo:${o};--me:cubic-bezier(.23,1,.32,1)}
@keyframes mvUp{from{opacity:0;translate:0 var(--my)}}
@keyframes mvSettle{from{scale:1.09}}
@keyframes mvDrift{from{translate:0 -4%}to{translate:0 4%}}
@keyframes mvFade{from{opacity:0}}
@keyframes mvBreath{50%{scale:1.035}}
/* первый экран: название, потом остальное по очереди, фото плавно встаёт на место */
${first} .nm{animation:mvUp var(--mt) var(--me) .05s backwards}
${first} :is(.tag,.sub){animation:mvUp var(--mt) var(--me) .2s backwards}
${first} :is(.acts,.fx,.sl-n){animation:mvUp var(--mt) var(--me) .34s backwards}
${first} .ph img{animation:mvSettle 2.2s var(--me) backwards}
/* ниже по странице: блок появляется, когда до него долистали */
.mv{opacity:0;translate:0 var(--my);transition:opacity var(--mt) var(--me) calc(var(--mi,0)*70ms),translate var(--mt) var(--me) calc(var(--mi,0)*70ms)}
.mv.in{opacity:1;translate:none}
/* рамка в цвет палитры стоит сразу, фото открывается внутри неё: сам наблюдаемый блок не обрезаем, иначе он «не виден» */
.mv-ph>*{opacity:var(--mo);clip-path:var(--mc);transition:opacity var(--mt) var(--me),clip-path calc(var(--mt)*1.35) var(--me) calc(var(--mi,0)*90ms)}
.mv-ph.in>*{opacity:1;clip-path:inset(0)}
/* фото чуть плывёт внутри рамки вместе с прокруткой */
@supports (animation-timeline:view()){
  ${on} :is(.ab-ph,.dir-ph,.gl-stack .ph) img{scale:1.1;animation:mvDrift linear both;animation-timeline:view()}
}
${on} .gl .zoom img{transition:scale .7s var(--me),filter .25s}
${on} .gl .zoom:hover img{scale:1.035}
${on} .br:not(.in,.hold,.out) .br-o{animation:mvBreath 9s ease-in-out infinite}
${on} :is(dialog.lb,dialog.full)[open]{animation:mvFade .35s var(--me)}
@supports (interpolate-size:allow-keywords){
  ${on} .dir{interpolate-size:allow-keywords}
  ${on} .dir::details-content{block-size:0;overflow:clip;transition:block-size .5s var(--me),content-visibility .5s allow-discrete}
  ${on} .dir[open]::details-content{block-size:auto}
}
@media print{.mv,.mv-ph>*{opacity:1!important;translate:none!important;clip-path:none!important}}`;
}

// ───────── стили: идут после очищенных общих стилей ─────────
export function calmStyles(T) {
  return `${motionCss(T.tpl.id)}
:root{${varsOf(T.pal)};--g:clamp(20px,4vw,56px);--gap:clamp(28px,5vw,88px)}
.flip{${varsOf(T.flip)};color-scheme:${T.flip.mode}}
body::after,.prog,.cglow,.aur,.fchip,.bb-beam,.btn::after,.ft::before{display:none!important}
html{scroll-behavior:auto;scroll-padding-top:76px}
body{font-size:17px;line-height:1.55}
/* цифры шрифта как есть: моноширинные разъезжаются в узких гарнитурах */
.tn,.price,.hours,.steps li::before,.sp-it .price,.chip{font-variant-numeric:normal}
.wrap{width:min(1360px,100% - var(--g)*2)}
.sec,.sec+.sec,.sec.band+.sec,.sec+.sec.band,.mq+.sec,.sec-booking+.sec,.sec+.sec-booking{padding:clamp(72px,9vw,140px) 0;background:var(--bg);color:var(--ink)}
/* два блока подряд на одном фоне: отступ не удваиваем */
.sec:not(.flip)+.sec:not(.flip),.flip+.flip{padding-top:0}
.sec-head{align-items:flex-end;margin-bottom:clamp(32px,4.5vw,68px)}
.sec-head>p{font-size:16px;color:var(--muted);max-width:26em;padding-bottom:.4em}
.h2{font-size:calc(clamp(38px,5.6vw,88px)*var(--fs));line-height:1;letter-spacing:var(--dls);max-width:14ch}
a.link,.link{color:inherit;border-bottom:1px solid currentColor;font-weight:500}
.link:hover{gap:8px;border-bottom-color:transparent}
.link svg{display:none}

/* кнопки */
.btn{min-height:54px;padding:0 28px;border-radius:var(--rb);transition:background-color .18s,color .18s,border-color .18s,transform .16s var(--me)}
.btn,.tab,.chip,.op button,.ms-c,.sp-cat,.sp-it,.zoom{-webkit-tap-highlight-color:transparent}
/* нажатие чувствуется: кнопка чуть поддаётся под пальцем */
:is(.btn,.tab,.chip,.op button,.ms-c,.sp-cat,.msg a,.gal-nav button):active{transform:scale(.97)}
:is(.tab,.chip,.op button,.ms-c,.sp-cat,.msg a){transition:background-color .18s,color .18s,border-color .18s,transform .16s var(--me)}
.btn svg{display:none}
.bf-send .btn svg,.msg a svg,.bk-list a svg,.mbar .btn svg{display:inline-block}
.btn.primary{background:var(--accent);color:var(--on);border-color:var(--accent)}
.btn.primary:hover{background:var(--ink);border-color:var(--ink);color:var(--bg);transform:none}
.btn.ghost{border-color:currentColor}
.btn.ghost:hover{transform:none;background:var(--ink);color:var(--bg);border-color:var(--ink)}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}

/* шапка */
.hd{background:var(--bg);border-bottom:0}
.hd-in{height:76px}
.nav{gap:30px;font-size:16px}
.nav a{opacity:1;white-space:nowrap}
.hd .btn{flex:none}
.nav a::after{display:none}
.nav a:hover{text-decoration:underline;text-underline-offset:7px;text-decoration-thickness:1px}
.brand{font-size:calc(24px*var(--fs))}
.menu-btn{border-radius:var(--rb)}
.ribbon{background:var(--soft);color:var(--ink)}
.ribbon span{min-width:0;overflow-wrap:anywhere}

/* первый экран */
.nm{display:block;line-height:.92;letter-spacing:var(--dls);font-size:calc(clamp(52px,10vw,160px)*var(--fs));text-wrap:balance;overflow-wrap:break-word}
.tag{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(24px,2.5vw,38px)*var(--fs));line-height:1.16;text-wrap:balance}
.nm+.tag{margin-top:.5em}
.sub{margin-top:14px;color:var(--muted);max-width:36em}
.kn{color:var(--muted);font-size:17px}
.ph{margin:0;background:var(--soft);border-radius:var(--r)}
.fx{display:grid;gap:16px;margin:0}
.fx>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:20px}
.fx dt{color:var(--muted);font-size:15px}
.fx dd{font-weight:500;min-width:0;overflow-wrap:anywhere}
.fx dd small{display:block;font-size:14px;font-weight:400;color:var(--muted)}
.fx dd a:hover{text-decoration:underline;text-underline-offset:4px}
.fx .open,.ct-row .open{display:flex}
.fx .open:empty{display:none}
.open.is-open::before{animation:none;box-shadow:none}

/* прайс: общие строки */
.svc-row::before{display:none}
.svc-row{border-color:var(--line);transition:none;justify-content:space-between}
.svc-row:hover .svc-n{color:inherit;text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px}
.svc-l{max-width:none}
.svc-cat{border:0;padding:0}
.svc-d{font-size:15px;color:var(--muted)}
.leader{border:0}
.svc-row .price{font-weight:500}
.add-i{border-radius:50%;border-color:var(--ink);color:var(--ink)}
[data-add]:hover .add-i{transform:none;background:var(--ink);color:var(--bg);border-color:var(--ink)}
.added{animation:none}
.tab{border-radius:var(--rb);border-color:var(--ink);min-height:46px;font-size:16px}
.tab[aria-selected=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.split-g{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:12px var(--gap);}
.split-g+.split-g{margin-top:clamp(44px,5vw,80px)}
.split-g .svc-cat{font-size:calc(clamp(24px,2.4vw,36px)*var(--fs));line-height:1.1}
.split-g li:last-child{border-bottom:0}
.split-g .svc-row{padding:15px 0}
.split-g li:first-child{padding-top:4px}

/* доводы */
.fe{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap)}
.fe-big{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(56px,7.6vw,124px)*var(--fs));line-height:.94;text-wrap:balance}
.fe-big+p{margin-top:20px;font-size:clamp(18px,1.6vw,22px);max-width:24em}
.fe-list li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 32px;align-items:baseline}
.fe-list h3{font-size:calc(clamp(24px,2.3vw,36px)*var(--fs));line-height:1.1}
.fe-list p{color:var(--muted)}

/* о заведении */
.ab{display:grid;gap:var(--gap)}
.has-ph .ab{grid-template-columns:minmax(0,7fr) minmax(0,5fr);align-items:end}
.ab-lead{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(24px,2.6vw,40px)*var(--fs));line-height:1.22;text-wrap:pretty;max-width:24em}
.ab-t p+p{margin-top:22px;max-width:34em}
.ab-am{color:var(--muted)}
.ab-am span{display:block;font-size:15px}
.ab-ph{aspect-ratio:4/5}

/* рейтинг */
.ra{display:grid;grid-template-columns:auto minmax(0,1fr);gap:clamp(24px,5vw,80px);align-items:end}
.ra-n{font-family:var(--fd);font-weight:var(--dw);letter-spacing:-.04em;font-size:calc(clamp(120px,19vw,300px)*var(--fs));line-height:.78}
.ra-t{max-width:30em}
.rv-l{margin-top:clamp(44px,6vw,92px);gap:clamp(28px,4vw,64px)}
.rv blockquote{font-size:clamp(18px,1.5vw,22px);line-height:1.45}
.ra-t>p{color:var(--muted)}
.ra-t .ra-b{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);color:var(--ink);font-size:calc(clamp(24px,2.6vw,40px)*var(--fs));line-height:1.15;margin:14px 0 8px}
.ra-t .link{display:inline-block;margin-top:18px}
.stars{filter:none;color:var(--at)}

/* фотографии */
.zoom{display:block;width:100%;height:100%;padding:0;border:0;background:none;cursor:zoom-in}
.zoom img{width:100%;height:100%;object-fit:cover}
.ph>.zoom{position:absolute;inset:0}
.gl .ph,.sec-gallery figure:hover{box-shadow:none}
figure.ph:hover img{transform:none}
.gal-nav button{border-color:var(--ink);background:transparent}
.gal-nav button:hover{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.gl-strip{perspective:none;--pad:max(var(--g),calc((100% - 1360px)/2));gap:clamp(8px,1vw,16px)}
.gal-strip.gl-strip figure{width:auto;height:clamp(300px,42vw,580px);aspect-ratio:4/5;border-radius:var(--r)}
.gal-strip.gl-strip figure:nth-child(3n+1){aspect-ratio:3/2}
.gl-mosaic{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:clamp(8px,1vw,16px)}
.gl-mosaic .ph{grid-column:span 4;aspect-ratio:1}
.gl-mosaic .ph:first-child{grid-column:span 8;aspect-ratio:auto}
.gl-mosaic.n2 .ph,.gl-mosaic.n2 .ph:first-child{grid-column:span 6;aspect-ratio:4/3}
.gl-mosaic.n4 .ph:nth-child(3),.gl-mosaic.n4 .ph:nth-child(4),.gl-mosaic.n7 .ph:nth-child(n+6),.gl-mosaic.n9 .ph:nth-child(3),.gl-mosaic.n9 .ph:nth-child(4),.gl-mosaic.n6 .ph:nth-child(3),.gl-mosaic.n6 .ph:nth-child(4){grid-column:span 6;aspect-ratio:3/2}
.gl-mosaic.n6 .ph:nth-child(5){grid-column:span 4;aspect-ratio:1}
.gl-mosaic.n6 .ph:nth-child(6){grid-column:span 8;aspect-ratio:auto}
.gl-mosaic.n9 .ph:nth-child(n+5):nth-child(-n+6){grid-column:span 6;aspect-ratio:3/2}
/* колонки разной нарезки с общим нижним краем */
.gl-masonry{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:clamp(8px,1vw,16px);min-height:clamp(520px,58vw,860px)}
.gl-col{display:flex;flex-direction:column;gap:inherit}
.gl-col .ph{flex:4 1 0;min-height:0}
.gl-col:nth-child(even) .ph:first-child,.gl-col:nth-child(odd) .ph:last-child:not(:first-child){flex-grow:6}
/* вразбежку, как разворот журнала */
.gl-offset{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:clamp(12px,2vw,32px)}
.gl-offset .ph{grid-column:span 5;aspect-ratio:4/5;align-self:end}
.gl-offset .ph:nth-child(4n+1){grid-column:span 7;aspect-ratio:3/2}
.gl-offset .ph:nth-child(4n+3){grid-column:2/span 4;aspect-ratio:4/5;align-self:start}
.gl-offset .ph:nth-child(4n+4){grid-column:span 7;aspect-ratio:3/2;align-self:start}
.gl-offset.n3 .ph:nth-child(3),.gl-offset.n5 .ph:nth-child(5),.gl-offset.n7 .ph:nth-child(7){grid-column:4/-1;aspect-ratio:3/2}
dialog.lb{margin:auto;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;padding:0;background:#000;color:#fff}
dialog.lb img{width:100%;height:100%;object-fit:contain}
.lb button{position:absolute;display:grid;place-items:center;width:52px;height:52px;border:0;background:#000;color:#fff;cursor:pointer}
.lb-x{right:0;top:0}
.lb-p{left:0;bottom:0}
.lb-n{left:56px;bottom:0}

/* шаги: раскладки в layouts.js */
.steps li::after{display:none}
.steps li::before{content:counter(st);font-family:var(--fd);font-weight:var(--dw)}

/* форма заявки */
.bk-wrap{align-items:start;gap:var(--gap)}
.bk-lead{font-size:19px;color:inherit}
.bk-perks{gap:10px}
.bk-perks li{display:block;max-width:26em}
.bk-perks svg,.bf h3 svg{display:none}
.bk-call{border:0;margin-top:clamp(28px,3vw,44px);padding:0}
.bk-call a:hover{color:inherit;text-decoration:underline;text-underline-offset:6px}
.bf{background:var(--surface);border-radius:var(--r);border:0}
.bf select,.bf input{background-color:var(--bg);border-color:var(--line)}
.bf select{background-image:none}
.bf select:focus,.bf input:focus{border-color:var(--ink)}
.chip,.chips span,.sp-cat,.sp-pills .sp-cat{border-radius:var(--rs)}
.chip.on{background:var(--ink);color:var(--bg);border-color:var(--ink);transform:none}
.sp-cat{padding:14px 40px 14px 16px;background:transparent}
.sp-rows .sp-cat{grid-template-columns:1fr}
.sp-tiles .sp-cats{grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr))}
/* главная кнопка отправки своей строкой: надписи не ломаются пополам */
.bf-send .btn{white-space:nowrap;flex:1 1 auto}
.bf-send .btn.primary{flex-basis:100%}
.sp-pills .sp-cat small{padding:0;background:none;color:var(--muted)}
.sp-cat small,.sp-pills .sp-cat small,.sp-d,.sp-dn small,.bf-note,.ms-note{font-size:14px}
.ms-c small,.ms-nf{font-size:12.5px}
.sp-any-l{min-height:44px}
.sp-pills .sp-cat{padding:11px 16px}
.sp-cat:hover,.sp-cat:focus-visible,.ms-c:hover{transform:none;border-color:var(--ink)}
.sp-rows .sp-cat:hover,.sp-it:hover,.sp-it:focus-visible,.sp-done{background:var(--soft)}
.sp-it .price{color:inherit}
.sp-done,.sp-it:hover,.sp-back:hover,.ms-c.on{border-color:var(--ink)}
.sp-any{border-style:solid}
.sp-re,.sp-cat:hover .sp-go{color:inherit}
.ms-ph{background:var(--soft)}
.ms-c.on .ms-ph{outline:2px solid var(--ink)}
.ms-ph.any{color:var(--muted)}
.bf-order{border:0;border-radius:0;background:var(--bg);padding:20px}
.cart-fab{border-radius:var(--rb);animation:none}
.bf-ok i{animation:none}

/* контакты */
.ct{gap:var(--gap)}
.ct-row{border:0;padding:0;margin-bottom:clamp(22px,2.2vw,32px)}
.map-cr{font-size:12px}
.ct-info .h2{margin-bottom:0}
.ct-row .big{font-size:calc(clamp(24px,2.2vw,34px)*var(--fs))}
.ct-row a:not(.btn):hover{color:inherit;text-decoration:underline;text-underline-offset:5px}
.msg a:hover{background:var(--ink);color:var(--bg);border-color:var(--ink);text-decoration:none!important}
.hours tr.today td{color:inherit;font-weight:700}
.ct-map{border-radius:var(--r)}
.map-link{border-radius:var(--rb)!important}
.ct-map-noxy{display:grid}
.ct-map-noxy>.pt{position:absolute;inset:0;width:100%;height:100%}
.mq{border:0;background:var(--soft)}

/* подвал */
.ft{border-top:0;background:var(--ink);color:color-mix(in srgb,var(--bg) 76%,var(--ink));padding:clamp(48px,6vw,88px) 0 40px}
${T.turned ? `.ft{--ink:${T.flip.bg};--bg:${T.flip.ink}}\n` : ''}.ft .brand{color:var(--bg);font-size:calc(clamp(32px,5vw,72px)*var(--fs));line-height:1.15;margin-bottom:16px}
.ft-legal{margin-top:32px;font-size:13px;color:inherit;opacity:1;max-width:60em}
.mbar{background:var(--bg);border-radius:0;left:0;right:0;bottom:0;border-width:1px 0 0;padding:10px var(--g) max(10px,env(safe-area-inset-bottom))}

@media (hover:none){
  .btn.primary:hover{background:var(--accent);border-color:var(--accent);color:var(--on)}
  .btn.ghost:hover{background:transparent;color:inherit;border-color:currentColor}
}
/* мелкие ссылки: область нажатия больше самой надписи */
:is(.link,.ct-row .big,.ct-row a:not(.btn),.bk-call a){position:relative}
:is(a.link,.ct-row a.big,.bk-call a)::before{content:"";position:absolute;inset:-10px -4px}
.brand{padding-block:12px}
.ft .brand{padding:0}
@media (max-width:1100px){.nav{gap:20px;font-size:15px}}
@media (max-width:900px){
  .has-ph .ab,.fe{grid-template-columns:minmax(0,1fr)}
  .split-g{grid-template-columns:minmax(0,1fr)}
  .ab-ph{aspect-ratio:4/3}
  .hd-in{height:64px}
  .gl-mosaic[class] .ph:nth-child(n){grid-column:span 6;aspect-ratio:1}
  .gl-mosaic[class] .ph:first-child{grid-column:1/-1;aspect-ratio:4/3}
  .gl-mosaic.n2[class] .ph:nth-child(n),.gl-mosaic.n4[class] .ph:last-child,.gl-mosaic.n6[class] .ph:last-child,.gl-mosaic.n8[class] .ph:last-child{grid-column:1/-1;aspect-ratio:4/3}
}
@media (max-width:360px){.fx>div{grid-template-columns:minmax(0,1fr)!important;gap:2px}.dir-h{flex-wrap:wrap}}
@media (max-width:760px){
  body{font-size:17px}
  .sec,.sec+.sec,.sec.band+.sec,.sec+.sec.band,.mq+.sec,.sec-booking+.sec,.sec+.sec-booking{padding:72px 0}
  .acts .btn{flex:1 1 100%}
  .fe-list li{grid-template-columns:minmax(0,1fr)}
  .ra{grid-template-columns:minmax(0,1fr)}
  .gl-offset .ph:nth-child(n){grid-column:1/-1;aspect-ratio:4/3}
  .gl-offset .ph:nth-child(3n+2){grid-column:1/span 8;aspect-ratio:4/5}
  .gl-masonry{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));min-height:0}
  .gl-col{display:contents}
  .gl-masonry .ph{aspect-ratio:4/5}
  .gl-masonry:not(.n2,.n4,.n6,.n8) .gl-col:first-child .ph:first-child{grid-column:1/-1;aspect-ratio:1}
  .gal-strip.gl-strip figure{height:300px}
  body.has-mbar .cart-fab{bottom:92px}
}`;
}

// ───────── поведение спокойного стиля: каждая часть включается, только если есть её разметка ─────────
export const LOOK_SCRIPT = `(function(){
var d=document,root=d.documentElement,rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function $$(s,c){return Array.prototype.slice.call((c||d).querySelectorAll(s))}
var still=root.classList.contains('still');
/* появление при прокрутке: прячем только то, что ниже экрана, поэтому на глазах ничего не мигает */
if(!rm&&!still&&'IntersectionObserver' in window){
  var mo=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var el=e.target;mo.unobserve(el);el.classList.add('in');
    setTimeout(function(){el.classList.remove('mv','mv-ph','in');el.style.removeProperty('--mi')},9000)})},{rootMargin:'0px 0px -7% 0px'});
  var add=function(sel,cls){$$(sel).forEach(function(el){var r=el.getBoundingClientRect();if(!r.width||r.top<innerHeight||el.parentNode.closest('.mv,.mv-ph'))return;
    var k=0,p=el;while((p=p.previousElementSibling)&&k<5)k++;el.style.setProperty('--mi',k);el.classList.add(cls);mo.observe(el)})};
  add('.sec .h2,.fe-main,.fe-list li,.ab-t>p,.ra>*,.steps li,.svc-row,.sh-row>li,.ord-g>ul>li,.dir,.ct-row,.ct-map,.rv,.bf','mv');
  add('.sec .ph:not(.dir-ph,.br-c)','mv-ph')}
/* название во всю ширину: одной строкой, если выходит крупно, иначе по самому длинному слову */
function fill(){$$('[data-fill]').forEach(function(h){
  var room=h.clientWidth;if(!room)return;var fs=parseFloat(getComputedStyle(root).getPropertyValue('--fs'))||1,max=(+h.getAttribute('data-fill')||400)*fs,min=(innerWidth<760?54:104)*fs;
  h.style.fontSize='100px';h.style.whiteSpace='nowrap';var r=d.createRange();r.selectNodeContents(h);var one=r.getBoundingClientRect().width||1;
  var size=room*.992/one*100;
  if(size<min){var probe=d.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;white-space:nowrap';h.appendChild(probe);var w=1;h.firstChild.textContent.split(/\\s+/).forEach(function(x){probe.textContent=x;w=Math.max(w,probe.getBoundingClientRect().width)});probe.remove();
    size=Math.min(room*.98/w*100,(innerWidth<760?92:190)*fs);h.style.whiteSpace=''}
  h.style.fontSize=Math.max(26,Math.min(size,max)).toFixed(1)+'px'})}
fill();if(d.fonts)d.fonts.ready.then(fill);var ft;addEventListener('resize',function(){clearTimeout(ft);ft=setTimeout(fill,80)});

/* фото на весь экран */
var zs=$$('[data-zoom]');if(zs.length&&window.HTMLDialogElement){var lb=d.createElement('dialog'),cur=0;lb.className='lb';lb.setAttribute('aria-label','Фотографии');
  lb.innerHTML='<img alt=""><button type="button" class="lb-x" aria-label="Закрыть"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 5l14 14M19 5L5 19"/></svg></button><button type="button" class="lb-p" aria-label="Предыдущее фото"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="lb-n" aria-label="Следующее фото"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 5l7 7-7 7"/></svg></button>';
  d.body.appendChild(lb);var im=lb.querySelector('img');
  function live(){return zs.filter(function(z){return z.isConnected})}
  function go(n){var l=live();if(!l.length)return;cur=(n+l.length)%l.length;var s=l[cur].querySelector('img');im.src=s.src;im.alt=s.alt}
  zs.forEach(function(z){z.addEventListener('click',function(){go(live().indexOf(z));lb.showModal()})});
  lb.querySelector('.lb-p').onclick=function(){go(cur-1)};lb.querySelector('.lb-n').onclick=function(){go(cur+1)};
  lb.addEventListener('click',function(e){if(e.target===im||e.target.closest('.lb-x'))lb.close()});
  lb.addEventListener('keydown',function(e){if(e.key==='ArrowLeft')go(cur-1);if(e.key==='ArrowRight')go(cur+1)})}

/* маникюр: выбранный лак красит сайт и попадает в заявку */
$$('[data-lac]').forEach(function(b){b.addEventListener('click',function(){var v=b.getAttribute('data-lac').split(',');
  [root].concat($$('.flip')).forEach(function(el,i){el.style.setProperty('--accent',v[0]);el.style.setProperty('--on',v[1])});
  $$('[data-lac]').forEach(function(x){x.setAttribute('aria-pressed',x===b)});
  var o=d.querySelector('[data-lac-out]');if(o)o.textContent=b.getAttribute('data-name')+': добавим в заявку';
  var bf=d.querySelector('[data-bf]');if(bf){var h=bf.querySelector('[name=extra]');if(!h){h=d.createElement('input');h.type='hidden';h.name='extra';bf.appendChild(h)}h.value=b.getAttribute('data-name');bf.setAttribute('data-extra','Цвет')}})});

/* потолки, мебель, ремонт, окна: выбор меняет рисунок и попадает в заявку */
var ob=d.querySelector('[data-optbox]');if(ob){var gs=$$('[data-opts]',ob),oo=ob.querySelector('[data-opt-out]'),rs=$$('[data-range]',ob);
  /* всё выбранное одной строкой: под рисунком и в поле заявки */
  var tell=function(){var t=[];gs.forEach(function(y){$$('[aria-pressed=true]',y).forEach(function(x){t.push(x.getAttribute('data-name').toLowerCase())})});
    rs.forEach(function(r){if(r.rw)t.push(r.rw)});
    if(oo&&!oo.hasAttribute('data-t'))oo.setAttribute('data-t',oo.textContent);
    if(oo)oo.textContent=t.length?'В заявке: '+t.join(', '):oo.getAttribute('data-t');
    var bf=d.querySelector('[data-bf]'),f=bf&&bf.querySelector('[name=extra]');
    if(bf&&!f&&ob.hasAttribute('data-extra')){f=d.createElement('input');f.type='hidden';f.name='extra';bf.appendChild(f);bf.setAttribute('data-extra',ob.getAttribute('data-extra'))}
    if(f)f.value=t.join(', ')};
  /* ползунок: значение уходит в css-переменную, слова из data-words в подпись и заявку (data-quiet: только в подпись) */
  rs.forEach(function(r){var n=r.getAttribute('data-range'),ws=JSON.parse(r.getAttribute('data-words')||'[]'),ro=ob.querySelector('[data-range-out="'+n+'"]');
    r.addEventListener('input',function(){var v=+r.value,w=ws.filter(function(x){return v<=x[0]})[0];ob.style.setProperty('--'+n,v);if(!w)return;
      var s=w[1].replace('%',v);if(ro)ro.textContent=s;r.setAttribute('aria-valuetext',s);if(!r.hasAttribute('data-quiet')){r.rw=s.charAt(0).toLowerCase()+s.slice(1);tell()}})});
  /* видоискатель: резкость там, куда навели или нажали */
  $$('[data-focus]',ob).forEach(function(x){var go=function(e){var b=x.getBoundingClientRect();ob.style.setProperty('--fx',((e.clientX-b.left)/b.width*100).toFixed(1)+'%');ob.style.setProperty('--fy',((e.clientY-b.top)/b.height*100).toFixed(1)+'%')};
    x.addEventListener('pointermove',function(e){if(e.pointerType==='mouse')go(e)});x.addEventListener('pointerdown',go)});
  gs.forEach(function(g){var multi=g.hasAttribute('data-multi');$$('[data-opt]',g).forEach(function(b){b.addEventListener('click',function(){
    if(multi)b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');
    else{$$('[data-opt]',g).forEach(function(x){x.setAttribute('aria-pressed',x===b)});ob.setAttribute('data-'+g.getAttribute('data-opts'),b.getAttribute('data-opt'));var cl=b.getAttribute('data-color');if(cl)ob.style.setProperty('--pick',cl)}
    tell()})})});
  /* створка: открыта, закрыта, откинута */
  $$('[data-sash-b]',ob).forEach(function(b){b.addEventListener('click',function(){var o=b.classList.contains('open'),t=b.classList.contains('tilt');b.classList.toggle('open',t);b.classList.toggle('tilt',!o&&!t)})})}

${HAIR_SCRIPT}

/* йога: минута дыхания, вдох 4, задержка 4, выдох 6 */
var br=d.querySelector('[data-breath]');if(br){var bb=br.querySelector('button'),bo=br.querySelector('[data-breath-t]'),tm=[],on=false,idle=bo.textContent;
  function stop(){tm.forEach(clearTimeout);tm=[];on=false;br.className=br.className.replace(/ (in|hold|out)\\b/g,'');bo.textContent=idle;bb.textContent=bb.getAttribute('data-t')}
  function ph(c,t){br.className=br.className.replace(/ (in|hold|out)\\b/g,'')+' '+c;bo.textContent=t}
  bb.setAttribute('data-t',bb.textContent);
  bb.addEventListener('click',function(){if(on)return stop();on=true;bb.textContent='Остановить';var t=0;for(var i=0;i<4;i++){(function(t){tm.push(setTimeout(function(){ph('in','Вдох')},t),setTimeout(function(){ph('hold','Задержите')},t+4000),setTimeout(function(){ph('out','Выдох')},t+8000))})(t);t+=14000}tm.push(setTimeout(stop,t))})}

/* шоурум: фото первого экрана и меню во весь экран */
var sl=d.querySelector('[data-slides]');if(sl){var ims=$$('.sl-i',sl),tb=$$('[data-sl]',sl);
  function sh(n){ims.forEach(function(x,i){x.classList.toggle('on',i===n%ims.length)});tb.forEach(function(x,i){x.classList.toggle('on',i===n)})}
  /* сами сменяются раз в 6 секунд, пока человек не выбрал направление. Часы через кадры: так их видит и запись видео */
  var si=0,sa=performance.now(),sm=ims.length<2||rm||still;
  tb.forEach(function(b,i){b.addEventListener('pointerenter',function(){sm=true;sh(i)});b.addEventListener('focus',function(){sm=true;sh(i)})});
  if(!sm)requestAnimationFrame(function tick(){if(sm||!sl.isConnected)return;var t=performance.now();if(t-sa>6000){sa=t;if(sl.getBoundingClientRect().bottom>0)sh(++si%Math.max(ims.length,tb.length))}requestAnimationFrame(tick)})}
var mm=d.querySelector('dialog.full'),mb=d.querySelector('[data-full]');if(mm&&mb){mb.addEventListener('click',function(){mm.showModal()});mm.addEventListener('click',function(e){if(e.target.closest('a,.full-x'))mm.close()})}
})();`;
