// Нейросеть (DeepSeek, ChatGPT, Claude, Gemini или свой провайдер, см. aiprov.js): тексты сообщений и контент сайта.
// Без ключа работают шаблонные тексты.
import { chat, hasAi, pingAi, parseJsonReply } from './aiprov.js';
export { hasAi, pingAi };
import { hostOf, fmtPhone } from './analyze.js';
import { KIND_NAMES, siteKind } from './sitegen/defaults.js';
import { pitchMessage, problemsOf, AI_STYLE, AI_SHORT, AI_FORMAT, tidyMessage, demoInside, honestFix, linkBlock, LINK_ASK, LINK_LEAD, TONES } from './pitch.js';
import { withName } from '../public/js/owner.js';
import { HUMAN_CHAT, plainText, rewrite, robotic } from './human.js';
import { normVariant, DEMO_NOTE, NOTE_RE, hasNote, demoNote, demoGaps, explainDemo } from '../public/js/pitch.js';
import { PALETTES, FONT_PAIRS, TEMPLATES, CALM, palettesFor, autoDesign, templateFor, moodOf } from './sitegen/themes.js';
import { designFor } from './sitegen/autodesign.js';

const plural = (n, a, b, c) => {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
};
const money = (n) => Number(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₽';

export async function pingDeepseek(key) {
  return pingAi({ aiProvider: 'deepseek', deepseekKey: key });
}

// ───────── сообщение владельцу ─────────

// Тексты по подходам из разбора холодных сообщений: lib/pitch.js. Старые warm/short/direct тоже понимает.
export function templateMessage(lead, s, variant = 'demo', link = '') {
  return pitchMessage(lead, s, variant, link);
}

// Нейросеть любит закончить вопросом «Скинуть посмотреть?». Когда ссылка уже в сообщении, такой вопрос лишний:
// убираем вопросы и предложения прислать демо с конца черновика.
const OFFER = /скин(?:у|ут)|скид(?:ыва|ок)|(?:при|вы|ото|от)(?:шл|сл)(?:ю|ать|ал)|отправлю|показать|покажу|посмотрите|глянете|взгляните|кину(?:ть)?(?=[\s,.?!]|$)/i;
export function dropOffer(text) {
  let t = String(text || '').trim();
  for (;;) {
    const m = /(?:^|[.!?…]\s+|\n\s*)([^.!?…\n]+[.!?…]*)$/.exec(t);
    if (!m || !(/\?\s*$/.test(m[1]) || OFFER.test(m[1]))) return t;
    t = t.slice(0, t.length - m[1].length).trim();
  }
}

// Нейросеть приписала демо фото или цены, которых в нём нет
function overclaims(text, lead) {
  const g = demoGaps(lead);
  return text.split(/\n+|(?<=[.!?])\s+/).some((p) => /демо|внутри/i.test(p)
    && ((!g.hasPhotos && /фото/i.test(p)) || ((g.sample || g.noPrices) && /цен(?:а|ы|ами|ой|у|ник)|прайс/i.test(p)) || (g.sample && /ваш\S*\s+(?:\d+\s+)?(?:услуг|меню)/i.test(p))));
}

export async function writeMessage(lead, s, variant, link) {
  variant = normVariant(variant);
  const fallback = templateMessage(lead, s, variant, link);
  if (!hasAi(s)) return { text: fallback, ai: false };
  if (variant === 'case' && !/[а-яёa-z]{3}/i.test(s.caseWork || '')) return { text: fallback, ai: false };
  const showDemo = hasNote(fallback);
  const includeLink = showDemo && link && fallback.includes(link);
  const style = showDemo ? AI_STYLE[variant === 'mix' ? 'mix' : 'demo'].replace(/ Закончи (?:вопросом )?«Могу скинуть скрин, посмотрите\?»\.| Ссылку не давай\./g, (m) => (includeLink ? '' : m))
    : 'Не утверждай, что пример сайта уже есть. Сохрани смысл образца. ' +
      (['auto', 'case', 'problem'].includes(variant) ? AI_STYLE[variant] : '');
  const sample = fallback.split(NOTE_RE)[0].split(includeLink && s.shortMsg ? linkBlock(link, true) : LINK_LEAD)[0].trim();
  const facts = {
    название: lead.name,
    тип: lead.kind === 'generic' && siteKind(lead) === 'generic' ? 'бизнес' : KIND_NAMES[siteKind(lead)],
    город: lead.city,
    рейтинг: lead.rating || null,
    отзывов: lead.reviews || null,
    что_у_них_есть: lead.presence,
    свой_сайт: hostOf(lead.contacts?.website || '') || null,
    проблемы: problemsOf(lead).slice(0, 3).map((p) => `${p.what}; чем мешает: ${p.then}${honestFix(p.fix, lead) ? `; в демо: ${honestFix(p.fix, lead)}` : ''}`),
    что_в_демо: showDemo ? demoInside(lead) : null,
    онлайн_запись: lead.booking ? (lead.booking.via && lead.booking.via !== 'other' ? `есть, через ${lead.booking.via === 'yandex' ? 'Яндекс Карты' : lead.booking.via}` : 'есть') : 'не нашёл, но может быть',
    мессенджеры: ['whatsapp', 'telegram', 'instagram', 'vk'].filter((k) => lead.contacts?.[k]),
    конкуренты_рядом_с_сайтом: (lead.rivals || []).slice(0, 2).map((r) => r.name),
    мой_опыт: variant === 'case' ? String(s.caseWork).trim() : null,
    автор: s.senderName || null,
  };
  try {
    const messages = [
        {
          role: 'system',
          content:
            'Ты помогаешь веб-разработчику написать первое холодное сообщение владельцу небольшого бизнеса в Telegram или WhatsApp. Цель: чтобы владелец ответил. ' +
            (s.shortMsg ? 'Пиши как живой человек в мессенджере: «Здравствуйте!», затем 1–2 коротких предложения' : 'Пиши как живой человек в мессенджере: «Здравствуйте!» отдельной строкой, затем 2–3 коротких абзаца, между ними пустая строка') + `, одна мысль${includeLink ? '' : ', в конце простой вопрос'}. На «вы», по-русски. ` +
            'Без лести и давления, без слов «конверсия», «SEO», «лиды», «выведем в топ». Цену и ссылки не называй. ' +
            'Используй только факты из данных, ничего не выдумывай: ни опыт, ни клиентов, ни проценты. Верни только текст сообщения.\n\n' + HUMAN_CHAT + (TONES[s.msgTone] && !s.shortMsg ? '\n\n' + TONES[s.msgTone] : ''),
        },
        { role: 'user', content: `Данные: ${JSON.stringify(facts, null, 1)}\n\n${style}${includeLink ? ' Ссылку на демо, пояснение и вопрос я добавлю сам сразу после твоего текста. Поэтому закончи тем, что есть в демо: не задавай вопросов и не предлагай скинуть, прислать или показать демо.' : ''}${s.shortMsg ? '\n' + AI_SHORT : '\n' + (includeLink ? AI_FORMAT.replace(', вопрос отдельным последним абзацем', '') : AI_FORMAT)}\n\nОбразец того же подхода (смысл возьми отсюда, а слова и порядок свои, под это заведение):\n${sample}` },
      ];
    const ask = (m, temperature) => chat(s, m, { temperature, max: 400 });
    const first = await ask(messages, 0.8);
    const text = plainText(await rewrite(messages, first, first, (m) => ask(m, 0.6)));
    let draft = text.trim().replace(/^"|"$/g, '').replaceAll(demoNote(lead, !!s.shortMsg), '').replaceAll(DEMO_NOTE, '').trim();
    if (includeLink) draft = dropOffer(draft);
    // Ссылку берём только из карточки, пояснение добавляем после ответа модели.
    if (!draft || robotic(draft).length || /https?:|www\.|демо[ -]шаблон|это пока демо|не готовый сайт/i.test(draft)
        || (!showDemo && /демо|скрин|(?:сделал|собрал|подготовил).{0,32}(?:сайт|пример)|(?:сайт|пример|макет).*готов/i.test(draft))
        || (showDemo && (!/демо/i.test(draft) || (includeLink && (/скрин|\?/i.test(draft) || OFFER.test(draft))) || overclaims(draft, lead)))) {
      return { text: fallback, ai: false };
    }
    const body = tidyMessage(includeLink ? `${draft}${s.shortMsg ? ' ' : '\n\n'}${linkBlock(link, !!s.shortMsg)}` : draft, !!s.shortMsg);
    return { text: withName(showDemo ? explainDemo(body, lead, { short: !!s.shortMsg, ask: includeLink ? LINK_ASK : '' }) : body, lead), ai: true };
  } catch (e) {
    return { text: fallback, ai: false, error: e.message };
  }
}

// ───────── контент сайта ─────────
// Возвращает тексты для сайта и подсказки по оформлению, которые совпадают с шаблонами генератора:
// { tagline, sub, about[], features[{t,d}], services?[{cat,name,price,desc}], steps?[{t,d}], marquee?[], design: { layout, palette, font } }
// services приходят только если прайса с карт нет (base.meta.goodsFromMaps), чтобы не затирать реальные цены.
export async function writeSiteContent(lead, s, base) {
  if (!hasAi(s)) return null;
  const kind = base?.kind || lead.kind || 'generic';
  const keepGoods = !!base?.meta?.goodsFromMaps;
  const mood = moodOf(base?.theme);
  const calm = mood === 'calm';
  const { own } = palettesFor(kind, mood);
  const palPool = own.length ? own : PALETTES.filter((p) => !!p.calm === calm);
  const palIds = palPool.map((p) => `${p.id} (${p.name}, ${p.mode === 'dark' ? 'тёмная' : 'светлая'})`).join(', ');
  const tplIds = TEMPLATES.map((t) => `${t.id}: ${t.desc}`).join('; ');
  const fontPool = calm ? FONT_PAIRS.filter((f) => (CALM[kind] || CALM.generic).fonts.includes(f.id)) : FONT_PAIRS.filter((f) => !f.calm);
  const fontIds = fontPool.map((f) => f.id).join('|');
  const fontList = fontPool.map((f) => `${f.id} (${f.display})`).join(', ');
  const guess = designFor({ ...lead, kind }, 0, mood);
  const sys =
    'Ты копирайтер и арт-директор студии, которая делает сайты для небольшого местного бизнеса в России. ' +
    'Пиши по-русски, конкретно, спокойно и по делу, как пишет хороший редактор. Без восклицательных знаков, без эмодзи, без капслока. ' +
    'Запрещённые слова: уникальный, индивидуальный подход, команда профессионалов, высокое качество, лучший, премиальный, широкий спектр, уютная атмосфера, мы ценим, ваш комфорт, с любовью, мечта, идеальный, незабываемый. ' +
    'Не пиши длинное тире, ставь точку или запятую. Не строй фразы «это не X, а Y» и «не просто X, а Y». Без списков с галочками и без эмодзи. ' +
    'Пиши от лица владельца, на «мы», как он сам рассказал бы гостю: коротко, конкретно, с цифрами вместо прилагательных. ' +
    'Плохо: «Качественные стрижки в уютной атмосфере». Хорошо: «Мужская стрижка за 45 минут, мытьё и укладка в цене». ' +
    'Цифры бери из фактов (цены из прайса, часы работы, рейтинг, число отзывов) или из того, как обычно устроена услуга в этой нише (длительность, размер группы, срок заказа, время ожидания). ' +
    'Не выдумывай факты: годы работы, награды, имена мастеров, число клиентов, акции. Опирайся на рубрики, название, город, рейтинг и описание с карт. ' +
    'Заголовок называет, что это и для кого, а не хвалит. ' +
    'В features поле t это крупная цифра или короткий факт («45 минут», «до 8 человек», «за 2 дня»), d объясняет её одним предложением. ' +
    'Верни JSON строго такого вида: {' +
    '"tagline": "заголовок первого экрана, 4-8 слов, без точки", ' +
    '"sub": "одно предложение до 18 слов: что получит клиент и как записаться", ' +
    '"about": ["абзац 1 до 40 слов", "абзац 2 до 30 слов"], ' +
    '"features": [{"t":"цифра с единицей или факт, 1-4 слова","d":"до 16 слов"} x3], ' +
    (keepGoods ? '' : '"services": [{"cat":"категория 1-2 слова","name":"услуга или блюдо","price":"цена строкой, например от 1 500 ₽","desc":"до 8 слов или пусто"} x8-12, 2-4 категории, цены реальные для этого города], ') +
    '"steps": [{"t":"1-2 слова","d":"до 10 слов"} x3, как проходит запись или визит], ' +
    '"marquee": ["5-6 коротких названий услуг или блюд для бегущей строки"], ' +
    `"design": {"layout": один из [${TEMPLATES.map((t) => t.id).join('|')}], "palette": один из [${palPool.map((p) => p.id).join('|')}], "font": один из [${fontIds}]}` +
    '}. ' +
    `Шаблоны: ${tplIds}. Обычно layout совпадает с нишей (${kind}), другой выбирай только если он явно лучше подходит характеру заведения. ` +
    `Палитры для этой ниши: ${palIds}. Тёмную бери для вечерних и мужских заведений, светлую для дневных и семейных. ` +
    `Шрифты заголовков: ${fontList}. Подбери стиль под характер именно этого заведения, а не ниши в целом: название, рубрики, описание, цены и район подсказывают, дорогое оно или народное, модное или семейное, мужское или женское. ` +
    `Если ничего не подсказывает, возьми layout ${guess.layout}, palette ${guess.palette}, font ${guess.font}.`;
  const facts = {
    название: lead.name,
    тип: KIND_NAMES[siteKind(lead)] || 'услуги',
    рубрики: lead.rubrics,
    город: lead.city,
    адрес: lead.address,
    рейтинг: lead.rating,
    отзывов: lead.reviews,
    описание_с_карт: lead.description || null,
    особенности: (lead.features || []).slice(0, 8),
    часы: lead.hours || null,
    телефон: lead.contacts?.phones?.[0] ? fmtPhone(lead.contacts.phones[0]) : null,
    прайс_с_карт: keepGoods ? (lead.goods || []).slice(0, 12).map((g) => `${g.name}${g.price ? ' ' + g.price : ''}`) : null,
  };
  const raw = await chat(s, [{ role: 'system', content: sys }, { role: 'user', content: JSON.stringify(facts) }], {
    json: true,
    temperature: 0.75,
    max: 2200,
  });
  const j = parseJsonReply(raw);
  // длинное тире между словами выдаёт текст нейросети: меняем на запятую
  const clean = (v, n) => String(v || '').replace(/!/g, '').replace(/\s+[—–]\s+/g, ', ').replace(/\s+/g, ' ').trim().slice(0, n);
  const pairsOf = (arr, n) => (Array.isArray(arr) ? arr.map((f) => ({ t: clean(f?.t, 40), d: clean(f?.d, 120) })).filter((f) => f.t).slice(0, n) : undefined);
  const out = {};
  if (j.tagline) out.tagline = clean(j.tagline, 90).replace(/\.$/, '');
  if (j.sub) out.sub = clean(j.sub, 200);
  if (Array.isArray(j.about)) out.about = j.about.map((x) => clean(x, 400)).filter(Boolean).slice(0, 3);
  const f = pairsOf(j.features, 4);
  if (f?.length) {
    // строку с рейтингом оставляем: это реальный факт с карт
    const rating = (base?.features || []).find((x) => /^Рейтинг/.test(x.t));
    out.features = rating ? [...f.slice(0, 3), rating] : f;
  }
  if (!keepGoods && Array.isArray(j.services))
    out.services = j.services
      .map((x) => ({ cat: clean(x.cat, 30), name: clean(x.name, 60), price: clean(x.price, 24), desc: clean(x.desc, 80), photo: '' }))
      .filter((x) => x.name)
      .slice(0, 14);
  const st = pairsOf(j.steps, 4);
  if (st?.length) out.steps = st;
  if (Array.isArray(j.marquee)) out.marquee = j.marquee.map((x) => clean(x, 40)).filter(Boolean).slice(0, 8);
  const d = j.design || {};
  const fallback = guess;
  const layout = TEMPLATES.find((t) => t.id === d.layout)?.id || fallback.layout;
  out.design = {
    layout,
    palette: palPool.find((p) => p.id === d.palette)?.id || (calm ? guess.palette : templateFor(layout).palette),
    font: fontPool.find((x) => x.id === d.font)?.id || (calm ? guess.font : templateFor(layout).font),
  };
  return out;
}
