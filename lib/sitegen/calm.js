// Спокойный стиль сайта (theme.mood = 'calm', по умолчанию).
// Почти чёрный, тёплый белый и один приглушённый акцент. Без градиентов, свечений, теней, стекла, 3D и эмодзи.
// Блоки разного размера, как в газете, а не три одинаковые карточки. Иконок нет: вместо них цифры и подписи.
// Общие блоки (прайс, форма, контакты) берутся из render.js, здесь только первый экран, «Почему мы» и стили.
import { esc, num, img, words, stars, reviewsWord, plural } from './html.js';
import { fmtPrice } from './defaults.js';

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
    .replace(/\sdata-tilt(="[^"]*")?/g, '')
    .replace(/<div class="aur"[^>]*>(?:<i><\/i>)*<\/div>/g, '')
    .replace(/class="([^"]*)"/g, (m, cls) => {
      const out = cls.split(/\s+/).filter((k) => k && !['glass', 'gb', 'sheen', 'spot'].includes(k));
      return `class="${out.join(' ')}"`;
    });
}

const shortHours = (t = '') => String(t).replace(/(\d{2}):00/g, '$1');
const priceNum = (p) => {
  const m = String(p ?? '').replace(/[\s\u00a0\u202f]/g, '').match(/\d+/);
  return m ? Number(m[0]) : 0;
};
// Самая доступная позиция основной категории (а не допуслуга за 50 ₽)
function cheapest(services = []) {
  const prices = services.map((s) => ({ s, n: priceNum(s.price) })).filter((x) => x.n > 0);
  if (!prices.length) return null;
  const main = prices.filter((x) => x.s.cat === prices[0].s.cat);
  return [...(main.length ? main : prices)].sort((a, b) => a.n - b.n)[0].s;
}

// Короткие факты о заведении: только то, что есть в данных (рейтинг, цена, часы, адрес)
function facts(X) {
  const { c } = X;
  const out = [];
  const ch = cheapest(c.services);
  if (ch) out.push({ k: ch.name, v: fmtPrice(ch.price).replace(/^от\s*/i, 'от '), href: '#services' });
  const h0 = c.hours?.[0];
  if (h0) out.push({ k: h0.d || 'Часы работы', v: shortHours(h0.t), open: true });
  if (c.rating) out.push({ k: c.reviews ? `${c.reviews} ${reviewsWord(c.reviews)} на ${c.sourceLabel || 'картах'}` : `Оценка на ${c.sourceLabel || 'картах'}`, v: num(c.rating), href: '#rating' });
  return out;
}
const factList = (list, cls = 'cf') =>
  list.length
    ? `<dl class="${cls}">${list
        .map((f) => `<div class="cf-i"><dt>${esc(f.k)}${f.open ? ' <span class="open" data-open></span>' : ''}</dt><dd class="tn">${esc(f.v)}</dd></div>`)
        .join('')}</dl>`
    : '';

function actions(X, { prices = true } = {}) {
  const { c, tel } = X;
  const cta = `<a class="btn primary" href="${tel || '#contacts'}" data-book="">${esc(c.cta)}</a>`;
  const second = tel
    ? `<a class="btn ghost" href="${tel}"><span class="tn">${esc(c.phone)}</span></a>`
    : prices && c.sections.services && c.services.length ? `<a class="btn ghost" href="#services">Цены</a>` : '';
  return `<div class="ch-act fade" style="--d:.5s">${cta}${second}</div>`;
}
const meta = (X) => {
  const { c } = X;
  const bits = [c.kindLabel, c.city].filter(Boolean);
  return bits.length ? `<p class="ch-meta fade" style="--d:.1s">${bits.map((b) => `<span>${esc(b)}</span>`).join('')}</p>` : '';
};
const photo = (X, cls, alt = '') => (X.heroSrc ? `<figure class="ph ${cls}">${img(X.heroSrc, alt || X.c.name, { eager: true })}</figure>` : '');

// ── первый экран: три композиции ──
// sign: вывеска (тёмные ниши: барбер, фитнес, авто) — огромное название, под ним фото и колонка с фактами
// label: этикетка (маникюр, салон, йога) — узкая колонка с текстом и высокий портрет
// menu: меню (кафе, пекарня, услуги) — название на всю ширину, справа «сегодня в прайсе», ниже фото полосой
const HERO = {
  sign(X) {
    const { c } = X;
    const f = facts(X);
    return `<section class="hero intro ch ch-sign${X.heroSrc ? '' : ' no-img'}"><div class="wrap">
${meta(X)}
<h1 class="ch-name">${words(c.name)}</h1>
<div class="ch-grid">
${X.heroSrc ? photo(X, 'ch-ph') : ''}
<div class="ch-side fade" style="--d:.35s"><p class="ch-tag">${esc(c.tagline)}</p>${c.sub ? `<p class="ch-sub">${esc(c.sub)}</p>` : ''}${actions(X)}${factList(f)}</div>
</div></div></section>`;
  },
  label(X) {
    const { c } = X;
    const f = facts(X);
    const pic = X.heroSrc ? photo(X, 'ch-ph') : `<div class="ch-ph ch-obj">${X.obj('obj')}</div>`;
    return `<section class="hero intro ch ch-label"><div class="wrap ch-grid">
<div class="ch-text">${meta(X)}<h1 class="ch-name">${words(c.name)}</h1><p class="ch-tag fade" style="--d:.3s">${esc(c.tagline)}</p>${c.sub ? `<p class="ch-sub fade" style="--d:.4s">${esc(c.sub)}</p>` : ''}${actions(X)}</div>
<div class="ch-pic fade" style="--d:.2s">${pic}${c.address ? `<p class="ch-cap">${esc([c.address, c.city].filter(Boolean).join(', '))}</p>` : ''}</div>
</div>${f.length ? `<div class="wrap">${factList(f, 'cf cf-row')}</div>` : ''}</section>`;
  },
  menu(X) {
    const { c } = X;
    const list = (c.services || []).filter((s) => s.name && /\d/.test(String(s.price || ''))).slice(0, 5);
    const h0 = c.hours?.[0];
    const board = list.length
      ? `<div class="ch-board fade" style="--d:.35s"><p class="ch-bh"><span>${esc(X.t.kick?.services || 'Сегодня')}</span>${h0 ? `<span class="tn">${esc(shortHours(h0.t))}</span>` : ''}</p><ul>${list
          .map((s) => `<li><span>${esc(s.name)}</span><i class="leader" aria-hidden="true"></i><b class="tn">${esc(s.price ? fmtPrice(s.price) : '')}</b></li>`)
          .join('')}</ul>${c.services.length > list.length ? `<a class="link" href="#services">Всё меню и цены, ${c.services.length} ${plural(c.services.length, 'позиция', 'позиции', 'позиций')}</a>` : ''}</div>`
      : factList(facts(X));
    return `<section class="hero intro ch ch-menu"><div class="wrap">
${meta(X)}
<h1 class="ch-name">${words(c.name)}</h1>
<div class="ch-grid"><div class="ch-text fade" style="--d:.25s"><p class="ch-tag">${esc(c.tagline)}</p>${c.sub ? `<p class="ch-sub">${esc(c.sub)}</p>` : ''}${actions(X)}${c.rating ? `<p class="ch-rate"><a href="#rating">${stars(c.rating, 15)}<b class="tn">${num(c.rating)}</b>${c.reviews ? ` ${c.reviews} ${reviewsWord(c.reviews)}` : ''}</a></p>` : ''}</div>${board}</div>
</div>${X.heroSrc ? `<div class="wrap">${photo(X, 'ch-band')}</div>` : ''}</section>`;
  },
};
export function calmHero(X) {
  return (HERO[X.T.calm?.hero] || HERO.menu)(X);
}

// ── «Почему мы»: главный довод крупно слева, остальные строками справа ──
export function calmFeatures(X, head) {
  const { c } = X;
  let f = (c.features || []).filter((x) => x && x.t);
  if (c.rating) f = f.filter((x) => !/^рейтинг\s*\d/i.test(x.t) && !/^\d[.,]\d$/.test(String(x.t).trim()) && !/оценк|отзыв/i.test(x.d || ''));
  if (!f.length) return '';
  const [main, ...rest] = f;
  const extra = [];
  if (c.amenities?.length) extra.push(`<li class="cw-tags" data-r><span class="cw-k">Удобства</span><p>${c.amenities.slice(0, 6).map(esc).join(', ')}</p></li>`);
  return `<section id="features" class="sec sec-features"><div class="wrap">${head}<div class="cw">
<div class="cw-main" data-r><p class="cw-big">${esc(main.t)}</p>${main.d ? `<p class="cw-d">${esc(main.d)}</p>` : ''}</div>
<ol class="cw-list">${rest.map((x, i) => `<li data-r style="--i:${i + 1}"><span class="cw-n">${esc(x.t)}</span>${x.d ? `<p>${esc(x.d)}</p>` : ''}</li>`).join('')}${extra.join('')}</ol>
</div></div></section>`;
}

// ── стили спокойного стиля: идут после очищенных общих стилей ──
export function calmStyles(T) {
  const dark = T.dark;
  return `
/* спокойный стиль: без шума, свечения, прогресс-бара и плавающих плашек */
body::after,.prog,.cglow,.aur,.fchip,.kick i,.btn.primary::after,.bb-beam{display:none!important}
html{scroll-behavior:auto}
body{font-size:17px;line-height:1.6}
.kick{font:500 14px/1.2 var(--fb);letter-spacing:0;color:var(--muted);margin-bottom:14px}
.kick em{opacity:1;color:var(--at);margin-right:2px}
.h2{font-size:calc(clamp(34px,4.2vw,58px)*var(--fs))}
.sec{padding:clamp(72px,9vw,128px) 0}
.sec+.sec{border-top:1px solid var(--line);padding-top:clamp(72px,9vw,128px)}
.sec-head>p{font-size:16px}
.btn{transition:background-color .2s,color .2s,border-color .2s;min-height:52px;padding:0 26px}
.btn:active{transform:none}
.btn.primary{background:var(--accent);color:var(--on);border-color:var(--accent)}
.btn.primary:hover{background:var(--deep);border-color:var(--deep);color:#fff;transform:none}
.btn.ghost:hover{transform:none}
.btn svg{display:none}
.bf-send .btn svg,.msg a svg,.bk-list a svg{display:inline-block}
.hd{background:var(--bg);border-bottom:1px solid var(--line)}
.top.over .hd,.top.over .hd.fixed{background:var(--bg);color:var(--ink)}
.nav a::after{display:none}
.nav a:hover{opacity:1;text-decoration:underline;text-underline-offset:6px}
.ph{background:var(--soft)}
.stars{filter:none}
.open.is-open::before{animation:none}
.link:hover{gap:8px}

/* первый экран */
.ch{padding:clamp(40px,6vw,88px) 0 clamp(56px,7vw,104px);border-bottom:1px solid var(--line)}
.ch-meta{display:flex;flex-wrap:wrap;gap:6px 24px;font-size:15px;color:var(--muted);margin-bottom:clamp(18px,2.4vw,32px)}
.ch-name{font-size:calc(clamp(56px,10vw,168px)*var(--fs));line-height:.95;letter-spacing:var(--dls);max-width:16ch}
.ch-tag{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(24px,2.4vw,34px)*var(--fs));line-height:1.2;text-wrap:balance;max-width:22ch}
.ch-sub{margin-top:16px;color:var(--muted);max-width:34em}
.ch-act{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}
.ch-ph{position:relative;margin:0;border-radius:var(--r);overflow:hidden}
.cf{margin-top:36px;border-top:1px solid var(--ink)}
.cf-i{display:flex;justify-content:space-between;align-items:baseline;gap:20px;padding:14px 0;border-bottom:1px solid var(--line)}
.cf dt{color:var(--muted);font-size:15px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}
.cf dt .open{font-size:13px}
.cf dd{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(26px*var(--fs));white-space:nowrap;color:var(--ink)}
.cf-i:first-child dd{color:var(--at)}
/* вывеска */
.ch-sign .ch-name{max-width:none}
.ch-sign .ch-grid{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:clamp(28px,4vw,64px);margin-top:clamp(28px,4vw,56px);align-items:start}
.ch-sign .ch-ph{aspect-ratio:4/3}
.ch-sign.no-img .ch-grid{grid-template-columns:minmax(0,1fr)}
.ch-sign.no-img .ch-side{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);column-gap:clamp(28px,5vw,88px)}
.ch-sign.no-img .cf{grid-column:2;grid-row:1/span 4;margin-top:0}
.ch-sign.no-img .ch-tag{font-size:calc(clamp(28px,3vw,44px)*var(--fs))}
/* этикетка */
.ch-label .ch-grid{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:clamp(32px,6vw,104px);align-items:end}
.ch-label .ch-name{font-size:calc(clamp(52px,8vw,128px)*var(--fs));margin-bottom:clamp(24px,3vw,40px)}
.ch-label .ch-ph{aspect-ratio:4/5}
.ch-obj{display:grid;place-items:center;background:var(--surface);border:1px solid var(--line)}
.ch-obj .obj{width:62%;height:auto}
.ch-cap{margin-top:12px;font-size:14px;color:var(--muted)}
.cf-row{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr);margin-top:clamp(40px,5vw,72px)}
.cf-row .cf-i{flex-direction:column-reverse;align-items:flex-start;gap:4px;padding:20px 24px 0 0;border-bottom:0}
.cf-row .cf-i+.cf-i{padding-left:24px;border-left:1px solid var(--line)}
.cf-row dd{font-size:calc(clamp(30px,3vw,44px)*var(--fs))}
/* меню */
.ch-menu .ch-name{max-width:none}
.ch-menu .ch-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(32px,6vw,104px);margin-top:clamp(28px,4vw,56px);align-items:start}
.ch-rate{margin-top:24px;font-size:15px;color:var(--muted)}
.ch-rate a{display:inline-flex;gap:8px;align-items:center}
.ch-rate b{color:var(--ink)}
.ch-board{border-top:1px solid var(--ink);padding-top:14px}
.ch-bh{display:flex;justify-content:space-between;font-size:14px;color:var(--muted);margin-bottom:6px}
.ch-board li{display:flex;align-items:baseline;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}
.ch-board li span{font-family:var(--fd);font-weight:var(--dw);font-size:calc(20px*var(--fs))}
.ch-board li b{font-weight:500;white-space:nowrap}
.ch-board .link{margin-top:18px}
.ch-band{margin:clamp(40px,5vw,72px) 0 0;aspect-ratio:21/9;border-radius:var(--r);overflow:hidden;position:relative}

/* «Почему мы»: крупный довод и строки разной высоты */
.cw{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,6vw,104px);align-items:start}
.cw-big{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(64px,9vw,140px)*var(--fs));line-height:.92;color:var(--at);text-wrap:balance}
.cw-d{margin-top:20px;font-size:clamp(18px,1.6vw,21px);max-width:24em}
.cw-list{border-top:1px solid var(--ink)}
.cw-list li{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:24px;padding:22px 0;border-bottom:1px solid var(--line);align-items:baseline}
.cw-n{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(24px,2.4vw,34px)*var(--fs));line-height:1.1}
.cw-list p{color:var(--muted)}
.cw-k{color:var(--muted);font-size:15px}

/* прайс */
.svc-row::before{display:none}
.svc-row:hover .svc-n{color:var(--at)}
.svc-cat{border-bottom:1px solid var(--ink)}
.tab{border-radius:var(--rb)}
.tab[aria-selected=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.svc-acc details{border-top:1px solid var(--line)}
.svc-acc details:last-child{border-bottom:1px solid var(--line)}
.svc-acc summary{display:flex;align-items:center;gap:16px;padding:26px 0;cursor:pointer;list-style:none}
.svc-acc summary::-webkit-details-marker{display:none}
.acc-t{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(28px,3vw,44px)*var(--fs));line-height:1}
details[open] .acc-t{color:var(--at)}
.acc-n{color:var(--muted);font-size:15px;align-self:flex-start}
.acc-i{margin-left:auto;width:40px;height:40px;position:relative;flex:none;border:1px solid var(--line);border-radius:50%}
.acc-i::before,.acc-i::after{content:"";position:absolute;left:12px;right:12px;top:19px;height:1.5px;background:currentColor;transition:transform .3s}
.acc-i::after{transform:rotate(90deg)}
details[open] .acc-i::after{transform:none}
.svc-acc ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(40px,6vw,96px);padding:0 0 32px}
.menu-card{max-width:1080px}
.menu-grp+.menu-grp{margin-top:64px}
.menu-cat{font-size:calc(30px*var(--fs));padding-bottom:12px;margin-bottom:8px;border-bottom:1px solid var(--ink)}
.menu-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(40px,6vw,88px)}
.menu-list li{display:flex;gap:16px;align-items:center;padding:16px 0;border-bottom:1px solid var(--line)}
.menu-t{flex:1;min-width:0}
.menu-top{display:flex;align-items:baseline;gap:12px}
.menu-top .svc-n{font-family:var(--fd);font-weight:var(--dw);font-size:calc(20px*var(--fs));line-height:1.25}
.menu-top .price{font-weight:600}
.menu-t .svc-d{display:block;margin-top:4px}
.thumb{width:64px;height:64px;border-radius:var(--rs);flex:none;position:relative;overflow:hidden}
.svc-table{border-top:1px solid var(--ink)}
.st-h,.st-row{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) 160px;gap:24px}
.st-h{padding:14px 0;font-size:14px;color:var(--muted);border-bottom:1px solid var(--line)}
.st-h span:last-child{text-align:right}
.st-cat{padding:36px 0 10px;font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs))}
.st-row{padding:18px 0;border-bottom:1px solid var(--line);align-items:baseline}
.st-row:hover .svc-n{color:var(--at)}
.st-row .svc-n{font-weight:500}
.st-row .svc-d{font-size:15px;color:var(--muted)}
.st-row .price{text-align:right;font-weight:600}
.add-i{border-radius:var(--rs)}
[data-add]:hover .add-i{transform:none}
.tile{background:var(--soft);color:var(--at);text-shadow:none}
.tile.t1,.tile.t2{background:var(--surface)}

/* фото, отзывы, шаги, форма */
figure.ph:hover img,.gal-masonry figure:hover img{transform:none}
.gal-strip figure,.gal-grid figure,.gal-mosaic figure{border-radius:var(--rs)}
.rt-num{color:var(--at);font-variant-numeric:normal;letter-spacing:0}
.tab,.chip,.bf-chips button,.chips span{border-radius:var(--rs)!important}
.steps li::after{display:none}
.chips span{border-radius:var(--rb)}
.bk-perks li{display:block;padding:12px 0;border-top:1px solid var(--line)}
.bk-perks li:last-child{border-bottom:1px solid var(--line)}
.bk-perks svg{display:none}
.bf{background:var(--surface);border:1px solid var(--line);border-radius:var(--r)}
.bf h3 svg{display:none}
.sp-cat:hover,.sp-cat:focus-visible,.ms-c:hover{transform:none}
.sp-rows .sp-cat:hover{box-shadow:none;background:var(--soft)}
.sp-pills .sp-cat small,.sp-done,.sp-it:hover{background:var(--soft)}
.ms-ph{background:var(--soft)}
${dark ? '' : '.bf select,.bf input{background:var(--bg)}'}

/* подвал: строка о данных, без неё сайт выглядит недоделанным */
.ft-legal{margin-top:20px;font-size:13px;color:var(--muted);max-width:52em}

@media (max-width:900px){
  .ch-sign .ch-grid,.ch-label .ch-grid,.ch-menu .ch-grid,.cw{grid-template-columns:minmax(0,1fr)}
  .ch-sign.no-img .ch-side{grid-template-columns:minmax(0,1fr)}
  .ch-sign.no-img .cf{grid-column:auto;grid-row:auto;margin-top:32px}
  .ch-label .ch-pic{order:-1}
  .ch-label .ch-ph{aspect-ratio:4/3}
  .cf-row{grid-template-columns:minmax(0,1fr)}
  .cf-row .cf-i,.cf-row .cf-i+.cf-i{flex-direction:row-reverse;justify-content:space-between;padding:14px 0;border-left:0;border-bottom:1px solid var(--line)}
  .cf-row dd{font-size:calc(26px*var(--fs))}
  .svc-acc ul,.menu-list{grid-template-columns:minmax(0,1fr)}
  .cw-list li{grid-template-columns:minmax(0,1fr);gap:6px}
  .ch-band{aspect-ratio:4/3}
}
@media (max-width:760px){
  .ch-name{font-size:calc(clamp(44px,13vw,84px)*var(--fs))}
  .ch-act,.ch-act .btn{width:100%}
  .st-h{display:none}
  .st-h,.st-row{grid-template-columns:minmax(0,1fr) auto}
  .st-row .svc-d{grid-column:1/-1;grid-row:2}
}`;
}
