// Лица ниш «дом и ремонт» (спокойный стиль). У каждой одна вещь, которую можно потрогать, и выбор уходит в заявку:
//   потолки — комната, где переключаются полотно и свет (глянец по-настоящему отражает снимок),
//   мебель — чертёж кухни, шкафа или дивана, который перекрашивается,
//   ремонт — план квартиры, где отмечают комнаты, окна — створки, которые открываются.
// Разметка выбора: [data-optbox] > [data-opts="ключ"] > button[data-opt], поведение в LOOK_SCRIPT (calm.js).
import { esc, img } from './html.js';
import { fmtPrice } from './defaults.js';
import { title, actions, facts, pic } from './calm.js';
import { BOARD_CSS, CATALOG_CSS } from './price-css.js';

export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
export const svg = (box, body, cls = '') => `<svg class="pt ${cls}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
export const tag = (X) => `<p class="tag">${esc(X.c.tagline)}</p>`;
export const sub = (X) => (X.c.sub ? `<p class="sub">${esc(X.c.sub)}</p>` : '');

// группа вариантов: [значение, подпись, цвет?]
export const opts = (key, label, list, on, cls = '', multi = false) =>
  `<div class="op ${cls}" role="group" aria-label="${esc(label)}" data-opts="${key}"${multi ? ' data-multi' : ''}><span class="op-l">${esc(label)}</span><div class="op-r">${list
    .map(([v, name, color]) => `<button type="button" data-opt="${v}" data-name="${esc(name)}"${color ? ` data-color="${color}"` : ''} aria-pressed="${multi ? on.includes(v) : v === on}">${color ? `<i style="background:${color}" aria-hidden="true"></i>` : ''}<span>${esc(name)}</span></button>`)
    .join('')}</div></div>`;
export const out = (text) => `<p class="op-o" data-opt-out aria-live="polite">${esc(text)}</p>`;

export const OPT_CSS = `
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
const VIEW = () => {
  const D = '#17301B';
  const pane = (x, y, w, h, lit) => `<path d="M${x} ${y}h${w}v${h}h-${w}z" fill="${lit ? '#FFDF8E' : '#3C5C78'}"/><path d="M${x} ${y}h${w}v${h * 0.36}l-${w} ${h * 0.34}z" fill="#fff" opacity="${lit ? 0.35 : 0.22}"/><path d="M${x - 2} ${y + h}h${w + 4}v3h-${w + 4}z" fill="#CDBBA2"/>`;
  const tree = (x, y, r) => `<ellipse cx="${x + r * 0.5}" cy="${y + r * 1.5}" rx="${r * 1.2}" ry="${r * 0.16}" fill="${D}" opacity=".22"/><path d="M${x - 5} ${y}h10l2 ${r * 1.5}h-14z" fill="#5A3A22"/><circle cx="${x}" cy="${y}" r="${r}" fill="#2F6B3A"/><circle cx="${x - r * 0.62}" cy="${y + r * 0.3}" r="${r * 0.62}" fill="#2F6B3A"/><circle cx="${x + r * 0.62}" cy="${y + r * 0.34}" r="${r * 0.6}" fill="#29603A"/><circle cx="${x - r * 0.24}" cy="${y - r * 0.24}" r="${r * 0.66}" fill="#4A8E4C"/><circle cx="${x - r * 0.36}" cy="${y - r * 0.42}" r="${r * 0.34}" fill="#7DB565"/>`;
  return svg('0 0 600 520', `<defs><linearGradient id="wn-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FBCE3"/><stop offset="1" stop-color="#E4F1F2"/></linearGradient><linearGradient id="wn-gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7DB15A"/><stop offset="1" stop-color="#477A3B"/></linearGradient></defs><rect width="600" height="520" fill="url(#wn-sky)"/><circle cx="486" cy="84" r="34" fill="#FFF7CF"/><g fill="#fff"><path d="M70 104a26 26 0 0 1 48-12 22 22 0 0 1 36 10 18 18 0 0 1 4 36H66a18 18 0 0 1 4-34z" opacity=".95"/><path d="M286 66a18 18 0 0 1 34-8 16 16 0 0 1 26 8 13 13 0 0 1 2 26h-64a13 13 0 0 1 2-26z" opacity=".8"/></g>
<g fill="#8FB6C4" opacity=".75"><path d="M186 226h34v140h-34zM226 196h42v170h-42zM274 240h30v126h-30zM310 212h36v154h-36zM352 252h28v114h-28zM548 226h52v140h-52z"/></g><path d="M0 330q110-90 230-40t220-30 150 20v240H0z" fill="#8FBC72"/><path d="M0 330q110-90 230-40t220-30 150 20v60H0z" fill="#fff" opacity=".12"/>
<path d="M60 210h110v178H60z" fill="#F7EEDF"/><path d="M140 210h30v178h-30z" fill="${D}" opacity=".12"/><path d="M48 210l67-60 67 60z" fill="#C04E33"/><path d="M115 150l67 60h-44z" fill="${D}" opacity=".2"/><path d="M60 210h110v9H60z" fill="${D}" opacity=".2"/><path d="M134 158h14v26h-14z" fill="#7E2F1C"/>${range(6, (i) => pane(76 + (i % 2) * 44, 232 + Math.floor(i / 2) * 44, 28, 28, i === 3))}
<path d="M400 170h130v212H400z" fill="#F2E3CF"/><path d="M496 170h34v212h-34z" fill="${D}" opacity=".13"/><path d="M390 156h150v16H390z" fill="#A9452C"/><path d="M400 172h130v8H400z" fill="${D}" opacity=".22"/>${range(12, (i) => pane(414 + (i % 3) * 38, 190 + Math.floor(i / 3) * 44, 25, 28, i === 4 || i === 9))}${range(2, (i) => `<path d="M408 ${268 + i * 88}h38v12h-38z" fill="#C04E33"/><path d="M411 ${268 + i * 88}v12M419 ${268 + i * 88}v12M427 ${268 + i * 88}v12M435 ${268 + i * 88}v12M443 ${268 + i * 88}v12" stroke="#fff" stroke-width="1.5" opacity=".6"/>`)}
<path d="M0 390q300-70 600 0v130H0z" fill="url(#wn-gr)"/>${tree(262, 330, 54)}${tree(346, 352, 38)}${tree(34, 372, 32)}<path d="M600 424q-220-10-330 96h150q60-60 180-66z" fill="#D9CFBA"/><path d="M600 454q-120 6-180 66h26q60-50 154-54z" fill="${D}" opacity=".16"/><g fill="none" stroke="${D}" stroke-width="3" stroke-linecap="round" opacity=".3"><path d="M90 456q-3-12-9-17M90 456q0-12 2-22M90 456q4-10 10-15M196 486q-4-14-11-20M196 486q0-14 2-26M196 486q5-12 12-18M540 494q-4-14-11-20M540 494q0-14 2-26M540 494q5-12 12-18"/></g>`, 'wn-v');
};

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
    // цена не рвётся посреди числа
const price = (p) => esc(fmtPrice(p)).replace(/(\d) (?=\d{3}(?!\d))/g, '$1&nbsp;').replace(/ ₽/g, '&nbsp;₽');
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
.ce-o{display:flex;flex-wrap:wrap;align-items:center;gap:14px 40px;padding:20px 0 0}
.ce-o .op-o{margin-left:auto}
.ce-n{padding-top:clamp(24px,3.4vw,52px);line-height:1}
.ce-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);margin-top:clamp(20px,3vw,40px);padding-bottom:clamp(56px,7vw,104px)}
${BOARD_CSS}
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
.op.sw i{flex:none;width:28px;height:28px;border:1px solid var(--ink)}
.op.sw [aria-pressed=true]{background:none;color:inherit;border-color:var(--ink)}
${CATALOG_CSS}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.fu,.ca{grid-template-columns:minmax(0,1fr)}.fu-o,.op{display:grid}.op.sw .op-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.fu-d{width:150%;max-width:none;margin-left:-25%}.fu-b{overflow:hidden}.dim{display:none}.ca-p{grid-template-columns:repeat(2,minmax(0,1fr))}}`,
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
.wn-f{position:relative;aspect-ratio:6/5;border:clamp(10px,1.1vw,16px) solid;border-color:#fff #EDF1EC #E1E7E0 #F8FAF7;outline:1.5px solid color-mix(in srgb,var(--ink) 55%,transparent);perspective:1400px;background:#A9D3EA}
.wn-f::before{content:"";position:absolute;inset:0;z-index:0;background:linear-gradient(rgba(16,36,15,.34),transparent 9%),linear-gradient(90deg,rgba(16,36,15,.24),transparent 6%)}
.wn-v{z-index:-1}
.wn-f{isolation:isolate}
.wn-v{position:absolute;inset:0;width:100%;height:100%}
.wn-s{position:absolute;inset:0;display:flex;transform-style:preserve-3d}
.wn-g{position:relative;flex:1;min-width:0;padding:0;border:clamp(9px,1vw,15px) solid;border-color:#fff #F1F4F0 #E4E9E3 #FBFCFA;border-radius:0;background:linear-gradient(118deg,rgba(255,255,255,.34) 0 18%,rgba(255,255,255,.08) 18% 30%,rgba(255,255,255,.26) 30% 36%,rgba(255,255,255,.08) 36%);outline:1px solid color-mix(in srgb,var(--ink) 50%,transparent);outline-offset:-1px;cursor:pointer;transform-origin:0 50%;transition:transform .9s cubic-bezier(.22,.7,.2,1),background-color .4s}
.wn-g:focus-visible{outline:3px solid var(--accent)}
.wn-g i{position:absolute;right:calc(clamp(9px,1vw,15px)*-.8);top:50%;width:7px;height:44px;margin-top:-10px;border-radius:4px;background:linear-gradient(90deg,#8E9A92,#3B463F);transition:transform .5s;transform-origin:50% 8px}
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
.wn-p{height:clamp(12px,1.3vw,18px);margin:2px -3% 0;background:linear-gradient(#fff,#DCE3DA);outline:1.5px solid color-mix(in srgb,var(--ink) 45%,transparent)}
.wn-p::after{content:"";display:block;height:14px;margin:0 2%;transform:translateY(clamp(12px,1.3vw,18px));background:linear-gradient(rgba(16,36,15,.26),transparent)}
.wn-o{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 32px}
.wn-ph{border-radius:0;height:min(60svh,580px)}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:0 0 clamp(32px,4vw,56px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px}
.tabs{gap:6px;margin-bottom:clamp(20px,2.4vw,36px)}
.svc-row{padding:14px 0}
.svc-row .svc-n{font-size:clamp(18px,1.6vw,22px)}
.svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(19px,1.6vw,23px)*var(--fs))}
.gl .ph,.ab-ph{border-radius:0;border:clamp(6px,.7vw,10px) solid #fff}
@media(max-width:760px){.wn{grid-template-columns:minmax(0,1fr)}.wn-o,.op{display:grid}.op-r{display:grid;grid-template-columns:1fr 1fr}.op button{justify-content:center}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}.wn-ph{height:44svh}}`,
  },
};
