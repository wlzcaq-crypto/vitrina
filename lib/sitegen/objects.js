// Предметы ниши, нарисованные SVG: бритва и ножницы у барбершопа, флакон лака у маникюра и т.д.
// Цвета из палитры сайта. Используются на первом экране без фото, в блоке «Почему мы» и у позиций меню без фото.
// Чистый ESM без зависимостей: модуль грузится и в Node, и в браузере (конструктор).

let uid = 0;

// Шестерёнка: n зубьев, внешний и внутренний радиус
function gear(cx, cy, R, r, n) {
  const pts = [];
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2;
    const rad = i % 4 < 2 ? R : r;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)} ${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

// Колосок: стебель и зёрна попарно
function wheat(x, y, len, ang, col, ink) {
  let g = `<path d="M0 0V${-len}" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
  for (let i = 0; i < 6; i++) {
    const yy = -len * 0.38 - i * (len * 0.1);
    g += `<ellipse cx="-9" cy="${yy}" rx="7" ry="15" transform="rotate(-28 -9 ${yy})" fill="${col}" stroke="${ink}" stroke-width="2"/>`;
    g += `<ellipse cx="9" cy="${yy - 6}" rx="7" ry="15" transform="rotate(28 9 ${yy - 6})" fill="${col}" stroke="${ink}" stroke-width="2"/>`;
  }
  g += `<ellipse cx="0" cy="${-len * 0.38 - 6 * len * 0.1 - 4}" rx="6" ry="14" fill="${col}" stroke="${ink}" stroke-width="2"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${ang})">${g}</g>`;
}

// Тело предмета в координатах 400×400
function body(kind, p) {
  const { ink, accent, deep, surface, soft } = p;
  const sw = 'stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
  switch (kind) {
    case 'barber': {
      // ножницы (два лезвия и кольца) и открытая опасная бритва поперёк
      const half = `<path d="M196 214L318 60Q330 58 330 70L214 224Z" fill="${surface}" stroke="${ink}" ${sw}/>
<path d="M205 219L322 68" stroke="${ink}" stroke-width="1.5" opacity=".35"/>
<path d="M200 220L146 276" stroke="${ink}" stroke-width="16" stroke-linecap="round"/>
<circle cx="122" cy="302" r="34" fill="none" stroke="${accent}" stroke-width="13"/>
<circle cx="122" cy="302" r="34" fill="none" stroke="${ink}" stroke-width="2.5" opacity=".5"/>`;
      return `<g transform="rotate(-8 200 200)">${half}<g transform="translate(400 0) scale(-1 1)">${half}</g>
<circle cx="200" cy="216" r="11" fill="${accent}" stroke="${ink}" stroke-width="3"/><circle cx="200" cy="216" r="3" fill="${ink}"/></g>
<g transform="rotate(-14 210 330)">
<rect x="40" y="318" width="190" height="30" rx="15" fill="${ink}"/>
<path d="M58 333H212" stroke="${accent}" stroke-width="2" opacity=".7" stroke-dasharray="2 10"/>
<circle cx="226" cy="333" r="6" fill="${accent}"/>
<path d="M226 320L356 304Q378 304 376 322Q372 344 350 350L226 346Z" fill="${surface}" stroke="${ink}" ${sw}/>
<path d="M232 344L352 348" stroke="${accent}" stroke-width="3"/></g>`;
    }
    case 'nails': {
      // флакон лака с кисточкой и пилка
      return `<g transform="rotate(16 300 220)">
<rect x="282" y="70" width="34" height="270" rx="17" fill="${soft}" stroke="${ink}" ${sw}/>
<path d="M290 110V300M299 110V300M308 110V300" stroke="${ink}" stroke-width="1.5" opacity=".25" stroke-dasharray="3 5"/></g>
<rect x="160" y="52" width="66" height="112" rx="10" fill="${ink}"/>
<path d="M172 64V152" stroke="${surface}" stroke-width="5" stroke-linecap="round" opacity=".35"/>
<rect x="150" y="160" width="86" height="22" rx="6" fill="${deep}" stroke="${ink}" stroke-width="3"/>
<path d="M120 214Q120 182 152 182H234Q266 182 266 214V318Q266 352 232 352H154Q120 352 120 318Z" fill="${accent}" stroke="${ink}" ${sw}/>
<path d="M140 210Q140 200 152 200" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".55" fill="none"/>
<rect x="138" y="228" width="14" height="90" rx="7" fill="#fff" opacity=".3"/>
<path d="M88 112Q74 136 88 148Q102 136 88 112Z" fill="${accent}" stroke="${ink}" stroke-width="3"/>
<path d="M62 190Q52 206 62 214Q72 206 62 190Z" fill="${accent}" stroke="${ink}" stroke-width="2.5" opacity=".8"/>`;
    }
    case 'beauty': {
      // фен и круглая брашинг-расчёска
      return `<g transform="rotate(-6 200 200)">
<path d="M304 132Q330 140 360 128M308 150Q336 152 368 150M304 168Q330 162 360 174" stroke="${ink}" stroke-width="3" stroke-linecap="round" opacity=".4" fill="none"/>
<path d="M168 190L188 330Q190 344 204 344H214Q228 344 226 330L214 190Z" fill="${ink}"/>
<rect x="196" y="230" width="12" height="28" rx="6" fill="${accent}"/>
<path d="M130 100H262Q286 100 286 124V178Q286 200 262 200H130Z" fill="${accent}" stroke="${ink}" ${sw}/>
<rect x="282" y="114" width="26" height="72" rx="8" fill="${deep}" stroke="${ink}" stroke-width="3"/>
<circle cx="126" cy="150" r="56" fill="${surface}" stroke="${ink}" ${sw}/>
<circle cx="126" cy="150" r="38" fill="none" stroke="${ink}" stroke-width="2.5" opacity=".5"/>
<path d="M98 150H154M126 122V178M106 130L146 170M146 130L106 170" stroke="${ink}" stroke-width="2.5" opacity=".45"/>
<path d="M150 116H260" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".35"/></g>
<g transform="rotate(24 320 300)">
<rect x="306" y="300" width="22" height="96" rx="11" fill="${deep}"/>
<rect x="296" y="196" width="42" height="108" rx="12" fill="${surface}" stroke="${ink}" stroke-width="3.5"/>
<path d="M290 212H344M290 230H344M290 248H344M290 266H344M290 284H344" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 8"/></g>`;
    }
    case 'cafe': {
      // чашка на блюдце, пар и зёрна
      const bean = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse rx="15" ry="21" fill="${deep}" stroke="${ink}" stroke-width="2.5"/><path d="M0 -18Q-7 0 0 18" stroke="${surface}" stroke-width="2.5" fill="none" opacity=".7"/></g>`;
      return `<path d="M164 52Q148 74 164 94T164 136M204 40Q188 64 204 86T204 132M244 52Q228 74 244 94T244 136" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none" opacity=".4"/>
<ellipse cx="200" cy="318" rx="156" ry="34" fill="${surface}" stroke="${ink}" ${sw}/>
<ellipse cx="200" cy="312" rx="96" ry="16" fill="none" stroke="${ink}" stroke-width="2.5" opacity=".35"/>
<path d="M296 196Q352 190 350 230Q348 268 288 262" fill="none" stroke="${ink}" stroke-width="22" stroke-linecap="round"/>
<path d="M296 196Q352 190 350 230Q348 268 288 262" fill="none" stroke="${accent}" stroke-width="12" stroke-linecap="round"/>
<path d="M92 166H308V214Q308 306 200 306Q92 306 92 214Z" fill="${accent}" stroke="${ink}" ${sw}/>
<ellipse cx="200" cy="166" rx="108" ry="22" fill="${deep}" stroke="${ink}" ${sw}/>
<path d="M164 164Q200 150 236 166Q200 176 164 164Z" fill="${surface}" opacity=".55"/>
<path d="M118 200Q118 262 160 286" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".35"/>
${bean(58, 352, -30)}${bean(344, 360, 40)}${bean(80, 300, 20)}`;
    }
    case 'bakery': {
      // круассан из сегментов и колоски
      const seg = (cx, cy, rx, ry, a) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${cx} ${cy})" fill="${accent}" stroke="${ink}" ${sw}/>`;
      const lines = (cx, cy, a) => `<path d="M${cx - 6} ${cy - 30}Q${cx + 6} ${cy} ${cx - 6} ${cy + 30}" transform="rotate(${a} ${cx} ${cy})" stroke="${deep}" stroke-width="3" fill="none" opacity=".6"/>`;
      return `${wheat(282, 196, 160, 12, soft, ink)}${wheat(306, 222, 130, 26, soft, ink)}
<ellipse cx="190" cy="330" rx="150" ry="18" fill="${ink}" opacity=".12"/>
${seg(66, 262, 30, 50, 40)}${seg(312, 262, 30, 50, -40)}
${seg(104, 230, 38, 64, 28)}${seg(274, 230, 38, 64, -28)}
${seg(150, 210, 44, 76, 12)}${seg(228, 210, 44, 76, -12)}
${seg(190, 204, 50, 86, 0)}
${lines(104, 230, 28)}${lines(150, 210, 12)}${lines(190, 204, 0)}${lines(228, 210, -12)}${lines(274, 230, -28)}
<path d="M160 150Q190 136 220 150" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".4"/>`;
    }
    case 'fitness': {
      // гиря и гантель
      return `<path d="M120 176Q112 64 200 64Q288 64 280 176" fill="none" stroke="${ink}" stroke-width="40" stroke-linecap="round"/>
<path d="M120 176Q112 64 200 64Q288 64 280 176" fill="none" stroke="${deep}" stroke-width="28" stroke-linecap="round"/>
<path d="M140 110Q160 84 200 82" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".3" fill="none"/>
<path d="M200 150C292 150 322 214 314 262C306 318 266 340 200 340C134 340 94 318 86 262C78 214 108 150 200 150Z" fill="${ink}"/>
<path d="M200 164C280 164 306 220 298 262C292 306 258 326 200 326" stroke="${accent}" stroke-width="4" fill="none" opacity=".6"/>
<rect x="150" y="226" width="100" height="56" rx="12" fill="${accent}"/>
<text x="200" y="266" text-anchor="middle" font-family="var(--fd),sans-serif" font-weight="700" font-size="34" fill="${p.bg || deep}">24</text>
<path d="M116 210Q110 250 130 290" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".2"/>
<g transform="rotate(-18 320 350)">
<rect x="262" y="340" width="120" height="12" rx="6" fill="${ink}"/>
<rect x="270" y="318" width="22" height="56" rx="6" fill="${accent}" stroke="${ink}" stroke-width="3"/>
<rect x="352" y="318" width="22" height="56" rx="6" fill="${accent}" stroke="${ink}" stroke-width="3"/></g>`;
    }
    case 'yoga': {
      // лотос и скрученный коврик
      const petal = (a, h, f, o = 1) => `<path d="M200 300Q${200 - h * 0.36} ${300 - h * 0.55} 200 ${300 - h}Q${200 + h * 0.36} ${300 - h * 0.55} 200 300Z" transform="rotate(${a} 200 300)" fill="${f}" stroke="${ink}" ${sw} opacity="${o}"/>`;
      return `<path d="M60 330Q130 312 200 330T340 330M90 356Q145 342 200 356T310 356" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".35"/>
${petal(-72, 150, soft)}${petal(72, 150, soft)}${petal(-46, 190, surface)}${petal(46, 190, surface)}${petal(-20, 220, accent, 0.85)}${petal(20, 220, accent, 0.85)}${petal(0, 240, accent)}
<path d="M200 296V100" stroke="${deep}" stroke-width="2.5" opacity=".5"/>
<circle cx="200" cy="40" r="10" fill="${accent}"/>
<circle cx="120" cy="70" r="5" fill="${accent}" opacity=".5"/><circle cx="290" cy="90" r="7" fill="${accent}" opacity=".4"/>`;
    }
    case 'auto': {
      // шестерня, гаечный ключ и отвёртка крест-накрест
      const m = `wm${++uid}`;
      return `<defs><mask id="${m}" maskUnits="userSpaceOnUse" x="-20" y="140" width="140" height="120"><rect x="-20" y="140" width="140" height="120" fill="#fff"/><rect x="-20" y="188" width="48" height="24" rx="4" fill="#000"/></mask></defs>
<path d="${gear(200, 200, 140, 116, 14)}" fill="${soft}" stroke="${ink}" stroke-width="3" opacity=".9"/>
<circle cx="200" cy="200" r="70" fill="none" stroke="${ink}" stroke-width="3" opacity=".35"/>
<g transform="rotate(-42 200 200)">
<rect x="70" y="184" width="240" height="32" rx="16" fill="${surface}" stroke="${ink}" ${sw}/>
<path d="M96 200H286" stroke="${ink}" stroke-width="2" opacity=".3"/>
<g mask="url(#${m})"><circle cx="44" cy="200" r="48" fill="${surface}" stroke="${ink}" ${sw}/></g>
<path d="M-4 186H22Q30 186 30 194V206Q30 214 22 214H-4" fill="none" stroke="${ink}" ${sw}/>
<circle cx="330" cy="200" r="40" fill="${surface}" stroke="${ink}" ${sw}/>
<path d="${gear(330, 200, 20, 15, 6)}" fill="${soft}" stroke="${ink}" stroke-width="3"/></g>
<g transform="rotate(42 200 200)">
<rect x="40" y="180" width="120" height="40" rx="18" fill="${accent}" stroke="${ink}" ${sw}/>
<path d="M66 186V214M86 186V214M106 186V214M126 186V214" stroke="${ink}" stroke-width="2.5" opacity=".35"/>
<rect x="158" y="192" width="16" height="16" rx="3" fill="${deep}"/>
<rect x="172" y="195" width="170" height="10" fill="${ink}"/>
<path d="M342 192L372 198V202L342 208Z" fill="${ink}"/></g>`;
    }
    default: {
      // календарь с отметкой и часы
      return `<rect x="70" y="90" width="230" height="230" rx="26" fill="${surface}" stroke="${ink}" ${sw}/>
<path d="M70 150H300" stroke="${ink}" stroke-width="4"/>
<rect x="70" y="90" width="230" height="60" rx="26" fill="${accent}"/><rect x="70" y="124" width="230" height="26" fill="${accent}"/>
<path d="M70 150H300" stroke="${ink}" stroke-width="4"/>
<path d="M120 70V112M250 70V112" stroke="${ink}" stroke-width="12" stroke-linecap="round"/>
${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => `<rect x="${96 + q * 48}" y="${170 + r * 34}" width="26" height="18" rx="5" fill="${r === 2 && q === 1 ? accent : soft}"/>`).join('')).join('')}
<circle cx="300" cy="290" r="64" fill="${deep}" stroke="${ink}" ${sw}/>
<path d="M300 250V292L326 306" stroke="${surface}" stroke-width="9" stroke-linecap="round" fill="none"/>`;
    }
  }
}

// Предмет целиком: квадратный SVG
// Объём: мягкий блик сверху-слева и тень (свет фильтром SVG, работает на любой палитре)
function bevel(id) {
  return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="125%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="7" result="b"/>
<feSpecularLighting in="b" surfaceScale="5" specularConstant=".85" specularExponent="18" lighting-color="#ffffff" result="s"><feDistantLight azimuth="225" elevation="42"/></feSpecularLighting>
<feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
<feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".6" k4="0" result="lit"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="9" result="sh"/><feOffset in="sh" dx="6" dy="14" result="sh2"/>
<feColorMatrix in="sh2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .28 0" result="sh3"/>
<feMerge><feMergeNode in="sh3"/><feMergeNode in="lit"/></feMerge></filter>`;
}

export function objectSvg(kind, p, { cls = 'obj', label = '' } = {}) {
  if (kind === 'barber') return scissors3d(p, { cls: `${cls} sc3d` });
  const id = `bv${++uid}`;
  return `<svg class="${cls}" viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><defs>${bevel(id)}</defs><g filter="url(#${id})">${body(kind, p)}</g></svg>`;
}

// Сцена для первого экрана без фото: тон палитры, круг-подложка и предмет
export function objectScene(kind, p, variant = 0) {
  const id = `os${++uid}`;
  const flip = variant % 2 === 1;
  const dots = Array.from({ length: 7 }, (_, i) => `<circle cx="${(flip ? 740 - i * 60 : 60 + i * 60)}" cy="${560 - (i % 3) * 18}" r="${3 + (i % 3)}" fill="${p.ink}" opacity=".18"/>`).join('');
  return `<svg viewBox="0 0 800 640" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><radialGradient id="${id}" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.soft}"/></radialGradient></defs>
<rect width="800" height="640" fill="url(#${id})"/>
<circle cx="${flip ? 330 : 470}" cy="320" r="250" fill="${p.surface}" opacity=".7"/>
<circle cx="${flip ? 330 : 470}" cy="320" r="250" fill="none" stroke="${p.ink}" stroke-width="1.5" opacity=".15"/>
<circle cx="${flip ? 330 : 470}" cy="320" r="285" fill="none" stroke="${p.ink}" stroke-width="1" stroke-dasharray="2 9" opacity=".25"/>
${dots}
<defs>${bevel(id + 'b')}</defs>
<g transform="translate(${flip ? 130 : 270} 120)" filter="url(#${id}b)">${body(kind, p)}</g>
</svg>`;
}

// ───────── маленькие значки для позиций меню без фото ─────────
const G = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
const GLYPHS = {
  cup: `<path d="M5 9h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.6 1 .6 1.6 0 3M11 3.5c-.6 1 .6 1.6 0 3M4 21h14"/>`,
  croissant: `<path d="M3.5 15.5C4 10 8 6.5 12 6.5s8 3.5 8.5 9c-1.8.4-3-.2-3.8-1.4-1 1.6-2.8 2.4-4.7 2.4s-3.7-.8-4.7-2.4c-.8 1.2-2 1.8-3.8 1.4Z"/><path d="M9.5 8l1 6M14.5 8l-1 6"/>`,
  loaf: `<path d="M4 18v-6a8 5 0 0 1 16 0v6Z"/><path d="M8 9.5l2 3M12 8.5l2 3M16 9.5l1.4 2.2M4 18h16"/>`,
  cake: `<path d="M4 20h16v-8H4ZM4 15c2 1.2 3.5 1.2 5.3 0s3.5-1.2 5.4 0 3.4 1.2 5.3 0M8 12V9M12 12V9M16 12V9"/><path d="M8 6.5v.5M12 6v.5M16 6.5v.5"/>`,
  bowl: `<path d="M3 11h18a9 7 0 0 1-18 0ZM8 20h8M9 4c-.7 1 .7 2 0 3M13 4c-.7 1 .7 2 0 3"/>`,
  glass: `<path d="M6 3h12l-1.5 17a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1ZM6.5 9h11M13 3l3-2"/>`,
  leaf: `<path d="M5 19C5 10 10 5 20 4c0 10-5 15-14 15ZM5 19l8-8"/>`,
  plate: `<circle cx="13" cy="12" r="7"/><circle cx="13" cy="12" r="3.5"/><path d="M3 4v5a1.5 1.5 0 0 0 3 0V4M4.5 9v11"/>`,
  swirl: `<circle cx="12" cy="12" r="8.5"/><path d="M12 12a1.5 1.5 0 1 1 1.5 1.5 3.2 3.2 0 1 1-3.2-3.2 5 5 0 1 1-5 5"/>`,
  pie: `<path d="M3 14h18l-2 5H5ZM3 14a9 6 0 0 1 18 0M8 10l1.5 2M12 9v2.5M16 10l-1.5 2"/>`,
};
const GLYPH_RULES = [
  [/кофе|капуч|латте|раф|американо|эспрессо|флэт|какао|чай|глинтв|матча|cappucc|latte|coffee/i, 'cup'],
  [/круасс|слойк|синнабон|улитк/i, 'croissant'],
  [/пирог|киш|тарт|пицц|хачапур|пирож/i, 'pie'],
  [/хлеб|багет|чиабатт|батон|закваск|бриошь|булк|бейгл|фокачч/i, 'loaf'],
  [/торт|чизкейк|медовик|наполеон|эклер|десерт|пирожн|макарон|тирамису|мусс|кекс|маффин/i, 'cake'],
  [/суп|борщ|том ям|солянк|щи|уха|рамен|фо бо|каша|бульон/i, 'bowl'],
  [/лимонад|морс|сок|смузи|коктейл|вода|компот|милкшейк|пиво|вино/i, 'glass'],
  [/салат|боул|поке|овощ/i, 'leaf'],
  [/сырник|блин|оладь|вафл|печенье|пончик/i, 'swirl'],
];
export function glyphFor(name = '') {
  const hit = GLYPH_RULES.find(([re]) => re.test(name));
  return `<svg viewBox="0 0 24 24" ${G} aria-hidden="true">${GLYPHS[hit ? hit[1] : 'plate']}</svg>`;
}

// ───────── объёмные ножницы для барбершопа: металл, золотые кольца, щёлкают ─────────
// Половинки .sc-a и .sc-b вращаются вокруг винта (CSS в templates.js), блик бежит по металлу.
export function scissors3d(p = {}, { cls = 'sc3d' } = {}) {
  const id = `sc${++uid}`;
  const gold = p.accent || '#C9A25C';
  const half = (k) => `<g class="sc-${k}">
<path d="M204 262C176 306 152 334 128 352" stroke="url(#${id}m)" stroke-width="20" stroke-linecap="round" fill="none"/>
<path d="M204 262C176 306 152 334 128 352" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round" fill="none" transform="translate(-4 -3)"/>
<ellipse cx="106" cy="392" rx="50" ry="40" transform="rotate(-24 106 392)" fill="none" stroke="url(#${id}g)" stroke-width="18"/>
<ellipse cx="106" cy="392" rx="50" ry="40" transform="rotate(-24 106 392)" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2" />
<path d="M74 370Q96 350 128 360" transform="rotate(-24 106 392)" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M190 268C198 186 216 96 240 20C243 12 252 13 251 22C238 110 228 192 218 262Z" fill="url(#${id}b)" stroke="#2a2a2a" stroke-opacity=".6" stroke-width="1.5"/>
<path d="M217 258C227 190 236 112 248 26" stroke="#fff" stroke-opacity=".8" stroke-width="2" fill="none"/>
<path d="M196 250C204 182 220 100 240 30" stroke="#000" stroke-opacity=".18" stroke-width="3" fill="none"/>
</g>`;
  return `<svg class="${cls}" viewBox="0 0 400 480" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d7278"/><stop offset=".35" stop-color="#f4f6f8"/><stop offset=".55" stop-color="#b9bec4"/><stop offset="1" stop-color="#3c4046"/>
<animate attributeName="x1" values="-.6;.6;-.6" dur="5s" repeatCount="indefinite"/><animate attributeName="x2" values=".4;1.6;.4" dur="5s" repeatCount="indefinite"/></linearGradient>
<linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe3e7"/><stop offset=".5" stop-color="#8b9096"/><stop offset="1" stop-color="#4a4e53"/></linearGradient>
<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3cf"/><stop offset=".3" stop-color="${gold}"/><stop offset=".7" stop-color="#6b4f1d"/><stop offset="1" stop-color="${gold}"/></linearGradient>
<radialGradient id="${id}s" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fffbe9"/><stop offset=".5" stop-color="${gold}"/><stop offset="1" stop-color="#4b3612"/></radialGradient>
<radialGradient id="${id}h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${gold}" stop-opacity=".45"/><stop offset="1" stop-color="${gold}" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="200" cy="250" rx="190" ry="190" fill="url(#${id}h)"/>
<ellipse cx="200" cy="462" rx="120" ry="12" fill="#000" opacity=".35"/>
${half('a')}<g transform="translate(400 0) scale(-1 1)">${half('b')}</g>
<circle cx="200" cy="256" r="15" fill="url(#${id}s)" stroke="#3a2a10" stroke-width="2"/>
<path d="M192 256H208" stroke="#3a2a10" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}
