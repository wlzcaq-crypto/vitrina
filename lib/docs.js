// Документы для клиента: аудит сайта, счёт, договор, картинка демо на телефоне.
// Каждый документ это обычная HTML-страница для печати; в PDF её переводит браузер (lib/printer.js).
// Без внешних шрифтов и картинок: всё, что нужно, лежит внутри страницы.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rub = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/ /g, ' ')} ₽`;
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const dateRu = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} г.`;
};
const short = (t = Date.now()) => new Date(t).toLocaleDateString('ru-RU');

// ───────── сумма прописью ─────────
const ONES_M = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
const plural = (n, a, b, c) => {
  const m = n % 100, d = n % 10;
  return m > 10 && m < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c;
};
function triad(n, fem) {
  const out = [HUNDREDS[Math.floor(n / 100)]];
  const t = n % 100;
  if (t >= 10 && t < 20) out.push(TEENS[t - 10]);
  else out.push(TENS[Math.floor(t / 10)], (fem ? ONES_F : ONES_M)[t % 10]);
  return out.filter(Boolean).join(' ');
}
export function rublesInWords(sum) {
  let n = Math.floor(Math.abs(Number(sum) || 0));
  if (!n) return 'Ноль рублей 00 копеек';
  const parts = [];
  const units = [
    [1e9, false, 'миллиард', 'миллиарда', 'миллиардов'],
    [1e6, false, 'миллион', 'миллиона', 'миллионов'],
    [1e3, true, 'тысяча', 'тысячи', 'тысяч'],
  ];
  for (const [u, fem, a, b, c] of units) {
    const k = Math.floor(n / u);
    if (k) parts.push(`${triad(k, fem)} ${plural(k, a, b, c)}`);
    n %= u;
  }
  if (n) parts.push(triad(n, false));
  const total = Math.floor(Math.abs(Number(sum) || 0));
  const text = `${parts.join(' ')} ${plural(total, 'рубль', 'рубля', 'рублей')} 00 копеек`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ───────── общий вид ─────────
const BASE_CSS = `
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 11pt/1.5 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; color: #1b1b1d; }
h1 { font-size: 20pt; line-height: 1.2; font-weight: 600; margin: 0 0 6pt; }
h2 { font-size: 13pt; font-weight: 600; margin: 18pt 0 6pt; }
p { margin: 0 0 6pt; }
.muted { color: #6b6b70; }
.small { font-size: 9pt; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 6pt 8pt; border-bottom: 1px solid #e4e4e7; vertical-align: top; }
th { font-weight: 600; font-size: 9.5pt; color: #55555b; border-bottom: 1.5px solid #1b1b1d; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.screen-note { display: none; }
@media screen {
  body { background: #ececee; padding: 24px; }
  .sheet { background: #fff; max-width: 820px; margin: 0 auto; padding: 48px 56px; box-shadow: 0 8px 32px rgba(0,0,0,.12); border-radius: 4px; }
  .screen-note { display: block; max-width: 820px; margin: 0 auto 12px; font-size: 13px; color: #55555b; }
}
`;
const page = (title, body, css = '') =>
  `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${BASE_CSS}${css}</style></head><body><div class="screen-note">Чтобы сохранить в PDF или распечатать: Ctrl+P.</div><div class="sheet">${body}</div></body></html>`;

const seller = (s) => ({
  name: s.bizName || s.senderName || '________________________',
  inn: s.bizInn || '____________',
  status: s.bizStatus || 'Самозанятый',
  bank: s.bizBank || '',
  city: s.bizCity || '',
  contact: s.senderContact || '',
});

// ───────── аудит сайта ─────────
// Что не так с сайтом, понятным языком для владельца, со скриншотами и демо как альтернативой.
const WHY = [
  [/https|защищ/i, 'Браузер помечает сайт как небезопасный. Часть посетителей закрывает страницу, не дочитав.'],
  [/мобил|телефон|viewport/i, 'Больше 70% людей ищут услуги с телефона. На маленьком экране такой сайт приходится растягивать пальцами.'],
  [/медлен|долго|скорост|секунд/i, 'Каждая лишняя секунда загрузки теряет заметную часть посетителей, особенно с мобильного интернета.'],
  [/не найден|не открыва|соединен|сертификат/i, 'Клиент, который нашёл вас в картах и нажал на ссылку, видит ошибку и идёт к конкурентам.'],
  [/устар|год|©|copyright/i, 'Старая дата в подвале создаёт ощущение, что компания закрылась или сайт заброшен.'],
  [/запис|форм|кнопк|телефон не/i, 'Если записаться нельзя в пару касаний, человек откладывает решение и чаще не возвращается.'],
  [/цен|прайс/i, 'Без цен человек не понимает, подходит ли ему, и уходит туда, где цены видны сразу.'],
  [/заголов|title|описан|seo/i, 'Поисковики хуже показывают страницу без нормального заголовка и описания.'],
];
const whyOf = (t) => (WHY.find(([re]) => re.test(t)) || [null, ''])[1];

export function auditHtml(lead, site, shots = {}, s = {}) {
  const me = seller(s);
  const issues = (site?.issues || []).filter((i) => i.t);
  const score = Math.max(0, Math.min(100, 100 - (Number(site?.score) || 0)));
  const shot = (src, cls, cap) => (src ? `<figure class="${cls}"><img src="${src}" alt=""><figcaption>${esc(cap)}</figcaption></figure>` : '');
  const body = `
<header class="top"><div><div class="muted small">Аудит сайта · ${esc(dateRu())}</div><h1>Что мешает сайту «${esc(lead.name)}» приводить клиентов</h1>
<p class="muted">${esc(site?.url || lead.contacts?.website || '')}</p></div>
<div class="score"><b>${score}</b><span>из 100</span></div></header>

${shots.desktop || shots.mobile ? `<div class="shots">${shot(shots.desktop, 'desk', 'Так сайт выглядит на компьютере')}${shot(shots.mobile, 'mob', 'Так на телефоне')}</div>` : ''}

<h2>Что нашли</h2>
${issues.length ? `<ol class="issues">${issues.map((i) => `<li><b>${esc(i.t)}</b>${i.why || whyOf(i.t) ? `<p class="muted">${esc(i.why || whyOf(i.t))}</p>` : ''}</li>`).join('')}</ol>` : '<p>Серьёзных технических проблем автоматическая проверка не нашла. Ниже, что можно улучшить, чтобы заявок было больше.</p>'}
${site?.timeMs ? `<p class="small muted">Время ответа сервера при проверке: ${(site.timeMs / 1000).toFixed(1).replace('.', ',')} с. HTTPS: ${site.https ? 'есть' : 'нет'}.</p>` : ''}

<h2>Что предлагаем</h2>
<p>Новый одностраничный сайт под ваш бизнес: быстрый, удобный с телефона, с ценами, фото и записью в мессенджер в одно касание.${lead.rating ? ` На картах у вас ${String(lead.rating).replace('.', ',')} и ${lead.reviews} отзывов, сайт будет это показывать.` : ''}</p>
${shots.demo ? `<div class="demo">${shot(shots.demo, 'mob', 'Черновик нового сайта, уже собран для вас')}<div><p>Черновик уже готов, его можно открыть с телефона${lead.demo?.publishedUrl ? `:<br><b>${esc(lead.demo.publishedUrl)}</b>` : '.'}</p>${s.priceFrom ? `<p class="muted">Стоимость от ${rub(s.priceFrom)}, срок ${s.devDays || 7} дней.${s.priceSupport ? ` Поддержка ${rub(s.priceSupport)} в месяц.` : ''}</p>` : ''}</div></div>` : s.priceFrom ? `<p class="muted">Стоимость от ${rub(s.priceFrom)}, срок ${s.devDays || 7} дней.</p>` : ''}

<footer><b>${esc(me.name)}</b>${me.contact ? ` · ${esc(me.contact)}` : ''}</footer>`;
  return page(
    `Аудит сайта ${lead.name}`,
    body,
    `
.top { display: flex; gap: 24pt; align-items: flex-start; justify-content: space-between; border-bottom: 1px solid #e4e4e7; padding-bottom: 12pt; }
.score { flex: none; width: 76pt; height: 76pt; border-radius: 50%; border: 5pt solid ${score >= 70 ? '#2f9e66' : score >= 40 ? '#e8a33d' : '#d9454a'}; display: grid; place-content: center; text-align: center; }
.score b { font-size: 22pt; line-height: 1; } .score span { font-size: 8pt; color: #6b6b70; }
.shots { display: flex; gap: 12pt; align-items: flex-start; margin-top: 14pt; }
figure { margin: 0; } figure img { display: block; width: 100%; border: 1px solid #d4d4d8; border-radius: 6pt; }
figcaption { font-size: 8.5pt; color: #6b6b70; margin-top: 4pt; }
.desk { flex: 1; } .mob { width: 120pt; flex: none; } .mob img { border-radius: 12pt; }
.issues { padding-left: 16pt; margin: 0; } .issues li { margin-bottom: 8pt; } .issues p { margin: 2pt 0 0; font-size: 10pt; }
.demo { display: flex; gap: 16pt; align-items: center; margin-top: 8pt; page-break-inside: avoid; }
footer { margin-top: 24pt; padding-top: 10pt; border-top: 1px solid #e4e4e7; font-size: 10pt; }
`,
  );
}

// ───────── счёт ─────────
export function invoiceHtml(lead, inv, s = {}) {
  const me = seller(s);
  const rows = inv.items || [{ name: inv.title || 'Разработка сайта', qty: 1, price: inv.amount }];
  const total = rows.reduce((a, r) => a + (Number(r.price) || 0) * (Number(r.qty) || 1), 0);
  const body = `
<h1>Счёт № ${esc(inv.no)} от ${esc(dateRu(inv.at))}</h1>
<table class="parties"><tr><td class="k">Исполнитель</td><td><b>${esc(me.name)}</b><br>${esc(me.status)}, ИНН ${esc(me.inn)}${me.city ? `<br>${esc(me.city)}` : ''}${me.contact ? `<br>${esc(me.contact)}` : ''}</td></tr>
<tr><td class="k">Заказчик</td><td><b>${esc(inv.client || lead.name)}</b>${lead.address ? `<br>${esc([lead.city, lead.address].filter(Boolean).join(', '))}` : ''}</td></tr></table>
<table class="items"><thead><tr><th>№</th><th>Услуга</th><th class="num">Кол-во</th><th class="num">Цена</th><th class="num">Сумма</th></tr></thead>
<tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td class="num">${Number(r.qty) || 1}</td><td class="num">${rub(r.price)}</td><td class="num">${rub((Number(r.price) || 0) * (Number(r.qty) || 1))}</td></tr>`).join('')}</tbody>
<tfoot><tr><td colspan="4" class="num"><b>Итого к оплате</b></td><td class="num"><b>${rub(total)}</b></td></tr></tfoot></table>
<p><b>${esc(rublesInWords(total))}.</b> ${me.status === 'Самозанятый' ? 'НДС не облагается (налог на профессиональный доход).' : 'Без НДС.'}</p>
${me.bank ? `<h2>Реквизиты для оплаты</h2><p class="pre">${esc(me.bank)}</p>` : '<p class="muted">Реквизиты для оплаты сообщит исполнитель.</p>'}
${inv.note ? `<p class="muted">${esc(inv.note)}</p>` : ''}
<div class="sign"><span>Исполнитель</span><i></i><span>${esc(me.name)}</span></div>`;
  return page(
    `Счёт ${inv.no}`,
    body,
    `
.parties td { border: 0; padding: 3pt 0; } .parties .k { width: 110pt; color: #6b6b70; }
.items { margin: 16pt 0 10pt; } tfoot td { border-bottom: 0; padding-top: 10pt; }
.pre { white-space: pre-line; }
.sign { display: flex; gap: 12pt; align-items: flex-end; margin-top: 40pt; } .sign i { flex: 0 0 140pt; border-bottom: 1px solid #1b1b1d; height: 18pt; }
`,
  );
}

// ───────── договор ─────────
export function contractHtml(lead, deal, s = {}) {
  const me = seller(s);
  const price = Number(deal.price) || Number(s.priceFrom) || 0;
  const pct = Math.max(0, Math.min(100, Number(deal.prepay ?? s.prepayPercent ?? 50)));
  const prepay = Math.round((price * pct) / 100);
  const days = Number(deal.days || s.devDays) || 7;
  const support = Number(deal.support) || 0;
  const no = deal.contractNo || '___';
  const n = (i) => `<b>${i}.</b>`;
  const body = `
<h1 class="c">Договор № ${esc(no)}<br><span>на создание сайта</span></h1>
<div class="row"><span>${esc(me.city || 'г. ____________')}</span><span>${esc(dateRu(deal.contractAt || Date.now()))}</span></div>
<p>${esc(me.name)} (${esc(me.status.toLowerCase())}, ИНН ${esc(me.inn)}), далее «Исполнитель», и ${esc(lead.name)}${lead.address ? ` (${esc([lead.city, lead.address].filter(Boolean).join(', '))})` : ''} в лице ____________________________, далее «Заказчик», заключили договор о следующем.</p>

<h2>1. Предмет договора</h2>
<p>${n('1.1')} Исполнитель создаёт для Заказчика одностраничный сайт (далее «Сайт»): с описанием услуг, ценами, фото, контактами и кнопками связи, адаптированный под телефоны, и размещает его в интернете.</p>
<p>${n('1.2')} Тексты, цены и фото Заказчик передаёт сам или согласует предложенные Исполнителем. Черновик сайта Заказчик уже видел${lead.demo?.publishedUrl ? ` по адресу ${esc(lead.demo.publishedUrl)}` : ''}.</p>

<h2>2. Стоимость и оплата</h2>
<p>${n('2.1')} Стоимость работ: ${rub(price)} (${esc(rublesInWords(price).replace(/ 00 копеек$/, ''))}). ${me.status === 'Самозанятый' ? 'НДС не облагается.' : ''}</p>
<p>${n('2.2')} ${pct > 0 && pct < 100 ? `Предоплата ${pct}%, ${rub(prepay)}, в течение 3 дней после подписания договора. Остаток, ${rub(price - prepay)}, в течение 3 дней после сдачи работ.` : pct >= 100 ? 'Оплата 100% в течение 3 дней после подписания договора.' : 'Оплата в течение 3 дней после сдачи работ.'}</p>
<p>${n('2.3')} Оплата переводом по реквизитам Исполнителя. ${me.status === 'Самозанятый' ? 'На каждую оплату Исполнитель выдаёт чек из приложения «Мой налог».' : ''}</p>

<h2>3. Сроки и сдача работ</h2>
<p>${n('3.1')} Исполнитель сдаёт Сайт в течение ${days} рабочих дней после получения предоплаты и материалов от Заказчика.</p>
<p>${n('3.2')} Заказчик в течение 3 рабочих дней проверяет Сайт и присылает правки одним списком. В стоимость входят два круга правок.</p>
<p>${n('3.3')} Если в этот срок правки не пришли, работы считаются принятыми.</p>

${
  support
    ? `<h2>4. Поддержка</h2>
<p>${n('4.1')} После сдачи Исполнитель поддерживает Сайт: держит его в рабочем состоянии, продлевает размещение, вносит небольшие правки (цены, фото, часы работы) до 2 раз в месяц.</p>
<p>${n('4.2')} Стоимость поддержки ${rub(support)} в месяц, оплата до 5 числа за текущий месяц. Заказчик может отказаться от поддержки, предупредив за 14 дней.</p>`
    : `<h2>4. Поддержка</h2><p>${n('4.1')} Поддержка после сдачи в договор не входит и оформляется отдельно по желанию Заказчика.</p>`
}

<h2>5. Прочее</h2>
<p>${n('5.1')} Права на тексты и дизайн Сайта переходят Заказчику после полной оплаты.</p>
<p>${n('5.2')} Стороны решают споры переговорами. Переписка в мессенджерах и по почте имеет силу письменной.</p>
<p>${n('5.3')} Договор действует до полного исполнения обязательств.</p>

<h2>6. Стороны</h2>
<table class="sides"><tr><td><b>Исполнитель</b><br>${esc(me.name)}<br>${esc(me.status)}, ИНН ${esc(me.inn)}${me.bank ? `<br><span class="pre">${esc(me.bank)}</span>` : ''}${me.contact ? `<br>${esc(me.contact)}` : ''}<div class="sig">_____________ /</div></td>
<td><b>Заказчик</b><br>${esc(lead.name)}<br>ИНН ____________<br>${esc([lead.city, lead.address].filter(Boolean).join(', '))}<div class="sig">_____________ /</div></td></tr></table>`;
  return page(
    `Договор ${no}`,
    body,
    `
h1.c { text-align: center; } h1.c span { font-size: 12pt; font-weight: 400; }
.row { display: flex; justify-content: space-between; margin: 10pt 0 14pt; }
h2 { font-size: 11.5pt; margin-top: 14pt; } p { text-align: justify; }
.sides td { width: 50%; border: 0; padding: 0 12pt 0 0; font-size: 10pt; } .pre { white-space: pre-line; }
.sig { margin-top: 28pt; }
`,
  );
}

// ───────── демо на телефоне ─────────
// Страница-макет: телефон с живым демо внутри. Её снимок отправляют в мессенджер вместе со ссылкой.
export function phoneCardHtml(demoUrl, name) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(name)}</title><style>
html,body{margin:0;height:100%}
body{display:grid;place-items:center;background:#f1eee9;font-family:'Segoe UI',Arial,sans-serif}
.phone{width:414px;height:868px;border-radius:64px;background:#111113;padding:12px;box-shadow:0 2px 0 #2a2a2d inset,0 40px 80px rgba(40,30,20,.28),0 12px 24px rgba(40,30,20,.18);position:relative}
.screen{width:390px;height:844px;border-radius:52px;overflow:hidden;background:#fff;position:relative}
.screen iframe{width:390px;height:844px;border:0;display:block}
.notch{position:absolute;top:22px;left:50%;transform:translateX(-50%);width:120px;height:34px;border-radius:20px;background:#111113;z-index:2}
</style></head><body><div class="phone"><div class="screen"><iframe src="${esc(demoUrl)}" scrolling="no"></iframe></div></div></body></html>`;
}
