// Лица салонных ниш: барбершоп, маникюр, салон красоты.
//   барбершоп: снимок во весь первый экран в тёплом тоне, под ним полоса коньячной кожи с ценами,
//   салон: прядь волос, у которой можно выбрать оттенок (рисует LOOK_SCRIPT, холст [data-hair]),
//   маникюр: веер глянцевых типс, цвет типсы перекрашивает сайт и уходит в заявку.
import { esc, telHref } from './html.js';
import { fmtPrice, NICHE } from './defaults.js';
import { onColor, mix } from './themes.js';
import { title, actions, facts, pic } from './calm.js';
import { ACC_CSS } from './price-css.js';

const price = (p) => esc(fmtPrice(p)).replace(/(\d) (?=\d{3}(?!\d))/g, '$1&nbsp;').replace(/ ₽/g, '&nbsp;₽');
const kindLine = (X) => { const t = [X.c.kindLabel, X.c.city].filter(Boolean).join(', '); return t ? `<p class="kn">${esc(t)}</p>` : ''; };
const sub = (X) => (X.c.sub ? `<p class="sub">${esc(X.c.sub)}</p>` : '');
const tag = (X) => `<p class="tag">${esc(X.c.tagline)}</p>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// ───────── барбершоп ─────────
// Инструменты на кожаном коврике: один свет слева сверху, тень уходит вправо вниз
const STEEL = '<stop offset="0" stop-color="#6E7985"/><stop offset=".16" stop-color="#E9EEF2"/><stop offset=".34" stop-color="#9BA7B3"/><stop offset=".66" stop-color="#F6F9FB"/><stop offset=".9" stop-color="#B4BFC9"/><stop offset="1" stop-color="#FFFFFF"/>';
const TOOLS = () => `<svg class="pt tools" viewBox="0 0 900 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
<linearGradient id="t-st" x2="0" y2="1">${STEEL}</linearGradient>
<linearGradient id="t-hn" x2="0" y2="1"><stop offset="0" stop-color="#6B2F1C"/><stop offset=".22" stop-color="#A65A35"/><stop offset=".45" stop-color="#53200F"/><stop offset="1" stop-color="#1F0B06"/></linearGradient>
<linearGradient id="t-eb" x2="0" y2="1"><stop offset="0" stop-color="#5A5C63"/><stop offset=".3" stop-color="#1D1E22"/><stop offset="1" stop-color="#0D0E11"/></linearGradient>
<radialGradient id="t-lt" cx=".28" cy=".16" r="1"><stop offset="0" stop-color="#DBA26F"/><stop offset=".5" stop-color="#C08250"/><stop offset="1" stop-color="#7C4A28"/></radialGradient>
<filter id="t-gr" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .18  0 0 0 0 .08  0 0 0 0 .03  0 0 0 .9 -.36"/></filter>
<filter id="t-sh" x="-.2" y="-.6" width="1.4" height="2.4"><feGaussianBlur stdDeviation="11"/></filter></defs>
<rect width="900" height="700" fill="url(#t-lt)"/><rect width="900" height="700" filter="url(#t-gr)" opacity=".5"/>
<rect x="34" y="34" width="832" height="632" rx="16" fill="none" stroke="#5B3118" stroke-width="5" opacity=".45"/><rect x="34" y="32" width="832" height="632" rx="16" fill="none" stroke="#F3D9B4" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="15 9"/>
${[
    // расчёска: редкий зуб и частый
    ['translate(150 470) rotate(-17)', `<path d="M8 0H560a12 12 0 0 1 12 12v18H-4V12A12 12 0 0 1 8 0Z${range(31, (i) => `M${2 + i * 9.4} 28h6l-1 58q-2 7-4 0Z`)}${range(50, (i) => `M${296 + i * 5.45} 28h3.1l-.6 58q-1 6-1.9 0Z`)}M-4 28H8V84q-10 6-12-6ZM562 28h10v50q-2 12-10 6Z"`, 'url(#t-eb)', '<path d="M12 5H556" stroke="#A9ADB6" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>'],
    // опасная бритва: клинок и рукоять
    ['translate(365 285) rotate(-24)', '<path d="M-52 26Q-86 20-112-12q-9-10 2-14 12-2 20 10 18 24 44 26L6 8Q14-6 34-8L322-14q18 0 18 18V52q0 12-13 12L44 66Q22 64 16 46Z"', 'url(#t-st)', '<path d="M36 12 338 6" stroke="#56616D" stroke-width="2" opacity=".55"/><path d="M40 62 330 60" stroke="#fff" stroke-width="2.4"/>'],
    ['translate(318 318) rotate(29)', '<path d="M-26-20Q-34 14-10 24 90 54 210 40q96-12 158-6 26 2 26-18t-24-26Q288-32 190-22 80-10-2-30-20-34-26-20Z"', 'url(#t-hn)', '<path d="M0-18Q90 4 196-10 290-20 366 0" fill="none" stroke="#E9A878" stroke-width="3.4" stroke-linecap="round" opacity=".6"/><g fill="#E8C888" stroke="#7A5524" stroke-width="1.6"><circle cx="0" cy="0" r="7"/><circle cx="196" cy="10" r="6"/><circle cx="364" cy="14" r="6"/></g>'],
  ].map(([tr, shape, fill, more]) => `<g transform="translate(16 22) ${tr}" filter="url(#t-sh)" opacity=".62">${shape} fill="#2A1006"/></g><g transform="${tr}">${shape} fill="${fill}"/>${more}</g>`).join('')}</svg>`;

// Три услуги с ценой для первого экрана: стрижка, борода, комплекс; чего нет, добираем с начала прайса
function topThree(list = []) {
  const has = list.filter((s) => s?.name && /\d/.test(String(s.price || '')));
  const cut = /стриж|haircut/i, beard = /бород|брить|beard|shave/i;
  const want = [(s) => cut.test(s.name) && !beard.test(s.name) && !/дет|машинк/i.test(s.name), (s) => beard.test(s.name) && !cut.test(s.name), (s) => (cut.test(s.name) && beard.test(s.name)) || /комплекс/i.test(s.name)];
  const out = [];
  for (const f of want) { const s = has.find((x) => f(x) && !out.includes(x)); if (s) out.push(s); }
  for (const s of has) if (out.length < 3 && !out.includes(s)) out.push(s);
  return out.sort((a, b) => list.indexOf(a) - list.indexOf(b)).slice(0, 3);
}

const barber = {
  over: true,
  photo: 'none',
  hero: (X) => {
    const p = X.T.pal, dark = X.T.dark, top = topThree(X.c.sections.services === false ? [] : X.c.services);
    return `<section class="hero lk-barber${X.heroSrc ? '' : ' no-ph'}" style="--hb:${dark ? p.bg : p.ink};--hi:${dark ? p.ink : p.bg}"><div class="bh-ph">${X.heroSrc ? pic(X, X.heroSrc, 'bh-i', '', true) : TOOLS()}</div>
<div class="wrap bh-w">${title(X, 'bh-n', 250)}<div class="bh-g">${tag(X)}<div>${sub(X)}${actions(X)}</div></div></div>
${top.length ? `<div class="skin bh-m"><div class="wrap"><ul>${top.map((s) => `<li><button type="button" ${X.act(s)}><span>${esc(s.name)}</span><b class="price">${price(s.price)}</b></button></li>`).join('')}</ul></div></div>` : ''}</section>`;
  },
  wrapServices: (X, html) => (X.c.photos.length > 2 ? `<div class="bs">${pic(X, X.c.photos[2], 'bs-ph duo')}${html}</div>` : html),
  css: (T) => {
    const p = T.flip || T.pal;
    return `
.top.over .hd{color:#fff;border:0;background:transparent}
.top.over .hd.fixed{background:var(--bg);color:var(--ink);animation:none}
.top.over .hd .btn.primary{background:transparent;border-color:currentColor;color:inherit}
.top.over .hd .btn.primary:hover{background:#fff;border-color:#fff;color:#141C2B}
.top.over .hd.fixed .btn.primary{background:var(--accent);border-color:var(--accent);color:var(--on)}
.lk-barber{position:relative;display:flex;flex-direction:column;justify-content:flex-end;min-height:min(calc(100svh - var(--db,0px)),1000px);background:var(--hb);color:var(--hi);overflow:hidden;isolation:isolate}
/* снимок в двух красках: тени синие, свет цвета кожи. Поэтому любые фото смотрятся как одна съёмка */
.bh-ph{position:absolute;inset:0 0 22%;z-index:-1}
.bh-i,.bh-ph .pt{position:absolute;inset:0;width:100%;height:100%;border-radius:0}
.bh-i img{width:100%;height:100%;object-fit:cover;object-position:50% 32%}
.duo,.bh-i{isolation:isolate;overflow:hidden;background:var(--duo-d)}
.duo img,.bh-i img{filter:grayscale(1) contrast(1.16) brightness(1.06)}
.duo::before,.bh-i::before,.duo::after,.bh-i::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none}
.duo::before,.bh-i::before{background:var(--duo-l);mix-blend-mode:multiply}
.duo::after,.bh-i::after{background:var(--duo-d);mix-blend-mode:lighten}
:root{--duo-d:#17233A;--duo-l:#F3C296}
/* низ снимка уходит в цвет страницы, верх чуть темнее под меню */
.bh-ph::after{content:"";position:absolute;inset:0;z-index:2;background:linear-gradient(color-mix(in srgb,var(--hb) 84%,transparent),transparent 27%,transparent 38%,color-mix(in srgb,var(--hb) 72%,transparent) 74%,var(--hb) 99%)}
.no-ph .bh-ph{inset:0 0 22%}
.bh-w{padding-top:220px;padding-bottom:clamp(28px,3.4vw,52px)}
.bh-n{line-height:1;padding-bottom:.04em}
.bh-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:20px var(--gap);align-items:end;margin-top:clamp(14px,1.6vw,26px)}
.bh-g .tag{margin:0;font-size:calc(clamp(27px,2.9vw,46px)*var(--fs));line-height:1.08;max-width:15em}
.lk-barber .sub{color:color-mix(in srgb,var(--hi) 78%,var(--hb));margin:0}
.lk-barber .acts{margin-top:20px}
.lk-barber .btn.primary{background:${p.bg};border-color:${p.bg};color:${p.ink}}
.lk-barber .btn.primary:hover{background:var(--hi);border-color:var(--hi);color:var(--hb)}
.lk-barber .btn.ghost{color:var(--hi)}
.lk-barber .btn.ghost:hover{background:var(--hi);border-color:var(--hi);color:var(--hb)}
/* кожа: ровный цвет и строчка по краю */
.skin{position:relative;background:${p.bg};color:${p.ink}}
.skin::before,.sec-services.flip::before,.ra-block::before{content:"";position:absolute;inset:10px;border:2px dashed color-mix(in srgb,${p.ink} 34%,transparent);border-radius:6px;pointer-events:none}
.bh-m::before{inset:9px clamp(8px,1.4vw,20px)}
.bh-m ul{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:0 var(--gap)}
.bh-m button{position:relative;display:flex;width:100%;height:100%;min-height:112px;align-items:center;justify-content:space-between;gap:18px;padding:24px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.bh-m span{font-size:18px;line-height:1.25;text-wrap:balance;overflow-wrap:anywhere;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.bh-m .price{flex:none;font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(28px,2.7vw,42px)*var(--fs));line-height:1}
.bh-m button:hover span{text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:1px}
/* прайс */
.sec-services.flip{position:relative}
.bs{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:var(--gap);align-items:start}
.bs-ph{position:sticky;top:100px;aspect-ratio:3/4;border-radius:var(--r)}
.bs-ph img{height:100%;width:100%;object-fit:cover}
.sec-services .svc-board{columns:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(44px,5vw,76px) var(--gap)}
.bs .svc-board{grid-template-columns:minmax(0,1fr)}
.svc-board.one{grid-template-columns:minmax(0,1fr)!important}
.sec-services .svc-grp{margin:0}
.svc-cat{font-size:calc(clamp(32px,3.4vw,52px)*var(--fs));line-height:1.02;margin-bottom:12px}
.svc-row{padding:12px 0;border:0;align-items:baseline}
.svc-row .leader{display:block;border-bottom:2px dotted color-mix(in srgb,currentColor 45%,transparent);transform:translateY(-4px)}
.svc-row .svc-n{font-size:19px;font-weight:600;line-height:1.3}
.svc-row .price,.svc-grp .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(27px*var(--fs));line-height:1;color:inherit}
.sec-rating .ra-block{position:relative;background:${p.bg};color:${p.ink}}
.sec-rating .ra-block .stars{color:inherit}
.ab-ph{aspect-ratio:3/4}
.ft{--ink:${p.bg};--bg:${p.ink}}
@media(max-width:900px){.bs{grid-template-columns:minmax(0,1fr)}.bs-ph{position:relative;top:0;aspect-ratio:3/2}.sec-services .svc-board{grid-template-columns:minmax(0,1fr)}}
@media(max-width:760px){.lk-barber{min-height:0}.bh-ph{inset:0 0 auto;height:66svh}.bh-w{padding-top:35svh}.bh-g{grid-template-columns:minmax(0,1fr)}
.bh-m ul{grid-auto-flow:row;gap:0;padding:14px 0}.bh-m button{min-height:58px;padding:10px 6px}.bh-m span{font-size:17px}}`;
  },
};

export const SALON_LOOKS = { barber };
export const SALON_PATTERN = { barber: TOOLS };
