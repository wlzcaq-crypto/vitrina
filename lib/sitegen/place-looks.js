// Лица ниш из place-niches.js (спокойный стиль). У каждой одна вещь из её мира, которую можно потрогать, выбор уходит в заявку:
//   стоматология — зубная карта, ветклиника — звери у стойки, компьютерный клуб — схема мест и часы,
//   коворкинг — дни месяца, отель — ночной фасад с окнами, юрист — папка с закладками и списком документов,
//   недвижимость — планировка, учебный центр — расписание в тетради, эксперт — фраза о себе,
//   детский центр — ростомер, магазин — ценники с его же разделами.
// Поведение общее: [data-optbox], [data-opts], [data-range] в LOOK_SCRIPT (calm.js).
import { esc } from './html.js';
import { title, actions, facts, pic } from './calm.js';
import { range, svg, tag, sub, opts, out, OPT_CSS } from './home-looks.js';
import { ACC_CSS, ROWS_CSS, BOARD_CSS, CATALOG_CSS } from './price-css.js';
import { slider, RANGE_CSS } from './work-looks.js';

const NOTE = { note: 'Нажмите на строку, и она попадёт в заявку' };
const btn = (name, body, cls = '', style = '') => `<button type="button" class="${cls}"${style ? ` style="${style}"` : ''} data-opt="1" data-name="${esc(name)}" aria-pressed="false" aria-label="${esc(name)}">${body}</button>`;
const group = (key, label, body, cls = '', multi = true) => `<div class="${cls}" role="group" aria-label="${esc(label)}" data-opts="${key}"${multi ? ' data-multi' : ''}>${body}</div>`;
const photo = (X) => (X.heroSrc ? pic(X, X.heroSrc, 'pl-ph', '', true) : '');

// общая посадка: слева слова, справа вещь
const PL_CSS = `${OPT_CSS}
.pl{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(24px,3vw,52px) var(--gap);padding:clamp(16px,2.2vw,36px) 0 clamp(36px,4.6vw,68px)}
.pl-t{display:flex;flex-direction:column}
.pl-t .nm{line-height:1;margin-bottom:.26em}
.pl-t .fx{margin-top:auto;padding-top:28px}
.pl-ph{border-radius:0;height:min(68svh,660px)}
.pl-q{font-family:var(--fd);font-weight:var(--dw);letter-spacing:var(--dls);font-size:calc(clamp(24px,2.3vw,34px)*var(--fs));line-height:1.1}
.pl .op{display:grid}
.pl .op-o{margin-top:14px}
.pl-3{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap)}
.pl-3>div{grid-template-columns:minmax(0,1fr);gap:2px}
[data-optbox] button:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.gl .ph,.ab-ph{border-radius:0}
@media(max-width:900px){.pl{grid-template-columns:minmax(0,1fr)}.pl-t .fx{margin:0}.pl-ph{height:46svh}.pl-3{grid-template-columns:minmax(0,1fr)}.pl-3>div{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}}`;

// ───────── стоматология ─────────
const TOOTH = {
  molar: ['M9 60C6 30 11 7 18 6c7 0 6 24 9 42h6c3-18 2-42 9-42 7 1 12 24 9 54z', 'M5 64c0-15 11-20 25-15 14-5 25 0 25 15v19c0 16-10 21-25 16-15 5-25 0-25-16z', 'M20 62c3 6 7 8 10 8s7-2 10-8M30 70v14'],
  pre: ['M18 58C17 32 22 8 30 6c8 2 13 26 12 52z', 'M10 65c0-14 9-18 20-15 11-3 20 1 20 15v17c0 15-8 20-20 17-12 3-20-2-20-17z', 'M21 66c5 6 13 6 18 0'],
  dog: ['M18 56C18 28 23 4 30 2c7 2 12 26 12 54z', 'M12 62c0-12 8-15 18-13 10-2 18 1 18 13 0 18-8 30-18 40-10-10-18-22-18-40z', 'M30 60v26'],
  cut: ['M20 54C20 30 24 10 30 8c6 2 10 22 10 46z', 'M13 60c0-11 7-13 17-12 10-1 17 1 17 12l3 34c-6 5-34 5-40 0z', 'M22 84v8M30 82v10M38 84v8'],
};
const JAW = ['molar', 'pre', 'dog', 'cut', 'cut', 'dog', 'pre', 'molar'];
const T_NAME = { molar: 'большой коренной', pre: 'малый коренной', dog: 'клык', cut: 'резец' };
const tooth = (k) => `<svg viewBox="0 0 60 110" aria-hidden="true"><path d="${TOOTH[k][0]}" fill="#F6E2BE" stroke="#0F3634" stroke-width="2"/><path class="cr" d="${TOOTH[k][1]}" fill="#fff" stroke="#0F3634" stroke-width="2.4"/><path d="M43 62c4 6 4 14 1 21-2 5-6 8-11 8 7-7 10-17 10-29z" fill="#0F3634" fill-opacity=".13"/><path d="M17 60c-2 4-2 8-1 12" fill="none" stroke="#0F3634" stroke-opacity=".16" stroke-width="3" stroke-linecap="round"/><path class="fi" d="${TOOTH[k][2]}" fill="none" stroke="#0F3634" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/></svg>`;
const jaw = (key, where) => group(key, where, JAW.map((k, i) => btn(`${T_NAME[k]} ${where} ${i < 4 ? 'слева' : 'справа'}`, tooth(k))).join(''), `dn-r dn-${key}`);

// ───────── ветклиника: головы над стойкой, низ рисунка прячется за неё ─────────
const eyes = (x1, x2, y, r = 6) => `<g fill="#1B1310"><circle cx="${x1}" cy="${y}" r="${r}"/><circle cx="${x2}" cy="${y}" r="${r}"/></g><g fill="#fff"><circle cx="${x1 + 2}" cy="${y - 2}" r="2"/><circle cx="${x2 + 2}" cy="${y - 2}" r="2"/></g>`;
const BEAST = {
  cat: ['Кошка', `<path d="M38 180c0-50 14-76 42-76s42 26 42 76z" fill="#7C828E"/><path d="M36 74L30 18l34 24zM124 74l6-56-34 24z" fill="#666C78"/><path d="M41 58l-3-24 17 13zM119 58l3-24-17 13z" fill="#E7A9AE"/><ellipse cx="80" cy="80" rx="50" ry="43" fill="#8E95A2"/><path d="M104 42a50 43 0 0 1-14 80c24-16 30-50 14-80z" fill="#1B1310" fill-opacity=".13"/><path d="M80 38v18M66 41v13M94 41v13" stroke="#5A606B" stroke-width="5" stroke-linecap="round"/><ellipse cx="80" cy="97" rx="22" ry="15" fill="#EDEEF0"/><path d="M75 88h10l-5 6z" fill="#D9707F"/>${eyes(60, 100, 76, 7)}<path d="M80 94v6m0 0c-4 5-10 5-12 1m12-1c4 5 10 5 12 1M54 96l-32-5M54 101l-30 5M106 96l32-5M106 101l30 5" fill="none" stroke="#2A2D33" stroke-width="2.4" stroke-linecap="round"/>`],
  dog: ['Собака', `<path d="M30 180c0-50 18-74 50-74s50 24 50 74z" fill="#C98A4B"/><ellipse cx="80" cy="76" rx="44" ry="46" fill="#D99B5B"/><path d="M100 35a44 46 0 0 1-10 86c22-18 26-56 10-86z" fill="#1B1310" fill-opacity=".13"/><path d="M42 44c-22-6-32 24-26 54 14 8 28-8 30-34zM118 44c22-6 32 24 26 54-14 8-28-8-30-34z" fill="#8A5325"/><path d="M80 32c-10 10-10 30-8 44h16c2-14 2-34-8-44z" fill="#FBEBD6"/><ellipse cx="80" cy="96" rx="26" ry="20" fill="#FBEBD6"/><path d="M69 86c4-6 18-6 22 0 2 6-6 12-11 12s-13-6-11-12z" fill="#241712"/><path d="M72 108c2 16 14 16 16 0z" fill="#E4637A"/><path d="M80 98v8m0 0c-5 6-14 5-17-1m17 1c5 6 14 5 17-1" fill="none" stroke="#241712" stroke-width="3" stroke-linecap="round"/>${eyes(62, 98, 70)}<path d="M44 128c22 14 50 14 72 0" fill="none" stroke="#B3271B" stroke-width="10"/>`],
  rabbit: ['Кролик', `<path d="M42 180c0-46 12-68 38-68s38 22 38 68z" fill="#EFE7DC"/><path d="M64 60C46 40 44-4 56-6c14 0 20 36 18 64zM96 60c18-20 20-64 8-66-14 0-20 36-18 64z" fill="#F7F1E8"/><path d="M63 48C54 34 53 10 57 8c7 2 10 24 9 40zM97 48c9-14 10-38 6-40-7 2-10 24-9 40z" fill="#F0B3B4"/><ellipse cx="80" cy="88" rx="42" ry="38" fill="#F7F1E8"/><path d="M102 56a42 38 0 0 1-14 69c22-14 26-44 14-69z" fill="#1B1310" fill-opacity=".13"/><ellipse cx="66" cy="104" rx="15" ry="12" fill="#fff"/><ellipse cx="94" cy="104" rx="15" ry="12" fill="#fff"/><path d="M74 94h12l-6 7z" fill="#D9707F"/><path d="M75 112h10v12H75z" fill="#fff" stroke="#BBAF9F" stroke-width="2"/>${eyes(58, 102, 82)}`],
  parrot: ['Попугай', `<path d="M46 180c0-60 10-86 34-86s34 26 34 86z" fill="#2F9257"/><path d="M46 180c-4-34 4-56 18-66 4 24 2 46-2 66z" fill="#1F6B8F"/><path d="M80 24c-32 0-42 28-40 54 4 22 18 34 40 34s36-12 40-34c2-26-8-54-40-54z" fill="#3FAE6B"/><path d="M100 30c16 10 22 30 20 48-3 20-14 30-32 34 20-20 24-54 12-82z" fill="#1B1310" fill-opacity=".13"/><path d="M52 44c8-18 48-18 56 0-10 10-46 10-56 0z" fill="#F2C230"/><ellipse cx="60" cy="68" rx="13" ry="14" fill="#fff"/><ellipse cx="100" cy="68" rx="13" ry="14" fill="#fff"/>${eyes(62, 98, 69)}<path d="M66 78c4-12 24-12 28 0 2 14-8 26-14 32-6-6-16-18-14-32z" fill="#3A3230"/><path d="M80 70v26" stroke="#fff" stroke-opacity=".25" stroke-width="3"/><path d="M76 24c-6-14-2-20 2-22 0 8 6 8 8 2 4 8 0 16-4 20z" fill="#F2C230"/>`],
  hamster: ['Грызун', `<path d="M34 180c0-40 14-60 46-60s46 20 46 60z" fill="#C67A36"/><circle cx="46" cy="66" r="15" fill="#B0682A"/><circle cx="114" cy="66" r="15" fill="#B0682A"/><circle cx="46" cy="67" r="8" fill="#E7A9AE"/><circle cx="114" cy="67" r="8" fill="#E7A9AE"/><ellipse cx="80" cy="102" rx="52" ry="42" fill="#D88F48"/><path d="M106 66a52 42 0 0 1-14 77c26-14 30-50 14-77z" fill="#1B1310" fill-opacity=".13"/><ellipse cx="54" cy="116" rx="20" ry="17" fill="#FFF3E2"/><ellipse cx="106" cy="116" rx="20" ry="17" fill="#FFF3E2"/><ellipse cx="80" cy="118" rx="16" ry="14" fill="#FFF3E2"/><ellipse cx="80" cy="107" rx="6" ry="4" fill="#C4525F"/><path d="M75 117h10v9H75z" fill="#fff" stroke="#C9B79C" stroke-width="2"/>${eyes(60, 100, 92)}`],
};

// ───────── компьютерный клуб ─────────
const seat = (name, n) => btn(name, `<svg viewBox="0 0 80 78" aria-hidden="true"><path class="mo" d="M8 6h64v40H8z"/><path d="M34 46h12v6h12v5H22v-5h12z" class="st"/><path class="ch" d="M24 64a16 12 0 0 1 32 0v10H24z"/></svg><b>${n}</b>`);
const HOURS = [[1, '% час'], [4, '% часа'], [8, '% часов'], [12, '% часов, на всю ночь']];

// ───────── коворкинг ─────────
const DAYS = [[1, '% день в месяц: хватит разового места'], [4, '% дня в месяц: хватит разового места'], [12, '% дней в месяц: выгоднее пакет дней'], [20, '% дней в месяц: выгоднее месяц'], [21, '% день в месяц: берите свой стол'], [22, '% дня в месяц: берите свой стол']];

// ───────── отель ─────────
const NIGHTS = [[1, '% ночь'], [4, '% ночи'], [14, '% ночей']];

// ───────── юрист: что взять с собой ─────────
const CASES = [
  ['family', 'Семья', ['Паспорт', 'Свидетельство о браке', 'Свидетельства о рождении детей', 'Документы на общее имущество']],
  ['heir', 'Наследство', ['Паспорт', 'Свидетельство о смерти', 'Завещание, если есть', 'Документы о родстве']],
  ['work', 'Работа', ['Трудовой договор', 'Приказы и расчётные листки', 'Переписка с работодателем', 'Сведения о трудовой деятельности']],
  ['home', 'Жильё', ['Выписка из ЕГРН', 'Договор купли-продажи или аренды', 'Квитанции и расписки', 'Переписка со второй стороной']],
  ['debt', 'Долги', ['Кредитные договоры', 'Письма банка и приставов', 'Судебный приказ, если пришёл', 'Справка о доходах']],
  ['biz', 'Бизнес', ['Спорный договор', 'Акты и накладные', 'Претензии и ответы на них', 'Реквизиты обеих сторон']],
];

// ───────── недвижимость: [x, y, ширина, высота, подпись] ─────────
const bed = (x, y, w = 92, h = 74) => `<g class="fu"><rect x="${x}" y="${y}" width="${w}" height="${h}"/><rect x="${x + 6}" y="${y + 7}" width="22" height="${h / 2 - 10}"/><rect x="${x + 6}" y="${y + h / 2 + 3}" width="22" height="${h / 2 - 10}"/></g>`;
const sofa = (x, y, w = 104) => `<g class="fu"><rect x="${x}" y="${y}" width="${w}" height="38" rx="5"/><path d="M${x} ${y + 12}h${w}M${x + w / 2} ${y + 12}v26"/></g>`;
const bath = (x, y) => `<g class="fu"><rect x="${x}" y="${y}" width="82" height="36" rx="5"/><rect x="${x + 6}" y="${y + 6}" width="70" height="24" rx="11"/></g>`;
const cook = (x, y, w = 110) => `<g class="fu"><rect x="${x}" y="${y}" width="${w}" height="26"/><circle cx="${x + 18}" cy="${y + 13}" r="7"/><circle cx="${x + 38}" cy="${y + 13}" r="7"/><rect x="${x + 60}" y="${y + 6}" width="28" height="14" rx="3"/></g>`;
const table = (x, y) => `<g class="fu"><circle cx="${x}" cy="${y}" r="20"/><circle cx="${x - 30}" cy="${y}" r="8"/><circle cx="${x + 30}" cy="${y}" r="8"/></g>`;
const FLAT = {
  s: [360, 320, 'M20 20h320v280H20zM220 300v-96h120', [[118, 262, 'комната'], [282, 286, 'ванная']], bed(34, 60) + cook(210, 30) + table(262, 110) + bath(244, 216)],
  1: [440, 330, 'M20 20h400v290H20zM230 20v170M230 226v84M230 190h40M306 190h114M306 190v0', [[122, 286, 'комната'], [326, 172, 'кухня'], [340, 292, 'ванная']], bed(34, 60) + sofa(76, 200) + cook(290, 30) + table(320, 110) + bath(322, 206)],
  2: [560, 340, 'M20 20h520v300H20zM210 20v130M210 186v134M20 180h120M176 180h34M380 20v150M380 206v114M380 170h40M456 170h84', [[108, 166, 'спальня'], [108, 300, 'детская'], [296, 300, 'гостиная'], [462, 154, 'кухня'], [462, 300, 'ванная']], bed(34, 40) + bed(34, 204, 80, 58) + sofa(242, 40) + table(296, 180) + cook(410, 30) + table(462, 104) + bath(436, 194)],
  3: [640, 380, 'M20 20h600v340H20zM210 20v120M210 176v184M20 190h110M166 190h44M400 20v150M400 206v154M210 220h70M316 220h84M400 190h50M486 190h134', [[108, 174, 'спальня'], [108, 342, 'детская'], [304, 204, 'гостиная'], [304, 342, 'кабинет'], [512, 174, 'кухня'], [512, 342, 'ванная']], bed(34, 40) + bed(34, 214, 80, 62) + sofa(246, 40) + table(304, 140) + `<g class="fu"><rect x="238" y="246" width="96" height="36"/><circle cx="286" cy="300" r="12"/></g>` + cook(440, 30, 150) + table(512, 116) + bath(470, 220)],
};
const plan = (k) => { const [w, h, wall, names, fu] = FLAT[k]; return `<svg class="rp rp-${k}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M20 20h${w - 40}v${h - 40}H20z" class="fl"/>${fu}<path d="${wall}" class="wl"/><path d="M60 20h70M${w - 130} 20h70" class="wi"/>${names.map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</svg>`; };

// ───────── детский центр ─────────
const AGE = [[1, '% год: занятие с мамой'], [2, '% года: занятие с мамой'], [4, '% года: лепим, поём, бегаем'], [6, '% лет: готовимся к школе'], [9, '% лет: английский и кружки'], [12, '% лет: кружок по выбору']];
const KID = `<svg class="kd" viewBox="0 0 160 400" aria-hidden="true"><path d="M50 250h60l8 134H84l-4-86-4 86H42z" fill="#2C4FA3"/><path d="M34 392c0-10 12-14 42-12v14H34zM126 392c0-10-12-14-42-12v14h42z" fill="#fff" stroke="#3A0F3D" stroke-width="3"/><path d="M46 150c20-10 48-10 68 0l4 112H42z" fill="#FFCF4A"/><path d="M42 176h77M42 206h77M42 236h77" stroke="#E5562F" stroke-width="12"/><path d="M98 146l16 4 4 112H98z" fill="#3A0F3D" fill-opacity=".14"/><path d="M98 262h12l8 122H102z" fill="#3A0F3D" fill-opacity=".2"/><path d="M48 156c-18 24-26 58-28 92M112 156c14 10 24-30 18-84" fill="none" stroke="#FFCF4A" stroke-width="22" stroke-linecap="round"/><circle cx="19" cy="258" r="12" fill="#F1BE98"/><circle cx="129" cy="60" r="12" fill="#F1BE98"/><path d="M68 128h24v26H68z" fill="#E5AB82"/><circle cx="80" cy="86" r="48" fill="#F1BE98"/><path d="M106 46a48 48 0 0 1-16 87c22-20 26-58 16-87z" fill="#A34B2A" fill-opacity=".2"/><path d="M31 84c-6-60 104-66 98-2-16-10-24-20-28-30-16 18-44 26-70 32z" fill="#5B2C17"/><circle cx="62" cy="92" r="5" fill="#2B1410"/><circle cx="98" cy="92" r="5" fill="#2B1410"/><path d="M66 108c8 10 20 10 28 0" fill="none" stroke="#2B1410" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="104" r="7" fill="#EE8F86" opacity=".6"/><circle cx="110" cy="104" r="7" fill="#EE8F86" opacity=".6"/></svg>`;

const shopTags = (c) => {
  const cats = c.meta?.goodsFromMaps ? [...new Set((c.services || []).map((x) => String(x.cat || '').trim()).filter(Boolean))].slice(0, 6) : [];
  return cats.length > 2 ? cats : ['Новинки', 'Подарок', 'Для себя', 'Под заказ'];
};

export const PLACE_PATTERN = {
  dental: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${range(6, (i) => `<g transform="translate(${20 + (i % 3) * 126} ${20 + Math.floor(i / 3) * 190}) scale(1.6)"><path d="${TOOTH.molar[0]}" fill="var(--soft)"/><path d="${TOOTH.molar[1]}" fill="${i % 2 ? 'var(--accent)' : 'var(--bg)'}"/></g>`)}`),
  vet: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><g transform="translate(20 60) scale(1.1)">${BEAST.cat[1]}</g><g transform="translate(200 60) scale(1.1)">${BEAST.dog[1]}</g><path d="M0 256h400v144H0z" fill="var(--accent)"/>`),
  gaming: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${range(9, (i) => `<rect x="${24 + (i % 3) * 124}" y="${30 + Math.floor(i / 3) * 124}" width="104" height="70" fill="${i === 4 ? 'var(--accent)' : 'var(--ink)'}"/><rect x="${58 + (i % 3) * 124}" y="${104 + Math.floor(i / 3) * 124}" width="36" height="8" fill="var(--ink)"/>`)}`),
  cowork: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${range(25, (i) => `<rect x="${20 + (i % 5) * 74}" y="${20 + Math.floor(i / 5) * 74}" width="64" height="64" fill="${(i * 7) % 5 < 2 ? 'var(--accent)' : 'var(--bg)'}"/>`)}`),
  hotel: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${range(16, (i) => `<rect x="${30 + (i % 4) * 92}" y="${24 + Math.floor(i / 4) * 92}" width="60" height="68" fill="${(i * 5) % 7 < 3 ? '#FFCF6B' : 'var(--ink)'}" fill-opacity="${(i * 5) % 7 < 3 ? 1 : 0.35}"/>`)}`),
  law: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--accent)"/><path d="M60 40h280v320H60z" fill="var(--bg)"/><g stroke="var(--ink)" stroke-width="5">${range(9, (i) => `<path d="M94 ${90 + i * 28}h${i % 3 === 2 ? 130 : 212}"/>`)}</g>`),
  realty: () => `<div class="pt rp-pt">${plan(2)}</div>`,
  edu: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><path d="${range(16, (i) => `M0 ${i * 26}h400M${i * 26} 0v400`)}" stroke="var(--line)"/><path d="M340 0v400" stroke="var(--accent)" stroke-width="3"/><path d="M52 260l52-104 52 104M72 222h64M196 156v104M196 156h40a26 26 0 0 1 0 52h-40m40 0a26 26 0 0 1 0 52h-40" fill="none" stroke="var(--ink)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`),
  expert: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--ink)"/>${range(6, (i) => `<rect x="30" y="${40 + i * 56}" width="${[320, 240, 300, 180, 330, 220][i]}" height="30" fill="${i % 3 === 1 ? 'var(--accent)' : 'var(--bg)'}"/>`)}`),
  kidsclub: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/><rect x="60" y="210" width="130" height="130" fill="#2C4FA3"/><rect x="200" y="210" width="130" height="130" fill="#FFCF4A"/><rect x="130" y="70" width="130" height="130" fill="#E5562F"/><g fill="none" stroke="#fff" stroke-width="12"><circle cx="125" cy="275" r="32"/><path d="M165 165l30-62 30 62zM236 246h58v58h-58z"/></g>`),
  shop: () => svg('0 0 400 400', `<rect width="400" height="400" fill="var(--surface)"/>${range(6, (i) => `<g transform="translate(${36 + (i % 3) * 116} ${40 + Math.floor(i / 3) * 180})"><path d="M0 34L48 0l48 34v106H0z" fill="${i % 2 ? 'var(--accent)' : 'var(--ink)'}"/><circle cx="48" cy="32" r="9" fill="var(--surface)"/></g>`)}`),
};

export const PLACE_LOOKS = {
  // Стоматология: два ряда зубов, между ними смыкание. Нажатый зуб красится
  dental: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-dnt" data-optbox><div class="wrap">${title(X, 'dn-n', 220)}</div>
<div class="dn"><p class="wrap pl-q">Какой зуб беспокоит?</p><div class="dn-j">${jaw('up', 'сверху')}${jaw('low', 'снизу')}</div></div>
<div class="wrap pl dn-g"><div>${tag(X)}${sub(X)}${actions(X)}</div><div>${opts('why', 'Что случилось', [['pain', 'Болит'], ['chip', 'Откололся'], ['gum', 'Кровит десна'], ['clean', 'Нужна чистка'], ['look', 'Давно не был на осмотре']], [], '', true)}${out('Нажмите на зуб или причину: они попадут в заявку')}</div></div><div class="wrap">${facts(X, 'pl-3 dn-f')}</div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.dn-n{padding:clamp(12px,1.6vw,26px) 0 clamp(14px,1.8vw,28px);line-height:1}
.dn{background:#A9443F;color:#fff;padding:clamp(18px,2vw,30px) 0}
.dn-j{width:min(1080px,100% - 20px);margin:clamp(12px,1.4vw,20px) auto 0}
.dn-r{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:clamp(1px,.3vw,5px);padding:0 clamp(0px,1vw,16px);background:linear-gradient(#E58F88,#E58F88) no-repeat 0 0/100% 56%}
.dn-low{background-position:0 100%;margin-top:clamp(4px,.6vw,10px)}
.dn-r button{padding:0;border:0;background:none;cursor:pointer}
.dn-r svg{display:block;width:100%;height:clamp(92px,13vw,176px)}
.dn-low svg{transform:scaleY(-1)}
.cr{transition:fill .25s}
.dn-r button:hover .cr{fill:#D8F2EB}
.dn-r button[aria-pressed=true] .cr{fill:#0C6B62}
.dn-r button[aria-pressed=true] .fi{stroke:#fff;stroke-opacity:.8}
.dn-r button:focus-visible{outline-color:#fff;outline-offset:-2px}
.dn-g{padding-bottom:clamp(20px,2.4vw,36px)}
.dn-f{padding-bottom:clamp(36px,4.6vw,68px)}
.tabs{gap:6px;margin-bottom:clamp(20px,2.4vw,36px)}
.svc-row .svc-n{font-size:clamp(18px,1.5vw,21px)}`,
  },

  // Ветклиника: звери выглядывают из-за стойки, выбранный приподнимается
  vet: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-vet" data-optbox><div class="wrap ve-h"><div>${title(X, '', 200)}</div><div>${tag(X)}${sub(X)}${actions(X)}</div></div>
<div class="ve">${group('who', 'Кто заболел', Object.values(BEAST).map(([n, s]) => btn(n, `<svg viewBox="0 -8 160 158" aria-hidden="true">${s}</svg><span>${n}</span>`)).join(''), 'wrap ve-r')}</div>
<div class="wrap ve-o">${opts('sym', 'Что случилось', [['eat', 'Не ест'], ['limp', 'Хромает'], ['itch', 'Чешется'], ['vac', 'Прививка'], ['look', 'Просто осмотр']], [], '', true)}${out('Выберите зверя и причину: они попадут в заявку')}</div><div class="wrap">${facts(X, 'pl-3 ve-f')}</div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.ve-h{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:20px var(--gap);padding:clamp(14px,2vw,34px) 0 0}
.ve-h .nm{line-height:1}
.ve{overflow:hidden;margin-top:clamp(12px,1.6vw,24px)}
.ve-r{position:relative;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(2px,1.4vw,24px)}
.ve-r::before{content:"";position:absolute;left:-50vw;right:-50vw;bottom:0;height:clamp(48px,5vw,66px);background:#6B2A12;border-top:clamp(6px,.7vw,10px) solid #8E431F;z-index:1}
.ve-r button{position:relative;display:block;padding:0;border:0;background:none;color:#FDEBD0;font:inherit;cursor:pointer}
.ve-r svg{display:block;width:100%;height:auto;margin-bottom:-6px;transform:translateY(16%);transition:transform .5s cubic-bezier(.3,1.5,.5,1)}
.ve-r button:hover svg{transform:translateY(9%)}
.ve-r button[aria-pressed=true] svg{transform:none}
.ve-r span{position:relative;z-index:2;display:grid;place-items:center;height:clamp(42px,4.3vw,56px);font-size:clamp(14px,1.4vw,20px);font-weight:600}
.ve-r [aria-pressed=true] span{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:7px}
.ve-o{padding:22px 0}
.ve-o .op-o{margin-top:12px}
.ve-f{padding-bottom:clamp(32px,4vw,60px)}
@media(max-width:760px){.ve-h{grid-template-columns:minmax(0,1fr)}}`,
  },

  // Компьютерный клуб: зал сверху, места нажимаются, ползунок считает часы
  gaming: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-gam" data-optbox><div class="wrap">${title(X, 'ga-n', 260)}<div class="pl ga-g"><div class="pl-t">${tag(X)}${sub(X)}<div class="ga-h"><p class="pl-q" data-range-out="hrs">3 часа</p>${slider('hrs', 'Сколько часов играем', [1, 12, 3], HOURS)}</div>${out('Отметьте места: они попадут в заявку')}${actions(X)}${facts(X)}</div>
<div class="ga"><div><p>Общий зал</p>${group('hall', 'Общий зал', range(10, (i) => seat(`место ${i + 1}`, i + 1)), 'ga-r')}</div><div class="ga-2"><div class="ga-room"><p>Комната</p>${group('room', 'Комната', range(5, (i) => seat(`комната, место ${i + 11}`, i + 11)), 'ga-r')}</div></div></div></div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}${RANGE_CSS}
.ga-n{padding-top:clamp(10px,1.4vw,22px);line-height:1;text-transform:uppercase}
.ga-h{margin-top:clamp(20px,2.4vw,36px)}
.pl-t>.acts{margin-top:18px}
.ga{align-self:start;border:clamp(5px,.5vw,8px) solid var(--ink);background:var(--surface);padding:clamp(14px,1.8vw,28px)}
.ga p{font-weight:600;margin-bottom:10px}
.ga-r{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(8px,1.2vw,18px)}
.ga-2{margin:clamp(18px,2vw,30px) calc(clamp(14px,1.8vw,28px)*-1) calc(clamp(14px,1.8vw,28px)*-1);border-top:clamp(5px,.5vw,8px) solid var(--ink)}
.ga-room{padding:clamp(14px,1.8vw,28px)}
.ga-r button{position:relative;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
.ga-r svg{display:block;width:100%;height:auto}
.ga-r b{position:absolute;left:0;right:0;top:15%;text-align:center;font-family:var(--fd);font-size:clamp(13px,1.5vw,22px);line-height:1.2;color:var(--bg)}
.mo,.st{fill:var(--ink)}.ch{fill:none;stroke:var(--ink);stroke-width:3;transition:fill .2s}
.ga-r button:hover .ch{fill:var(--soft)}
.ga-r [aria-pressed=true] .mo{fill:#fff;stroke:var(--ink);stroke-width:3}
.ga-r [aria-pressed=true] .ch{fill:var(--ink)}
.ga-r [aria-pressed=true] b{color:#1A0A05}
${ROWS_CSS}`,
  },

  // Коворкинг: рабочие дни месяца закрашиваются ползунком, рядом сразу подсказка по тарифу
  cowork: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-cow" data-optbox><div class="wrap pl"><div class="pl-t">${title(X, '', 170)}${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div>
<div class="cw"><p class="pl-q" data-range-out="days">8 дней в месяц: выгоднее пакет дней</p><div class="cw-m" aria-hidden="true">${['пн', 'вт', 'ср', 'чт', 'пт'].map((d) => `<span>${d}</span>`).join('')}${range(22, (i) => `<i style="--i:${i}">${i + 1}</i>`)}</div>${slider('days', 'Сколько дней в месяц вы придёте', [1, 22, 8], DAYS)}${opts('need', 'Что ещё нужно', [['call', 'Комната для звонков'], ['meet', 'Переговорная'], ['lock', 'Шкафчик'], ['night', 'Работаю вечером']], [], '', true)}${out('Подвиньте ползунок: выбор попадёт в заявку')}</div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}${RANGE_CSS}
.lk-cow{--days:8}
.cw{background:var(--surface);padding:clamp(18px,2.4vw,40px)}
.cw .pl-q{min-height:2.2em}
.cw-m{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(4px,.5vw,8px);margin-top:12px}
.cw-m span{font-size:15px;color:var(--muted)}
.cw-m i{--on-d:clamp(0,var(--days) - var(--i),1);display:block;padding:8px 10px;min-height:clamp(46px,5vw,74px);font-style:normal;font-family:var(--fd);font-size:clamp(16px,1.4vw,21px);line-height:1;background:color-mix(in srgb,var(--accent) calc(var(--on-d)*100%),var(--bg));color:color-mix(in srgb,var(--on) calc(var(--on-d)*100%),var(--muted));transition:background-color .2s,color .2s}
.cw .rg{margin:10px 0 14px}
.cw .rg::-webkit-slider-thumb{border-color:var(--surface)}
.split .svc-n{font-size:clamp(18px,1.5vw,21px)}`,
  },

  // Отель: ночной фасад, каждая ночь зажигает окно
  hotel: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-hot" data-optbox><div class="ho"><div class="ho-t">${title(X, '', 180)}${tag(X)}${sub(X)}<div class="ho-n"><p class="pl-q" data-range-out="nights">3 ночи</p>${slider('nights', 'На сколько ночей', [1, 14, 3], NIGHTS)}</div>${opts('guests', 'Кто едет', [['one', 'Еду один'], ['two', 'Вдвоём'], ['kids', 'С детьми'], ['team', 'Компания']], '')}${out('Подвиньте ползунок: ночи попадут в заявку')}${actions(X)}${facts(X)}</div>
<div class="ho-f" aria-hidden="true"><b></b><div class="ho-b"><p>${esc(X.c.kindLabel === 'Отель' ? 'ОТЕЛЬ' : 'HOTEL')}</p><div class="ho-w">${range(16, (i) => `<i style="--i:${[5, 0, 9, 13, 2, 11, 6, 15, 8, 3, 14, 1, 12, 7, 4, 10][i]}"><s></s></i>`)}</div><div class="ho-d"><u></u><em></em><u></u></div></div></div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}${RANGE_CSS}
.lk-hot{--nights:3}
.ho{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 var(--gap);padding-left:max(var(--g),calc((100vw - 1360px)/2))}
.ho-t{display:flex;flex-direction:column;padding:clamp(16px,2.4vw,40px) 0 clamp(32px,4vw,60px)}
.ho-t .nm{line-height:1;margin-bottom:.26em}
.ho-n{margin:clamp(18px,2.2vw,34px) 0 10px}
.ho-t .op{display:grid}
.ho-t .op-o{margin-top:12px}
.ho-t .fx{margin-top:auto;padding-top:28px}
.ho-f{--sky:clamp(500px,100svh - 150px,800px);position:relative;background:linear-gradient(#0A1D33 0 0) 0 0/100% var(--sky) no-repeat #17382F;overflow:hidden;display:flex;justify-content:center;align-items:flex-start;padding:0 12%}
.ho-f::after{content:"";position:absolute;left:0;right:0;top:var(--sky);height:14px;background:#0C231D}
.ho-f>b{position:absolute;left:5%;top:5%;width:clamp(44px,5vw,76px);aspect-ratio:1;border-radius:50%;background:#F5EFD8}
.ho-b{position:relative;z-index:1;display:flex;flex-direction:column;width:min(100%,500px);height:calc(var(--sky) - clamp(84px,8vw,120px));background:linear-gradient(90deg,transparent 88%,rgb(10 29 51/.34) 0),#A5553D;border-top:14px solid #D8B48C;margin-top:clamp(84px,8vw,120px)}
.ho-b p{position:absolute;left:0;right:0;bottom:calc(100% + 12px);text-align:center;font-family:var(--fd);font-size:clamp(34px,4.4vw,66px);line-height:1;letter-spacing:.16em;color:#FFCF6B}
.ho-w{display:grid;grid-template-columns:repeat(4,1fr);flex:1;min-height:0;grid-auto-rows:minmax(0,1fr);gap:clamp(16px,1.9vw,26px) clamp(14px,2vw,30px);padding:clamp(18px,2vw,28px) clamp(18px,2.4vw,36px)}
.ho-w i{--lit:clamp(0,var(--nights) - var(--i),1);position:relative;display:block;border:clamp(3px,.4vw,6px) solid #F1DFC6;background:color-mix(in srgb,#FFCF6B calc(var(--lit)*100%),#14283F);transition:background-color .4s}
.ho-w i::after{content:"";position:absolute;left:-14%;right:-14%;top:100%;height:clamp(4px,.5vw,8px);margin-top:clamp(3px,.4vw,6px);background:#D8B48C}
.ho-w s{position:absolute;inset:0;background:linear-gradient(#F1DFC6,#F1DFC6) 50% 0/3px 100% no-repeat,linear-gradient(#F1DFC6,#F1DFC6) 0 38%/100% 3px no-repeat}
.ho-d{display:flex;align-items:flex-end;justify-content:center;gap:clamp(14px,2vw,30px);background:#7F3D2A;padding-top:16px}
.ho-d em{width:24%;height:clamp(74px,8vw,120px);background:linear-gradient(#5A2A1C,#5A2A1C) 50% 0/4px 100% no-repeat #FFCF6B;border:6px solid #F1DFC6;border-bottom:0}
.ho-d u{width:9%;height:clamp(46px,5vw,74px);background:#2F6B45;border-radius:50% 50% 0 0}
${CATALOG_CSS}
@media(max-width:900px){.ho{grid-template-columns:minmax(0,1fr);padding:0}.ho-t{padding-inline:var(--g)}.ho-f{--sky:300px;order:-1;padding:0 14%;height:314px}.ho-w{grid-template-columns:repeat(8,1fr);gap:12px 10px;padding:16px}.ho-b{margin-top:78px;height:222px}.ho-d em{height:52px;width:15%}.ho-d u{height:34px}}`,
  },

  // Юрист: папка с закладками, в ней список документов к консультации
  law: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-law" data-optbox data-case="family"><div class="wrap">${title(X, 'lw-n', 210)}<div class="pl lw-g"><div class="pl-t">${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div>
<div class="lw">${opts('case', 'О чём дело', CASES.map(([k, n]) => [k, n]), 'family')}<div class="lw-f"><div class="lw-p"><p class="pl-q">Что взять на консультацию</p>${CASES.map(([k, , list]) => `<ol class="lw-l lw-${k}">${list.map((x) => `<li>${x}</li>`).join('')}</ol>`).join('')}<p class="lw-s">Чего-то нет на руках? Приходите с тем, что есть.</p></div></div>${out('Выберите закладку: тема попадёт в заявку')}</div></div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.lw-n{padding-top:clamp(12px,1.8vw,30px);line-height:1.04}
.lw .op-l{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.lw .op-r{gap:0 4px;align-items:flex-end}
.lw .op button{flex:1 1 auto;justify-content:center;min-height:46px;padding:0 14px;border:0;border-radius:8px 8px 0 0;background:color-mix(in srgb,var(--accent) 20%,var(--bg));color:var(--ink)}
.lw .op button:hover{background:color-mix(in srgb,var(--accent) 34%,var(--bg))}
.lw .op [aria-pressed=true],.lw .op [aria-pressed=true]:hover{background:var(--accent);color:var(--on)}
.lw-f{background:var(--accent);padding:clamp(12px,1.4vw,22px)}
.lw-p{background:var(--surface);color:var(--ink);padding:clamp(20px,2.8vw,46px);min-height:clamp(320px,31vw,440px);display:flex;flex-direction:column}
.lw-l{display:none;list-style:none;margin:clamp(14px,1.6vw,24px) 0 24px;padding:0}
.lw-l li{display:flex;gap:14px;padding:13px 0;border-bottom:1px solid var(--line);font-size:clamp(17px,1.35vw,20px)}
.lw-l li::before{content:"";flex:none;width:20px;height:20px;margin-top:4px;border:2px solid var(--accent)}
${CASES.map(([k]) => `[data-case=${k}] .lw-${k}`).join(',')}{display:block}
.lw-s{margin-top:auto;color:var(--muted)}
${ACC_CSS}
.acc-t{font-size:calc(clamp(26px,2.8vw,42px)*var(--fs))}
@media(max-width:760px){.lw .op-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.lw .op button{border-radius:0;padding:0 6px}}`,
  },

  // Недвижимость: план квартиры на стене дома, комнаты прибавляются
  realty: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-rlt" data-optbox data-rooms="2"><div class="wrap pl"><div class="pl-t">${title(X, '', 180)}${tag(X)}${sub(X)}${actions(X)}${facts(X)}</div>
<div class="rl"><div class="rl-p" role="img" aria-label="Пример планировки">${['s', '1', '2', '3'].map(plan).join('')}</div>${opts('rooms', 'Сколько комнат', [['s', 'Студия'], ['1', 'Одна комната'], ['2', 'Две комнаты'], ['3', 'Три комнаты']], '2')}${opts('deal', 'Что делаем', [['buy', 'Купить'], ['sell', 'Продать'], ['rent', 'Снять'], ['let', 'Сдать']], '')}${out('Выберите квартиру: она попадёт в заявку')}</div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.rl-p,.rp-pt{position:relative;aspect-ratio:16/10;background:var(--surface)}
.rp{position:absolute;inset:5%;width:90%;height:90%;opacity:0;scale:.94;transition:opacity .35s,scale .5s cubic-bezier(.3,1.2,.5,1)}
.rp-pt .rp{opacity:1;scale:1}
${['s', '1', '2', '3'].map((k) => `[data-rooms="${k}"] .rl-p .rp-${k}`).join(',')}{opacity:1;scale:1}
.rp .fl{fill:var(--bg)}
.rp .wl{fill:none;stroke:var(--ink);stroke-width:10;stroke-linejoin:miter}
.rp .wi{stroke:var(--surface);stroke-width:5}
.rp .fu{fill:var(--surface);stroke:var(--accent);stroke-width:2}
.rp text{font:500 15px var(--fb);fill:var(--ink);text-anchor:middle}
.rl .op{margin-top:16px}
.split .svc-n{font-size:clamp(18px,1.5vw,21px)}
@media(max-width:760px){.rl .op-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.rl .op button{justify-content:center;padding:0 8px}}`,
  },

  // Учебный центр: лист в клетку, на нём неделя. Удобное время обводят красной ручкой
  edu: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-edu" data-optbox><div class="ed"><div class="wrap">${title(X, 'ed-n', 210)}<div class="pl ed-g"><div class="pl-t">${tag(X)}${sub(X)}${actions(X)}</div>
<div class="ed-b"><p class="pl-q">Когда удобно заниматься?</p>${group('when', 'Удобное время', `<span></span>${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => `<span>${d}</span>`).join('')}${['утро', 'день', 'вечер'].map((t) => `<span>${t}</span>${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => btn(`${d} ${t}`, '<svg viewBox="0 0 60 44" aria-hidden="true"><path pathLength="100" d="M44 8C26 1 6 8 5 23c0 14 22 19 38 14 15-5 17-22 3-29C38 4 26 4 17 9"/></svg>')).join('')}`).join('')}`, 'ed-w')}${opts('pupil', 'Кто будет учиться', [['pre', 'Дошкольник'], ['school', 'Школьник'], ['adult', 'Взрослый']], '')}${out('Обведите время: оно попадёт в заявку')}</div></div>${facts(X, 'pl-3 ed-f')}</div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.ed{--k:clamp(20px,2vw,28px);background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:var(--k) var(--k);position:relative}
.ed::after{content:"";position:absolute;top:0;bottom:0;right:calc(var(--g)*.45);width:2px;background:#C4261D}
.ed-n{padding-top:clamp(14px,2vw,34px);line-height:1.05}
.ed-b{background:var(--bg);border:2px solid var(--ink);padding:clamp(16px,2vw,32px)}
.ed-t{background:var(--bg)}
.ed-w{display:grid;grid-template-columns:auto repeat(7,minmax(0,1fr));margin:16px 0 20px;border-top:1px solid var(--ink)}
.ed-w span{display:grid;place-items:center;min-height:36px;font-size:clamp(14px,1.2vw,17px);border-bottom:1px solid var(--ink)}
.ed-w span:nth-child(8n+1){justify-content:start;padding-right:10px}
.ed-w button{min-height:clamp(46px,4.6vw,66px);padding:3px;border:0;border-left:1px solid var(--line);border-bottom:1px solid var(--ink);background:none;cursor:pointer}
.ed-w button:hover{background:var(--surface)}
.ed-w svg{display:block;width:100%;height:100%}
.ed-w path{fill:none;stroke:var(--accent);stroke-width:4;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:101;opacity:0;transition:stroke-dashoffset .45s,opacity .1s}
.ed-w [aria-pressed=true] path{stroke-dashoffset:0;opacity:1}
.ed-f{padding-bottom:clamp(32px,4vw,60px)}
.ed-f>div{background:var(--bg)}
.ed-g .tag,.ed-g .sub{background:var(--bg);box-shadow:0 0 0 6px var(--bg)}
.tabs{gap:6px;margin-bottom:clamp(20px,2.4vw,36px)}
.svc-row .svc-n{font-size:clamp(18px,1.5vw,21px)}`,
  },

  // Эксперт: фраза о себе во весь экран, нужные слова отмечают маркером
  expert: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-exp" data-optbox><div class="wrap">${title(X, 'ex-n', 150)}
<div class="ex">${opts('level', 'Я', [['zero', 'начинаю с нуля'], ['tried', 'уже пробовал'], ['work', 'этим работаю']], '')}${opts('goal', 'и хочу', [['job', 'сменить профессию'], ['more', 'брать заказы дороже'], ['self', 'сделать своё'], ['fun', 'разобраться для себя']], '')}${opts('time', 'Готов заниматься', [['little', 'час в день'], ['week', 'по выходным'], ['full', 'каждый вечер']], '')}</div>${out('Отметьте своё: фраза попадёт в заявку')}
<div class="pl ex-g"><div>${tag(X)}</div><div>${sub(X)}${actions(X)}</div></div>${facts(X, 'pl-3 ex-f')}</div>${photo(X)}</section>`,
    css: () => `${PL_CSS}
.ex-n{padding-top:clamp(14px,2vw,34px);line-height:1.05}
.ex{margin-top:clamp(22px,3vw,48px);border-top:4px solid var(--ink)}
.ex .op{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,9fr);align-items:baseline;gap:4px 24px;padding:clamp(12px,1.4vw,20px) 0;border-bottom:2px solid var(--ink)}
.ex .op-l,.ex .op button{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(27px,2.5vw,40px)*var(--fs));line-height:1.15;color:var(--ink)}
.ex .op-r{gap:4px clamp(10px,1.4vw,22px)}
.ex .op button{min-height:44px;padding:2px 10px;margin-left:-10px;border:0;border-radius:0;background:linear-gradient(var(--ink),var(--ink)) no-repeat 0 50%/0 100%;transition:background-size .3s,color .2s}
.ex .op button:hover{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:6px}
.ex .op [aria-pressed=true]{background-size:100% 100%;color:var(--bg);text-decoration:none!important}
.lk-exp .op-o{margin-top:14px;font-size:17px}
.ex-g{padding:clamp(24px,3vw,48px) 0}
.ex-g .sub{margin-top:0}
.ex-f{padding-bottom:clamp(32px,4vw,60px)}
${ROWS_CSS}
@media(max-width:760px){.ex .op{grid-template-columns:minmax(0,1fr)}.ex .op-r{gap:0 14px}}`,
  },

  // Детский центр: ростомер на стене, ползунок растит ребёнка
  kidsclub: {
    t: NOTE,
    hero: (X) => `<section class="hero lk-kid" data-optbox><div class="wrap ki"><div class="pl-t">${title(X, '', 190)}${tag(X)}${sub(X)}<div class="ki-a"><span class="op-l">Сколько лет ребёнку?</span><p class="pl-q" data-range-out="age">5 лет: готовимся к школе</p>${slider('age', 'Возраст ребёнка', [1, 12, 5], AGE)}</div>${out('Подвиньте ползунок: возраст попадёт в заявку')}${actions(X)}${facts(X)}</div>
<div class="ki-w" aria-hidden="true"><div class="ki-r">${range(13, (i) => `<i style="--n:${i}"><b>${i ? 70 + i * 7 : ''}</b></i>`)}</div><div class="ki-k">${KID}</div></div></div>${photo(X)}</section>`,
    css: () => `${PL_CSS}${RANGE_CSS}
.lk-kid{--age:5;overflow:hidden}
.ki{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--gap)}
.ki>.pl-t{padding:clamp(16px,2.4vw,40px) 0 clamp(32px,4vw,60px)}
.ki-a{margin-top:clamp(20px,2.4vw,36px)}
.ki-a .pl-q{margin-top:4px}
.pl-t>.acts{margin-top:18px}
.ki-w{position:relative;align-self:start;height:clamp(460px,100svh - 150px,760px);border-bottom:clamp(12px,1.4vw,20px) solid #5A2A9C}
.ki-r{position:absolute;left:0;top:0;bottom:0;width:clamp(74px,8vw,112px);background:#FFCF4A;color:#3A0F3D}
.ki-r i{position:absolute;left:0;bottom:calc(35% + var(--n)*4.9%);width:52%;height:4px;background:currentColor;font-style:normal}
.ki-r i:nth-child(even){width:30%}
.ki-r b{position:absolute;left:calc(100% + 6px);top:-.62em;font-family:var(--fd);font-size:clamp(14px,1.3vw,18px);line-height:1.2}
.ki-r i:nth-child(even) b{display:none}
.ki-k{position:absolute;left:clamp(74px,8vw,112px);right:0;bottom:0;top:0}
.kd{position:absolute;left:50%;bottom:0;height:calc(38% + var(--age)*4.7%);width:auto;translate:-50% 0;transition:height .35s cubic-bezier(.3,1.4,.5,1)}
${BOARD_CSS}
@media(max-width:900px){.ki{grid-template-columns:minmax(0,1fr);gap:0}.ki-w{order:-1;height:46svh;margin-top:14px}.ki>.pl-t{padding-top:20px}}`,
  },

  // Магазин: ценники на рейке. Если на картах есть товары, на ценниках разделы этого магазина
  shop: {
    t: NOTE,
    hero: (X) => {
      const list = shopTags(X.c);
      return `<section class="hero lk-shp" data-optbox><div class="wrap">${title(X, 'sp-n', 260)}</div><div class="sp-b"><div class="wrap">${group('dept', 'Что ищете', list.map((n, i) => btn(n, `<span>${esc(n)}</span>`, 'sp-tg', `--d:${[-2, 1.4, -1, 2.2, -1.6, 1][i]}deg`)).join(''), `sp-l n${list.length}`)}</div></div>
<div class="wrap pl"><div>${tag(X)}${sub(X)}</div><div>${out('Снимите ценник: раздел попадёт в заявку')}${actions(X)}${facts(X)}</div></div>${photo(X)}</section>`;
    },
    css: () => `${PL_CSS}
.sp-n{padding:clamp(12px,1.6vw,26px) 0 clamp(16px,2vw,32px);line-height:1}
.sp-b{border-top:clamp(10px,1vw,16px) solid #3D0A10}
.sp-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:clamp(10px,1.6vw,28px)}
.sp-tg{position:relative;display:flex;align-items:flex-end;min-height:clamp(190px,21vw,310px);padding:0 0 clamp(14px,1.4vw,22px);border:0;background:none;color:#3D0A10;font:inherit;text-align:left;cursor:pointer;transform-origin:50% 0;rotate:var(--d);transition:rotate .5s cubic-bezier(.3,1.8,.5,1),translate .3s}
.sp-tg::before{content:"";position:absolute;left:0;right:0;top:clamp(34px,4vw,60px);bottom:0;background:radial-gradient(circle at 50% clamp(22px,2.2vw,32px),transparent 9px,#FFF4EC 9.5px);clip-path:polygon(50% 0,100% 20%,100% 100%,0 100%,0 20%);transition:background .2s}
.sp-tg::after{content:"";position:absolute;left:50%;top:0;width:3px;height:clamp(56px,6.2vw,92px);margin-left:-1.5px;background:#3D0A10}
.sp-tg span{position:relative;z-index:1;width:100%;padding:0 clamp(10px,1.2vw,20px);font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(17px,2vw,31px)*var(--fs));line-height:1.1;overflow-wrap:anywhere;hyphens:auto}
.sp-tg:hover{rotate:0deg}
.sp-tg[aria-pressed=true]{translate:0 10px}
.sp-tg[aria-pressed=true]::before{background:radial-gradient(circle at 50% clamp(22px,2.2vw,32px),transparent 9px,#FFD84D 9.5px)}
.pl .op-o{margin:0;font-size:17px}
.lk-shp .fx{margin-top:28px}
${CATALOG_CSS}
@media(max-width:760px){.sp-l{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}.sp-tg{min-height:150px}}`,
  },
};
