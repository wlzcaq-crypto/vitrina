// Автоподбор оформления под конкретное заведение, а не под нишу в целом.
// Читает название, рубрики, описание, особенности, прайс и уровень цен, находит «характер» заведения
// (дорогое или народное, мужское или женское, детское, спокойное, спортивное, природное, классика или модное)
// и оценивает каждую палитру и шрифт по этому характеру. Возвращает список сочетаний от лучшего к худшему
// с объяснением, почему так. Один и тот же лид всегда получает тот же список, разные заведения — разный.
import { PALETTES, FONT_PAIRS, PRESETS, CALM, templateFor } from './themes.js';
import { siteKind } from './defaults.js';
import { PLACE_TAGS } from './place-theme.js';

// ── черты характера: слова в данных заведения ──
const TRAITS = {
  dark: /премиум|premium|lux|люкс|vip|lounge|лаунж|(?:^|[^а-яa-z])бар(?![а-яa-z])|(?:^|[^а-яa-z])bar(?![а-яa-z])|black|чёрн|черн|night|ночн|кальян|hookah|gentle|джентл|стейк|steak|гриль|grill|винн|wine|brutal|брутал|garage|гараж|детейлинг|detailing|tuning|тюнинг|fight|файт|noir|нуар|dark/i,
  light: /дет(?:ск|и)|kids|семей|мам|baby|бэби|кондитер|десерт|dessert|sweet|cake|торт|цвет[оы]|flower|bloom|эко(?![а-я]{3})|eco|утр|завтрак|breakfast|brunch|бранч|пилатес|pilates|stretch|растяж|white|бел(?:ый|ая|ое)|светл|солн|sun/i,
  premium: /премиум|premium|lux|люкс|vip|бутик|boutique|atelier|ателье|спа(?![а-я])|spa(?![a-z])|lounge|лаунж|signature|private|приват|haute|couture|кутюр|элит|elite|royal|роял|гранд|grand|дизайнер|designer|авторск/i,
  budget: /эконом|недорог|дешев|дёшев|народн|экспресс|express|низк(?:ие|им) цен|скидк|акци|стандарт|бюджет|самообслуж|стрит|street|шаурм|столов|фастфуд|fast ?food|24 ?ч|круглосуточ/i,
  masc: /мужск|барбер|barber|gentle|джентл|brutal|брутал|бород|beard|man(?![a-z])|men(?![a-z])|гараж|garage|тюнинг|бокс(?:ёр|ер)?(?![а-я])|fight|единоборств|шиномонтаж|кузов|мото|moto|охот|рыбал/i,
  fem: /женск|lady|леди|бьюти|beauty|nail|ногт|маникюр|педикюр|ресниц|бров|lash|brow|розов|pink|rose|принцесс|princess|девич|girl|диva|дива|глянц|депиляц|шугар|эпиляц|визаж|макияж/i,
  kids: /дет(?:ск|и)|kids|baby|бэби|ребён|ребен|малыш|семей|family|мам[аыи]|игров/i,
  calm: /спа(?![а-я])|spa(?![a-z])|массаж|massage|релакс|relax|йог|yoga|медитац|пилатес|pilates|stretch|растяж|арома|aroma|чайн|tea(?![a-z])|дыхан|тишин|уют|cozy|hygge|балан|harmony|гармон/i,
  energy: /кросс|cross|fight|бокс|единоборств|power|пауэр|энерг|драйв|drive|тренаж|бодибил|муай|mma|ммa|спорт|sport|тайм|hiit|функциональ|turbo|турбо|racing|гонк|дрифт|neon|неон|street|стрит/i,
  natural: /эко(?![а-я]{3})|eco|green|зелён|зелен|сад|garden|флор|трав|herb|органик|organic|веган|vegan|натурал|natural|лес|forest|ферм|farm|дерев|дуб(?![а-я]{2})|wood|лён|лен(?![а-я])|крафт|craft|хлеб|закваск|ремесл/i,
  classic: /классик|classic|традиц|ретро|retro|vintage|винтаж|старин|(?:с|since|est\.?) ?(?:19|20)\d\d|семейн|домашн|бабушк|династ|итальян|франц|венск|английск|english|британ|old|олд|ностальг|кофейн|пекарн|булочн/i,
  modern: /(?:^|[^а-я])lab(?![a-z])|лаб(?![а-я])|tech|smart|digital|neo(?![a-z])|нео(?![а-я])|urban|урбан|loft|лофт|concept|концепт|space|спейс|hub|хаб|point|поинт|pro(?![a-z])|про(?![а-я])|(?:^|[^а-я])go(?![a-z])|минимал|minimal|cyber|кибер|future|будущ|new(?![a-z])|нью/i,
  warm: /кофе|coffee|какао|шоколад|chocolate|корица|выпеч|пекар|хлеб|печ[ьк]|уют|тепл|тёпл|камин|гриль|барбекю|bbq|медов|мёд|карамел|caramel|осен/i,
  cool: /море|sea|ocean|океан|бассейн|pool|аква|aqua|лёд|лед(?![а-я])|ice|айс|синий|blue|fresh|фреш|свеж|арктик|north|север|мят|mint/i,
};
const TRAIT_NAMES = {
  dark: 'вечернее', light: 'светлое, дневное', premium: 'дорогое', budget: 'народное', masc: 'мужское', fem: 'женское',
  kids: 'детское, семейное', calm: 'спокойное', energy: 'энергичное', natural: 'природное', classic: 'классика', modern: 'модное', warm: 'тёплое', cool: 'свежее',
};

// ── характер палитр и шрифтов ──
const PAL_TAGS = {
  ...PLACE_TAGS,
  tobacco: 'dark masc classic premium warm', graphite: 'dark masc modern energy', bone: 'light masc classic', porcelain: 'light fem classic premium',
  blush: 'light fem calm warm', nude: 'light fem calm natural', noir: 'dark premium fem', atelier: 'light premium classic',
  oxblood: 'dark premium classic masc', olive: 'light natural classic', espresso: 'dark classic warm', paper: 'light modern classic',
  crust: 'light warm classic kids', sand: 'light calm natural', volt: 'dark energy modern', concrete: 'light energy modern budget',
  steel: 'dark energy masc modern', ink: 'dark modern cool', sage: 'light calm natural', clay: 'light natural warm calm',
  moss: 'dark natural calm', garage: 'dark masc budget energy', workshop: 'light budget modern', navy: 'dark masc premium cool classic',
  cream: 'light classic warm', lilac: 'light fem modern kids calm', cherry: 'dark fem modern energy', champagne: 'light premium fem classic',
  terracotta: 'light warm modern', berry: 'light fem warm kids', crimson: 'dark energy masc', ocean: 'light cool calm kids modern',
  dusk: 'dark calm premium fem', racing: 'dark energy masc premium', mint: 'light cool natural modern kids', chalk: 'light modern budget cool',
  gypsum: 'light premium classic calm', graphite_bronze: 'dark premium masc classic', linen: 'light natural classic calm',
  c_brass: 'dark masc classic premium warm', c_brass_l: 'light masc classic', c_rose: 'light fem calm warm', c_rose_d: 'dark fem premium',
  c_wine: 'light fem classic premium', c_wine_d: 'dark fem premium', c_olive: 'light natural classic', c_olive_d: 'dark classic warm',
  c_terra: 'light warm classic kids', c_terra_d: 'dark warm classic', c_brick: 'dark energy masc', c_brick_l: 'light energy modern budget',
  c_sage: 'light calm natural', c_sage_d: 'dark calm natural premium', c_steel: 'dark masc modern energy', c_steel_l: 'light masc budget modern',
  c_ink: 'light modern classic calm', c_ink_d: 'dark modern premium',
  c_ceil: 'dark modern calm premium', c_ceil_l: 'light modern calm', c_fur: 'light natural classic calm', c_fur_d: 'dark natural premium warm',
  c_brk: 'dark warm masc energy', c_brk_l: 'light warm classic', c_win: 'light natural cool kids', c_win_d: 'dark natural calm',
  c_mst: 'dark masc modern', c_mst_l: 'light modern budget', c_cln: 'light modern energy', c_cln_d: 'dark energy modern',
  c_flr: 'dark natural premium classic', c_flr_l: 'light natural calm', c_grd: 'light natural kids', c_grd_d: 'dark natural calm premium',
  c_flw: 'light fem warm', c_flw_d: 'dark fem premium', c_pet: 'light kids cool', c_pet_d: 'dark modern cool',
  c_pho: 'light modern', c_pho_d: 'dark modern premium', c_sna: 'dark warm calm premium', c_sna_l: 'light cool calm',
  c_stone: 'light natural classic calm premium', c_stone_d: 'dark natural premium modern',
  c_show: 'dark premium masc modern', c_show_l: 'light premium calm classic', c_show_m: 'dark premium natural classic calm',
};
const FONT_TAGS = {
  cond: 'masc energy modern', prata: 'fem classic premium', classic: 'premium classic fem calm', brygada: 'classic warm',
  yeseva: 'classic warm fem kids', unbounded: 'modern energy', tenor: 'calm premium modern', tektur: 'modern masc energy',
  geologica: 'modern budget', onest: 'modern budget', editorial: 'premium classic', condensed: 'masc energy',
  lora: 'classic warm calm', alice: 'classic fem kids warm', forum: 'premium classic', kelly: 'masc classic',
  russo: 'energy masc modern', comfortaa: 'kids fem calm modern', literata: 'classic calm natural',
  c_playf: 'fem premium classic', c_notoc: 'masc premium classic', c_alumni: 'masc energy modern classic', c_dela: 'energy modern masc',
  c_oran: 'classic premium natural', c_days: 'masc energy modern', c_mplus: 'kids modern calm',
  c_yanone: 'masc modern budget', c_monta: 'modern kids energy', c_nsd: 'premium classic', c_bona: 'classic natural warm',
  c_gabr: 'fem warm classic', c_shan: 'kids modern warm', c_advent: 'modern premium', c_phil: 'classic warm calm',
  c_madefor: 'modern calm budget', c_jost: 'modern premium masc', c_gilda: 'classic premium fem calm',
};
const tagsOf = (map, id) => new Set((map[id] || '').split(' ').filter(Boolean));

// ── соседние шаблоны: заведение на стыке ниш получает шаблон, который ему ближе ──
// (только пары с похожими предметами, чтобы у кафе не появился столб барбера)
const SWITCH = [
  { from: 'cafe', to: 'bakery', re: /пекарн|булочн|кондитер|выпеч|хлеб|торт|десерт|круассан|bakery|patisserie|пончик/i },
  { from: 'bakery', to: 'cafe', re: /кофейн|coffee|кофе|бистро|bistro|завтрак|бранч|brunch|ресторан|кухн/i },
  { from: 'beauty', to: 'nails', re: /маникюр|педикюр|nail|ногт/i, only: /маникюр|педикюр|nail|ногт|ресниц|бров/i },
  { from: 'nails', to: 'beauty', re: /парикмах|стрижк|окрашив|hair|волос|косметолог/i },
  { from: 'generic', to: 'relief', re: /мебел|интерьер|дизайн|архитект|ремонт|отделк|камен|плитк|керамик|дерев|кожан|ателье|atelier|галере|фото ?студ|ювелир|часов|цвет[оы]|флорист|салон штор|текстил|сантехн|двер|окн|потол|стро/i },
];

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return h;
}

// Цвет из названия: «Красный», «Lime», «Изумруд» → свой акцент
const COLOR_WORDS = [
  [/красн|(?:^|[^a-z])red(?![a-z])|алый|алая|scarlet|рубин|ruby/i, '#C8352B', 'красный'],
  [/бордо|bordeaux|марсал|burgundy/i, '#8E2335', 'бордовый'],
  [/вишн|cherry/i, '#B3244A', 'вишнёвый'],
  [/роз(?:ов|а(?![а-я]))|pink|(?:^|[^a-z])rose(?![a-z])|фуксия|fuchsia/i, '#D24A7C', 'розовый'],
  [/коралл|coral/i, '#E8645A', 'коралловый'],
  [/оранж|orange|апельсин|мандарин|тыкв/i, '#E8732A', 'оранжевый'],
  [/золот|gold|янтар|amber|медов|honey/i, '#C49A3A', 'золотой'],
  [/жёлт|желт|yellow|лимон|lemon|солнеч|sunny/i, '#E2B52A', 'жёлтый'],
  [/лайм|lime|оливк|olive/i, '#7FA83A', 'зелёный'],
  [/изумруд|emerald|малахит/i, '#12825E', 'изумрудный'],
  [/зелён|зелен|green|мох|moss|лес(?![а-я])|forest/i, '#2F8150', 'зелёный'],
  [/мят|mint|бирюз|turquoise|тиффани|tiffany|аквамар/i, '#1A9C93', 'бирюзовый'],
  [/син(?:ий|яя|ее|ие)|blue|сапфир|sapphire|индиго|indigo|navy|море|ocean/i, '#2D5BD0', 'синий'],
  [/голуб|sky|небес/i, '#3D8FD6', 'голубой'],
  [/фиолет|violet|purple|лаванд|lavender|сирен|lilac|аметист/i, '#7A4FC2', 'фиолетовый'],
  [/шоколад|chocolate|кофейн(?:ый|ая)|какао|cocoa/i, '#7B4A2E', 'шоколадный'],
  [/медн|copper|бронз|bronze/i, '#B0753E', 'медный'],
];

export function colorFromName(name = '') {
  for (const [re, hex, label] of COLOR_WORDS) if (re.test(name)) return { hex, label };
  return null;
}

// Текст для анализа и найденные черты с весами
export function readTraits(lead = {}, priceLevel = 0) {
  const goods = (lead.goods || []).slice(0, 40).map((g) => [g?.name, g?.category].filter(Boolean).join(' '));
  const strong = [lead.name, ...(lead.rubrics || [])].filter(Boolean).join(' · ');
  const weak = [lead.description, ...(lead.features || []), ...goods].filter(Boolean).join(' · ');
  const w = {};
  const why = {};
  // слово целиком, а не кусок совпадения: «Кондитерская», а не «Кондитер»
  const word = (src, m) => {
    const L = /[а-яёa-z0-9-]/i;
    let i = m.index, j = m.index + m[0].length;
    while (i < j && !L.test(src[i])) i++;
    while (i > 0 && L.test(src[i - 1])) i--;
    while (j < src.length && L.test(src[j])) j++;
    return src.slice(i, j).slice(0, 30);
  };
  for (const [k, re] of Object.entries(TRAITS)) {
    const a = strong.match(re), b = weak.match(re);
    const v = (a ? 2 : 0) + (b ? 1 : 0);
    if (v) {
      w[k] = v;
      why[k] = a ? word(strong, a) : word(weak, b);
    }
  }
  if (priceLevel > 0) { w.premium = (w.premium || 0) + 1.5; why.premium ||= 'цены выше обычных'; }
  if (priceLevel < 0) { w.budget = (w.budget || 0) + 1.5; why.budget ||= 'цены ниже обычных'; }
  const r = Number(lead.rating) || 0, n = Number(lead.reviews) || 0;
  if (r >= 4.8 && n >= 150) { w.premium = (w.premium || 0) + 0.5; }
  // противоположности гасят друг друга
  for (const [a, b] of [['dark', 'light'], ['premium', 'budget'], ['masc', 'fem'], ['calm', 'energy'], ['warm', 'cool']]) {
    if (w[a] && w[b]) {
      const d = w[a] - w[b];
      if (d > 0) { w[a] = d; delete w[b]; } else if (d < 0) { w[b] = -d; delete w[a]; } else { delete w[a]; delete w[b]; }
    }
  }
  // мужское и детское тянут к тёмному и светлому
  if (w.masc && !w.light) w.dark = (w.dark || 0) + 0.5;
  if ((w.kids || w.fem) && !w.dark) w.light = (w.light || 0) + 0.5;
  return { w, why };
}

// «Шоуруму» нужны настоящие снимки: первый экран, направления и галерея держатся на них
const SHOW_PHOTOS = 4;
const photoCount = (lead) => new Set((lead.photos || []).filter(Boolean)).size;

function layoutFor(kind, lead, w, mood) {
  const text = [lead.name, ...(lead.rubrics || [])].filter(Boolean).join(' ');
  const all = [text, lead.description, ...(lead.goods || []).slice(0, 20).map((g) => g?.name)].filter(Boolean).join(' ');
  const own = kind === 'interior' ? 'relief' : templateFor(kind).id;
  // дорогое заведение из услуг, интерьеров и мебели с фотографиями: «Шоурум».
  // Мебель сама по себе стоит дорого, поэтому одной цены мало, нужно слово: премиум, авторская, бутик
  if (mood === 'calm' && ['generic', 'interior', 'furniture'].includes(kind) && (w.premium || 0) >= 2 && (kind !== 'furniture' || TRAITS.premium.test(all)) && photoCount(lead) >= SHOW_PHOTOS) return { layout: 'showroom', reason: 'дорогое заведение с фотографиями' };
  for (const s of SWITCH) {
    if (s.from !== kind) continue;
    // переключаем, только если название или рубрики явно про соседнюю нишу
    if (s.re.test(text) && (!s.only || s.only.test(text))) {
      // но не если в названии есть и своя ниша
      const ownWord = { cafe: /кафе|cafe|кофейн|ресторан/i, bakery: /пекарн|булочн|bakery/i, beauty: /салон|парикмах|стрижк|hair/i, nails: /маникюр|nail|ногт/i, generic: /$^/ }[kind];
      if (ownWord && ownWord.test(lead.name || '')) continue;
      { const m = s.re.exec(text); return { layout: s.to, reason: m ? text.slice(m.index).match(/^[а-яёa-z0-9-]+/i)?.[0] || m[0] : '' }; }
    }
  }
  if (kind === 'generic' && /(?:^|[^а-я])(премиум|элит|бутик|atelier|ателье|дизайн)/i.test(all)) return { layout: 'relief', reason: 'стиль заведения' };
  return { layout: own, reason: '' };
}

const PRESET_KINDS = (layout) => (layout === 'relief' || layout === 'showroom' ? 'generic' : layout);

// Сочетания-кандидаты: палитры ниши (и шаблона) × шрифты, встречавшиеся в удачных сочетаниях
function pools(kind, layout, mood = 'calm') {
  const pk = PRESET_KINDS(layout);
  if (mood === 'calm') {
    // спокойный стиль: палитры и шрифты нарисованы под шаблон, чужие не подмешиваем
    const cm = CALM[layout] || CALM[pk] || CALM.generic;
    const palIds = new Set(cm.pals);
    const fontIds = new Set(cm.fonts);
    return {
      pals: PALETTES.filter((p) => palIds.has(p.id)),
      fonts: FONT_PAIRS.filter((f) => fontIds.has(f.id)),
      presets: new Set(cm.pals.map((p, i) => `${p}|${cm.fonts[i] || cm.fonts[0]}`)),
    };
  }
  const kinds = new Set([kind, pk]);
  const pals = PALETTES.filter((p) => !p.calm && p.kinds?.some((k) => kinds.has(k)));
  const presetFonts = new Set([...(PRESETS[kind] || []), ...(PRESETS[pk] || [])].map(([, , f]) => f));
  presetFonts.add(templateFor(layout).font);
  if (layout === 'relief') ['editorial', 'literata', 'lora', 'forum', 'onest'].forEach((f) => presetFonts.add(f));
  const fonts = FONT_PAIRS.filter((f) => !f.calm && presetFonts.has(f.id));
  const presets = new Set([...(PRESETS[kind] || []), ...(PRESETS[pk] || [])].map(([, p, f]) => `${p}|${f}`));
  return { pals, fonts, presets };
}

function score(tags, w) {
  let s = 0;
  for (const [k, v] of Object.entries(w)) if (tags.has(k)) s += v;
  return s;
}

/**
 * Список сочетаний для заведения, лучшее первым.
 * lead: { name, kind, rubrics, description, features, goods, rating, reviews, address }
 * Возвращает [{ layout, palette, font, radius, button, accent, heroImage, score, reason }]
 */
export function designOptions(lead = {}, priceLevel = 0, { limit = 8, mood = 'calm' } = {}) {
  mood = mood === 'bright' ? 'bright' : 'calm';
  const kind = siteKind(lead);
  const { w, why } = readTraits(lead, priceLevel);
  const lay = layoutFor(kind, lead, w, mood);
  const layout = lay.layout;
  const t = templateFor(layout);
  const { pals, fonts, presets } = pools(kind, layout, mood);
  const calmDef = mood === 'calm' ? CALM[layout] || CALM.generic : null;
  const seed = hash(`${lead.name}|${lead.address || ''}`);
  const jitter = (id) => ((hash(id + '|' + seed) % 1000) / 1000) * 0.6; // ровные оценки решает название
  const wantMode = (w.dark || 0) - (w.light || 0);

  const palScore = (p) => {
    let s = score(tagsOf(PAL_TAGS, p.id), w);
    if (wantMode > 0) s += p.mode === 'dark' ? 2 + wantMode : -1.5;
    if (wantMode < 0) s += p.mode === 'light' ? 2 - wantMode : -1.5;
    if (p.id === (calmDef ? calmDef.pals[0] : t.palette)) s += 0.4 + (calmDef?.lean || 0); // родная палитра шаблона чуть впереди
    return s + jitter(p.id);
  };
  const fontScore = (f) => score(tagsOf(FONT_TAGS, f.id), w) + (f.id === (calmDef ? calmDef.fonts[0] : t.font) ? 0.5 : 0) + jitter(f.id);

  const rankedPals = pals.map((p) => [p, palScore(p)]).sort((a, b) => b[1] - a[1]);
  const rankedFonts = fonts.map((f) => [f, fontScore(f)]).sort((a, b) => b[1] - a[1]);

  // к каждой палитре лучший шрифт (с бонусом за проверенное сочетание), палитры не повторяются в первых вариантах
  const combos = [];
  for (const [p, ps] of rankedPals) {
    let best = null;
    for (const [f, fs] of rankedFonts) {
      const s = ps + fs * 0.8 + (presets.has(`${p.id}|${f.id}`) ? 1.2 : 0);
      if (!best || s > best.s) best = { p, f, s };
    }
    if (best) combos.push(best);
    // в спокойном стиле вариантов мало, поэтому показываем и остальные шрифты ниши с этой палитрой
    if (calmDef) for (const [f, fs] of rankedFonts) if (f !== best?.f) combos.push({ p, f, s: ps + fs * 0.8 - 1 });
  }
  combos.sort((a, b) => b.s - a.s);

  // «Шоурум» третьим вариантом для любой ниши, если хватает фотографий: его можно выбрать кнопкой «Подобрать»
  const list = combos.map((x) => ({ ...x, layout }));
  if (calmDef && layout !== 'showroom' && photoCount(lead) >= SHOW_PHOTOS) {
    const cm = CALM.showroom;
    const p = PALETTES.filter((x) => cm.pals.includes(x.id)).map((x) => [x, palScore(x)]).sort((a, b) => b[1] - a[1])[0];
    const f = FONT_PAIRS.filter((x) => cm.fonts.includes(x.id)).map((x) => [x, fontScore(x)]).sort((a, b) => b[1] - a[1])[0];
    const at = Math.min(2, list.length);
    list.splice(at, 0, { p: p[0], f: f[0], s: Math.min(list[at - 1].s, p[1] + f[1] * 0.8), layout: 'showroom' });
  }

  // цвет из названия (красный, синий…) только для яркого стиля: в спокойном акцент приглушённый, из палитры
  const accent = mood === 'calm' ? null : colorFromName(lead.name || '');
  const traits = Object.entries(w).filter(([k]) => TRAIT_NAMES[k]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const traitText = traits.map(([k]) => `${TRAIT_NAMES[k]}${why[k] ? ` («${why[k]}»)` : ''}`).join(', ');

  return list.slice(0, limit).map(({ p, f, s, layout: own }, i) => {
    const bits = [];
    const tp = templateFor(own);
    if (own !== layout) bits.push(`шаблон «${tp.name}» для дорогих клиентов, фотографий хватает`);
    if (i === 0 && traitText) bits.push(`Характер: ${traitText}`);
    if (i === 0 && mood === 'calm') bits.push('спокойный стиль');
    else if (i === 0) bits.push('Особых примет нет, взят стиль ниши');
    if (lay.reason && layout !== templateFor(kind).id) bits.push(`шаблон «${t.name}», потому что «${lay.reason}»`);
    if (accent && i === 0) bits.push(`цвет из названия: ${accent.label}`);
    return {
      layout: own, palette: p.id, font: f.id, mood,
      radius: mood === 'calm' ? (tp.radius === 'round' ? 'soft' : tp.radius) : tp.radius,
      button: mood === 'calm' && tp.button === 'pill' ? 'solid' : tp.button,
      // цвет из названия только в первом варианте: дальше пусть палитра покажет себя
      accent: accent && i === 0 ? accent.hex : '',
      heroImage: '',
      score: Math.round(s * 10) / 10,
      reason: bits.join('; '),
      paletteName: p.name, fontName: f.name,
    };
  });
}

// Лучшее сочетание (замена themes.designFor)
export function designFor(lead = {}, priceLevel = 0, mood = 'calm') {
  const [best] = designOptions(lead, priceLevel, { limit: 1, mood });
  if (best) {
    const { score: _s, reason: _r, paletteName: _p, fontName: _f, ...theme } = best;
    return theme;
  }
  const t = templateFor(lead.kind);
  return { layout: t.id, palette: t.palette, font: t.font, radius: t.radius, button: t.button, accent: '', heroImage: '', mood };
}

// Следующее сочетание после текущего (кнопка «Подобрать»): идём по списку от лучшего, по кругу
export function nextDesign(lead, priceLevel, current = {}) {
  const list = designOptions(lead, priceLevel, { limit: 8, mood: current.mood });
  if (!list.length) return null;
  const i = list.findIndex((o) => o.layout === current.layout && o.palette === current.palette && o.font === current.font);
  const pick = list[(i + 1) % list.length];
  return { ...pick, index: (i + 1) % list.length, total: list.length };
}
