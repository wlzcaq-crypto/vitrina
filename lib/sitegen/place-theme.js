// Оформление ниш из place-niches.js: шаблоны, палитры, шрифты, порядок блоков, движение и миниатюры конструктора.
// Подключается в themes.js, autodesign.js, calm.js и builder.js. Без импортов: модуль грузится и в браузере.
const t = (id, name, desc, palette, font, radius = 'sharp') => ({ id, name, kind: id, desc, palette, font, radius, button: 'solid' });
export const PLACE_TEMPLATES = [
  t('dental', 'Зубная карта', 'Два ряда зубов: клиент нажимает на тот, что беспокоит', 'ocean', 'onest', 'soft'),
  t('vet', 'Приёмная', 'Пять зверей ждут у стойки: клиент выбирает своего и что случилось', 'cream', 'alice', 'soft'),
  t('gaming', 'Схема зала', 'Места в клубе: клиент садится рядом со своими и крутит часы', 'steel', 'tektur'),
  t('cowork', 'Месяц', 'Календарь, где видно, сколько дней вы придёте и какой тариф подойдёт', 'chalk', 'geologica'),
  t('hotel', 'Окна', 'Ночной фасад: сколько ночей, столько окон зажигается', 'navy', 'forum'),
  t('law', 'Папка', 'Папка с закладками: выбрал дело и видит, какие документы взять', 'paper', 'literata'),
  t('realty', 'Планировка', 'План квартиры, который меняется от студии до трёх комнат', 'terracotta', 'editorial'),
  t('edu', 'Тетрадь', 'Лист в клетку с расписанием: клиент отмечает удобное время', 'chalk', 'onest'),
  t('expert', 'Маркер', 'Фраза о себе, которую клиент собирает из слов', 'concrete', 'unbounded'),
  t('kidsclub', 'Ростомер', 'Ростомер на стене: возраст подсказывает занятия', 'berry', 'comfortaa', 'soft'),
  t('shop', 'Ценники', 'Ценники на рейке с настоящими разделами магазина', 'terracotta', 'geologica'),
];

// [тёмная ли, название, фон, плашка, текст, приглушённый, акцент]
const P = {
  dental: [['Мятная вода', '#CDEBE3', '#E6F6F2', '#0F3634', '#41635F', '#0C6B62'], ['Глубокая мята', '#0F4542', '#19544F', '#ECF7F3', '#A9CCC5', '#FFD3C2', 1]],
  vet: [['Рыжий бок', '#F6B65C', '#FBD59B', '#2B1A08', '#5F411A', '#6B2A12'], ['Каштан', '#4A2413', '#5C3120', '#FDEBD0', '#D3B196', '#F6B65C', 1]],
  gaming: [['Автомат с играми', '#F0512A', '#F77F5E', '#1A0A05', '#4A160A', '#1A0A05'], ['Ночной зал', '#1D1411', '#2B1F1A', '#FFF1EA', '#C9AFA4', '#FF6A3D', 1]],
  cowork: [['Светлый день', '#C9D3F5', '#E3E9FB', '#161D45', '#474F7D', '#3A35B5'], ['После шести', '#232A5C', '#2F376F', '#EEF1FF', '#B3BBE4', '#FFC65C', 1]],
  hotel: [['Поздний заезд', '#12304F', '#1B3E62', '#F5F0E2', '#AEC0D2', '#FFCF6B', 1], ['Утро в городе', '#DCE8F0', '#EFF5F9', '#11293F', '#4D6375', '#8C4A12']],
  law: [['Гербовая бумага', '#EDEFF3', '#FFFFFF', '#151B3D', '#555B7A', '#1F35B8'], ['Синие чернила', '#151B3D', '#20274F', '#F0F1F7', '#AEB4D3', '#F0B44C', 1]],
  realty: [['Розовый фасад', '#E9B9A2', '#F5D8CA', '#33140D', '#6B3F33', '#7E2412'], ['Кирпичный двор', '#42211A', '#533027', '#FBE9E0', '#D4AFA2', '#F3B45F', 1]],
  edu: [['Лист в клетку', '#F7FAFF', '#E9F0FD', '#14245C', '#4E5C8C', '#C4261D'], ['Синяя обложка', '#1B2F78', '#273C8B', '#F2F5FF', '#B7C3EE', '#FFD45C', 1]],
  expert: [['Маркер', '#DDF25A', '#EDF8A6', '#1C2105', '#4A5218', '#1C2105'], ['Чёрная доска', '#23280F', '#31371A', '#F5F8DF', '#BDC496', '#DDF25A', 1]],
  kidsclub: [['Клубничное молоко', '#FFB3BF', '#FFD6DD', '#3A0F3D', '#6E3560', '#5A2A9C'], ['Тихий час', '#43205F', '#553073', '#FFEFF4', '#D3B6E0', '#FFCF4A', 1]],
  shop: [['Красная витрина', '#A81C28', '#BB303B', '#FFF4EC', '#FAD3CE', '#FFD84D', 1], ['Обёрточная бумага', '#FBE3DF', '#FFF4F1', '#3D0A10', '#7A3F44', '#A81C28']],
};
export const PLACE_PALETTES = Object.entries(P).flatMap(([k, list]) => list.map(([name, bg, surface, ink, muted, accent, dark], i) => ({ id: `c_${k}${i ? '_2' : ''}`, name, calm: true, mode: dark ? 'dark' : 'light', kinds: [k], bg, surface, ink, muted, accent })));

const cm = (k, fonts, services, gallery, flip) => ({ pals: [`c_${k}`, `c_${k}_2`], fonts, services, gallery, flip });
export const PLACE_CALM = {
  dental: cm('dental', ['c_madefor', 'onest'], 'tabs', 'mosaic', ['steps', 'booking']),
  vet: cm('vet', ['c_mplus', 'alice'], 'split', 'offset', ['services', 'booking']),
  gaming: cm('gaming', ['tektur', 'unbounded'], 'rows', 'strip', ['services', 'contacts']),
  cowork: cm('cowork', ['geologica', 'c_advent'], 'split', 'mosaic', ['steps', 'booking']),
  hotel: cm('hotel', ['forum', 'c_gilda'], 'catalog', 'offset', ['services', 'contacts']),
  law: cm('law', ['literata', 'c_nsd'], 'accordion', 'mosaic', ['steps', 'booking']),
  realty: cm('realty', ['c_jost', 'c_oran'], 'split', 'masonry', ['services', 'booking']),
  edu: cm('edu', ['c_phil', 'c_madefor'], 'tabs', 'mosaic', ['steps', 'booking']),
  expert: cm('expert', ['c_dela', 'onest'], 'rows', 'strip', ['services', 'booking']),
  kidsclub: cm('kidsclub', ['comfortaa', 'c_shan'], 'board', 'masonry', ['features', 'booking']),
  shop: cm('shop', ['c_days', 'c_yanone'], 'catalog', 'mosaic', ['services', 'contacts']),
};

const FULL = ['services', 'about', 'features', 'gallery', 'steps', 'rating', 'booking', 'contacts', 'marquee'];
const first = (...a) => [...a, ...FULL.filter((x) => !a.includes(x))];
export const PLACE_ORDER = {
  dental: first('services', 'steps', 'features', 'rating'), vet: first('about', 'services', 'features', 'steps'), gaming: first('services', 'gallery', 'features'),
  cowork: first('services', 'gallery', 'features'), hotel: first('gallery', 'services', 'about', 'features'), law: first('services', 'features', 'steps', 'about'),
  realty: first('about', 'services', 'gallery', 'features'), edu: first('services', 'features', 'steps', 'gallery'), expert: first('about', 'services', 'features', 'steps'),
  kidsclub: first('services', 'features', 'gallery', 'about'), shop: first('services', 'gallery', 'features', 'about'),
};
export const PLACE_ON = Object.fromEntries(Object.entries(PLACE_ORDER).map(([k, v]) => [k, v.filter((x) => x !== 'marquee')]));
export const PLACE_PRESETS = Object.fromEntries(PLACE_TEMPLATES.map((x) => [x.id, [[x.id, x.palette, x.font], [x.id, 'chalk', 'geologica'], [x.id, 'ink', 'onest']]]));

// характер палитр для автоподбора
const TAGS = {
  dental: ['light calm cool modern', 'dark calm premium cool'], vet: ['light warm kids natural', 'dark warm classic'], gaming: ['light energy modern budget', 'dark energy masc modern'],
  cowork: ['light modern cool calm', 'dark modern premium'], hotel: ['dark premium calm classic', 'light calm cool natural'], law: ['light classic premium calm', 'dark classic premium masc'],
  realty: ['light warm classic calm', 'dark warm premium classic'], edu: ['light modern classic kids', 'dark modern cool'], expert: ['light energy modern', 'dark modern premium'],
  kidsclub: ['light kids fem warm', 'dark kids calm'], shop: ['dark warm energy', 'light warm fem classic'],
};
export const PLACE_TAGS = Object.fromEntries(Object.entries(TAGS).flatMap(([k, [a, b]]) => [[`c_${k}`, a], [`c_${k}_2`, b]]));

export const PLACE_MOTION = {
  dental: ['.9s', '12px', 'inset(0 0 100% 0)', 1], vet: ['.8s', '14px', 'inset(100% 0 0 0)', 1], gaming: ['.4s', '10px', 'inset(0 100% 0 0)', 1], cowork: ['.7s', '12px', 'inset(0 0 100% 0)', 1],
  hotel: ['1.3s', '16px', 'inset(0)', 0], law: ['.8s', '10px', 'inset(0 0 100% 0)', 1], realty: ['.9s', '16px', 'inset(0 100% 0 0)', 1], edu: ['.7s', '12px', 'inset(0 0 100% 0)', 1],
  expert: ['.5s', '12px', 'inset(0 100% 0 0)', 1], kidsclub: ['.7s', '18px', 'inset(100% 0 0 0)', 1], shop: ['.6s', '14px', 'inset(0 0 100% 0)', 1],
};

// миниатюры для конструктора: W фон, r прямоугольник, c круг
export const placeThumbs = (W, r, c) => ({
  dental: W('#CDEBE3', r(5, 5, 34, 7, '#0F3634') + [0, 1, 2, 3, 4, 5, 6].map((i) => r(5 + i * 8, 18, 7, 10, i === 2 ? '#0C6B62' : '#FFFFFF', 2) + r(5 + i * 8, 30, 7, 9, '#FFFFFF', 2)).join('')),
  vet: W('#F6B65C', r(5, 5, 40, 7, '#2B1A08') + ['#8B8F98', '#C98A4B', '#FFFFFF', '#5FA463'].map((f, i) => c(11 + i * 14, 26, 6, f)).join('') + r(0, 32, 64, 3, '#6B2A12')),
  gaming: W('#F0512A', r(5, 5, 36, 7, '#1A0A05') + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => r(5 + (i % 5) * 11, 18 + (i > 4 ? 11 : 0), 9, 7, i === 6 || i === 7 ? '#FFF1EA' : '#1A0A05')).join('')),
  cowork: W('#C9D3F5', r(5, 5, 24, 8, '#161D45') + r(5, 18, 16, 2, '#474F7D') + [...Array(20)].map((_, i) => r(33 + (i % 5) * 6, 6 + Math.floor(i / 5) * 8, 5, 6, i < 9 ? '#3A35B5' : '#E3E9FB')).join('')),
  hotel: W('#12304F', r(5, 7, 22, 8, '#F5F0E2') + r(34, 4, 25, 40, '#2A5178') + [...Array(12)].map((_, i) => r(37 + (i % 3) * 7, 8 + Math.floor(i / 3) * 8, 5, 5, i < 5 ? '#FFCF6B' : '#0C2238')).join('')),
  law: W('#EDEFF3', r(5, 6, 22, 8, '#151B3D') + r(32, 6, 10, 5, '#1F35B8') + r(32, 10, 27, 30, '#1F35B8') + r(35, 13, 21, 24, '#FFFFFF') + [17, 21, 25, 29].map((y) => r(38, y, 14, 1, '#151B3D')).join('')),
  realty: W('#E9B9A2', r(5, 6, 22, 8, '#33140D') + r(31, 7, 28, 30, '#FFF8F4') + '<path d="M31 7h28v30H31zM45 7v14M31 21h9M45 21h14M45 28v9" fill="none" stroke="#33140D" stroke-width="2"/>'),
  edu: W('#F7FAFF', '<path d="M0 6h64M0 12h64M0 18h64M0 24h64M0 30h64M0 36h64M8 0v44M16 0v44M24 0v44M32 0v44M40 0v44M48 0v44M56 0v44" stroke="#C6D5F2" stroke-width=".7"/>' + r(5, 5, 32, 7, '#14245C') + '<path d="M52 0v44" stroke="#C4261D"/>' + r(16, 24, 8, 6, '#14245C') + r(32, 30, 8, 6, '#14245C')),
  expert: W('#DDF25A', r(5, 6, 50, 8, '#1C2105') + r(5, 20, 14, 5, '#1C2105') + r(21, 20, 22, 5, '#FFFFFF') + r(5, 29, 26, 5, '#FFFFFF') + r(33, 29, 18, 5, '#1C2105')),
  kidsclub: W('#FFB3BF', r(5, 6, 28, 8, '#3A0F3D', 2) + r(44, 0, 7, 44, '#FFCF4A') + [6, 12, 18, 24, 30, 36].map((y) => r(44, y, 4, 1, '#3A0F3D')).join('') + c(58, 24, 4, '#5A2A9C') + r(55, 29, 6, 15, '#5A2A9C', 2)),
  shop: W('#A81C28', r(5, 5, 38, 8, '#FFF4EC') + r(0, 20, 64, 2, '#3D0A10') + [5, 20, 35, 50].map((x, i) => r(x, 24, 11, 14, i === 1 ? '#FFD84D' : '#FFF4EC')).join('')),
});
export const PLACE_THUMB_NAMES = { dental: 'стоматология', vet: 'ветклиника', gaming: 'компьютерный клуб', cowork: 'коворкинг', hotel: 'отель', law: 'юрист', realty: 'недвижимость', edu: 'обучение', expert: 'эксперт с курсом', kidsclub: 'детский центр', shop: 'магазин' };
