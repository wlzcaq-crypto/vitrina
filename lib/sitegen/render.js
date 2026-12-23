// renderSite(config) -> готовый одностраничный HTML (CSS и JS внутри, внешние только Google Fonts и карта).
// Работает в Node и в браузере: конструктор импортирует модуль для живого предпросмотра.
import { HOME_NICHE } from './home-niches.js';
import { WORK_NICHE } from './work-niches.js';
import { PLACE_NICHE } from './place-niches.js';
import { brandHtml, cleanLogoConfig, LOGO_CSS } from './logo.js';
import { telInput, telParts } from './phone.js';
import { resolveTheme, fontsHref, SECTIONS } from './themes.js';
import { normalizeConfig, sectionOrder, groupServices, weekHours, fmtPrice, daysOf } from './defaults.js';
import { esc, safeUrl, num, img, words, ICONS, stars, messengers, telHref, reviewsWord, plural } from './html.js';
import { art } from './art.js';
import { objectSvg, glyphFor } from './objects.js';
import { TPL, SHARED } from './templates.js';
import { quotesHtml, siteQuotes } from './quotes.js';
import { calmCss, calmHtml, calmHead, calmStyles, calmGallery, CALM_SEC, LOOK_SCRIPT } from './calm.js';
import { styleVariants, barHtml, styleData, BAR_CSS, STYLE_SCRIPT } from './styles.js';
import { shapeOf, LAYOUT_CSS, pathLine } from './layouts.js';
import { LOOKS, LOOK_SERVICES, pattern, fullMenu } from './looks.js';

export { normalizeConfig };

const NOISE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

// ───────── общие стили ─────────
const BASE = (T) => {
  const p = T.pal;
  const r = T.radius.v;
  const rb = T.button === 'pill' ? 999 : Math.min(r, 14);
  const fb = `'${T.font.body}', system-ui, -apple-system, 'Segoe UI', sans-serif`;
  const fd = `'${T.font.display}', ${fb}`;
  return `
:root{--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--accent:${p.accent};--on:${p.on};--at:${p.text};--deep:${p.deep};--soft:${p.soft};--line:${p.line};--inv:${p.inv};--inv-ink:${p.invInk};
--r:${r}px;--rb:${rb}px;--rs:${Math.min(r, 10)}px;--fd:${fd};--fb:${fb};--dw:${T.font.dw};--dls:${T.font.dls};--fs:${T.font.scale};--ease:cubic-bezier(.2,.7,.2,1);--spring:cubic-bezier(.34,1.56,.64,1);--g:clamp(20px,4vw,40px);
--glow:color-mix(in srgb,var(--accent) ${T.dark ? 60 : 45}%,transparent);--glow2:color-mix(in srgb,var(--accent) ${T.dark ? 22 : 16}%,transparent);color-scheme:${T.dark ? 'dark' : 'light'}}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;scroll-padding-top:88px;-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--ink);font:400 17px/1.6 var(--fb);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;overflow-x:clip}
body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:100;opacity:${T.dark ? 0.08 : 0.05};background-image:${NOISE};mix-blend-mode:${T.dark ? 'overlay' : 'multiply'}}
::selection{background:var(--accent);color:var(--on)}
main{overflow-x:clip}
img,svg{display:block;max-width:100%}
img.err{visibility:hidden}
a{color:inherit;text-decoration:none}
ul,ol{list-style:none}
button{font:inherit;color:inherit}
h1,h2,h3{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);line-height:1.05;text-wrap:balance}
${T.font.upper ? '.up,h1,h2{text-transform:uppercase}' : ''}
p{text-wrap:pretty}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.wrap{width:min(1240px,100% - var(--g)*2);margin-inline:auto}
.muted{color:var(--muted)}
.tn{font-variant-numeric:tabular-nums}
.sec{padding:clamp(80px,10vw,144px) 0;position:relative}
.sec+.sec{padding-top:0}
.sec.band+.sec,.sec+.sec.band,.mq+.sec,.sec-booking+.sec{padding-top:clamp(80px,10vw,144px)}
.sec+.sec-booking{padding-top:clamp(32px,4vw,64px)}
.h2{font-size:calc(clamp(36px,4.6vw,64px)*var(--fs))}
.sec-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px 48px;margin-bottom:clamp(36px,5vw,64px)}
.sec-head>p{max-width:30em;color:var(--muted);font-size:17px}
.kick{display:inline-flex;align-items:center;gap:10px;font:600 13px/1 var(--fb);letter-spacing:.06em;color:var(--at);margin-bottom:18px}
.kick i{width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px var(--glow2),0 0 14px var(--glow);animation:pulse 2.6s ease-in-out infinite}
.kick em{font-style:normal;opacity:.55;font-variant-numeric:tabular-nums}
@keyframes pulse{50%{box-shadow:0 0 0 7px transparent,0 0 22px var(--glow)}}
.btn{position:relative;overflow:hidden;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 28px;border-radius:var(--rb);font:500 16px/1 var(--fb);letter-spacing:0;border:1.5px solid transparent;cursor:pointer;white-space:nowrap;transition:background-color .25s var(--ease),color .25s var(--ease),border-color .25s var(--ease),transform .35s var(--spring),box-shadow .35s var(--ease)}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--accent);color:var(--on);box-shadow:0 12px 32px -12px var(--glow),inset 0 1px 0 rgba(255,255,255,.28)}
.btn.primary:hover{background:var(--deep);color:#fff;transform:translateY(-2px);box-shadow:0 18px 44px -10px var(--glow),0 0 0 5px var(--glow2)}
.btn.primary::after{content:"";position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-160%) skewX(-20deg);animation:shine 5s var(--ease) infinite 1.8s;pointer-events:none}
@keyframes shine{0%{transform:translateX(-160%) skewX(-20deg)}24%,100%{transform:translateX(330%) skewX(-20deg)}}
.btn.ghost{border-color:currentColor;color:inherit;background:transparent}
.btn.ghost:hover{background:var(--ink);color:var(--bg);border-color:var(--ink);transform:translateY(-2px)}
${T.button === 'outline' ? '.btn.primary{background:transparent;color:inherit;border-color:currentColor;box-shadow:none}.btn.primary:hover{background:var(--accent);border-color:var(--accent);color:var(--on)}' : ''}
.btn.sm{min-height:44px;padding:0 20px;font-size:15px}
.link{display:inline-flex;align-items:center;gap:8px;color:var(--at);font-weight:500;border-bottom:1px solid currentColor;padding-bottom:2px;transition:gap .2s var(--ease)}
.link:hover{gap:12px}
.stars{display:inline-flex;gap:2px;color:var(--accent);filter:drop-shadow(0 0 6px var(--glow2))}
.open{display:inline-flex;align-items:center;gap:8px}
.open::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.5;flex:none}
.open.is-open::before{background:#3FCB73;opacity:1;box-shadow:0 0 0 3px rgba(63,203,115,.2),0 0 10px #3FCB73;animation:blink 2s ease-in-out infinite}
.open.is-closed::before{background:#E0634B;opacity:1}
@keyframes blink{50%{box-shadow:0 0 0 6px rgba(63,203,115,0),0 0 4px #3FCB73}}

/* демо-плашка, шапка, прогресс */
.prog{position:fixed;left:0;top:0;height:3px;width:100%;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,var(--deep),var(--accent),color-mix(in srgb,var(--accent) 40%,#fff));box-shadow:0 0 14px var(--glow);z-index:60;pointer-events:none}
.ribbon{background:var(--ink);color:var(--bg);font:400 14px/1.45 var(--fb);position:relative;z-index:50}
.ribbon .wrap{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:10px 0}
.ribbon button{flex:none;min-height:36px;background:none;border:0;cursor:pointer;opacity:.7;padding:4px 8px;border-radius:6px}
.ribbon button:hover{opacity:1}
.hd{position:sticky;top:0;z-index:40;background:color-mix(in srgb,var(--bg) 78%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5);border-bottom:1px solid var(--line);transition:background-color .3s var(--ease),color .3s var(--ease),border-color .3s var(--ease)}
.hd-in{display:flex;align-items:center;gap:32px;height:72px}
.brand{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(22px*var(--fs));line-height:1;margin-right:auto;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nav{display:flex;gap:28px;font-size:15px}
.nav a{opacity:.72;transition:opacity .2s var(--ease);position:relative}
.nav a::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--accent);box-shadow:0 0 10px var(--glow);transform:scaleX(0);transition:transform .35s var(--ease)}
.nav a:hover{opacity:1}
.nav a:hover::after{transform:none}
.hd .btn{min-height:44px;padding:0 20px;font-size:15px}
.menu-btn{display:none;background:none;border:1px solid currentColor;border-radius:var(--rb);height:40px;padding:0 14px;font-size:14px;cursor:pointer;opacity:.85}
.top.over{position:absolute;left:0;right:0;top:0;z-index:40}
.top.over .hd{position:relative;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;border-color:rgba(255,255,255,.14);color:#fff}
.top.over .hd.fixed{position:fixed;left:0;right:0;top:0;background:color-mix(in srgb,var(--bg) 80%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5);color:var(--ink);border-color:var(--line);animation:hdIn .4s var(--ease)}
@keyframes hdIn{from{transform:translateY(-100%)}to{transform:none}}

/* фото и подложки */
.ph{position:relative;overflow:hidden;background:var(--soft)}
.ph>svg,.ph>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}

/* эффекты: 3D-наклон, блик, подсветка под курсором, светящаяся рамка, стекло, сияние */
[data-tilt]{transform:perspective(1100px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transform-style:preserve-3d;transition:transform .7s var(--ease)}
[data-tilt].tilting{transition:transform .15s linear!important}
.sheen{position:relative}
.sheen::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;background:radial-gradient(520px circle at var(--mx,28%) var(--my,18%),rgba(255,255,255,.26),transparent 46%),linear-gradient(135deg,rgba(255,255,255,.12),transparent 40%);mix-blend-mode:soft-light}
.spot{position:relative;isolation:isolate}
.spot::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:-1;background:radial-gradient(360px circle at var(--mx,50%) var(--my,0%),var(--glow2),transparent 65%);opacity:0;transition:opacity .4s var(--ease)}
.spot:hover::before{opacity:1}
@property --ang{syntax:'<angle>';inherits:false;initial-value:0deg}
.gb{position:relative}
.gb::after{content:"";position:absolute;inset:-1.5px;border-radius:inherit;padding:1.5px;pointer-events:none;background:conic-gradient(from var(--ang),transparent 0 55%,var(--accent) 72%,color-mix(in srgb,var(--accent) 30%,#fff) 78%,var(--accent) 84%,transparent 100%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:spin 5s linear infinite}
@keyframes spin{to{--ang:360deg}}
.glass{background:color-mix(in srgb,var(--surface) 70%,transparent);-webkit-backdrop-filter:blur(20px) saturate(1.5);backdrop-filter:blur(20px) saturate(1.5);border:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.aur{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-1}
.aur i{position:absolute;width:min(60vmax,900px);aspect-ratio:1;border-radius:50%;filter:blur(90px);opacity:${T.dark ? 0.5 : 0.42};animation:aur 20s ease-in-out infinite alternate;will-change:transform}
.aur i:nth-child(1){background:var(--accent);left:-18%;top:-30%}
.aur i:nth-child(2){background:var(--deep);right:-22%;top:5%;animation-duration:24s;animation-delay:-7s}
.aur i:nth-child(3){background:color-mix(in srgb,var(--accent) 45%,${T.dark ? '#7a5cff' : '#ffffff'});left:28%;bottom:-55%;animation-duration:28s;animation-delay:-13s;opacity:${T.dark ? 0.32 : 0.5}}
@keyframes aur{0%{transform:translate(0,0) scale(1)}50%{transform:translate(9%,7%) scale(1.15)}100%{transform:translate(-7%,11%) scale(.92)}}
.fchip{position:absolute;z-index:3;display:inline-flex;align-items:center;gap:10px;padding:12px 16px;border-radius:16px;font-size:14px;line-height:1.25;color:var(--ink);box-shadow:0 24px 60px -24px rgba(0,0,0,.5),0 0 0 1px color-mix(in srgb,var(--ink) 8%,transparent);transform:translateZ(var(--z,70px));animation:floaty 6s ease-in-out infinite;animation-delay:var(--fd,0s);white-space:nowrap}
.fchip b{font-family:var(--fd);font-weight:var(--dw);font-size:calc(22px*var(--fs));line-height:1}
.fchip small{display:block;font-size:12px;color:var(--muted)}
.fchip .ic{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;background:var(--accent);color:var(--on);box-shadow:0 6px 18px -4px var(--glow);flex:none}
@keyframes floaty{0%,100%{translate:0 0}50%{translate:0 -12px}}
.cglow{position:fixed;left:0;top:0;width:620px;height:620px;margin:-310px 0 0 -310px;border-radius:50%;pointer-events:none;z-index:2;background:radial-gradient(circle,var(--glow2),transparent 62%);mix-blend-mode:screen;opacity:0;transition:opacity .8s var(--ease)}
.cglow.on{opacity:1}

/* бегущая строка */
.mq{overflow:hidden;white-space:nowrap;user-select:none}
.mq-track{display:flex;width:max-content;animation:mq var(--mqd,38s) linear infinite}
.mq:hover .mq-track{animation-play-state:paused}
.mq-set{display:flex;align-items:center}
.mq-set>*{flex:none}
@keyframes mq{to{transform:translateX(-50%)}}

/* прайс: общие детали */
[data-more]:not(.show-all) .svc-more{display:none!important}
.more-btn{margin-top:24px}
.leader{flex:1;min-width:24px;border-bottom:1px dotted color-mix(in srgb,currentColor 35%,transparent);transform:translateY(-6px)}
.price{font-variant-numeric:tabular-nums;white-space:nowrap}
.svc-row{cursor:pointer}
.add-i{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);color:var(--at);transition:background-color .2s var(--ease),color .2s var(--ease),transform .3s var(--spring),box-shadow .3s}
[data-add]:hover .add-i{background:var(--accent);color:var(--on);border-color:var(--accent);transform:rotate(90deg);box-shadow:0 0 18px var(--glow)}
.added{animation:added .6s var(--ease)}
@keyframes added{30%{background-color:var(--glow2)}}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:32px}
.tab{background:transparent;border:1px solid var(--line);border-radius:999px;min-height:42px;padding:0 18px;cursor:pointer;font-size:15px;transition:background-color .2s var(--ease),color .2s var(--ease),border-color .2s var(--ease),box-shadow .3s}
.tab:hover{border-color:var(--ink)}
.tab[aria-selected=true]{background:var(--accent);color:var(--on);border-color:var(--accent);box-shadow:0 8px 24px -8px var(--glow)}
[role=tabpanel][hidden]{display:none}
[role=tabpanel]:not([hidden]){animation:fIn .5s var(--ease)}

/* галереи */
.gal-strip{--pad:max(var(--g),calc((100% - 1240px)/2));display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 var(--pad) 8px;scroll-padding-inline:var(--pad);scrollbar-width:none;perspective:1400px}
.gal-strip::-webkit-scrollbar{display:none}
.gal-strip figure{flex:none;width:clamp(260px,30vw,420px);aspect-ratio:3/4;scroll-snap-align:start;border-radius:var(--rs)}
.gal-nav{display:flex;gap:8px}
.gal-nav button{width:48px;height:48px;border-radius:50%;border:1px solid var(--line);background:transparent;display:grid;place-items:center;cursor:pointer;transition:background-color .2s var(--ease),color .2s var(--ease),box-shadow .3s}
.gal-nav button:hover{background:var(--accent);color:var(--on);border-color:var(--accent);box-shadow:0 0 20px var(--glow)}
.gal-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.gal-grid figure{aspect-ratio:1;border-radius:var(--r)}
.gal-mosaic{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:clamp(140px,17vw,240px);gap:12px}
.gal-mosaic figure:first-child{grid-column:span 2;grid-row:span 2}
.gal-mosaic figure:nth-child(5n+4){grid-column:span 2}
.gal-mosaic figure{border-radius:var(--rs)}
.gal-masonry{columns:3;column-gap:16px}
.gal-masonry figure{break-inside:avoid;margin-bottom:16px;border-radius:var(--r);overflow:hidden;background:var(--soft)}
.gal-masonry img{width:100%;height:auto;position:static}
figure.ph img,.gal-masonry img{transition:transform .9s var(--ease),filter .6s var(--ease)}
figure.ph:hover img,.gal-masonry figure:hover img{transform:scale(1.06)}
.sec-gallery figure{transition:box-shadow .5s var(--ease)}
.sec-gallery figure:hover{box-shadow:0 30px 70px -30px var(--glow)}

/* рейтинг */
.rt{display:grid;grid-template-columns:auto 1fr;gap:clamp(32px,6vw,96px);align-items:center}
.rt-num{position:relative;font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(120px,17vw,240px)*var(--fs));line-height:.8;letter-spacing:-.03em;color:var(--at);font-variant-numeric:tabular-nums;text-shadow:0 0 60px var(--glow2),0 0 120px var(--glow2)}
.rt-txt .stars{margin-bottom:16px}
.rt-big{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(26px,3vw,40px)*var(--fs));line-height:1.15;margin-bottom:12px;text-wrap:balance}
.rt-txt p{color:var(--muted);max-width:32em}
.rt-txt .link{margin-top:24px}

/* преимущества, шаги, о нас */
.sc3d .sc-a,.sc3d .sc-b{transform-origin:204px 262px;transform-box:view-box;animation:snip 2.2s cubic-bezier(.6,0,.3,1) infinite}
@keyframes snip{0%,100%{transform:rotate(-15deg)}45%,55%{transform:rotate(6deg)}}
.still .sc3d .sc-a,.still .sc3d .sc-b{animation:none;transform:rotate(-4deg)}
@media (prefers-reduced-motion:reduce){.sc3d .sc-a,.sc3d .sc-b,.sc-spin{animation:none!important}}
.bento{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:minmax(150px,auto);gap:16px}
.bx{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:var(--r);padding:clamp(22px,2.4vw,34px);background:color-mix(in srgb,var(--surface) 86%,transparent);display:flex;flex-direction:column;gap:10px;transition:border-color .3s,box-shadow .5s var(--ease),transform .5s var(--ease)}
a.bx:hover,.bx-art:hover{border-color:color-mix(in srgb,var(--accent) 50%,var(--line));box-shadow:0 30px 60px -30px var(--glow)}
.bx-k{display:inline-flex;align-items:center;gap:8px;font:600 13px/1.2 var(--fb);letter-spacing:.04em;color:var(--muted)}
.bx-k svg{width:16px;height:16px}
.bx-n{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(48px,5.4vw,84px)*var(--fs));line-height:.95;color:var(--at);font-variant-numeric:tabular-nums}
.bx-s{display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:var(--muted);font-size:15px;line-height:1.4;margin-top:auto}
.bx-s .stars{color:var(--accent)}
.bx-art{grid-column:span 6;grid-row:span 2;padding:0;background:radial-gradient(circle at 50% 38%,var(--glow2),transparent 62%),var(--soft);justify-content:space-between}
.bx-obj{flex:1;display:grid;place-items:center;padding:clamp(20px,3vw,40px) clamp(20px,3vw,40px) 0;min-height:240px}
.bx-obj .obj{width:min(100%,340px);height:auto;filter:drop-shadow(0 24px 30px color-mix(in srgb,var(--ink) 18%,transparent));animation:objF 7s ease-in-out infinite alternate}
@keyframes objF{from{transform:translateY(-6px) rotate(-1.5deg)}to{transform:translateY(6px) rotate(1.5deg)}}
.bx-cap{padding:0 clamp(22px,2.6vw,36px) clamp(22px,2.6vw,36px)}
.bx-big{font-size:calc(clamp(34px,3.6vw,56px)*var(--fs));line-height:1;margin-bottom:10px}
.bx-cap p{color:var(--muted);max-width:30em;font-size:17px}
.bx-rate,.bx-price{grid-column:span 3}
.bx-rate .bx-n,.bx-price .bx-n{font-size:calc(clamp(40px,4.2vw,72px)*var(--fs));white-space:nowrap}
.bx-price{background:var(--accent);border-color:var(--accent);color:var(--on)}
.bx-price .bx-n{color:var(--on)}
.bx-price .bx-k,.bx-price .bx-s{color:color-mix(in srgb,var(--on) 72%,transparent)}
.bento.no-rate .bx-price,.bento.no-price .bx-rate{grid-column:span 6}
.bx-list{grid-column:span 6}
.bx-list ul{display:grid;gap:18px}
.bx-list li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:baseline}
.bx-list li+li{padding-top:18px;border-top:1px solid var(--line)}
.bx-i{font:600 13px/1 var(--fb);color:var(--at);font-variant-numeric:tabular-nums}
.bx-list h3{font-size:calc(24px*var(--fs));line-height:1.1;margin-bottom:6px}
.bx-list p{color:var(--muted);font-size:15px;line-height:1.5}
.bento.no-rate.no-price .bx-list,.bento.no-list .bx-rate,.bento.no-list .bx-price{grid-row:span 1}
.bx-hours{grid-column:span 5}
.bx-hours .bx-n{font-size:calc(clamp(40px,4.4vw,64px)*var(--fs))}
.bx-hours .open{margin-top:auto;font-size:15px}
.bx-tags{grid-column:span 7}
.bx-tags .chips{margin-top:auto}
.bento.no-tags .bx-hours{grid-column:span 12;flex-direction:row;flex-wrap:wrap;align-items:center;gap:12px 32px}
.bento.no-tags .bx-hours .open{margin:0 0 0 auto}
.bento.no-list.no-rate.no-price .bx-art{grid-column:span 12}
@media (max-width:900px){
  .bento{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .bx-art,.bx-list,.bx-hours,.bx-tags,.bento .bx-rate,.bento .bx-price{grid-column:span 2;grid-row:auto}
  .bento.has-rate.has-price .bx-rate,.bento.has-rate.has-price .bx-price{grid-column:span 1}
  .bx-obj{min-height:200px}
  .bx-obj .obj{width:min(78%,280px)}
  .bento.no-tags .bx-hours .open{margin:0}
}
@media (max-width:420px){.bx-n{font-size:calc(44px*var(--fs))}.bx-s{font-size:14px}}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:32px;counter-reset:st}
.steps li{counter-increment:st;border-top:1px solid var(--line);padding-top:24px;position:relative}
.steps li::before{content:counter(st,decimal-leading-zero);display:block;font:500 15px/1 var(--fb);color:var(--at);margin-bottom:28px;font-variant-numeric:tabular-nums}
.steps li::after{content:"";position:absolute;left:0;top:-1px;height:2px;width:0;background:var(--accent);box-shadow:0 0 12px var(--glow);transition:width 1s var(--ease) calc(var(--i,0)*150ms + 200ms)}
.steps li.in::after{width:100%}
.steps h3{font-size:calc(22px*var(--fs));margin-bottom:8px}
.steps p{color:var(--muted);font-size:16px}
.about-txt p{max-width:34em}
.about-txt p+p{margin-top:16px;color:var(--muted)}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:28px}
.chips span{border:1px solid var(--line);border-radius:999px;padding:6px 14px;font-size:14px;color:var(--muted)}

/* форма заявки */
.sec-booking{overflow:hidden;isolation:isolate}
.bk-wrap{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,5vw,88px);align-items:center}
.bk-side{min-width:0}
.bk-side .sec-head{margin-bottom:20px}
.bk-lead{color:var(--muted);font-size:18px;max-width:28em}
.bk-perks{margin-top:32px;display:grid;gap:14px}
.bk-perks li{display:flex;gap:14px;align-items:center}
.bk-perks svg{flex:none;width:32px;height:32px;padding:7px;border-radius:50%;color:var(--at);background:var(--glow2);box-shadow:0 0 18px var(--glow2)}
.bk-call{margin-top:36px;padding-top:24px;border-top:1px solid var(--line)}
.bk-call span{display:block;color:var(--muted);font-size:14px;margin-bottom:4px}
.bk-call a{font-family:var(--fd);font-weight:var(--dw);font-size:calc(30px*var(--fs));line-height:1.2;transition:color .2s,text-shadow .3s}
.bk-call a:hover{color:var(--at);text-shadow:0 0 24px var(--glow)}
.bf{position:relative;min-width:0;border-radius:calc(var(--r) + 10px);padding:clamp(22px,3.4vw,44px);display:grid;grid-template-columns:minmax(0,1fr);gap:22px;box-shadow:0 50px 120px -50px var(--glow),0 2px 0 rgba(255,255,255,.04) inset}
.bf h3{font-size:calc(26px*var(--fs));display:flex;align-items:center;gap:12px}
.bf h3 svg{color:var(--at)}
.bf-f{min-width:0;display:block}
.sec-booking .aur{-webkit-mask:radial-gradient(ellipse 70% 60% at 60% 50%,#000 20%,transparent 75%);mask:radial-gradient(ellipse 70% 60% at 60% 50%,#000 20%,transparent 75%)}
.sec-booking .aur i{opacity:.3}
.bf-l{display:block;font-size:13px;color:var(--muted);margin-bottom:10px}
.bf select,.bf input{width:100%;min-height:54px;border-radius:var(--rs);border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:16px;padding:0 16px;transition:border-color .2s,box-shadow .3s}
.bf select{appearance:none;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 22px) 50%,calc(100% - 16px) 50%;background-size:6px 6px;background-repeat:no-repeat;padding-right:44px}
.bf select:focus,.bf input:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 4px var(--glow2),0 0 24px var(--glow2)}
.sp-step[hidden]{display:none!important}
.sp-step:not([hidden]){animation:fIn .35s var(--ease)}
.sp-cats{display:grid;gap:10px}
.sp-cat{position:relative;min-width:0;display:grid;gap:4px;align-content:start;text-align:left;padding:16px 16px 14px;border:1px solid var(--line);border-radius:var(--rs);background:color-mix(in srgb,var(--bg) 72%,transparent);color:inherit;font:inherit;cursor:pointer;transition:border-color .2s,box-shadow .3s,transform .3s var(--spring),background-color .2s}
.sp-cat:hover,.sp-cat:focus-visible{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px var(--glow2),0 16px 34px -16px var(--glow);transform:translateY(-2px)}
.sp-cat em{font-family:var(--fd);font-weight:var(--dw);font-style:normal;font-size:calc(26px*var(--fs));line-height:1;color:var(--at);font-variant-numeric:tabular-nums}
.sp-cat b{font-weight:600;font-size:16px;line-height:1.25}
.sp-cat small{color:var(--muted);font-size:13px}
.sp-go{position:absolute;right:14px;top:16px;width:18px;height:18px;color:var(--muted);transition:transform .3s var(--spring),color .2s}
.sp-go svg{width:100%;height:100%}
.sp-cat:hover .sp-go{transform:translateX(3px);color:var(--at)}
.sp-any{border-style:dashed;background:transparent}
.sp-tiles .sp-cats{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.sp-pills .sp-cats{display:flex;flex-wrap:wrap;gap:8px}
.sp-pills .sp-cat{display:inline-flex;align-items:center;gap:10px;border-radius:999px;padding:11px 18px}
.sp-pills .sp-cat em,.sp-pills .sp-go{display:none}
.sp-pills .sp-cat small{font-size:12px;padding:3px 8px;border-radius:999px;background:var(--glow2);color:var(--ink)}
.sp-pills .sp-any small{display:none}
.sp-rows .sp-cats{gap:0;border:1px solid var(--line);border-radius:var(--rs);overflow:hidden}
.sp-rows .sp-cat{grid-template-columns:44px 1fr;column-gap:12px;border:0;border-radius:0;border-bottom:1px solid var(--line);padding:14px 44px 14px 16px;background:transparent}
.sp-rows .sp-cat:last-child{border-bottom:0}
.sp-rows .sp-cat em{grid-row:span 2;align-self:center;font-size:20px}
.sp-rows .sp-cat:hover{transform:none;box-shadow:inset 3px 0 0 var(--accent);background:var(--glow2)}
.sp-rows .sp-go{top:50%;margin-top:-9px}
.sp-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.sp-top b{font-size:17px;font-weight:600}
.sp-back{flex:none;width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;transition:border-color .2s}
.sp-back svg{width:16px;height:16px;transform:scaleX(-1)}
.sp-back:hover{border-color:var(--accent)}
.sp-q{margin-bottom:10px;min-height:46px!important}
.sp-list{display:grid;gap:8px;max-height:340px;overflow:auto;padding:2px;scrollbar-width:thin}
.sp-list[hidden]{display:none}
.sp-it{display:grid;grid-template-columns:1fr auto;gap:2px 14px;align-items:baseline;text-align:left;padding:13px 16px;border:1px solid var(--line);border-radius:var(--rs);background:transparent;color:inherit;font:inherit;cursor:pointer;transition:border-color .2s,background-color .2s,box-shadow .3s}
.sp-it:hover,.sp-it:focus-visible{outline:0;border-color:var(--accent);background:var(--glow2)}
.sp-it[hidden]{display:none}
.sp-n{font-weight:500}
.sp-it .price{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--at)}
.sp-d{grid-column:1/-1;font-size:13px;color:var(--muted)}
.sp-pills .sp-it{border-radius:calc(var(--rs) + 12px)}
.sp-rows .sp-list{gap:0;border:1px solid var(--line);border-radius:var(--rs)}
.sp-rows .sp-it{border:0;border-bottom:1px solid var(--line);border-radius:0}
.sp-any-l{margin-top:10px;background:none;border:0;color:var(--muted);text-decoration:underline;text-underline-offset:3px;cursor:pointer;font:inherit;font-size:14px}
.sp-done{display:flex;align-items:center;gap:14px;padding:12px 14px;border:1px solid var(--accent);border-radius:var(--rs);background:var(--glow2);animation:fIn .35s var(--ease)}
.sp-done[hidden]{display:none}
.sp-done i{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--accent);color:var(--on)}
.sp-done i svg{width:18px;height:18px}
.sp-dn{display:grid;min-width:0;flex:1}
.sp-dn small{font-size:12px;color:var(--muted)}
.sp-dn b{font-weight:600;overflow-wrap:anywhere}
.sp-done .price{white-space:nowrap;font-weight:600}
.sp-re{flex:none;background:none;border:0;color:var(--at);cursor:pointer;font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px}
@media(max-width:520px){.sp-done{flex-wrap:wrap;row-gap:6px}.sp-dn{flex:1 1 calc(100% - 48px)}.sp-done .price{margin-left:48px}.sp-re{margin-left:auto}}
.ms-row{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding:4px 2px 6px;margin:-4px -2px -6px}
.ms-row::-webkit-scrollbar{display:none}
.ms-c{flex:none;width:108px;display:grid;justify-items:center;align-content:start;gap:4px;padding:12px 8px;border:1px solid var(--line);border-radius:var(--rs);background:transparent;color:inherit;font:inherit;text-align:center;cursor:pointer;transition:border-color .2s,box-shadow .3s,transform .3s var(--spring)}
.ms-c:hover{border-color:var(--ink);transform:translateY(-2px)}
.ms-c.on{border-color:var(--accent);box-shadow:0 0 0 3px var(--glow2),0 12px 28px -14px var(--glow)}
.ms-ph{position:relative;width:68px;height:68px;margin-bottom:4px;border-radius:50%;overflow:hidden;display:grid;place-items:end center;background:linear-gradient(160deg,var(--soft),color-mix(in srgb,var(--accent) 28%,var(--soft)));color:color-mix(in srgb,var(--ink) 30%,transparent)}
.ms-sq .ms-ph{border-radius:calc(var(--rs) - 2px)}
.ms-ph svg{width:88%;height:88%}
.ms-ph.any{place-items:center;color:var(--at)}
.ms-ph.any svg{width:62%;height:62%}
.ms-ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ms-c.on .ms-ph{box-shadow:0 0 0 2px var(--accent)}
.ms-nf{position:absolute;left:50%;bottom:5px;transform:translateX(-50%);padding:2px 7px;border-radius:999px;background:color-mix(in srgb,var(--bg) 88%,transparent);color:var(--muted);font-size:10px;line-height:1.3;white-space:nowrap}
.ms-c b{font-size:14px;font-weight:600;line-height:1.2;overflow-wrap:anywhere}
.ms-c small{font-size:12px;color:var(--muted);line-height:1.2}
.ms-c.stub b{color:var(--muted)}
.ms-q{margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:15px;line-height:1.45}
.ms-q small{display:block;margin-top:6px;font-size:13px;color:var(--muted)}
.rv-l{list-style:none;margin:72px 0 0;padding:0;display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.rv{display:flex;flex-direction:column;gap:16px;padding-top:20px;border-top:1px solid var(--line)}
.rv blockquote{margin:0;overflow-wrap:anywhere}
.rv p{margin:auto 0 0;font-size:15px;color:var(--muted)}
.rv p b{color:var(--ink);font-weight:600}
.rv p span{display:block}
.ms-note{margin-top:10px;font-size:12px;color:var(--muted)}
.bf-2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.bf-e{display:block;margin-top:8px;font-size:14px;line-height:1.35;color:var(--ink)}
.bf-e[hidden]{display:none}
.bf input[aria-invalid]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.bf-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:2px 2px 4px;margin:-2px}
.bf-chips::-webkit-scrollbar{display:none}
@media (min-width:761px){.bf-chips{flex-wrap:wrap;overflow:visible}}
.chip{flex:none;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:transparent;cursor:pointer;font-size:15px;font-variant-numeric:tabular-nums;transition:background-color .2s,color .2s,border-color .2s,box-shadow .3s,transform .3s var(--spring)}
.chip:hover{border-color:var(--ink)}
.chip.on{background:var(--accent);color:var(--on);border-color:var(--accent);box-shadow:0 8px 22px -6px var(--glow);transform:translateY(-1px)}
.bf-send{display:flex;flex-wrap:wrap;gap:10px}
.bf-send .btn{flex:1 1 200px;padding:0 18px}
.bf-send a.btn{flex:0 1 auto}
.bf-note{font-size:13px;color:var(--muted);line-height:1.5}
.bf-order{border:1px dashed color-mix(in srgb,var(--accent) 55%,var(--line));border-radius:var(--rs);padding:16px 18px;background:var(--glow2)}
.bf-order[hidden]{display:none}
.bf-order ul{display:grid;gap:8px;margin:10px 0 12px}
.bf-order li{display:grid;grid-template-columns:1fr auto auto;gap:14px;align-items:center;font-size:15px}
.bf-order .q{display:inline-flex;align-items:center;gap:8px}
.bf-order .q button{width:28px;height:28px;border-radius:50%;border:1px solid var(--line);background:var(--bg);cursor:pointer;line-height:1}
.bf-order .q b{min-width:18px;text-align:center;font-variant-numeric:tabular-nums}
.bf-total{display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:10px;font-weight:600}
.bf-ok{position:absolute;inset:0;z-index:4;display:none;place-content:center;justify-items:center;gap:14px;text-align:center;padding:32px;border-radius:inherit;background:color-mix(in srgb,var(--surface) 94%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.bf.sent .bf-ok{display:grid;animation:fIn .5s var(--ease)}
.bf-ok i{display:grid;place-items:center;width:72px;height:72px;border-radius:50%;background:var(--accent);color:var(--on);box-shadow:0 0 0 10px var(--glow2),0 0 50px var(--glow);animation:pop .6s var(--spring)}
.bf-ok i svg{width:34px;height:34px}
.bf-ok b{font-family:var(--fd);font-weight:var(--dw);font-size:calc(26px*var(--fs))}
.bf-ok p{color:var(--muted);max-width:26em}
@keyframes pop{from{transform:scale(.3);opacity:0}}
.bf.pulse{animation:bfPulse 1.4s var(--ease)}
@keyframes bfPulse{0%{box-shadow:0 0 0 0 var(--glow)}100%{box-shadow:0 0 0 28px transparent,0 50px 120px -50px var(--glow)}}
.cart-fab{position:fixed;right:20px;bottom:20px;z-index:46;display:inline-flex;align-items:center;gap:10px;min-height:58px;padding:0 22px 0 16px;border-radius:999px;border:0;background:var(--accent);color:var(--on);font:600 16px/1 var(--fb);cursor:pointer;box-shadow:0 16px 40px -10px var(--glow),0 0 0 6px var(--glow2);animation:fIn .4s var(--ease)}
.cart-fab[hidden]{display:none}
.cart-fab b{min-width:26px;height:26px;padding:0 6px;border-radius:999px;background:var(--on);color:var(--accent);display:grid;place-items:center;font-size:14px}
.cart-fab.bump{animation:bump .5s var(--spring)}
@keyframes bump{40%{transform:scale(1.14)}}

/* контакты */
.ct{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,5vw,72px);align-items:stretch}
.ct-info .h2{margin-bottom:40px}
.ct-row{display:grid;grid-template-columns:96px 1fr;gap:16px;padding:20px 0;border-top:1px solid var(--line)}
.ct-row .k{color:var(--muted);font-size:15px;padding-top:2px}
.ct-row a:not(.btn):hover{color:var(--at)}
.ct-row .big{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(26px*var(--fs));line-height:1.2}
.hours{border-collapse:collapse;font-variant-numeric:tabular-nums}
.hours td{padding:2px 24px 2px 0;vertical-align:top}
.hours tr.today td{color:var(--at);font-weight:500}
.ct-row .open{margin-top:8px;font-size:15px;color:var(--muted)}
.msg{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.msg a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:var(--rb);font-size:15px;transition:border-color .2s var(--ease),background-color .2s var(--ease),box-shadow .3s}
.msg a:hover{border-color:var(--accent);box-shadow:0 0 20px var(--glow2)}
.ct-cta{margin-top:32px;display:flex;flex-wrap:wrap;gap:12px}
.ct-map{position:relative;min-height:440px;border-radius:var(--r);overflow:hidden;background:var(--soft);box-shadow:0 40px 90px -40px var(--glow)}
.ct-maps{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:12px}
.ct-map iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.own-map .map-area{position:absolute;inset:0;display:block;overflow:hidden;background:var(--soft)}
.own-map .map-bg{position:absolute;inset:0;width:100%;height:100%;color:color-mix(in srgb,var(--ink) 9%,transparent)}
.own-map .mt{position:absolute;left:50%;top:50%;width:0;height:0}
.own-map .mt img{position:absolute;width:256px;height:256px;max-width:none;user-select:none;pointer-events:none}
.own-map .mt.dk{filter:invert(.9) hue-rotate(180deg) saturate(.5) brightness(.95)}
.map-pin{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-30px 0 0 -15px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--accent);border:3px solid var(--bg);z-index:1}
.map-pin i{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:var(--bg)}
.map-lbl{position:absolute;left:50%;top:50%;transform:translate(-50%,10px);z-index:1;background:var(--bg);color:var(--ink);font-size:14px;font-weight:600;padding:5px 10px;border-radius:var(--rs);white-space:nowrap;max-width:80%;overflow:hidden;text-overflow:ellipsis}
.map-btns{position:absolute;left:16px;bottom:16px;right:16px;z-index:2;display:flex;flex-wrap:wrap;gap:8px;pointer-events:none}
.map-btns .map-link{position:static;pointer-events:auto}
.map-cr{position:absolute;right:6px;top:6px;z-index:2;font-size:10px;line-height:1.4;padding:1px 6px;border-radius:4px;background:color-mix(in srgb,var(--bg) 80%,transparent);color:var(--muted)}
.ct-map-noxy>svg{position:absolute;inset:0;width:100%;height:100%}
.ct-map .map-link{z-index:2;background:var(--bg);color:var(--ink);border-radius:var(--rb);min-height:44px;padding:0 16px;display:inline-flex;align-items:center;gap:8px;font-size:15px;box-shadow:0 2px 12px rgba(0,0,0,.12)}

/* подвал */
.ft{border-top:1px solid var(--line);padding:48px 0 40px;font-size:15px;color:var(--muted);position:relative}
.ft-legal{margin-top:20px;font-size:13px;max-width:52em;opacity:.8}
.ft::before{content:"";position:absolute;left:10%;right:10%;top:-1px;height:1px;background:linear-gradient(90deg,transparent,var(--accent),transparent);box-shadow:0 0 18px var(--glow)}
.ft-in{display:flex;flex-wrap:wrap;justify-content:space-between;gap:16px 40px}
.ft .brand{color:var(--ink);font-size:calc(28px*var(--fs));margin-bottom:12px;display:block;max-width:none}

/* нижняя панель на телефоне */
.mbar{position:fixed;left:12px;right:12px;bottom:12px;z-index:45;display:none;gap:8px;padding:8px;background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid var(--line);border-radius:calc(var(--rb) + 8px);box-shadow:0 8px 32px rgba(0,0,0,.2),0 0 30px -10px var(--glow);transform:translateY(140%);transition:transform .45s var(--spring)}
.mbar.show{transform:none}
.mbar .btn{flex:1;min-height:50px;padding:0 12px}
.mbar .btn.ghost{flex:0 0 auto;color:var(--ink)}
.mbar .btn.ghost:hover{color:var(--bg)}

/* окно записи (если формы нет) */
dialog.book{margin:auto;border:0;padding:0;background:var(--bg);color:var(--ink);border-radius:var(--r);width:min(440px,100% - 32px);box-shadow:0 24px 80px rgba(0,0,0,.35),0 0 60px -20px var(--glow)}
dialog.book::backdrop{background:rgba(10,10,10,.55);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
dialog.book[open]{animation:dIn .35s var(--ease)}
@keyframes dIn{from{opacity:0;transform:translateY(16px)}}
.bk-in{padding:32px}
.bk-in h3{font-size:calc(30px*var(--fs));margin-bottom:8px;padding-right:40px}
.bk-svc{color:var(--muted);margin-bottom:24px}
.bk-svc:empty{display:none}
.bk-list{display:grid;gap:8px}
.bk-list a{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 20px;border:1px solid var(--line);border-radius:var(--rs);font-weight:500;transition:border-color .2s var(--ease),background-color .2s var(--ease)}
.bk-list a:hover{border-color:var(--ink)}
.bk-list a:first-child{background:var(--accent);color:var(--on);border-color:var(--accent)}
.bk-list a span{margin-left:auto;font-weight:400;opacity:.7;font-size:14px}
.bk-x{position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;border:0;background:var(--soft);display:grid;place-items:center;cursor:pointer}
.bk-note{margin-top:20px;font-size:14px;color:var(--muted)}
.toast{position:fixed;left:50%;bottom:24px;z-index:90;transform:translate(-50%,20px);opacity:0;background:var(--ink);color:var(--bg);padding:14px 20px;border-radius:14px;font-size:15px;box-shadow:0 12px 40px rgba(0,0,0,.3);transition:opacity .3s,transform .4s var(--spring);pointer-events:none;max-width:calc(100% - 32px)}
.toast.on{opacity:1;transform:translate(-50%,0)}

/* движение */
.js [data-r]{opacity:0;translate:0 28px;filter:blur(4px);transition:opacity .9s var(--ease) calc(var(--i,0)*80ms),translate .9s var(--ease) calc(var(--i,0)*80ms),filter .9s var(--ease) calc(var(--i,0)*80ms),transform .7s var(--ease)}
.js [data-r].in{opacity:1;translate:none;filter:none}
.js .reveal-img{clip-path:inset(0 0 100% 0 round var(--r));transition:clip-path 1.3s var(--ease)}
.js .reveal-img.in{clip-path:inset(0 0 0 0 round var(--r))}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em}
.w>span{display:inline-block}
.js .intro .w>span{transform:translateY(110%);animation:wUp 1.1s var(--ease) forwards;animation-delay:calc(var(--i)*70ms + 150ms)}
.js .split .w>span{translate:0 110%;transition:translate 1s var(--ease) calc(var(--i)*60ms)}
.js .split.in .w>span{translate:none}
.js .intro .fade{opacity:0;animation:fIn 1s var(--ease) forwards;animation-delay:var(--d,.5s)}
@keyframes wUp{to{transform:none}}
@keyframes fIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.still [data-r],.still .reveal-img{opacity:1!important;translate:none!important;filter:none!important;clip-path:none!important;transition:none!important}
.still .split .w>span{translate:none!important;transition:none!important}
.still .intro .w>span,.still .intro .fade{animation:none!important;transform:none!important;opacity:1!important}

@media (max-width:900px){
  .nav{display:none}
  .menu-btn{display:inline-flex;align-items:center}
  .hd .btn{display:none}
  .hd.open .nav{display:flex;flex-direction:column;gap:0;position:absolute;left:0;right:0;top:100%;background:var(--bg);color:var(--ink);border-bottom:1px solid var(--line);padding:8px var(--g) 16px}
  .hd.open .nav a{padding:14px 0;border-bottom:1px solid var(--line);opacity:1;font-size:17px}
  .ct,.bk-wrap{grid-template-columns:1fr}
  .ct-map{min-height:360px}
  .gal-grid{grid-template-columns:repeat(2,1fr);gap:8px}
  .gal-mosaic{grid-template-columns:repeat(2,1fr);grid-auto-rows:44vw;gap:8px}
  .gal-mosaic figure:nth-child(5n+4){grid-column:auto}
  .gal-masonry{columns:2!important;column-gap:8px}
  .gal-masonry figure{margin-bottom:8px}
  .rt{grid-template-columns:1fr;gap:24px}
  .aur i{filter:blur(60px)}
}
@media (max-width:760px){
  body{font-size:16px}
  .mbar{display:flex}
  body.has-mbar .ft{padding-bottom:112px}
  .cart-fab{bottom:88px;right:12px}
  .ribbon .wrap{font-size:13px}
  .hd-in{height:64px;gap:16px}
  .ct-row{grid-template-columns:1fr;gap:6px}
  .sec-head{margin-bottom:32px}
  .bf-2{grid-template-columns:1fr}
  .fchip{padding:10px 12px;font-size:13px}
  .fchip b{font-size:calc(18px*var(--fs))}
  .fchip .ic{width:30px;height:30px;border-radius:10px}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
  .js [data-r],.js .reveal-img{opacity:1;translate:none;filter:none;clip-path:none}
  .js .intro .w>span,.js .intro .fade,.js .split .w>span{transform:none;translate:none;opacity:1}
  .mq-track{animation:none}
}`;
};

// ───────── клиентский скрипт ─────────
const SCRIPT = `(function(){
var d=document,root=d.documentElement,still=root.classList.contains('still');
var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var fine=window.matchMedia&&matchMedia('(hover: hover) and (pointer: fine)').matches;
function $$(s,c){return Array.prototype.slice.call((c||d).querySelectorAll(s))}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
/* Сохраняем кегль для коротких названий. Длинные слова подгоняем
   один раз при загрузке, затем при смене шрифта и ширины окна. */
function fitTitles(){
  $$('h1:not([data-fill]),h2.split').forEach(function(h){
    var words=$$('.w>span',h);if(!words.length)return;
    h.style.removeProperty('font-size');
    var initial=parseFloat(getComputedStyle(h).fontSize), room=h.clientWidth;
    if(!room)return;
    words.forEach(function(el){el.style.whiteSpace='nowrap'});
    var widest=Math.max.apply(null,words.map(function(el){return el.scrollWidth}));
    words.forEach(function(el){el.style.removeProperty('white-space')});
    if(widest>room*.97)h.style.fontSize=Math.min(initial,Math.max(28,initial*room*.96/widest))+'px';
  })
}
fitTitles();
if(d.fonts)d.fonts.ready.then(fitTitles);
var resizeTimer;window.addEventListener('resize',function(){clearTimeout(resizeTimer);resizeTimer=setTimeout(fitTitles,90)});
function money(n){return String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g,'\\u00a0')+'\\u00a0\\u20bd'}
var toastEl;function toast(t){if(!toastEl){toastEl=d.createElement('div');toastEl.className='toast';toastEl.setAttribute('role','status');d.body.appendChild(toastEl)}toastEl.textContent=t;toastEl.classList.add('on');clearTimeout(toastEl._t);toastEl._t=setTimeout(function(){toastEl.classList.remove('on')},3600)}
var rb=d.querySelector('.ribbon button');if(rb)rb.addEventListener('click',function(){rb.closest('.ribbon').remove()});
/* появление при прокрутке */
var items=$$('[data-r],.reveal-img,.steps li,[data-count],.split');
if('IntersectionObserver' in window&&!still&&!rm){
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');if(e.target.hasAttribute('data-count'))count(e.target);io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px',threshold:.08});
  items.forEach(function(el){io.observe(el)});
}else items.forEach(function(el){el.classList.add('in')});
function count(el){var to=parseFloat(el.getAttribute('data-count'))||0,dec=to%1?1:0,t0=performance.now(),dur=1400,fin=to.toFixed(dec).replace('.',',');setTimeout(function(){el.textContent=fin},dur+200);
  (function f(t){var k=Math.min(1,(t-t0)/dur);k=1-Math.pow(1-k,3);el.textContent=(to*k).toFixed(dec).replace('.',',');if(k<1)requestAnimationFrame(f)})(t0)}
/* карта: плитка висит дольше 5 секунд, берём запасную */
$$('.mt').forEach(function(m){
  function watch(){setTimeout(function(){var b=m.closest('.ct-map').getBoundingClientRect();m.querySelectorAll('img[data-alt]').forEach(function(i){var r=i.getBoundingClientRect();if(!i.complete&&i.onerror&&r.right>b.left&&r.left<b.right&&r.bottom>b.top&&r.top<b.bottom)i.onerror()})},5000)}
  if(!('IntersectionObserver' in window))return watch();
  var mo=new IntersectionObserver(function(es){if(es[0].isIntersecting){mo.disconnect();watch()}});mo.observe(m.closest('.ct-map'))
});
/* шапка и полоска прогресса */
var hd=d.querySelector('.hd'),top=d.querySelector('.top.over'),hero=d.querySelector('.hero'),pg=d.querySelector('.prog');
function onScroll(){var y=window.scrollY||0;if(top&&hd){var lim=hero?hero.offsetHeight*.6:300;hd.classList.toggle('fixed',y>lim)}
  if(pg){var h=root.scrollHeight-innerHeight;pg.style.transform='scaleX('+(h>0?Math.min(1,y/h):0).toFixed(4)+')'}
  if(hero&&!rm&&!still){var k=Math.min(1,y/Math.max(1,hero.offsetHeight));hero.style.setProperty('--sy',k.toFixed(3))}}
window.addEventListener('scroll',onScroll,{passive:true});onScroll();
var mb=d.querySelector('.menu-btn:not([data-full])');if(mb)mb.addEventListener('click',function(){var o=hd.classList.toggle('open');mb.setAttribute('aria-expanded',o)});
$$('.nav a').forEach(function(a){a.addEventListener('click',function(){hd.classList.remove('open')})});
/* нижняя панель */
var bar=d.querySelector('.mbar');
if(bar&&hero&&'IntersectionObserver' in window){new IntersectionObserver(function(es){bar.classList.toggle('show',!es[0].isIntersecting)},{threshold:0}).observe(hero)}else if(bar)bar.classList.add('show');
/* параллакс */
var px=$$('[data-px]');
if(px.length&&!rm&&!still&&window.innerWidth>900){var tick=false;
  function upd(){tick=false;px.forEach(function(el){var r=el.parentNode.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;var k=parseFloat(el.getAttribute('data-px'))||.12;el.style.transform='translate3d(0,'+(-r.top*k).toFixed(1)+'px,0) scale(1.12)'})}
  window.addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(upd)}},{passive:true});upd()}
/* 3D-наклон, блик и свечение за курсором */
if(fine&&!rm){
  $$('[data-tilt]').forEach(function(el){var m=parseFloat(el.getAttribute('data-tilt'))||8;
    el.addEventListener('pointermove',function(e){var r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;el.classList.add('tilting');el.style.setProperty('--ry',((x-.5)*m).toFixed(2)+'deg');el.style.setProperty('--rx',((.5-y)*m).toFixed(2)+'deg');el.style.setProperty('--mx',(x*100).toFixed(1)+'%');el.style.setProperty('--my',(y*100).toFixed(1)+'%')});
    el.addEventListener('pointerleave',function(){el.classList.remove('tilting');['--rx','--ry','--mx','--my'].forEach(function(p){el.style.removeProperty(p)})})});
  d.addEventListener('pointermove',function(e){var el=e.target.closest&&e.target.closest('.spot');if(el&&!el.hasAttribute('data-tilt')){var r=el.getBoundingClientRect();el.style.setProperty('--mx',(e.clientX-r.left).toFixed(0)+'px');el.style.setProperty('--my',(e.clientY-r.top).toFixed(0)+'px')}},{passive:true});
  var cg=d.querySelector('.cglow');if(cg){var gx=0,gy=0,cx=innerWidth/2,cy=innerHeight/2,run=false;
    d.addEventListener('pointermove',function(e){gx=e.clientX;gy=e.clientY;cg.classList.add('on');if(!run){run=true;requestAnimationFrame(mv)}},{passive:true});
    function mv(){cx+=(gx-cx)*.12;cy+=(gy-cy)*.12;cg.style.transform='translate3d('+cx.toFixed(1)+'px,'+cy.toFixed(1)+'px,0)';if(Math.abs(gx-cx)+Math.abs(gy-cy)>.6)requestAnimationFrame(mv);else run=false}}
}
/* открыто сейчас */
try{var wk=JSON.parse(d.body.getAttribute('data-week')||'[]');var now=new Date(),di=(now.getDay()+6)%7,mins=now.getHours()*60+now.getMinutes();
  var DN=['в понедельник','во вторник','в среду','в четверг','в пятницу','в субботу','в воскресенье'];
  function rng(s){var o=[],re=/(\\d{1,2})[:.](\\d{2})\\s*[\\u2013\\u2014-]\\s*(\\d{1,2})[:.](\\d{2})/g,m;while((m=re.exec(s||''))){o.push([+m[1]*60+ +m[2],+m[3]*60+ +m[4],m[3].padStart(2,'0')+':'+m[4],m[1].padStart(2,'0')+':'+m[2]])}return o}
  var txt='',st='';
  if(/круглосуточно/i.test(wk[di]||'')){txt='Открыто круглосуточно';st='is-open'}
  else{var today=rng(wk[di]),prev=rng(wk[(di+6)%7]);
    prev.forEach(function(r){if(r[1]<=r[0]&&mins<r[1]){txt='Открыто до '+r[2];st='is-open'}});
    today.forEach(function(r){var end=r[1]<=r[0]?r[1]+1440:r[1];if(!st&&mins>=r[0]&&mins<end){txt='Открыто до '+r[2];st='is-open'}});
    if(!st){var nx=today.filter(function(r){return r[0]>mins})[0];
      if(nx)txt='Закрыто, откроемся в '+nx[3];
      else for(var i=1;i<8;i++){var rr=rng(wk[(di+i)%7]);if(rr.length){txt='Закрыто, откроемся '+(i===1?'завтра':DN[(di+i)%7])+' в '+rr[0][3];break}}
      st=txt?'is-closed':''}}
  if(txt)$$('[data-open]').forEach(function(el){el.textContent=txt;el.classList.add(st)});
  $$('.hours tr').forEach(function(tr){var ds=(tr.getAttribute('data-days')||'').split(',');if(ds.indexOf(String(di+1))>-1)tr.classList.add('today')});
}catch(e){}
/* вкладки и фильтры прайса */
$$('[role=tablist]').forEach(function(tl){var tabs=$$('[role=tab]',tl);tabs.forEach(function(t){t.addEventListener('click',function(){tabs.forEach(function(x){var on=x===t;x.setAttribute('aria-selected',on);var p=d.getElementById(x.getAttribute('aria-controls'));if(p)p.hidden=!on})})})});
$$('[data-filter]').forEach(function(b){b.addEventListener('click',function(){var box=b.closest('section'),f=b.getAttribute('data-filter');$$('[data-filter]',box).forEach(function(x){x.setAttribute('aria-selected',x===b)});$$('[data-cat]',box).forEach(function(it){it.hidden=!(f==='*'||it.getAttribute('data-cat')===f)});box.classList.add('show-all')})});
$$('.more-btn').forEach(function(b){b.addEventListener('click',function(){var box=b.closest('[data-more]');box.classList.add('show-all');b.remove()})});
/* лента фото */
$$('.gal-nav').forEach(function(n){var s=n.closest('section').querySelector('.gal-strip');$$('button',n).forEach(function(b){b.addEventListener('click',function(){s.scrollBy({left:(b.hasAttribute('data-prev')?-1:1)*s.clientWidth*.8,behavior:rm?'auto':'smooth'})})})});
/* форма заявки и корзина */
var spPick=null,bf=d.querySelector('[data-bf]'),dlg=d.getElementById('book'),fab=d.querySelector('.cart-fab'),cart=[];
function sum(){return cart.reduce(function(s,x){return s+x.p*x.q},0)}
function drawCart(){var n=cart.reduce(function(s,x){return s+x.q},0),s=sum();
  $$('[data-one]').forEach(function(b){var on=cart.some(function(x){return x.n===b.getAttribute('data-add')});b.classList.toggle('picked',on);b.setAttribute('aria-pressed',on)});
  if(fab){fab.hidden=!n;fab.querySelector('b').textContent=n;fab.querySelector('[data-cart-s]').textContent=s?money(s):'Заказ'}
  var box=bf&&bf.querySelector('[data-order]');if(box){box.hidden=!n;box.querySelector('ul').innerHTML=cart.map(function(x,i){return '<li><span>'+esc(x.n)+'</span><span class="q"><button type="button" data-q="-1" data-i="'+i+'" aria-label="Меньше">\\u2212</button><b>'+x.q+'</b><button type="button" data-q="1" data-i="'+i+'" aria-label="Больше">+</button></span><span class="price">'+(x.p?money(x.p*x.q):'')+'</span></li>'}).join('');box.querySelector('[data-total]').textContent=s?money(s):'\\u2014'}}
function toBooking(svc){var sec=d.getElementById('booking');if(!sec||!bf)return false;
  if(svc&&spPick)spPick(svc);
  bf.classList.remove('sent');sec.scrollIntoView({behavior:rm?'auto':'smooth',block:'start'});bf.classList.remove('pulse');void bf.offsetWidth;bf.classList.add('pulse');return true}
$$('[data-add]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();if(!bf){toast('Уточните заказ в разделе «Контакты»');return}var n=b.getAttribute('data-add'),p=parseFloat(b.getAttribute('data-price'))||0;var it=cart.filter(function(x){return x.n===n&&x.p===p})[0];if(it&&b.hasAttribute('data-one'))cart.splice(cart.indexOf(it),1);else if(it)it.q++;else cart.push({n:n,p:p,q:1});drawCart();
  b.classList.remove('added');void b.offsetWidth;b.classList.add('added');if(fab){fab.classList.remove('bump');void fab.offsetWidth;fab.classList.add('bump')}if(!bf)toast('Добавлено: '+n)})});
if(fab)fab.addEventListener('click',function(){toBooking('')});
$$('[data-book]').forEach(function(b){b.addEventListener('click',function(e){var svc=b.getAttribute('data-book')||'';if(toBooking(svc)){e.preventDefault();return}
  if(!dlg||!dlg.showModal||!dlg.querySelector('.bk-list a')){if(b.tagName!=='A'){var ct=d.getElementById('contacts');if(ct)ct.scrollIntoView({behavior:rm?'auto':'smooth'})}return}e.preventDefault();
  dlg.querySelector('.bk-svc').textContent=svc;var base=dlg.getAttribute('data-text')||'';
  $$('a[data-wa]',dlg).forEach(function(a){a.href=a.getAttribute('data-wa')+'?text='+encodeURIComponent(base+(svc?': '+svc:''))});
  dlg.showModal()})});
d.addEventListener('keydown',function(e){var t=e.target;if((e.key==='Enter'||e.key===' ')&&t.matches&&t.matches('[role=button][data-book],[role=row][data-book],[role=button][data-add]')){e.preventDefault();t.click()}});
if(dlg){dlg.addEventListener('click',function(e){if(e.target===dlg||e.target.closest('.bk-x'))dlg.close()})}
if(bf){
  var box=bf.querySelector('[data-days]');if(box){var DW=['вс','пн','вт','ср','чт','пт','сб'],t=new Date();for(var i=0;i<10;i++){var x=new Date(t.getFullYear(),t.getMonth(),t.getDate()+i),b=d.createElement('button');b.type='button';b.className='chip';b.setAttribute('data-day',x.getDate()+'.'+String(x.getMonth()+1).padStart(2,'0'));b.textContent=i===0?'Сегодня':i===1?'Завтра':DW[x.getDay()]+', '+x.getDate();if(i===0)b.classList.add('on');box.appendChild(b)}}
  var sp=bf.querySelector('[data-sp]');
  if(sp){var spIn=sp.querySelector('[name=svc]'),spC=sp.querySelector('[data-sp-cats]'),spI=sp.querySelector('[data-sp-items]'),spD=sp.querySelector('[data-sp-done]'),spQ=sp.querySelector('.sp-q');
    function spShow(w){if(spC)spC.hidden=w!=='cats';spI.hidden=w!=='items';spD.hidden=w!=='done'}
    function spOpen(i){$$('[data-g]',spI).forEach(function(g){g.hidden=g.getAttribute('data-g')!==String(i)});var h=spI.querySelector('[data-sp-h]'),c=spC&&spC.querySelector('[data-spc="'+i+'"] b');if(h&&c)h.textContent=c.textContent;if(spQ){spQ.value='';spFilter()}spShow('items')}
    function spSet(b){spIn.value=b?b.getAttribute('data-svc'):'';spD.querySelector('[data-sp-name]').textContent=b?b.getAttribute('data-svc'):'Подскажите, что выбрать';spD.querySelector('[data-sp-price]').textContent=b?b.getAttribute('data-p'):'';$$('.sp-it',sp).forEach(function(x){x.classList.toggle('on',x===b)});spShow('done')}
    function spFilter(){var q=spQ.value.trim().toLowerCase();$$('.sp-it',spI).forEach(function(x){x.hidden=!!q&&x.textContent.toLowerCase().indexOf(q)<0})}
    if(spQ)spQ.addEventListener('input',function(){if(spQ.value.trim())$$('[data-g]',spI).forEach(function(g){g.hidden=false});spFilter()});
    sp.addEventListener('click',function(e){var t=e.target,c=t.closest('[data-spc]');if(c)return spOpen(c.getAttribute('data-spc'));var it=t.closest('.sp-it');if(it)return spSet(it);if(t.closest('[data-sp-any]'))return spSet(null);if(t.closest('[data-sp-back]'))return spShow('cats');if(t.closest('[data-sp-reset]')){spIn.value='';spShow(spC?'cats':'items')}});
    spPick=function(n){var b=$$('.sp-it',sp).filter(function(x){return x.getAttribute('data-svc')===n})[0];if(b)spSet(b)}}
  var msb=bf.querySelector('[data-msbox]');
  if(msb)msb.addEventListener('click',function(e){var c=e.target.closest('.ms-c');if(!c)return;$$('.ms-c',msb).forEach(function(x){x.classList.toggle('on',x===c)});msb.querySelector('[name=master]').value=c.getAttribute('data-ms')||'';
    var q=msb.querySelector('.ms-q'),t=c.getAttribute('data-q');if(q){q.hidden=!t;q.textContent=t||'';if(t){var s=d.createElement('small');s.textContent=c.getAttribute('data-qa');q.appendChild(s)}}});
  function val(n){var el=bf.querySelector('[name='+n+']');return el?String(el.value||'').trim():''}
  function compose(){var L=[(bf.getAttribute('data-text')||'Здравствуйте')+'.'],svc=val('svc');if(svc)L.push((bf.getAttribute('data-svc')||'Услуга')+': '+svc);var ma=val('master');if(ma)L.push((bf.getAttribute('data-master')||'Мастер')+': '+ma);
    if(cart.length){var one=!!d.querySelector('[data-one]');L.push((bf.getAttribute('data-cart')||'Заказ')+':');cart.forEach(function(x){L.push('\\u2014 '+x.n+(one?(x.p?': '+money(x.p):''):' \\u00d7 '+x.q+(x.p?' = '+money(x.p*x.q):'')))});if(sum())L.push((bf.getAttribute('data-total')||'Итого')+': '+money(sum()))}
    var ex=val('extra');if(ex)L.push((bf.getAttribute('data-extra')||'')+': '+ex);
    var dd=bf.querySelector('[data-day].on'),tt=bf.querySelector('[data-time].on');if(dd||tt)L.push('Когда: '+[dd&&(dd.textContent.toLowerCase()+' ('+dd.getAttribute('data-day')+')'),tt&&tt.textContent].filter(Boolean).join(', '));
    var nm=val('name'),ph=val('phone');if(nm)L.push('Имя: '+nm);if(ph)L.push('Телефон: '+ph);return L.join('\\n')}
  var tel=bf.querySelector('[name=phone]'),telOk=tel?(${telInput.toString()})(tel,${telParts.toString()}):function(){return true};
  function send(s){if(!telOk())return;var text=compose(),to=s.getAttribute('data-to'),ch=s.getAttribute('data-send'),ok=bf.querySelector('.bf-ok p');
    if(ch==='wa')window.open(to+'?text='+encodeURIComponent(text),'_blank','noopener');
    else{try{navigator.clipboard&&navigator.clipboard.writeText(text)}catch(e){}window.open(to,'_blank','noopener')}
    if(ok)ok.textContent=ch==='wa'?'Открылся WhatsApp с готовым сообщением. Осталось нажать «Отправить».':'Текст заявки скопирован. Вставьте его в открывшийся чат и отправьте.';
    bf.classList.add('sent')}
  bf.addEventListener('click',function(e){var c=e.target.closest('.chip');if(c){var on=!c.classList.contains('on');$$('.chip',c.parentNode).forEach(function(x){x.classList.remove('on')});if(on)c.classList.add('on')}
    var q=e.target.closest('[data-q]');if(q){var it=cart[+q.getAttribute('data-i')];if(it){it.q+=+q.getAttribute('data-q');if(it.q<1)cart.splice(cart.indexOf(it),1);drawCart()}}
    var s=e.target.closest('[data-send]');if(s){e.preventDefault();send(s)}
    if(e.target.closest('[data-again]'))bf.classList.remove('sent')});
  bf.addEventListener('submit',function(e){e.preventDefault();var s=bf.querySelector('[data-send]');if(s)send(s)});
}
})();`;

// ───────── блоки страницы ─────────
const TITLES = {
  services: 'Услуги и цены', gallery: 'Фотографии', about: 'О нас', features: 'Почему выбирают нас',
  steps: 'Как записаться', rating: 'Отзывы', contacts: 'Как нас найти', booking: 'Запись онлайн',
};
const KICK = { services: 'Прайс', gallery: 'Галерея', about: 'О нас', features: 'Почему мы', steps: 'Как это работает', rating: 'Отзывы', contacts: 'Контакты', booking: 'Заявка' };
const NAV = { services: 'Цены', gallery: 'Фото', about: 'О нас', contacts: 'Контакты', rating: 'Отзывы' };

// Заголовок блока: маленькая метка с номером и заголовок, который выезжает по словам
function head(X, key, { center = false, side = '', tag = 'h2' } = {}) {
  if (X.look) return calmHead(X, key, side);
  const n = X.idx[key];
  const kick = `<p class="kick" data-r><i aria-hidden="true"></i>${n ? `<em>${String(n).padStart(2, '0')}</em>` : ''}${esc(X.t.kick?.[key] || KICK[key] || '')}</p>`;
  return `<div class="sec-head${center ? ' center' : ''}"><div class="sh-t">${kick}<${tag} class="h2 split">${words(X.title(key))}</${tag}></div>${side}</div>`;
}

const priceNum = (p) => {
  const m = String(p ?? '').replace(/[  ]/g, '').match(/\d+/);
  return m ? Number(m[0]) : 0;
};
// Строка прайса: в режиме корзины кладёт позицию в заказ, иначе ведёт к записи
const act = (X, it) =>
  X.t.cart ? `data-add="${esc(it.name)}" data-price="${priceNum(it.price)}"` : `data-book="${esc(it.name)}"`;

function svcRow(it, i, X, { leader = true, more = false } = {}) {
  return `<li class="svc-row${more ? ' svc-more' : ''}" ${act(X, it)} data-r style="--i:${i % 8}" tabindex="0" role="button"><div class="svc-l"><span class="svc-n">${esc(it.name)}</span>${it.desc ? `<span class="svc-d">${esc(it.desc)}</span>` : ''}</div>${leader ? '<span class="leader" aria-hidden="true"></span>' : ''}<span class="price">${esc(fmtPrice(it.price))}</span>${X.t.cart ? `<span class="add-i" aria-hidden="true">${ICONS.plus}</span>` : ''}</li>`;
}

const LIMIT = 8;
function moreBtn(n) {
  return n > LIMIT ? `<button class="btn ghost sm more-btn" type="button">Показать все (${n})</button>` : '';
}

// Варианты прайса
const SERVICES = {
  // колонки групп со строками и отточием
  board(groups, X) {
    return `<div class="svc-board${groups.length === 1 ? ' one' : ''}">${groups
      .map((g) => `<div class="svc-grp" data-more>${g.cat ? `<h3 class="svc-cat" data-r>${esc(g.cat)}</h3>` : ''}<ul>${g.items.map((it, i) => svcRow(it, i, X, { more: i >= LIMIT })).join('')}</ul>${moreBtn(g.items.length)}</div>`)
      .join('')}</div>`;
  },
  // напечатанное меню: центрированные разделы, фото-миниатюры
  menu(groups, X) {
    return `<div class="menu-card">${groups
      .map(
        (g) => `<div class="menu-grp" data-more>${g.cat ? `<h3 class="menu-cat" data-r><span>${esc(g.cat)}</span></h3>` : ''}<ul class="menu-list">${g.items
          .map((it, i) => {
            const th = it.photo ? `<span class="thumb ph">${img(it.photo, it.name)}</span>` : '';
            return `<li class="svc-row${i >= LIMIT * 2 ? ' svc-more' : ''}${th ? ' has-th' : ''}" ${act(X, it)} data-r style="--i:${i % 8}" tabindex="0" role="button">${th}<div class="menu-t"><div class="menu-top"><span class="svc-n">${esc(it.name)}</span><span class="leader" aria-hidden="true"></span><span class="price">${esc(fmtPrice(it.price))}</span></div>${it.desc ? `<span class="svc-d">${esc(it.desc)}</span>` : ''}</div>${X.t.cart ? `<span class="add-i" aria-hidden="true">${ICONS.plus}</span>` : ''}</li>`;
          })
          .join('')}</ul>${g.items.length > LIMIT * 2 ? `<button class="btn ghost sm more-btn" type="button">Всё меню раздела (${g.items.length})</button>` : ''}</div>`,
      )
      .join('')}</div>`;
  },
  // вкладки по категориям
  tabs(groups, X) {
    if (groups.length < 2) return `<div class="svc-tabs" data-more><ul class="svc-list">${groups[0].items.map((it, i) => svcRow(it, i, X, { leader: false, more: i >= LIMIT * 2 })).join('')}</ul>${groups[0].items.length > LIMIT * 2 ? moreBtn(groups[0].items.length) : ''}</div>`;
    const id = (i) => `tp${i}`;
    return `<div class="svc-tabs"><div class="tabs" role="tablist" aria-label="Категории">${groups
      .map((g, i) => `<button class="tab" type="button" role="tab" id="t${id(i)}" aria-controls="${id(i)}" aria-selected="${i === 0}">${esc(g.cat || 'Услуги')}</button>`)
      .join('')}</div>${groups
      .map((g, i) => `<div role="tabpanel" id="${id(i)}" aria-labelledby="t${id(i)}" data-more${i ? ' hidden' : ''}><ul class="svc-list">${g.items.map((it, j) => svcRow(it, j, X, { leader: false, more: j >= LIMIT * 2 })).join('')}</ul>${g.items.length > LIMIT * 2 ? moreBtn(g.items.length) : ''}</div>`)
      .join('')}</div>`;
  },
  // раскрывающиеся разделы
  accordion(groups, X) {
    return `<div class="svc-acc">${groups
      .map((g, i) => `<details${i === 0 ? ' open' : ''} data-r><summary><span class="acc-t">${esc(g.cat || 'Услуги')}</span><span class="acc-n">${g.items.length}</span><span class="acc-i" aria-hidden="true"></span></summary><ul>${g.items.map((it, j) => svcRow(it, j, X)).join('')}</ul></details>`)
      .join('')}</div>`;
  },
  // витрина карточками с фото и фильтром
  cards(groups, X) {
    const all = groups.flatMap((g) => g.items.map((it) => ({ ...it, cat: g.cat })));
    const cats = groups.filter((g) => g.cat).map((g) => g.cat);
    const chips = cats.length > 1 ? `<div class="tabs" role="toolbar" aria-label="Категории"><button class="tab" type="button" data-filter="*" aria-selected="true">Всё</button>${cats.map((c) => `<button class="tab" type="button" data-filter="${esc(c)}" aria-selected="false">${esc(c)}</button>`).join('')}</div>` : '';
    const noPh = !all.some((it) => it.photo);
    const label = X.t.cart ? 'В заказ' : X.c.cta.split(' ')[0];
    return `<div data-more>${chips}<ul class="pcards${noPh ? ' no-ph' : ''}">${all
      .map((it, i) => {
        const pic = it.photo ? img(it.photo, it.name) : '';
        return `<li class="pcard spot${i >= LIMIT ? ' svc-more' : ''}" data-cat="${esc(it.cat)}" data-r style="--i:${i % 4}"><div class="pc-in" data-tilt="10"><div class="pc-ph ph sheen">${X.tile(it.name, i)}${pic}</div><div class="pc-b"><h3>${esc(it.name)}</h3>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}<div class="pc-f"><span class="price">${esc(fmtPrice(it.price))}</span><button class="pc-add" type="button" ${act(X, it)} aria-label="${esc(label)}: ${esc(it.name)}">${X.t.cart ? ICONS.plus : ''}${esc(label)}</button></div></div></div></li>`;
      })
      .join('')}</ul>${moreBtn(all.length)}</div>`;
  },
  // абонементы карточками и остальное списком
  plans(groups, X) {
    const gi = Math.max(0, groups.findIndex((g) => /абонем|карт|членств|тариф|пакет/i.test(g.cat)));
    const main = groups[gi];
    const rest = groups.filter((_, i) => i !== gi);
    const plans = main.items.slice(0, 4);
    const extra = main.items.slice(4);
    if (extra.length) rest.unshift({ cat: main.cat, items: extra });
    const hl = plans.length >= 3 ? 1 : -1;
    return `<ul class="plans n${plans.length}">${plans
      .map((it, i) => `<li class="plan spot${i === hl ? ' hl gb' : ''}" data-r style="--i:${i}" data-tilt="6">${i === hl ? '<span class="plan-badge">Выбор большинства</span>' : ''}<h3>${esc(it.name)}</h3><div class="plan-p price">${esc(fmtPrice(it.price))}</div>${it.desc ? `<p>${esc(it.desc)}</p>` : '<p></p>'}<a class="btn ${i === hl ? 'primary' : 'ghost'}" href="#contacts" data-book="${esc(it.name)}">Выбрать</a></li>`)
      .join('')}</ul>${rest.length ? `<div class="plans-rest">${SERVICES.board(rest, X)}</div>` : ''}`;
  },
  // таблица работ
  table(groups, X) {
    return `<div class="svc-table" role="table" aria-label="Работы и цены"><div class="st-h" role="row"><span role="columnheader">Работа</span><span role="columnheader">Что входит</span><span role="columnheader">Цена</span></div>${groups
      .map((g) => `${g.cat ? `<div class="st-cat" data-r>${esc(g.cat)}</div>` : ''}<div data-more>${g.items
        .map((it, i) => `<div class="st-row svc-row${i >= LIMIT ? ' svc-more' : ''}" role="row" data-r style="--i:${i % 8}" ${act(X, it)} tabindex="0"><span class="svc-n" role="cell">${esc(it.name)}</span><span class="svc-d" role="cell">${esc(it.desc || '')}</span><span class="price" role="cell">${esc(fmtPrice(it.price))}</span></div>`)
        .join('')}${moreBtn(g.items.length)}</div>`)
      .join('')}</div>`;
  },
};

function secServices(X) {
  const { c, t } = X;
  const groups = groupServices(c.services);
  if (!groups.length) return '';
  const v = t.services || 'board';
  const note = t.cartName ? t.note : t.cart
    ? 'Нажмите «+», соберите заказ и отправьте его нам в мессенджер'
    : c.meta?.goodsFromMaps ? 'Цены с карточки на картах, уточняйте при записи' : t.note || 'Нажмите на услугу, чтобы записаться';
  let list = (X.look && LOOK_SERVICES[v] ? LOOK_SERVICES[v] : SERVICES[v] || SERVICES.board)(groups, X);
  if (X.look?.wrapServices) list = X.look.wrapServices(X, list);
  return `<section id="services" class="sec sec-services v-${v}"><div class="wrap">${head(X, 'services', { side: `<p data-r style="--i:1">${note}</p>` })}${list}</div></section>`;
}

function galleryPhotos(X) {
  const ph = X.c.photos || [];
  const used = [X.heroSrc, X.aboutSrc];
  let list = ph.filter((u) => !used.includes(u));
  if (list.length < 3) list = ph.filter((u) => u !== X.heroSrc);
  return list.length >= 2 ? list : ph.length >= 2 ? ph : [];
}

function secGallery(X) {
  const list = galleryPhotos(X).slice(0, 12);
  if (!list.length) return '';
  const v = X.t.gallery || 'grid';
  if (X.look) return calmGallery(X, list, v);
  const fig = (u, i) => `<figure class="ph" data-drop data-r style="--i:${i % 6}">${img(u, `${X.c.name}, фото ${i + 1}`, { drop: true })}</figure>`;
  if (v === 'strip')
    return `<section id="gallery" class="sec sec-gallery v-strip"><div class="wrap">${head(X, 'gallery', { side: `<div class="gal-nav"><button type="button" data-prev aria-label="Назад">${ICONS.prev}</button><button type="button" aria-label="Вперёд">${ICONS.next}</button></div>` })}</div><div class="gal-strip">${list.map(fig).join('')}</div></section>`;
  const masonry = (u, i) => `<figure data-drop data-r style="--i:${i % 6}">${img(u, `${X.c.name}, фото ${i + 1}`, { drop: true })}</figure>`;
  const n = v === 'grid' && list.length > 3 ? Math.floor(Math.min(list.length, 9) / 3) * 3 : Math.min(list.length, 9);
  const body = v === 'masonry' ? `<div class="gal-masonry" style="columns:${list.length <= 4 ? 2 : 3}">${list.map(masonry).join('')}</div>` : `<div class="gal-${v}">${list.slice(0, n).map(fig).join('')}</div>`;
  return `<section id="gallery" class="sec sec-gallery v-${v}"><div class="wrap">${head(X, 'gallery')}${body}</div></section>`;
}

function secAbout(X) {
  const { c } = X;
  const paras = (c.about || []).filter((p) => String(p || '').trim());
  if (!paras.length) return '';
  const photo = X.aboutSrc;
  const pic = X.t.aboutImage !== false && photo ? `<div class="about-ph ph reveal-img sheen" data-tilt="6">${img(photo, c.name)}</div>` : X.t.aboutArt ? `<div class="about-ph ph">${X.art(1)}</div>` : '';
  const chips = c.amenities?.length ? `<div class="chips" data-r>${c.amenities.map((a) => `<span>${esc(a)}</span>`).join('')}</div>` : '';
  return `<section id="about" class="sec sec-about${pic ? ' has-ph' : ''}"><div class="wrap about"><div class="about-txt">${head(X, 'about')}<p class="about-lead" data-r style="--i:1">${esc(paras[0])}</p>${paras.slice(1).map((p, i) => `<p data-r style="--i:${i + 2}">${esc(p)}</p>`).join('')}${chips}</div>${pic}</div></section>`;
}

// «Почему мы»: блоки разного размера. Предмет ниши с главным доводом, рейтинг, цена от, часы, список доводов.
function secFeatures(X) {
  const { c } = X;
  let f = (c.features || []).filter((x) => x && x.t);
  if (c.rating) f = f.filter((x) => !/^рейтинг\s*\d/i.test(x.t) && !/^\d[.,]\d$/.test(String(x.t).trim()) && !/оценк|отзыв/i.test(x.d || ''));
  const prices = (c.services || []).map((s) => ({ s, n: priceNum(s.price) })).filter((x) => x.n > 0 && /\d/.test(String(x.s.price)));
  // «Цены от»: самая доступная позиция основной (первой) категории, а не допуслуга вроде страз за 50 ₽
  const mainCat = prices[0]?.s.cat;
  const pool = prices.filter((x) => x.s.cat === mainCat);
  const cheap = [...(pool.length ? pool : prices)].sort((a, b) => a.n - b.n)[0];
  const h0 = c.hours?.[0];
  if (!f.length && !c.rating && !cheap) return '';
  const [main, ...rest] = f;
  const cells = [];
  const showArtwork = X.t.featureArtwork !== false;
  if (showArtwork || main) cells.push(`<div class="bx bx-art spot${showArtwork ? '' : ' relief-feature'}" data-r>${showArtwork ? `<div class="bx-obj" data-tilt="8">${X.obj('obj')}</div>` : ''}${main ? `<div class="bx-cap"><h3 class="bx-big">${esc(main.t)}</h3>${main.d ? `<p>${esc(main.d)}</p>` : ''}</div>` : ''}</div>`);
  if (c.rating)
    cells.push(`<a class="bx bx-num bx-rate spot" href="#rating" data-r style="--i:1"><span class="bx-k">Оценка гостей</span><b class="bx-n" data-count="${Number(c.rating)}">${num(c.rating)}</b><span class="bx-s">${stars(c.rating, 16)}${c.reviews ? `${c.reviews} ${reviewsWord(c.reviews)} на ${esc(c.sourceLabel || 'картах')}` : ''}</span></a>`);
  if (cheap)
    cells.push(`<a class="bx bx-num bx-price spot" href="#services" data-r style="--i:2"><span class="bx-k">Цены от</span><b class="bx-n">${esc(fmtPrice(cheap.s.price).replace(/^от\s*/i, ''))}</b><span class="bx-s">${esc(cheap.s.name)}${prices.length > 1 ? `, ещё ${prices.length - 1} ${plural(prices.length - 1, 'позиция', 'позиции', 'позиций')} в прайсе` : ''}</span></a>`);
  if (rest.length)
    cells.push(`<div class="bx bx-list" data-r style="--i:3"><ul>${rest.map((x, i) => `<li><span class="bx-i">${String(i + 2).padStart(2, '0')}</span><div><h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</div></li>`).join('')}</ul></div>`);
  if (h0)
    cells.push(`<div class="bx bx-hours" data-r style="--i:4"><span class="bx-k">${ICONS.clock}${esc(h0.d || 'Часы работы')}</span><b class="bx-n tn">${esc(String(h0.t).replace(/(\d{2}):00/g, '$1'))}</b><span class="open" data-open></span></div>`);
  if (c.amenities?.length)
    cells.push(`<div class="bx bx-tags" data-r style="--i:5"><span class="bx-k">Удобства</span><div class="chips">${c.amenities.slice(0, 6).map((a) => `<span>${esc(a)}</span>`).join('')}</div></div>`);
  const cls = ['bento', c.rating ? 'has-rate' : 'no-rate', cheap ? 'has-price' : 'no-price', rest.length ? 'has-list' : 'no-list', h0 ? 'has-hours' : '', c.amenities?.length ? 'has-tags' : 'no-tags'].join(' ');
  return `<section id="features" class="sec sec-features"><div class="wrap">${head(X, 'features')}<div class="${cls}">${cells.join('')}</div></div></section>`;
}

function secSteps(X) {
  const s = (X.c.steps || []).filter((x) => x && x.t);
  if (!s.length) return '';
  const v = X.look ? shapeOf(X.T.tpl.id).steps : '';
  const ol = `<ol class="steps${v ? ` st-${v}` : ''}">${s
    .map((x, i) => `<li style="--i:${i}"><h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</li>`)
    .join('')}</ol>`;
  return `<section id="steps" class="sec sec-steps${v === 'list' ? ' is-list' : ''}"><div class="wrap">${head(X, 'steps')}${v === 'path' ? `<div class="st-has-line">${pathLine(s.length)}${ol}</div>` : ol}</div></section>`;
}

function secRating(X) {
  const { c } = X;
  if (!c.rating) return '';
  const where = c.sourceLabel || 'картах';
  const n = c.reviews || 0;
  const link = safeUrl(c.reviewsUrl);
  if (X.look) return CALM_SEC.rating(X, link);
  const q = quotesHtml(c);
  return `<section id="rating" class="sec sec-rating${X.t.ratingBand ? ' band' : ''}"><div class="wrap rt"><div class="rt-num" data-count="${Number(c.rating)}">${num(c.rating)}</div><div class="rt-txt" data-r>${stars(c.rating, 22)}<p class="rt-big">${n ? `${n} ${reviewsWord(n)} на ${esc(where)}` : `Оценка на ${esc(where)}`}</p><p>Средняя оценка гостей. Все отзывы открыты, их можно почитать на карте перед визитом.</p>${link ? `<a class="link" href="${link}" target="_blank" rel="noopener">Читать отзывы ${ICONS.ext}</a>` : ''}</div></div>${q ? `<div class="wrap">${q}</div>` : ''}</section>`;
}

// Ссылки на карточку заведения в картах: Яндекс и 2ГИС, какие есть. В старых демо их нет отдельно, берём из mapUrl и reviewsUrl.
export function mapLinks(c) {
  const is = (u, re) => re.test(String(u || ''));
  const ya = safeUrl(c.yandexUrl) || (is(c.mapUrl, /yandex\.[a-z]+\/maps\/org\//i) ? safeUrl(c.mapUrl) : '') || (is(c.reviewsUrl, /yandex\.[a-z]+\/maps\/org\//i) ? safeUrl(c.reviewsUrl) : '');
  const gis = safeUrl(c.dgisUrl) || (is(c.reviewsUrl, /2gis\./i) ? safeUrl(c.reviewsUrl) : '') || (is(c.mapUrl, /2gis\./i) ? safeUrl(c.mapUrl) : '');
  const out = [];
  if (ya) out.push({ id: 'ya', name: 'Яндекс Картах', short: 'Яндекс Карты', href: ya });
  if (gis) out.push({ id: 'gis', name: '2ГИС', short: '2ГИС', href: gis });
  // нет ни карточки, ни 2ГИС: поиск адреса в Яндекс Картах
  if (!out.length) {
    const q = [c.city, c.address].filter(Boolean).join(', ');
    const href = safeUrl(c.mapUrl) || (q ? `https://yandex.ru/maps/?text=${encodeURIComponent(q)}` : '');
    if (href) out.push({ id: 'ya', name: 'Яндекс Картах', short: 'Яндекс Карты', href });
  }
  return out;
}

// Своя лёгкая карта: картинки-плитки OpenStreetMap и метка, без чужих iframe.
// Плитка не загрузилась или висит: берём ту же плитку 2ГИС. Она запасная, потому что её серверы открываются
// не из каждой сети. (CARTO с 2026 требует ключ и отдаёт плитки «API KEY REQUIRED».)
// OpenStreetMap просит Referer, поэтому referrerpolicy стоит на самой картинке: у страниц Витрины он same-origin.
// Под плитками нарисованная схема улиц: без интернета там метка на схеме, а не серая дыра.
// Не тормозит, работает в песочнице, клик ведёт на карточку заведения в картах.
const TILE = 256, MAP_Z = 16;
function tileOf(lat, lon, z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return { x, y };
}
function mapTiles(p, dark) {
  const { x, y } = tileOf(+p.lat, +p.lon, MAP_Z);
  const cx = Math.floor(x), cy = Math.floor(y);
  // 5×5 плиток вокруг точки: от центра не меньше 512 px в каждую сторону, хватает на блок до 1024×1024
  const imgs = [];
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const tx = cx + dx, ty = cy + dy;
      const sub = (tx + ty) & 3;
      const gis = `https://tile${sub}.maps.2gis.com/tiles?x=${tx}&amp;y=${ty}&amp;z=${MAP_Z}&amp;v=1&amp;ts=online_hd`;
      imgs.push(`<img src="https://tile.openstreetmap.org/${MAP_Z}/${tx}/${ty}.png" alt="" loading="lazy" decoding="async" referrerpolicy="strict-origin-when-cross-origin" style="left:${Math.round((tx - x) * TILE)}px;top:${Math.round((ty - y) * TILE)}px" data-alt="${gis}" onerror="var a=this.getAttribute('data-alt');if(a){this.removeAttribute('data-alt');this.src=a}else this.style.visibility='hidden'">`);
    }
  return `<div class="mt${dark ? ' dk' : ''}" aria-hidden="true">${imgs.join('')}</div>`;
}
const MAP_SCHEME = '<svg class="map-bg" aria-hidden="true"><defs><pattern id="mapbg" width="320" height="260" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><g fill="none" stroke="currentColor"><path stroke-width="14" d="M0 60H320M110 0V260"/><path stroke-width="6" d="M0 150H320M0 215H110M210 60V260M40 0V60M265 0V60M110 105H210M50 150V260"/></g></pattern></defs><rect width="100%" height="100%" fill="url(#mapbg)"/></svg>';
function mapBlock(X) {
  const { c, T } = X;
  const p = c.point;
  const links = mapLinks(c);
  const main = links[0];
  const btns = links.length
    ? `<div class="map-btns">${links.map((l) => `<a class="map-link" href="${esc(l.href)}" target="_blank" rel="noopener">${ICONS.pin}${links.length > 1 ? esc(l.short) : 'Открыть в ' + esc(l.name)}</a>`).join('')}</div>`
    : '';
  if (!p || !Number.isFinite(+p.lat) || !Number.isFinite(+p.lon)) {
    // без координат: адрес крупно и кнопки карт, вместо карты рисунок ниши
    return `<div class="ct-map ct-map-noxy">${X.look ? pattern(T.tpl.id) : X.art(2)}${btns}</div>`;
  }
  const label = [c.address, c.city].filter(Boolean).join(', ');
  const area = main
    ? `<a class="map-area" href="${esc(main.href)}" target="_blank" rel="noopener" aria-label="${esc(`Открыть «${c.name}» в ${main.name}`)}">`
    : '<div class="map-area">';
  return `<div class="ct-map own-map reveal-img">${area}${MAP_SCHEME}${mapTiles(p, T.calm?.flip.includes('contacts') ? T.flip.mode === 'dark' : T.dark)}<span class="map-pin" aria-hidden="true"><i></i></span>${label ? `<span class="map-lbl">${esc(c.name)}</span>` : ''}${main ? '</a>' : '</div>'}${btns}<span class="map-cr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, 2ГИС</span></div>`;
}

function hoursTable(c) {
  return `<table class="hours"><tbody>${(c.hours || []).map((h) => `<tr data-days="${daysOf(h.d).join(',')}"><td>${esc(h.d)}</td><td>${esc(h.t)}</td></tr>`).join('')}</tbody></table>`;
}

function secContacts(X) {
  const { c } = X;
  const tel = telHref(c.phone);
  const ms = messengers(c.socials, X.bookText);
  const phones = (c.phones && c.phones.length ? c.phones : c.phone ? [c.phone] : []).filter(Boolean);
  const rows = [];
  if (c.address) {
    const ml = mapLinks(c);
    rows.push(`<div class="ct-row" data-r><span class="k">Адрес</span><div><p class="big">${esc(c.address)}</p>${c.city ? `<p class="muted">${esc(c.city)}</p>` : ''}${ml.length ? `<p class="ct-maps">${ml.map((l) => `<a class="link" href="${esc(l.href)}" target="_blank" rel="noopener">${ml.length > 1 ? esc(l.short) : 'Открыть в ' + esc(l.name)} ${ICONS.arrow}</a>`).join('')}</p>` : ''}</div></div>`);
  }
  if (c.hours?.length) rows.push(`<div class="ct-row" data-r style="--i:1"><span class="k">Часы</span><div>${hoursTable(c)}<p class="open" data-open></p></div></div>`);
  if (phones.length) rows.push(`<div class="ct-row" data-r style="--i:2"><span class="k">Телефон</span><div>${phones.map((p) => `<a class="big tn" href="${telHref(p)}" style="display:block">${esc(p)}</a>`).join('')}</div></div>`);
  if (ms.length) rows.push(`<div class="ct-row" data-r style="--i:3"><span class="k">Написать</span><div class="msg">${ms.map((m) => `<a href="${esc(m.href)}" target="_blank" rel="noopener">${m.icon}${m.name}</a>`).join('')}</div></div>`);
  if (c.email) rows.push(`<div class="ct-row" data-r style="--i:4"><span class="k">Почта</span><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div>`);
  return `<section id="contacts" class="sec sec-contacts"><div class="wrap ct"><div class="ct-info">${head(X, 'contacts')}${rows.join('')}<div class="ct-cta" data-r><a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}</a>${tel ? `<a class="btn ghost" href="${tel}">${ICONS.phone}Позвонить</a>` : ''}</div></div>${mapBlock(X)}</div></section>`;
}

function secMarquee(X) {
  const items = (X.c.marquee || []).filter(Boolean);
  if (!items.length) return '';
  const mark = X.t.mark || '<i class="mq-dot" aria-hidden="true"></i>';
  let set = items.map((w) => `<span class="mq-w">${esc(w)}</span>${mark}`).join('');
  while (set.length < 600) set += set; // хватает на ширину любого экрана
  return `<div class="mq" role="marquee" aria-label="${esc(items.join(', '))}"><div class="mq-track"><div class="mq-set">${set}</div><div class="mq-set" aria-hidden="true">${set}</div></div></div>`;
}

// Часы для выбора времени: от открытия до закрытия по первой строке графика
function slots(c) {
  const h = (c.hours || [])[0];
  const m = /(\d{1,2})[:.](\d{2})\s*[–—-]\s*(\d{1,2})[:.](\d{2})/.exec(h?.t || '');
  let a = 10, b = 21;
  if (m) { a = +m[1]; b = +m[3] || 24; if (b <= a) b = 24; }
  const out = [];
  for (let x = a + (m && +m[2] > 0 ? 1 : 0); x < b && out.length < 15; x++) out.push(`${String(x).padStart(2, '0')}:00`);
  return out.length ? out : ['10:00', '12:00', '14:00', '16:00', '18:00'];
}

// Форма заявки: собирает услугу, заказ, день и время в готовое сообщение и открывает мессенджер
const BOOK = {
  lead: 'Выберите услугу, день и время. Откроется чат с готовым сообщением, останется нажать «Отправить».',
  svc: 'Услуга',
  perks: ['Без звонков и регистрации', 'Подтвердим время в ответном сообщении', 'Перенести или отменить можно в том же чате'],
};
// Выбор услуги в два шага: сначала раздел, потом услуга. Вид зависит от ниши (B.pick):
// tiles — плитки с номером, pills — овальные кнопки, rows — строки как в прайсе
function svcPicker(groups, B) {
  const style = ['tiles', 'pills', 'rows'].includes(B.pick) ? B.pick : 'tiles';
  const multi = groups.length > 1;
  const from = (g) => {
    const n = g.items.map((it) => priceNum(it.price)).filter((x) => x > 0);
    return n.length ? `от ${fmtPrice(String(Math.min(...n)))}` : '';
  };
  const cats = multi
    ? `<div class="sp-step sp-cats" data-sp-cats>${groups
        .map((g, i) => {
          const meta = [`${g.items.length} ${plural(g.items.length, 'услуга', 'услуги', 'услуг')}`, from(g)].filter(Boolean).join(' · ');
          return `<button type="button" class="sp-cat" data-spc="${i}" style="--i:${i}"><em>${String(i + 1).padStart(2, '0')}</em><b>${esc(g.cat || 'Другое')}</b><small>${esc(meta)}</small><i class="sp-go" aria-hidden="true">${ICONS.arrow}</i></button>`;
        })
        .join('')}<button type="button" class="sp-cat sp-any" data-sp-any><em>?</em><b>Не знаю, что выбрать</b><small>Мастер подскажет в чате</small></button></div>`
    : '';
  const long = groups.some((g) => g.items.length > 10);
  const lists = groups
    .map((g, i) => `<div class="sp-list" data-g="${i}"${multi ? ' hidden' : ''}>${g.items
      .map((it) => `<button type="button" class="sp-it" data-svc="${esc(it.name)}" data-p="${esc(it.price ? fmtPrice(it.price) : '')}"><span class="sp-n">${esc(it.name)}</span><span class="price">${esc(it.price ? fmtPrice(it.price) : '')}</span>${it.desc ? `<span class="sp-d">${esc(it.desc)}</span>` : ''}</button>`)
      .join('')}</div>`)
    .join('');
  const top = multi ? `<div class="sp-top"><button type="button" class="sp-back" data-sp-back aria-label="Все разделы">${ICONS.arrow}</button><b data-sp-h></b></div>` : '';
  const q = long ? `<input class="sp-q" type="search" placeholder="Найти услугу" aria-label="Найти услугу">` : '';
  return `<div class="bf-f sp sp-${style}" data-sp><span class="bf-l">${esc(multi ? (B.svcCat || 'Раздел и услуга') : B.svc)}</span><input type="hidden" name="svc">
${cats}<div class="sp-step sp-items" data-sp-items${multi ? ' hidden' : ''}>${top}${q}${lists}${multi ? '' : `<button type="button" class="sp-any-l" data-sp-any>Не знаю, подскажите</button>`}</div>
<div class="sp-done" data-sp-done hidden><i aria-hidden="true">${ICONS.check}</i><span class="sp-dn"><small>${esc(B.svc)}</small><b data-sp-name></b></span><span class="price" data-sp-price></span><button type="button" class="sp-re" data-sp-reset>Изменить</button></div></div>`;
}

const SILHOUETTE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="11" fill="currentColor"/><path d="M9 64c1.6-14 10.6-21.5 23-21.5S53.4 50 55 64z" fill="currentColor"/></svg>';
const ANYONE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="23" cy="27" r="8" fill="currentColor" opacity=".55"/><path d="M6 60c1-10 7.5-16 17-16s16 6 17 16z" fill="currentColor" opacity=".55"/><circle cx="41" cy="24" r="9.5" fill="currentColor"/><path d="M21 64c1.4-12.5 9-19.5 20-19.5S59.6 51.5 61 64z" fill="currentColor"/></svg>';
// Мастера из онлайн-записи. Нет данных: карточки-заглушки с подписью «нет фото»
function staffPicker(c, B) {
  const real = (c.staff || []).filter((x) => x && x.name);
  if (!real.length && !B.staff) return '';
  const role = B.staff || 'Мастер';
  const list = real.length ? real : [1, 2, 3].map((n) => ({ name: `${role} ${n}`, role: 'имя из записи', photo: '', stub: true }));
  // отзыв показываем, только если в нём названо имя этого мастера
  const said = siteQuotes(c);
  const about = (m) => { const q = m.stub ? null : said.find((x) => x.master === m.name); return q ? ` data-q="${esc(q.text)}" data-qa="${esc([q.author, 'отзыв на ' + (c.sourceLabel || 'картах')].filter(Boolean).join(', '))}"` : ''; };
  const cards = list
    .map((m, i) => `<button type="button" class="ms-c${m.stub ? ' stub' : ''}" data-ms="${esc(m.stub ? '' : m.name)}"${about(m)} style="--i:${i + 1}"><span class="ms-ph">${SILHOUETTE}${m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : '<span class="ms-nf">нет фото</span>'}</span><b>${esc(m.name)}</b>${m.role ? `<small>${esc(m.role)}</small>` : ''}</button>`)
    .join('');
  const note = real.length ? '' : `<p class="ms-note">Заглушки: имена и фото ${esc(B.staffOf || 'мастеров')} подставятся из онлайн-записи.</p>`;
  return `<div class="bf-f ms ms-${B.pick === 'pills' ? 'round' : 'sq'}" data-msbox><span class="bf-l">${esc(role)}</span><input type="hidden" name="master"><div class="ms-row"><button type="button" class="ms-c on" data-ms=""><span class="ms-ph any">${ANYONE}</span><b>Любой</b><small>кто свободен</small></button>${cards}</div>${cards.includes(' data-q=') ? '<p class="ms-q" aria-live="polite" hidden></p>' : ''}${note}</div>`;
}

function secBooking(X) {
  const { c, t } = X;
  const ms = messengers(c.socials).filter((m) => m.id !== 'ig');
  const tel = X.tel;
  if (!ms.length && !tel) return '';
  const B = { ...BOOK, ...(t.book || {}) };
  const groups = groupServices(c.services);
  const svcField = !t.cart && groups.length ? svcPicker(groups, B) : '';
  const staffField = !t.cart ? staffPicker(c, B) : '';
  const order = t.cart ? `<div class="bf-order" data-order hidden><span class="bf-l">${esc(t.cartName || 'Ваш заказ')}</span><ul></ul><div class="bf-total"><span>${esc(t.cartTotal || 'Итого')}</span><span class="price" data-total></span></div></div>` : '';
  const ex = B.extra;
  const extra = !ex ? '' : ex.options
    ? `<label class="bf-f"><span class="bf-l">${esc(ex.label)}</span><select name="extra">${ex.options.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>`
    : `<label class="bf-f"><span class="bf-l">${esc(ex.label)}</span><input name="extra" placeholder="${esc(ex.ph || '')}"></label>`;
  const timeChips = slots(c).map((s) => `<button type="button" class="chip" data-time>${s}</button>`).join('');
  const send = ms
    .filter((m) => ['wa', 'tg', 'max', 'vk'].includes(m.id))
    .slice(0, 2)
    .map((m, i) => `<button type="${i ? 'button' : 'submit'}" class="btn ${i ? 'ghost' : 'primary'}" data-send="${m.id}" data-to="${esc(m.href.split('?')[0])}">${m.icon}Отправить в ${m.name === 'ВКонтакте' ? 'ВК' : m.name}</button>`)
    .join('');
  const call = tel ? `<a class="btn ${send ? 'ghost' : 'primary'}" href="${tel}">${ICONS.phone}Позвонить</a>` : '';
  const perks = B.perks.map((p, i) => `<li data-r style="--i:${i + 2}">${ICONS.check}<span>${esc(p)}</span></li>`).join('');
  return `<section id="booking" class="sec sec-booking"><div class="aur" aria-hidden="true"><i></i><i></i></div><div class="wrap bk-wrap">
<div class="bk-side">${head(X, 'booking')}<p class="bk-lead" data-r style="--i:1">${esc(B.lead)}</p><ul class="bk-perks">${perks}</ul>${c.phone ? `<div class="bk-call" data-r style="--i:5"><span>Или позвоните</span><a class="tn" href="${tel}">${esc(c.phone)}</a></div>` : ''}</div>
<form class="bf glass gb" data-bf data-r style="--i:2" data-text="${esc(X.bookText)}" data-svc="${esc(B.svc)}" data-master="${esc(B.staff || 'Мастер')}"${ex ? ` data-extra="${esc(ex.label)}"` : ''}${t.cartMsg ? ` data-cart="${esc(t.cartMsg)}" data-total="${esc(t.cartTotal)}"` : ''} novalidate>
<h3>${ICONS.cal}${esc(B.form || c.cta)}</h3>
${order}${svcField}${staffField}${extra}
<div class="bf-f"><span class="bf-l">День</span><div class="bf-chips" data-days></div></div>
<div class="bf-f"><span class="bf-l">${esc(B.timeLabel || 'Время')}</span><div class="bf-chips">${timeChips}</div></div>
<div class="bf-2"><label class="bf-f"><span class="bf-l">Имя</span><input name="name" autocomplete="name" maxlength="60" placeholder="Как к вам обращаться"></label><label class="bf-f"><span class="bf-l">Телефон</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" placeholder="+7 (___) ___-__-__" aria-describedby="bf-tel"><span class="bf-e" id="bf-tel" data-tel-err role="alert" hidden>Номер неполный, проверьте цифры</span></label></div>
<div class="bf-send">${send || call}${send ? call : ''}</div>
<p class="bf-note">Сообщение уйдёт напрямую в «${esc(c.name)}». Сайт ничего не хранит.</p>
<div class="bf-ok" role="status"><i>${ICONS.check}</i><b>Заявка готова</b><p></p><button class="btn ghost sm" type="button" data-again>Изменить заявку</button></div>
</form></div></section>`;
}

const SECTION_FN = { services: secServices, gallery: secGallery, about: secAbout, features: secFeatures, steps: secSteps, rating: secRating, contacts: secContacts, marquee: secMarquee, booking: secBooking };

const siteCss = (T, t, look, calm) => `${calm ? calmCss(BASE(T)) + calmCss(SHARED) + calmStyles(T) + `:root{--phf:${look.photo || 'none'}}` + look.css(T) + LAYOUT_CSS : BASE(T) + t.css(T)}
/* Адаптивная типографика, включая длинные кириллические названия. */
h1,h2,h3,.w,.w>span,.svc-n,.svc-d,.acc-t,.st-row>*,.bf label,.bk-pc-t,.menu-t,.pc-b,.ft p{min-width:0;overflow-wrap:anywhere}
.w,.w>span{max-width:100%}
h1 .w{padding-block:.12em .17em;margin-block:-.12em -.17em}
.bb-in,.bb-row,.nl-grid>*,.bt-grid>*,.cf-grid>*,.bk-in,.fi-grid>*,.yg-in,.au-grid>*,.gn-grid>*,.wrap>*,.hd-in>*{min-width:0}
.btn{max-width:100%;white-space:normal;text-align:center;line-height:1.2}
.svc-row .price,.pc-f .price,.plan .price{white-space:normal;overflow-wrap:anywhere;min-width:0}
.svc-row .price{max-width:43%;flex-shrink:0;text-align:right}
.st-row .price{max-width:none}
.fchip{max-width:90%}.fchip small{white-space:normal;overflow-wrap:anywhere}
.ft .brand{white-space:normal;overflow-wrap:anywhere}
@media(max-width:760px){
  .bb-title{font-size:clamp(44px,14vw,84px);line-height:.96}
  .bb-in{width:calc(100% - 2*var(--g))}
  .bb-hero{padding-top:clamp(190px,32svh,310px)}
  .bb-act,.bb-tag,.bb-row,.bk-call,.bf-send,.bf-send .btn,.pc-f>*{min-width:0}
  .hero .btn,.bf .btn,.mbar .btn{padding-inline:16px}
  .svc-row{gap:8px}.svc-row .price{font-size:clamp(16px,5.1vw,22px)}
  .st-row .price{max-width:none}
  .menu-top,.pc-f{flex-wrap:wrap}
  .bf select,.bf input,.bf .field{min-width:0;max-width:100%}
  .ft-in{flex-wrap:wrap}
}
@media(prefers-reduced-motion:reduce){
  html.still .bb-title .w>span,html.js *{animation:none!important;transition:none!important}
  html.js .intro .fade,html.js .intro .w>span,html.js .split .w>span,html.js [data-r],html.js .reveal-img{opacity:1!important;transform:none!important;translate:none!important;clip-path:none!important}
}
`;

// ───────── сборка ─────────
const UNIVERSAL = new Set(['generic', 'relief', 'showroom']);
export function renderSite(input) {
  const c = normalizeConfig(input);
  c.logo = cleanLogoConfig(c.logo);
  const p = renderParts(c);
  // «Три вида» есть только на демо: пропала плашка «Демо-версия», значит, сайт уже готовый
  const list = c.meta.ribbon && c.meta.styles ? styleVariants(c) : [];
  if (list.length < 2) return pageHtml(c, p);
  const parts = [p, ...list.slice(1).map((v) => renderParts({ ...c, theme: v.theme }))];
  return pageHtml(c, p, {
    bar: barHtml(list.map((v, i) => ({ name: v.name, bg: parts[i].T.pal.bg, accent: parts[i].T.pal.accent }))),
    data: styleData(parts.slice(1).map((x) => ({ c: `t-${x.T.tpl.id}`, css: x.css, body: x.bodyClass, week: x.week, html: x.inner, font: fontsHref(x.T.font) }))),
  });
}

// Всё, что зависит от оформления: стили, классы и разметка внутри <body>
function renderParts(c) {
  const T = resolveTheme(c.theme, c.kind);
  const calm = T.mood === 'calm';
  const t0 = TPL[T.tpl.id] || TPL.generic;
  // спокойный стиль: свой первый экран, прайс и галерея ниши (looks.js), без лент-акцентов
  const look = calm ? LOOKS[T.tpl.id] || LOOKS.generic : null;
  const t = calm ? { ...t0, services: T.calm.services, gallery: T.calm.gallery, bands: [], mark: '', over: !!look.over, ...(look.t || {}) } : t0;
  // «Шоурум», «Рельеф» и плакат годятся любой нише: названия блоков и меню тогда берём из неё («Меню», а не «Направления»)
  if (calm && T.tpl.id !== c.kind && c.kind !== 'generic' && UNIVERSAL.has(T.tpl.id)) Object.assign(t, { titles: TPL[c.kind]?.titles, nav: TPL[c.kind]?.nav });
  const heroSrc = safeUrl(c.theme.heroImage) ? c.theme.heroImage : c.photos[0] || '';
  const tel = telHref(c.phone);
  const ms = messengers(c.socials);
  const ASK = { cafe: 'хочу забронировать стол', bakery: 'хочу сделать заказ', fitness: 'хочу прийти на пробную тренировку', auto: 'хочу записаться на ремонт', yoga: 'хочу записаться на занятие' };
  const bookText = 'Здравствуйте, ' + (ASK[c.kind] || (HOME_NICHE[c.kind] || WORK_NICHE[c.kind] || PLACE_NICHE[c.kind])?.ask || 'хочу записаться');
  const artColors = { accent: T.pal.accent, deep: T.pal.deep, surface: T.pal.surface, ink: T.pal.ink, soft: T.pal.soft, bg: T.pal.bg, muted: T.pal.muted };
  const order = sectionOrder(c).filter((k) => c.sections[k] !== false && (k !== 'booking' || tel || ms.some(m => m.id !== 'ig')) && (k !== 'services' || c.services.length));
  const idx = {};
  order.filter((k) => k !== 'marquee').forEach((k, i) => (idx[k] = i + 1));
  const X = {
    c, T, t, look, heroSrc, tel, bookText, idx, icons: ICONS,
    act: (it) => act(X, it),
    title: (k) => c.titles?.[k] || t.titles?.[k] || TITLES[k],
    art: (variant = 0) => art(c.kind, artColors, variant),
    aboutSrc: (c.photos || []).find((u) => u !== heroSrc) || '',
    // плитка-заглушка для товара без фото: крупная буква на тоне палитры
    tile: (name, i) => `<span class="tile t${i % 3}" aria-hidden="true">${glyphFor(name)}</span>`,
    obj: (cls = 'obj') => objectSvg(c.kind, artColors, { cls }),
  };

  const secHtml = (k) => (calm && CALM_SEC[k] && k !== 'rating' ? CALM_SEC[k](X) : SECTION_FN[k]?.(X) || '');
  let body = order.map((k) => { const h = secHtml(k); return t.bands?.includes(k) ? h.replace('class="sec ', 'class="sec band ') : h; }).join('\n');
  if (calm) {
    // контрастные блоки: вторая палитра ниши
    for (const k of T.calm.flip) body = body.replace(`<section id="${k}" class="sec `, `<section id="${k}" class="sec flip `);
    body = calmHtml(body);
  }
  const allKeys = order.filter((k) => NAV[k]);
  const navKeys = allKeys.slice(0, 4);
  const hero = calm ? look.hero(X) : t.hero(X);
  const over = !!(t.over && (heroSrc || calm));
  const hasForm = order.includes('booking') && (ms.length || tel);

  const ribbon = c.meta.ribbon
    ? `<div class="ribbon"><div class="wrap"><span>Демо-версия сайта для «${esc(c.name)}». Цены и часы примерные.${c.meta.author ? ` Подготовил ${esc(c.meta.author)}${c.meta.authorContact ? ', ' + esc(c.meta.authorContact) : ''}.` : ''}</span><button type="button" aria-label="Скрыть плашку">Скрыть</button></div></div>`
    : '';
  const navLink = (k) => `<a href="#${k}">${esc(c.titles?.[k] && k !== 'services' ? c.titles[k] : t.nav?.[k] || NAV[k])}</a>`;
  const links = navKeys.map(navLink).join('');
  const header = `<header class="hd"><div class="wrap hd-in">${brandHtml(c, T.pal.bg, over)}<nav class="nav" aria-label="Разделы">${links}</nav><a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}</a><button class="menu-btn" type="button"${look?.full ? ' data-full' : ' aria-expanded="false"'}>Меню</button></div></header>`;

  const book = `<dialog class="book" id="book" data-text="${esc(bookText)}"><div class="bk-in"><button class="bk-x" type="button" aria-label="Закрыть">${ICONS.close}</button><h3>${esc(c.cta)}</h3><p class="bk-svc"></p><div class="bk-list">${ms
    .filter((m) => m.id !== 'ig')
    .map((m) => `<a href="${esc(m.href)}"${m.id === 'wa' ? ` data-wa="${esc(m.href.split('?')[0])}"` : ''} target="_blank" rel="noopener">${m.icon}${m.name}<span>${m.id === 'wa' ? 'ответим в чате' : 'написать'}</span></a>`)
    .join('')}${tel ? `<a href="${tel}">${ICONS.phone}Позвонить<span class="tn">${esc(c.phone)}</span></a>` : ''}</div><p class="bk-note">${ms.length ? 'Напишите, какое время удобно, и мы подтвердим запись.' : 'Позвоните, и мы подберём удобное время.'}</p></div></dialog>`;

  const mbar = tel || ms.length ? `<div class="mbar">${tel ? `<a class="btn ghost" href="${tel}" aria-label="Позвонить">${ICONS.phone}</a>` : ''}<a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}</a></div>` : '';
  const fab = t.cart && hasForm ? `<button class="cart-fab" type="button" hidden aria-label="Перейти к заказу">${ICONS.bag}<b>0</b><span data-cart-s></span></button>` : '';
  const year = new Date().getFullYear();
  const footer = `<footer class="ft"><div class="wrap ft-in"><div><span class="brand">${esc(c.name)}</span><p>${esc([c.city, c.address].filter(Boolean).join(', '))}</p>${c.phone ? `<p><a href="${tel}">${esc(c.phone)}</a></p>` : ''}</div><div style="text-align:right;align-self:flex-end"><p>© ${year} ${esc(c.name)}</p>${c.meta.author ? `<p>Сайт: ${esc(c.meta.author)}${c.meta.authorContact ? ', ' + esc(c.meta.authorContact) : ''}</p>` : ''}</div></div><div class="wrap"><p class="ft-legal">Сайт не собирает и не хранит персональные данные: форма заявки открывает ваш мессенджер с готовым текстом, сообщение уходит напрямую в «${esc(c.name)}». Цены на сайте не являются публичной офертой, точную стоимость уточните ${PLACE_NICHE[c.kind] ? 'перед заказом' : 'у мастера'}.${PLACE_NICHE[c.kind]?.legal ? ' ' + esc(PLACE_NICHE[c.kind].legal) : ''}</p></div></footer>`;

  return {
    T, look, heroSrc,
    bodyClass: `${T.dark ? 'dark' : 'light'}${mbar ? ' has-mbar' : ''}`,
    week: JSON.stringify(weekHours(c.hours)),
    css: siteCss(T, t, look, calm) + (c.logo ? '\n' + LOGO_CSS : ''),
    inner: `<div class="prog" aria-hidden="true"></div>${T.dark ? '<div class="cglow" aria-hidden="true"></div>' : ''}
<div class="top${over ? ' over' : ''}">${ribbon}${header}</div>
<main>
${hero}
${body}
</main>
${footer}
${mbar}
${fab}
${book}
${look?.full ? fullMenu(X, `<a href="#top">Главная</a>${allKeys.map(navLink).join('')}`) : ''}`,
  };
}

function pageHtml(c, p, styles = null) {
  const { T, heroSrc, look } = p;
  const desc = [c.tagline, c.sub].filter(Boolean).join('. ').slice(0, 200);
  const still = c._preview ? ' still pv' : '';
  // скрипт яркого стиля остаётся прежним; если на демо есть и спокойные виды, нужны обе части
  const script = SCRIPT + (look || styles ? '\n' + LOOK_SCRIPT : '');
  return `<!doctype html>
<html lang="ru" class="t-${T.tpl.id}${still}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(c.name)}${c.city ? ', ' + esc(c.city) : ''}: ${esc(c.tagline)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${T.pal.bg}">
<meta property="og:title" content="${esc(c.name)}">
<meta property="og:description" content="${esc(desc)}">
${heroSrc ? `<meta property="og:image" content="${safeUrl(heroSrc)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fontsHref(T.font)}">
<script>document.documentElement.classList.add('js');if(/[?&]still/.test(location.search))document.documentElement.classList.add('still');if(/[?&]clean/.test(location.search))document.documentElement.classList.add('clean')</script>
<style${styles ? ' id="site-css"' : ''}>${p.css}</style>${styles ? `<style>${BAR_CSS}</style>` : ''}
</head>
<body class="${p.bodyClass}" data-week='${esc(p.week)}' id="top">
${styles ? `${styles.bar}<div id="site">${p.inner}</div>${styles.data}` : p.inner}
<script>${styles ? `function runSite(){${script}}\n${STYLE_SCRIPT}` : script}</script>
</body>
</html>`;
}


export const SECTION_LIST = SECTIONS;
