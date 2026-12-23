// Девять шаблонов сайта. У каждого свой первый экран, свой вид прайса, галереи и свои стили.
// Общая часть (шапка, блоки, форма заявки, эффекты, скрипт) в render.js.
import { HOME_NICHE } from './home-niches.js';
import { WORK_NICHE } from './work-niches.js';
import { PLACE_NICHE } from './place-niches.js';
import { esc, num, img, words, ICONS, stars, reviewsWord, telHref } from './html.js';
import { fmtPrice } from './defaults.js';
import { scissors3d } from './objects.js';

const STAR = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>';

const minPrice = (services) => {
  let best = null;
  for (const s of services || []) {
    const n = Number(String(s.price || '').replace(/[^\d]/g, ''));
    if (n > 0 && (!best || n < best.n)) best = { n, s };
  }
  return best;
};
const shortHours = (t = '') => String(t).replace(/(\d{2}):00/g, '$1');

// ───────── общие кусочки первого экрана ─────────
function kit(X, { px = 0 } = {}) {
  const { c, heroSrc, tel } = X;
  const h0 = c.hours?.[0];
  const hoursLabel = h0 ? `${h0.d ? h0.d + ' ' : ''}${h0.t}` : '';
  const first = (c.services || []).find((s) => /\d/.test(String(s.price || '')));
  const mp = first ? { s: first } : null;
  const fc = (cls, z, d, inner) => `<div class="fchip glass ${cls}" style="--z:${z}px;--fd:${d}s">${inner}</div>`;
  return {
    open: hoursLabel ? `<span class="open" data-open>${esc(hoursLabel)}</span>` : '',
    hoursLabel,
    cta: `<a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}${ICONS.arrow}</a>`,
    call: tel ? `<a class="btn ghost" href="${tel}">${ICONS.phone}<span class="tn">${esc(c.phone)}</span></a>` : '',
    prices: (label = 'Цены') => c.sections.services && c.services.length ? `<a class="btn ghost" href="#services">${esc(label)}</a>` : '',
    rchip: c.rating ? `<a class="rchip" href="#rating">${stars(c.rating, 16)}<b class="tn">${num(c.rating)}</b>${c.reviews ? `<span>${c.reviews} ${reviewsWord(c.reviews)}</span>` : ''}</a>` : '',
    media: (cls, artV = 0, attrs = '') => `<div class="ph ${cls}${heroSrc ? '' : ' no-img'}"${attrs}>${X.art(artV)}${heroSrc ? img(heroSrc, c.name, { eager: true, px }) : ''}</div>`,
    place: [c.city, c.address].filter(Boolean).join(', '),
    kick: `${c.kindLabel || ''}${c.city ? (c.kindLabel ? ', ' : '') + c.city : ''}`,
    // парящие стеклянные плашки вокруг фото
    fRate: (cls = '', z = 80, d = 0) => (c.rating ? fc(cls, z, d, `<span class="ic">${STAR}</span><span><b class="tn">${num(c.rating)}</b><small>${c.reviews ? `${c.reviews} ${reviewsWord(c.reviews)}` : 'оценка гостей'}</small></span>`) : ''),
    fHours: (cls = '', z = 60, d = 0) => (h0 ? fc(cls, z, d, `<span class="ic">${ICONS.clock}</span><span><b class="tn">${esc(shortHours(h0.t))}</b><small>${esc(h0.d || 'часы работы')}</small></span>`) : ''),
    fPrice: (cls = '', z = 100, d = 0) => (mp ? fc(cls, z, d, `<span class="ic">₽</span><span><b class="tn">${esc(fmtPrice(mp.s.price).replace(/^от\s*/i, 'от '))}</b><small>${esc(mp.s.name)}</small></span>`) : ''),
  };
}

// ───────── общие стили вариантов ─────────
export const SHARED = `
.rchip{display:inline-flex;align-items:center;gap:8px;font-size:15px}
.rchip span{opacity:.7}
.ph.no-img>svg{position:absolute}
.mq{padding:20px 0;border-block:1px solid var(--line)}
.mq-w{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(28px*var(--fs));line-height:1.1;padding:0 .55em}
.mq-dot{display:block;width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.5}
.mq-m{display:block;flex:none}
.svc-board{columns:2;column-gap:clamp(40px,6vw,96px)}
.svc-grp{break-inside:avoid;margin-bottom:56px}
.svc-grp:last-child{margin-bottom:0}
.svc-board.one{columns:1}
.svc-board.one ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(40px,6vw,96px)}
.svc-cat{font-size:calc(26px*var(--fs));padding-bottom:14px;border-bottom:1px solid var(--ink)}
.svc-row{position:relative;display:flex;align-items:baseline;gap:12px;padding:16px 0;border-bottom:1px solid var(--line);transition:color .2s var(--ease),padding .35s var(--ease)}
.svc-row::before{content:"";position:absolute;left:0;bottom:-1px;height:1px;width:100%;background:linear-gradient(90deg,var(--accent),transparent);box-shadow:0 0 10px var(--glow);transform:scaleX(0);transform-origin:0 50%;transition:transform .5s var(--ease)}
.svc-row:hover::before{transform:none}
.svc-l{display:flex;flex-direction:column;gap:2px;min-width:0;max-width:74%}
.svc-n{font-weight:500;transition:color .2s var(--ease)}
.svc-d{font-size:14px;line-height:1.45;color:var(--muted)}
.svc-row .price{font-weight:500}
.svc-row:hover .svc-n{color:var(--at)}
.svc-list .svc-row{justify-content:space-between;align-items:center}
.svc-list .price{text-align:right}
.tile{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--fd);font-weight:var(--dw);font-size:clamp(64px,8vw,112px);line-height:1;color:var(--accent);background:radial-gradient(circle at 30% 20%,var(--glow2),transparent 60%),var(--soft);text-shadow:0 0 40px var(--glow)}
.tile.t1{background:radial-gradient(circle at 70% 30%,var(--glow2),transparent 60%),color-mix(in srgb,var(--accent) 16%,var(--surface))}
.tile svg{width:44%;height:auto;max-width:120px;stroke-width:1.25;filter:drop-shadow(0 6px 18px var(--glow2))}
.tile.t2{background:radial-gradient(circle at 40% 80%,var(--glow2),transparent 60%),color-mix(in srgb,var(--ink) 7%,var(--surface));color:var(--ink)}
.sec-about.has-ph .about{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(40px,6vw,104px);align-items:center}
.about-txt .sec-head{margin-bottom:28px}
.about-lead{font-size:clamp(20px,1.9vw,26px);line-height:1.45}
.about-ph{aspect-ratio:4/5;border-radius:var(--r);box-shadow:0 50px 100px -40px var(--glow)}
.sec-head.center{flex-direction:column;align-items:center;text-align:center}
.sec-head.center .sh-t{display:flex;flex-direction:column;align-items:center}
.pcards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
.pcard{border-radius:var(--r);perspective:1000px}
.pcard[hidden]{display:none}
.pc-in{height:100%;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);overflow:hidden;display:flex;flex-direction:column;transition:transform .6s var(--ease),box-shadow .5s var(--ease),border-color .3s}
.pcard:hover .pc-in{box-shadow:0 34px 70px -30px var(--glow);border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
.pcards.no-ph .pc-ph{aspect-ratio:16/9}
.pcards.no-ph .pc-in{border-top:3px solid var(--accent)}
.pcards.no-ph .pc-b{padding:24px}
.pc-ph{aspect-ratio:1}
.pc-b{padding:20px 20px 22px;display:flex;flex-direction:column;gap:6px;flex:1}
.pc-b h3{font-size:calc(21px*var(--fs));line-height:1.2}
.pc-b p{font-size:14px;line-height:1.45;color:var(--muted)}
.pc-f{margin-top:auto;padding-top:16px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.pc-f .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs))}
.pc-add{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:0 16px;border-radius:999px;border:0;background:var(--accent);color:var(--on);cursor:pointer;font-weight:600;font-size:14px;box-shadow:0 8px 20px -8px var(--glow);transition:background-color .2s var(--ease),transform .3s var(--spring),box-shadow .3s}
.pc-add svg{width:16px;height:16px}
.pc-add:hover{background:var(--deep);color:#fff;transform:scale(1.05);box-shadow:0 10px 28px -6px var(--glow)}
@media (max-width:1000px){.pcards{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:900px){
  .svc-board{columns:1}
  .svc-board.one ul{grid-template-columns:1fr}
  .svc-grp{margin-bottom:40px}
  html[class] .sec-about.has-ph .about{grid-template-columns:1fr}
  html[class] .about-ph{order:0}
  .about-ph{aspect-ratio:4/3}
}
@media (max-width:760px){
  .pcards{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .pc-b{padding:14px}
  .pc-b p{display:none}
  .pc-f{flex-direction:column;align-items:stretch}
  .pc-add{justify-content:center}
}`;

// ───────── 1. Барбершоп: «Цех» — тёмный, золото, 3D-столб ─────────
const pole = `<div class="pole" aria-hidden="true"><i class="pole-cap"></i><div class="pole-glass"><div class="pole-st"></div></div><i class="pole-cap b"></i></div>`;
const barber = {
  over: true,
  services: 'board',
  gallery: 'strip',
  titles: { services: 'Услуги и цены', gallery: 'Работы', about: 'О барбершопе', features: 'Как у нас устроено', booking: 'Запись к мастеру' },
  kick: { services: 'Прайс', gallery: 'Портфолио' },
  book: { svc: 'Услуга', pick: 'tiles', staff: 'Барбер', staffOf: 'барберов', lead: 'Выберите услугу, день и время. Откроется чат с готовым сообщением мастеру.' },
  mark: '<svg class="mq-m" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/></svg>',
  hero(X) {
    const k = kit(X, { px: 0.1 });
    const { c, heroSrc } = X;
    return `<section class="hero intro bb-hero ${heroSrc ? 'has-img' : 'no-img'}">
<div class="bb-media">${heroSrc ? k.media('bb-ph') : `<div class="aur"><i></i><i></i><i></i></div>`}</div>
<div class="bb-beam" aria-hidden="true"></div>
<div class="wrap bb-in">
<div class="bb-meta fade" style="--d:.1s">${k.open}${k.place ? `<span>${esc(k.place)}</span>` : ''}${k.rchip}</div>
<h1 class="bb-title">${words(c.name)}</h1>
<div class="bb-row"><p class="bb-tag fade" style="--d:.7s">${esc(c.tagline)}</p><div class="bb-act fade" style="--d:.85s">${k.cta}${k.call || k.prices()}</div></div>
</div>
<div class="bb-pole bb-sc fade" style="--d:.4s"><div class="sc-spin">${scissors3d(X.T.pal)}</div></div>
</section>`;
  },
  css: () => `
.bb-hero{position:relative;min-height:min(100svh,980px);display:flex;align-items:flex-end;padding:160px 0 clamp(40px,5vw,64px);overflow:hidden;isolation:isolate;color:#F4EFE7;background:#0B0A09}
.bb-media{position:absolute;inset:0;z-index:-2}
.bb-ph{position:absolute;inset:0;background:#111}
.bb-ph img{filter:grayscale(.6) contrast(1.1) brightness(.85)}
.bb-media::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 70% 60% at 75% 30%,transparent,rgba(10,9,8,.55)),linear-gradient(to top,rgba(10,9,8,.97),rgba(10,9,8,.6) 45%,rgba(10,9,8,.25) 78%,rgba(10,9,8,.55))}
.bb-beam{position:absolute;z-index:-1;top:-20%;right:6%;width:46%;height:140%;background:conic-gradient(from 200deg at 50% 0%,transparent 0deg,color-mix(in srgb,var(--accent) 35%,transparent) 18deg,transparent 40deg);filter:blur(30px);opacity:.75;transform-origin:50% 0;animation:beam 9s ease-in-out infinite alternate;mix-blend-mode:screen;pointer-events:none}
@keyframes beam{from{transform:rotate(-6deg)}to{transform:rotate(7deg)}}
.bb-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px 32px;font-size:15px;margin-bottom:28px}
.bb-meta>span:not(.open){opacity:.75}
.bb-title{font-size:calc(clamp(76px,14.5vw,250px)*var(--fs));line-height:.94;letter-spacing:-.01em;max-width:min(100%,11ch);filter:drop-shadow(0 0 40px color-mix(in srgb,var(--accent) 35%,transparent))}
.bb-title .w>span{background:linear-gradient(100deg,var(--deep) 0%,color-mix(in srgb,var(--accent) 45%,#fff) 22%,var(--accent) 38%,#fff6dd 50%,var(--accent) 62%,color-mix(in srgb,var(--accent) 60%,#000) 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:wUp 1.1s var(--ease) forwards,gold 7s linear infinite;animation-delay:calc(var(--i)*70ms + 150ms),0s}
.still .bb-title .w>span{animation:gold 7s linear infinite!important}
body.light .bb-title .w>span{background-image:linear-gradient(100deg,#bdb2a0 0%,#fff 26%,color-mix(in srgb,var(--accent) 30%,#fff) 46%,#fff 62%,#d6ccbb 100%)}
body.light .bb-title{filter:drop-shadow(0 0 30px rgba(255,255,255,.18))}
@keyframes gold{from{background-position:0% 0}to{background-position:-220% 0}}
.bb-row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:24px 48px;margin-top:44px;padding-top:28px;border-top:1px solid rgba(244,239,231,.2);position:relative}
.bb-row::before{content:"";position:absolute;left:0;top:-1px;width:30%;height:1px;background:linear-gradient(90deg,var(--accent),transparent);box-shadow:0 0 14px var(--glow)}
.bb-tag{font-size:clamp(18px,1.6vw,22px);line-height:1.4;max-width:24em}
.bb-act{display:flex;flex-wrap:wrap;gap:12px}
.bb-hero .btn.ghost:hover{background:#F4EFE7;color:#111;border-color:#F4EFE7}
.bb-pole{position:absolute;right:max(var(--g),calc((100% - 1240px)/2));top:150px;height:min(52vh,460px);perspective:600px}
.bb-pole.bb-sc{width:min(30vw,380px);height:auto;top:120px;perspective:900px}
.sc-spin{transform-style:preserve-3d;animation:scSway 9s ease-in-out infinite alternate;filter:drop-shadow(0 30px 40px rgba(0,0,0,.55)) drop-shadow(0 0 40px color-mix(in srgb,var(--accent) 30%,transparent))}
.sc-spin svg{width:100%;height:auto}
@keyframes scSway{from{transform:rotateY(-24deg) rotateZ(-8deg) translateY(-6px)}to{transform:rotateY(22deg) rotateZ(6deg) translateY(8px)}}
.pole{height:100%;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 0 30px color-mix(in srgb,var(--accent) 45%,transparent));transform:rotateY(-14deg) rotateZ(4deg);animation:poleSway 7s ease-in-out infinite alternate}
@keyframes poleSway{to{transform:rotateY(14deg) rotateZ(-3deg)}}
.pole-cap{display:block;width:84px;height:34px;border-radius:14px 14px 6px 6px;background:linear-gradient(90deg,#3b2f1c,color-mix(in srgb,var(--accent) 80%,#fff) 30%,var(--accent) 48%,#2a2112 100%);box-shadow:inset 0 -3px 6px rgba(0,0,0,.4)}
.pole-cap.b{border-radius:6px 6px 14px 14px}
.pole-glass{position:relative;flex:1;width:64px;border-radius:6px;overflow:hidden;background:#f2ece2}
.pole-st{position:absolute;left:0;right:0;top:-120px;bottom:-120px;background:repeating-linear-gradient(-35deg,var(--accent) 0 18px,#F3EEE6 18px 36px,#9E2B25 36px 54px,#F3EEE6 54px 72px);animation:poleRun 2.6s linear infinite}
@keyframes poleRun{to{transform:translateY(87.8px)}}
.pole-glass::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.6),rgba(0,0,0,.08) 22%,rgba(255,255,255,.55) 34%,rgba(255,255,255,0) 48%,rgba(0,0,0,.15) 70%,rgba(0,0,0,.7))}
.t-barber .mq{background:linear-gradient(90deg,var(--deep),var(--accent),var(--deep));color:var(--on);border:0;padding:18px 0;transform:rotate(-1.4deg) scale(1.03);box-shadow:0 0 60px -10px var(--glow);position:relative;z-index:2}
.t-barber .mq-w{font-size:calc(46px*var(--fs));text-transform:uppercase;line-height:1;padding:0 .5em}
.t-barber .svc-cat{color:var(--at);border-color:var(--line);font-size:calc(40px*var(--fs));text-transform:uppercase;text-shadow:0 0 30px var(--glow2)}
.t-barber .svc-row{padding:20px 0}
.t-barber .svc-row:hover{padding-left:10px}
.t-barber .svc-n{font-size:18px}
.t-barber .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(28px*var(--fs));line-height:1;color:var(--at)}
.t-barber .gal-strip figure{border-radius:var(--rs);transform:rotateY(-6deg);transition:transform .7s var(--ease),box-shadow .5s}
.t-barber .gal-strip figure:hover{transform:rotateY(0) translateY(-8px)}
.t-barber .gal-strip img{filter:grayscale(1) contrast(1.1);transition:filter .6s var(--ease),transform .8s var(--ease)}
.t-barber .gal-strip figure:hover img{filter:none}
.t-barber .about-ph img{filter:grayscale(.6)}
.t-barber .feats li{border-top:2px solid var(--accent)}
.t-barber .feats h3{font-size:calc(34px*var(--fs));text-transform:uppercase;line-height:.95}
.t-barber .rt-num{font-size:calc(clamp(140px,22vw,320px)*var(--fs))}
@media (max-width:900px){.bb-pole.bb-sc{width:220px;top:100px}.bb-pole{top:110px;height:240px}.pole-cap{width:56px;height:24px}.pole-glass{width:42px}}
@media (max-width:760px){
  .bb-hero{min-height:min(96svh,780px);padding-top:120px}
  .bb-pole{right:16px;top:96px;height:180px;opacity:.9}
  .bb-pole.bb-sc{width:150px;height:auto;right:8px;top:84px}
  .bb-title{max-width:none}
  .bb-act,.bb-act .btn{width:100%}
  .t-barber .mq-w{font-size:calc(34px*var(--fs))}
}`,
};

// ───────── 2. Маникюр: «Пудра» — перламутр, глянцевые капли ─────────
const nails = {
  services: 'tabs',
  gallery: 'masonry',
  titles: { services: 'Прайс', gallery: 'Наши работы', about: 'О студии', features: 'За что нас выбирают', booking: 'Запись к мастеру' },
  book: { pick: 'pills', staff: 'Мастер', staffOf: 'мастеров' },
  featMark: '<i class="oval" aria-hidden="true"></i>',
  hero(X) {
    const k = kit(X);
    const { c } = X;
    const second = (c.photos || []).find((u) => u !== X.heroSrc);
    return `<section class="hero intro nl-hero"><div class="nl-iris" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap nl-grid">
<div class="nl-txt">
<p class="nl-kick fade" style="--d:.05s"><i></i>${esc(k.kick)}</p>
<h1 class="nl-title">${words(c.name)}</h1>
<p class="nl-tag fade" style="--d:.55s">${esc(c.tagline)}</p>
<p class="nl-sub fade" style="--d:.65s">${esc(c.sub)}</p>
<div class="nl-act fade" style="--d:.8s">${k.cta}${k.prices('Смотреть прайс')}</div>
<div class="nl-foot fade" style="--d:1s">${k.rchip}${k.open}</div>
</div>
<div class="nl-vis fade" style="--d:.25s" data-tilt="14">${k.media('nl-arch sheen')}${second ? `<div class="ph nl-dot">${img(second, c.name)}</div>` : ''}<i class="drop d1"></i><i class="drop d2"></i><i class="drop d3"></i>${k.fRate('nl-c1', 90, 0)}${k.fPrice('nl-c2', 60, 1.5)}</div>
</div></section>`;
  },
  css: () => `
.nl-hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(40px,6vw,88px) 0 clamp(40px,5vw,72px)}
.nl-iris{position:absolute;inset:-10% -10% 0;z-index:-1;pointer-events:none}
.nl-iris i{position:absolute;width:46vmax;aspect-ratio:1;border-radius:42% 58% 63% 37%/45% 40% 60% 55%;background:conic-gradient(from 0deg,var(--accent),#f7c6d9,#c9b8ff,#bfe8ff,#ffe1c4,var(--accent));opacity:.32;filter:blur(70px);animation:iris 16s linear infinite}
.nl-iris i:nth-child(1){right:-12%;top:-20%}
.nl-iris i:nth-child(2){left:-18%;bottom:-30%;animation-duration:22s;animation-direction:reverse;opacity:.22}
.nl-iris i:nth-child(3){left:40%;top:30%;width:22vmax;opacity:.18;animation-duration:12s}
@keyframes iris{to{transform:rotate(360deg)}}
.nl-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:clamp(40px,6vw,104px);align-items:center}
.nl-kick{display:inline-flex;align-items:center;gap:10px;color:var(--muted);margin-bottom:28px;font-size:16px;padding:8px 16px 8px 12px;border-radius:999px;border:1px solid var(--line);background:color-mix(in srgb,var(--surface) 60%,transparent)}
.nl-kick i{width:10px;height:14px;border-radius:50% 50% 46% 46%/62% 62% 38% 38%;background:var(--accent);box-shadow:0 0 12px var(--glow)}
.nl-title{font-size:calc(clamp(56px,8.2vw,128px)*var(--fs));line-height:1;margin-bottom:32px}
.nl-title .w:last-child>span{font-style:italic;color:var(--at)}
.nl-tag{font-size:clamp(20px,2vw,26px);line-height:1.35;max-width:20em}
.nl-sub{color:var(--muted);max-width:30em;margin-top:12px}
.nl-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:40px}
.nl-foot{display:flex;flex-wrap:wrap;align-items:center;gap:12px 28px;margin-top:40px;font-size:15px;color:var(--muted)}
.nl-foot .rchip{color:var(--ink)}
.nl-vis{position:relative;padding:0 0 56px 56px;--rx:3deg;--ry:-9deg}
.nl-arch{aspect-ratio:4/5;border-radius:999px 999px var(--r) var(--r);box-shadow:0 60px 100px -40px var(--glow),0 0 0 10px color-mix(in srgb,var(--surface) 70%,transparent)}
.nl-dot{position:absolute;left:0;bottom:0;width:40%;aspect-ratio:1;border-radius:50%;border:10px solid var(--bg);transform:translateZ(50px);box-shadow:0 30px 60px -20px rgba(0,0,0,.35)}
.drop{position:absolute;display:block;width:44px;height:64px;border-radius:50% 50% 46% 46%/62% 62% 38% 38%;background:radial-gradient(circle at 34% 26%,#fff 0 7%,color-mix(in srgb,var(--accent) 45%,#fff) 16%,var(--accent) 46%,var(--deep) 82%);box-shadow:inset -6px -10px 16px rgba(0,0,0,.25),0 22px 36px -14px var(--glow);animation:floaty 5s ease-in-out infinite;transform:translateZ(110px) rotate(-14deg)}
.drop.d1{right:-14px;top:12%}
.drop.d2{right:18%;top:-14px;width:30px;height:44px;animation-delay:-2s;transform:translateZ(70px) rotate(18deg);background:radial-gradient(circle at 34% 26%,#fff 0 7%,#f5d6e2 18%,#d9a1b5 50%,#9b5a72 85%)}
.drop.d3{left:22%;top:40%;width:24px;height:34px;animation-delay:-3.5s;transform:translateZ(140px) rotate(-30deg);background:radial-gradient(circle at 34% 26%,#fff 0 8%,#efe3ff 20%,#b9a2e6 55%,#6c5aa0 90%)}
.nl-c1{right:-18px;bottom:22%}
.nl-c2{left:34%;bottom:-6px}
.t-nails .sec-services .sec-head{flex-direction:column;align-items:center;text-align:center}
.t-nails .sec-services .sh-t{display:flex;flex-direction:column;align-items:center}
.t-nails .svc-tabs{background:color-mix(in srgb,var(--surface) 85%,transparent);border:1px solid var(--line);border-radius:calc(var(--r) + 8px);padding:clamp(24px,5vw,64px);box-shadow:0 60px 120px -60px var(--glow)}
.t-nails .tabs{justify-content:center;margin-bottom:40px}
.t-nails .svc-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(32px,5vw,80px)}
.t-nails .svc-row{padding:22px 0}
.t-nails .svc-n{font-size:18px}
.t-nails .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs))}
.t-nails .more-btn{display:flex;margin:32px auto 0}
.t-nails .gal-masonry figure{box-shadow:0 20px 50px -30px var(--glow)}
.oval{display:block;width:22px;height:32px;border-radius:50% 50% 46% 46%/62% 62% 38% 38%;background:radial-gradient(circle at 34% 26%,#fff 0 8%,color-mix(in srgb,var(--accent) 45%,#fff) 18%,var(--accent) 50%,var(--deep) 88%);box-shadow:0 10px 20px -6px var(--glow);margin-bottom:24px}
.t-nails .sec-rating .rt{grid-template-columns:1fr;justify-items:center;text-align:center;gap:16px}
.t-nails .rt-txt p{margin-inline:auto}
@media (max-width:900px){
  .nl-grid{grid-template-columns:1fr}
  .nl-vis{padding:0 0 40px 40px;max-width:520px;margin:0 auto;width:100%}
  .t-nails .svc-list{grid-template-columns:1fr}
  .t-nails .tabs{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;margin-inline:-8px;padding:0 8px 4px}
  .t-nails .tab{flex:none}
  .nl-c1{right:-4px}
}`,
};

// ───────── 3. Салон красоты: «Ателье» — тёмный люкс, портрет в светящемся кольце ─────────
const beauty = {
  services: 'accordion',
  gallery: 'mosaic',
  titles: { services: 'Услуги', gallery: 'Интерьер и работы', about: 'О салоне', features: 'Как мы работаем', booking: 'Запись в салон' },
  book: { pick: 'pills', staff: 'Мастер', staffOf: 'мастеров' },
  hero(X) {
    const k = kit(X, { px: 0.05 });
    const { c } = X;
    const ring = `${esc((c.kindLabel || 'Салон красоты').toUpperCase())} · ${esc((c.city || c.name).toUpperCase())} · `;
    return `<section class="hero intro bt-hero"><div class="aur" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap bt-grid">
<div class="bt-txt">
<p class="bt-kick fade" style="--d:.05s">${esc(k.kick)}</p>
<h1 class="bt-title">${words(c.name)}</h1>
<p class="bt-tag fade" style="--d:.6s">${esc(c.tagline)}</p>
<p class="bt-sub fade" style="--d:.7s">${esc(c.sub)}</p>
<div class="bt-act fade" style="--d:.85s">${k.cta}${k.prices('Услуги и цены')}</div>
</div>
<div class="bt-vis fade" style="--d:.3s" data-tilt="10">
<div class="bt-halo" aria-hidden="true"></div>
<svg class="bt-ring" viewBox="0 0 400 400" aria-hidden="true"><defs><path id="btc" d="M200 200m-182 0a182 182 0 1 1 364 0a182 182 0 1 1-364 0"/></defs><text font-size="15" letter-spacing="5"><textPath href="#btc">${ring}${ring}</textPath></text></svg>
${k.media('bt-oval sheen')}
${k.fRate('bt-c1', 90, 0)}${k.fHours('bt-c2', 60, 2)}
</div>
</div>
<div class="wrap bt-meta fade" style="--d:1s">
${k.place ? `<div><span class="k">Адрес</span><p>${esc(c.address || k.place)}</p></div>` : ''}
${k.hoursLabel ? `<div><span class="k">Сегодня</span><p data-open>${esc(k.hoursLabel)}</p></div>` : ''}
${c.phone ? `<div><span class="k">Телефон</span><p><a class="tn" href="${telHref(c.phone)}">${esc(c.phone)}</a></p></div>` : ''}
</div></section>`;
  },
  css: () => `
.bt-hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(40px,6vw,96px) 0 clamp(32px,4vw,56px)}
.bt-hero .aur i{opacity:.35}
.bt-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:clamp(40px,6vw,96px);align-items:center}
.bt-kick{color:var(--at);font-size:15px;letter-spacing:.14em;text-transform:uppercase;margin-bottom:28px}
.bt-title{font-size:calc(clamp(64px,10vw,168px)*var(--fs));line-height:.9;letter-spacing:-.035em}
.bt-title .w>span{background:linear-gradient(100deg,var(--ink) 0%,var(--ink) 30%,color-mix(in srgb,var(--accent) 70%,#fff) 45%,var(--ink) 60%,var(--ink) 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:wUp 1.1s var(--ease) forwards,gold 9s linear infinite;animation-delay:calc(var(--i)*70ms + 150ms),1.5s}
.still .bt-title .w>span{animation:none!important;color:var(--ink)}
@keyframes gold{from{background-position:0% 0}to{background-position:-250% 0}}
.bt-title .w:nth-child(even)>span{font-style:italic}
.bt-tag{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(24px,2.4vw,32px)*var(--fs));line-height:1.2;margin-top:32px;max-width:18em;color:var(--at)}
.bt-sub{color:var(--muted);margin-top:12px;max-width:30em}
.bt-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:36px}
.bt-vis{position:relative;aspect-ratio:1;max-width:560px;width:100%;margin-left:auto;display:grid;place-items:center;--rx:4deg;--ry:-8deg}
.bt-halo{position:absolute;inset:4%;border-radius:50%;background:conic-gradient(from var(--ang),var(--accent),transparent 30%,color-mix(in srgb,var(--accent) 50%,#fff) 50%,transparent 70%,var(--accent));filter:blur(28px);opacity:.75;animation:spin 8s linear infinite}
.bt-ring{position:absolute;inset:0;width:100%;height:100%;fill:var(--at);animation:spin2 40s linear infinite;transform:translateZ(30px)}
@keyframes spin2{to{rotate:360deg}}
.bt-oval{position:relative;width:76%;aspect-ratio:3/4;border-radius:50%;box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 60%,transparent),0 0 0 12px color-mix(in srgb,var(--bg) 70%,transparent),0 40px 100px -30px var(--glow);transform:translateZ(50px)}
.bt-c1{left:-4%;bottom:16%}
.bt-c2{right:-4%;top:12%}
.bt-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:clamp(40px,6vw,80px)}
.bt-meta>div{border-top:1px solid var(--line);padding-top:16px;position:relative}
.bt-meta>div::before{content:"";position:absolute;left:0;top:-1px;width:40px;height:1px;background:var(--accent);box-shadow:0 0 10px var(--glow)}
.bt-meta .k{display:block;color:var(--muted);font-size:14px;margin-bottom:6px}
.bt-meta p{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs));line-height:1.2}
.bt-meta .open::before{display:none}
.t-beauty .sec-about.has-ph .about{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr)}
.t-beauty .about-ph{order:-1;aspect-ratio:3/4;border-radius:999px 999px var(--r) var(--r)}
.t-beauty .about-lead{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(26px,2.6vw,38px)*var(--fs));line-height:1.2;letter-spacing:var(--dls)}
.svc-acc details{border-top:1px solid var(--line);transition:background-color .4s}
.svc-acc details:last-child{border-bottom:1px solid var(--line)}
.svc-acc details[open]{background:linear-gradient(180deg,var(--glow2),transparent 70%)}
.svc-acc summary{display:flex;align-items:center;gap:16px;padding:28px 16px;cursor:pointer;list-style:none}
.svc-acc summary::-webkit-details-marker{display:none}
.acc-t{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(30px,3.4vw,52px)*var(--fs));line-height:1;transition:color .3s,text-shadow .3s}
.svc-acc summary:hover .acc-t,details[open] .acc-t{color:var(--at);text-shadow:0 0 30px var(--glow2)}
.acc-n{color:var(--muted);font-size:15px;align-self:flex-start}
.acc-i{margin-left:auto;width:44px;height:44px;position:relative;flex:none;border:1px solid var(--line);border-radius:50%;transition:background-color .3s,border-color .3s}
details[open] .acc-i{background:var(--accent);border-color:var(--accent);color:var(--on);box-shadow:0 0 24px var(--glow)}
.acc-i::before,.acc-i::after{content:"";position:absolute;left:13px;right:13px;top:21px;height:1.5px;background:currentColor;transition:transform .35s var(--ease)}
.acc-i::after{transform:rotate(90deg)}
details[open] .acc-i::after{transform:rotate(0)}
.svc-acc ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(40px,6vw,96px);padding:0 16px 36px}
.t-beauty .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(22px*var(--fs));color:var(--at)}
.t-beauty .gal-mosaic figure{border-radius:var(--r)}
@media (max-width:900px){
  .bt-grid{grid-template-columns:1fr}
  .bt-vis{margin:0 auto;max-width:440px}
  .bt-meta{grid-template-columns:1fr;gap:0}
  .bt-meta>div{padding:16px 0}
  .svc-acc ul{grid-template-columns:1fr}
}`,
};

// ───────── 4. Кафе: «Бистро» — парящие тарелки, меню с предзаказом ─────────
const cafe = {
  services: 'menu',
  gallery: 'strip',
  cart: true,
  note: 'Нажмите на блюдо, чтобы добавить его в предзаказ',
  titles: { services: 'Меню', gallery: 'Блюда и зал', about: 'О нас', features: 'Почему к нам возвращаются', contacts: 'Приходите', booking: 'Бронь стола' },
  kick: { services: 'Кухня', booking: 'Бронь' },
  nav: { services: 'Меню' },
  bands: ['services'],
  book: { svc: 'Блюдо', pick: 'pills', form: 'Забронировать стол', lead: 'Выберите день, время и число гостей. Можно сразу добавить блюда из меню, приготовим к вашему приходу.', extra: { label: 'Гостей', options: ['1', '2', '3', '4', '5–6', '7–10', 'Больше 10'] }, perks: ['Стол будет ждать вас', 'Предзаказ приготовим к приходу', 'Ответим в течение 15 минут'] },
  mark: '<svg class="mq-m" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/></svg>',
  hero(X) {
    const k = kit(X, { px: 0.06 });
    const { c } = X;
    const dishes = (c.services || []).filter((s) => s.photo).slice(0, 3);
    const pick = dishes.length >= 2 ? dishes : (c.services || []).slice(0, 3);
    const plates = pick
      .map((s, i) => `<div class="plate p${i}" style="--z:${[110, 70, 140][i]}px;--fd:${-i * 1.7}s"><div class="pl-img ph">${X.tile(s.name, i)}${s.photo ? img(s.photo, s.name) : ''}</div><span class="pl-tag glass"><b>${esc(s.name)}</b>${s.price ? `<span class="tn">${esc(fmtPrice(s.price))}</span>` : ''}</span></div>`)
      .join('');
    return `<section class="hero intro cf-hero"><div class="cf-glow" aria-hidden="true"></div><div class="wrap cf-grid">
<div class="cf-in">
<p class="fade cf-open" style="--d:.05s">${k.open || esc(k.kick)}</p>
<h1 class="cf-title">${words(c.name)}</h1>
<p class="cf-tag fade" style="--d:.55s">${esc(c.tagline)}</p>
<p class="muted fade" style="--d:.65s">${esc(c.sub)}</p>
<div class="cf-act fade" style="--d:.8s">${k.cta}${k.prices('Меню')}</div>
${k.place ? `<p class="cf-addr fade" style="--d:.95s">${ICONS.pin}<span>${esc(k.place)}</span>${k.rchip}</p>` : ''}
</div>
<div class="cf-vis fade" style="--d:.25s" data-tilt="10">${k.media('cf-ph sheen')}<div class="steam" aria-hidden="true"><i></i><i></i><i></i></div>${plates}</div>
</div></section>`;
  },
  css: () => `
.cf-hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(40px,5vw,80px) 0 clamp(56px,7vw,104px)}
.cf-glow{position:absolute;z-index:-1;right:-10%;top:-20%;width:70vw;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--accent) 28%,transparent),transparent 62%);animation:breathe 8s ease-in-out infinite}
@keyframes breathe{50%{transform:scale(1.08);opacity:.8}}
.cf-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(40px,6vw,96px);align-items:center}
.cf-open{font-size:15px;color:var(--muted)}
.cf-title{font-size:calc(clamp(56px,7vw,116px)*var(--fs));line-height:.95;margin:24px 0 28px}
.cf-title .w:last-child>span{font-style:italic;color:var(--at)}
.cf-tag{font-family:var(--fd);font-weight:var(--dw);font-size:calc(26px*var(--fs));line-height:1.25;margin-bottom:12px}
.cf-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:36px}
.cf-addr{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-top:36px;padding-top:24px;border-top:1px solid var(--line);color:var(--muted);font-size:15px}
.cf-addr .rchip{color:var(--ink);margin-left:auto}
.cf-vis{position:relative;aspect-ratio:4/5;--rx:3deg;--ry:-10deg;margin:0 40px 0 30px}
.cf-ph{position:absolute;inset:0;border-radius:calc(var(--r) + 16px) calc(var(--r) + 16px) 999px 999px;box-shadow:0 60px 110px -40px var(--glow)}
.steam{position:absolute;left:50%;top:-6%;width:120px;height:140px;transform:translateX(-50%) translateZ(40px);pointer-events:none}
.steam i{position:absolute;bottom:0;left:40%;width:16px;height:90px;border-radius:50%;background:linear-gradient(to top,color-mix(in srgb,var(--ink) 18%,transparent),transparent);filter:blur(8px);animation:steam 4s ease-in-out infinite}
.steam i:nth-child(2){left:20%;animation-delay:-1.3s}
.steam i:nth-child(3){left:62%;animation-delay:-2.6s}
@keyframes steam{0%{transform:translateY(20px) scaleY(.6);opacity:0}40%{opacity:.9}100%{transform:translateY(-50px) translateX(10px) scaleY(1.2);opacity:0}}
.plate{position:absolute;width:34%;transform:translateZ(var(--z));animation:floaty 6s ease-in-out infinite;animation-delay:var(--fd)}
.plate.p0{left:-14%;top:10%}
.plate.p1{right:-16%;top:38%;width:30%}
.plate.p2{left:4%;bottom:-6%;width:28%}
.pl-img{aspect-ratio:1;border-radius:50%;border:6px solid var(--surface);box-shadow:0 30px 50px -18px rgba(0,0,0,.45),0 0 40px -10px var(--glow)}
.pl-img .tile{font-size:clamp(32px,4vw,56px)}
.pl-tag{position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;padding:6px 12px;border-radius:12px;font-size:12px;line-height:1.25;white-space:nowrap;box-shadow:0 10px 24px -10px rgba(0,0,0,.35);max-width:180px}
.pl-tag b{font-weight:600;overflow:hidden;text-overflow:ellipsis;max-width:160px}
.pl-tag span{color:var(--at);font-weight:600}
.t-cafe .mq{background:var(--inv);color:var(--inv-ink);border:0;padding:22px 0}
.t-cafe .mq-w{font-size:calc(30px*var(--fs));font-style:italic}
.t-cafe .sec-services{background:radial-gradient(ellipse 60% 40% at 50% 0%,var(--glow2),transparent),var(--surface)}
.t-cafe .sec-services .sec-head{flex-direction:column;align-items:center;text-align:center}
.t-cafe .sec-services .sh-t{display:flex;flex-direction:column;align-items:center}
.t-cafe .sec-services .h2{font-size:calc(clamp(48px,7vw,104px)*var(--fs))}
.menu-card{max-width:1100px;margin:0 auto}
.menu-grp+.menu-grp{margin-top:72px}
.menu-cat{display:flex;align-items:center;gap:24px;font-size:calc(32px*var(--fs));margin-bottom:24px;text-align:center;font-style:italic}
.menu-cat::before,.menu-cat::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--accent))}
.menu-cat::after{background:linear-gradient(90deg,var(--accent),transparent)}
.menu-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(40px,6vw,88px)}
.menu-list li{display:flex;gap:16px;align-items:center;padding:16px 10px;border-radius:var(--rs);border-bottom:0;transition:background-color .3s}
.menu-list li:hover{background:color-mix(in srgb,var(--bg) 70%,transparent)}
.menu-list li::before{display:none}
.menu-t{flex:1;min-width:0}
.menu-top{display:flex;align-items:baseline;gap:12px}
.menu-top .svc-n{font-family:var(--fd);font-weight:var(--dw);font-size:calc(21px*var(--fs));line-height:1.25}
.menu-top .price{font-weight:600;color:var(--at)}
.menu-t .svc-d{display:block;margin-top:4px}
.menu-list li:hover .svc-n{color:var(--at)}
.thumb{width:72px;height:72px;border-radius:50%;flex:none;box-shadow:0 10px 24px -10px rgba(0,0,0,.4);transition:transform .5s var(--spring)}
.menu-list li:hover .thumb{transform:rotate(-12deg) scale(1.08)}
.t-cafe .more-btn{display:flex;margin:24px auto 0}
.t-cafe .gal-strip figure{aspect-ratio:4/5;border-radius:var(--r)}
.t-cafe .sec-about.has-ph .about{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.t-cafe .about-ph{order:-1;aspect-ratio:1;border-radius:50%}
@media (max-width:900px){
  .cf-grid{grid-template-columns:1fr}
  .cf-vis{max-width:440px;margin:20px auto 30px;width:80%}
  .plate.p0{left:-3%}.plate.p1{right:-4%}.pl-tag{max-width:min(145px,40vw)}.pl-tag b{max-width:100%}
  .menu-list{grid-template-columns:1fr}
  .thumb{width:56px;height:56px}
  .cf-addr .rchip{margin-left:0}
}`,
};

// ───────── 5. Пекарня: «Печь» — тёплое свечение, витрина с корзиной ─────────
const bakery = {
  services: 'cards',
  gallery: 'grid',
  cart: true,
  titles: { services: 'Сегодня на витрине', gallery: 'Из нашей печи', about: 'О пекарне', features: 'Как мы печём', contacts: 'Заходите', booking: 'Ваш заказ' },
  kick: { services: 'Витрина', booking: 'Заказ' },
  nav: { services: 'Витрина' },
  book: { form: 'Оформить заказ', timeLabel: 'К какому часу', lead: 'Соберите заказ на витрине, выберите день и час. Отложим горячим или испечём к нужному времени.', perks: ['Отложим к нужному часу', 'Торты на заказ за 2 дня', 'Оплата при получении'] },
  mark: '<svg class="mq-m" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 2v16M3 6l14 8M17 6L3 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  hero(X) {
    const k = kit(X, { px: 0.06 });
    const { c } = X;
    const top = (c.services || []).slice(0, 3);
    const stack = top
      .map((s, i) => `<button type="button" class="bk-pc glass" style="--z:${[120, 80, 40][i]}px;--fd:${-i * 1.4}s" data-add="${esc(s.name)}" data-price="${Number(String(s.price || '').replace(/[^\d]/g, '').slice(0, 7)) || 0}"><span class="bk-pc-ph ph">${X.tile(s.name, i)}${s.photo ? img(s.photo, s.name) : ''}</span><span class="bk-pc-t"><b>${esc(s.name)}</b><span class="tn">${esc(fmtPrice(s.price))}</span></span><span class="bk-pc-i">${ICONS.plus}</span></button>`)
      .join('');
    return `<section class="hero intro bk-hero"><div class="wrap"><div class="bk-card ${X.heroSrc ? 'has-img' : 'no-img'}">
${k.media('bk-ph')}<div class="bk-oven" aria-hidden="true"></div>
<div class="bk-panel glass fade" style="--d:.15s">
<p class="bk-kick">${k.open || esc(k.kick)}</p>
<h1 class="bk-title">${words(c.name, 2)}</h1>
<p class="bk-tag">${esc(c.tagline)}</p>
<p class="muted">${esc(c.sub)}</p>
<div class="bk-act">${k.cta}${k.prices('Что сегодня на витрине')}</div>
<div class="bk-foot">${k.rchip}</div>
</div>
${stack ? `<div class="bk-stack fade" style="--d:.6s" data-tilt="12">${stack}</div>` : ''}
<div class="bk-stamp" aria-hidden="true"><svg viewBox="0 0 200 200"><defs><path id="bkc" d="M100 100m-72 0a72 72 0 1 1 144 0a72 72 0 1 1-144 0"/></defs><circle cx="100" cy="100" r="98" fill="var(--accent)"/><text font-size="17" letter-spacing="3.2" fill="var(--on)" font-family="var(--fb)" font-weight="600"><textPath href="#bkc">СВЕЖАЯ ВЫПЕЧКА · КАЖДОЕ УТРО ·</textPath></text><path d="M100 70v60M86 84c8 2 12 8 14 14M114 84c-8 2-12 8-14 14M86 102c8 2 12 8 14 14M114 102c-8 2-12 8-14 14" stroke="var(--on)" stroke-width="3" fill="none" stroke-linecap="round"/></svg></div>
</div></div></section>`;
  },
  css: () => `
.bk-hero{padding:16px 0 0}
.bk-card{position:relative;border-radius:calc(var(--r) + 12px);overflow:hidden;min-height:min(calc(100svh - 120px),800px);display:flex;align-items:flex-end;padding:clamp(16px,3vw,32px);isolation:isolate;background:#2a1a10}
.bk-ph{position:absolute;inset:0;z-index:-2}
.bk-ph img{filter:saturate(1.15) brightness(.9)}
.bk-card.no-img .bk-ph>svg{left:auto;width:62%}
.bk-oven{position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse 60% 50% at 70% 110%,rgba(255,140,40,.55),transparent 70%),linear-gradient(to right,rgba(30,16,8,.55),transparent 60%);mix-blend-mode:screen;animation:oven 5s ease-in-out infinite}
.bk-card.has-img .bk-oven{background:radial-gradient(ellipse 60% 50% at 70% 110%,rgba(255,140,40,.5),transparent 70%),linear-gradient(to right,rgba(20,10,4,.6),transparent 65%);mix-blend-mode:normal}
@keyframes oven{50%{opacity:.75}}
.bk-panel{position:relative;border-radius:var(--r);padding:clamp(28px,4vw,52px);max-width:600px;box-shadow:0 40px 80px -30px rgba(0,0,0,.5)}
.bk-kick{font-size:15px;color:var(--muted);margin-bottom:18px}
.bk-title{font-size:calc(clamp(48px,6.2vw,100px)*var(--fs));line-height:1;margin-bottom:20px}
.bk-tag{font-size:clamp(19px,1.7vw,23px);line-height:1.35;margin-bottom:8px}
.bk-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:32px}
.bk-foot{display:flex;flex-wrap:wrap;gap:12px 28px;align-items:center;margin-top:24px;font-size:15px;color:var(--muted)}
.bk-foot:empty{display:none}
.bk-foot .rchip{color:var(--ink)}
.bk-stack{position:absolute;right:clamp(24px,4vw,56px);bottom:clamp(24px,4vw,56px);display:grid;gap:12px;width:min(320px,32%);--rx:6deg;--ry:-16deg}
.bk-pc{display:flex;align-items:center;gap:12px;padding:10px 12px 10px 10px;border-radius:18px;text-align:left;cursor:pointer;transform:translateZ(var(--z));animation:floaty 6s ease-in-out infinite;animation-delay:var(--fd);box-shadow:0 24px 50px -20px rgba(0,0,0,.6),0 0 40px -16px rgba(255,150,60,.8);color:var(--ink);transition:box-shadow .3s}
.bk-pc:hover{box-shadow:0 24px 50px -20px rgba(0,0,0,.6),0 0 0 2px var(--accent),0 0 40px -6px var(--glow)}
.bk-pc-ph{width:56px;height:56px;border-radius:14px;flex:none}
.bk-pc-ph .tile{font-size:28px}
.bk-pc-t{display:flex;flex-direction:column;min-width:0;flex:1;font-size:14px;line-height:1.3}
.bk-pc-t b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bk-pc-t span{color:var(--at);font-weight:600}
.bk-pc-i{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--accent);color:var(--on);flex:none;box-shadow:0 0 16px var(--glow)}
.bk-stamp{position:absolute;top:clamp(16px,3vw,40px);right:clamp(16px,3vw,40px);width:clamp(112px,12vw,172px);animation:bkSpin 30s linear infinite;filter:drop-shadow(0 0 24px var(--glow))}
@keyframes bkSpin{to{transform:rotate(360deg)}}
.t-bakery .mq{border:0;background:var(--soft);color:var(--at);padding:24px 0}
.t-bakery .mq-w{font-size:calc(34px*var(--fs))}
.t-bakery .sec-services .sec-head{align-items:flex-end}
.t-bakery .more-btn{display:flex;margin:32px auto 0}
.t-bakery .feats li{background:var(--soft);border-color:transparent}
.t-bakery .about-ph{border-radius:calc(var(--r) + 12px)}
.t-bakery .gal-grid figure{border-radius:var(--r)}
@media (max-width:1000px){.bk-stack{display:none}}
@media (max-width:760px){
  .bk-card{min-height:0;display:block;padding:0;background:var(--surface)}
  .bk-ph{position:relative;aspect-ratio:4/3;z-index:0}
  .bk-oven{bottom:auto;height:calc(100vw*.75 - 2*var(--g))}
  .bk-card.no-img .bk-ph>svg{width:100%}
  .bk-panel{border-radius:0;padding:28px 24px 32px;box-shadow:none;background:var(--surface)}
  .bk-stamp{width:96px;top:12px;right:12px}
}`,
};

// ───────── 6. Фитнес: «Зал» — неон, объёмный шрифт, пульс ─────────
const fitness = {
  services: 'plans',
  gallery: 'grid',
  note: 'Выберите абонемент, и мы ответим в течение дня',
  titles: { services: 'Абонементы и цены', gallery: 'Зал', about: 'О клубе', features: 'Что внутри', booking: 'Пробная тренировка' },
  kick: { services: 'Абонементы', booking: 'Первый шаг' },
  bands: ['rating'],
  book: { svc: 'Что интересно', pick: 'tiles', staff: 'Тренер', staffOf: 'тренеров', form: 'Записаться на пробную', lead: 'Покажем зал, подберём программу и абонемент. Первая тренировка с тренером бесплатно.', extra: { label: 'Цель', options: ['Похудеть', 'Набрать массу', 'Быть в форме', 'Восстановиться после травмы', 'Пока не знаю'] }, perks: ['Первая тренировка бесплатно', 'Тренер составит программу', 'Без навязанных покупок'] },
  mark: '<span class="mq-m mq-sl" aria-hidden="true">/</span>',
  hero(X) {
    const k = kit(X);
    const { c } = X;
    const h0 = c.hours?.[0];
    const plan = (c.services || []).find((s) => /абонем|карт|тариф/i.test(s.cat) && /\d/.test(s.price));
    const mp = plan ? { s: plan } : minPrice(c.services);
    const stats = [
      c.rating ? `<div><b class="tn" data-count="${Number(c.rating)}">${num(c.rating)}</b><span>${c.reviews ? `${c.reviews} ${reviewsWord(c.reviews)} на ${esc(c.sourceLabel || 'картах')}` : 'оценка на картах'}</span></div>` : '',
      h0 ? `<div><b class="tn">${esc(shortHours(h0.t))}</b><span>${esc((h0.d || 'часы работы').toLowerCase())}</span></div>` : '',
      mp ? `<div><b class="tn">${esc(fmtPrice(mp.s.price).replace(/^от\s*/i, ''))}</b><span>${esc(mp.s.name.toLowerCase())}</span></div>` : '',
    ].filter(Boolean);
    return `<section class="hero intro fi-hero ${X.heroSrc ? 'has-img' : 'no-img'}"><div class="fi-grid-bg" aria-hidden="true"></div><div class="wrap fi-grid">
<div class="fi-txt">
<p class="fi-kick fade" style="--d:.05s"><i></i>${esc(c.name)}${c.city ? `, ${esc(c.city)}` : ''}</p>
<h1 class="fi-title">${words(c.tagline)}</h1>
<p class="fi-sub fade" style="--d:.7s">${esc(c.sub)}</p>
<div class="fi-act fade" style="--d:.85s">${k.cta}${k.prices('Абонементы')}</div>
</div>
<div class="fi-vis fade" style="--d:.3s" data-tilt="12">${k.media('fi-ph sheen')}<svg class="ecg" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40h110l14-28 18 56 16-46 12 18h70l10-14 12 26 10-12h128"/></svg>${k.fRate('fi-c1', 100, 0)}</div>
</div>
${stats.length ? `<div class="wrap fi-stats fade" style="--d:1s">${stats.join('')}</div>` : ''}
</section>`;
  },
  css: () => `
.fi-hero{position:relative;isolation:isolate;background:var(--inv);color:var(--inv-ink);padding:clamp(48px,7vw,104px) 0 0;overflow:hidden}
.fi-grid-bg{position:absolute;inset:0;z-index:-1;background-image:linear-gradient(color-mix(in srgb,var(--accent) 14%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 14%,transparent) 1px,transparent 1px);background-size:64px 64px;-webkit-mask:radial-gradient(ellipse 70% 70% at 70% 40%,#000,transparent 75%);mask:radial-gradient(ellipse 70% 70% at 70% 40%,#000,transparent 75%);animation:gridMove 12s linear infinite}
@keyframes gridMove{to{background-position:64px 64px,64px 64px}}
.fi-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr);gap:clamp(32px,5vw,80px);align-items:end}
.fi-kick{display:inline-flex;align-items:center;gap:10px;font-size:15px;opacity:.8;margin-bottom:28px}
.fi-kick i{width:10px;height:10px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent);animation:pulse 1.2s ease-in-out infinite}
.fi-title{font-size:calc(clamp(44px,7.4vw,124px)*var(--fs));line-height:.94;letter-spacing:-.045em;text-transform:uppercase;font-style:italic}
.fi-title{filter:drop-shadow(0 0 26px var(--glow2))}
.fi-title .w{padding:0 .16em .12em 0;margin:0 -.16em -.12em 0}
.fi-title .w>span{text-shadow:1px 1px 0 var(--deep),2px 2px 0 var(--deep),3px 3px 0 var(--deep),4px 4px 0 var(--deep),5px 5px 0 var(--deep)}
.fi-title .w:nth-child(3n+2)>span{color:var(--accent);text-shadow:1px 1px 0 var(--deep),2px 2px 0 var(--deep),3px 3px 0 var(--deep),4px 4px 0 var(--deep),5px 5px 0 rgba(0,0,0,.6)}
.fi-sub{max-width:30em;opacity:.75;margin-top:32px;font-size:18px}
.fi-act{margin-top:36px;display:flex;flex-wrap:wrap;gap:12px}
.fi-hero .btn.ghost:hover{background:var(--inv-ink);color:var(--inv);border-color:var(--inv-ink)}
.fi-vis{position:relative;aspect-ratio:4/5;margin:0 20px 20px 0;--rx:4deg;--ry:-12deg}
.fi-vis::before{content:"";position:absolute;inset:-2px;border-radius:calc(var(--rs) + 2px);background:conic-gradient(from var(--ang),var(--accent),transparent 25%,transparent 50%,var(--accent) 75%,transparent);animation:spin 4s linear infinite;filter:blur(1px);box-shadow:0 0 60px -10px var(--glow)}
.fi-vis::after{content:"";position:absolute;left:24px;top:24px;right:-24px;bottom:-24px;z-index:-1;border:2px solid var(--accent);border-radius:var(--rs);box-shadow:0 0 30px var(--glow),inset 0 0 30px var(--glow2);transform:translateZ(-60px)}
.fi-ph{position:absolute;inset:2px;border-radius:var(--rs)}
.fi-ph img{filter:grayscale(.4) contrast(1.15)}
.ecg{position:absolute;left:-10%;right:-10%;bottom:18%;width:120%;height:70px;transform:translateZ(80px);overflow:visible}
.ecg path{fill:none;stroke:var(--accent);stroke-width:3;stroke-linejoin:round;filter:drop-shadow(0 0 6px var(--accent)) drop-shadow(0 0 16px var(--accent));stroke-dasharray:560;stroke-dashoffset:560;animation:ecg 2.6s linear infinite}
@keyframes ecg{0%{stroke-dashoffset:560}60%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
.fi-c1{left:-28px;top:12%}
.fi-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:clamp(56px,7vw,104px);border-top:1px solid color-mix(in srgb,var(--inv-ink) 20%,transparent)}
.fi-stats>div{padding:28px 24px 44px 0}
.fi-stats>div+div{padding-left:24px;border-left:1px solid color-mix(in srgb,var(--inv-ink) 20%,transparent)}
.fi-stats b{display:block;font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(36px,4.4vw,64px)*var(--fs));line-height:1;letter-spacing:-.04em;margin-bottom:12px;color:var(--accent);text-shadow:0 0 30px var(--glow)}
.fi-stats span{opacity:.65;font-size:15px}
.t-fitness .mq{background:var(--accent);color:var(--on);border:0;padding:18px 0;transform:skewY(-2deg);box-shadow:0 0 80px -10px var(--glow);position:relative;z-index:2;margin-top:-10px}
.t-fitness .mq-w{font-size:calc(56px*var(--fs));text-transform:uppercase;letter-spacing:-.03em;padding:0 .35em;font-style:italic}
.mq-sl{font-family:var(--fd);font-size:calc(56px*var(--fs));line-height:1;opacity:.5}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;perspective:1400px}
.plan{position:relative;border:1px solid var(--line);padding:32px;display:flex;flex-direction:column;border-radius:var(--r);background:var(--surface);transition:transform .6s var(--ease),box-shadow .5s var(--ease)}
.plan:hover{box-shadow:0 40px 80px -40px var(--glow)}
.plan h3{font-size:calc(20px*var(--fs))}
.plan-p{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(40px,4vw,56px)*var(--fs));line-height:1;letter-spacing:-.04em;margin:28px 0 12px}
.plan p{color:var(--muted);flex:1;font-size:15px}
.plan .btn{margin-top:28px}
.plan.hl{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 18%,var(--surface)),var(--surface) 60%);border-color:transparent;box-shadow:0 40px 90px -40px var(--glow)}
.plan.hl .plan-p{color:var(--accent);text-shadow:0 0 30px var(--glow)}
.plan-badge{position:absolute;top:-13px;left:32px;background:var(--accent);color:var(--on);font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;box-shadow:0 0 20px var(--glow);letter-spacing:.02em}
.plans-rest{margin-top:72px}
.t-fitness .svc-cat{font-size:calc(22px*var(--fs))}
.t-fitness .feats{grid-template-columns:1fr;gap:0}
.t-fitness .feats li{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);gap:32px;padding:36px 16px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;align-items:baseline}
.t-fitness .feats li:last-child{border-bottom:1px solid var(--line)}
.t-fitness .feats li:hover{box-shadow:none;background:var(--glow2)}
.t-fitness .feats .fnum{margin:0;font-family:var(--fd);font-size:calc(28px*var(--fs));color:var(--accent);text-shadow:0 0 16px var(--glow)}
.t-fitness .feats h3{font-size:calc(clamp(28px,3vw,44px)*var(--fs));text-transform:uppercase;letter-spacing:-.03em;margin:0;font-style:italic}
.t-fitness .feats p{font-size:18px}
.t-fitness .sec-rating{background:var(--inv);color:var(--inv-ink);padding-bottom:clamp(80px,10vw,144px)}
.t-fitness .sec-rating .rt-txt p{color:inherit;opacity:.7}
.t-fitness .rt-num{color:var(--accent);text-shadow:0 0 40px var(--glow),0 0 100px var(--glow)}
.t-fitness .gal-grid figure{border-radius:var(--rs)}
.t-fitness .gal-grid img{filter:grayscale(.5) contrast(1.1);transition:filter .5s,transform .9s var(--ease)}
.t-fitness .gal-grid figure:hover img{filter:none}
@media (max-width:900px){
  .fi-grid{grid-template-columns:1fr}
  .fi-vis{aspect-ratio:4/3;max-width:560px;margin-left:8px}
  .fi-c1{left:-8px}
  .fi-stats{grid-template-columns:1fr}
  .fi-stats>div,.fi-stats>div+div{padding:20px 0;border-left:0;border-bottom:1px solid color-mix(in srgb,var(--inv-ink) 20%,transparent)}
  .fi-stats>div:last-child{border-bottom:0;padding-bottom:40px}
  .t-fitness .feats li{grid-template-columns:1fr;gap:8px}
  .t-fitness .mq-w,.mq-sl{font-size:calc(38px*var(--fs))}
}`,
};

// ───────── 7. Йога: «Дыхание» — дышащая сфера ─────────
const yoga = {
  services: 'board',
  gallery: 'grid',
  titles: { services: 'Практики и цены', gallery: 'Студия', about: 'О студии', features: 'Что важно знать', booking: 'Запись на занятие' },
  kick: { services: 'Расписание и цены' },
  nav: { services: 'Практики' },
  aboutImage: false,
  book: { svc: 'Практика', pick: 'pills', staff: 'Преподаватель', staffOf: 'преподавателей', form: 'Записаться на занятие', perks: ['Можно прийти с нуля', 'Коврики и пледы есть', 'Перенос без штрафа за 3 часа'] },
  featMark: '<i class="ring" aria-hidden="true"></i>',
  hero(X) {
    const k = kit(X);
    const { c } = X;
    return `<section class="hero intro yg-hero"><div class="aur" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap yg-in">
<div class="yg-orb" aria-hidden="true"><i class="r1"></i><i class="r2"></i><i class="r3"></i><div class="yg-ball"></div><span class="yg-in-t">вдох</span><span class="yg-out-t">выдох</span></div>
<p class="yg-kick fade" style="--d:.05s">${esc(k.kick)}</p>
<h1 class="yg-title">${words(c.name)}</h1>
<p class="yg-tag fade" style="--d:.6s">${esc(c.tagline)}</p>
<div class="yg-act fade" style="--d:.8s">${k.cta}${k.prices('Практики и цены')}</div>
<div class="yg-foot fade" style="--d:1s">${k.open}${k.rchip}</div>
</div>
<div class="yg-dome-w">${k.media('yg-dome sheen')}</div>
</section>`;
  },
  css: () => `
.yg-hero{padding:clamp(40px,6vw,88px) 0 0;text-align:center;position:relative;isolation:isolate;overflow:hidden}
.yg-hero .aur i{opacity:.3}
.yg-in{display:flex;flex-direction:column;align-items:center;position:relative}
.yg-orb{position:relative;width:clamp(150px,16vw,210px);aspect-ratio:1;margin-bottom:28px;display:grid;place-items:center}
.yg-ball{position:absolute;inset:18%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0 6%,color-mix(in srgb,var(--accent) 35%,#fff) 22%,var(--accent) 62%,var(--deep) 100%);box-shadow:0 0 40px var(--glow),0 0 100px var(--glow2),inset -10px -14px 30px rgba(0,0,0,.25);animation:breath 8s ease-in-out infinite}
.yg-orb i{position:absolute;inset:0;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 50%,transparent);animation:ripple 8s ease-out infinite}
.yg-orb i.r2{animation-delay:-2.67s}
.yg-orb i.r3{animation-delay:-5.33s}
@keyframes breath{0%,100%{transform:scale(.78)}45%,55%{transform:scale(1.06)}}
@keyframes ripple{from{transform:scale(.6);opacity:.9}to{transform:scale(1.6);opacity:0}}
.yg-orb span{position:relative;z-index:2;font:600 13px/1 var(--fb);letter-spacing:.18em;text-transform:uppercase;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.3);grid-area:1/1}
.yg-in-t{animation:inT 8s ease-in-out infinite}
.yg-out-t{animation:inT 8s ease-in-out infinite -4s}
@keyframes inT{0%,10%{opacity:0}20%,40%{opacity:1}50%,100%{opacity:0}}
.still .yg-out-t{opacity:0}
.yg-kick{color:var(--muted);font-size:16px}
.yg-title{font-size:calc(clamp(52px,8.4vw,136px)*var(--fs));line-height:1;margin:20px 0 28px;max-width:13ch}
.yg-tag{font-size:clamp(19px,1.8vw,24px);max-width:24em;color:var(--muted);line-height:1.45}
.yg-act{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:40px}
.yg-foot{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 28px;margin-top:32px;font-size:15px;color:var(--muted)}
.yg-foot .rchip{color:var(--ink)}
.yg-dome-w{padding:clamp(48px,6vw,88px) var(--g) 0;perspective:1200px}
.yg-dome{aspect-ratio:2.3/1;border-radius:50% 50% 0 0/100% 100% 0 0;max-width:1440px;margin:0 auto;box-shadow:0 -30px 120px -40px var(--glow);transform:rotateX(calc(var(--sy,0)*-14deg + 8deg));transform-origin:50% 100%;transition:transform .2s linear}
.js .intro .yg-dome img{animation:ygIn 2.2s var(--ease) both .3s}
@keyframes ygIn{from{transform:scale(1.1);opacity:0}}
.t-yoga .sec-about .about{max-width:860px;margin:0 auto;text-align:center}
.t-yoga .sec-about .sec-head{justify-content:center}
.t-yoga .about-txt p{margin-inline:auto}
.t-yoga .about-lead{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(26px,2.8vw,38px)*var(--fs));line-height:1.3;letter-spacing:var(--dls)}
.t-yoga .chips{justify-content:center}
.t-yoga .sec-head{flex-direction:column;align-items:center;text-align:center}
.t-yoga .sh-t{display:flex;flex-direction:column;align-items:center}
.t-yoga .svc-board{max-width:880px;margin:0 auto;columns:1;background:color-mix(in srgb,var(--surface) 80%,transparent);border:1px solid var(--line);border-radius:calc(var(--r) + 8px);padding:clamp(24px,4vw,56px);box-shadow:0 60px 120px -60px var(--glow)}
.t-yoga .svc-board.one ul{grid-template-columns:1fr}
.t-yoga .svc-cat{text-align:center;border:0;color:var(--at);font-size:calc(22px*var(--fs));padding-bottom:8px}
.t-yoga .svc-row{padding:22px 0}
.t-yoga .svc-n{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs))}
.t-yoga .svc-row .price{font-size:18px}
.t-yoga .feats{text-align:center}
.t-yoga .feats p{margin-inline:auto}
.ring{display:block;width:48px;height:48px;border-radius:50%;margin:0 auto 24px;background:radial-gradient(circle at 35% 30%,#fff 0 8%,color-mix(in srgb,var(--accent) 35%,#fff) 25%,var(--accent) 70%);box-shadow:0 0 24px var(--glow);animation:breath 8s ease-in-out infinite}
.t-yoga .sec-rating .rt{grid-template-columns:1fr;justify-items:center;text-align:center;gap:16px}
.t-yoga .rt-txt p{margin-inline:auto}
.t-yoga .gal-grid figure{border-radius:calc(var(--r) + 12px)}
@media (max-width:900px){
  .yg-dome{aspect-ratio:1.3/1}
}`,
};

// ───────── 8. Автосервис: «Бокс» — тахометр, 3D-сетка, сканер ─────────
const gauge = (label) => {
  let ticks = '';
  for (let i = 0; i <= 40; i++) {
    const a = (-120 + i * 6) * (Math.PI / 180);
    const big = i % 5 === 0;
    const r1 = big ? 70 : 76, r2 = 84;
    ticks += `<line x1="${(100 + r1 * Math.sin(a)).toFixed(1)}" y1="${(100 - r1 * Math.cos(a)).toFixed(1)}" x2="${(100 + r2 * Math.sin(a)).toFixed(1)}" y2="${(100 - r2 * Math.cos(a)).toFixed(1)}"${i >= 32 ? ' class="red"' : ''}${big ? ' stroke-width="2.4"' : ''}/>`;
  }
  return `<div class="gauge glass" aria-hidden="true"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" class="g-bg"/><path class="g-arc" d="M27 142A84 84 0 1 1 173 142"/><g class="g-t">${ticks}</g><g class="g-n"><line x1="100" y1="100" x2="100" y2="34"/><circle cx="100" cy="100" r="8"/></g></svg><span class="g-l">${esc(label)}</span></div>`;
};
const auto = {
  services: 'table',
  gallery: 'mosaic',
  titles: { services: 'Работы и цены', gallery: 'Сервис', about: 'О сервисе', features: 'Наши правила', steps: 'Как проходит ремонт', contacts: 'Как заехать', booking: 'Запись на ремонт' },
  kick: { services: 'Прайс', steps: 'Процесс' },
  book: { svc: 'Работа', pick: 'rows', form: 'Записаться на ремонт', lead: 'Опишите машину и выберите время. Мастер освободит подъёмник и назовёт цену до начала работ.', extra: { label: 'Марка и модель', ph: 'Например, Kia Rio 2018' }, perks: ['Цена до начала работ', 'Покажем снятые детали', 'Гарантия на работы'] },
  featMark: `<span class="fm">${ICONS.check}</span>`,
  hero(X) {
    const k = kit(X);
    const { c } = X;
    const f = (c.features || []).filter((x) => x && x.t);
    const bar = [
      k.place ? `<div><span class="k">Адрес</span><p>${esc(c.address || k.place)}</p></div>` : '',
      k.hoursLabel ? `<div><span class="k">Режим работы</span><p data-open>${esc(k.hoursLabel)}</p></div>` : '',
      c.rating ? `<div><span class="k">Оценка клиентов</span><p><a href="#rating">${stars(c.rating, 14)} <span class="tn">${num(c.rating)}</span></a></p></div>` : '',
      c.reviews ? `<div><span class="k">Отзывы</span><p>${c.reviews} ${reviewsWord(c.reviews)} на ${esc(c.sourceLabel || 'картах')}</p></div>` : '',
    ].filter(Boolean);
    return `<section class="hero intro au-hero"><div class="au-floor" aria-hidden="true"></div><div class="wrap au-grid">
<div class="au-txt">
<p class="au-kick fade" style="--d:.05s"><b>${esc(c.name)}</b>${k.open}</p>
<h1 class="au-title">${words(c.tagline)}</h1>
<p class="au-sub fade" style="--d:.7s">${esc(c.sub)}</p>
${f.length ? `<ul class="au-list fade" style="--d:.8s">${f.slice(0, 3).map((x) => `<li>${ICONS.check}<span>${esc(x.t)}</span></li>`).join('')}</ul>` : ''}
<div class="au-act fade" style="--d:.95s">${k.cta}${X.tel ? `<a class="au-phone" href="${X.tel}"><span>Или позвоните</span><b class="tn">${esc(c.phone)}</b></a>` : ''}</div>
</div>
<div class="au-vis fade" style="--d:.3s" data-tilt="10">${k.media('au-ph')}<i class="scan" aria-hidden="true"></i><i class="cm tl"></i><i class="cm tr"></i><i class="cm bl"></i><i class="cm br"></i><span class="au-hud">DIAG · OK</span>${gauge('диагностика')}</div>
</div>
${bar.length ? `<div class="wrap"><div class="au-bar glass fade" style="--d:1.05s">${bar.join('')}</div></div>` : ''}
</section>`;
  },
  css: () => `
.au-hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(40px,6vw,88px) 0 clamp(40px,5vw,64px)}
.au-floor{position:absolute;left:-50%;right:-50%;bottom:-10%;height:70%;z-index:-1;background-image:linear-gradient(color-mix(in srgb,var(--accent) 45%,transparent) 1.5px,transparent 1.5px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 45%,transparent) 1.5px,transparent 1.5px);background-size:70px 70px;transform:perspective(500px) rotateX(62deg);transform-origin:50% 100%;-webkit-mask:linear-gradient(to top,#000 10%,transparent 85%);mask:linear-gradient(to top,#000 10%,transparent 85%);animation:road 3s linear infinite;opacity:.55}
@keyframes road{to{background-position:0 70px,0 0}}
.au-hero::before{content:"";position:absolute;z-index:-1;left:50%;bottom:20%;width:80%;height:40%;transform:translateX(-50%);background:radial-gradient(ellipse,var(--glow2),transparent 70%);pointer-events:none}
.au-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:clamp(40px,6vw,96px);align-items:center}
.au-kick{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;font-size:15px;color:var(--muted);margin-bottom:28px}
.au-kick b{color:var(--ink);font-weight:600}
.au-title{font-size:calc(clamp(40px,5.4vw,86px)*var(--fs));line-height:1.02}
.au-title .w:nth-child(-n+1)>span{color:var(--accent);text-shadow:0 0 30px var(--glow)}
.au-sub{margin-top:28px;color:var(--muted);max-width:32em;font-size:18px}
.au-list{margin-top:28px;display:grid;gap:12px}
.au-list li{display:flex;gap:12px;align-items:center;font-weight:500}
.au-list svg{color:var(--on);background:var(--accent);border-radius:6px;padding:3px;width:24px;height:24px;flex:none;box-shadow:0 0 14px var(--glow)}
.au-act{margin-top:40px;display:flex;flex-wrap:wrap;align-items:center;gap:16px 40px}
.au-phone{display:flex;flex-direction:column;gap:4px}
.au-phone span{font-size:13px;color:var(--muted)}
.au-phone b{font-family:var(--fd);font-weight:var(--dw);font-size:calc(28px*var(--fs));line-height:1.1;transition:color .2s var(--ease),text-shadow .3s}
.au-phone:hover b{color:var(--at);text-shadow:0 0 20px var(--glow)}
.au-vis{position:relative;padding:20px;--rx:3deg;--ry:-10deg}
.au-ph{aspect-ratio:4/5;border-radius:var(--rs);box-shadow:0 50px 100px -40px var(--glow)}
.au-ph img{filter:contrast(1.1) saturate(.9)}
.scan{position:absolute;left:20px;right:20px;top:20px;height:3px;background:var(--accent);box-shadow:0 0 18px var(--accent),0 0 60px var(--glow);animation:scan 3.2s ease-in-out infinite;transform:translateZ(30px);z-index:2}
@keyframes scan{0%,100%{top:22px;opacity:0}10%,90%{opacity:1}50%{top:calc(100% - 24px)}}
.cm{position:absolute;width:28px;height:28px;border:2px solid var(--accent);filter:drop-shadow(0 0 6px var(--accent));transform:translateZ(40px)}
.cm.tl{left:0;top:0;border-right:0;border-bottom:0}
.cm.tr{right:0;top:0;border-left:0;border-bottom:0}
.cm.bl{left:0;bottom:0;border-right:0;border-top:0}
.cm.br{right:0;bottom:0;border-left:0;border-top:0}
.au-hud{position:absolute;right:36px;top:36px;font:600 12px/1 ui-monospace,monospace;letter-spacing:.12em;color:var(--accent);background:rgba(0,0,0,.55);padding:8px 10px;border-radius:4px;border:1px solid color-mix(in srgb,var(--accent) 50%,transparent);transform:translateZ(60px);text-shadow:0 0 8px var(--accent)}
.gauge{position:absolute;left:-36px;bottom:-24px;width:clamp(150px,15vw,200px);aspect-ratio:1;border-radius:50%;padding:8px;transform:translateZ(100px);box-shadow:0 30px 60px -20px rgba(0,0,0,.6),0 0 40px -10px var(--glow)}
.gauge svg{width:100%;height:100%;overflow:visible}
.g-bg{fill:color-mix(in srgb,var(--bg) 70%,transparent)}
.g-arc{fill:none;stroke:var(--accent);stroke-width:3;stroke-dasharray:400;stroke-dashoffset:400;filter:drop-shadow(0 0 4px var(--accent));animation:arc 2.4s var(--ease) forwards .6s}
.still .g-arc{stroke-dashoffset:0;animation:none}
@keyframes arc{to{stroke-dashoffset:0}}
.g-t line{stroke:var(--ink);stroke-width:1.2;opacity:.6}
.g-t line.red{stroke:#ff4d3a;opacity:1}
.g-n{transform-origin:100px 100px;transform:rotate(-120deg);animation:needle 5s cubic-bezier(.5,0,.3,1) infinite 1s}
.still .g-n{transform:rotate(40deg);animation:none}
.g-n line{stroke:#ff4d3a;stroke-width:3;stroke-linecap:round;filter:drop-shadow(0 0 4px #ff4d3a)}
.g-n circle{fill:var(--accent)}
@keyframes needle{0%{transform:rotate(-120deg)}30%{transform:rotate(90deg)}38%{transform:rotate(70deg)}60%,80%{transform:rotate(40deg)}100%{transform:rotate(-120deg)}}
.g-l{position:absolute;left:0;right:0;bottom:22%;text-align:center;font:600 10px/1 var(--fb);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.au-bar{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-top:clamp(56px,7vw,96px);border-radius:var(--rs);overflow:hidden}
.au-bar>div{padding:20px 24px}
.au-bar>div+div{border-left:1px solid var(--line)}
.au-bar .k{display:block;font-size:13px;color:var(--muted);margin-bottom:6px}
.au-bar p{font-weight:500}
.au-bar .open::before{display:none}
.au-bar .stars{vertical-align:-2px}
.svc-table{border-top:2px solid var(--accent);box-shadow:0 -12px 30px -20px var(--glow)}
.st-h,.st-row{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) 170px;gap:24px}
.st-h{padding:14px 12px;font-size:13px;color:var(--muted);border-bottom:1px solid var(--line)}
.st-h span:last-child{text-align:right}
.st-cat{padding:36px 12px 12px;font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs));display:flex;align-items:center;gap:12px}
.st-cat::before{content:"";width:10px;height:10px;background:var(--accent);flex:none;box-shadow:0 0 12px var(--accent)}
.st-row{padding:18px 12px;border-bottom:1px solid var(--line);align-items:baseline;transition:background-color .2s var(--ease)}
.st-row:hover{background:linear-gradient(90deg,var(--glow2),transparent)}
.st-row .svc-n{font-weight:500}
.st-row .svc-d{font-size:15px}
.st-row .price{text-align:right;font-family:var(--fd);font-weight:var(--dw);font-size:calc(20px*var(--fs));color:var(--at)}
.t-auto .more-btn{margin-left:12px}
.t-auto .steps li::before{font-family:var(--fd);font-weight:var(--dw);font-size:calc(52px*var(--fs));line-height:1;margin-bottom:24px;text-shadow:0 0 24px var(--glow)}
.fm{display:grid;place-items:center;width:44px;height:44px;background:var(--accent);color:var(--on);border-radius:var(--rs);margin-bottom:24px;box-shadow:0 0 24px var(--glow)}
.t-auto .sec-rating .rt-num{color:var(--accent)}
@media (max-width:900px){
  .au-grid{grid-template-columns:1fr}
  .au-vis{max-width:520px;margin-left:24px}
  .au-ph{aspect-ratio:4/3}
  .gauge{left:-24px;bottom:-30px;width:130px}
  .au-bar>div+div{border-left:0;border-top:1px solid var(--line)}
  .st-h{display:none}
  .st-row{grid-template-columns:minmax(0,1fr) auto;gap:4px 16px}
  .st-row .svc-d{grid-column:1/-1;grid-row:2}
}`,
};

// ───────── 9. Универсальный: «Сетка» — сияющий градиент, стеклянные карточки ─────────
const generic = {
  services: 'board',
  gallery: 'mosaic',
  titles: { booking: 'Оставить заявку' },
  book: { pick: 'tiles' },
  hero(X) {
    const k = kit(X);
    const { c } = X;
    return `<section class="hero intro gn-hero"><div class="aur" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap gn-grid">
<div class="gn-txt">
<p class="gn-kick fade" style="--d:.05s">${ICONS.spark}<span>${esc(k.kick || c.name)}</span></p>
<h1 class="gn-title">${words(c.name)}</h1>
<p class="gn-tag fade" style="--d:.6s">${esc(c.tagline)}</p>
<p class="muted fade" style="--d:.7s">${esc(c.sub)}</p>
<div class="gn-act fade" style="--d:.85s">${k.cta}${k.call || k.prices()}</div>
</div>
<div class="gn-vis fade" style="--d:.3s" data-tilt="12">${k.media('gn-ph sheen')}${k.fRate('gn-c1', 90, 0)}${k.fHours('gn-c2', 120, 1.6)}${k.fPrice('gn-c3', 60, 3)}</div>
</div>
${k.place ? `<div class="wrap"><p class="gn-place fade" style="--d:1s">${ICONS.pin}<span>${esc(k.place)}</span>${k.open}</p></div>` : ''}
</section>`;
  },
  css: () => `
.gn-hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(40px,6vw,96px) 0 clamp(32px,4vw,56px)}
.gn-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:clamp(40px,6vw,96px);align-items:center}
.gn-kick{display:inline-flex;align-items:center;gap:8px;padding:8px 16px 8px 12px;border-radius:999px;font-size:14px;border:1px solid var(--line);background:color-mix(in srgb,var(--surface) 60%,transparent);margin-bottom:28px}
.gn-kick svg{color:var(--at)}
.gn-title{font-size:calc(clamp(52px,8vw,132px)*var(--fs));line-height:.92;letter-spacing:-.05em}
.gn-title .w:last-child>span{background:linear-gradient(100deg,var(--accent),color-mix(in srgb,var(--accent) 40%,#c04cff) 50%,var(--accent));background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:wUp 1.1s var(--ease) forwards,gold 6s linear infinite;animation-delay:calc(var(--i)*70ms + 150ms),0s;filter:drop-shadow(0 0 24px var(--glow2))}
.still .gn-title .w:last-child>span{animation:gold 6s linear infinite!important}
@keyframes gold{to{background-position:-200% 0}}
.gn-tag{font-size:clamp(20px,1.8vw,24px);line-height:1.35;font-weight:500;margin:28px 0 10px;max-width:24em}
.gn-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:32px}
.gn-vis{position:relative;aspect-ratio:4/5;--rx:4deg;--ry:-10deg;margin-right:24px}
.gn-ph{position:absolute;inset:0;border-radius:calc(var(--r) + 12px);box-shadow:0 60px 120px -40px var(--glow),0 0 0 1px color-mix(in srgb,var(--ink) 10%,transparent)}
.gn-c1{left:-36px;top:14%}
.gn-c2{right:-30px;top:44%}
.gn-c3{left:8%;bottom:-22px}
.gn-place{display:flex;flex-wrap:wrap;align-items:center;gap:10px 24px;margin-top:clamp(40px,5vw,72px);padding-top:24px;border-top:1px solid var(--line);color:var(--muted);font-size:15px}
.gn-place svg{color:var(--at)}
.t-generic .feats li{background:color-mix(in srgb,var(--surface) 70%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
@media (max-width:900px){
  .gn-grid{grid-template-columns:1fr}
  .gn-vis{max-width:420px;width:86%;margin:10px auto 20px}
  .gn-c1{left:-20px}.gn-c2{right:-20px}
}`,
};

const relief = {
  services: 'board',
  gallery: 'strip',
  featureArtwork: false,
  hero(X) {
    const { c, heroSrc } = X;
    const k = kit(X);
    // цифры как у шоурума: оценка, отзывы, сколько услуг. Только то, что есть в карточке
    const nServ = (c.services || []).reduce((n, g) => n + (Array.isArray(g?.items) ? g.items.length : 1), 0);
    const facts = [c.rating ? [Number(c.rating), 'оценка гостей'] : null, c.reviews ? [Number(c.reviews), 'отзывов на картах'] : null, nServ >= 3 ? [nServ, 'услуг в прайсе'] : null].filter(Boolean);
    const visual = heroSrc
      ? img(heroSrc, c.name, { eager: true })
      : '<div class="relief-material" aria-hidden="true"></div>';
    return `<section class="hero relief-hero">
  <div class="wrap relief-grid">
    <div class="relief-copy">
      ${k.kick ? `<p class="relief-kicker">${esc(k.kick)}</p>` : ''}
      <h1>${esc(c.name)}</h1>
      <p class="relief-intro">${esc(c.tagline)}</p>
      <div class="relief-actions">${k.cta}${k.prices('Смотреть цены')}</div>
      ${facts.length ? `<dl class="relief-facts">${facts.map(([n, l]) => `<div><dt data-count="${n}">${String(n).replace('.', ',')}</dt><dd>${esc(l)}</dd></div>`).join('')}</dl>` : ''}
    </div>
    <div class="relief-visual">${visual}</div>
  </div>
</section>`;
  },
  css: () => `
.relief-hero{padding-block:clamp(40px,7vw,110px);background:var(--surface);border-bottom:1px solid var(--line)}
.relief-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);align-items:stretch;gap:clamp(20px,5vw,76px)}
.relief-copy{display:flex;flex-direction:column;justify-content:center;padding-block:clamp(8px,4vw,60px);border-top:1px solid var(--line)}
.relief-kicker{font-size:.83rem;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
.relief-copy h1{margin:.23em 0;font-size:clamp(2.7rem,7vw,7rem);line-height:.94;letter-spacing:-.045em;overflow-wrap:anywhere;text-wrap:balance}
.relief-intro{max-width:34ch;margin:0;color:var(--muted);font-size:clamp(1.05rem,2vw,1.4rem)}
.relief-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:clamp(20px,3vw,42px)}
.relief-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:0;margin:clamp(26px,4vw,52px) 0 0;border-top:1px solid var(--line)}
.relief-facts div{padding:16px 16px 0 0;border-right:1px solid var(--line)}
.relief-facts div:last-child{border-right:0}
.relief-facts dt{font-family:var(--fd);font-size:clamp(1.9rem,3.4vw,3rem);line-height:1;color:var(--accent);font-variant-numeric:tabular-nums}
.relief-facts dd{margin:6px 0 0;font-size:.85rem;color:var(--muted)}
.relief-visual{position:relative;min-width:0;min-height:clamp(260px,52vw,630px);isolation:isolate;overflow:hidden;background:var(--soft)}
.relief-visual img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.relief-material{position:absolute;inset:0;background:repeating-linear-gradient(122deg,transparent 0 12px,color-mix(in srgb,var(--ink) 12%,transparent) 13px 14px,transparent 15px 22px),linear-gradient(145deg,var(--deep),var(--soft) 56%,var(--accent))}
.relief-material::after{content:"";position:absolute;inset:12% 10% 11% 28%;transform:skewY(-12deg);border:1px solid color-mix(in srgb,var(--ink) 24%,transparent);background:repeating-linear-gradient(90deg,var(--soft) 0 4px,var(--surface) 5px 14px,var(--line) 15px 16px);box-shadow:14px 22px 45px #0004}
.t-relief .sec{border-bottom:1px solid var(--line)}
.t-relief .bx-art.relief-feature{background:var(--surface)}
.t-relief .relief-feature .bx-cap{position:relative}
@media(max-width:760px){.relief-grid{grid-template-columns:minmax(0,1fr)}.relief-copy{padding-top:20px}.relief-visual{min-height:0;aspect-ratio:4/3}}
`,
};

// «Шоурум» нарисован для спокойного стиля (looks.js); в ярком берёт первый экран «Рельефа»
// Ниши из home-niches.js и work-niches.js тоже нарисованы для спокойного стиля (home-looks.js, work-looks.js), здесь их названия блоков и форма заявки
const home = Object.fromEntries(Object.entries({ ...HOME_NICHE, ...WORK_NICHE, ...PLACE_NICHE }).map(([k, n]) => [k, { ...(k === 'interior' ? relief : generic), titles: n.titles, nav: n.nav, book: n.book }]));
export const TPL = { ...home, barber, nails, beauty, cafe, bakery, fitness, yoga, auto, generic, relief, showroom: { ...relief, titles: { ...relief.titles, services: 'Направления', gallery: 'Наши работы' } } };
for (const t of Object.values(TPL)) {
  const own = t.css;
  t.css = (T) => SHARED + own(T);
}
