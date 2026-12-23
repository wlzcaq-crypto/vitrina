// Лица ниш из work-niches.js (спокойный стиль). У каждой одна вещь из её мира, которую можно потрогать, выбор уходит в заявку:
//   мастер — щиток: краны и автоматы, которые щёлкают, клининг — мутное стекло, его протирают ползунком,
//   полы — комната, где меняются раскладка и цвет, сад — участок, где сажают и листают времена года,
//   цветы — букет собирается по цветку, груминг — собака, которую стрижёт ползунок,
//   фото — видоискатель: резкость там, куда навели, баня — градусник и пар.
// Поведение общее: [data-optbox], [data-opts], [data-range], [data-focus] в LOOK_SCRIPT (calm.js).
import { esc, img } from './html.js';
import { title, actions, facts, pic } from './calm.js';
import { range, svg, tag, sub, opts, out, OPT_CSS } from './home-looks.js';
import { ORDER_CSS, ACC_CSS, ROWS_CSS, BOARD_CSS, CATALOG_CSS } from './price-css.js';

const NOTE = { note: 'Нажмите на строку, и она попадёт в заявку' };
const words = (c) => [c.name, c.kindLabel === 'Сантехник и электрик' ? '' : c.kindLabel, ...(c.services || []).slice(0, 40).map((x) => `${x.cat} ${x.name}`)].join(' ');
// ползунок: list — [до какого значения, слова], % в словах заменяется числом
export const slider = (name, label, [min, max, val, step = 1], list = [], more = '') =>
  `<input type="range" class="rg" min="${min}" max="${max}" value="${val}" step="${step}" aria-label="${esc(label)}" data-range="${name}" data-words="${esc(JSON.stringify(list))}" ${more}>`;

export const RANGE_CSS = `
.rg{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;background:none;color:inherit;cursor:grab}
.rg:active{cursor:grabbing}
.rg::-webkit-slider-runnable-track{height:4px;background:var(--ink)}
.rg::-moz-range-track{height:4px;background:var(--ink)}
.rg::-webkit-slider-thumb{-webkit-appearance:none;width:34px;height:34px;margin-top:-15px;border:4px solid var(--bg);border-radius:50%;background:var(--ink)}
.rg::-moz-range-thumb{width:26px;height:26px;border:4px solid var(--bg);border-radius:50%;background:var(--ink)}
.rg:focus-visible{outline:3px solid var(--ink);outline-offset:2px}`;

// ───────── мастер: щиток ─────────
const WATER = [['Капает кран'], ['Засор'], ['Течёт труба'], ['Унитаз'], ['Стиральная машина'], ['Бойлер']];
const POWER = [['Нет света'], ['Искрит розетка'], ['Выбивает автомат'], ['Люстра'], ['Старая проводка'], ['Электроплита']];
const valve = '<svg viewBox="0 -8 120 96" aria-hidden="true"><defs><linearGradient id="mr-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2AE80"/><stop offset=".28" stop-color="#C98A5C"/><stop offset="1" stop-color="#7E4A28"/></linearGradient><linearGradient id="mr-v" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#EE6E55"/><stop offset=".38" stop-color="#C5402B"/><stop offset="1" stop-color="#8A2413"/></linearGradient></defs><path d="M38 38h44v44H38z" rx="4" fill="url(#mr-m)"/><path d="M38 38h7v44h-7zM75 38h7v44h-7z" fill="#5E3519" opacity=".4"/><ellipse cx="66" cy="66" rx="19" ry="18" fill="#2A1509" opacity=".3"/><g class="vl"><path d="M51 60h18l5-50a14 14 0 0 0-28 0z" fill="url(#mr-v)"/><path d="M55 48l-3-36" stroke="#FFC4B4" stroke-width="3.5" stroke-linecap="round" opacity=".85"/><circle cx="60" cy="60" r="15" fill="#8F2A1B"/><path d="M47 54a15 15 0 0 1 24-5" fill="none" stroke="#E5745F" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="60" r="6" fill="#D9D5C8"/><path d="M56 60h8" stroke="#6F6A5C" stroke-width="2"/></g></svg>';
const breaker = '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="mr-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DFE6E2"/></linearGradient><linearGradient id="mr-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9BAB5"/><stop offset=".3" stop-color="#6B7D79"/><stop offset="1" stop-color="#3E4D4A"/></linearGradient></defs><path d="M16 9h96v112H16z" fill="#12312F" opacity=".16"/><path d="M12 4h96v112H12z" fill="url(#mr-p)" stroke="#9DAFAA" stroke-width="1.5"/><path d="M12 30h96M12 92h96" stroke="#C2CEC9" stroke-width="2"/><path d="M12 32h96M12 94h96" stroke="#fff" stroke-width="2"/><path d="M34 38h52v46H34z" fill="#16211F"/><path d="M34 38h52v5H34z" fill="#000" opacity=".5"/><g class="lv"><path d="M38 41h44v20H38z" fill="url(#mr-l)"/><path d="M38 41h44v2.5H38z" fill="#D5DFDB"/><path d="M46 49h28M46 54h28" stroke="#2D3937" stroke-width="2" opacity=".6"/></g><g fill="#C9D4D0" stroke="#8FA29C" stroke-width="1.5"><circle cx="60" cy="17" r="6"/><circle cx="60" cy="104" r="6"/></g><path d="M56 17h8M60 100v8" stroke="#5F716C" stroke-width="2"/></svg>';

// ───────── клининг: кухня, если нет фото ─────────
const KITCHEN = () => svg('0 0 1200 620', `<rect width="1200" height="620" fill="#DDF0F2"/><g stroke="#B9D9DD" stroke-width="3">${range(13, (i) => `<path d="M${i * 100} 0v400"/>`)}${range(5, (i) => `<path d="M0 ${i * 100}h1200"/>`)}</g><g fill="#3F8FA6">${[[1, 0], [4, 2], [8, 1], [10, 3], [2, 3], [7, 3]].map(([x, y]) => `<path d="M${x * 100 + 2} ${y * 100 + 2}h96v96h-96z"/>`).join('')}</g><path d="M430 40h300v250H430z" fill="#FFFFFF"/><path d="M448 58h124v214H448zM588 58h124v214H588z" fill="#8CC6E8"/><path d="M448 220q60-46 124-10v62H448zM588 214q70-40 124 6v52H588z" fill="#5FA463"/><rect y="400" width="1200" height="26" fill="#17275E"/><rect y="426" width="1200" height="194" fill="#FFFFFF"/><g fill="none" stroke="#17275E" stroke-width="3">${[0, 200, 400, 800, 1000].map((x) => `<path d="M${x} 430v190"/>`).join('')}<path d="M170 470v60M370 470v60M770 470v60M970 470v60M1170 470v60"/></g><path d="M470 400h230l-16 40H486z" fill="#C9D3DC"/><path d="M584 400v-92a34 34 0 0 1 68 0v22" fill="none" stroke="#7E8C99" stroke-width="14"/><path d="M860 400v-70h60v70zM872 330v-26h36v26z" fill="#F2B632"/><path d="M960 400c-14-40 10-58 26-60 26 4 40 26 26 60z" fill="#E2584A"/><path d="M120 400V300h110v100z" fill="#17275E"/><path d="M138 300v-28h74v28" fill="none" stroke="#17275E" stroke-width="10"/>`);
const SMUDGE = () => svg('0 0 1200 620', `<defs><filter id="cl-n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .011" numOctaves="5" seed="11"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .24  0 0 0 0 .14  2.6 1.2 0 0 -1.55"/></filter><filter id="cl-s"><feGaussianBlur stdDeviation="5"/></filter></defs><rect width="1200" height="620" filter="url(#cl-n)"/><g fill="none" stroke="#4A3B22" stroke-linecap="round" opacity=".42">${[[70, 0, 210, 5], [214, 60, 330, 4], [402, 0, 150, 6], [566, 120, 420, 4], [742, 0, 260, 7], [884, 40, 190, 4], [1010, 0, 380, 5], [1138, 90, 300, 4]].map(([x, y, h, w]) => `<path d="M${x} ${y}q${w} ${h * 0.4} 0 ${h}" stroke-width="${w}"/><circle cx="${x}" cy="${y + h}" r="${w * 0.9}" fill="#4A3B22" stroke="none"/>`).join('')}</g><g fill="none" stroke="#EDE6D2" stroke-width="15" stroke-linecap="round" opacity=".3" filter="url(#cl-s)">${[0, 26, 52, 78].map((d, i) => `<path d="M${780 + d} ${250 + i * 12}q90 60 70 ${190 - i * 14}"/>`).join('')}</g>`, 'sm');

// ───────── полы: три раскладки ─────────
// тон доски: та же краска, чуть темнее или светлее
const tone = (i) => ['#000000" fill-opacity="0', '#000000" fill-opacity=".09', '#FFFFFF" fill-opacity=".1', '#000000" fill-opacity=".17', '#FFFFFF" fill-opacity=".05'][(i * 7 + ((i * i) % 5)) % 5];
const plank = (x, y, w, h, i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--pick)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${tone(i)}" stroke="#1C1208" stroke-opacity=".42" stroke-width="1.6"/>`;
const FLOORS = {
  // ёлочка: доска W на 4W, период рисунка 8W
  herring() {
    const W = 34, n = 4, L = W * n;
    let s = '';
    for (let k = -n * 2; k < n * 4; k++) for (let m = -1; m < 2; m++) {
      const x = k * W + m * 2 * L, y = k * W, t = ((k % (2 * n)) + 2 * n) % (2 * n);
      s += plank(x, y, L, W, t) + plank(x + L, y + W - L, W, L, t + 9);
    }
    return [2 * L, 2 * L, s, 'rotate(45)'];
  },
  deck: () => [840, 280, range(5, (r) => range(3, (i) => plank(i * 420 - [0, 260, 120, 340, 190][r], r * 56, 420, 56, r * 5 + ((i + 2) % 2) * 3))), ''],
  tile: () => [240, 240, range(2, (r) => range(2, (i) => `<rect x="${i * 120}" y="${r * 120}" width="120" height="120" fill="${(i + r) % 2 ? 'var(--pick)' : '#EFEBE1'}" stroke="#1C1208" stroke-opacity=".5" stroke-width="3"/>`)), ''],
};
const floorSvg = (id) => {
  const [w, h, body, tr] = FLOORS[id]();
  return `<svg class="fp fp-${id}" width="100%" height="100%" aria-hidden="true"><defs><pattern id="fp-${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${tr ? ` patternTransform="${tr}"` : ''}>${body}</pattern></defs><rect width="100%" height="100%" fill="url(#fp-${id})"/></svg>`;
};
const WOODS = [['oak', 'Дуб', '#C68D4F'], ['walnut', 'Орех', '#75452A'], ['white', 'Белёный', '#DDD0BA'], ['grey', 'Серый', '#8F8E88'], ['clay', 'Терракот', '#B1532F'], ['black', 'Графит', '#3D4144']];

// ───────── сад ─────────
// Свет один, слева сверху: у каждого предмета светлый бок, тёмный бок и тень на земле вправо.
// Тени и блики это чёрный и белый поверх цвета, поэтому времена года перекрашивают всё сами.
const DARK = '#10240F';
const shade = (d, o = 0.14) => `<path d="${d}" fill="${DARK}" opacity="${o}"/>`;
const gleam = (d, o = 0.2) => `<path d="${d}" fill="#FFFBE0" opacity="${o}"/>`;
const ground = (x, y, rx, ry, o = 0.2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${DARK}" opacity="${o}"/>`;
const spruce = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${ground(34, 24, 96, 11)}<path d="M-7 0h14v26H-7z" fill="#5A3A22"/><path d="M0-190l44 76H26l38 62H40l46 62H-86l46-62h-24l38-62h-18z" fill="#2B5F47"/>${shade('M0-190l44 76H26l38 62H40l46 62H12Q30-60 0-190z', 0.24)}${gleam('M0-190l-44 76 34-14zM-26-114l-38 62 44-18zM-40-52l-46 62 62-20z', 0.13)}<path d="M-40-116q40 14 76 2M-60-54q60 18 116 2" fill="none" stroke="${DARK}" stroke-width="4" opacity=".28"/><path class="sn" d="M0-190l22 38c-16 10-28 10-44 0zM-26-114l26-10 26 10 18 30c-30 14-58 14-88 0zM-40-52h80l22 30c-40 16-84 16-124 0z" fill="#fff"/></g>`;
const bush = (x, y, k, i) => `<g transform="translate(${x} ${y}) scale(${k})">${ground(16, 2, 92, 11)}<path d="M-70 0c-14-34 8-58 32-56 6-30 58-34 68-2 30-8 52 26 38 58z" fill="var(--bush)"/>${shade('M-70 0c-4-10-5-20-3-29 30 22 100 20 140-14 6 12 7 28 1 43z', 0.2)}${gleam('M-62-34c4-14 16-22 26-20 8-24 44-30 58-8-30-4-46 8-52 22-12-6-24-4-32 6z', 0.16)}<g fill="none" stroke="${DARK}" stroke-width="3" stroke-linecap="round" opacity=".26"><path d="M-44-8q8-8 16 0M-14-28q8-8 16 0M22-10q8-8 16 0M32-38q7-7 14 0M-30-40q7-7 14 0"/></g><g class="bl" fill="${i % 2 ? '#D8345F' : '#F7F3FF'}">${[[-46, -22], [-20, -44], [8, -60], [34, -34], [-4, -20], [52, -16]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="8"/><circle cx="${a}" cy="${b}" r="2.6" fill="#FFD766"/>`).join('')}</g><path class="sn" d="M-54-34c10-18 26-20 32-18 12-22 44-22 54-2 14 0 24 6 28 16-40-10-76-10-114 4z" fill="#fff"/></g>`;
const crown = [[-70, -230, 66], [6, -286, 80], [84, -226, 64], [4, -206, 70]];
// листва: светлые мазки со стороны солнца, тёмные снизу справа
const leaves = range(46, (i) => { const [x, y, r] = crown[i % 4], q = i * 2.39996, d = (r - 14) * Math.sqrt(((i * 7) % 12 + 0.6) / 12), lx = x + Math.cos(q) * d, ly = y + Math.sin(q) * d, sun = lx - x + (ly - y) * 1.2 < 0; return `<path d="M${(lx - 9).toFixed(0)} ${ly.toFixed(0)}q9-11 18 0" stroke="${sun ? '#FFFBE0' : DARK}" opacity="${sun ? 0.34 : 0.26}"/>`; });
const tuft = (x, y, k = 1) => `<path d="M${x} ${y}q${-3 * k}-${12 * k}-${9 * k}-${17 * k}M${x} ${y}q0-${12 * k} ${2 * k}-${22 * k}M${x} ${y}q${4 * k}-${10 * k} ${10 * k}-${15 * k}"/>`;
const fence = (x, y, n) => `<g transform="translate(${x} ${y})">${ground(n * 9, 41, n * 9.6, 4, 0.14)}<path d="M-6 9h${n * 18}v5H-6zM-6 26h${n * 18}v5H-6z" fill="#E7DFCC"/>${range(n, (i) => `<path d="M${i * 18} 40V4l5-7 5 7v36z" fill="#FFFDF4"/><path d="M${i * 18 + 7} 40V0l3 4v36z" fill="${DARK}" opacity=".13"/>`)}</g>`;
const far = (list) => list.map(([x, y, r]) => `<path d="M${x - 2} ${y}h4v${r * 0.9}h-4z" fill="${DARK}" opacity=".3"/><circle cx="${x}" cy="${y - r * 0.5}" r="${r}" fill="var(--mid)"/><path d="M${x} ${y - r * 1.5}a${r} ${r} 0 0 1 0 ${r * 2}q${r * 0.7}-${r} 0-${r * 2}z" fill="${DARK}" opacity=".16"/>`).join('');
const STONES = [[1034, 342, 21, 5], [1006, 352, 24, 6], [976, 366, 30, 7], [1002, 374, 23, 6], [936, 384, 37, 9], [972, 396, 30, 8], [888, 408, 42, 11], [936, 420, 35, 10], [838, 438, 50, 13], [894, 450, 42, 12], [794, 472, 57, 15], [860, 488, 48, 14], [752, 512, 62, 18], [832, 532, 54, 16]];
const GARDEN = () => `<svg class="gd-s" viewBox="0 88 1440 472" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
<linearGradient id="gd-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBE0" stop-opacity=".3"/><stop offset=".45" stop-color="#FFFBE0" stop-opacity="0"/><stop offset="1" stop-color="${DARK}" stop-opacity=".3"/></linearGradient>
<linearGradient id="gd-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBE0" stop-opacity=".34"/><stop offset="1" stop-color="#FFFBE0" stop-opacity="0"/></linearGradient>
<radialGradient id="gd-c" cx=".3" cy=".22" r=".85"><stop offset="0" stop-color="#FFFBE0" stop-opacity=".36"/><stop offset=".5" stop-color="#FFFBE0" stop-opacity="0"/><stop offset="1" stop-color="${DARK}" stop-opacity=".34"/></radialGradient></defs>
<path d="M0 262q240-80 520-36t520-24 400 38v336H0z" fill="var(--far)"/><path d="M0 262q240-80 520-36t520-24 400 38v120H0z" fill="url(#gd-b)"/>
<g class="tf">${far([[448, 214, 13], [470, 218, 17], [498, 220, 12], [560, 226, 15], [588, 230, 20], [618, 230, 14], [792, 226, 12], [812, 224, 16], [1290, 224, 15], [1316, 228, 20], [1346, 230, 14]])}</g>
<path d="M0 306q300-70 620-30t820-34v200H0z" fill="var(--mid)"/><path d="M0 306q300-70 620-30t820-34v90H0z" fill="url(#gd-b)"/>
${fence(520, 296, 21)}
<g transform="translate(160 54) scale(.84)">${ground(1040, 343, 210, 13, 0.24)}<path d="M880 150h250v190H880z" fill="#FBF6E9"/><g stroke="#DDD1B6" stroke-width="2.5">${range(8, (i) => `<path d="M880 ${172 + i * 22}h250"/>`)}</g>${shade('M1096 150h34v190h-34z', 0.13)}${shade('M880 160h250v18l-250 6z', 0.2)}<path d="M874 330h262v12H874z" fill="#B9AE98"/>
<path d="M1060 74h30v66h-30z" fill="#8E3B26"/>${shade('M1078 74h12v66h-12z', 0.3)}<path d="M1055 68h40v10h-40z" fill="#5E2415"/><path d="M850 160l155-104 155 104z" fill="#A2452C"/>${shade('M1005 56l155 104h-104z', 0.26)}<g fill="none" stroke="#6E2C1C" stroke-width="2.5" opacity=".6">${range(5, (i) => `<path d="M${979 - i * 26} ${74 + i * 17.5}h${52 + i * 52}"/>`)}${range(14, (i) => { const r = i % 4; return `<path d="M${950 - r * 20 + (i * 47) % (100 + r * 44)} ${92 + r * 17.5}v17"/>`; })}</g><path d="M846 160h318v7H846z" fill="#5E2415"/><path class="sn" d="M850 160l155-104 155 104-30-6-26 4-32-8-36 8-40-8-34 8-38-6-40 8z" fill="#fff"/>
<path d="M904 190h82v78h-82z" fill="#FFFDF6"/><path d="M910 196h70v66h-70z" fill="#F4C55B"/><path d="M910 196h70v22l-70 30z" fill="#FFE9A6"/><path d="M914 200q14 30 2 58h-6v-62zM976 200q-14 30-2 58h6v-62z" fill="#fff" opacity=".8"/><path d="M945 196v66M910 229h70" fill="none" stroke="#FFFDF6" stroke-width="5"/><path d="M898 268h94v8h-94z" fill="#D9CDB2"/><path d="M902 276h86v16h-86z" fill="#8E3B26"/><g class="bl">${range(7, (i) => `<circle cx="${909 + i * 12}" cy="${273 - (i % 2) * 5}" r="6.5" fill="${['#D8345F', '#FFFFFF', '#FFC83D'][i % 3]}"/>`)}</g>
<path d="M1024 200h72v140h-72z" fill="#FFFDF6"/><path d="M1030 206h60v134h-60z" fill="#1F5A34"/><g fill="none" stroke="#153F24" stroke-width="3"><path d="M1039 216h18v44h-18zM1063 216h18v44h-18zM1039 270h18v58h-18zM1063 270h18v58h-18z"/></g><circle cx="1081" cy="276" r="4.5" fill="#F4C55B"/><path d="M1012 338h96v10h-96z" fill="#CFC4AC"/><path d="M1002 348h116v12h-116z" fill="#B9AE98"/><path d="M1112 226h12v16h-12z" fill="#22302F"/><path d="M1114 230h8v9h-8z" fill="#FFE9A6"/></g>
<path d="M0 346q360-64 760-22t680-18v274H0z" fill="var(--lawn)"/>
<g class="mow" fill="none" stroke="var(--mow)" stroke-width="26">${range(5, (i) => `<path d="M-20 ${392 + i * 52}q360-${60 - i * 6} 780-${20 - i * 2}t700-${16 - i}"/>`)}</g><path d="M0 346q360-64 760-22t680-18v274H0z" fill="url(#gd-a)"/>
<g data-k="path"><path d="M1026 336c20 0 44 2 50 2-6 66-140 88-168 224H652c40-132 288-126 374-226z" fill="#BFB49C"/><path d="M1076 338c-6 66-140 88-168 224h-26c26-128 160-156 178-224z" fill="${DARK}" opacity=".16"/>${STONES.map(([x, y, w, h], i) => `<ellipse cx="${x + 2}" cy="${y + 3}" rx="${w * 0.62}" ry="${h}" fill="${DARK}" opacity=".24"/><ellipse cx="${x}" cy="${y}" rx="${w * 0.62}" ry="${h}" fill="${['#E9E2D2', '#DDD4C0', '#F1EBDD'][i % 3]}"/>`).join('')}</g>
<g data-k="spruce">${spruce(716, 372, 0.72)}${spruce(1262, 384, 1.05)}${spruce(1362, 424, 1.36)}</g>
<g data-k="apple" transform="translate(246 446) scale(.9)"><ellipse cx="66" cy="4" rx="170" ry="17" fill="${DARK}" opacity=".22"/><path d="M-22 4c14-60 6-114-4-174l-56-60 10-8 54 48 4-66h14l2 62 52-54 10 8-56 70c-4 60-2 114 16 174-14-6-30-6-46 0z" fill="#6B4629"/><path d="M4-150c-2 60 2 110 20 154-10-4-18-6-24-5-4-60-4-100 4-149z" fill="${DARK}" opacity=".32"/><g fill="none" stroke="#4A2E19" stroke-width="2.5" opacity=".7"><path d="M-10-20c4-34 3-70 0-110M-4-50c3-20 2-40 1-60"/></g><g class="lf"><g fill="var(--leaf2)">${crown.map(([x, y, r]) => `<circle cx="${x + 6}" cy="${y + 12}" r="${r}"/>`).join('')}</g><g fill="var(--leaf)">${crown.map(([x, y, r]) => `<circle cx="${x - 5}" cy="${y - 5}" r="${r - 7}"/>`).join('')}</g><g fill="url(#gd-c)">${crown.map(([x, y, r]) => `<circle cx="${x}" cy="${y + 3}" r="${r}"/>`).join('')}</g><g fill="none" stroke-width="5" stroke-linecap="round">${leaves}</g></g><g class="bs" fill="#FFE3EC">${range(40, (i) => { const [x, y, r] = crown[i % 4], q = i * 2.4, d = (r - 12) * Math.sqrt(((i * 7) % 10 + 1) / 11); return `<circle cx="${(x - 3 + Math.cos(q) * d).toFixed(0)}" cy="${(y - 3 + Math.sin(q) * d).toFixed(0)}" r="${6 + (i % 3) * 2}"/>`; })}</g><g class="ap">${[[-92, -214], [-50, -264], [-10, -240], [28, -310], [62, -250], [104, -216], [20, -190], [-60, -190]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#C22F1B"/><circle cx="${x - 3}" cy="${y - 4}" r="3.5" fill="#FFC9B0"/>`).join('')}</g><path class="sn" d="M-84-236l-4-10 62 44-6 10zM-14-240h14v-16h-14zM52-242l10-8 8 8-56 66-6-10z" fill="#fff"/></g>
<g data-k="bush">${bush(610, 414, 0.74, 0)}${bush(486, 438, 0.95, 1)}${bush(404, 480, 1.08, 1)}</g>
<g data-k="bed">${ground(274, 560, 226, 16, 0.2)}<path d="M60 532c40-44 330-54 420-8 20 26-60 44-210 44S20 564 60 532z" fill="#5B3B24"/>${shade('M60 532c-20 22 60 36 210 36s230-18 210-44c-40 26-330 40-420 8z', 0.24)}<g class="tl">${range(16, (i) => `<g transform="translate(${96 + i * 24} ${522 + ((i * 5) % 3) * 11})"><path d="M0 0v-34M0-6c-10-4-12-14-12-20M0-4c10-4 12-12 12-18" stroke="#2F6B3A" stroke-width="4" fill="none"/><path d="M-9-34c-2-16 2-22 2-22l7 7 7-7s4 6 2 22c-4 8-14 8-18 0z" fill="${['#D8345F', '#FFC83D', '#F7F3FF', '#7A3FA0'][i % 4]}"/><path d="M2-32c4-8 4-16 3-22l2-2s4 6 2 22c-2 4-4 6-7 6z" fill="${DARK}" opacity=".2"/></g>`)}</g><path class="sn" d="M66 528c60-40 320-46 408-6-60 18-330 22-408 6z" fill="#fff"/></g>
<g class="tf" fill="none" stroke="${DARK}" stroke-width="3" stroke-linecap="round" opacity=".34">${[[34, 420, 0.8], [98, 474, 1.1], [540, 520, 1.3], [604, 470, 1], [690, 430, 0.7], [1010, 470, 1], [1090, 430, 0.8], [1120, 526, 1.3], [1216, 474, 1], [1300, 540, 1.4], [1398, 486, 1.1], [980, 540, 1.3]].map(([x, y, k]) => tuft(x, y, k)).join('')}</g></svg>`;

// ───────── цветы ─────────
const around = (n, f) => range(n, (i) => `<g transform="rotate(${((360 / n) * i).toFixed(1)})">${f(i)}</g>`);
const FLOWER = {
  rose: (k = 1) => `<g transform="scale(${k})"><circle r="46" fill="#8E1238"/>${around(5, () => '<path d="M-26-40c14-16 40-14 48 6 2 14-14 24-26 22s-26-14-22-28z" fill="#A91B48"/>')}<circle r="25" fill="#7A0B2E"/><path d="M-14-6c4-14 24-14 28 0 2 12-10 18-18 14s-6-14 2-14 8 8 3 8" fill="none" stroke="#D65B80" stroke-width="4" stroke-linecap="round"/><path d="M-32 14c12 22 48 24 62 0" fill="none" stroke="#D65B80" stroke-width="3" stroke-linecap="round"/></g>`,
  peony: (k = 1) => `<g transform="scale(${k})">${around(9, () => '<ellipse cy="-38" rx="22" ry="28" fill="#FFD3DA"/>')}${around(7, () => '<ellipse cy="-24" rx="17" ry="22" fill="#FFB6C4" stroke="#F58CA2" stroke-width="1.5"/>')}${around(5, () => '<ellipse cy="-11" rx="11" ry="14" fill="#FF9CB1" stroke="#EE7893" stroke-width="1.5"/>')}<circle r="7" fill="#FFD766"/></g>`,
  tulip: (k = 1) => `<g transform="scale(${k})"><path d="M-30 20C-42-14-32-46-24-54L-8-34 0-60 8-34l16-20c8 8 18 40 6 74-12 22-48 22-60 0z" fill="#FFC22E"/><path d="M0-60C-18-30-18 10 0 36 18 10 18-30 0-60z" fill="#FFD970"/></g>`,
  daisy: (k = 1) => `<g transform="scale(${k})">${around(14, () => '<ellipse cy="-30" rx="7.5" ry="20" fill="#FFFFFF" stroke="#DADFE8" stroke-width="1"/>')}<circle r="14" fill="#F2A900"/></g>`,
};
const at = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r})">${s}</g>`;
const stem = (x, y) => `<path d="M${x} ${y}Q${(x + 320) / 2 + (x - 320) * 0.18} ${(y + 560) / 2} 320 580" fill="none" stroke="#2F6B45" stroke-width="7"/>`;
const SPOTS = {
  euca: [[120, 190, -34], [512, 176, 32], [330, 70, 2], [70, 330, -58], [566, 318, 58]],
  lav: [[214, 92, -16], [438, 84, 18], [96, 258, -46], [548, 246, 46]],
  peony: [[232, 232, 0], [420, 250, 20], [320, 350, 40]],
  rose: [[322, 176, 0], [160, 318, 0], [486, 344, 0], [404, 402, 0]],
  tulip: [[262, 132, -10], [400, 142, 12], [110, 252, -34], [534, 256, 34]],
  daisy: [[196, 392, 0], [320, 262, 0], [470, 210, 0], [178, 220, 0], [304, 444, 0], [408, 324, 0]],
};
// тень цветка на том, что под ним: так букет складывается слоями
const under = (x, y, r) => `<circle cx="${x + 7}" cy="${y + 11}" r="${r}" fill="#2A0716" opacity=".2"/>`;
const drawAt = {
  euca: ([x, y, r]) => at(x, y, r, `<path d="M0-70V120" stroke="#4F7F6E" stroke-width="5"/>${range(6, (i) => `<ellipse cx="${i % 2 ? 22 : -22}" cy="${-56 + i * 26}" rx="22" ry="17" fill="${i % 3 ? '#6FA08D' : '#8DBBA8'}"/>`)}<ellipse cy="-80" rx="13" ry="17" fill="#8DBBA8"/>`),
  lav: ([x, y, r]) => at(x, y, r, `<path d="M0-40V130" stroke="#4F7F6E" stroke-width="4"/>${range(9, (i) => `<ellipse cx="${i % 2 ? 8 : -8}" cy="${-62 + i * 13}" rx="9" ry="8" fill="${i % 3 ? '#6A55A8' : '#8E7AC9'}"/>`)}`),
  peony: ([x, y, r]) => under(x, y, 58) + at(x, y, r, FLOWER.peony(1.32)),
  rose: ([x, y, r]) => under(x, y, 50) + at(x, y, r, FLOWER.rose(1.2)),
  tulip: ([x, y, r]) => under(x, y, 42) + at(x, y, r, FLOWER.tulip(1.1)),
  daisy: ([x, y, r]) => under(x, y, 46) + at(x, y, r, FLOWER.daisy(1.05)),
};
const BLOOMS = [['rose', 'Розы', '#8E1238'], ['peony', 'Пионы', '#FFB6C4'], ['tulip', 'Тюльпаны', '#FFC22E'], ['daisy', 'Ромашки', '#FFFFFF'], ['lav', 'Лаванда', '#6A55A8'], ['euca', 'Эвкалипт', '#6FA08D']];
const ORDER = ['euca', 'lav', 'tulip', 'rose', 'peony', 'daisy'];
const LEAVES = [[150, 400, -52, 1.1], [220, 350, -30, 1.2], [494, 398, 52, 1.1], [420, 346, 28, 1.2], [320, 330, 0, 1.25], [266, 420, -14, 1.1], [376, 424, 16, 1.1]];
const BOUQUET = () => `<svg class="bq" viewBox="0 0 640 760" role="img" aria-label="Букет">${ORDER.map((k) => `<g class="bq-g bq-${k}">${SPOTS[k].map(([x, y]) => stem(x, y)).join('')}</g>`).join('')}<g>${LEAVES.map(([x, y, r, k]) => at(x, y, r, `<path transform="scale(${k})" d="M0 60C-34 20-30-40 0-80 30-40 34 20 0 60z" fill="#3D7A50"/><path transform="scale(${k})" d="M0 56V-62" stroke="#2C5E3B" stroke-width="3"/>`)).join('')}</g>${ORDER.map((k) => `<g class="bq-g bq-${k}">${SPOTS[k].map(drawAt[k]).join('')}</g>`).join('')}
<path d="M120 452c60 40 330 46 400 4l-30 50c-90 30-250 30-342-4z" fill="#2A0716" opacity=".22"/><path d="M92 420l228 330 228-330c-40 40-96 66-150 70-52 4-104 4-156 0-54-4-110-30-150-70z" fill="#FFF3E4"/><path d="M548 420L320 750l-34-50c90-50 190-150 262-280z" fill="#E9CBAE" opacity=".6"/><g fill="none" stroke="#D9B895" stroke-width="2.5" opacity=".8"><path d="M320 744c-40-90-60-170-64-248M320 744c10-90 30-170 70-250M320 744c40-80 90-150 150-218"/></g><path d="M100 428c44 34 92 54 142 60 52 4 104 4 156 0 50-6 98-28 142-62" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M92 420l228 330 60-88C240 640 140 540 92 420z" fill="#F3DCC4"/><path d="M236 594h168l-14 36H250z" fill="#5A0F2B"/><path d="M320 612c-50 6-76 40-84 96l30-16 12 30c10-50 26-80 42-110zM320 612c50 6 76 40 84 96l-30-16-12 30c-10-50-26-80-42-110z" fill="#6B1335"/><path d="M320 612c-22 18-44 50-58 90M320 612c22 18 44 50 58 90M250 604h140" fill="none" stroke="#A23A62" stroke-width="3" stroke-linecap="round" opacity=".7"/><path d="M302 596h36v32h-36z" fill="#7F1B42"/></svg>`;

// ───────── груминг: звери из овалов, шерсть растёт по контуру ─────────
// Слои шерсти от края к середине. Все волоски одного цвета лежат в одном path, поэтому длину режет один dasharray:
// штрих начинается заново с каждого волоска.
const hair = ([cx, cy, rx, ry, rot = 0], { len, colors, rings = [1, 0.82, 0.62, 0.42, 0.2], step = 9, down = 0.75, skip = null }) => {
  const a0 = (rot * Math.PI) / 180, cos = Math.cos(a0), sin = Math.sin(a0);
  return rings
    .map((ring, q) => {
      const m = Math.round((Math.PI * (rx + ry) * ring) / step), paths = colors.map(() => '');
      for (let i = 0; i < m; i++) {
        const r = ((i * 7919 + q * 4391) % 97) / 97, t = ((i + (q % 2) / 2 + (r - 0.5) * 0.5) / m) * Math.PI * 2;
        const px = Math.cos(t) * rx * ring, py = Math.sin(t) * ry * ring, x = cx + px * cos - py * sin, y = cy + px * sin + py * cos;
        if (skip && skip(x, y)) continue;
        const nx = Math.cos(t) / rx, ny = Math.sin(t) / ry;
        let dx = nx * cos - ny * sin, dy = nx * sin + ny * cos;
        const n = Math.hypot(dx, dy) || 1;
        dx /= n; dy = dy / n + down;
        const z = Math.hypot(dx, dy) || 1, l = len * (0.72 + r * 0.5), w = (r - 0.5) * 16;
        dx /= z; dy /= z;
        paths[(i * 5 + q) % colors.length] += `M${(x - dx * 8).toFixed(0)} ${(y - dy * 8).toFixed(0)}q${(dx * l * 0.55 + w).toFixed(0)} ${(dy * l * 0.4).toFixed(0)} ${(dx * l).toFixed(0)} ${(dy * l + l * 0.12).toFixed(0)}`;
      }
      return paths.map((d, i) => `<path d="${d}" stroke="${colors[i]}"/>`).join('');
    })
    .map((x) => `<g class="hr">${x}</g>`)
    .join('');
};
const ell = ([cx, cy, rx, ry, rot = 0], fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''} fill="${fill}"/>`;
const paw = (x, y, w, h, fill) => `<path d="M${x} ${y}h${w}v${h - 20}q26 2 26 20h-${w + 26}z" fill="${fill}"/>`;
const DOG = () => {
  const tan = '#D98A3D', deep = '#BF6F2B', light = '#EDB06B', mid = '#CF7F35', C = [tan, light, mid, deep, tan];
  const body = [394, 318, 176, 96, -3], chest = [536, 286, 86, 104, 20], tail = [208, 236, 24, 84, -42], head = [636, 168, 86, 80], ear = [590, 180, 29, 72, 14];
  const face = (x, y) => x > 640 && y > 104;
  const leg = (x, y, c) => hair([x, y, 30, 70], { len: 46, colors: c, rings: [1, 0.6], step: 9, down: 1.3 });
  return `<g class="an an-dog">${paw(322, 380, 44, 168, deep)}${paw(556, 380, 44, 168, deep)}${leg(346, 430, [deep, mid])}${leg(580, 430, [deep, mid])}
${ell(tail, tan)}${hair(tail, { len: 84, colors: C, rings: [1, 0.5], step: 7, down: 0.25 })}${paw(262, 380, 50, 168, tan)}${paw(494, 380, 50, 168, tan)}${leg(288, 430, C)}${leg(520, 430, C)}
${ell(body, tan)}${ell(chest, tan)}${hair(body, { len: 92, colors: C })}${hair(chest, { len: 84, colors: C, down: 0.9 })}
${ell(head, tan)}${hair(head, { len: 58, colors: C, rings: [1, 0.74, 0.46], down: 0.35, skip: face })}<path d="M548 262c34 34 92 42 134 18" fill="none" stroke="#C2371B" stroke-width="16" stroke-linecap="round"/><circle cx="622" cy="296" r="14" fill="#FFC145"/>
<ellipse cx="704" cy="196" rx="56" ry="36" fill="${light}"/><path d="M738 172c16-6 32 2 32 14s-18 20-30 12-12-22-2-26z" fill="#241712"/><path d="M700 222c4 26 28 28 32 6l-4-12z" fill="#E4637A"/><path d="M742 206c-8 16-30 20-46 12" fill="none" stroke="#241712" stroke-width="5" stroke-linecap="round"/><circle cx="668" cy="146" r="11" fill="#241712"/><circle cx="672" cy="142" r="3.5" fill="#fff"/><path d="M652 122q14-10 30-2" fill="none" stroke="${deep}" stroke-width="6" stroke-linecap="round"/>
${ell(ear, deep)}${hair(ear, { len: 50, colors: [deep, mid, deep], rings: [1, 0.5], step: 7, down: 1.6 })}</g>`;
};
const CAT = () => {
  const g = '#8B8F98', d = '#70747E', l = '#B0B4BC', C = [g, l, d, g, '#999DA6'];
  const hips = [430, 408, 136, 134], chest = [430, 304, 92, 96], tail = [258, 500, 112, 26, -10], head = [430, 172, 100, 82];
  return `<g class="an an-cat">${ell(tail, d)}${hair(tail, { len: 62, colors: C, rings: [1, 0.5], step: 7, down: 0.2 })}${ell(hips, g)}${ell(chest, g)}${hair(hips, { len: 74, colors: C, down: 0.7 })}${hair(chest, { len: 76, colors: C, down: 0.9 })}
${hair([430, 330, 46, 70], { len: 62, colors: ['#E9EAEC', '#F7F7F8', '#D5D8DD'], down: 1.5, rings: [1, 0.7, 0.4] })}<path d="M346 548c-4-60 10-110 40-120h20v120zM514 548c4-60-10-110-40-120h-20v120z" fill="${g}"/><ellipse cx="378" cy="536" rx="38" ry="16" fill="#E9EAEC"/><ellipse cx="482" cy="536" rx="38" ry="16" fill="#E9EAEC"/>
<path d="M348 142l-14-90 72 46zM512 142l14-90-72 46z" fill="${d}"/><path d="M356 124l-8-48 40 26zM504 124l8-48-40 26z" fill="#E2A0A8"/>${ell(head, g)}${hair(head, { len: 52, colors: C, rings: [1, 0.76], down: 0.3, skip: (x, y) => y > 96 && x > 350 && x < 510 })}
<path d="M430 96v34M408 100v24M452 100v24" stroke="${d}" stroke-width="8" stroke-linecap="round"/><ellipse cx="430" cy="206" rx="48" ry="32" fill="#E9EAEC"/><path d="M420 190h20l-10 12z" fill="#D9707F"/><path d="M430 202v8m0 0c-6 10-20 10-24 2m24-2c6 10 20 10 24 2" fill="none" stroke="#2A2D33" stroke-width="4" stroke-linecap="round"/><path d="M370 164c8-16 34-16 40 2-10 13-32 11-40-2zM490 164c-8-16-34-16-40 2 10 13 32 11 40-2z" fill="#F4CF4E"/><path d="M391 151v26M469 151v26" stroke="#1B1D21" stroke-width="7" stroke-linecap="round"/><path d="M368 204l-70-10M368 214l-68 12M492 204l70-10M492 214l68 12" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M358 256c44 22 100 22 144 0" fill="none" stroke="#C2371B" stroke-width="13" stroke-linecap="round"/><circle cx="430" cy="284" r="12" fill="#FFC145"/></g>`;
};

// ───────── съёмка: сюжет, если нет фото ─────────
const PORTRAIT = () => svg('0 0 1200 760', `<rect width="1200" height="760" fill="#9FC3D9"/><circle cx="930" cy="170" r="74" fill="#FFE9A8"/><path d="M0 430l230-210 170 150 200-230 260 270 160-120 180 160v310H0z" fill="#56788C"/><path d="M0 560q320-110 640-40t560-50v290H0z" fill="#3F6B4B"/><path d="M0 660q340-70 700-20t500-20v140H0z" fill="#2E5239"/><g><path d="M430 760c0-190 60-260 170-260s170 70 170 260z" fill="#C62F18"/><path d="M566 440h68v80c-20 22-48 22-68 0z" fill="#D9A079"/><path d="M496 330c0-110 208-110 208 0v150c-30-20-30-60-34-90H530c-4 30-4 70-34 90z" fill="#3A2117"/><ellipse cx="600" cy="368" rx="74" ry="92" fill="#EDB990"/><path d="M526 350c30-10 60-40 74-66 20 30 46 54 74 64-6-70-36-96-74-96s-70 30-74 98z" fill="#3A2117"/><path d="M566 366c8-6 20-6 26 0M610 366c8-6 20-6 26 0" stroke="#3A2117" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M576 416c14 14 36 14 50 0" stroke="#A6402B" stroke-width="7" stroke-linecap="round" fill="none"/></g>`);

// ───────── баня ─────────
const STEAMROOM = () => svg('0 0 640 900', `<rect width="640" height="900" fill="#A8622E"/><g fill="#BD7438">${range(13, (i) => `<rect x="-20" y="${i * 72}" width="680" height="62" rx="26"/>`)}</g><g fill="none" stroke="#8D4E22" stroke-width="3" stroke-linecap="round">${range(16, (i) => `<path d="M${(i * 211) % 560} ${(i % 12) * 72 + 22 + (i % 3) * 8}h${60 + (i * 37) % 110}"/>`)}</g>
<path d="M56 120h230v220H56z" fill="#F1D3A2"/><path d="M76 140h190v180H76z" fill="#141B45"/><g fill="#fff">${[[104, 172, 4], [150, 158, 3], [216, 180, 4], [130, 214, 3], [196, 226, 4], [240, 214, 3], [92, 246, 4], [168, 262, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<path d="M76 288q88-30 190 4v28H76z"/></g><path d="M171 140v180M76 226h190" stroke="#F1D3A2" stroke-width="12"/><path d="M44 338h254v14H44z" fill="#E8B878"/>
<g fill="#E8B878" stroke="#8D4E22" stroke-width="4"><path d="M-10 604h420v30H-10zM-10 760h500v32H-10z"/><path d="M36 634h30v126H36zM340 634h30v126h-30zM60 792h30v120H60zM430 792h30v120h-30z"/></g>
<g><path d="M86 604l-12-92h108l-12 92z" fill="#D79A57"/><path d="M80 560h96M75 526h106" stroke="#6B3A17" stroke-width="8"/><path d="M150 530l84-128" stroke="#6B3A17" stroke-width="10" stroke-linecap="round"/><path d="M222 392l34 20-14 24-34-20z" fill="#D79A57"/></g>
<g transform="translate(330 572) rotate(-6)"><path d="M-6 10l74-4v18l-74 4z" fill="#6B3A17"/>${range(19, (i) => `<ellipse cx="${-14 - i * 7}" cy="${18 + ((i * 17) % 40) - 20}" rx="21" ry="11" fill="${['#4E8A3E', '#6FA854', '#3F7533'][i % 3]}" transform="rotate(${(i * 31) % 50 - 25} ${-14 - i * 7} 18)"/>`)}</g>
<g><path d="M508-10h54v470h-54z" fill="#3A3B41"/><path d="M428 470h214v440H428z" fill="#2B2C31"/><path class="fire" d="M462 640h146v150H462z" fill="#FF8A2B"/><path d="M480 790c-6-58 32-70 38-122 28 28 26 52 48 46 5-18 2-28 2-36 34 36 46 74 38 112z" fill="#FFD25A"/><path d="M462 640h146v150H462zM462 714h146M535 640v150" fill="none" stroke="#17181C" stroke-width="10"/><g fill="#6E6F76"><circle cx="452" cy="456" r="30"/><circle cx="504" cy="440" r="36"/><circle cx="564" cy="442" r="34"/><circle cx="616" cy="456" r="28"/></g><g fill="#85868E"><circle cx="478" cy="408" r="24"/><circle cx="534" cy="396" r="28"/><circle cx="590" cy="406" r="24"/></g></g>`);

export const WORK_PATTERN = {
  master: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><g fill="none" stroke="var(--accent)" stroke-width="26"><path d="M-20 90h190a40 40 0 0 1 40 40v90a40 40 0 0 0 40 40h170M90-20v440M300 420V330"/></g><g fill="var(--ink)"><path d="M66 74h48v32H66zM184 160h52v36h-52zM276 320h48v30h-48z"/></g>`),
  clean: KITCHEN,
  floor: () => svg('0 0 400 400', `<g style="--pick:#C68D4F">${range(10, (r) => range(4, (i) => plank(i * 160 - ((r * 70) % 160), r * 40, 160, 40, r * 3 + i)))}</g>`),
  garden: () => `<div class="pt gd-pt">${GARDEN()}</div>`,
  flowers: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${at(110, 120, 0, FLOWER.peony(1.5))}${at(290, 90, 0, FLOWER.daisy(1.5))}${at(300, 280, 0, FLOWER.rose(1.7))}${at(110, 310, 0, FLOWER.tulip(1.4))}`),
  pets: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><g fill="var(--accent)">${range(6, (i) => `<g transform="translate(${70 + (i % 3) * 130} ${110 + Math.floor(i / 3) * 170}) rotate(${i % 2 ? 16 : -12})"><ellipse cy="16" rx="28" ry="22"/><ellipse cx="-30" cy="-12" rx="10" ry="14"/><ellipse cx="-11" cy="-26" rx="10" ry="15"/><ellipse cx="11" cy="-26" rx="10" ry="15"/><ellipse cx="30" cy="-12" rx="10" ry="14"/></g>`)}</g>`),
  photo: PORTRAIT,
  sauna: STEAMROOM,
};

const STOPS = [[14, 'f/1.4'], [28, 'f/2'], [42, 'f/2.8'], [56, 'f/4'], [70, 'f/5.6'], [85, 'f/8'], [100, 'f/11']];
const HEAT = [[54, '%°, мягкий пар, как в хаммаме'], [74, '%°, русская парная с вениками'], [89, '%°, хороший жар'], [110, '%°, сухая финская']];
const COAT = [[20, 'Стрижём коротко'], [55, 'Средняя длина'], [84, 'Оставить длинную, подровнять'], [100, 'Только вымыть и расчесать']];

export const WORK_LOOKS = {
  // Мастер: щиток с вентилями и автоматами. Щёлкнул по тому, что сломалось
  master: {
    t: { cart: true, cartName: 'Вызов', cartMsg: 'Работы', cartTotal: 'Итого от', note: 'Отметьте, что нужно сделать: сумма сложится сама и уйдёт в заявку' },
    hero: (X) => {
      const w = words(X.c), wet = /сантех|вод[аоу]|труб|смесит|кран|засор|унитаз|слив/i.test(w), hot = /электр|розет|провод|люстр|щит|свет|автомат/i.test(w);
      const rows = wet && !hot ? [['w', WATER.slice(0, 3)], ['w', WATER.slice(3)]] : hot && !wet ? [['p', POWER.slice(0, 3)], ['p', POWER.slice(3)]] : [['w', WATER.slice(0, 3)], ['p', POWER.slice(0, 3)]];
      return `<section class="hero lk-mst"><div class="wrap mr-h"><div class="mr-b" data-optbox><p class="mr-q">Что случилось?</p>${rows.map(([k, list], r) => `<div class="mr-r ${k === 'w' ? 'wet' : 'pow'}" role="group" aria-label="${k === 'w' ? 'Вода' : 'Электричество'}" data-opts="job${r}" data-multi>${list.map(([n]) => `<button type="button" data-opt="1" data-name="${n}" aria-pressed="false">${k === 'w' ? valve : breaker}<span>${n}</span></button>`).join('')}</div>`).join('')}${out('Щёлкните по тому, что сломалось: оно попадёт в заявку')}</div>
<div class="mr-t">${title(X, '', 240)}${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div></div>${X.heroSrc ? pic(X, X.heroSrc, 'mr-ph', '', true) : ''}</section>`;
    },
    css: () => `
.mr-h{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,6fr);gap:var(--gap);padding:clamp(16px,2vw,32px) 0 clamp(40px,5vw,72px);align-items:stretch}
.mr-b{display:flex;flex-direction:column;background:#DDE5E1;color:#12312F;border:clamp(8px,.9vw,14px) solid #F6F7F3;border-radius:10px;padding:clamp(18px,2vw,32px)}
.mr-q{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(26px,2.6vw,38px)*var(--fs));line-height:1}
.mr-r{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:clamp(20px,2.4vw,36px)}
.mr-r button{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 4px;border:0;background:none;color:inherit;font:inherit;font-size:clamp(15px,1.2vw,18px);line-height:1.2;text-align:center;cursor:pointer}
.mr-r svg{display:block;width:min(100%,clamp(84px,11.4vw,176px));height:auto}
.mr-r span{padding:4px 8px;border-radius:4px;transition:background-color .2s,color .2s}
.mr-r button:hover span{background:#fff}
.mr-r button:focus-visible{outline:3px solid #12312F;outline-offset:2px;border-radius:6px}
.mr-r [aria-pressed=true] span,.mr-r button[aria-pressed=true]:hover span{background:#12312F;color:#fff}
/* труба за вентилями и рейка за автоматами */
.mr-r::before{content:"";position:absolute;left:calc(clamp(18px,2vw,32px)*-1);right:calc(clamp(18px,2vw,32px)*-1)}
.mr-r.wet::before{top:calc(clamp(84px,11.4vw,176px)*68/120 - clamp(8px,.95vw,15px));height:clamp(16px,1.9vw,30px);background:linear-gradient(#E2AE80,#C98A5C 28%,#7E4A28)}
.mr-r.pow::before{top:calc(clamp(84px,11.4vw,176px)/2 - 9px);height:18px;background:linear-gradient(#D3DDD9,#A9B8B3 40%,#82938D)}
.vl{transform-origin:60px 60px;transition:transform .45s cubic-bezier(.3,1.5,.5,1)}
[aria-pressed=true] .vl{transform:rotate(90deg)}
.lv{transition:transform .16s cubic-bezier(.3,1.6,.5,1)}
[aria-pressed=true] .lv{transform:translateY(20px)}
.mr-b .op-o{margin-top:auto;padding-top:20px;font-size:15px;color:#3E5A56}
.mr-t{display:flex;flex-direction:column}
.mr-t .nm{line-height:.95;margin-bottom:.22em}
.mr-t .fx{margin-top:auto;padding-top:28px}
.mr-ph{border-radius:0;height:min(60svh,580px)}
${ORDER_CSS}
.ord .svc-cat{border-bottom-width:4px}
.cart-fab{min-height:60px;padding:0 24px;font-size:17px;background:#F0A36B;color:#12312F}
.cart-fab svg{display:none}
.cart-fab b{background:#12312F;color:#F0A36B}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:900px){.mr-h{grid-template-columns:minmax(0,1fr);gap:0}.mr-t{display:contents}.mr-b{order:1;margin:28px 0 20px}.mr-t .fx{order:2;padding:0}.mr-ph{height:44svh}}`,
  },

  // Клининг: мутное стекло поверх снимка, скребок ходит за пальцем
  clean: {
    t: NOTE,
    hero: (X) => {
      const view = (eager) => (X.heroSrc ? img(X.heroSrc, eager ? X.c.name : '', { eager: true }) : KITCHEN());
      return `<section class="hero lk-cln" data-optbox><div class="wrap">${title(X, 'cl-n', 250)}</div>
<div class="cl-w"><div class="cl-a">${view(true)}</div><div class="cl-d" aria-hidden="true"><div>${view(false)}</div>${SMUDGE()}</div><i class="cl-q" aria-hidden="true"><b></b></i>${slider('wipe', 'Протереть стекло', [0, 100, 46, 0.5], [], 'data-quiet')}</div>
<div class="wrap cl-g"><div>${tag(X)}${sub(X)}${actions(X)}</div><div class="cl-o">${opts('place', 'Что убрать', [['flat', 'Квартиру'], ['house', 'Дом'], ['office', 'Офис'], ['after', 'После ремонта'], ['windows', 'Только окна']], '')}${out('Выбор попадёт в заявку')}${facts(X)}</div></div></section>`;
    },
    css: () => `${OPT_CSS}
@property --wipe{syntax:"<number>";inherits:true;initial-value:46}
@keyframes clIn{from{--wipe:0}}
.lk-cln{--wipe:46}
.js:not(.still):not(.sw) .lk-cln{animation:clIn 1.7s cubic-bezier(.4,.1,.2,1) .5s backwards}
.cl-n{padding:clamp(12px,1.6vw,26px) 0 clamp(14px,1.8vw,28px);line-height:1}
.cl-w{position:relative;height:min(62svh,640px);overflow:hidden;background:#fff}
.cl-w img,.cl-w .pt{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cl-d{position:absolute;inset:0;overflow:hidden;clip-path:inset(0 0 0 calc(var(--wipe)*1%))}
.cl-d>div{position:absolute;inset:-16px;filter:blur(5px) sepia(.5) saturate(.7) brightness(.8)}
.cl-d>*{will-change:transform}
.cl-q{position:absolute;top:0;bottom:0;left:calc(var(--wipe)*1%);width:14px;margin-left:-7px;background:#17275E;border-left:4px solid #fff}
.cl-q b{position:absolute;left:3px;top:50%;width:clamp(56px,6vw,92px);height:26px;margin-top:-13px;background:#F9E64F;border:3px solid #17275E;border-left-width:14px;border-radius:0 13px 13px 0}
.cl-w .rg{position:absolute;inset:0;height:100%;opacity:0;cursor:ew-resize;touch-action:pan-y}
.cl-w:focus-within{outline:4px solid #17275E;outline-offset:-4px}
.cl-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);padding:clamp(28px,3.4vw,52px) 0 clamp(48px,6vw,88px)}
.cl-o .op{display:grid}
.cl-o .op-o{margin:10px 0 24px}
${ROWS_CSS}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.cl-g{grid-template-columns:minmax(0,1fr)}.cl-w{height:46svh}}`,
  },

  // Полы: стена, плинтус и настоящий пол в перспективе
  floor: {
    t: NOTE,
    hero: (X) => {
      const first = /паркет|ламинат|доск|дерев/i.test(X.c.name) || !/плитк|керамогранит|плиточ/i.test(X.c.name) ? 'herring' : 'tile';
      return `<section class="hero lk-flr" data-optbox data-lay="${first}" style="--pick:${WOODS[0][2]}"><div class="wrap fl-h${X.heroSrc ? '' : ' no-ph'}"><div>${title(X, '', 210)}${tag(X)}${sub(X)}${actions(X)}</div>${X.heroSrc ? pic(X, X.heroSrc, 'fl-ph', '', true) : ''}</div>
<div class="fl-s" aria-hidden="true"></div><div class="fl-f" role="img" aria-label="Пол в выбранной раскладке"><div>${['herring', 'deck', 'tile'].map(floorSvg).join('')}</div></div>
<div class="wrap fl-o">${opts('lay', 'Раскладка', [['herring', 'Ёлочка'], ['deck', 'Палуба'], ['tile', 'Плитка']], first)}${opts('wood', 'Цвет', WOODS, 'oak', 'sw')}${out('Примерьте пол: выбор попадёт в заявку')}</div><div class="wrap">${facts(X, 'fx-row')}</div></section>`;
    },
    css: () => `${OPT_CSS}
.fl-h{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap);align-items:end;padding:clamp(16px,2.4vw,40px) 0 clamp(28px,3.4vw,52px)}
.fl-h.no-ph{grid-template-columns:minmax(0,1fr)}
.fl-h .nm{line-height:1.04;margin-bottom:.24em}
/* снимок висит на стене картиной */
.fl-ph{border-radius:0;aspect-ratio:4/3;border:clamp(8px,.9vw,14px) solid #1B1F14;outline:clamp(8px,1.2vw,20px) solid #EFEBDD;outline-offset:calc(clamp(8px,.9vw,14px)*-1 - clamp(8px,1.2vw,20px))}
.fl-ph img{padding:clamp(8px,1.2vw,20px)}
.fl-s{height:clamp(20px,2vw,32px);background:#EFEBDD;border-bottom:3px solid #1B1F14}
.fl-f{position:relative;height:clamp(260px,40svh,460px);overflow:hidden;perspective:640px;perspective-origin:50% -60px;background:var(--pick)}
.fl-f>div{position:absolute;left:-70%;width:240%;top:0;height:1500px;transform-origin:50% 0;transform:rotateX(62deg)}
.fp{position:absolute;inset:0;opacity:0;transition:opacity .45s}
.fp rect{transition:fill .45s}
[data-lay=herring] .fp-herring,[data-lay=deck] .fp-deck,[data-lay=tile] .fp-tile{opacity:1}
.fl-o{display:flex;flex-wrap:wrap;gap:14px 40px;align-items:center;padding:22px 0}
.fl-o .op-o{flex-basis:100%}
.op.sw .op-r{gap:4px}
.op.sw button{padding:0 14px 0 8px;border-color:transparent}
.op.sw i{flex:none;width:28px;height:28px;border:1px solid var(--ink)}
.op.sw [aria-pressed=true]{background:none;color:inherit;border-color:var(--ink)}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:8px 0 clamp(32px,4vw,56px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px}
${CATALOG_CSS}
.ca .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(18px,1.5vw,22px)*var(--fs))}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.fl-h{grid-template-columns:minmax(0,1fr)}.fl-f{height:34svh}.fl-o,.fl-o .op{display:grid}.op.sw .op-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.fl-o .op:not(.sw) .op-r{flex-wrap:nowrap}.fl-o .op:not(.sw) button{flex:1;justify-content:center;padding:0 10px}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}}`,
  },

  // Сад: небо это фон первого экрана, внизу участок. Сажаем и листаем времена года
  garden: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-grd" data-optbox data-season="summer"><div class="wrap gd-h"><div>${title(X, '', 230)}</div><div>${tag(X)}${sub(X)}${actions(X)}</div></div>
<div class="gd">${GARDEN()}</div><div class="wrap gd-o">${opts('season', 'Когда', [['spring', 'Весна'], ['summer', 'Лето'], ['autumn', 'Осень'], ['winter', 'Зима']], 'summer')}${opts('plant', 'Что посадить', [['apple', 'Яблоня'], ['spruce', 'Ели'], ['bush', 'Кусты'], ['bed', 'Клумба'], ['path', 'Дорожка']], ['apple', 'path', 'bush'], '', true)}${out('Соберите участок: выбор попадёт в заявку')}</div>
<div class="wrap">${facts(X, 'fx-row')}</div>${X.heroSrc ? pic(X, X.heroSrc, 'gd-ph', '', true) : ''}</section>`,
    css: () => `${OPT_CSS}
.lk-grd,.gd-pt{--sky:var(--bg);--far:#A3C765;--mid:#7FAE50;--lawn:#5F9A3F;--mow:#67A346;--leaf:#4A8E3E;--leaf2:#34702F;--bush:#2F7040}
.lk-grd{background:linear-gradient(var(--sky),var(--sky)) no-repeat 0 0/100% 100%;transition:background-color .6s}
[data-season=spring]{--far:#B4D770;--mid:#98C95C;--lawn:#7DBB4C;--mow:#87C456;--leaf:#A9D46C;--leaf2:#86B84E;--bush:#5E9E4A}
[data-season=autumn]{--sky:#F0C871;--far:#D9A94A;--mid:#C0903C;--lawn:#A79B45;--mow:#B0A44E;--leaf:#E07A2A;--leaf2:#B9521A;--bush:#B14A26}
[data-season=winter]{--sky:#DCE9EF;--far:#C6D8E2;--mid:#DCE7ED;--lawn:#F7FAFB;--mow:#EDF3F6;--leaf:#F7FAFB;--leaf2:#F7FAFB;--bush:#7C8F86}
.gd-h{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:20px var(--gap);align-items:start;padding:clamp(12px,1.8vw,30px) 0 0}
.gd-h .nm{line-height:.98}
.gd{overflow:hidden;margin-top:clamp(12px,1.4vw,22px)}
.gd-s{display:block;width:100%;height:auto;max-height:62svh}
.gd-s *{transition:fill .6s,stroke .6s,opacity .5s}
.sn,.bs,.ap{opacity:0}
[data-season=winter] .sn,[data-season=spring] .bs,[data-season=autumn] .ap{opacity:1}
[data-season=winter] :is(.lf,.bl,.tl,.tf),[data-season=autumn] :is(.bl,.tl),[data-season=spring] .bl{opacity:0}
.lk-grd [data-k]{opacity:0;translate:0 24px;transition:opacity .4s,translate .7s cubic-bezier(.22,.7,.2,1)}
${['apple', 'spruce', 'bush', 'bed', 'path'].map((k) => `.lk-grd:has([data-opt=${k}][aria-pressed=true]) [data-k=${k}]`).join(',')}{opacity:1;translate:none}
.gd-o{display:flex;flex-wrap:wrap;gap:14px 40px;padding:20px 0}
.gd-o .op-o{flex-basis:100%}
.lk-grd .op [aria-pressed=true]{color:#fff}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:0 0 clamp(28px,3.4vw,52px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px}
.gd-ph{border-radius:0;height:min(70svh,680px)}
.gd-pt{background:var(--bg);display:flex;align-items:flex-end}
.gl .ph,.ab-ph{border-radius:0}
.split .svc-n{font-size:clamp(18px,1.5vw,21px)}
@media(max-width:760px){.gd-h{grid-template-columns:minmax(0,1fr)}.gd-s{width:158vw;max-width:none;max-height:none;margin-left:-19vw}.gd-o,.gd-o .op{display:grid}.gd-o .op-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.gd-o .op button{justify-content:center}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}.gd-ph{height:46svh}}`,
  },

  // Цветы: букет собирается по цветку
  flowers: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-flw"><div class="wrap fw" data-optbox><div class="fw-t">${title(X, '', 220)}${tag(X)}${sub(X)}${actions(X)}</div><div class="fw-b">${BOUQUET()}</div>
<div class="fw-o">${opts('bloom', 'Соберите букет', BLOOMS, ['rose', 'daisy', 'euca'], 'sw', true)}${out('Нажимайте на цветы: состав попадёт в заявку')}</div>${facts(X)}</div>${X.heroSrc ? pic(X, X.heroSrc, 'fw-ph', '', true) : ''}</section>`,
    css: () => `${OPT_CSS}
.fw{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);grid-template-rows:auto 1fr auto;gap:clamp(24px,2.6vw,40px) var(--gap);padding:clamp(16px,2.4vw,40px) 0 clamp(36px,4.6vw,68px)}
.fw-t .nm{line-height:1.02;margin-bottom:.24em}
.fw-b{grid-column:2;grid-row:1/4;align-self:end}
.fw .fx{grid-column:1;align-self:end}
.bq{display:block;width:100%;height:auto;max-height:min(86svh,860px);overflow:visible}
.bq-g{opacity:0;scale:.55;transform-origin:320px 580px;transition:scale .7s cubic-bezier(.3,1.35,.5,1),opacity .25s;transform-box:view-box}
${BLOOMS.map(([k]) => `.fw:has([data-opt=${k}][aria-pressed=true]) .bq-${k}`).join(',')}{opacity:1;scale:1}
.fw-o .op{display:grid}
.fw-o .op-l{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(22px,2vw,30px)*var(--fs));color:var(--ink)}
.op.sw button{padding:0 16px 0 8px}
.op.sw i{flex:none;width:28px;height:28px;border:1px solid var(--ink);border-radius:50%}
.fw-o .op-o{margin-top:12px}
.fw-ph{border-radius:0;height:min(76svh,740px)}
${CATALOG_CSS}
.ca .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(18px,1.5vw,22px)*var(--fs))}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:760px){.fw{grid-template-columns:minmax(0,1fr);grid-template-rows:none}.fw-b{grid-column:1;grid-row:auto;padding:0 8%}.fw-o .op-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.fw-ph{height:56svh}}`,
  },

  // Груминг: шерсть настоящая, по волоску, ползунок её стрижёт
  pets: {
    t: NOTE,
    hero: (X) => {
      const first = /кош|кот(?:[^а-яё]|$)|cat/i.test(X.c.name) ? 'cat' : 'dog';
      return `<section class="hero lk-pet" data-optbox data-pet="${first}" style="--fur:90"><div class="wrap">${title(X, 'pe-n', 250)}<div class="pe"><div class="pe-t">${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div>
<div class="pe-r"><svg class="pe-a" viewBox="60 20 760 528" role="img" aria-label="Питомец на столе грумера">${DOG()}${CAT()}</svg></div></div></div>
<div class="pe-s"><div class="wrap pe-o"><div class="pe-f"><span class="op-l">Длина шерсти: <b data-range-out="fur">проведите, и подстрижём</b></span>${slider('fur', 'Длина шерсти', [0, 100, 90], COAT)}</div>${opts('pet', 'Кто у вас', [['pup', 'Маленькая собака'], ['dog', 'Большая собака'], ['cat', 'Кошка']], first)}${out('Выбор попадёт в заявку')}</div></div>${X.heroSrc ? pic(X, X.heroSrc, 'pe-ph', '', true) : ''}</section>`;
    },
    css: () => `${OPT_CSS}${RANGE_CSS}
.pe-n{padding-top:clamp(12px,1.8vw,28px);line-height:1;padding-bottom:.16em}
.pe{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap);margin-top:clamp(12px,1.6vw,24px);align-items:end}
.pe-t{padding-bottom:clamp(24px,3vw,44px)}
.pe-t .fx{margin-top:32px}
.pe-r{position:relative}
.pe-a{display:block;width:100%;height:auto;max-height:64svh;overflow:visible}
.an{opacity:0;transform-box:view-box;transform-origin:440px 545px;transition:opacity .3s,scale .6s cubic-bezier(.3,1.4,.5,1)}
[data-pet=dog] .an-dog,[data-pet=pup] .an-dog,[data-pet=cat] .an-cat{opacity:1}
[data-pet=pup] .an-dog{scale:.62}
.hr{fill:none;stroke-width:6.5;stroke-linecap:round;stroke-dasharray:calc(var(--fur)*1.15px + 7px) 400px}
/* стол грумера */
.pe-s{border-top:clamp(14px,1.5vw,22px) solid var(--ink);background:var(--surface);padding:clamp(18px,2vw,30px) 0}
.pe-o{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:14px var(--gap);align-items:end}
.pe-o .op{display:grid}
.pe-o .op-l b{color:var(--ink);font-weight:600}
.pe-o .op-o{grid-column:1/-1}
.pe-ph{border-radius:0;height:min(66svh,640px)}
.tabs{gap:6px;margin-bottom:clamp(20px,2.4vw,36px)}
.svc-row{padding:17px 0}
.svc-row .svc-n{font-size:clamp(18px,1.6vw,22px)}
.svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(19px,1.6vw,23px)*var(--fs))}
.rg::-webkit-slider-thumb{border-color:var(--surface)}
.rg::-moz-range-thumb{border-color:var(--surface)}
@media(max-width:760px){.pe,.pe-o{grid-template-columns:minmax(0,1fr)}.lk-pet{display:flex;flex-direction:column}.lk-pet>.wrap,.pe,.pe-t{display:contents}.lk-pet>.wrap>.pe-n,.pe-t>*,.pe-r{margin-inline:var(--g)}.pe-r{margin-top:22px}.pe-s{order:1}.pe-t .fx{order:2;margin-block:24px}.pe-ph{order:3;height:46svh}.pe-o .op-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.pe-o .op button{justify-content:center;padding-inline:8px}}`,
  },

  // Съёмка: задняя стенка камеры, экран слева, управление справа
  photo: {
    t: NOTE,
    hero: (X) => {
      const view = (alt) => (X.heroSrc ? img(X.heroSrc, alt, { eager: true }) : PORTRAIT());
      return `<section class="hero lk-pho" data-optbox><div class="wrap">${title(X, 'ph-n', 190)}<div class="vf"><div class="vf-s" data-focus>${view(X.c.name)}<div class="vf-b" aria-hidden="true">${view('')}</div><i class="vf-f" aria-hidden="true"></i><span class="vf-i" aria-hidden="true"><b data-range-out="ap">f/2</b></span></div>
<div class="vf-c">${tag(X)}${sub(X)}<div class="vf-a"><span class="op-l">Наведите резкость на снимок и покрутите диафрагму</span>${slider('ap', 'Диафрагма', [0, 100, 28], STOPS, 'data-quiet')}</div>${opts('shoot', 'Что снимаем', [['portrait', 'Портрет'], ['family', 'Семью'], ['wedding', 'Свадьбу'], ['report', 'Событие'], ['goods', 'Товар']], '')}${out('Выбор попадёт в заявку')}${actions(X)}</div></div>${facts(X, 'fx-row')}</div></section>`;
    },
    css: () => `${OPT_CSS}${RANGE_CSS}
.lk-pho{--ap:28;--fx:50%;--fy:44%}
.ph-n{padding-top:clamp(8px,1.2vw,18px);line-height:1}
.vf{display:grid;grid-template-columns:minmax(0,8fr) minmax(0,4fr);gap:clamp(20px,2.6vw,44px);margin-top:clamp(14px,1.8vw,28px)}
.vf-s{position:relative;min-height:clamp(320px,66svh,720px);overflow:hidden;border:clamp(8px,.9vw,14px) solid #17181A;border-radius:10px;background:#17181A;cursor:crosshair;touch-action:pan-y}
.vf-s img,.vf-s .pt{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.vf-b{position:absolute;inset:0;-webkit-mask-image:radial-gradient(circle at var(--fx) var(--fy),transparent calc(9vmin + var(--ap)*.55vmin),#000 calc(17vmin + var(--ap)*1.1vmin));mask-image:radial-gradient(circle at var(--fx) var(--fy),transparent calc(9vmin + var(--ap)*.55vmin),#000 calc(17vmin + var(--ap)*1.1vmin))}
.vf-b>*{filter:blur(calc((100 - var(--ap))*.14px));scale:1.04}
/* рамка фокуса: четыре уголка */
.vf-f{position:absolute;left:var(--fx);top:var(--fy);width:clamp(84px,9vw,132px);aspect-ratio:1;translate:-50% -50%;pointer-events:none;--c:#fff;--l:22%;--t:3px;background:linear-gradient(var(--c),var(--c)) 0 0/var(--l) var(--t),linear-gradient(var(--c),var(--c)) 0 0/var(--t) var(--l),linear-gradient(var(--c),var(--c)) 100% 0/var(--l) var(--t),linear-gradient(var(--c),var(--c)) 100% 0/var(--t) var(--l),linear-gradient(var(--c),var(--c)) 0 100%/var(--l) var(--t),linear-gradient(var(--c),var(--c)) 0 100%/var(--t) var(--l),linear-gradient(var(--c),var(--c)) 100% 100%/var(--l) var(--t),linear-gradient(var(--c),var(--c)) 100% 100%/var(--t) var(--l);background-repeat:no-repeat}
.vf-i{position:absolute;left:0;bottom:0;padding:8px 14px 6px;background:#17181A;color:#fff;font-family:var(--fd);font-size:calc(22px*var(--fs));line-height:1}
.vf-i b{font-weight:500}
.vf-c{display:flex;flex-direction:column}
.vf-a{margin:clamp(20px,2.4vw,36px) 0 20px}
.vf-c .op{display:grid}
.vf-c .op-o{margin-top:12px}
.vf-c .acts{margin-top:auto;padding-top:24px}
.fx-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap);padding:clamp(20px,2.4vw,36px) 0 clamp(40px,5vw,72px)}
.fx-row>div{grid-template-columns:minmax(0,1fr);gap:2px}
${ACC_CSS}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:900px){.vf{grid-template-columns:minmax(0,1fr)}.vf-s{min-height:0;aspect-ratio:4/5;max-height:62svh}.fx-row{grid-template-columns:minmax(0,1fr)}.fx-row>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}}`,
  },

  // Баня: градусник, от которого в комнате поднимается пар
  sauna: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-sna" data-optbox><div class="sa"><div class="sa-p">${X.heroSrc ? img(X.heroSrc, X.c.name, { eager: true }) : STEAMROOM()}<div class="sa-w" aria-hidden="true"></div><div class="sa-v" aria-hidden="true">${range(7, () => '<i></i>')}</div></div>
<div class="sa-g"><span aria-hidden="true">${[110, 100, 90, 80, 70, 60, 50, 40].map((n) => `<b>${n}</b>`).join('')}</span><i aria-hidden="true"></i>${slider('heat', 'Температура в парной', [40, 110, 65], HEAT, 'orient="vertical"')}</div>
<div class="sa-t">${title(X, '', 150)}${tag(X)}${sub(X)}<p class="sa-o"><span>Какой жар любите?</span><b data-range-out="heat">65°, русская парная с вениками</b></p>${out('Подвиньте градусник: жар попадёт в заявку')}${actions(X)}${facts(X)}</div></div></section>`,
    css: () => `${OPT_CSS}${RANGE_CSS}
.lk-sna{--heat:65;--h:calc((var(--heat) - 40)/70)}
.lk-sna .sa,.lk-sna .sa *{--h:calc((var(--heat) - 40)/70)}
.sa{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:0 clamp(20px,2.6vw,44px);padding-right:max(var(--g),calc((100vw - 1360px)/2))}
.sa-p{position:relative;min-height:min(84svh,860px);overflow:hidden;background:#A8622E}
.sa-p>img,.sa-p>.pt{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sa-w{position:absolute;inset:0;background:#FF7A1F;mix-blend-mode:soft-light;opacity:calc(var(--h)*.8)}
.sa-v{position:absolute;inset:0;opacity:calc(.12 + var(--h)*.88);transition:opacity .3s}
.sa-v i{position:absolute;width:62%;aspect-ratio:2/1;border-radius:50%;background:#fff;filter:blur(38px);opacity:.5;translate:0 calc((1 - var(--h))*46%);transition:translate .5s}
.sa-v i:nth-child(1){left:-14%;bottom:-6%}.sa-v i:nth-child(2){left:40%;bottom:-10%}.sa-v i:nth-child(3){left:8%;bottom:16%;opacity:.4}.sa-v i:nth-child(4){left:52%;bottom:24%;opacity:.42}.sa-v i:nth-child(5){left:-8%;bottom:44%;opacity:.34}.sa-v i:nth-child(6){left:30%;bottom:58%;opacity:.34}.sa-v i:nth-child(7){left:58%;bottom:70%;opacity:.3}
@keyframes saUp{50%{transform:translate(4%,-9%) scale(1.06)}}
.js:not(.still) .sa-v i{animation:saUp 11s ease-in-out infinite}
.js:not(.still) .sa-v i:nth-child(even){animation-duration:15s;animation-delay:-6s}
.sa-g{position:relative;display:flex;gap:10px;width:96px;margin:clamp(20px,3vw,48px) 0}
.sa-g span{display:flex;flex-direction:column;justify-content:space-between;width:44px;text-align:right;font-family:var(--fd);font-size:calc(19px*var(--fs));line-height:1;margin-block:-9px}
.sa-g span b{font-weight:400}
.sa-g>i{position:relative;width:26px;border:3px solid var(--ink);border-radius:13px;background:linear-gradient(var(--accent),var(--accent)) no-repeat 0 100%/100% calc(var(--h)*100%)}
.sa-g .rg{position:absolute;inset:-14px 0;width:100%;height:calc(100% + 28px);opacity:0;writing-mode:vertical-lr;direction:rtl;cursor:ns-resize}
.sa-g:focus-within>i{outline:3px solid var(--ink);outline-offset:3px}
.sa-g>i::after{content:"";position:absolute;left:-13px;right:-13px;bottom:calc(var(--h)*100%);height:5px;margin-bottom:-2px;background:var(--ink)}
.sa-t{display:flex;flex-direction:column;padding:clamp(20px,3vw,48px) 0}
.sa-t .nm{line-height:1;margin-bottom:.26em}
.sa-o{margin-top:clamp(20px,2.6vw,40px)}
.sa-o span{display:block;color:var(--muted)}
.sa-o b{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(24px,2.3vw,34px)*var(--fs));line-height:1.15;color:var(--at)}
.sa-t .fx{margin-top:auto;padding-top:28px}
${BOARD_CSS}
.svc-row{border-bottom:0}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:900px){.sa{grid-template-columns:minmax(0,1fr);padding:0}.sa-p{min-height:0;height:46svh}.sa-t,.sa-g{margin-inline:var(--g)}
.sa-g{width:auto;height:74px;margin-top:22px;margin-bottom:0;flex-direction:column-reverse;gap:8px}.sa-g span{flex-direction:row-reverse;width:auto;margin:0 -6px}.sa-g>i{width:auto;height:26px;background-size:calc(var(--h)*100%) 100%}.sa-g>i::after{left:calc(var(--h)*100%);right:auto;width:5px;height:auto;top:-13px;bottom:-13px;margin:0 0 0 -2px}.sa-g .rg{inset:0 -14px;width:calc(100% + 28px);height:60px;writing-mode:horizontal-tb;direction:ltr;cursor:ew-resize;touch-action:pan-y}}`,
  },
};
