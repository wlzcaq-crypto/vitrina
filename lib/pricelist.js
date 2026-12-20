// Прайс: карточка-картинка с ценами и PDF со всеми услугами.
// Данные заполняются в Настройках (settings.pricelist). Пусто = примерные рыночные цены ниже.
// Страницы без внешних запросов: шрифт Golos Text лежит в public/vendor/fonts.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ');
const nl = (s) => esc(s).replace(/\n/g, '<br>');

// Цены по умолчанию — акционные, для набора первых кейсов (решение пользователя 20.12.2026):
// точка отсчёта «визитка с онлайн-записью 4 990 ₽», остальное соразмерно и недорого.
// Рынок для сравнения: лендинг у частников 15–50 тыс., ИИ-консультант 20–60 тыс.
export const DEFAULT_PRICELIST = {
  badge: 'Акция для первых клиентов',
  title: 'Сайты для вашего бизнеса',
  subtitle: 'Собираю портфолио, поэтому цены пока ниже рынка. Черновик сайта покажу до оплаты.',
  theme: 'dark',
  accent: '#e8a33d',
  services: [
    { name: 'Сайт-визитка с онлайн-записью', price: 4990, from: false, unit: '', desc: 'Одна страница: услуги и цены, фото, отзывы, контакты, кнопки WhatsApp и Telegram, запись с выбором услуги и времени. Заявка приходит вам в мессенджер. 3–5 дней.' },
    { name: 'Меню или каталог с корзиной', price: 7990, from: true, unit: '', desc: 'Для кафе, пекарен и магазинов: до 50 позиций с фото и ценами, корзина, заказ в мессенджер. 5–7 дней.' },
    { name: 'Сайт на несколько страниц', price: 12990, from: true, unit: '', desc: 'До 5 страниц: отдельные страницы услуг, о нас, цены, контакты, запись. 7–10 дней.' },
    { name: 'Простая визитка без записи', price: 2990, from: false, unit: '', desc: 'Одна страница с описанием, ценами, контактами и кнопками связи. 2–3 дня.' },
  ],
  plans: [
    { name: 'Базовый', price: 490, items: 'Хостинг, сайт всегда работает\nСлежу за ошибками\n1 мелкая правка в месяц', hot: false },
    { name: 'Стандарт', price: 990, items: 'Всё из «Базового»\nДо 4 правок в месяц: цены, фото, тексты\nОтчёт по заявкам раз в месяц', hot: true },
    { name: 'Максимум', price: 1990, items: 'Всё из «Стандарта»\nПравки без ограничений, ответ в течение дня\nОбновление нейросети-консультанта', hot: false },
  ],
  editsFree: 2,
  edits: [
    { name: 'Мелкая правка после сдачи (текст, фото, цена)', price: 300, from: false, unit: '' },
    { name: 'Новый блок или раздел', price: 1000, from: true, unit: '' },
    { name: 'Срочно, в тот же день', price: 0, from: false, unit: '+50% к цене' },
  ],
  extras: [
    { name: 'Нейросеть-консультант на сайт', price: 9990, from: true, unit: '', desc: 'Отвечает клиентам круглосуточно: цены, запись, адрес, частые вопросы. Обучаю на ваших данных. Работа нейросети от 990 ₽/мес.' },
    { name: 'Онлайн-запись через YCLIENTS или DIKIDI', price: 990, from: false, unit: '', desc: 'Подключу вашу запись к кнопкам на сайте.' },
    { name: 'Подключение домена', price: 990, from: false, unit: '', desc: 'Подбор и подключение адреса .ru, оплата домена отдельно (от 300 ₽ в год).' },
    { name: 'Оформление Яндекс Карт и 2ГИС', price: 1490, from: true, unit: '', desc: 'Фото, услуги, цены, ссылка на сайт в карточке.' },
    { name: 'Яндекс Метрика и цели', price: 790, from: false, unit: '', desc: 'Видно, сколько людей пришло и сколько оставили заявку.' },
    { name: 'Тексты и базовое SEO', price: 1490, from: true, unit: '', desc: 'Заголовки и описания, чтобы сайт находили в поиске.' },
  ],
  terms: 'Акционные цены действуют для первых клиентов, пока я собираю портфолио.\nПредоплата 50%, остаток после сдачи сайта. Работаю по договору, как самозанятый с чеком.\nЧерновик показываю до оплаты, сайт делаю под ваши фото и цены.',
  footer: '',
};

const str = (v, n) => String(v ?? '').replace(/\r/g, '').slice(0, n);
const row = (r, withDesc = true) => ({
  name: str(r?.name, 120).trim(),
  price: Math.max(0, Math.round(Number(r?.price) || 0)),
  from: r?.from !== false,
  unit: str(r?.unit, 40).trim(),
  ...(withDesc ? { desc: str(r?.desc, 300).trim() } : {}),
});
const list = (a, max, fn) => (Array.isArray(a) ? a : []).slice(0, max).map(fn).filter((r) => r.name);

/** Приводит то, что пришло из настроек, к безопасному виду. null → null (значит, примерные цены). */
export function cleanPricelist(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    badge: str(p.badge, 60).trim(),
    title: str(p.title, 80).trim(),
    subtitle: str(p.subtitle, 200).trim(),
    theme: p.theme === 'light' ? 'light' : 'dark',
    accent: /^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent.toLowerCase() : DEFAULT_PRICELIST.accent,
    services: list(p.services, 12, (r) => row(r)),
    plans: list(p.plans, 4, (r) => ({ name: str(r?.name, 40).trim(), price: Math.max(0, Math.round(Number(r?.price) || 0)), items: str(r?.items, 400).trim(), hot: !!r?.hot })),
    editsFree: Math.max(0, Math.min(10, Math.round(Number(p.editsFree) || 0))),
    edits: list(p.edits, 8, (r) => row(r, false)),
    extras: list(p.extras, 12, (r) => row(r)),
    terms: str(p.terms, 600).trim(),
    footer: str(p.footer, 200).trim(),
  };
}

export const pricelistOf = (s = {}) => cleanPricelist(s.pricelist) || DEFAULT_PRICELIST;

// цена строкой: «от 15 000 ₽», «500 ₽», «+50% к цене», «бесплатно»
export function priceText(r, { per = '' } = {}) {
  if (!r.price) return r.unit ? esc(r.unit) : 'бесплатно';
  return `${r.from ? '<i>от</i> ' : ''}${num(r.price)}&nbsp;₽${per ? `<i>/${per}</i>` : ''}${r.unit ? ` <i>${esc(r.unit)}</i>` : ''}`;
}
const editsLine = (p) => (p.editsFree ? `${p.editsFree} ${p.editsFree === 1 ? 'круг правок' : p.editsFree < 5 ? 'круга правок' : 'кругов правок'} бесплатно` : 'Правки оплачиваются отдельно');

const who = (s) => ({
  name: s.senderName || s.bizName || '',
  contact: s.senderContact || '',
});

function palette(p) {
  const a = p.accent || DEFAULT_PRICELIST.accent;
  return p.theme === 'light'
    ? { bg: '#f4f1ea', ink: '#151412', soft: '#5c5850', line: '#d9d3c7', card: '#ebe6dc', acc: a, onAcc: '#151412' }
    : { bg: '#151412', ink: '#f4f1ea', soft: '#a39d92', line: '#2e2b27', card: '#1d1b18', acc: a, onAcc: '#151412' };
}

// Шрифт встраивается в саму страницу (data:), чтобы он был и в сохранённом файле, и в песочнице /demo/.
// readFont(имя файла) → Buffer | null; без него шрифт берётся по адресу /vendor/fonts.
export const FONT_FILES = ['400', '500', '700'].flatMap((w) =>
  [['cyrillic', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'], ['latin', 'U+0000-00FF,U+2000-206F,U+2212'], ['latin-ext', 'U+0100-024F,U+20A0-20CF']].map(([sub, range]) => ({ w, range, file: `golos-text-${sub}-${w}-normal.woff2` })),
);
let fontCache = '';
export function fontCss(readFont) {
  if (fontCache) return fontCache;
  let inline = !!readFont;
  const css = FONT_FILES.map(({ w, range, file }) => {
    let src = `/vendor/fonts/${file}`;
    if (readFont) {
      const buf = readFont(file);
      if (buf) src = 'data:font/woff2;base64,' + buf.toString('base64');
      else inline = false;
    }
    return `@font-face{font-family:'Golos Text';font-weight:${w};font-display:block;src:url(${src}) format('woff2');unicode-range:${range}}`;
  }).join('');
  if (inline) fontCache = css;
  return css;
}
const SANS = `'Golos Text','Segoe UI',system-ui,sans-serif`;

// ───────── карточка-картинка (1080 px в ширину, высота по содержимому) ─────────
export function cardHtml(p, s = {}, fonts = fontCss()) {
  const c = palette(p);
  const me = who(s);
  const services = p.services.slice(0, 5);
  const plans = p.plans.slice(0, 3);
  const extras = p.extras.slice(0, 6);
  const body = `
<header>
  ${me.name || p.badge ? `<div class="who">${me.name ? `<span>${esc(me.name)}</span>` : ''}${p.badge ? `<em class="badge">${esc(p.badge)}</em>` : ''}</div>` : ''}
  <h1>${esc(p.title || 'Прайс')}</h1>
  ${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ''}
</header>

${services.length ? `<section class="svc">${services.map((r, i) => `<div class="s ${i === 0 ? 'big' : ''}"><b>${esc(r.name)}</b><span class="pr">${priceText(r)}</span></div>`).join('')}</section>` : ''}

${plans.length ? `<div><h2>Обслуживание в месяц</h2><section class="plans n${plans.length}">${plans.map((r) => `<div class="pl ${r.hot ? 'hot' : ''}"><div class="pn">${esc(r.name)}${r.hot ? '<em>чаще берут</em>' : ''}</div><div class="pp">${num(r.price)}&nbsp;₽</div><ul>${r.items.split('\n').filter(Boolean).slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</section></div>` : ''}

<section class="two">
  <div class="edits"><h2>Правки</h2><p class="free">${editsLine(p)}</p>${p.edits.slice(0, 4).map((r) => `<div class="ln"><span>${esc(r.name)}</span><span class="pr">${priceText(r)}</span></div>`).join('')}</div>
  ${extras.length ? `<div class="ex"><h2>Дополнительно</h2>${extras.map((r) => `<div class="ln"><span>${esc(r.name)}</span><span class="pr">${priceText(r)}</span></div>`).join('')}</div>` : ''}
</section>

${me.contact || p.footer ? `<footer><span>${esc(p.footer || 'Напишите, пришлю черновик сайта для вас')}</span>${me.contact ? `<b>${esc(me.contact)}</b>` : ''}</footer>` : ''}`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(p.title || 'Прайс')}</title><style>${fonts}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:${c.bg}}
body{width:1080px;min-height:1350px;padding:84px 80px 72px;color:${c.ink};font:400 26px/1.4 ${SANS};font-variant-numeric:tabular-nums;display:flex;flex-direction:column;gap:56px;-webkit-font-smoothing:antialiased}
i{font-style:normal;color:${c.soft};font-weight:400}
.who{font-size:24px;color:${c.soft};margin-bottom:28px;letter-spacing:.01em;display:flex;align-items:center;justify-content:space-between;gap:20px}
.badge{font-style:normal;font-weight:500;font-size:22px;color:${c.onAcc};background:${c.acc};padding:8px 16px;border-radius:4px}
h1{font:700 76px/1.02 ${SANS};letter-spacing:-.025em;max-width:880px}
.sub{margin-top:24px;font-size:28px;color:${c.soft};max-width:820px}
h2{font:500 24px/1.2 ${SANS};color:${c.soft};margin-bottom:22px}
.svc{display:grid;grid-template-columns:1fr 1fr;border-top:2px solid ${c.ink}}
.s{padding:26px 0;border-bottom:1px solid ${c.line};display:flex;flex-direction:column;gap:6px}
.s:nth-child(even){padding-left:32px;border-left:1px solid ${c.line}}
.s b{font-weight:500;font-size:28px}
.s .pr{font:700 40px/1.1 ${SANS}}
.s.big{grid-column:1/-1;flex-direction:row;align-items:baseline;justify-content:space-between;padding:32px 0;border-left:0}
.s.big b{font-size:36px}
.s.big .pr{font-size:60px;color:${c.acc}}
.s.big .pr i{color:${c.acc};opacity:.7}
.s.big~.s:nth-child(even){padding-left:0;border-left:0}
.s.big~.s:nth-child(odd){padding-left:32px;border-left:1px solid ${c.line}}
.plans{display:grid;gap:16px}
.plans.n2{grid-template-columns:1fr 1fr}.plans.n3{grid-template-columns:1fr 1fr 1fr}.plans.n1{grid-template-columns:1fr}
.pl{background:${c.card};border-radius:6px;padding:28px 26px;display:flex;flex-direction:column;gap:10px}
.pl.hot{background:${c.acc};color:${c.onAcc}}
.pl.hot i,.pl.hot li{color:${c.onAcc};opacity:.8}
.pn{font-weight:500;font-size:26px;display:flex;flex-direction:column;gap:4px}
.pn em{font-style:normal;font-size:18px;opacity:.75}
.pp{font:700 44px/1.1 ${SANS}}
.pl ul{list-style:none;display:grid;gap:8px;margin-top:6px}
.pl li{font-size:20px;line-height:1.3;color:${c.soft}}
.two{display:grid;grid-template-columns:1fr 1.25fr;gap:56px}
.two>div:only-child{grid-column:1/-1}
.free{font:700 32px/1.2 ${SANS};color:${c.acc};margin-bottom:12px}
.ln{display:flex;justify-content:space-between;align-items:baseline;gap:18px;padding:14px 0;border-bottom:1px solid ${c.line};font-size:22px}
.ln .pr{font-weight:700;white-space:nowrap;text-align:right}
footer{margin-top:auto;padding-top:28px;border-top:2px solid ${c.ink};display:flex;justify-content:space-between;align-items:baseline;gap:24px;font-size:24px;color:${c.soft}}
footer b{color:${c.ink};font-size:32px;font-weight:700}
</style></head><body>${body}</body></html>`;
}

// ───────── PDF-прайс (A4, все услуги с описаниями) ─────────
export function pdfHtml(p, s = {}, fonts = fontCss()) {
  const c = palette({ ...p, theme: 'light' });
  const me = who(s);
  const table = (rows, desc = true) =>
    `<table>${rows.map((r) => `<tr><td><b>${esc(r.name)}</b>${desc && r.desc ? `<p>${esc(r.desc)}</p>` : ''}</td><td class="pr">${priceText(r)}</td></tr>`).join('')}</table>`;
  const body = `
<header>
  <div class="top"><span>${esc(me.name || 'Прайс-лист')}</span><span>${esc(me.contact)}</span></div>
  ${p.badge ? `<div class="badge">${esc(p.badge)}</div>` : ''}<h1>${esc(p.title || 'Прайс')}</h1>
  ${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ''}
</header>

${p.services.length ? `<h2>Сайты</h2>${table(p.services)}` : ''}

${p.plans.length ? `<h2>Обслуживание</h2><p class="note">Ежемесячная оплата, можно отказаться в любой момент, предупредив за 14 дней.</p><div class="plans n${p.plans.length}">${p.plans.map((r) => `<div class="pl ${r.hot ? 'hot' : ''}"><div class="pn">${esc(r.name)}${r.hot ? ' <em>чаще берут</em>' : ''}</div><div class="pp">${num(r.price)}&nbsp;₽<i>/мес</i></div><ul>${r.items.split('\n').filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>` : ''}

<h2>Правки</h2>
<p class="free">${editsLine(p)}${p.editsFree ? '. Правки присылаются одним списком, круг делаю за 1–2 дня.' : ''}</p>
${p.edits.length ? table(p.edits, false) : ''}

${p.extras.length ? `<h2>Дополнительные услуги</h2>${table(p.extras)}` : ''}

${p.terms ? `<h2>Условия</h2><p class="terms">${nl(p.terms)}</p>` : ''}

<footer><span>${esc(p.footer || 'Цены действительны на ' + new Date().toLocaleDateString('ru-RU'))}</span>${me.contact ? `<b>${esc(me.contact)}</b>` : ''}</footer>`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(p.title || 'Прайс')}</title><style>${fonts}
@page{size:A4;margin:16mm 16mm 14mm}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 10.5pt/1.45 ${SANS};color:${c.ink};font-variant-numeric:tabular-nums}
i{font-style:normal;color:${c.soft}}
.top{display:flex;justify-content:space-between;font-size:9.5pt;color:${c.soft};padding-bottom:8pt;border-bottom:1.5pt solid ${c.ink};margin-bottom:22pt}
h1{font:700 28pt/1.05 ${SANS};letter-spacing:-.02em}
.badge{display:inline-block;font-size:9pt;font-weight:500;background:${c.acc};color:${c.onAcc};padding:2pt 7pt;border-radius:3pt;margin-bottom:8pt}
.sub{margin-top:8pt;font-size:12pt;color:${c.soft};max-width:150mm}
h2{font:700 13pt/1.2 ${SANS};margin:22pt 0 8pt;page-break-after:avoid}
.note{color:${c.soft};font-size:9.5pt;margin:-4pt 0 8pt}
table{width:100%;border-collapse:collapse}
tr{page-break-inside:avoid}
td{padding:7pt 0;border-bottom:.75pt solid ${c.line};vertical-align:top}
td p{color:${c.soft};font-size:9.5pt;margin-top:2pt;max-width:125mm}
td b{font-weight:500}
td.pr{text-align:right;white-space:nowrap;font-weight:700;padding-left:14pt}
.plans{display:grid;gap:8pt;page-break-inside:avoid}
.plans.n2{grid-template-columns:1fr 1fr}.plans.n3{grid-template-columns:1fr 1fr 1fr}.plans.n4{grid-template-columns:1fr 1fr 1fr 1fr}
.pl{border:.75pt solid ${c.line};border-radius:4pt;padding:10pt 11pt}
.pl.hot{border:1.5pt solid ${c.ink}}
.pn{font-weight:500}.pn em{font-style:normal;font-size:8.5pt;background:${c.acc};color:${c.onAcc};padding:1pt 5pt;border-radius:3pt;margin-left:4pt}
.pp{font:700 16pt/1.2 ${SANS};margin:4pt 0 6pt}.pp i{font-size:10pt;font-weight:400}
.pl ul{list-style:none;display:grid;gap:3pt}.pl li{font-size:9pt;color:${c.soft};padding-left:9pt;position:relative}
.pl li::before{content:'';position:absolute;left:0;top:.6em;width:4pt;height:1pt;background:${c.soft}}
.free{font-weight:700;margin-bottom:4pt}
.terms{color:${c.ink}}
footer{margin-top:26pt;padding-top:8pt;border-top:1.5pt solid ${c.ink};display:flex;justify-content:space-between;font-size:9.5pt;color:${c.soft};page-break-inside:avoid}
footer b{color:${c.ink}}
@media screen{html{background:#e7e4dd}body{background:#fff;width:210mm;min-height:297mm;margin:24px auto;padding:16mm;box-shadow:0 2px 12px rgba(0,0,0,.08)}}
</style></head><body>${body}</body></html>`;
}
