// Шаблоны, палитры, шрифтовые пары. Чистый ESM: работает и в Node, и в браузере (конструктор).

import { PLACE_TEMPLATES, PLACE_PALETTES, PLACE_CALM, PLACE_ORDER, PLACE_ON, PLACE_PRESETS } from './place-theme.js';

// Шаблоны: свой у каждой ниши и общие «Рельеф» и «Шоурум». Это разные по структуре страницы, а не перекраска.
export const TEMPLATES = [
  { id: 'barber', name: 'Цех', kind: 'barber', desc: 'Снимок во весь экран в тёплом тоне, цены сразу под ним и прайс на коньячной коже', palette: 'tobacco', font: 'cond', radius: 'sharp', button: 'solid' },
  { id: 'nails', name: 'Пудра', kind: 'nails', desc: 'Веер глянцевых типс: нажал на цвет, и сайт перекрасился', palette: 'porcelain', font: 'prata', radius: 'round', button: 'pill' },
  { id: 'beauty', name: 'Ателье', kind: 'beauty', desc: 'Прядь волос с выбором оттенка поверх портрета, крупное имя', palette: 'noir', font: 'classic', radius: 'sharp', button: 'solid' },
  { id: 'cafe', name: 'Бистро', kind: 'cafe', desc: 'Меню одной зелёной краской, фото на скатерти в клетку', palette: 'olive', font: 'brygada', radius: 'soft', button: 'solid' },
  { id: 'bakery', name: 'Печь', kind: 'bakery', desc: 'Цвет сливочного масла, полка и бумажные ценники', palette: 'crust', font: 'yeseva', radius: 'round', button: 'pill' },
  { id: 'fitness', name: 'Зал', kind: 'fitness', desc: 'Кобальт: фото в одной краске, цены крупными строками', palette: 'volt', font: 'unbounded', radius: 'sharp', button: 'solid' },
  { id: 'yoga', name: 'Дыхание', kind: 'yoga', desc: 'Туман и круг, с которым можно подышать минуту', palette: 'sage', font: 'tenor', radius: 'round', button: 'pill' },
  { id: 'auto', name: 'Бокс', kind: 'auto', desc: 'Асфальт и жёлтый: смета с галочками, сумма уходит в заявку', palette: 'garage', font: 'tektur', radius: 'sharp', button: 'solid' },
  { id: 'ceiling', name: 'Полотно', kind: 'ceiling', desc: 'Комната, где клиент сам переключает полотно и свет, глянец отражает фото', palette: 'ink', font: 'unbounded', radius: 'sharp', button: 'solid' },
  { id: 'furniture', name: 'Чертёж', kind: 'furniture', desc: 'Чертёж кухни, шкафа или дивана с размерами, фасады красятся в выбранный цвет', palette: 'linen', font: 'editorial', radius: 'sharp', button: 'solid' },
  { id: 'repair', name: 'План', kind: 'repair', desc: 'Кирпич и план квартиры: клиент отмечает комнаты, они уходят в заявку', palette: 'terracotta', font: 'geologica', radius: 'sharp', button: 'solid' },
  { id: 'windows', name: 'Створка', kind: 'windows', desc: 'Окно, створки которого открываются, на выбор одна, две, три или балконный блок', palette: 'mint', font: 'onest', radius: 'soft', button: 'solid' },
  { id: 'master', name: 'Щиток', kind: 'master', desc: 'Щиток с вентилями и автоматами: клиент щёлкает по тому, что сломалось', palette: 'steel', font: 'geologica', radius: 'soft', button: 'solid' },
  { id: 'clean', name: 'Стекло', kind: 'clean', desc: 'Мутное стекло поверх фото: клиент протирает его скребком', palette: 'ocean', font: 'onest', radius: 'sharp', button: 'solid' },
  { id: 'floor', name: 'Настил', kind: 'floor', desc: 'Комната с полом, где меняются раскладка и цвет', palette: 'linen', font: 'editorial', radius: 'sharp', button: 'solid' },
  { id: 'garden', name: 'Участок', kind: 'garden', desc: 'Нарисованный участок: клиент сажает деревья и листает времена года', palette: 'sage', font: 'literata', radius: 'sharp', button: 'solid' },
  { id: 'flowers', name: 'Букет', kind: 'flowers', desc: 'Букет, который собирается по цветку, состав уходит в заявку', palette: 'berry', font: 'yeseva', radius: 'soft', button: 'solid' },
  { id: 'pets', name: 'Стол грумера', kind: 'pets', desc: 'Собака или кошка с настоящей шерстью: ползунок её стрижёт', palette: 'mint', font: 'comfortaa', radius: 'soft', button: 'solid' },
  { id: 'photo', name: 'Видоискатель', kind: 'photo', desc: 'Экран камеры: резкость там, куда навели, диафрагма крутится', palette: 'chalk', font: 'onest', radius: 'sharp', button: 'solid' },
  { id: 'sauna', name: 'Парная', kind: 'sauna', desc: 'Градусник, от которого в комнате поднимается пар', palette: 'espresso', font: 'forum', radius: 'sharp', button: 'solid' },
  ...PLACE_TEMPLATES,
  { id: 'generic', name: 'Сетка', kind: 'generic', desc: 'Плакат: крупное название, цветная плита и фото', palette: 'chalk', font: 'geologica', radius: 'soft', button: 'solid' },
  { id: 'relief', name: 'Рельеф', kind: 'generic', desc: 'Каталог: крупное фото, камень и рисунок панели', palette: 'linen', font: 'editorial', radius: 'sharp', button: 'solid' },
  { id: 'showroom', name: 'Шоурум', kind: 'generic', desc: 'Премиальный: фото на весь экран, направления, меню во весь экран', palette: 'graphite_bronze', font: 'editorial', radius: 'sharp', button: 'solid' },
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
  // спокойные (theme.mood = 'calm', по умолчанию). У каждой ниши свой цвет бумаги, а не общий беж и чёрный:
  // эмаль вывески, лак, сливочное масло, бетон. Палитры парные: вторая палитра ниши красит контрастные блоки (theme.flip).
  // on/text можно задать явно, иначе считаются по контрасту.
  { id: 'c_brass', name: 'Ночь и коньяк', calm: true, mode: 'dark', kinds: ['barber'], bg: '#141C2B', surface: '#1F2A3E', ink: '#F2EADF', muted: '#A9AFBA', accent: '#D0925C', pair: 'c_brass_c' },
  { id: 'c_brass_l', name: 'Светлая сорочка', calm: true, mode: 'light', kinds: ['barber'], bg: '#DDE2E8', surface: '#F2F4F7', ink: '#141C2B', muted: '#4F5969', accent: '#8F4A20', pair: 'c_brass_c' },
  { id: 'c_brass_c', name: 'Коньячная кожа', calm: true, mode: 'light', kinds: ['barber'], bg: '#C98C5A', surface: '#D9A273', ink: '#141C2B', muted: '#3A2E2A', accent: '#141C2B', on: '#F2EADF', pair: 'c_brass' },
  { id: 'c_rose', name: 'Пудра и вишня', calm: true, mode: 'light', kinds: ['nails'], bg: '#F1DAD7', surface: '#FAEEEC', ink: '#4A0E1E', muted: '#80485A', accent: '#9B1B34' },
  { id: 'c_rose_d', name: 'Вишнёвый лак', calm: true, mode: 'dark', kinds: ['nails'], bg: '#3B0A18', surface: '#4D1222', ink: '#F8E3E0', muted: '#CF9FA3', accent: '#F08A92' },
  { id: 'c_wine', name: 'Пион', calm: true, mode: 'light', kinds: ['beauty'], bg: '#EADDE3', surface: '#F8F1F4', ink: '#2E1026', muted: '#6B5062', accent: '#7B1F4E' },
  { id: 'c_wine_d', name: 'Слива', calm: true, mode: 'dark', kinds: ['beauty'], bg: '#2C0F25', surface: '#3D1B34', ink: '#F7EAEE', muted: '#C6A8B8', accent: '#E9AE98' },
  { id: 'c_olive', name: 'Зелёная печать', calm: true, mode: 'light', kinds: ['cafe'], bg: '#FFFFFF', surface: '#F0F5EE', ink: '#1D4A2B', muted: '#55735D', accent: '#1D4A2B' },
  { id: 'c_olive_d', name: 'Вечернее бистро', calm: true, mode: 'dark', kinds: ['cafe'], bg: '#17382A', surface: '#204735', ink: '#F4F1E0', muted: '#A9BFAE', accent: '#F1E6A9' },
  { id: 'c_terra', name: 'Сливочное масло', calm: true, mode: 'light', kinds: ['bakery'], bg: '#F7DC94', surface: '#FFF4D3', ink: '#42210F', muted: '#74502E', accent: '#8A2E12' },
  { id: 'c_terra_d', name: 'Какао', calm: true, mode: 'dark', kinds: ['bakery'], bg: '#35190F', surface: '#472518', ink: '#FBE7BE', muted: '#C9A583', accent: '#F2BE5C' },
  { id: 'c_brick', name: 'Кобальт', calm: true, mode: 'dark', kinds: ['fitness'], bg: '#1E2FD0', surface: '#1827AE', ink: '#FFFFFF', muted: '#CDD2FA', accent: '#FFFFFF', on: '#1E2FD0', deep: '#C9CFFF' },
  { id: 'c_brick_l', name: 'Разметка', calm: true, mode: 'light', kinds: ['fitness'], bg: '#E8EBF2', surface: '#FFFFFF', ink: '#121A6B', muted: '#565D8C', accent: '#1E2FD0' },
  { id: 'c_sage', name: 'Утренний туман', calm: true, mode: 'light', kinds: ['yoga'], bg: '#D5E0E2', surface: '#E8EFF0', ink: '#17343B', muted: '#4B666C', accent: '#17545F' },
  { id: 'c_sage_d', name: 'Глубокая вода', calm: true, mode: 'dark', kinds: ['yoga'], bg: '#16323A', surface: '#1E404A', ink: '#E3ECEC', muted: '#9DB5B8', accent: '#A9D0CF' },
  { id: 'c_steel_l', name: 'Бетон', calm: true, mode: 'light', kinds: ['auto'], bg: '#CDD0CE', surface: '#E1E3E1', ink: '#16191B', muted: '#474E51', accent: '#FFC400', text: '#16191B', deep: '#16191B' },
  { id: 'c_steel', name: 'Асфальт', calm: true, mode: 'dark', kinds: ['auto'], bg: '#232628', surface: '#2F3336', ink: '#F1F2EF', muted: '#A6ACAE', accent: '#FFC400', deep: '#F1F2EF' },
  { id: 'c_ceil', name: 'Сумерки', calm: true, mode: 'dark', kinds: ['ceiling'], bg: '#34304F', surface: '#413C62', ink: '#F3F0FA', muted: '#B9B3D2', accent: '#FFD98A' },
  { id: 'c_ceil_l', name: 'Белое полотно', calm: true, mode: 'light', kinds: ['ceiling'], bg: '#E4E1F0', surface: '#F5F3FB', ink: '#29254A', muted: '#605B80', accent: '#4A3FA0' },
  { id: 'c_fur', name: 'Орех и дождь', calm: true, mode: 'light', kinds: ['furniture'], bg: '#BECBD5', surface: '#DAE3E9', ink: '#22201F', muted: '#4A5359', accent: '#6B3315' },
  { id: 'c_fur_d', name: 'Орех', calm: true, mode: 'dark', kinds: ['furniture'], bg: '#3F2417', surface: '#523122', ink: '#F2E9E1', muted: '#C6AE9E', accent: '#C3D3DE' },
  { id: 'c_brk', name: 'Кирпич', calm: true, mode: 'dark', kinds: ['repair'], bg: '#8A3420', surface: '#9E432D', ink: '#FFF3EA', muted: '#F0C9B8', accent: '#FFC46B' },
  { id: 'c_brk_l', name: 'Штукатурка', calm: true, mode: 'light', kinds: ['repair'], bg: '#E9DDD8', surface: '#F8F1EE', ink: '#3A140B', muted: '#755449', accent: '#A23A20' },
  { id: 'c_win', name: 'Двор летом', calm: true, mode: 'light', kinds: ['windows'], bg: '#D3E2B8', surface: '#E9F1DA', ink: '#1C3018', muted: '#4B6142', accent: '#2C6A22' },
  { id: 'c_win_d', name: 'Ель', calm: true, mode: 'dark', kinds: ['windows'], bg: '#1F4022', surface: '#2A5030', ink: '#F0F6E4', muted: '#A9C39F', accent: '#D8EC9A' },
  { id: 'c_mst', name: 'Щитовая', calm: true, mode: 'dark', kinds: ['master'], bg: '#1F5C5A', surface: '#2A6B68', ink: '#F4F1E6', muted: '#CDE1DC', accent: '#F0A36B' },
  { id: 'c_mst_l', name: 'Белый пластик', calm: true, mode: 'light', kinds: ['master'], bg: '#D3E3DF', surface: '#EAF2F0', ink: '#12312F', muted: '#46645F', accent: '#1F5C5A' },
  { id: 'c_cln', name: 'Жёлтые перчатки', calm: true, mode: 'light', kinds: ['clean'], bg: '#F9E64F', surface: '#FFF6B8', ink: '#17275E', muted: '#4C5170', accent: '#1F47C9' },
  { id: 'c_cln_d', name: 'Синее ведро', calm: true, mode: 'dark', kinds: ['clean'], bg: '#1B3A9E', surface: '#2749B5', ink: '#FFFFFF', muted: '#C8D2F4', accent: '#F9E64F' },
  { id: 'c_flr', name: 'Оливковая стена', calm: true, mode: 'dark', kinds: ['floor'], bg: '#39432B', surface: '#465236', ink: '#F3EFDD', muted: '#BBC2A6', accent: '#E0A95E' },
  { id: 'c_flr_l', name: 'Светлая стена', calm: true, mode: 'light', kinds: ['floor'], bg: '#DDE0D0', surface: '#EEF0E5', ink: '#252B1B', muted: '#5A614A', accent: '#6E4219' },
  { id: 'c_grd', name: 'Молодая трава', calm: true, mode: 'light', kinds: ['garden'], bg: '#C9DC76', surface: '#E1ECB0', ink: '#17301B', muted: '#42562F', accent: '#1F5A34' },
  { id: 'c_grd_d', name: 'Тень под елью', calm: true, mode: 'dark', kinds: ['garden'], bg: '#17402A', surface: '#205038', ink: '#F0F5DC', muted: '#A7C09A', accent: '#D5E57F' },
  { id: 'c_flw', name: 'Коралл', calm: true, mode: 'light', kinds: ['flowers'], bg: '#F58A6B', surface: '#FBB79F', ink: '#2E0A18', muted: '#5C1525', accent: '#7A0F36' },
  { id: 'c_flw_d', name: 'Бургунди', calm: true, mode: 'dark', kinds: ['flowers'], bg: '#5A0F2B', surface: '#6E1A39', ink: '#FFEDE6', muted: '#E0AFB3', accent: '#FF9C7D' },
  { id: 'c_pet', name: 'Небо', calm: true, mode: 'light', kinds: ['pets'], bg: '#A5D0EE', surface: '#CDE5F6', ink: '#14263B', muted: '#3B5570', accent: '#B12F17' },
  { id: 'c_pet_d', name: 'Синий ошейник', calm: true, mode: 'dark', kinds: ['pets'], bg: '#1E3F66', surface: '#2A4E79', ink: '#F2F7FB', muted: '#AEC5DB', accent: '#FFC145' },
  { id: 'c_pho', name: 'Корпус камеры', calm: true, mode: 'light', kinds: ['photo'], bg: '#D4D5D7', surface: '#E8E9EA', ink: '#17181A', muted: '#505357', accent: '#BC2B15' },
  { id: 'c_pho_d', name: 'Тёмная комната', calm: true, mode: 'dark', kinds: ['photo'], bg: '#2B2C2F', surface: '#38393D', ink: '#F2F2F0', muted: '#ADAFB3', accent: '#FF8563' },
  { id: 'c_sna', name: 'Зимний вечер', calm: true, mode: 'dark', kinds: ['sauna'], bg: '#1C2350', surface: '#283063', ink: '#F6F1E6', muted: '#B3B8D6', accent: '#FF9A4D' },
  { id: 'c_sna_l', name: 'Снег', calm: true, mode: 'light', kinds: ['sauna'], bg: '#DCE5F0', surface: '#F0F5FA', ink: '#1A2048', muted: '#565D80', accent: '#A3440F' },
  ...PLACE_PALETTES,
  { id: 'c_ink', name: 'Белый лист', calm: true, mode: 'light', kinds: ['generic'], bg: '#FFFFFF', surface: '#F2F3F4', ink: '#131416', muted: '#5E6267', accent: '#D0361A' },
  { id: 'c_ink_d', name: 'Графит', calm: true, mode: 'dark', kinds: ['generic'], bg: '#26292D', surface: '#32363B', ink: '#F4F4F2', muted: '#A8ADB3', accent: '#FF7452' },
  { id: 'c_stone', name: 'Камень', calm: true, mode: 'light', kinds: ['relief'], bg: '#BFB8AE', surface: '#D3CDC4', ink: '#211D18', muted: '#4C453C', accent: '#55300F' },
  { id: 'c_stone_d', name: 'Сланец', calm: true, mode: 'dark', kinds: ['relief'], bg: '#2E3331', surface: '#3A403E', ink: '#E9E6DF', muted: '#ABB0AA', accent: '#D3A775' },
  { id: 'c_show', name: 'Графит и медь', calm: true, mode: 'dark', kinds: ['showroom'], bg: '#1F1F20', surface: '#2B2B2C', ink: '#F2F0EC', muted: '#A8A5A0', accent: '#CC9468' },
  { id: 'c_show_l', name: 'Гипс', calm: true, mode: 'light', kinds: ['showroom'], bg: '#E3E1DD', surface: '#F1F0ED', ink: '#1F1F20', muted: '#605C56', accent: '#7C4A2A' },
  { id: 'c_show_m', name: 'Малахит', calm: true, mode: 'dark', kinds: ['showroom'], bg: '#1D3B35', surface: '#274B44', ink: '#EFEDE4', muted: '#A9BCB4', accent: '#D8B27A' },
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
  { id: 'c_madefor', name: 'Wix Madefor', display: 'Wix Madefor Display', body: 'Wix Madefor Text', dw: 600, dq: '500;600;700', dls: '-0.035em', upper: false, scale: 1, calm: true },
  { id: 'c_oran', name: 'Oranienbaum + Golos', display: 'Oranienbaum', body: 'Golos Text', dw: 400, dq: '400', dls: '-0.015em', upper: false, scale: 1.08, calm: true },
  { id: 'c_days', name: 'Days One + Golos', display: 'Days One', body: 'Golos Text', dw: 400, dq: '400', dls: '-0.02em', upper: false, scale: 0.88, calm: true },
  { id: 'c_mplus', name: 'M PLUS Rounded + Golos', display: 'M PLUS Rounded 1c', body: 'Golos Text', dw: 800, dq: '700;800', dls: '-0.03em', upper: false, scale: 0.96, calm: true },
  { id: 'c_jost', name: 'Jost + Golos', display: 'Jost', body: 'Golos Text', dw: 400, dq: '300;400;500', dls: '-0.015em', upper: false, scale: 1, calm: true },
  { id: 'c_yanone', name: 'Yanone Kaffeesatz + Commissioner', display: 'Yanone Kaffeesatz', body: 'Commissioner', dw: 600, dq: '500;600', dls: '-0.005em', upper: false, scale: 1.24, calm: true },
  { id: 'c_monta', name: 'Montserrat Alternates + Mulish', display: 'Montserrat Alternates', body: 'Mulish', dw: 700, dq: '600;700', dls: '-0.035em', upper: false, scale: 0.9, calm: true },
  { id: 'c_nsd', name: 'Noto Serif Display + Commissioner', display: 'Noto Serif Display', body: 'Commissioner', dw: 500, dq: '400;500', dls: '-0.02em', upper: false, scale: 1, calm: true },
  { id: 'c_notoc', name: 'Noto Serif Display узкий + Golos', display: 'Noto Serif Display', axes: 'wdth,wght@62.5,400', body: 'Golos Text', dw: 400, dq: '400', dls: '-0.015em', upper: false, scale: 1.12, calm: true },
  { id: 'c_playf', name: 'Playfair + Commissioner', display: 'Playfair', axes: 'opsz,wght@90,400', body: 'Commissioner', dw: 400, dq: '400', dls: '-0.02em', upper: false, scale: 1.04, calm: true },
  { id: 'c_bona', name: 'Bona Nova + Golos', display: 'Bona Nova', body: 'Golos Text', dw: 700, dq: '400;700', dls: '-0.02em', upper: false, scale: 1.04, calm: true },
  { id: 'c_gabr', name: 'Gabriela + Mulish', display: 'Gabriela', body: 'Mulish', dw: 400, dq: '400', dls: '-0.02em', upper: false, scale: 0.96, calm: true },
  { id: 'c_shan', name: 'Shantell Sans + Rubik', display: 'Shantell Sans', body: 'Rubik', dw: 700, dq: '600;700', dls: '-0.03em', upper: false, scale: 0.96, calm: true },
  { id: 'c_advent', name: 'Advent Pro + Rubik', display: 'Advent Pro', body: 'Rubik', dw: 500, dq: '400;500', dls: '-0.02em', upper: false, scale: 1.12, calm: true },
  { id: 'c_phil', name: 'Philosopher + Golos', display: 'Philosopher', body: 'Golos Text', dw: 700, dq: '400;700', dls: '-0.015em', upper: false, scale: 1.04, calm: true },
  { id: 'c_gilda', name: 'Spectral + Golos', display: 'Spectral', body: 'Golos Text', dw: 400, dq: '300;400;500', dls: '-0.02em', upper: false, scale: 1, calm: true },
];

// Спокойный стиль по нишам: палитры (первая по умолчанию), шрифты, вид первого экрана, прайса и галереи
// flip: блоки в контрастной палитре (вторая палитра ниши). lean: насколько чаще брать первую палитру, когда по названию всё равно
export const CALM = {
  barber: { pals: ['c_brass', 'c_brass_l'], fonts: ['c_notoc', 'c_oran'], services: 'board', gallery: 'strip', flip: ['services'], lean: 7 },
  nails: { pals: ['c_rose', 'c_rose_d'], fonts: ['prata', 'alice'], services: 'tabs', gallery: 'masonry', flip: ['gallery', 'booking'] },
  beauty: { pals: ['c_wine', 'c_wine_d'], fonts: ['c_playf', 'c_oran'], services: 'accordion', gallery: 'offset', flip: ['services', 'contacts'] },
  cafe: { pals: ['c_olive', 'c_olive_d'], fonts: ['brygada', 'lora'], services: 'menu', gallery: 'mosaic', flip: ['booking'] },
  bakery: { pals: ['c_terra', 'c_terra_d'], fonts: ['yeseva', 'kelly'], services: 'shelf', gallery: 'mosaic', flip: ['booking'] },
  fitness: { pals: ['c_brick', 'c_brick_l'], fonts: ['c_dela', 'russo'], services: 'rows', gallery: 'strip', flip: ['services', 'booking'] },
  yoga: { pals: ['c_sage', 'c_sage_d'], fonts: ['tenor', 'alice'], services: 'split', gallery: 'offset', flip: ['booking'] },
  auto: { pals: ['c_steel_l', 'c_steel'], fonts: ['russo', 'tektur'], services: 'order', gallery: 'mosaic', flip: ['services', 'contacts'] },
  ceiling: { pals: ['c_ceil', 'c_ceil_l'], fonts: ['unbounded', 'c_jost'], services: 'board', gallery: 'mosaic', flip: ['services', 'booking'] },
  furniture: { pals: ['c_fur', 'c_fur_d'], fonts: ['c_oran', 'c_gilda'], services: 'catalog', gallery: 'offset', flip: ['steps', 'booking'] },
  repair: { pals: ['c_brk', 'c_brk_l'], fonts: ['c_days', 'c_madefor'], services: 'split', gallery: 'mosaic', flip: ['services', 'steps', 'contacts'] },
  windows: { pals: ['c_win', 'c_win_d'], fonts: ['c_mplus', 'comfortaa'], services: 'tabs', gallery: 'masonry', flip: ['steps', 'booking'] },
  master: { pals: ['c_mst', 'c_mst_l'], fonts: ['c_yanone', 'c_days'], services: 'order', gallery: 'mosaic', flip: ['services', 'contacts'] },
  clean: { pals: ['c_cln', 'c_cln_d'], fonts: ['c_monta', 'c_mplus'], services: 'rows', gallery: 'strip', flip: ['steps', 'booking'] },
  floor: { pals: ['c_flr', 'c_flr_l'], fonts: ['c_nsd', 'c_oran'], services: 'catalog', gallery: 'mosaic', flip: ['services', 'booking'] },
  garden: { pals: ['c_grd', 'c_grd_d'], fonts: ['c_bona', 'literata'], services: 'split', gallery: 'offset', flip: ['steps', 'booking'] },
  flowers: { pals: ['c_flw', 'c_flw_d'], fonts: ['c_gabr', 'yeseva'], services: 'catalog', gallery: 'masonry', flip: ['services', 'contacts'] },
  pets: { pals: ['c_pet', 'c_pet_d'], fonts: ['c_shan', 'comfortaa'], services: 'tabs', gallery: 'strip', flip: ['steps', 'booking'] },
  photo: { pals: ['c_pho', 'c_pho_d'], fonts: ['c_advent', 'c_jost'], services: 'accordion', gallery: 'masonry', flip: ['gallery', 'booking'] },
  sauna: { pals: ['c_sna', 'c_sna_l'], fonts: ['c_phil', 'forum'], services: 'board', gallery: 'mosaic', flip: ['services', 'contacts'] },
  ...PLACE_CALM,
  generic: { pals: ['c_ink', 'c_ink_d'], fonts: ['c_madefor', 'c_alumni'], services: 'split', gallery: 'mosaic', flip: ['services', 'booking'] },
  relief: { pals: ['c_stone', 'c_stone_d'], fonts: ['literata', 'forum'], services: 'split', gallery: 'offset', flip: ['gallery', 'contacts'] },
  showroom: { pals: ['c_show', 'c_show_m', 'c_show_l'], fonts: ['c_jost', 'c_gilda'], services: 'dirs', gallery: 'stack', flip: ['about', 'contacts'] },
};
export const CALM_FONTS = new Set(Object.values(CALM).flatMap((x) => x.fonts));
export const MOODS = [
  { id: 'calm', name: 'Спокойный', desc: 'Свой цвет и своя деталь у каждой ниши, без свечений и градиентов' },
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
  barber: ['marquee', 'gallery', 'services', 'about', 'rating', 'features', 'booking', 'contacts', 'steps'],
  nails: ['services', 'gallery', 'features', 'rating', 'about', 'booking', 'contacts', 'marquee', 'steps'],
  beauty: ['about', 'services', 'gallery', 'rating', 'features', 'booking', 'contacts', 'marquee', 'steps'],
  cafe: ['marquee', 'about', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts', 'steps'],
  bakery: ['services', 'marquee', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts', 'steps'],
  fitness: ['marquee', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts', 'about', 'steps'],
  yoga: ['about', 'services', 'gallery', 'features', 'rating', 'booking', 'contacts', 'marquee', 'steps'],
  auto: ['services', 'steps', 'features', 'rating', 'gallery', 'booking', 'contacts', 'about', 'marquee'],
  ceiling: ['services', 'gallery', 'steps', 'features', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  furniture: ['services', 'gallery', 'steps', 'about', 'features', 'rating', 'booking', 'contacts', 'marquee'],
  repair: ['services', 'gallery', 'steps', 'features', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  windows: ['services', 'features', 'steps', 'gallery', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  master: ['services', 'steps', 'features', 'rating', 'gallery', 'about', 'booking', 'contacts', 'marquee'],
  clean: ['services', 'features', 'gallery', 'steps', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  floor: ['services', 'gallery', 'features', 'steps', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  garden: ['about', 'gallery', 'services', 'steps', 'features', 'rating', 'booking', 'contacts', 'marquee'],
  flowers: ['services', 'gallery', 'about', 'features', 'steps', 'rating', 'booking', 'contacts', 'marquee'],
  pets: ['services', 'gallery', 'features', 'steps', 'rating', 'about', 'booking', 'contacts', 'marquee'],
  photo: ['gallery', 'services', 'about', 'steps', 'features', 'rating', 'booking', 'contacts', 'marquee'],
  sauna: ['gallery', 'services', 'about', 'features', 'steps', 'rating', 'booking', 'contacts', 'marquee'],
  ...PLACE_ORDER,
  generic: ['services', 'about', 'features', 'gallery', 'steps', 'rating', 'booking', 'contacts', 'marquee'],
  relief: ['services', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts', 'steps', 'marquee'],
  showroom: ['services', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts', 'steps', 'marquee'],
};
// Какие блоки включены по умолчанию (остальные скрыты, но доступны в конструкторе)
export const DEFAULT_ON = {
  barber: ['gallery', 'services', 'about', 'rating', 'features', 'booking', 'contacts'],
  nails: ['services', 'gallery', 'features', 'rating', 'about', 'booking', 'contacts'],
  beauty: ['about', 'services', 'gallery', 'rating', 'features', 'booking', 'contacts'],
  cafe: ['about', 'services', 'features', 'gallery', 'rating', 'booking', 'contacts'],
  bakery: ['services', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts'],
  fitness: ['services', 'features', 'gallery', 'rating', 'booking', 'contacts'],
  yoga: ['about', 'services', 'gallery', 'features', 'rating', 'booking', 'contacts'],
  auto: ['services', 'steps', 'features', 'rating', 'gallery', 'booking', 'contacts'],
  ...Object.fromEntries(['ceiling', 'furniture', 'repair', 'windows'].map((k) => [k, ['services', 'gallery', 'steps', 'features', 'rating', 'about', 'booking', 'contacts']])),
  ...Object.fromEntries(['master', 'clean', 'floor', 'garden', 'flowers', 'pets', 'photo', 'sauna'].map((k) => [k, ORDER[k].filter((x) => x !== 'marquee')])),
  ...PLACE_ON,
  generic: ['services', 'about', 'features', 'gallery', 'steps', 'rating', 'booking', 'contacts'],
  relief: ['services', 'about', 'gallery', 'booking', 'contacts', 'features', 'rating'],
  showroom: ['services', 'about', 'gallery', 'features', 'rating', 'booking', 'contacts'],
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
  ceiling: [['ceiling', 'ink', 'unbounded'], ['ceiling', 'chalk', 'geologica'], ['ceiling', 'ocean', 'onest']],
  furniture: [['furniture', 'linen', 'editorial'], ['furniture', 'graphite_bronze', 'forum'], ['furniture', 'gypsum', 'literata']],
  repair: [['repair', 'terracotta', 'geologica'], ['repair', 'concrete', 'onest'], ['repair', 'steel', 'unbounded']],
  windows: [['windows', 'mint', 'onest'], ['windows', 'ocean', 'geologica'], ['windows', 'ink', 'onest']],
  master: [['master', 'steel', 'geologica'], ['master', 'workshop', 'onest'], ['master', 'navy', 'unbounded']],
  clean: [['clean', 'ocean', 'onest'], ['clean', 'mint', 'comfortaa'], ['clean', 'chalk', 'geologica']],
  floor: [['floor', 'linen', 'editorial'], ['floor', 'graphite_bronze', 'forum'], ['floor', 'gypsum', 'literata']],
  garden: [['garden', 'sage', 'literata'], ['garden', 'moss', 'alice'], ['garden', 'olive', 'brygada']],
  flowers: [['flowers', 'berry', 'yeseva'], ['flowers', 'blush', 'prata'], ['flowers', 'cherry', 'forum']],
  pets: [['pets', 'mint', 'comfortaa'], ['pets', 'ocean', 'onest'], ['pets', 'cream', 'alice']],
  photo: [['photo', 'chalk', 'onest'], ['photo', 'graphite', 'unbounded'], ['photo', 'bone', 'editorial']],
  sauna: [['sauna', 'espresso', 'forum'], ['sauna', 'tobacco', 'literata'], ['sauna', 'ink', 'tenor']],
  interior: [['relief', 'linen', 'editorial'], ['relief', 'gypsum', 'forum'], ['relief', 'graphite_bronze', 'editorial']],
  ...PLACE_PRESETS,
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

// Полный набор цветов из палитры: текст на акценте, акцент как текст, линии, подложки
export function derive(pal, own = '') {
  const dark = pal.mode === 'dark';
  const custom = isHex(own);
  const accent = custom ? own : pal.accent;
  return {
    ...pal,
    accent,
    on: (!custom && pal.on) || onColor(accent),
    text: (!custom && pal.text) || inkAccent(accent, pal.bg, dark),
    deep: (!custom && pal.deep) || mix(accent, '#000000', 0.3),
    soft: mix(pal.bg, pal.calm ? pal.ink : accent, dark ? (pal.calm ? 0.1 : 0.16) : pal.calm ? 0.08 : 0.1),
    line: mix(pal.bg, pal.ink, pal.calm ? 0.22 : dark ? 0.16 : 0.13),
    inv: dark ? pal.surface : pal.ink,
    invInk: dark ? pal.ink : pal.bg,
  };
}

// Свой цвет фона (theme.bg): остальные цвета палитры подстраиваются, чтобы текст читался на любом фоне
export function onBg(pal, bg) {
  if (!isHex(bg)) return pal;
  const dark = contrast(bg, '#FFFFFF') > contrast(bg, '#161412'), mode = dark ? 'dark' : 'light', same = mode === pal.mode;
  const ink = contrast(pal.ink, bg) >= 7 ? pal.ink : dark ? '#FFFFFF' : '#161412';
  let muted = mix(ink, bg, 0.32);
  for (let i = 0; i < 8 && contrast(muted, bg) < 4.5; i++) muted = mix(muted, ink, 0.3);
  const accent = contrast(pal.accent, bg) < 1.4 ? ink : pal.accent;
  // на среднем по яркости фоне запас контраста мал: плашки уводим от цвета текста, а не к нему
  let surface = mix(bg, '#FFFFFF', dark ? 0.08 : 0.5);
  if (contrast(ink, surface) < 5) surface = mix(bg, dark ? '#000000' : '#FFFFFF', 0.18);
  let text = same && pal.text && contrast(pal.text, bg) >= 4.5 ? pal.text : inkAccent(accent, bg, dark);
  if (contrast(text, bg) < 4.4) text = ink;
  return { ...pal, mode, bg, ink, muted, accent, surface, on: accent === pal.accent ? pal.on : '', text, deep: same ? pal.deep : '' };
}

// Смена шаблона: своя палитра и шрифт шаблона, если текущие ему не подходят
export function withTemplate(theme, id, kind) {
  const tpl = templateFor(id), cm = CALM[tpl.id] || CALM.generic, t = { ...theme, layout: tpl.id, bg: '' };
  if (moodOf(t) === 'calm') return Object.assign(t, { palette: cm.pals[0], font: cm.fonts[0], radius: tpl.radius === 'round' ? 'soft' : tpl.radius, button: tpl.button === 'pill' ? 'solid' : tpl.button });
  const pal = PALETTES.find((p) => p.id === t.palette);
  Object.assign(t, { font: tpl.font, radius: tpl.radius, button: tpl.button });
  if (!pal?.kinds?.includes(tpl.kind) && !pal?.kinds?.includes(kind)) t.palette = tpl.palette;
  return t;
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
  const paletteMode = pal.mode;
  // цвет текста под фирменный цвет заведения (lib/sitegen/logo.js), действует только вместе со своим фоном
  if (isHex(theme.bg) && isHex(theme.ink) && contrast(theme.ink, theme.bg) >= 7) pal = { ...pal, ink: theme.ink };
  pal = onBg(pal, theme.bg);
  let radius = RADII.find((r) => r.id === theme.radius) || RADII.find((r) => r.id === tpl.radius);
  // спокойный стиль: скругления не больше 8 px и без кнопок-капсул (сильные скругления выдают шаблон)
  if (mood === 'calm' && radius.v > 8) radius = { ...radius, v: 8 };
  // парная палитра для контрастных блоков спокойного стиля. Светлый сайт попросили сделать тёмным (или наоборот):
  // эти блоки берут оттенок того же фона, иначе половина страницы осталась бы прежней
  const pair = mood === 'calm' ? (pal.mode !== paletteMode && onBg(pal, mix(pal.bg, pal.ink, 0.09))) || PALETTES.find((p) => p.id === pal.pair) || PALETTES.find((p) => cm.pals.includes(p.id) && p.id !== pal.id && p.mode !== pal.mode) || pal : null;
  return {
    tpl,
    mood,
    calm: mood === 'calm' ? cm : null,
    dark: pal.mode === 'dark',
    turned: pal.mode !== paletteMode, // своим фоном светлый сайт сделали тёмным или наоборот
    pal: derive(pal, theme.accent),
    flip: pair ? derive(pair, theme.accent) : null,
    font,
    radius,
    button: ((b) => (mood === 'calm' && b === 'pill' ? 'solid' : b))(BUTTONS.find((b) => b.id === theme.button)?.id || tpl.button),
  };
}

export function fontsHref(font) {
  const fam = (name, w) => `family=${name.replace(/ /g, '+')}:wght@${w}`;
  // axes: у шрифта своя ширина или размерность, одной толщины мало
  const parts = [font.axes ? `family=${font.display.replace(/ /g, '+')}:${font.axes}` : fam(font.display, font.dq)];
  if (font.body !== font.display) parts.push(fam(font.body, '400;500;600'));
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}
