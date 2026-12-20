// Шаблоны, палитры, шрифтовые пары. Чистый ESM: работает и в Node, и в браузере (конструктор).

// Девять шаблонов, по одному на нишу. Это разные по структуре страницы, а не перекраска.
export const TEMPLATES = [
  { id: 'barber', name: 'Цех', kind: 'barber', desc: 'Тёмный, золото и свечение, 3D-столб, прайс как табло', palette: 'tobacco', font: 'cond', radius: 'sharp', button: 'solid' },
  { id: 'nails', name: 'Пудра', kind: 'nails', desc: 'Светлый, перламутр, глянцевые капли, прайс по вкладкам', palette: 'porcelain', font: 'prata', radius: 'round', button: 'pill' },
  { id: 'beauty', name: 'Ателье', kind: 'beauty', desc: 'Тёмный люкс, розовое золото, портрет в светящемся кольце', palette: 'noir', font: 'classic', radius: 'sharp', button: 'solid' },
  { id: 'cafe', name: 'Бистро', kind: 'cafe', desc: 'Парящие тарелки, меню с предзаказом, фото лентой', palette: 'olive', font: 'brygada', radius: 'soft', button: 'solid' },
  { id: 'bakery', name: 'Печь', kind: 'bakery', desc: 'Тёплое свечение печи, витрина с корзиной заказа', palette: 'crust', font: 'yeseva', radius: 'round', button: 'pill' },
  { id: 'fitness', name: 'Зал', kind: 'fitness', desc: 'Неон, объёмный шрифт, пульс, абонементы', palette: 'volt', font: 'unbounded', radius: 'sharp', button: 'solid' },
  { id: 'yoga', name: 'Дыхание', kind: 'yoga', desc: 'Дышащая сфера, воздух, мягкое сияние', palette: 'sage', font: 'tenor', radius: 'round', button: 'pill' },
  { id: 'auto', name: 'Бокс', kind: 'auto', desc: 'Тахометр, 3D-сетка, сканер, таблица работ', palette: 'garage', font: 'tektur', radius: 'sharp', button: 'solid' },
  { id: 'generic', name: 'Сетка', kind: 'generic', desc: 'Сияющий градиент, стеклянные карточки, подходит всем', palette: 'chalk', font: 'geologica', radius: 'soft', button: 'solid' },
  { id: 'relief', name: 'Рельеф', kind: 'generic', desc: 'Редакционная сетка, крупное фото и фактура материала', palette: 'linen', font: 'editorial', radius: 'sharp', button: 'solid' },
];
// Совместимость: раньше раскладки назывались LAYOUTS, сервер и ИИ пишут theme.layout
export const LAYOUTS = TEMPLATES;
const OLD_LAYOUTS = new Set(['poster', 'split', 'cards']);

export const PALETTES = [
  // барбершоп
  { id: 'tobacco', name: 'Табак', mode: 'dark', kinds: ['barber', 'cafe'], bg: '#14110E', surface: '#1E1915', ink: '#F0E7D9', muted: '#A69886', accent: '#C9A25C' },
  { id: 'graphite', name: 'Графит', mode: 'dark', kinds: ['barber', 'auto', 'fitness'], bg: '#121212', surface: '#1B1B1C', ink: '#EDEDE8', muted: '#9B9B94', accent: '#E8A33D' },
  { id: 'bone', name: 'Кость', mode: 'light', kinds: ['barber', 'generic'], bg: '#ECE9E3', surface: '#F7F5F1', ink: '#161514', muted: '#68645D', accent: '#9E2B25' },
  // маникюр
  { id: 'porcelain', name: 'Фарфор', mode: 'light', kinds: ['nails', 'beauty'], bg: '#F7F2EF', surface: '#FFFFFF', ink: '#2B2024', muted: '#83727A', accent: '#9C2F4A' },
  { id: 'blush', name: 'Пудра', mode: 'light', kinds: ['nails', 'beauty'], bg: '#F6ECE6', surface: '#FCF6F2', ink: '#2A1D1B', muted: '#7A625C', accent: '#A94A44' },
  { id: 'nude', name: 'Нюд', mode: 'light', kinds: ['nails', 'beauty', 'yoga'], bg: '#F2EDE7', surface: '#FBF8F4', ink: '#241F1B', muted: '#7C7167', accent: '#8A5A3F' },
  // салон
  { id: 'noir', name: 'Нуар', mode: 'dark', kinds: ['beauty', 'nails'], bg: '#100C0D', surface: '#1B1416', ink: '#F5ECE8', muted: '#A8948F', accent: '#E8A88E' },
  { id: 'atelier', name: 'Ателье', mode: 'light', kinds: ['beauty'], bg: '#EEE8E1', surface: '#F8F4EF', ink: '#231E1A', muted: '#776C63', accent: '#6E3B2E' },
  { id: 'oxblood', name: 'Бордо', mode: 'dark', kinds: ['beauty', 'barber'], bg: '#170E10', surface: '#211518', ink: '#F3E9E6', muted: '#AA9490', accent: '#E8725E' },
  // кафе
  { id: 'olive', name: 'Олива', mode: 'light', kinds: ['cafe', 'bakery'], bg: '#EEEDE4', surface: '#F8F7F0', ink: '#1F241C', muted: '#666B59', accent: '#2F5A3C' },
  { id: 'espresso', name: 'Эспрессо', mode: 'dark', kinds: ['cafe', 'bakery'], bg: '#17120E', surface: '#201A14', ink: '#F1E8DB', muted: '#A39580', accent: '#DB8B4C' },
  { id: 'paper', name: 'Бумага', mode: 'light', kinds: ['cafe', 'generic'], bg: '#F6F1E8', surface: '#FCF9F3', ink: '#1E1A15', muted: '#6F665A', accent: '#1F4E79' },
  // пекарня
  { id: 'crust', name: 'Корочка', mode: 'light', kinds: ['bakery', 'cafe'], bg: '#F5EDE1', surface: '#FFF9F0', ink: '#2E2117', muted: '#7B6855', accent: '#A9551F' },
  { id: 'sand', name: 'Песок', mode: 'light', kinds: ['bakery', 'yoga'], bg: '#F2E9DA', surface: '#FAF4E8', ink: '#25201A', muted: '#746856', accent: '#1D5C58' },
  // фитнес
  { id: 'volt', name: 'Вольт', mode: 'dark', kinds: ['fitness', 'auto'], bg: '#0A0B0D', surface: '#14161A', ink: '#F2F4F0', muted: '#8C938C', accent: '#C6FF3D' },
  { id: 'concrete', name: 'Бетон', mode: 'light', kinds: ['fitness', 'auto'], bg: '#E6E6E2', surface: '#F3F3F0', ink: '#111111', muted: '#5C5C58', accent: '#E8461B' },
  { id: 'steel', name: 'Сталь', mode: 'dark', kinds: ['fitness', 'auto'], bg: '#0F1113', surface: '#181B1E', ink: '#EEF0F1', muted: '#8E979C', accent: '#F26B2A' },
  { id: 'ink', name: 'Чернила', mode: 'dark', kinds: ['fitness', 'generic'], bg: '#0B0E14', surface: '#131824', ink: '#EAF0F7', muted: '#8993A6', accent: '#6AB0FF' },
  // йога
  { id: 'sage', name: 'Шалфей', mode: 'light', kinds: ['yoga'], bg: '#ECEFE6', surface: '#F7F9F2', ink: '#1B231C', muted: '#5A6658', accent: '#38634F' },
  { id: 'clay', name: 'Глина', mode: 'light', kinds: ['yoga', 'beauty'], bg: '#EFE6DC', surface: '#F8F2EC', ink: '#2D2620', muted: '#7C6F63', accent: '#8C5A3C' },
  { id: 'moss', name: 'Мох', mode: 'dark', kinds: ['yoga'], bg: '#0F1511', surface: '#17201A', ink: '#E8EFE6', muted: '#8EA08E', accent: '#A9CC7C' },
  // авто
  { id: 'garage', name: 'Гараж', mode: 'dark', kinds: ['auto'], bg: '#111315', surface: '#1A1D20', ink: '#ECEDEE', muted: '#8F969B', accent: '#F2C230' },
  { id: 'workshop', name: 'Цех', mode: 'light', kinds: ['auto', 'fitness'], bg: '#EBECE9', surface: '#F6F7F5', ink: '#15181A', muted: '#5E6468', accent: '#D9481C' },
  // новые варианты
  { id: 'navy', name: 'Морской', mode: 'dark', kinds: ['barber', 'auto'], bg: '#0E1420', surface: '#161E2C', ink: '#ECEFF4', muted: '#8C97A8', accent: '#D4A55A' },
  { id: 'cream', name: 'Сливки', mode: 'light', kinds: ['barber', 'cafe', 'bakery'], bg: '#F3EDE2', surface: '#FBF7F0', ink: '#1E1A16', muted: '#6E655A', accent: '#2E4A3A' },
  { id: 'lilac', name: 'Сирень', mode: 'light', kinds: ['nails', 'beauty', 'yoga'], bg: '#F1EDF5', surface: '#FBF9FD', ink: '#241E2B', muted: '#756C80', accent: '#7A4FA3' },
  { id: 'cherry', name: 'Вишня', mode: 'dark', kinds: ['nails', 'beauty'], bg: '#160C10', surface: '#22141A', ink: '#F7ECEF', muted: '#B0959E', accent: '#E0476F' },
  { id: 'champagne', name: 'Шампань', mode: 'light', kinds: ['beauty', 'nails'], bg: '#F4EEE6', surface: '#FCF8F3', ink: '#272019', muted: '#7D7062', accent: '#A67C3D' },
  { id: 'terracotta', name: 'Терракота', mode: 'light', kinds: ['cafe', 'bakery'], bg: '#F4ECE4', surface: '#FCF7F2', ink: '#2A1E18', muted: '#7C6A5E', accent: '#B5532F' },
  { id: 'berry', name: 'Ягода', mode: 'light', kinds: ['bakery', 'cafe'], bg: '#F7EEF0', surface: '#FFF9FA', ink: '#2B1C22', muted: '#7E6670', accent: '#8E2D52' },
  { id: 'crimson', name: 'Ринг', mode: 'dark', kinds: ['fitness'], bg: '#0D0B0C', surface: '#181415', ink: '#F4EFEF', muted: '#9C9192', accent: '#F0313E' },
  { id: 'ocean', name: 'Бассейн', mode: 'light', kinds: ['fitness', 'yoga', 'generic'], bg: '#EAF1F3', surface: '#F8FBFC', ink: '#0F1E24', muted: '#577078', accent: '#0F7C8C' },
  { id: 'dusk', name: 'Сумерки', mode: 'dark', kinds: ['yoga', 'beauty'], bg: '#13111C', surface: '#1C1928', ink: '#ECE8F4', muted: '#9A93AC', accent: '#C3A3F0' },
  { id: 'racing', name: 'Трасса', mode: 'dark', kinds: ['auto'], bg: '#0E0F11', surface: '#181A1D', ink: '#EFEFEF', muted: '#8E9196', accent: '#E8382B' },
  { id: 'mint', name: 'Мята', mode: 'light', kinds: ['generic', 'nails'], bg: '#EDF4F0', surface: '#FAFDFB', ink: '#14211B', muted: '#5D7068', accent: '#1E7A55' },
  // общее
  { id: 'chalk', name: 'Мел', mode: 'light', kinds: ['generic'], bg: '#F3F3F1', surface: '#FFFFFF', ink: '#141414', muted: '#606060', accent: '#1F4FD6' },
  { id: 'gypsum', name: 'Гипс и бронза', mode: 'light', kinds: ['generic', 'beauty', 'cafe', 'bakery', 'yoga', 'nails'], bg: '#ECE7DF', surface: '#F6F3EE', ink: '#1F1C18', muted: '#6B6358', accent: '#9A6B3C' },
  { id: 'graphite_bronze', name: 'Графит и бронза', mode: 'dark', kinds: ['generic', 'barber', 'auto', 'fitness'], bg: '#151412', surface: '#1E1C19', ink: '#EEE8DE', muted: '#A39A8C', accent: '#B9874E' },
  { id: 'linen', name: 'Лён', mode: 'light', kinds: ['generic', 'cafe'], bg: '#F1EEE7', surface: '#FAF8F4', ink: '#1B1D1A', muted: '#636860', accent: '#3F6B49' },
  // спокойные: почти чёрный, тёплый белый и один приглушённый акцент (стиль по умолчанию, theme.mood = 'calm')
  { id: 'c_brass', name: 'Латунь', calm: true, mode: 'dark', kinds: ['barber'], bg: '#151412', surface: '#1C1B18', ink: '#EFEBE3', muted: '#9E988D', accent: '#B39062' },
  { id: 'c_brass_l', name: 'Латунь, светлый', calm: true, mode: 'light', kinds: ['barber'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#151412', muted: '#68635B', accent: '#86683F' },
  { id: 'c_rose', name: 'Пыльная роза', calm: true, mode: 'light', kinds: ['nails'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#1A1716', muted: '#6E6763', accent: '#A26F66' },
  { id: 'c_rose_d', name: 'Роза, тёмный', calm: true, mode: 'dark', kinds: ['nails'], bg: '#151412', surface: '#1D1A19', ink: '#EFEAE5', muted: '#A09690', accent: '#C9968C' },
  { id: 'c_wine', name: 'Вино', calm: true, mode: 'light', kinds: ['beauty'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#1A1616', muted: '#6D6563', accent: '#7A2F36' },
  { id: 'c_wine_d', name: 'Вино, тёмный', calm: true, mode: 'dark', kinds: ['beauty'], bg: '#151412', surface: '#1D1919', ink: '#EFE9E6', muted: '#A1958F', accent: '#C27F82' },
  { id: 'c_olive', name: 'Олива', calm: true, mode: 'light', kinds: ['cafe'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#171714', muted: '#67665D', accent: '#5D6A35' },
  { id: 'c_olive_d', name: 'Олива, тёмный', calm: true, mode: 'dark', kinds: ['cafe'], bg: '#151412', surface: '#1C1C18', ink: '#EEECE4', muted: '#9D9A8E', accent: '#A4AF72' },
  { id: 'c_terra', name: 'Корка', calm: true, mode: 'light', kinds: ['bakery'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#1A1613', muted: '#6E655C', accent: '#A9552F' },
  { id: 'c_terra_d', name: 'Корка, тёмный', calm: true, mode: 'dark', kinds: ['bakery'], bg: '#151412', surface: '#1D1A17', ink: '#F0EAE2', muted: '#A2978B', accent: '#D08A62' },
  { id: 'c_brick', name: 'Кирпич', calm: true, mode: 'dark', kinds: ['fitness'], bg: '#151412', surface: '#1C1A18', ink: '#F0ECE6', muted: '#9F988F', accent: '#C4513A' },
  { id: 'c_brick_l', name: 'Кирпич, светлый', calm: true, mode: 'light', kinds: ['fitness'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#151412', muted: '#67625B', accent: '#A63F2B' },
  { id: 'c_sage', name: 'Шалфей', calm: true, mode: 'light', kinds: ['yoga'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#171816', muted: '#666860', accent: '#5F7462' },
  { id: 'c_sage_d', name: 'Шалфей, тёмный', calm: true, mode: 'dark', kinds: ['yoga'], bg: '#151412', surface: '#1B1C19', ink: '#EDEDE6', muted: '#9C9D92', accent: '#9DB09C' },
  { id: 'c_steel', name: 'Инженерный синий', calm: true, mode: 'dark', kinds: ['auto'], bg: '#151412', surface: '#1B1B1A', ink: '#EEEDEA', muted: '#9C9A95', accent: '#6F93BD' },
  { id: 'c_steel_l', name: 'Синий, светлый', calm: true, mode: 'light', kinds: ['auto'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#151412', muted: '#66635D', accent: '#2F5785' },
  { id: 'c_ink', name: 'Графит', calm: true, mode: 'light', kinds: ['generic'], bg: '#F4F1EA', surface: '#FAF8F3', ink: '#151412', muted: '#67635C', accent: '#34506E' },
  { id: 'c_ink_d', name: 'Графит, тёмный', calm: true, mode: 'dark', kinds: ['generic'], bg: '#151412', surface: '#1C1B19', ink: '#EEEBE4', muted: '#9E998F', accent: '#8EA6BF' },
];

// family: имя на Google Fonts; dq/bq: начертания; upper: заголовки капсом
export const FONT_PAIRS = [
  { id: 'cond', name: 'Sofia Sans Condensed + Manrope', display: 'Sofia Sans Extra Condensed', body: 'Manrope', dw: 700, dq: '600;700', dls: '0', upper: true, scale: 1.25 },
  { id: 'prata', name: 'Prata + Jost', display: 'Prata', body: 'Jost', dw: 400, dq: '400', dls: '-0.01em', upper: false, scale: 0.92 },
  { id: 'classic', name: 'Cormorant + Golos', display: 'Cormorant Garamond', body: 'Golos Text', dw: 500, dq: '500;600', dls: '-0.015em', upper: false, scale: 1.08 },
  { id: 'brygada', name: 'Brygada + Onest', display: 'Brygada 1918', body: 'Onest', dw: 500, dq: '500;600', dls: '-0.01em', upper: false, scale: 1 },
  { id: 'yeseva', name: 'Yeseva + Nunito', display: 'Yeseva One', body: 'Nunito', dw: 400, dq: '400', dls: '0', upper: false, scale: 0.95 },
  { id: 'unbounded', name: 'Unbounded + Golos', display: 'Unbounded', body: 'Golos Text', dw: 600, dq: '500;600', dls: '-0.03em', upper: false, scale: 0.86 },
  { id: 'tenor', name: 'Tenor Sans + Manrope', display: 'Tenor Sans', body: 'Manrope', dw: 400, dq: '400', dls: '-0.01em', upper: false, scale: 0.94 },
  { id: 'tektur', name: 'Tektur + Plex Sans', display: 'Tektur', body: 'IBM Plex Sans', dw: 600, dq: '500;600', dls: '-0.01em', upper: false, scale: 0.94 },
  { id: 'geologica', name: 'Geologica', display: 'Geologica', body: 'Geologica', dw: 500, dq: '400;500;600', dls: '-0.03em', upper: false, scale: 1 },
  { id: 'onest', name: 'Onest', display: 'Onest', body: 'Onest', dw: 600, dq: '400;500;600', dls: '-0.03em', upper: false, scale: 1 },
  { id: 'editorial', name: 'Playfair + Onest', display: 'Playfair Display', body: 'Onest', dw: 500, dq: '500;600', dls: '-0.015em', upper: false, scale: 0.98 },
  { id: 'condensed', name: 'Oswald + Onest', display: 'Oswald', body: 'Onest', dw: 500, dq: '500;600', dls: '0', upper: true, scale: 1 },
  { id: 'lora', name: 'Lora + Manrope', display: 'Lora', body: 'Manrope', dw: 500, dq: '500;600', dls: '-0.015em', upper: false, scale: 1 },
  { id: 'alice', name: 'Alice + Manrope', display: 'Alice', body: 'Manrope', dw: 400, dq: '400', dls: '-0.01em', upper: false, scale: 1 },
  { id: 'forum', name: 'Forum + Jost', display: 'Forum', body: 'Jost', dw: 400, dq: '400', dls: '0', upper: true, scale: 1.02 },
  { id: 'kelly', name: 'Kelly Slab + Manrope', display: 'Kelly Slab', body: 'Manrope', dw: 400, dq: '400', dls: '0', upper: true, scale: 0.98 },
  { id: 'russo', name: 'Russo One + Golos', display: 'Russo One', body: 'Golos Text', dw: 400, dq: '400', dls: '-0.01em', upper: true, scale: 0.9 },
  { id: 'comfortaa', name: 'Comfortaa + Nunito', display: 'Comfortaa', body: 'Nunito', dw: 600, dq: '500;600;700', dls: '-0.02em', upper: false, scale: 0.92 },
  { id: 'literata', name: 'Literata + Golos', display: 'Literata', body: 'Golos Text', dw: 500, dq: '500;600', dls: '-0.02em', upper: false, scale: 0.98 },
  { id: 'c_alumni', name: 'Alumni Sans + PT Sans', display: 'Alumni Sans', body: 'PT Sans', dw: 700, dq: '600;700', dls: '0', upper: true, scale: 1.3, calm: true },
  { id: 'c_dela', name: 'Dela Gothic One + Golos', display: 'Dela Gothic One', body: 'Golos Text', dw: 400, dq: '400', dls: '-0.01em', upper: false, scale: 0.8, calm: true },
];

// Спокойный стиль по нишам: палитры (первая по умолчанию), шрифты, вид первого экрана, прайса и галереи
export const CALM = {
  barber: { pals: ['c_brass', 'c_brass_l'], fonts: ['c_alumni', 'condensed'], hero: 'sign', services: 'board', gallery: 'strip' },
  nails: { pals: ['c_rose', 'c_rose_d'], fonts: ['prata', 'alice'], hero: 'label', services: 'tabs', gallery: 'masonry' },
  beauty: { pals: ['c_wine', 'c_wine_d'], fonts: ['forum', 'classic'], hero: 'label', services: 'accordion', gallery: 'mosaic' },
  cafe: { pals: ['c_olive', 'c_olive_d'], fonts: ['brygada', 'lora'], hero: 'menu', services: 'menu', gallery: 'mosaic' },
  bakery: { pals: ['c_terra', 'c_terra_d'], fonts: ['yeseva', 'kelly'], hero: 'menu', services: 'menu', gallery: 'grid' },
  fitness: { pals: ['c_brick', 'c_brick_l'], fonts: ['c_dela', 'russo'], hero: 'sign', services: 'table', gallery: 'strip' },
  yoga: { pals: ['c_sage', 'c_sage_d'], fonts: ['tenor', 'alice'], hero: 'label', services: 'tabs', gallery: 'grid' },
  auto: { pals: ['c_steel', 'c_steel_l'], fonts: ['russo', 'tektur'], hero: 'sign', services: 'table', gallery: 'grid' },
  generic: { pals: ['c_ink', 'c_ink_d'], fonts: ['literata', 'c_alumni'], hero: 'menu', services: 'board', gallery: 'mosaic' },
};
CALM.relief = { ...CALM.generic, fonts: ['literata', 'forum'] };
export const CALM_FONTS = new Set(Object.values(CALM).flatMap((x) => x.fonts));
export const MOODS = [
  { id: 'calm', name: 'Спокойный', desc: 'Чёрный, белый и один акцент, без свечений и градиентов' },
  { id: 'bright', name: 'Яркий', desc: 'Свечения, 3D и анимации, как было раньше' },
];
export const moodOf = (theme = {}) => (theme.mood === 'bright' ? 'bright' : 'calm');

export const RADII = [
  { id: 'sharp', name: 'Острые', v: 2 },
  { id: 'soft', name: 'Мягкие', v: 12 },
  { id: 'round', name: 'Круглые', v: 28 },
];

export const BUTTONS = [
  { id: 'solid', name: 'Заливка' },
  { id: 'outline', name: 'Контур' },
  { id: 'pill', name: 'Капсула' },
];

// Блоки страницы. Первый экран и подвал всегда на месте, остальные можно скрыть и переставить.
export const SECTIONS = [
  { id: 'marquee', name: 'Бегущая строка' },
  { id: 'about', name: 'О заведении' },
  { id: 'services', name: 'Услуги и цены' },
  { id: 'gallery', name: 'Фотографии' },
  { id: 'features', name: 'Преимущества' },
  { id: 'steps', name: 'Как записаться' },
  { id: 'rating', name: 'Рейтинг и отзывы' },
  { id: 'booking', name: 'Форма заявки' },
  { id: 'contacts', name: 'Контакты и карта' },
];

// Порядок блоков по умолчанию для каждого шаблона
export const ORDER = {
  barber: ['marquee', 'services', 'gallery', 'rating', 'about', 'features', 'booking', 'contacts', 'steps', ['relief', 'graphite_bronze', 'editorial']],
  nails: ['services', 'gallery', 'features', 'rating', 'about', 'booking', 'contacts', 'marquee', 'steps', ['relief', 'gypsum', 'editorial']],
  beauty: ['about', 'services', 'gallery', 'rating', 'features', 'booking', 'contacts', 'marquee', 'steps', ['relief', 'gypsum', 'editorial']],
  cafe: ['marquee', 'about', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts', 'steps', ['relief', 'gypsum', 'editorial']],
  bakery: ['services', 'marquee', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts', 'steps', ['relief', 'gypsum', 'editorial']],
  fitness: ['marquee', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts', 'about', 'steps', ['relief', 'graphite_bronze', 'editorial']],
  yoga: ['about', 'services', 'gallery', 'features', 'rating', 'booking', 'contacts', 'marquee', 'steps', ['relief', 'gypsum', 'editorial']],
  auto: ['services', 'steps', 'features', 'rating', 'gallery', 'booking', 'contacts', 'about', 'marquee', ['relief', 'graphite_bronze', 'editorial']],
  generic: ['services', 'about', 'features', 'gallery', 'steps', 'rating', 'booking', 'contacts', 'marquee', ['relief', 'gypsum', 'editorial']],
  relief: ['services', 'about', 'gallery', 'booking', 'contacts', 'features', 'rating', 'steps', 'marquee'],
};
// Какие блоки включены по умолчанию (остальные скрыты, но доступны в конструкторе)
export const DEFAULT_ON = {
  barber: ['marquee', 'services', 'gallery', 'rating', 'about', 'features', 'booking', 'contacts'],
  nails: ['services', 'gallery', 'features', 'rating', 'about', 'booking', 'contacts'],
  beauty: ['about', 'services', 'gallery', 'rating', 'features', 'booking', 'contacts'],
  cafe: ['marquee', 'about', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts'],
  bakery: ['services', 'marquee', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts'],
  fitness: ['marquee', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts'],
  yoga: ['about', 'services', 'gallery', 'features', 'rating', 'booking', 'contacts'],
  auto: ['services', 'steps', 'features', 'rating', 'gallery', 'booking', 'contacts'],
  generic: ['services', 'about', 'features', 'gallery', 'steps', 'rating', 'booking', 'contacts'],
  relief: ['services', 'about', 'gallery', 'booking', 'contacts', 'features', 'rating'],
};

// Удачные сочетания для кнопки «Подобрать автоматически»: шаблон, палитра, шрифт
export const PRESETS = {
  barber: [['barber', 'tobacco', 'cond'], ['barber', 'navy', 'kelly'], ['barber', 'bone', 'cond'], ['barber', 'graphite', 'condensed'], ['barber', 'cream', 'kelly'], ['barber', 'oxblood', 'forum'], ['fitness', 'graphite', 'cond']],
  nails: [['nails', 'porcelain', 'prata'], ['nails', 'lilac', 'comfortaa'], ['nails', 'blush', 'classic'], ['beauty', 'cherry', 'forum'], ['nails', 'mint', 'tenor'], ['beauty', 'nude', 'prata'], ['nails', 'champagne', 'forum']],
  beauty: [['beauty', 'noir', 'classic'], ['beauty', 'champagne', 'forum'], ['beauty', 'atelier', 'classic'], ['beauty', 'cherry', 'prata'], ['nails', 'lilac', 'tenor'], ['beauty', 'oxblood', 'classic'], ['beauty', 'clay', 'editorial'], ['yoga', 'dusk', 'forum']],
  cafe: [['cafe', 'olive', 'brygada'], ['cafe', 'terracotta', 'alice'], ['cafe', 'espresso', 'brygada'], ['cafe', 'paper', 'editorial'], ['cafe', 'cream', 'literata'], ['bakery', 'linen', 'brygada'], ['cafe', 'tobacco', 'lora']],
  bakery: [['bakery', 'crust', 'yeseva'], ['bakery', 'berry', 'alice'], ['bakery', 'sand', 'lora'], ['bakery', 'terracotta', 'yeseva'], ['cafe', 'cream', 'alice'], ['bakery', 'espresso', 'yeseva']],
  fitness: [['fitness', 'volt', 'unbounded'], ['fitness', 'crimson', 'russo'], ['fitness', 'steel', 'unbounded'], ['fitness', 'ocean', 'russo'], ['fitness', 'concrete', 'unbounded'], ['fitness', 'ink', 'cond'], ['barber', 'graphite', 'russo']],
  yoga: [['yoga', 'sage', 'tenor'], ['yoga', 'dusk', 'tenor'], ['yoga', 'clay', 'classic'], ['yoga', 'ocean', 'comfortaa'], ['yoga', 'moss', 'tenor'], ['yoga', 'lilac', 'forum'], ['beauty', 'sand', 'tenor']],
  auto: [['auto', 'garage', 'tektur'], ['auto', 'racing', 'russo'], ['auto', 'workshop', 'tektur'], ['auto', 'navy', 'kelly'], ['auto', 'steel', 'geologica'], ['fitness', 'concrete', 'tektur']],
  generic: [['generic', 'chalk', 'geologica'], ['generic', 'mint', 'literata'], ['generic', 'linen', 'onest'], ['generic', 'ocean', 'geologica'], ['generic', 'bone', 'geologica'], ['auto', 'chalk', 'geologica']],
};

// ───────── стиль под конкретное заведение ─────────
// Без ИИ: смотрим на название, рубрики, описание и уровень цен. «Премиум», «лаунж», мужское, вечернее тянет к тёмным палитрам,
// детское, семейное, десерты, утро к светлым. Среди подходящих сочетаний выбор по названию, поэтому два барбершопа
// в одном городе получают разный вид, а один и тот же лид всегда тот же.
const DARK_RE = /премиум|premium|lux|люкс|vip|lounge|лаунж|бар(?![а-яa-z])|bar(?![а-яa-z])|black|чёрн|черн|night|ночн|кальян|gentle|джентл|стейк|гриль|вин|club|клуб|loft|лофт|brutal|брутал|garage|гараж|детейлинг|tuning|тюнинг|бокс|fight|кросс/i;
const LIGHT_RE = /дет|kids|семей|мам|baby|бэби|кондитер|десерт|sweet|cake|торт|цвет|flower|эко|eco|green|зелен|утр|завтрак|кофейн|coffee|bloom|nail|ноготк|пилат|stretch|растяж|мягк|home|дом/i;
function hash(s) {
  let h = 2166136261;
  for (const ch of String(s || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return h;
}
const modeOf = (paletteId) => PALETTES.find((p) => p.id === paletteId)?.mode || 'light';
// lead: { name, kind, rubrics, description, features, goods }; priceLevel: -1 дешевле обычного, 0, 1 дороже
export function designFor(lead = {}, priceLevel = 0) {
  const kind = PRESETS[lead.kind] ? lead.kind : 'generic';
  // только сочетания со своим шаблоном: у чужого шаблона чужие предметы (столб барбера, дышащая сфера йоги)
  const own = PRESETS[kind].filter(([l]) => l === kind);
  const list = own.length ? own : PRESETS[kind];
  const text = [lead.name, ...(lead.rubrics || []), lead.description, ...(lead.features || [])].filter(Boolean).join(' ');
  let want = 0; // >0 тёмный, <0 светлый
  if (DARK_RE.test(text)) want += 2;
  if (LIGHT_RE.test(text)) want -= 2;
  want += priceLevel;
  let pool = list;
  if (want !== 0) {
    const m = want > 0 ? 'dark' : 'light';
    const hit = list.filter(([, p]) => modeOf(p) === m);
    if (hit.length) pool = hit;
  }
  const [layout, palette, font] = pool[hash(`${lead.name}|${lead.address || ''}`) % pool.length];
  const t = templateFor(layout);
  return { layout, palette, font, radius: t.radius, button: t.button, accent: '', heroImage: '' };
}


export function templateFor(kind) {
  return TEMPLATES.find((t) => t.id === kind) || TEMPLATES.find((t) => t.id === 'generic');
}

// Следующее удачное сочетание для ниши (по кругу, начиная после текущего)
export function autoDesign(kind, current = {}) {
  const list = (PRESETS[kind] || PRESETS.generic).filter(([layout]) => layout === templateFor(kind).id);
  const i = list.findIndex(([l, p, f]) => l === current.layout && p === current.palette && f === current.font);
  const [layout, palette, font] = list[(i + 1) % list.length];
  const t = templateFor(layout);
  return { layout, palette, font, radius: t.radius, button: t.button, accent: '' };
}

// Палитры, подходящие нише, первыми
export function palettesFor(kind, mood = 'bright') {
  const calm = mood === 'calm';
  const list = PALETTES.filter((p) => !!p.calm === calm);
  const own = list.filter((p) => p.kinds?.includes(kind));
  return { own, rest: list.filter((p) => !own.includes(p)) };
}

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (s) => HEX.test(String(s || ''));

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// Текст на акценте: тёмный или белый, смотря что контрастнее
export function onColor(hex) {
  return contrast(hex, '#FFFFFF') >= contrast(hex, '#161412') ? '#FFFFFF' : '#161412';
}
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// Акцент как цвет текста на фоне: при слабом контрасте темнеет (или светлеет на тёмном)
function inkAccent(accent, bg, dark) {
  let c = accent;
  for (let i = 0; i < 8 && contrast(c, bg) < 4.5; i++) c = mix(c, dark ? '#FFFFFF' : '#000000', 0.14);
  return c;
}

export function resolveTheme(theme = {}, kind = 'generic') {
  let layoutId = theme.layout;
  if (!TEMPLATES.some((t) => t.id === layoutId)) layoutId = OLD_LAYOUTS.has(layoutId) || !layoutId ? templateFor(kind).id : 'generic';
  const tpl = templateFor(layoutId);
  const mood = moodOf(theme);
  const cm = CALM[tpl.id] || CALM.generic;
  let pal = PALETTES.find((p) => p.id === theme.palette);
  let font = FONT_PAIRS.find((f) => f.id === theme.font);
  if (mood === 'calm') {
    // в спокойном стиле только спокойные палитры и шрифты ниши; старые яркие настройки заменяем на родные
    if (!pal?.calm) pal = PALETTES.find((p) => p.id === cm.pals[0]);
    if (!font || !CALM_FONTS.has(font.id)) font = FONT_PAIRS.find((f) => f.id === cm.fonts[0]);
  } else {
    if (pal?.calm) pal = null;
    pal = pal || PALETTES.find((p) => p.id === tpl.palette);
    font = font || FONT_PAIRS.find((f) => f.id === tpl.font);
  }
  const accent = isHex(theme.accent) ? theme.accent : pal.accent;
  let radius = RADII.find((r) => r.id === theme.radius) || RADII.find((r) => r.id === tpl.radius);
  // спокойный стиль: скругления не больше 8 px и без кнопок-капсул (сильные скругления выдают шаблон)
  if (mood === 'calm' && radius.v > 8) radius = { ...radius, v: 8 };
  const dark = pal.mode === 'dark';
  return {
    tpl,
    mood,
    calm: mood === 'calm' ? cm : null,
    dark,
    pal: {
      ...pal,
      accent,
      on: onColor(accent),
      text: inkAccent(accent, pal.bg, dark),
      deep: mix(accent, '#000000', 0.3),
      soft: mix(pal.bg, accent, dark ? 0.16 : 0.1),
      line: mix(pal.bg, pal.ink, dark ? 0.16 : 0.13),
      inv: dark ? pal.surface : pal.ink,
      invInk: dark ? pal.ink : pal.bg,
    },
    font,
    radius,
    button: ((b) => (mood === 'calm' && b === 'pill' ? 'solid' : b))(BUTTONS.find((b) => b.id === theme.button)?.id || tpl.button),
  };
}

export function fontsHref(font) {
  const fam = (name, w) => `family=${name.replace(/ /g, '+')}:wght@${w}`;
  const parts = [fam(font.display, font.dq)];
  if (font.body !== font.display) parts.push(fam(font.body, '400;500;600'));
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}
