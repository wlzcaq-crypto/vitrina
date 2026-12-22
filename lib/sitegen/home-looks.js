// Лица ниш «дом и ремонт» (спокойный стиль). У каждой одна вещь, которую можно потрогать, и выбор уходит в заявку:
//   потолки — комната, где переключаются полотно и свет (глянец по-настоящему отражает снимок),
//   мебель — чертёж кухни, шкафа или дивана, который перекрашивается,
//   ремонт — план квартиры, где отмечают комнаты, окна — створки, которые открываются.
// Разметка выбора: [data-optbox] > [data-opts="ключ"] > button[data-opt], поведение в LOOK_SCRIPT (calm.js).
import { esc, img } from './html.js';
import { fmtPrice } from './defaults.js';
import { title, actions, facts, pic } from './calm.js';

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const svg = (box, body, cls = '') => `<svg class="pt ${cls}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
const tag = (X) => `<p class="tag">${esc(X.c.tagline)}</p>`;
const sub = (X) => (X.c.sub ? `<p class="sub">${esc(X.c.sub)}</p>` : '');

// группа вариантов: [значение, подпись, цвет?]
const opts = (key, label, list, on, cls = '') =>
  `<div class="op ${cls}" role="group" aria-label="${esc(label)}" data-opts="${key}"><span class="op-l">${esc(label)}</span><div class="op-r">${list
    .map(([v, name, color]) => `<button type="button" data-opt="${v}" data-name="${esc(name)}"${color ? ` data-color="${color}"` : ''} aria-pressed="${v === on}">${color ? `<i style="background:${color}" aria-hidden="true"></i>` : ''}<span>${esc(name)}</span></button>`)
    .join('')}</div></div>`;
const out = (text) => `<p class="op-o" data-opt-out aria-live="polite">${esc(text)}</p>`;

const OPT_CSS = `
.op{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px}
.op-l{font-size:16px;color:var(--muted)}
.op-r{display:flex;flex-wrap:wrap;gap:6px}
.op button{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:var(--rb);background:transparent;color:inherit;font:inherit;font-size:16px;cursor:pointer;transition:background-color .2s,color .2s,border-color .2s}
.op button:hover{border-color:var(--ink)}
.op [aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.op-o{font-size:15px;color:var(--muted)}`;

// ───────── рисунки ─────────
const DIM = (y, xs, mm = 10) =>
  `<g class="dim" fill="none" stroke="var(--ink)" stroke-width="1.5"><path d="M${xs[0]} ${y}H${xs[xs.length - 1]}"/>${xs.map((x) => `<path d="M${x} ${y - 9}v18M${x - 6} ${y + 6}l12-12"/>`).join('')}</g><g class="dim" fill="var(--ink)" font-size="19" text-anchor="middle">${xs.slice(1).map((x, i) => `<text x="${(x + xs[i]) / 2}" y="${y - 11}">${(x - xs[i]) * mm}</text>`).join('')}</g>`;
const box = (x, y, w, h, knob = '') => `<rect class="fr" x="${x}" y="${y}" width="${w}" height="${h}"/>${knob}`;
const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="${w}"/>`;

// Размеры в миллиметрах: у кухни единица рисунка 10 мм, у шкафа и дивана 5 мм
const DRAW = {
  kitchen: () => `<g class="dr dr-kitchen" transform="translate(120 0)">
${box(0, 60, 60, 310, line('M50 190v50M50 262v44'))}${line('M0 250h60', 2)}
${[60, 120, 180].map((x) => box(x, 60, 60, 110, line(`M${x + 20} 160h20`))).join('')}
<path d="M250 60h40v62l26 48h-92l26-48z" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>
${[320, 380, 440, 500].map((x) => box(x, 60, 60, 110, line(`M${x + 20} 160h20`))).join('')}
<rect x="60" y="244" width="500" height="10" fill="var(--ink)"/>
${box(60, 254, 60, 104, line('M80 266h20'))}${box(120, 254, 90, 34, line('M155 266h20'))}${box(120, 288, 90, 35, line('M155 300h20'))}${box(120, 323, 90, 35, line('M155 335h20'))}
<g><rect x="240" y="254" width="60" height="104" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/><rect x="249" y="280" width="42" height="48" fill="var(--ink)"/>${line('M250 267h40', 3)}</g>
${box(210, 254, 30, 104)}${box(300, 254, 80, 104, line('M330 266h20'))}${box(380, 254, 60, 104, line('M400 266h20'))}${box(440, 254, 60, 104, line('M460 266h20'))}${box(500, 254, 60, 104, line('M520 266h20'))}
${line('M330 244v-40a16 16 0 0 1 32 0v8', 5)}
<rect x="60" y="358" width="500" height="12" fill="var(--ink)"/>
<path d="M600 370V120M600 140c-34-10-52 6-54 30M600 150c30-22 56-12 62 16M600 128c-6-32 8-52 34-56" fill="none" stroke="var(--ink)" stroke-width="4"/><path d="M576 306h48l-8 64h-32z" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>
${DIM(412, [0, 60, 120, 210, 300, 380, 440, 500, 560])}</g>`,
  wardrobe: () => `<g class="dr dr-wardrobe" transform="translate(180 0)">
${[0, 90, 180, 360, 450].map((x) => box(x, 40, 90, 318, line(`M${x + (x === 90 || x === 450 ? 10 : 80)} 180v60`))).join('')}
<g><rect x="270" y="40" width="90" height="318" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>${line('M270 90h90M270 262h90M270 310h90M280 110h70', 3)}${range(6, (i) => line(`M${286 + i * 11} 110v${[96, 120, 84, 108, 126, 90][i]}`, 6))}</g>
<rect x="0" y="358" width="540" height="12" fill="var(--ink)"/>
${DIM(412, [0, 90, 180, 270, 360, 450, 540], 5)}</g>`,
  sofa: () => `<g class="dr dr-sofa" transform="translate(130 0)">
<path class="fr" d="M60 214a34 34 0 0 1 34-34h372a34 34 0 0 1 34 34v70H60z"/>
<path class="fr" d="M20 236a24 24 0 0 1 48 0v104H20zM492 236a24 24 0 0 1 48 0v104h-48z"/>
<rect class="fr" x="68" y="268" width="212" height="42" rx="12"/><rect class="fr" x="280" y="268" width="212" height="42" rx="12"/><rect class="fr" x="68" y="310" width="424" height="34"/>
${line('M48 344v26M512 344v26', 7)}
<path d="M600 370V120" stroke="var(--ink)" stroke-width="5"/><path d="M566 120l14-58h40l14 58z" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>${line('M576 370h48', 6)}
${DIM(412, [20, 280, 540], 5)}</g>`,
};
const drawing = () => `<svg class="fu-d" viewBox="0 0 900 430" role="img" aria-label="Чертёж мебели с размерами"><path d="M0 370h900" stroke="var(--ink)" stroke-width="3"/>${DRAW.kitchen()}${DRAW.wardrobe()}${DRAW.sofa()}</svg>`;
// что рисовать сначала: по названию и прайсу
const drawFor = (c) => {
  const n = String(c.name), all = [n, ...(c.services || []).slice(0, 12).map((x) => `${x.cat} ${x.name}`)].join(' ');
  if (/диван|кресл|мягк/i.test(n)) return 'sofa';
  if (/шкаф|купе|гардероб/i.test(n)) return 'wardrobe';
  if (/кухн/i.test(all)) return 'kitchen';
  return /диван|кресл|мягк/i.test(all) ? 'sofa' : /шкаф|гардероб|прихож/i.test(all) ? 'wardrobe' : 'kitchen';
};
const FRONTS = [['oak', 'Дуб', '#C99A5B'], ['walnut', 'Орех', '#7A3F1C'], ['graphite', 'Графит', '#4A4F55'], ['sage', 'Шалфей', '#8FA58A'], ['white', 'Белый', '#F7F7F4'], ['wine', 'Бордо', '#7D1F33']];

// вид из окна: дома, деревья и дорога
const VIEW = () =>
  svg('0 0 600 520', `<rect width="600" height="520" fill="#A9D3EA"/><circle cx="470" cy="96" r="44" fill="#FFF3B8"/><path d="M0 330q110-90 230-40t220-30 150 20v240H0z" fill="#7FB069"/><g fill="#F4E9DA"><path d="M60 210h110v170H60zM400 170h130v200H400z"/></g><path d="M48 210l67-60 67 60zM388 170h154v-16H388z" fill="#B5452C"/><g fill="#33506B">${range(6, (i) => `<path d="M${78 + (i % 2) * 44} ${232 + Math.floor(i / 2) * 44}h26v26h-26z"/>`)}${range(12, (i) => `<path d="M${416 + (i % 3) * 38} ${190 + Math.floor(i / 3) * 42}h22v24h-22z"/>`)}</g><path d="M0 390q300-70 600 0v130H0z" fill="#5C8F47"/><g fill="#2F6B3A"><circle cx="262" cy="318" r="56"/><circle cx="330" cy="344" r="42"/></g><path d="M256 360h12v60h-12zM325 376h10v44h-10z" fill="#5A3A22"/>`, 'wn-v');

export const HOME_PATTERN = {
  ceiling: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><g fill="none" stroke="var(--accent)" stroke-width="8"><path d="M40 40h320v320H40z"/><path d="M96 96h208v208H96z"/></g>`),
  furniture: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><g fill="var(--accent)" stroke="var(--ink)" stroke-width="4">${range(3, (r) => range(3, (i) => `<rect x="${i * 134 - 1}" y="${r * 134 - 1}" width="134" height="134"${(i + r) % 3 ? ' fill="var(--bg)"' : ''}/>`))}</g>`),
  repair: () => svg('0 0 400 400', range(9, (r) => range(5, (i) => `<rect x="${i * 100 - (r % 2 ? 50 : 0)}" y="${r * 46}" width="94" height="40" fill="${(i * 3 + r * 2) % 7 === 0 ? 'var(--accent)' : 'var(--surface)'}"/>`))),
  windows: VIEW,
};

// комната без фотографии: окно и диван плоскими пятнами
const ROOM = () => svg('0 0 600 380', `<rect width="600" height="380" fill="var(--surface)"/><path d="M70 70h150v170H70z" fill="var(--bg)" stroke="var(--ink)" stroke-width="5"/><path d="M145 70v170" stroke="var(--ink)" stroke-width="5"/><path d="M270 250a22 22 0 0 1 22-22h226a22 22 0 0 1 22 22v90H270z" fill="var(--accent)"/><path d="M296 276h218v44H296z" fill="var(--bg)"/><path d="M400 90h100v90H400z" fill="var(--muted)"/>`);

const ROOMS = [['living', 'Гостиная'], ['bed', 'Спальня'], ['kitchen', 'Кухня'], ['hall', 'Прихожая'], ['bath', 'Ванная']];

// ───────── каталог: плитки со снимками, остальное строками ─────────
export const HOME_SERVICES = {
  catalog(groups, X) {
    const price = (p) => esc(fmtPrice(p));
    return groups
      .map((g) => {
        const ph = g.items.filter((it) => it.photo), rest = g.items.filter((it) => !it.photo);
        return `<div class="ca" data-more>${g.cat ? `<h3 class="svc-cat">${esc(g.cat)}</h3>` : ''}<div>${ph.length ? `<ul class="ca-p">${ph.map((it, i) => `<li${i >= 9 ? ' class="svc-more"' : ''}><button type="button" ${X.act(it)}><span class="ph">${img(it.photo, it.name)}</span><span class="svc-n">${esc(it.name)}</span><span class="price">${price(it.price)}</span></button></li>`).join('')}</ul>` : ''}${rest.length ? `<ul>${rest.map((it, i) => `<li class="svc-row${i >= 10 ? ' svc-more' : ''}" ${X.act(it)} tabindex="0" role="button"><div class="svc-l"><span class="svc-n">${esc(it.name)}</span>${it.desc ? `<span class="svc-d">${esc(it.desc)}</span>` : ''}</div><span class="price">${price(it.price)}</span></li>`).join('')}</ul>` : ''}${ph.length > 9 || rest.length > 10 ? `<button class="btn ghost sm more-btn" type="button">Показать все, ${g.items.length}</button>` : ''}</div></div>`;
      })
      .join('');
  },
};

const NOTE = { note: 'Нажмите на строку, и она попадёт в заявку' };

export const HOME_LOOKS = {
  // Потолки: комната в перспективе. Полотно и свет переключаются, глянец отражает снимок
  ceiling: {
    t: NOTE,
    hero: (X) => {
      const wall = X.heroSrc ? img(X.heroSrc, X.c.name, { eager: true }) : ROOM();
      return `<section class="hero lk-ceil" data-optbox data-film="gloss" data-light="line"><div class="rm" aria-hidden="true"><div class="rm-b"><div class="rm-w">${wall}</div><div class="rm-c"><div class="rm-r">${X.heroSrc ? img(X.heroSrc, '', { eager: true }) : ROOM()}</div><i class="rm-line"></i><span class="rm-dots">${range(8, () => '<i></i>')}</span></div><div class="rm-l"></div><div class="rm-rt"></div><div class="rm-f"></div><svg class="rm-lamp" viewBox="0 0 100 100"><path d="M50 0v52" stroke="#29254A" stroke-width="2"/><path d="M2 98a48 48 0 0 1 96 0z" fill="#FFE58A" stroke="#29254A" stroke-width="2"/></svg></div></div>
<div class="wrap ce-o">${opts('film', 'Полотно', [['matte', 'Матовое'], ['satin', 'Сатиновое'], ['gloss', 'Глянцевое']], 'gloss')}${opts('light', 'Свет', [['line', 'Линии'], ['dots', 'Точки'], ['lamp', 'Люстра']], 'line')}${out('Попробуйте: выбор попадёт в заявку')}</div>
<div class="wrap">${title(X, 'ce-n', 150)}<div class="ce-g"><div>${tag(X)}${sub(X)}${actions(X)}</div>${facts(X)}</div></div></section>`;
    },
    css: () => `${OPT_CSS}
.rm{position:relative;height:min(62svh,640px);overflow:hidden;perspective:1000px;perspective-origin:50% 80%;background:var(--surface)}
.rm-b{position:absolute;left:20%;top:32%;width:60%;height:60%;transform-style:preserve-3d}
.rm-b>*{position:absolute}
.rm-w,.rm-c,.rm-f{left:0;width:100%}
.rm-w{inset:0;overflow:hidden}
.rm-w img,.rm-w .pt,.rm-r img,.rm-r .pt{width:100%;height:100%;object-fit:cover;display:block}
/* глубина 400 при перспективе 1000: ближний край комнаты ровно совпадает с краем экрана. Смотрим снизу, поэтому потолка видно больше, чем пола */
.rm-c{bottom:100%;height:400px;transform-origin:50% 100%;transform:rotateX(-90deg);background:#F4F2FA;overflow:hidden}
.rm-f{top:100%;height:400px;transform-origin:50% 0;transform:rotateX(90deg);background:color-mix(in srgb,var(--ink) 16%,var(--bg))}
.rm-l,.rm-rt{top:0;width:400px;height:100%;background:color-mix(in srgb,var(--ink) 30%,var(--bg))}
.rm-l{right:100%;transform-origin:100% 50%;transform:rotateY(90deg)}
.rm-rt{left:100%;transform-origin:0 50%;transform:rotateY(-90deg);background:color-mix(in srgb,var(--ink) 24%,var(--bg))}
.rm-r{position:absolute;inset:0;transform:scaleY(-1);opacity:0;transition:opacity .6s}
.rm-r img{object-position:50% 0}
[data-film=satin] .rm-r{opacity:.2;filter:blur(7px)}
[data-film=gloss] .rm-r{opacity:.62}
.rm-line{position:absolute;inset:16% 12%;border:9px solid #FFE58A;outline:2px solid #fff;opacity:0;transition:opacity .5s}
.rm-dots{position:absolute;inset:14% 10%;display:grid;grid-template-columns:repeat(4,1fr);place-items:center;opacity:0;transition:opacity .5s}
.rm-dots i{width:26px;height:26px;border-radius:50%;background:#FFE58A;border:4px solid #fff}
.rm-lamp{left:50%;top:0;width:clamp(64px,9vw,130px);margin-left:calc(clamp(64px,9vw,130px)/-2);transform:translateZ(150px);opacity:0;transition:opacity .5s}
[data-light=line] .rm-line,[data-light=dots] .rm-dots,[data-light=lamp] .rm-lamp{opacity:1}
.ce-o{display:flex;flex-wrap:wrap;align-items:center;gap:14px 40px;padding:20px 0;border-bottom:1px solid var(--line)}
.ce-o .op-o{margin-left:auto}
.ce-n{padding-top:clamp(24px,3.4vw,52px);line-height:1}
.ce-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin-top:clamp(20px,3vw,40px);padding-bottom:clamp(56px,7vw,104px)}
.sec-services .svc-board{columns:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,5vw,72px) var(--gap)}
.svc-board.one{grid-template-columns:minmax(0,1fr)!important}
.sec-services .svc-grp{margin:0}
.svc-cat{font-size:calc(clamp(24px,2.3vw,34px)*var(--fs));line-height:1.15;margin-bottom:14px}
.svc-row{padding:14px 0;border-top:1px solid var(--line);border-bottom:0}
.svc-grp .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(19px*var(--fs))}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.rm{height:44svh;perspective:700px}.rm-c,.rm-f{height:280px}.rm-l,.rm-rt{width:280px}.rm-line{border-width:6px}.rm-dots i{width:16px;height:16px;border-width:2px}.ce-g,.sec-services .svc-board{grid-template-columns:minmax(0,1fr)}.ce-o{display:grid}.op{display:grid}.ce-o .op-o{margin:0}.op-r{flex-wrap:nowrap}.op button{flex:1;justify-content:center;padding:0 10px;font-size:15px}}`,
  },

  // Мебель: чертёж с размерами, фасады красятся в выбранный цвет
  furniture: {
    t: NOTE,
    hero: (X) => {
      const kind = drawFor(X.c);
      return `<section class="hero lk-fur"><div class="wrap">${title(X, 'fu-n', 250)}<div class="fu${X.heroSrc ? '' : ' no-ph'}">${X.heroSrc ? pic(X, X.heroSrc, 'fu-ph', '', true) : ''}<div class="fu-t">${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div></div></div>
<div class="fu-b" data-optbox data-draw="${kind}" style="--pick:${FRONTS[0][2]}"><div class="wrap"><div class="fu-o">${opts('draw', 'Что делаем', [['kitchen', 'Кухня'], ['wardrobe', 'Шкаф'], ['sofa', 'Диван']], kind)}${opts('front', 'Цвет', FRONTS, 'oak', 'sw')}</div>${drawing()}${out('Примерьте цвет: выбор попадёт в заявку')}</div></div></section>`;
    },
    css: () => `${OPT_CSS}
.fu-n{padding-top:clamp(16px,2.4vw,36px);line-height:1}
.fu{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin:clamp(20px,3vw,40px) 0 clamp(48px,6vw,88px)}
.fu.no-ph{grid-template-columns:minmax(0,1fr)}
.fu-ph{border-radius:0;aspect-ratio:3/2}
.fu-t{display:flex;flex-direction:column}
.fu-t .fx{margin-top:auto;padding-top:28px}
.fu-b{background:var(--surface);padding:clamp(28px,3.4vw,52px) 0 clamp(24px,3vw,44px)}
.fu-o{display:flex;flex-wrap:wrap;justify-content:space-between;gap:16px 40px}
.fu-d{display:block;width:100%;height:auto;max-height:min(66svh,620px);margin:clamp(16px,2vw,32px) 0 8px;overflow:visible}
.fu-d .fr{fill:var(--pick);stroke:var(--ink);stroke-width:3;transition:fill .5s}
.fu-d text{font-family:var(--fb)}
.dr{display:none}
[data-draw=kitchen] .dr-kitchen,[data-draw=wardrobe] .dr-wardrobe,[data-draw=sofa] .dr-sofa{display:inline}
.op.sw .op-r{gap:4px}
.op.sw button{padding:0 14px 0 8px;border-color:transparent}
.op.sw i{width:28px;height:28px;border:1px solid var(--ink)}
.op.sw [aria-pressed=true]{background:none;color:inherit;border-color:var(--ink)}
.ca{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,9fr);gap:16px var(--gap);padding:clamp(24px,3vw,44px) 0;border-top:1px solid var(--ink)}
.ca .svc-cat{font-size:calc(clamp(26px,2.6vw,40px)*var(--fs));line-height:1.1}
.ca:not(:has(.svc-cat)){grid-template-columns:minmax(0,1fr)}
.ca-p{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px clamp(10px,1.4vw,20px)}
.ca-p+ul{margin-top:28px}
.ca-p li{border:0}
.ca-p button{display:grid;gap:4px;width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ca-p .ph{display:block;aspect-ratio:1;border-radius:0;margin-bottom:8px}
.ca-p button:hover .svc-n{text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.fu,.ca{grid-template-columns:minmax(0,1fr)}.fu-o,.op{display:grid}.op.sw .op-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.fu-d{width:150%;margin-left:-25%}.fu-b{overflow:hidden}.dim{display:none}.ca-p{grid-template-columns:repeat(2,minmax(0,1fr))}}`,
  },

  // Ремонт: план квартиры, на котором отмечают комнаты
  repair: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-rep"><div class="wrap">${title(X, 're-n', 260)}<div class="re"><div class="re-t">${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div>
<div class="re-b" data-optbox><p class="re-h">Где нужен ремонт?</p><div class="pl" role="group" aria-label="Комнаты" data-opts="rooms" data-multi>${ROOMS.map(([v, n]) => `<button type="button" class="pl-${v}" data-opt="${v}" data-name="${n}" aria-pressed="false">${n}</button>`).join('')}</div>${out('Нажмите на комнаты: они попадут в заявку')}</div></div></div>
${X.heroSrc ? pic(X, X.heroSrc, 're-ph', '', true) : `<div class="ph re-ph is-pt">${HOME_PATTERN.repair()}</div>`}</section>`,
    css: () => `${OPT_CSS}
.re-n{padding-top:clamp(16px,2.4vw,36px);line-height:.98}
.re{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);margin:clamp(24px,3vw,44px) 0 clamp(40px,5vw,72px)}
.re-t{display:flex;flex-direction:column}
.re-t .fx{margin-top:auto;padding-top:32px}
.re-h{font-size:18px;margin-bottom:12px}
.re-b .op-o{margin-top:12px}
/* стены это фон сетки, комнаты лежат на ней кнопками */
.pl{--w:clamp(6px,.7vw,10px);display:grid;grid-template-columns:5fr 3fr 4fr;grid-template-rows:5fr 2fr 4fr;gap:var(--w);padding:var(--w);background:var(--ink);aspect-ratio:3/2;grid-template-areas:"living living bed" "hall hall bed" "kitchen bath bath"}
.pl button{position:relative;display:flex;align-items:flex-end;padding:clamp(10px,1.1vw,18px);border:0;border-radius:0;background:var(--bg);color:var(--ink);font:inherit;font-size:clamp(15px,1.25vw,19px);text-align:left;cursor:pointer;transition:background-color .3s,color .3s}
.pl button:hover{background:var(--surface)}
.pl button:focus-visible{outline:3px solid var(--accent);outline-offset:-6px}
.pl [aria-pressed=true],.pl [aria-pressed=true]:hover{background:var(--accent);color:var(--on)}
.pl-living{grid-area:living}.pl-bed{grid-area:bed}.pl-hall{grid-area:hall}.pl-kitchen{grid-area:kitchen}.pl-bath{grid-area:bath}
/* дверные проёмы */
.pl button::after{content:"";position:absolute;background:inherit;z-index:1}
.pl-living::after,.pl-kitchen::after,.pl-bath::after{width:18%;height:calc(var(--w) + 1px);left:62%}
.pl-living::after{top:100%}
.pl-kitchen::after,.pl-bath::after{bottom:100%;left:30%}
.pl-bed::after{width:calc(var(--w) + 1px);height:12%;right:100%;top:52%}
.pl-hall::after{width:calc(var(--w) + 2px);height:52%;right:100%;top:24%}
.re-ph{border-radius:0;height:min(64svh,620px)}
.re-ph.is-pt{height:clamp(160px,20vw,300px)}
.re-ph .pt{width:100%;height:100%}
.split .svc-n{font-size:clamp(18px,1.5vw,21px)}
.split .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(18px,1.5vw,22px)*var(--fs))}
.split-g{border-top-width:3px}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.re{grid-template-columns:minmax(0,1fr)}.re-ph{height:44svh}.pl{aspect-ratio:1/1}}`,
  },

  // Окна: створки открываются по нажатию, число створок выбирают кнопками
  windows: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-win" data-optbox data-sash="two"><div class="wrap wn"><div class="wn-t">${title(X, '', 170)}${tag(X)}${sub(X)}${actions(X)}</div>
<div class="wn-r"><div class="wn-f">${VIEW()}<div class="wn-s">${range(3, (i) => `<button type="button" class="wn-g g${i + 1}${i === 1 ? ' open' : ''}" data-sash-b aria-label="Створка ${i + 1}: открыть или закрыть"><i></i></button>`)}</div><b class="wn-w"></b></div><div class="wn-p"></div></div>
<div class="wn-o">${opts('sash', 'Створки', [['one', 'Одна'], ['two', 'Две'], ['three', 'Три'], ['door', 'Балконный блок']], 'two')}${out('Нажмите на створку, она откроется. Выбор попадёт в заявку')}</div></div>
<div class="wrap">${facts(X, 'fx-row')}</div>${X.heroSrc ? pic(X, X.heroSrc, 'wn-ph', '', true) : ''}</section>`,
    css: () => `${OPT_CSS}
.wn{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(20px,2.4vw,36px) var(--gap);align-items:center;padding:clamp(20px,2.6vw,40px) 0 clamp(28px,3.4vw,52px)}
.wn-t .nm{line-height:1;margin-bottom:.3em}
.wn-r{position:relative;padding:0 3%}
.wn-f{position:relative;aspect-ratio:6/5;border:clamp(10px,1.1vw,16px) solid #fff;outline:2px solid var(--ink);perspective:1400px;background:#A9D3EA}
.wn-v{position:absolute;inset:0;width:100%;height:100%}
.wn-s{position:absolute;inset:0;display:flex;transform-style:preserve-3d}
.wn-g{position:relative;flex:1;min-width:0;padding:0;border:clamp(9px,1vw,15px) solid #fff;border-radius:0;background:rgba(255,255,255,.14);outline:1.5px solid var(--ink);outline-offset:-1px;cursor:pointer;transform-origin:0 50%;transition:transform .9s cubic-bezier(.22,.7,.2,1),background-color .4s}
.wn-g:focus-visible{outline:3px solid var(--accent)}
.wn-g i{position:absolute;right:calc(clamp(9px,1vw,15px)*-.8);top:50%;width:6px;height:44px;margin-top:-10px;border-radius:3px;background:var(--ink);transition:transform .5s;transform-origin:50% 8px}
.wn-g.tilt{transform:rotateX(-9deg);transform-origin:50% 100%}
.wn-g.tilt i{transform:rotate(180deg)}
.wn-g.open{transform:rotateY(-58deg)}
.wn-g.open i{transform:rotate(90deg)}
.wn-g.g2{transform-origin:100% 50%}
.wn-g.g2 i{right:auto;left:calc(clamp(9px,1vw,15px)*-.8)}
.wn-g.g2.open{transform:rotateY(58deg)}
.wn-g.g2.tilt{transform-origin:50% 100%}
[data-sash=one] .g1,[data-sash=one] .g3,[data-sash=two] .g3,[data-sash=door] .g3{display:none}
.wn-w{display:none;position:absolute;right:0;bottom:0;width:62%;height:36%;background:var(--surface);border:0;border-top:clamp(10px,1.1vw,16px) solid #fff;border-left:2px solid var(--ink)}
[data-sash=door] .wn-w{display:block}
[data-sash=door] .g1{flex:0 0 38%}
[data-sash=door] .g2{height:64%}
.wn-p{height:clamp(12px,1.3vw,18px);margin:2px -3% 0;background:#fff;outline:2px solid var(--ink)}
.wn-o{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 32px}
.wn-ph{border-radius:0;height:min(60svh,580px)}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:0 0 clamp(32px,4vw,56px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px;border-top:1px solid var(--ink)}
.tabs{gap:6px;margin-bottom:clamp(20px,2.4vw,36px)}
.svc-row{padding:17px 0}
.svc-row .svc-n{font-size:clamp(18px,1.6vw,22px)}
.svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(19px,1.6vw,23px)*var(--fs))}
.gl .ph,.ab-ph{border-radius:0;border:clamp(6px,.7vw,10px) solid #fff}
@media(max-width:760px){.wn{grid-template-columns:minmax(0,1fr)}.wn-o,.op{display:grid}.op-r{display:grid;grid-template-columns:1fr 1fr}.op button{justify-content:center}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);border-top:1px solid var(--line)}.wn-ph{height:44svh}}`,
  },
};
