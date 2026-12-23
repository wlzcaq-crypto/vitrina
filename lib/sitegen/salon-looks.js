// Лица салонных ниш: барбершоп, маникюр, салон красоты.
//   барбершоп: снимок во весь первый экран в тёплом тоне, под ним полоса коньячной кожи с ценами,
//   салон: прядь волос, у которой можно выбрать оттенок (рисует LOOK_SCRIPT, холст [data-hair]),
//   маникюр: веер глянцевых типс, цвет типсы перекрашивает сайт и уходит в заявку.
import { esc } from './html.js';
import { fmtPrice } from './defaults.js';
import { onColor } from './themes.js';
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

// ───────── салон красоты ─────────
const SHADES = [['Медный', '#A8481E'], ['Медовый', '#BD8745'], ['Блонд', '#D3B57E'], ['Шоколад', '#54301F'], ['Чёрный кофе', '#2A1A18'], ['Слива', '#6A1F46']];
// Опорные точки в долях холста: задняя прядь и передняя
const LOCKS = [
  { p: [[0.62, -0.05], [0.76, 0.12], [0.5, 0.29], [0.36, 0.45], [0.66, 0.62], [0.62, 0.78], [0.36, 0.89]], w: 0.36, n: 380, g: [0.2, 0.62], d: 1, s: 58 },
  { p: [[0.5, -0.05], [0.34, 0.13], [0.54, 0.31], [0.68, 0.48], [0.4, 0.66], [0.4, 0.82], [0.7, 1.0]], w: 0.44, n: 620, g: [0.14, 0.48, 0.8], d: -1, s: 64 },
];
// маленькая прядь для кнопки оттенка
const TRESS = `<svg viewBox="0 0 48 92" aria-hidden="true"><g fill="none" stroke-linecap="round">${range(13, (i) => { const x = 11 + i * 2.15, k = (i * 7) % 5; return `<path d="M${x.toFixed(1)} 6C${(x - 7).toFixed(1)} 26 ${(x + 9).toFixed(1)} 40 ${(x + 1).toFixed(1)} 56S${(x + 5 - i * 0.5).toFixed(1)} 76 ${(x + 5 - i * 0.7).toFixed(1)} ${88 - k}" stroke="var(--t${[1, 2, 3, 2, 2, 3, 4, 2, 3, 2, 2, 1, 1][i]})" stroke-width="${i === 6 ? 1.5 : 3.1}"/>`; })}</g><rect x="8" y="2" width="31" height="8" rx="2" fill="var(--ink)"/></svg>`;
const HAIRY = /волос|стриж|окраш|уклад|балаяж|шатуш|парикмах|блонд|колор|тонир|кератин|наращ.*волос|hair|colou?r/i;

const beauty = {
  hero: (X) => {
    const { c } = X, sv = c.services || [];
    // прядь только там, где работают с волосами: косметологу и бровисту она ни к чему
    const hair = !sv.length || HAIRY.test([c.name, ...sv.map((s) => `${s.cat} ${s.name}`)].join(' '));
    return `<section class="hero lk-beauty${X.heroSrc ? '' : ' no-ph'}${hair ? '' : ' no-hair'}"${hair ? ` data-optbox data-extra="Оттенок" style="--pick:${SHADES[0][1]}"` : ''}><div class="wrap bt"><div class="bt-t">${kindLine(X)}${title(X, 'bt-n', 220)}${tag(X)}${sub(X)}${actions(X)}</div>
<div class="bt-v">${X.heroSrc ? pic(X, X.heroSrc, 'bt-ph', '', true) : ''}${hair ? `<canvas class="bt-h" data-hair='${JSON.stringify(LOCKS)}' aria-hidden="true"></canvas>` : ''}</div>
${hair ? `<div class="bt-s"><p class="bt-q">Какой оттенок хочется?</p><div class="bt-r" role="group" aria-label="Оттенок волос" data-opts="shade">${SHADES.map(([n, h], i) => `<button type="button" data-opt="s${i}" data-name="${esc(n)}" data-color="${h}" aria-pressed="false" style="--p:${h}">${TRESS}<span>${esc(n)}</span></button>`).join('')}</div><p class="bt-o" data-opt-out aria-live="polite">Нажмите на прядь: мастер увидит оттенок в заявке</p></div>` : `<div class="bt-s">${facts(X)}</div>`}</div></section>`;
  },
  wrapServices: (X, html) => (X.c.photos.length > 2 ? `<div class="be-sv">${pic(X, X.c.photos[X.c.photos.length - 1], 'be-sp')}${html}</div>` : html),
  css: () => `
:is(.nm,.h2,.price,.ra-n,.fe-big,.tag,.big,.ra-b){font-feature-settings:"lnum"}
.lk-beauty{position:relative;overflow:hidden}
.bt{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);grid-template-rows:1fr auto;column-gap:var(--gap);min-height:min(calc(100svh - 76px - var(--db,0px)),900px)}
.bt-t{align-self:center;position:relative;z-index:2;padding:clamp(24px,3vw,48px) 0}
.bt-t .kn{margin-bottom:10px}
.bt-n{line-height:.98;padding-bottom:.06em}
.bt-t .tag{font-size:calc(clamp(26px,2.7vw,42px)*var(--fs));line-height:1.14;max-width:15em}
.bt-n{margin-right:64px}
.bt-t .sub{max-width:27em}
.bt-v{grid-column:2;grid-row:1/3;position:relative;margin-right:calc((100vw - 100%)*-1);margin-right:calc(max(var(--g),(100vw - 1360px)/2)*-1)}
.bt-ph{position:absolute;inset:0;border-radius:0}
.bt-ph img{width:100%;height:100%;object-fit:cover}
.bt-h{position:absolute;top:-10px;left:-125px;width:230px;height:calc(100% + 6px);z-index:1;pointer-events:none;filter:drop-shadow(10px 14px 16px rgba(30,6,22,.34))}
.no-ph .bt-h{left:22%;width:min(330px,56%)}
.bt-s{position:relative;z-index:2;align-self:end;padding:0 0 clamp(24px,3vw,44px);max-width:560px}
.bt-q{font-family:var(--fd);font-size:calc(24px*var(--fs));line-height:1.2;margin-bottom:12px}
.bt-r{display:flex;gap:clamp(6px,1vw,16px)}
.bt-r button{--t1:color-mix(in srgb,var(--p) 50%,#14060a);--t2:color-mix(in srgb,var(--p) 86%,#14060a);--t3:color-mix(in srgb,var(--p) 72%,#ffd9a4);--t4:color-mix(in srgb,var(--p) 40%,#fff2de);flex:0 1 78px;min-width:0;padding:0;border:0;background:none;color:var(--muted);font:inherit;font-size:14px;line-height:1.2;cursor:pointer}
.bt-r svg{display:block;width:36px;height:auto;margin:0 auto 8px;transform-origin:50% 0;transition:transform .35s var(--me)}
.bt-r button:hover svg{transform:rotate(-5deg)}
.bt-r [aria-pressed=true]{color:var(--ink);font-weight:600}
.bt-r [aria-pressed=true] svg{transform:scale(1.16)}
.bt-o{margin-top:12px;font-size:15px;color:var(--muted)}
.bt-s .fx{gap:10px}
/* прайс */
.be-sv{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap);align-items:start}
.be-sp{position:sticky;top:100px;aspect-ratio:4/5;border-radius:0}
${ACC_CSS}
@media(max-width:900px){.bt-n{margin-right:0}.bt{grid-template-columns:minmax(0,1fr);grid-template-rows:none;min-height:0}.bt-t{padding-bottom:28px}.bt-v{grid-column:1;grid-row:auto;height:min(118vw,620px);margin-left:calc(var(--g)*-1);margin-right:calc(var(--g)*-1)}.bt-ph{left:16%}.bt-ph{left:18%}.bt-h{left:3%;width:150px}.no-ph .bt-v{height:440px}.no-ph .bt-h{left:28%;width:180px}.no-hair .bt-ph{left:0}.no-hair.no-ph .bt-v{display:none}.bt-s{padding-top:24px;max-width:none}.be-sv{grid-template-columns:minmax(0,1fr)}.be-sp{position:relative;top:0;aspect-ratio:3/2}}
@media(max-width:420px){.bt-r{gap:2px}.bt-r button{font-size:13px}}`,
};

// ───────── маникюр ─────────
const LACQUER = [['Вишня', '#9B1B34'], ['Маков цвет', '#D8362B'], ['Коралл', '#F0705E'], ['Пыльная роза', '#C98089'], ['Какао', '#6B3F35'], ['Слива', '#5B1F4B'], ['Ночь', '#1E2A52'], ['Мох', '#3E5A40'], ['Молоко', '#FFF8F2']];
// Типса: миндаль, лак с объёмом (свет слева, тёмный правый бок, блик от окна), прозрачная ножка с дырочкой под кольцо
const TIP = 'M30 2C46 22 56 52 56 88V150Q56 172 30 174 4 172 4 150V88C4 52 14 22 30 2Z';
const GLOSS = `<defs><linearGradient id="n-sh" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".3" stop-color="#fff" stop-opacity=".05"/><stop offset=".62" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#1a0010" stop-opacity=".5"/></linearGradient><linearGradient id="n-hl" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient><linearGradient id="n-st" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".5" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#7a5a62" stop-opacity=".35"/></linearGradient></defs>`;
const lacquered = (h) => `<path d="${TIP}" fill="${h}"/><path d="${TIP}" fill="url(#n-sh)"/><path d="M13 78C14 54 20 34 28 20 24 44 22 70 22 104V138Q22 146 17 146T12 138Z" fill="url(#n-hl)"/><path d="M47 100V148Q46 162 32 165" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2.4" stroke-linecap="round"/>`;
const TIPS = () => `<svg class="pt" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${GLOSS}<rect width="400" height="500" fill="var(--surface)"/>${range(4, (r) => range(7, (i) => { const x = i * 66 - 40 + (r % 2 ? 33 : 0), y = r * 150 - 60; return `<g transform="translate(${x + 5} ${y + 9})" opacity=".16"><path d="${TIP}" fill="var(--ink)"/></g><g transform="translate(${x} ${y})">${lacquered(LACQUER[(i * 2 + r * 4) % 9][1])}</g>`; }))}</svg>`;

const nails = {
  hero: (X) => {
    const own = X.T.pal.accent.toUpperCase();
    const list = LACQUER.some(([, h]) => h === own) ? LACQUER : [['Ваш цвет', own], ...LACQUER.slice(0, 8)];
    const mid = (list.length - 1) / 2;
    return `<section class="hero lk-nails"><div class="wrap nl"><div class="nl-v">${X.heroSrc ? pic(X, X.heroSrc, 'nl-ph', '', true) : TIPS()}</div>
<div class="nl-t">${kindLine(X)}${title(X, 'nl-n', 190)}${tag(X)}${sub(X)}${actions(X)}</div>
<div class="fan"><svg width="0" height="0" aria-hidden="true">${GLOSS}</svg><p class="fan-o"><b>Примерьте лак</b><span data-lac-out aria-live="polite">Нажмите на типсу: сайт перекрасится, а мастер увидит цвет в заявке</span></p><div class="fan-r" role="group" aria-label="Цвет лака">${list
      .map(([n, h], i) => `<button type="button" data-lac="${h},${onColor(h)}" data-name="${esc(n)}" aria-pressed="${h === own}" aria-label="${esc(n)}" style="--a:${((i - mid) * 15.5).toFixed(1)}deg"><svg viewBox="0 0 60 330" aria-hidden="true"><path d="M20 160H40L37 318Q30 328 23 318Z" fill="url(#n-st)" stroke="#fff" stroke-opacity=".7"/><circle cx="30" cy="306" r="3.4" fill="var(--bg)"/>${lacquered(h)}</svg></button>`)
      .join('')}<i class="fan-k" aria-hidden="true"></i></div></div></div></section>`;
  },
  css: () => `
.btn,.tab,.bf,.chip{transition:background-color .35s,color .35s,border-color .35s}
.lk-nails{overflow:hidden}
.nl{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:auto 1fr;column-gap:var(--gap);min-height:min(calc(100svh - 76px - var(--db,0px)),940px)}
.nl-v{grid-row:1/3;position:relative;margin-left:calc(max(var(--g),(100vw - 1360px)/2)*-1)}
.nl-ph,.nl-v .pt{position:absolute;inset:0;width:100%;height:100%;border-radius:0}
.nl-ph img{width:100%;height:100%;object-fit:cover}
.nl-t{padding-top:clamp(20px,2.6vw,44px)}
.nl-n{line-height:1.02;margin:.14em 0 0;padding-bottom:.08em}
.nl-t .tag{margin-top:8px}
.nl-t .sub{max-width:34em}
.nl-t .acts{margin-top:22px}
/* веер: девять типс на одном кольце */
.fan{align-self:end;container-type:inline-size;padding:20px 0 clamp(14px,1.6vw,24px)}
.fan-r{--w:min(100cqw,620px);position:relative;width:var(--w);height:calc(var(--w)*.53);margin:0 auto}
.fan-r button{position:absolute;left:50%;bottom:calc(var(--w)*-.02);width:calc(var(--w)*.092);height:calc(var(--w)*.5);margin-left:calc(var(--w)*-.046);padding:0;border:0;background:none;cursor:pointer;transform-origin:50% 94%;rotate:var(--a);transition:translate .45s var(--me),filter .3s;pointer-events:none}
.fan-r button svg{display:block;width:100%;height:100%;overflow:visible;pointer-events:auto;filter:drop-shadow(3px 6px 5px rgba(60,10,30,.28));transition:transform .45s var(--me)}
.fan-r button:hover svg{transform:translateY(-3%)}
.fan-r [aria-pressed=true] svg{transform:translateY(-9%)}
.fan-k{position:absolute;left:50%;bottom:calc(var(--w)*.002);width:calc(var(--w)*.036);aspect-ratio:1;translate:-50% 0;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff,#C9CDD3 34%,#7C828B 72%,#4c5159);box-shadow:1px 3px 5px rgba(40,10,20,.4)}
.fan-o{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:baseline;padding:0 0 10px;color:var(--muted);font-size:16px}
.fan-o b{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs));color:var(--ink)}
.tabs{gap:8px 28px;margin-bottom:clamp(24px,3vw,44px)}
.tab,.tab[aria-selected=true]{border:0;background:none;color:var(--muted);padding:0 0 6px;border-radius:0;font-family:var(--fd);font-size:calc(clamp(24px,2.6vw,40px)*var(--fs));line-height:1.1}
.tab[aria-selected=true]{color:var(--ink);border-bottom:3px solid var(--accent)}
.svc-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--gap)}
.svc-row{padding:14px 0;border:0}
.svc-n{font-size:19px}
.svc-row .price{font-family:var(--fd);font-size:calc(24px*var(--fs))}
.ab-ph{aspect-ratio:4/5}
@media(max-width:900px){.nl{grid-template-columns:minmax(0,1fr);grid-template-rows:none;min-height:0}.nl-t{order:-1}.nl-v{grid-row:auto;order:2;height:min(105vw,560px);margin-inline:calc(var(--g)*-1)}.fan{order:1;padding-top:30px}.svc-list{grid-template-columns:minmax(0,1fr)}}`,
};

export const SALON_LOOKS = { barber, beauty, nails };
export const SALON_PATTERN = { barber: TOOLS, nails: TIPS };
