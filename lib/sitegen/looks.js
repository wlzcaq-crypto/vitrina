// Лица спокойного стиля: у каждой ниши свой первый экран, свой прайс и одна фирменная деталь из её мира.
//   барбершоп — вращающийся столб и вывеска, маникюр — палитра лаков, которая перекрашивает сайт,
//   салон — разворот журнала, кафе — скатерть в клетку, пекарня — полка с ценниками,
//   зал — фото в краске кобальт, йога — круг, с которым можно подышать, автосервис — смета с галочками,
//   потолки, мебель, ремонт и окна — home-looks.js,
//   услуги — плакатная сетка, «Рельеф» — рисунок панели, «Шоурум» — фото во весь экран и направления.
// Без фото каждый первый экран собирается из рисунка ниши (PATTERN), а не из пустой рамки.
import { esc, img, plural, ICONS, telHref } from './html.js';
import { fmtPrice } from './defaults.js';
import { onColor } from './themes.js';
import { calmHead, title, actions, facts, pic, featureList, shortHours } from './calm.js';
import { HOME_LOOKS, HOME_PATTERN, HOME_SERVICES } from './home-looks.js';

const price = (p) => esc(fmtPrice(p));
const kindLine = (X) => {
  const t = [X.c.kindLabel, X.c.city].filter(Boolean).join(', ');
  return t ? `<p class="kn">${esc(t)}</p>` : '';
};
const sub = (X) => (X.c.sub ? `<p class="sub">${esc(X.c.sub)}</p>` : '');
const tag = (X) => `<p class="tag">${esc(X.c.tagline)}</p>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const svg = (box, body, cls = '') => `<svg class="pt ${cls}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

// ───────── рисунки ниш: плоские, в цветах палитры ─────────
// форма ногтя: овал с прямым основанием
const NAIL = 'M0 34C0 12 9 0 22 0s22 12 22 34v30c0 10-9 16-22 16S0 74 0 64Z';
const LACQUER = [['Вишня', '#9B1B34'], ['Маков цвет', '#D8362B'], ['Коралл', '#F0705E'], ['Пыльная роза', '#C98089'], ['Какао', '#6B3F35'], ['Слива', '#5B1F4B'], ['Ночь', '#1E2A52'], ['Мох', '#3E5A40'], ['Молоко', '#FFF8F2']];

export const PATTERN = {
  ...HOME_PATTERN,
  barber: () => svg('0 0 400 400', range(12, (i) => `<path d="M-60 ${i * 60 - 200}l520 260v30L-60 ${i * 60 - 170}z" fill="${i % 2 ? 'var(--accent)' : 'var(--ink)'}"/>`)),
  nails: () => svg('0 0 400 500', range(5, (r) => range(5, (i) => `<path transform="translate(${i * 84 + (r % 2 ? -10 : 30) - 20} ${r * 104 + 6}) scale(1.15)" d="${NAIL}" fill="${LACQUER[(i * 2 + r * 3) % 9][1]}"/>`))),
  // пряди: одна линия, повторённая со сдвигом
  beauty: () => svg('0 0 400 500', `<g fill="none" stroke="var(--ink)" stroke-width="1.4">${range(46, (i) => `<path d="M${i * 11 - 90} -10C${i * 9 + 40} 120 ${i * 13 - 160} 260 ${i * 8 + 30} 380S${i * 10 - 20} 480 ${i * 10 - 40} 520"/>`)}</g>`),
  cafe: () => svg('0 0 400 400', `<circle cx="200" cy="200" r="150" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/><circle cx="200" cy="200" r="102" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M22 90v70a14 14 0 0 0 28 0V90M36 90v220M364 90c-22 22-24 82-6 118h6v102" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/>`),
  bakery: () => svg('0 0 400 400', range(3, (r) => `<path d="M0 ${r * 130 + 122}h400" stroke="var(--ink)" stroke-width="5"/>${range(3, (i) => `<g transform="translate(${i * 134 + 12 + (r % 2 ? 14 : 0)} ${r * 130 + 48})"><path d="M0 74V44a52 40 0 0 1 104 0v30Z" fill="${(i + r) % 2 ? 'var(--accent)' : 'var(--surface)'}" stroke="var(--ink)" stroke-width="3"/><path d="M26 20l12 26M50 12l12 28M74 18l8 22" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/></g>`)}`)),
  fitness: () => svg('0 0 400 400', `<g fill="none" stroke="var(--ink)">${[186, 150, 112, 70].map((r, i) => `<circle cx="200" cy="200" r="${r}" stroke-width="${[22, 3, 14, 3][i]}"/>`).join('')}</g><circle cx="200" cy="200" r="26" fill="var(--ink)"/>`),
  yoga: () => svg('0 0 400 400', range(6, (i) => `<circle cx="200" cy="200" r="${196 - i * 32}" fill="${i % 2 ? 'var(--bg)' : 'var(--surface)'}"/>`)),
  auto: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--accent)"/><g fill="none" stroke="var(--on)" stroke-width="8"><circle cx="200" cy="200" r="140"/><circle cx="200" cy="200" r="104"/><circle cx="200" cy="200" r="30"/>${range(5, (i) => `<path d="M200 170V96" transform="rotate(${i * 72} 200 200)" stroke-width="26"/><circle cx="200" cy="148" r="6" transform="rotate(${i * 72 + 36} 200 200)"/>`)}</g>`),
  generic: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--accent)"/><path d="M0 0h200v200H0z" fill="var(--ink)"/><circle cx="300" cy="300" r="100" fill="var(--bg)"/>`),
  // панель с дугами, как на гипсовом рельефе
  relief: () => svg('0 0 400 400', `<g fill="none" stroke="var(--ink)" stroke-width="1.5">${[[0, 0], [400, 0], [0, 400], [400, 400]].map(([x, y]) => range(19, (i) => `<circle cx="${x}" cy="${y}" r="${18 + i * 10}"/>`)).join('')}</g>`),
};
PATTERN.showroom = PATTERN.relief;
export const pattern = (id) => (PATTERN[id] || PATTERN.generic)();

const shot = (X, src, cls, eager = false) => (src ? pic(X, src, cls, '', eager) : `<div class="ph ${cls} is-pt">${pattern(X.T.tpl.id)}</div>`);

// строка прайса: name, desc, цена, действие
const row = (X, it, i, extra = '') =>
  `<li class="svc-row${i >= 10 ? ' svc-more' : ''}" ${X.act(it)} tabindex="0" role="button"><div class="svc-l"><span class="svc-n">${esc(it.name)}</span>${it.desc ? `<span class="svc-d">${esc(it.desc)}</span>` : ''}</div>${extra}<span class="price">${price(it.price)}</span></li>`;
const more = (n, label = 'Показать все') => (n > 10 ? `<button class="btn ghost sm more-btn" type="button">${label}, ${n}</button>` : '');

// ───────── прайсы ─────────
export const LOOK_SERVICES = {
  ...HOME_SERVICES,
  // раздел слева, позиции справа
  split: (groups, X) =>
    `<div class="split">${groups.map((g) => `<div class="split-g${g.cat ? '' : ' solo'}" data-more><h3 class="svc-cat">${esc(g.cat)}</h3><div><ul>${g.items.map((it, i) => row(X, it, i)).join('')}</ul>${more(g.items.length)}</div></div>`).join('')}</div>`,

  // пекарня: полка, под каждой позицией ценник. Без фото остаются одни ценники на рейке
  shelf(groups, X) {
    return groups
      .map((g) => {
        const ph = g.items.filter((it) => it.photo), rest = g.items.filter((it) => !it.photo);
        const label = (it) => `<span class="pt-n">${esc(it.name)}</span>${it.desc ? `<span class="pt-d">${esc(it.desc)}</span>` : ''}<span class="pt-p price">${price(it.price)}</span><span class="pt-a">${X.t.cart ? 'В заказ' : 'Выбрать'}</span>`;
        return `<div class="shelf" data-more>${g.cat ? `<h3 class="svc-cat">${esc(g.cat)}</h3>` : ''}${ph.length ? `<ul class="sh-row">${ph.map((it) => `<li><button type="button" class="sh-it" ${X.act(it)}><span class="ph sh-ph">${img(it.photo, it.name)}</span><span class="ptag">${label(it)}</span></button></li>`).join('')}</ul>` : ''}${rest.length ? `<ul class="sh-tags">${rest.map((it) => `<li><button type="button" class="ptag" ${X.act(it)}>${label(it)}</button></li>`).join('')}</ul>` : ''}</div>`;
      })
      .join('');
  },

  // зал: крупные строки во всю ширину
  rows: (groups, X) =>
    `<div class="rws">${groups.map((g) => `<div class="rw" data-more>${g.cat ? `<h3 class="svc-cat">${esc(g.cat)}</h3>` : ''}<ul>${g.items.map((it, i) => row(X, it, i)).join('')}</ul>${more(g.items.length)}</div>`).join('')}</div>`,

  // автосервис: смета. Отмеченные работы складываются, сумма уходит в заявку
  order: (groups, X) =>
    `<div class="ord">${groups
      .map((g) => `<div class="ord-g" data-more>${g.cat ? `<h3 class="svc-cat">${esc(g.cat)}</h3>` : ''}<ul>${g.items
        .map((it, i) => `<li${i >= 10 ? ' class="svc-more"' : ''}><button type="button" class="ord-i" data-one aria-pressed="false" ${X.act(it)}><i class="ord-c" aria-hidden="true">${ICONS.check}</i><span class="svc-l"><span class="svc-n">${esc(it.name)}</span>${it.desc ? `<span class="svc-d">${esc(it.desc)}</span>` : ''}</span><span class="price">${price(it.price)}</span></button></li>`)
        .join('')}</ul>${more(g.items.length)}</div>`)
      .join('')}</div>`,

  // шоурум: направления крупными снимками, позиции раскрываются внутри
  dirs(groups, X) {
    const ph = X.c.photos || [];
    return `<div class="dirs">${groups
      .map((g, i) => {
        const own = g.items.find((it) => it.photo)?.photo;
        const src = own || (ph.length > 1 ? ph[(i + 1) % ph.length] : '');
        const n = g.items.length;
        return `<details class="dir${src ? '' : ' no-ph'}" name="dir"${i === 0 ? ' open' : ''}><summary>${src ? `<span class="ph dir-ph">${img(src, g.cat || X.c.name)}</span>` : ''}<span class="dir-h"><b>${esc(g.cat || X.title('services'))}</b><small>${n} ${plural(n, 'позиция', 'позиции', 'позиций')}</small></span></summary><div class="dir-b" data-more><ul>${g.items.map((it, j) => row(X, it, j)).join('')}</ul>${more(n)}</div></details>`;
      })
      .join('')}</div>`;
  },
};

// ───────── лица ─────────
export const LOOKS = {
  ...HOME_LOOKS,
  // Барбершоп: синяя эмаль, вывеска во всю ширину и настоящий столб, который крутится у входа
  barber: {
    photo: 'grayscale(1) contrast(1.12)',
    hero: (X) => `<section class="hero lk-barber"><div class="bp"><div class="bp-in">${X.heroSrc ? pic(X, X.heroSrc, 'bp-ph', '', true) : ''}</div><i class="pole" aria-hidden="true"><b></b></i></div>
<div class="wrap bp-w">${title(X, 'bp-n', 460)}<div class="bp-g"><div>${tag(X)}${sub(X)}</div><div>${facts(X)}${actions(X)}</div></div></div></section>`,
    css: () => `
.nm,.h2,.svc-cat{text-transform:uppercase}
.bp{position:relative;padding-right:clamp(34px,5vw,72px)}
.bp-in{height:min(62svh,640px);background:var(--surface);overflow:hidden}
.bp-ph{height:100%;border-radius:0}
.bp-ph img{object-position:50% 38%;opacity:.66}
.bp:not(:has(.bp-ph)) .bp-in{height:clamp(90px,16vw,210px);background:none}
.pole{position:absolute;right:0;top:0;bottom:0;width:clamp(34px,5vw,72px);overflow:hidden;background:#F7F9F9}
.pole b{position:absolute;inset:-160px 0;background:repeating-linear-gradient(-38deg,var(--accent) 0 26px,#F7F9F9 26px 52px,#2F5FA8 52px 78px,#F7F9F9 78px 104px);animation:pole 5s linear infinite}
@keyframes pole{to{transform:translateY(132px)}}
.bp-w{position:relative;padding-bottom:clamp(56px,7vw,104px)}
.bp-n{margin-top:-.47em;line-height:.86;padding-bottom:.1em}
.bp:not(:has(.bp-ph))+.bp-w .bp-n{margin-top:0}
.bp-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin-top:clamp(20px,3vw,44px)}
.bp-g .tag{font-size:calc(clamp(28px,3.4vw,52px)*var(--fs));line-height:1}
.sec-services .svc-board{columns:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,5vw,72px) var(--gap)}
.svc-board.one{grid-template-columns:minmax(0,1fr)!important}
.sec-services .svc-grp{margin:0}
.sec-services .svc-grp:first-child:nth-last-child(odd){grid-column:1/-1}
.sec-services .svc-grp:first-child:nth-last-child(odd) ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--gap)}
.svc-cat{font-size:calc(clamp(30px,3.4vw,52px)*var(--fs));line-height:1;margin-bottom:14px}
.svc-row{padding:11px 0;border-top:1px solid var(--line);border-bottom:0;align-items:baseline}
.svc-row .svc-n{font-family:var(--fd);font-weight:600;font-size:calc(22px*var(--fs));line-height:1.1}
.svc-grp .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(24px*var(--fs));line-height:1;color:var(--at)}
.gl .ph img{filter:var(--phf);transition:filter .25s}
.gl .ph:hover img{filter:none}
.ab-ph img{filter:var(--phf)}
@media(max-width:760px){.bp-in{height:50svh}.bp-g{grid-template-columns:minmax(0,1fr)}.sec-services .svc-board,.sec-services .svc-grp:first-child:nth-last-child(odd) ul{grid-template-columns:minmax(0,1fr)}}`,
  },

  // Маникюр: на первом экране палитра лаков. Нажали на оттенок: сайт перекрасился, цвет ушёл в заявку
  nails: {
    hero: (X) => {
      const own = X.T.pal.accent.toUpperCase();
      const list = LACQUER.some(([, h]) => h === own) ? LACQUER : [['Ваш цвет', own], ...LACQUER.slice(0, 8)];
      return `<section class="hero lk-nails"><div class="wrap nl"><div class="nl-t">${kindLine(X)}${title(X, '', 210)}${tag(X)}${sub(X)}${actions(X)}</div>${shot(X, X.heroSrc, 'nl-ph', true)}
<div class="lac"><p class="lac-h">Примерьте лак</p><div class="lac-r" data-scroll>${list
        .map(([n, h]) => `<button type="button" data-lac="${h},${onColor(h)}" data-name="${esc(n)}" aria-pressed="${h === own}" aria-label="${esc(n)}"><svg viewBox="-3 -3 50 86" aria-hidden="true"><path d="${NAIL}" fill="${h}"/></svg><span>${esc(n)}</span></button>`)
        .join('')}</div><p class="lac-o" data-lac-out aria-live="polite">Нажмите на цвет: сайт перекрасится, а мастер увидит его в заявке</p></div></div></section>`;
    },
    css: () => `
.btn,.tab,.bf,.chip{transition:background-color .35s,color .35s,border-color .35s}
.nl{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:clamp(32px,4vw,56px) var(--gap);padding:clamp(20px,2.6vw,40px) 0 clamp(56px,7vw,96px)}
.nl-t{align-self:center}
.nl-t .nm{margin:.16em 0 .3em;line-height:.98}
.nl-ph{aspect-ratio:1;border-radius:46% 46% 40% 40%/54% 54% 26% 26%}
.lac{grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px var(--gap);align-items:end;border-top:1px solid var(--ink);padding-top:24px}
.lac-h{font-family:var(--fd);font-size:calc(clamp(24px,2.4vw,36px)*var(--fs));line-height:1.1;align-self:start}
.lac-r{display:flex;justify-content:space-between;gap:10px}
.lac-r button{flex:0 1 84px;min-width:56px;padding:0;border:0;background:none;cursor:pointer;text-align:center;font-size:14px;line-height:1.2;color:var(--muted)}
.lac-r svg{width:100%;max-width:58px;height:auto;margin:0 auto 10px;transition:transform .25s var(--ease)}
.lac-r button:hover svg{transform:translateY(-5px)}
.lac-r [aria-pressed=true]{color:var(--ink);text-decoration:underline;text-underline-offset:5px}
.lac-r [aria-pressed=true] svg{transform:translateY(-10px)}
.lac-o{grid-column:2;font-size:15px;color:var(--muted)}
.tabs{gap:8px 28px;margin-bottom:clamp(24px,3vw,44px)}
.tab,.tab[aria-selected=true]{border:0;background:none;color:var(--muted);padding:0 0 6px;border-radius:0;font-family:var(--fd);font-size:calc(clamp(24px,2.6vw,40px)*var(--fs));line-height:1.1}
.tab[aria-selected=true]{color:var(--ink);border-bottom:3px solid var(--accent)}
.svc-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--gap);border-top:1px solid var(--ink)}
.svc-row{padding:18px 0}
.svc-n{font-size:19px}
.svc-row .price{font-family:var(--fd);font-size:calc(24px*var(--fs))}
.ab-ph{border-radius:46% 46% 40% 40%/42% 42% 22% 22%}
@media(max-width:900px){.nl{grid-template-columns:minmax(0,1fr)}.nl-ph{width:78%;margin-inline:auto}.lac{grid-template-columns:minmax(0,1fr)}.lac-o{grid-column:1}.lac-r{overflow-x:auto;padding:12px 0 6px;scrollbar-width:none;justify-content:flex-start;margin-right:calc(var(--g)*-1)}.lac-r button{flex:0 0 72px}.svc-list{grid-template-columns:minmax(0,1fr)}}`,
  },

  // Салон: разворот журнала. Имя во всю ширину, под ним портрет и второй снимок со сдвигом
  beauty: {
    hero: (X) => {
      const two = (X.c.photos || []).filter((u) => u !== X.heroSrc)[1] || '';
      return `<section class="hero lk-beauty"><div class="wrap">${title(X, 'be-n', 330)}<div class="be${two ? ' two' : ''}"><div class="be-l">${kindLine(X)}${tag(X)}${sub(X)}${actions(X)}</div>${shot(X, X.heroSrc, 'be-ph', true)}<div class="be-r">${two ? pic(X, two, 'be-p2', '', true) : ''}${facts(X)}</div></div></div></section>`;
    },
    wrapServices: (X, html) => (X.c.photos.length > 2 ? `<div class="be-sv">${pic(X, X.c.photos[X.c.photos.length - 1], 'be-sp')}${html}</div>` : html),
    css: () => `
.nm,.h2{text-transform:uppercase}
.be-n{text-align:center;padding-top:clamp(12px,2vw,28px);line-height:.95}
.be{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,5fr) minmax(0,3fr);gap:clamp(24px,3.4vw,56px);margin-top:clamp(16px,2vw,32px);padding-bottom:clamp(56px,7vw,104px)}
.be-l{align-self:end}
.be-l .kn{margin-bottom:18px}
.be-ph{aspect-ratio:4/5;border-radius:0}
.be-r{display:flex;flex-direction:column;justify-content:space-between;gap:32px}
.be-p2{aspect-ratio:3/4;width:82%;margin-left:auto;border-radius:0}
.be-r .fx>div{grid-template-columns:minmax(0,1fr);gap:2px}
.be-r .fx{margin-top:auto}
.be-sv{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap);align-items:start}
.be-sp{position:sticky;top:100px;aspect-ratio:4/5;border-radius:0}
.svc-acc details{border-top:1px solid var(--line)}
.svc-acc details:last-child{border-bottom:1px solid var(--line)}
.svc-acc summary{display:flex;align-items:baseline;gap:14px;padding:22px 0;cursor:pointer;list-style:none}
.svc-acc summary::-webkit-details-marker{display:none}
.acc-t{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(30px,3.6vw,56px)*var(--fs));line-height:1}
.acc-n{color:var(--muted)}
.acc-i{margin-left:auto;align-self:center;width:22px;height:22px;position:relative;flex:none;border:0}
.acc-i::before,.acc-i::after{content:"";position:absolute;left:0;right:0;top:10px;height:1.5px;background:currentColor;transition:transform .25s}
.acc-i::after{transform:rotate(90deg)}
details[open] .acc-i::after{transform:none}
.svc-acc ul{padding:0 0 28px}
.svc-acc .svc-row{padding:13px 0}
.svc-acc li:last-child{border-bottom:0}
.sec-features .fe-big{text-transform:none}
@media(max-width:900px){.be{grid-template-columns:minmax(0,1fr)}.be-ph{order:-1}.be-p2{display:none}.be-sv{grid-template-columns:minmax(0,1fr)}.be-sp{position:relative;top:0;aspect-ratio:3/2}}`,
  },

  // Кафе: меню, отпечатанное одной зелёной краской, и фото на скатерти в клетку
  cafe: {
    hero: (X) => {
      const h0 = X.c.hours?.[0];
      const ph = (X.c.photos || []).filter((u) => u !== X.heroSrc);
      return `<section class="hero lk-cafe"><div class="wrap cf-t">${title(X, 'cf-n', 200)}${tag(X)}${sub(X)}${actions(X)}</div>
<div class="cloth"><div class="wrap cl${X.heroSrc && ph.length > 1 ? ' three' : ''}">${X.heroSrc && ph.length > 1 ? pic(X, ph[0], 'cl-s', '', true) : ''}${shot(X, X.heroSrc, 'cl-m', true)}${X.heroSrc && ph.length > 1 ? pic(X, ph[1], 'cl-s', '', true) : ''}</div></div>
<div class="wrap cf-f">${h0 ? `<p>${esc(h0.d || '')} <b class="tn">${esc(h0.t)}</b></p>` : ''}${X.c.address ? `<p><a href="#contacts">${esc([X.c.city, X.c.address].filter(Boolean).join(', '))}</a></p>` : ''}${X.c.rating ? `<p><a href="#rating"><b class="tn">${String(X.c.rating).replace('.', ',')}</b> на ${esc(X.c.sourceLabel || 'картах')}</a></p>` : ''}</div></section>`;
    },
    css: () => `
.cf-t{text-align:center;padding:clamp(28px,4vw,60px) 0 clamp(36px,4.5vw,64px)}
.cf-n{line-height:1}
.cf-t .tag{margin:clamp(18px,2.4vw,36px) auto 0;max-width:24em}
.cf-t .sub{margin-inline:auto}
.cf-t .acts{justify-content:center}
.cloth{--sq:clamp(22px,2.6vw,36px);background-color:var(--bg);background-image:repeating-linear-gradient(90deg,color-mix(in srgb,var(--ink) 42%,transparent) 0 var(--sq),transparent var(--sq) calc(var(--sq)*2)),repeating-linear-gradient(0deg,color-mix(in srgb,var(--ink) 42%,transparent) 0 var(--sq),transparent var(--sq) calc(var(--sq)*2));padding:clamp(32px,4.6vw,72px) 0}
.cl{display:grid;gap:clamp(16px,3vw,48px);align-items:center;justify-items:center}
.cl.three{grid-template-columns:minmax(0,3fr) minmax(0,6fr) minmax(0,3fr)}
.cl .ph{width:100%;border:clamp(8px,1vw,14px) solid var(--bg);background:var(--bg)}
.cl-m{aspect-ratio:3/2;max-width:900px;border-radius:0}
.cl-m.is-pt{aspect-ratio:2/1;border:0;background:none}
.cl-m.is-pt .pt{width:100%;height:100%;position:static}
.cl-s{aspect-ratio:1;border-radius:50%!important}
.cf-f{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 32px;padding:22px 0;border-bottom:2px solid var(--ink)}
.cf-f a:hover{text-decoration:underline;text-underline-offset:4px}
.sec-services .sec-head{flex-direction:column;align-items:center;text-align:center;gap:10px}
.menu-card{max-width:none}
.menu-grp+.menu-grp{margin-top:clamp(40px,5vw,72px)}
.menu-cat{display:flex;align-items:center;gap:24px;font-size:calc(clamp(28px,2.8vw,42px)*var(--fs));line-height:1.1;margin-bottom:14px}
.menu-cat::before,.menu-cat::after{content:"";flex:1;border-top:2px solid var(--ink)}
.menu-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--gap)}
.menu-list li{display:flex;gap:16px;align-items:center;padding:12px 0;min-height:88px;border:0}
.menu-t{flex:1;min-width:0}
.menu-top{display:flex;align-items:baseline;gap:10px}
.menu-top .leader{border-bottom:2px dotted var(--ink);opacity:.45;transform:translateY(-4px)}
.menu-top .svc-n{font-family:var(--fd);font-weight:var(--dw);font-size:calc(21px*var(--fs));line-height:1.2}
.menu-top .price{font-family:var(--fd);font-size:calc(21px*var(--fs))}
.menu-t .svc-d{display:block}
.thumb{width:72px;height:72px;flex:none;border-radius:50%}
.sec-about .ab-ph{border-radius:0}
.sec-features .fe-list h3{font-weight:var(--dw)}
@media(max-width:760px){.cl.three{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.cl-m{grid-column:1/-1;order:-1}.menu-list{grid-template-columns:minmax(0,1fr)}.menu-list li{min-height:0}.menu-top .price{margin-left:auto}.cf-f{flex-direction:column}}`,
  },

  // Пекарня: цвет сливочного масла, полка и бумажные ценники
  bakery: {
    hero: (X) => {
      const ph = [X.heroSrc, ...(X.c.photos || []).filter((u) => u !== X.heroSrc)].filter(Boolean).slice(0, 3);
      const goods = (X.c.services || []).filter((s) => /\d/.test(String(s.price || '')) && String(s.name).length < 28).slice(0, 3);
      const tg = (s) => (s ? `<a class="ptag" href="#services"><span class="pt-n">${esc(s.name)}</span><span class="pt-p price">${price(s.price)}</span></a>` : '');
      return `<section class="hero lk-bakery"><div class="wrap">${title(X, 'bk-n', 260)}<div class="bk-t"><div>${tag(X)}${sub(X)}</div><div>${facts(X, '', { place: false })}${actions(X)}</div></div></div>
<div class="wrap"><div class="shelf-h s${ph.length || 1}">${ph.length ? ph.map((u) => pic(X, u, '', '', true)).join('') : `<div class="ph is-pt">${pattern('bakery')}</div>`}</div></div><div class="board"><div class="wrap board-t">${goods.map(tg).join('')}</div></div></section>`;
    },
    css: () => `
.bk-n{padding-top:clamp(20px,3vw,44px);line-height:1}
.bk-t{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin:clamp(20px,3vw,40px) 0 clamp(32px,4.5vw,64px);align-items:end}
.shelf-h{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,4fr) minmax(0,3fr);gap:clamp(10px,1.6vw,24px);align-items:end}
.shelf-h.s2{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}
.shelf-h.s1{grid-template-columns:minmax(0,1fr)}
.shelf-h .ph{border-radius:var(--r) var(--r) 0 0;height:clamp(220px,31vw,440px)}
.shelf-h .ph:nth-child(2){height:clamp(180px,26vw,370px)}
.shelf-h .ph:nth-child(3){height:clamp(150px,21vw,300px)}
.shelf-h.s1 .is-pt{height:clamp(180px,24vw,340px);background:none}
.board{border-top:clamp(12px,1.3vw,18px) solid var(--ink);padding-bottom:clamp(48px,6vw,88px)}
.board-t{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,4fr) minmax(0,3fr);gap:clamp(10px,1.6vw,24px)}
.ptag{position:relative;display:inline-grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 20px;align-items:baseline;text-align:left;width:max-content;max-width:100%;min-width:170px;margin-top:0;padding:30px 20px 14px;border:0;background:var(--surface);color:var(--ink);cursor:pointer;font:inherit;clip-path:polygon(14px 0,calc(100% - 14px) 0,100% 14px,100% 100%,0 100%,0 14px)}
.ptag::before{content:"";position:absolute;left:50%;top:11px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:var(--bg)}
.pt-n{font-weight:600;line-height:1.25}
.pt-d{grid-column:1/-1;font-size:14px;color:var(--muted)}
.pt-p{grid-row:1;grid-column:2;max-width:8.5em;white-space:normal;text-align:right;font-family:var(--fd);font-size:calc(24px*var(--fs));line-height:1.1}
.pt-a{display:none}
.shelf+.shelf{margin-top:clamp(44px,5vw,76px)}
.shelf .svc-cat{font-size:calc(clamp(28px,3vw,46px)*var(--fs));line-height:1.1;margin-bottom:22px}
.sh-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:32px clamp(12px,1.6vw,24px)}
.sh-row li{border-top:0}
.sh-it{display:block;width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;text-align:left}
.sh-ph{display:block;aspect-ratio:4/3;border-radius:var(--r) var(--r) 0 0;border-bottom:10px solid var(--ink)}
.sh-it .ptag{width:calc(100% - 32px);margin:0 16px}
.sh-tags{display:flex;flex-wrap:wrap;gap:14px;border-top:10px solid var(--ink)}
.sh-row+.sh-tags{margin-top:36px}
.sh-tags li{min-width:0;max-width:min(100%,400px)}
.sh-tags .ptag{padding-bottom:18px}
button.ptag:hover,.sh-it:hover .ptag,a.ptag:hover{background:var(--ink);color:var(--bg)}
button.ptag:hover .pt-d,.sh-it:hover .pt-d{color:inherit}
@media(max-width:760px){.bk-t{grid-template-columns:minmax(0,1fr)}.shelf-h,.shelf-h.s2{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}.shelf-h .ph:nth-child(3){display:none}.board-t{display:flex;flex-wrap:wrap;gap:12px}.sh-row{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 10px}.sh-row li:last-child:nth-child(odd){grid-column:1/-1}.sh-row li:last-child:nth-child(odd) .sh-ph{aspect-ratio:2/1}.sh-it .ptag{width:calc(100% - 12px);margin:0 6px;min-width:0;padding:28px 12px 12px;grid-template-columns:minmax(0,1fr)}.sh-it .pt-p{grid-row:auto;grid-column:auto;max-width:none;text-align:left}.sh-tags .ptag{flex:1 1 auto}}`,
  },

  // Зал: один цвет, кобальт. Фото печатаются той же краской, прайс строками на всю ширину
  fitness: {
    hero: (X) => `<section class="hero lk-fit${X.heroSrc ? '' : ' no-img'}">${X.heroSrc ? `<div class="ft-ph">${pic(X, X.heroSrc, 'duo', '', true)}</div>` : `<div class="ft-pt">${pattern('fitness')}</div>`}<div class="wrap ft-w">${title(X, 'ft-n', 330)}<div class="ft-g"><div>${tag(X)}${actions(X)}</div><div>${sub(X)}${facts(X)}</div></div></div></section>`,
    css: () => `
.duo{background:var(--accent-ph,#1E2FD0)}
.duo img,.gl .ph img,.ab-ph img{filter:grayscale(1) contrast(1.15);mix-blend-mode:luminosity}
.gl .ph,.ab-ph{background:#1E2FD0}
.gl .ph .zoom{isolation:auto}
.gl .ph:hover img{filter:none;mix-blend-mode:normal}
.lk-fit{position:relative;padding-bottom:clamp(48px,6vw,88px)}
.ft-ph{height:min(64svh,660px);overflow:hidden}
.ft-ph .ph{height:100%;border-radius:0}
.ft-ph img{object-position:50% 22%}
.ft-n{padding-top:clamp(18px,2vw,32px);line-height:.98}
.no-img .ft-n{padding-top:clamp(120px,22vw,320px)}
.no-img{overflow:hidden}
.ft-pt{--ink:color-mix(in srgb,var(--bg) 82%,var(--accent));position:absolute;right:-8vw;top:-10vw;width:min(56vw,760px);aspect-ratio:1}
.ft-pt .pt{width:100%;height:100%}
.ft-w{position:relative}
.ft-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin-top:clamp(20px,3vw,40px)}
.ft-g .sub{margin:0 0 20px;color:inherit}
.rws{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,5vw,72px) var(--gap)}
.rw:first-child,.rw:last-child:nth-child(even){grid-column:1/-1}
.rw .svc-cat{font-family:var(--fb);font-weight:500;font-size:19px;letter-spacing:0;color:var(--muted);margin-bottom:10px;text-transform:none}
.rw .svc-row{padding:clamp(12px,1.3vw,18px) 0;border:0;border-top:2px solid var(--ink);align-items:baseline;justify-content:space-between}
.rw .svc-n,.rw .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(26px,3.3vw,52px)*var(--fs));line-height:1.08;letter-spacing:var(--dls)}
.rw .svc-row:hover,.rw .svc-row:focus-visible{background:var(--ink);color:var(--bg);padding-inline:16px;margin-inline:-16px}
.rw .svc-row:hover .svc-n{text-decoration:none}
.rw .svc-row:hover .svc-d{color:inherit}
.rw+.rw .svc-n,.rw+.rw .price{font-size:calc(clamp(20px,1.9vw,30px)*var(--fs))}
.ft-g .fx dt{color:inherit}
@media(max-width:760px){.rw .svc-n,.rw .price{font-size:calc(23px*var(--fs))}.rws{grid-template-columns:minmax(0,1fr)}.ft-g{grid-template-columns:minmax(0,1fr)}.ft-ph{height:52svh}}`,
  },

  // Йога: снимок в круге, с которым можно минуту подышать
  yoga: {
    hero: (X) => `<section class="hero lk-yoga"><div class="wrap yg"><div class="yg-t">${kindLine(X)}${title(X, '', 240)}${tag(X)}${sub(X)}${actions(X)}</div><div class="br" data-breath><div class="br-o"></div><div class="br-c ph">${X.heroSrc ? img(X.heroSrc, X.c.name, { eager: true }) : pattern('yoga')}</div><p class="br-t" data-breath-t aria-live="polite"></p><button type="button" class="link">Подышать минуту</button></div></div></section>`,
    css: () => `
.yg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);align-items:center;padding:clamp(16px,2vw,32px) 0 clamp(64px,8vw,120px)}
.yg-t .nm{margin:.2em 0 .32em;line-height:1}
.br{position:relative;display:grid;justify-items:center;gap:28px;padding:7% 7% 0}
.br-c{width:100%;aspect-ratio:1;border-radius:50%;transition:transform 1s linear}
.br-o{position:absolute;left:0;right:0;top:0;aspect-ratio:1;border-radius:50%;background:var(--surface);transition:transform 1s linear}
.br-c,.br button{position:relative}
.br-t{position:absolute;left:0;right:0;top:0;aspect-ratio:1;display:grid;place-items:center;font-family:var(--fd);font-size:calc(clamp(40px,5vw,76px)*var(--fs));color:#fff;pointer-events:none}
.br-t:empty{display:none}
.br.in .br-c img,.br.hold .br-c img,.br.out .br-c img{filter:brightness(.55)}
.br.in .br-c,.br.in .br-o{transform:scale(1.07);transition-duration:4s}
.br.hold .br-c,.br.hold .br-o{transform:scale(1.07)}
.br.out .br-c,.br.out .br-o{transform:scale(.9);transition-duration:6s}
.br button{background:none;border:0;border-bottom:1px solid currentColor;cursor:pointer;padding:4px 0}
.sec-features .fe{grid-template-columns:minmax(0,1fr)}
.sec-features .fe-main{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);align-items:end}
.gl .ph,.ab-ph{border-radius:999px 999px 0 0}
.gl .ph:nth-child(odd){border-radius:0}
.split-g{border-top-color:var(--line)}
@media(max-width:900px){.yg{grid-template-columns:minmax(0,1fr)}.br{max-width:520px;margin-inline:auto;width:100%}.sec-features .fe-main{grid-template-columns:minmax(0,1fr)}}`,
  },

  // Автосервис: заказ-наряд. Работы отмечают галочками, смета складывается сама
  auto: {
    t: { cart: true, cartName: 'Смета', cartMsg: 'Работы', cartTotal: 'Итого от', note: 'Отметьте нужные работы: смета сложится сама и уйдёт в заявку' },
    hero: (X) => {
      const list = (X.c.services || []).filter((s) => /\d/.test(String(s.price || ''))).slice(0, 4);
      return `<section class="hero lk-auto"><div class="wrap">${title(X, 'at-n', 300)}</div><div class="at-b">${X.heroSrc ? pic(X, X.heroSrc, 'at-ph', '', true) : `<div class="ph at-ph is-pt">${pattern('auto')}</div>`}<div class="at-s">${tag(X)}${sub(X)}${list.length ? `<ul class="at-l">${list.map((s) => `<li><span>${esc(s.name)}</span><b class="price">${price(s.price)}</b></li>`).join('')}</ul>` : ''}${actions(X)}</div></div><div class="wrap">${facts(X, 'fx-row')}</div></section>`;
    },
    css: () => `
.nm,.h2{text-transform:uppercase}
.at-n{padding:clamp(20px,2.6vw,40px) 0 clamp(16px,2vw,30px);line-height:.96}
.at-b{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr)}
.at-ph{border-radius:0;min-height:clamp(320px,40vw,600px)}
.at-s{background:var(--accent);color:var(--on);padding:clamp(24px,3.4vw,56px) max(var(--g),calc((100vw - 1360px)/2)) clamp(24px,3.4vw,56px) clamp(24px,3.4vw,56px);display:flex;flex-direction:column}
.at-s .sub{color:inherit}
.at-l{margin-top:auto;padding-top:28px}
.at-l li{display:flex;justify-content:space-between;gap:20px;padding:11px 0;border-top:1px solid var(--on)}
.at-l b{max-width:45%;white-space:normal;text-align:right}
.at-s .btn.primary{background:var(--on);color:var(--accent);border-color:var(--on)}
.at-s .btn.primary:hover{background:transparent;color:var(--on)}
.at-s .btn.ghost:hover{background:var(--on);color:var(--accent);border-color:var(--on)}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:20px 0 0}
.fx-row>div{border:0;grid-template-columns:minmax(0,1fr);gap:2px}
.ord{columns:2;column-gap:var(--gap)}
.ord-g{break-inside:avoid;margin-bottom:44px}
.ord .svc-cat{font-size:calc(clamp(22px,2vw,30px)*var(--fs));line-height:1.1;padding-bottom:12px;border-bottom:3px solid var(--ink)}
.ord-i{display:flex;gap:14px;align-items:baseline;width:100%;padding:13px 0;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ord-i .svc-l{flex:1}
.ord-i .price{font-weight:600;white-space:normal;max-width:43%;text-align:right}
.bf-order .q b,.bf-order .q [data-q="1"]{display:none}
.ord-c{flex:none;align-self:center;width:28px;height:28px;border:2px solid var(--ink);display:grid;place-items:center;color:transparent}
.ord-c svg{width:20px;height:20px;stroke-width:2.6}
.ord-i:hover .ord-c{background:var(--surface)}
.ord-i.picked .ord-c{background:var(--accent);color:var(--on)}
.ord-i.picked .svc-n{font-weight:700}
.cart-fab{min-height:64px;padding:0 24px;font-size:18px;color:#16191B;background:#FFC400}
.cart-fab svg{display:none}
.cart-fab b{background:#16191B;color:#FFC400;border-radius:0;height:30px;min-width:30px}
.sec-features .fe-big{text-transform:uppercase}
@media(max-width:900px){.at-b{grid-template-columns:minmax(0,1fr)}.at-ph{min-height:0;aspect-ratio:4/3}.at-s{padding:28px var(--g)}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);border-top:1px solid var(--line)}.ord{columns:1}}`,
  },

  // Услуги: швейцарский плакат. Белое поле, красный квадрат и крупный список
  generic: {
    hero: (X) => `<section class="hero lk-gen"><div class="wrap gn"><div class="gn-n">${title(X, '', 230)}</div><div class="gn-r">${tag(X)}</div>${shot(X, X.heroSrc, 'gn-ph', true)}<div class="gn-a">${sub(X)}${actions(X)}</div><div class="gn-f">${facts(X)}</div></div></section>`,
    css: () => `
.gn{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:clamp(20px,2.4vw,36px);padding:clamp(16px,2.4vw,36px) 0 clamp(56px,7vw,104px)}
.gn-n{grid-column:1/-1}
.gn-n .nm{line-height:.98}
.gn-r{grid-column:1/span 4;background:var(--accent);color:var(--on);padding:clamp(20px,2vw,32px);display:flex;align-items:flex-end;min-height:clamp(260px,34vw,520px)}
.gn-ph{grid-column:5/-1;border-radius:0}
.gn-a{grid-column:1/span 7}
.gn-a .sub{margin:0;font-size:clamp(18px,1.6vw,22px);color:inherit}
.gn-f{grid-column:8/-1}
.split .svc-n{font-size:clamp(19px,1.7vw,24px);letter-spacing:-.015em}
.split .price{font-size:clamp(19px,1.7vw,24px)}
.split-g.solo{grid-template-columns:minmax(0,1fr)}
.split-g.solo .svc-cat{display:none}
.fe-big{color:var(--at)}
.gl .ph,.ab-ph,.bf,.ct-map{border-radius:0}
@media(max-width:760px){.gn-r,.gn-ph,.gn-a,.gn-f{grid-column:1/-1}.gn-r{min-height:0}.gn-ph{aspect-ratio:4/3}}`,
  },

  // «Рельеф»: камень, снимок и рисунок гипсовой панели
  relief: {
    hero: (X) => `<section class="hero lk-relief"><div class="rl">${shot(X, X.heroSrc, 'rl-ph', true)}<div class="rl-p"><div class="rl-pt">${pattern('relief')}</div><div class="rl-t">${tag(X)}${sub(X)}${actions(X)}</div></div></div><div class="wrap">${title(X, 'rl-n', 260)}${facts(X, 'fx-row')}</div></section>`,
    css: () => `
.rl{display:grid;grid-template-columns:minmax(0,8fr) minmax(0,4fr)}
.rl-ph{border-radius:0;min-height:min(60svh,600px)}
.rl-ph.is-pt+.rl-p{justify-content:flex-end}
.rl-ph.is-pt+.rl-p .rl-pt{display:none}
.rl-p{display:flex;flex-direction:column;background:var(--surface)}
.rl-pt{flex:1;min-height:180px;position:relative;overflow:hidden}
.rl-pt .pt{position:absolute;inset:0;width:100%;height:100%}
.rl-t{padding:clamp(24px,2.6vw,40px) max(var(--g),calc((100vw - 1360px)/2)) clamp(24px,2.6vw,40px) clamp(24px,2.6vw,40px)}
.rl-n{padding-top:clamp(20px,2.6vw,40px);line-height:1}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:clamp(20px,2.6vw,40px) 0 clamp(48px,6vw,88px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px;border-top:1px solid var(--ink)}
.split .svc-n{font-family:var(--fd);font-size:calc(clamp(20px,1.8vw,26px)*var(--fs))}
.split-g.solo{grid-template-columns:minmax(0,1fr)}
.split-g.solo .svc-cat{display:none}
.gl .ph,.ab-ph,.bf,.ct-map{border-radius:0}
@media(max-width:900px){.rl{grid-template-columns:minmax(0,1fr)}.rl-ph{min-height:0;aspect-ratio:4/3}.rl-t{padding:28px var(--g)}.rl-pt{min-height:120px}.rl-ph:not(.is-pt)+.rl-p .rl-pt{display:none}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}}`,
  },

  // «Шоурум»: премиальный вид. Снимок во весь экран, внизу линии направлений, меню на весь экран
  showroom: {
    over: true,
    full: true,
    galleryTitle: true,
    hero: (X) => {
      const cats = [...new Set((X.c.services || []).map((s) => String(s.cat || '').trim()).filter(Boolean))].slice(0, 5);
      const ph = [X.heroSrc, ...(X.c.photos || []).filter((u) => u !== X.heroSrc)].filter(Boolean).slice(0, Math.max(1, cats.length));
      const lines = cats.length > 1 ? `<nav class="sl-n" aria-label="Направления">${cats.map((n, i) => `<a href="#services" data-sl="${i}"${i === 0 ? ' class="on"' : ''}>${esc(n)}</a>`).join('')}</nav>` : '';
      return `<section class="hero lk-show${ph.length ? '' : ' no-img'}" data-slides><div class="sl">${ph.length ? ph.map((u, i) => pic(X, u, `sl-i${i === 0 ? ' on' : ''}`, '', i === 0)).join('') : `<div class="sl-pt">${pattern('showroom')}</div>`}</div><div class="wrap sl-w"><div class="sl-t">${title(X, '', 250)}<div class="sl-g">${tag(X)}<div>${sub(X)}${actions(X, { ghost: false })}</div></div></div>${lines}</div></section>`;
    },
    css: () => `
.lk-show{position:relative;display:flex;min-height:min(100svh,980px);background:#1A1A1B;color:#fff;overflow:hidden}
.sl,.sl-i{position:absolute;inset:0}
.sl-i{opacity:0;border-radius:0;transition:opacity .7s}
.sl-i.on{opacity:1}
.sl::after{content:"";position:absolute;inset:0;background:rgba(18,18,19,.56)}
.no-img .sl::after{display:none}
.sl-pt{position:absolute;inset:0 0 0 38%;color:#fff;--ink:color-mix(in srgb,var(--accent) 34%,#1A1A1B)}
.sl-pt .pt{width:100%;height:100%}
.no-img .sl-t{position:relative}
.sl-w{position:relative;display:flex;flex-direction:column;justify-content:flex-end;padding:140px 0 0}
.sl-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);margin-top:clamp(20px,2.4vw,36px);align-items:start}
.sl-g .sub{color:rgba(255,255,255,.84);margin:0}
.sl-n{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:clamp(12px,2vw,28px);padding:clamp(36px,5vw,72px) 0 clamp(28px,3vw,44px)}
.sl-n a{padding-bottom:14px;border-bottom:2px solid rgba(255,255,255,.45);font-size:18px;overflow-wrap:anywhere;align-self:end}
.sl-n a.on{border-color:var(--accent)}
.lk-show>.sl-w>.sl-t:last-child{padding-bottom:clamp(48px,6vw,88px)}
.top.over .hd{color:#fff;border:0;background:transparent}
.top.over .hd.fixed{background:var(--bg);color:var(--ink);animation:none}
.top.over .hd .btn.primary{background:transparent;border-color:currentColor;color:inherit}
.top.over .hd .btn.primary:hover{background:var(--accent);border-color:var(--accent);color:var(--on)}
.nav{display:none!important}
.menu-btn{display:inline-flex;align-items:center;order:3;border:0;padding:0;opacity:1;gap:12px;font-size:16px;height:48px}
.menu-btn::after{content:"";width:34px;height:15px;border-block:1.5px solid currentColor}
dialog.full{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding:0;background:var(--bg);color:var(--ink)}
.full-in{min-height:100%;display:flex;flex-direction:column;padding:20px var(--g) 40px}
.full-x{align-self:flex-end;border:0;background:none;color:inherit;height:48px;cursor:pointer;font:inherit}
.full-n{margin:auto 0;display:grid}
.full-n a{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(38px,8svh,92px)*var(--fs));line-height:1.18}
.full-n a:hover{color:var(--at)}
.full-c{display:flex;flex-wrap:wrap;gap:8px 48px;color:var(--muted)}
/* направления */
.dirs{display:grid;gap:clamp(8px,1vw,14px);margin-inline:calc((100vw - min(1360px,100vw - var(--g)*2))/-2)}
.dir summary{position:relative;display:block;height:clamp(170px,21vw,300px);cursor:pointer;list-style:none;overflow:hidden;color:#fff}
.dir summary::-webkit-details-marker{display:none}
.dir-ph{position:absolute;inset:0;border-radius:0}
.dir-ph::after{content:"";position:absolute;inset:0;background:rgba(18,18,19,.6);transition:background-color .3s}
.dir summary:hover .dir-ph::after,.dir[open] .dir-ph::after{background:rgba(18,18,19,.28)}
.dir.no-ph summary{height:auto;color:var(--ink);background:var(--surface)}
.dir-h{position:relative;display:flex;justify-content:space-between;align-items:baseline;gap:24px;width:min(1360px,100% - var(--g)*2);margin-inline:auto;padding:clamp(20px,2.4vw,34px) 0}
.dir-h b{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(30px,4.2vw,68px)*var(--fs));line-height:1}
.dir-h small{font-size:16px;white-space:nowrap}
.dir-b{width:min(1360px,100% - var(--g)*2);margin-inline:auto;padding:clamp(16px,2.4vw,36px) 0 clamp(28px,4vw,60px)}
.dir-b ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--gap)}
.dir-b .svc-row{padding:17px 0}
.gl-stack{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:clamp(8px,1vw,14px)}
.gl-stack .ph{grid-column:span 6;aspect-ratio:4/3;border-radius:0}
.gl-stack .ph:first-child{grid-column:1/-1;aspect-ratio:21/9}
.gl-stack.n2 .ph{grid-column:1/-1;aspect-ratio:21/9}
.ab-ph,.bf,.ct-map{border-radius:0}
.sec-services{padding-bottom:clamp(72px,9vw,140px)!important}
@media(max-width:760px){.sl-g{grid-template-columns:minmax(0,1fr);gap:16px}.sl-n{display:flex;overflow-x:auto;scrollbar-width:none;margin-right:calc(var(--g)*-1)}.sl-n a{flex:0 0 auto;min-width:120px}.dir-b ul{grid-template-columns:minmax(0,1fr)}.sl-pt{inset:0 0 40% 0}.lk-show{min-height:92svh}}`,
  },
};

// Меню на весь экран (шоурум)
export const fullMenu = (X, links) =>
  `<dialog class="full" aria-label="Меню"><div class="full-in"><button type="button" class="full-x">Закрыть</button><nav class="full-n">${links}</nav><div class="full-c">${X.c.phone ? `<a class="tn" href="${telHref(X.c.phone)}">${esc(X.c.phone)}</a>` : ''}${X.c.address ? `<span>${esc([X.c.city, X.c.address].filter(Boolean).join(', '))}</span>` : ''}</div></div></dialog>`;
