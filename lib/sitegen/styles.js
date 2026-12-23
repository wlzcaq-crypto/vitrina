// «Три вида»: на демо клиент сам переключает оформление и выбирает, какое ему ближе.
// Первый вид основной, его показывает index.html как обычно. Два других лежат рядом в том же файле
// (разметка, стили, шрифт) и подставляются без перезагрузки: ссылка одна, счётчик открытий не накручивается.
//
// Договорённости для других частей программы:
//   .dbar               закреплённая полоса, при смене вида не меняется; [data-dbar-slot] место для своей кнопки
//   #site               всё, что меняется при смене вида
//   html[data-style]    номер вида (1…3), html[data-style-name] его название
//   demo:style          событие на document после смены вида, detail: { id, name }
//   ?style=2            открыть сразу второй вид, ?clean (или ?still) спрятать полосу и плашку для снимков и видео
import { TEMPLATES, PALETTES, CALM, moodOf, resolveTheme, templateFor } from './themes.js';
import { esc } from './html.js';

const NAMES = { showroom: 'Премиум', generic: 'Плакат', relief: 'Каталог' };
const nameOf = (theme) => (moodOf(theme) === 'bright' ? 'Яркий' : NAMES[theme.layout] || 'Фирменный');
const SHOW_PHOTOS = 3; // «Премиум» держится на снимках, без них показываем спокойные виды

// Список оформлений: основное и ещё два с другой композицией и, если получается, с другим фоном
export function styleVariants(c) {
  const own = c.theme;
  const taken = new Set([own.layout]);
  const niche = templateFor(c.kind).id;
  const pool = (c.photos || []).length >= SHOW_PHOTOS ? [niche, 'showroom', 'generic', 'relief'] : [niche, 'generic', 'relief', 'showroom'];
  const modeOf = (id) => PALETTES.find((p) => p.id === id)?.mode;
  const modes = [resolveTheme(own, c.kind).pal.mode];
  const list = [{ name: nameOf(own), theme: own }];
  for (const id of pool) {
    if (list.length === 3) break;
    if (taken.has(id)) continue;
    taken.add(id);
    const cm = CALM[id];
    const tpl = TEMPLATES.find((t) => t.id === id);
    // фон не такой, как у соседнего вида: тёмный чередуется со светлым. «Премиум» всегда тёмный, как его первый экран
    const palette = (id !== 'showroom' && cm.pals.find((p) => modeOf(p) !== modes[modes.length - 1])) || cm.pals[0];
    modes.push(modeOf(palette));
    const theme = { ...own, layout: id, palette, font: cm.fonts[0], mood: 'calm', accent: '', bg: '', radius: tpl.radius === 'round' ? 'soft' : tpl.radius, button: tpl.button === 'pill' ? 'solid' : tpl.button };
    list.push({ name: nameOf(theme), theme });
  }
  return list;
}

export const barHtml = (list) =>
  `<div class="dbar"><span class="db-t">Демо-версия, цены и часы примерные</span><div class="db-s" role="group" aria-label="Вид сайта"><span class="db-l">Выберите вид</span>${list
    .map((v, i) => `<button type="button" data-style-i="${i}" aria-pressed="${i === 0}"><i style="--a:${esc(v.bg)};--b:${esc(v.accent)}" aria-hidden="true"></i>${esc(v.name)}</button>`)
    .join('')}</div><span class="db-e" data-dbar-slot></span></div>`;

// цвета полосы свои и не зависят от вида: она не часть сайта, а рамка вокруг него
export const BAR_CSS = `
.dbar{position:sticky;top:0;z-index:60;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:20px;min-height:48px;padding:6px 20px;background:#0E0E0F;color:#fff;font:400 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif}
.db-t{color:#B9B9BD}
.db-s{display:flex;align-items:center;gap:4px}
.db-l{margin-right:10px;color:#B9B9BD}
.db-s button{display:inline-flex;align-items:center;gap:9px;height:36px;padding:0 14px;border:0;border-radius:4px;background:none;color:#fff;font:inherit;cursor:pointer}
.db-s button:hover{background:#2A2A2C}
.db-s button[aria-pressed=true]{background:#fff;color:#0E0E0F}
.db-s button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.db-s i{width:14px;height:14px;border-radius:50%;background:linear-gradient(90deg,var(--a) 50%,var(--b) 50%);border:1px solid #8A8A8E}
.db-e{justify-self:end}
#site{position:relative}
.dbar~#site .hd,.dbar~#site .top.over .hd.fixed{top:var(--db,48px)}
html{scroll-padding-top:calc(76px + var(--db,48px))}
@media(min-width:1000px){.dbar~#site .ribbon{display:none}}
@media(max-width:999px){.db-t,.db-l{display:none}.dbar{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 12px;padding:6px 10px}.db-s{flex:1 1 auto;justify-content:center}.db-s button{flex:0 1 auto;padding:0 12px}.db-e:empty{display:none}}
@media(max-width:349px){.db-s button{padding:0 7px;gap:6px}}
.clean .dbar,.clean .ribbon,.still:not(.pv) .dbar,.still:not(.pv) .ribbon{display:none}
.clean,.still:not(.pv){--db:0px}
/* смена вида: мягкий переход страницы, полоса стоит на месте */
.dbar{view-transition-name:dbar}
::view-transition-old(root),::view-transition-new(root){animation-duration:.6s}
@media print{.dbar{display:none}}`;

// JSON внутри <script>: закрывающий тег и комментарии не должны его оборвать
export const styleData = (rest) => `<script type="application/json" id="site-styles">${JSON.stringify(rest).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')}</script>`;

// runSite: функция со скриптом сайта. Слушатели окна и документа, которые он вешает, снимаем перед сменой вида.
export const STYLE_SCRIPT = `(function(){
var d=document,root=d.documentElement,site=d.getElementById('site'),bar=d.querySelector('.dbar'),css=d.getElementById('site-css'),bt=[].slice.call(bar.querySelectorAll('[data-style-i]'));
var all=[{c:root.className.replace(/.*\\b(t-[\\w-]+).*/,'$1'),css:css.textContent,body:d.body.className,week:d.body.getAttribute('data-week'),html:site.innerHTML,font:''}].concat(JSON.parse(d.getElementById('site-styles').textContent));
var cur=0,rec=[],tm=[],fonts={},busy=0;
function run(){var si=window.setInterval,own=[window,d].map(function(o){var f=o.addEventListener;o.addEventListener=function(a,b,c){rec.push([o,a,b,c]);return f.call(o,a,b,c)};return function(){delete o.addEventListener}});
  window.setInterval=function(){var i=si.apply(window,arguments);tm.push(i);return i};
  try{runSite()}finally{own.forEach(function(f){f()});window.setInterval=si}}
function mark(){bt.forEach(function(b,i){b.setAttribute('aria-pressed',i===cur)});root.setAttribute('data-style',cur+1);root.setAttribute('data-style-name',bt[cur].textContent)}
function size(){if(getComputedStyle(bar).display!=='none')root.style.setProperty('--db',bar.offsetHeight+'px')}
/* что сейчас на экране: после смены вида остаёмся на том же блоке */
function place(){var s=[].slice.call(site.querySelectorAll('main>section[id]')).filter(function(x){return x.getBoundingClientRect().top<innerHeight*.4}).pop();return s?s.id:''}
function put(n){var v=all[n],at=place(),keep={};[].forEach.call(site.querySelectorAll('[data-bf] input[name]'),function(x){if(/^(name|phone)$/.test(x.name)&&x.value)keep[x.name]=x.value});
  rec.forEach(function(r){r[0].removeEventListener(r[1],r[2],r[3])});rec=[];tm.forEach(clearInterval);tm=[];
  /* цвета, которые сайт поставил прямо на <html> (палитра лаков), к новому виду не относятся */
  root.removeAttribute('style');size();root.className=root.className.replace(/\\bt-[\\w-]+/,v.c);css.textContent=v.css;d.body.className=v.body;d.body.setAttribute('data-week',v.week);site.innerHTML=v.html;root.classList.add('sw');cur=n;mark();run();
  Object.keys(keep).forEach(function(k){var x=site.querySelector('[data-bf] input[name='+k+']');if(x)x.value=keep[k]});
  var t=at&&d.getElementById(at);if(t)t.scrollIntoView({behavior:'instant',block:'start'});else scrollTo({top:0,behavior:'instant'});
  d.dispatchEvent(new CustomEvent('demo:style',{detail:{id:n+1,name:bt[n].textContent}}))}
function font(n){var h=all[n].font;if(!h||fonts[n])return fonts[n]||Promise.resolve();return fonts[n]=new Promise(function(ok){var l=d.createElement('link');l.rel='stylesheet';l.href=h;l.onload=l.onerror=function(){ok()};d.head.appendChild(l);setTimeout(ok,1500)})}
function go(n){if(n===cur)return;var id=++busy;font(n).then(function(){if(id!==busy)return;
  if(d.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)d.startViewTransition(function(){put(n)});else put(n);
  try{var u=new URL(location.href);if(n)u.searchParams.set('style',n+1);else u.searchParams.delete('style');u.hash='';history.replaceState(null,'',u)}catch(e){}})}
bt.forEach(function(b,i){b.addEventListener('click',function(){go(i)});b.addEventListener('pointerenter',function(){font(i)})});
size();if(window.ResizeObserver)new ResizeObserver(size).observe(bar);
var q=+((/[?&]style=(\\d)/.exec(location.search)||[])[1]||1)-1;mark();if(q>0&&all[q]){font(q);run();put(q)}else run();
})();`;
