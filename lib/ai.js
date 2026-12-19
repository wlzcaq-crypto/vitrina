// DeepSeek: тексты сообщений и контент сайта. Без ключа работают шаблонные тексты.
import { hostOf, fmtPhone } from './analyze.js';
import { KIND_LABEL } from './taxonomy.js';
import { pitchMessage, problemsOf, AI_STYLE, AI_SHORT } from './pitch.js';
import { normVariant, DEMO_NOTE, explainDemo } from '../public/js/pitch.js';
import { PALETTES, FONT_PAIRS, TEMPLATES, palettesFor, autoDesign, templateFor, designFor } from './sitegen/themes.js';

const plural = (n, a, b, c) => {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
};
const money = (n) => Number(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₽';

async function deepseek(key, messages, { json = false, temperature = 0.7, max = 1800 } = {}) {
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages,
      temperature,
      max_tokens: max,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`DeepSeek: ${data?.error?.message || res.status}`);
  return data.choices?.[0]?.message?.content || '';
}

export async function pingDeepseek(key) {
  const t = await deepseek(key, [{ role: 'user', content: 'Ответь одним словом: готов' }], { max: 10, temperature: 0 });
  return { ok: true, reply: t.trim().slice(0, 40) };
}

// ───────── сообщение владельцу ─────────

// Тексты по подходам из разбора холодных сообщений: lib/pitch.js. Старые warm/short/direct тоже понимает.
export function templateMessage(lead, s, variant = 'demo', link = '') {
  return pitchMessage(lead, s, variant, link);
}

export async function writeMessage(lead, s, variant, link) {
  variant = normVariant(variant);
  const fallback = templateMessage(lead, s, variant, link);
  if (!s.deepseekKey) return { text: fallback, ai: false };
  if (variant === 'case' && !String(s.caseWork || '').trim()) return { text: fallback, ai: false };
  const showDemo = fallback.includes(DEMO_NOTE);
  const includeLink = showDemo && link && fallback.includes(link);
  const style = showDemo ? AI_STYLE[variant === 'mix' ? 'mix' : 'demo']
    : 'Не утверждай, что пример сайта уже есть. Сохрани смысл образца. ' +
      (['auto', 'case', 'problem'].includes(variant) ? AI_STYLE[variant] : '');
  const sample = fallback.split(DEMO_NOTE)[0].split('Вот он:')[0].trim();
  const facts = {
    название: lead.name,
    тип: KIND_LABEL[lead.kind] || 'бизнес',
    город: lead.city,
    рейтинг: lead.rating || null,
    отзывов: lead.reviews || null,
    что_у_них_есть: lead.presence,
    свой_сайт: hostOf(lead.contacts?.website || '') || null,
    проблемы: problemsOf(lead).slice(0, 3).map((p) => `${p.what}; из-за этого ${p.then}`),
    онлайн_запись: lead.booking ? (lead.booking.via && lead.booking.via !== 'other' ? `есть, через ${lead.booking.via === 'yandex' ? 'Яндекс Карты' : lead.booking.via}` : 'есть') : 'нет',
    мессенджеры: ['whatsapp', 'telegram', 'instagram', 'vk'].filter((k) => lead.contacts?.[k]),
    конкуренты_рядом_с_сайтом: (lead.rivals || []).slice(0, 2).map((r) => r.name),
    мой_опыт: variant === 'case' ? String(s.caseWork).trim() : null,
    автор: s.senderName || null,
  };
  try {
    const text = await deepseek(
      s.deepseekKey,
      [
        {
          role: 'system',
          content:
            'Ты помогаешь веб-разработчику написать первое холодное сообщение владельцу небольшого бизнеса в Telegram или WhatsApp. Цель: чтобы владелец ответил. ' +
            (s.shortMsg ? 'Пиши как живой человек в мессенджере: «Здравствуйте!», затем 1–2 коротких предложения' : 'Пиши как живой человек в мессенджере: «Здравствуйте!», затем 2–3 коротких предложения') + ', одна мысль, в конце простой вопрос. На «вы», по-русски. ' +
            'Без эмодзи, без лести, без давления, без слов «конверсия», «SEO», «лиды», «уникальный», «эффективный», «под ключ», «выведем в топ». Цену и ссылки не называй. ' +
            'Используй только факты из данных, ничего не выдумывай: ни опыт, ни клиентов, ни проценты. Верни только текст сообщения.',
        },
        { role: 'user', content: `Данные: ${JSON.stringify(facts, null, 1)}\n\n${style}${includeLink ? ' Ссылку и пояснение я добавлю сам. Не предлагай скрин.' : ''}${s.shortMsg ? '\n' + AI_SHORT : ''}\n\nОбразец того же подхода (перепиши своими словами под это заведение, можно оставить близко к образцу):\n${sample}` },
      ],
      { temperature: 0.7, max: 400 },
    );
    const draft = text.trim().replace(/^"|"$/g, '').replaceAll(DEMO_NOTE, '').trim();
    // Ссылку берём только из карточки, пояснение добавляем после ответа модели.
    if (!draft || /https?:|www\.|демо[ -]шаблон|не готовый сайт/i.test(draft)
        || (!showDemo && /демо|скрин|(?:сделал|собрал|подготовил).{0,32}(?:сайт|пример)|(?:сайт|пример|макет).*готов/i.test(draft))
        || (showDemo && (!/демо/i.test(draft) || (includeLink && /скрин/i.test(draft))))) {
      return { text: fallback, ai: false };
    }
    const body = includeLink ? `${draft}\n${link}` : draft;
    return { text: showDemo ? explainDemo(body) : body, ai: true };
  } catch (e) {
    return { text: fallback, ai: false, error: e.message };
  }
}

// ───────── контент сайта ─────────
// Возвращает тексты для сайта и подсказки по оформлению, которые совпадают с шаблонами генератора:
// { tagline, sub, about[], features[{t,d}], services?[{cat,name,price,desc}], steps?[{t,d}], marquee?[], design: { layout, palette, font } }
// services приходят только если прайса с карт нет (base.meta.goodsFromMaps), чтобы не затирать реальные цены.
export async function writeSiteContent(lead, s, base) {
  if (!s.deepseekKey) return null;
  const kind = base?.kind || lead.kind || 'generic';
  const keepGoods = !!base?.meta?.goodsFromMaps;
  const { own } = palettesFor(kind);
  const palIds = (own.length ? own : PALETTES).map((p) => `${p.id} (${p.name}, ${p.mode === 'dark' ? 'тёмная' : 'светлая'})`).join(', ');
  const tplIds = TEMPLATES.map((t) => `${t.id}: ${t.desc}`).join('; ');
  const fontIds = FONT_PAIRS.map((f) => f.id).join('|');
  const fontList = FONT_PAIRS.map((f) => `${f.id} (${f.display})`).join(', ');
  const guess = designFor({ ...lead, kind });
  const sys =
    'Ты копирайтер и арт-директор студии, которая делает сайты для небольшого местного бизнеса в России. ' +
    'Пиши по-русски, конкретно, спокойно и по делу, как пишет хороший редактор. Без восклицательных знаков, без эмодзи, без капслока. ' +
    'Запрещённые слова: уникальный, индивидуальный подход, команда профессионалов, высокое качество, лучший, премиальный, широкий спектр. ' +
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
    `"design": {"layout": один из [${TEMPLATES.map((t) => t.id).join('|')}], "palette": один из [${(own.length ? own : PALETTES).map((p) => p.id).join('|')}], "font": один из [${fontIds}]}` +
    '}. ' +
    `Шаблоны: ${tplIds}. Обычно layout совпадает с нишей (${kind}), другой выбирай только если он явно лучше подходит характеру заведения. ` +
    `Палитры для этой ниши: ${palIds}. Тёмную бери для вечерних и мужских заведений, светлую для дневных и семейных. ` +
    `Шрифты заголовков: ${fontList}. Подбери стиль под характер именно этого заведения, а не ниши в целом: название, рубрики, описание, цены и район подсказывают, дорогое оно или народное, модное или семейное, мужское или женское. ` +
    `Если ничего не подсказывает, возьми layout ${guess.layout}, palette ${guess.palette}, font ${guess.font}.`;
  const facts = {
    название: lead.name,
    тип: KIND_LABEL[lead.kind] || 'услуги',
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
  const raw = await deepseek(s.deepseekKey, [{ role: 'system', content: sys }, { role: 'user', content: JSON.stringify(facts) }], {
    json: true,
    temperature: 0.75,
    max: 2200,
  });
  const j = JSON.parse(raw);
  const clean = (v, n) => String(v || '').replace(/!/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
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
    palette: PALETTES.find((p) => p.id === d.palette)?.id || templateFor(layout).palette,
    font: FONT_PAIRS.find((x) => x.id === d.font)?.id || templateFor(layout).font,
  };
  return out;
}
