// Листовки для рейда по улице (public/js/raid-rules.js) и маршрутный лист. Здесь текст и вёрстка,
// ссылки, снимки и PDF делает server.js. Цвет берём с демо самого заведения; чёрно-белая печатается без цветной краски.
// Код на листовке нельзя поправить после печати, поэтому демо с листовкой не снимается с Vercel до напечатанной даты (demo-expire.js).
import { esc, seller } from './docs.js';
import { presenceOf, sanitizeContacts } from './analyze.js';
import { resolveTheme } from './sitegen/themes.js';
import { siteKind } from './sitegen/defaults.js';
import { contrast } from './audit.js';
import { qrSvg } from './qr.js';
import { mapRoutes, walk } from '../public/js/raid-rules.js';

export const FLYER_DAYS = 30;
/** До конца какого дня демо точно открыто: эта дата печатается на листовке */
export const flyerUntil = (now = Date.now()) => { const d = new Date(now); d.setDate(d.getDate() + FLYER_DAYS); return d.setHours(23, 59, 59, 0); };

const dayRu = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const HEX = /^#[0-9a-f]{6}$/i;

export function flyerPlan(lead, { url, until }) {
  const cfg = lead.demo?.config || {};
  const p = resolveTheme(cfg.theme || {}, siteKind(lead)).pal;
  const hasSite = presenceOf(lead) === 'site_ok';
  // перечисляем только то, что в карточке действительно было
  const own = ['yandex', '2gis'].includes(lead.source) ? [lead.address && 'адрес', sanitizeContacts(lead.contacts).phones.length && 'телефон', lead.hours && 'часы работы'].filter(Boolean) : [];
  const from = own.length > 1 ? `${own.slice(0, -1).join(', ')} и ${own.at(-1)}` : '';
  return {
    name: String(cfg.name || lead.name || '').trim(),
    title: hasSite ? 'Вариант нового сайта для вас' : 'Ваш сайт уже собран',
    text: `${from ? `${from[0].toUpperCase()}${from.slice(1)} взяты из вашей карточки на картах. ` : ''}Посмотрите с телефона, это бесплатно. Понравится, доделаю под ваши фото и цены.`,
    url,
    link: url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    until: dayRu(until),
    band: HEX.test(p.bg) ? p.bg : '#ebe6dc',
    edge: HEX.test(p.ink) ? p.ink : '#151412',
    accent: [p.accent, p.bg, p.ink].find((x) => HEX.test(x) && contrast(x, '#ffffff') >= 4.5) || '#151412',
  };
}

const flyer = (f, shot, me) => `<article class="f${shot ? '' : ' bare'}" style="--band:${f.band};--edge:${f.edge};--acc:${f.accent}">
<div class="t"><p class="for">${esc(f.name)}</p><h1>${esc(f.title)}</h1><p class="x">${esc(f.text)}</p></div>
<div class="q">${qrSvg(f.url)}<div><b>Наведите камеру телефона</b><span class="u">${esc(f.link).replace(/([.-])/g, '$1<wbr>')}</span><span>Страница открыта до ${esc(f.until)}</span></div></div>
<footer>${me.name ? `<span>${esc(me.name)}, делаю сайты</span>` : '<span>Делаю сайты</span>'}${me.contact ? `<b>${esc(me.contact)}</b>` : ''}</footer>
${shot ? `<div class="p"><img src="${shot}" alt=""></div>` : ''}</article>`;

/** list: [{ plan, shot }] по порядку обхода; per: 2 (половина листа) или 4 (четверть) */
export function flyersHtml(list, settings = {}, { color = true, per = 2, fonts = '' } = {}) {
  const me = seller(settings);
  const sheets = [];
  for (let i = 0; i < list.length; i += per) sheets.push(list.slice(i, i + per));
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Листовки</title><style>${fonts}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font:400 10.5pt/1.4 'Golos Text','Segoe UI',sans-serif;color:#000;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.s{width:210mm;height:296.8mm;display:grid;break-after:page;overflow:hidden}
.s:last-child{break-after:auto}
.n2{grid-template-rows:repeat(2,148.4mm)}
.n4{grid-template:repeat(2,148.4mm)/repeat(2,105mm)}
.f{position:relative;overflow:hidden;display:grid;min-width:0}
.n2 .f:nth-child(1),.n4 .f:nth-child(-n+2){border-bottom:.25mm dashed #999}
.n4 .f:nth-child(odd){border-right:.25mm dashed #999}
.for{font-weight:500;overflow-wrap:anywhere}
h1{font-weight:700;line-height:1.08;letter-spacing:-.01em;text-wrap:balance}
.q{display:flex;align-items:center}
.q svg{flex:none;display:block}
.q b,.q span{display:block}
.q b{font-weight:700;line-height:1.2}
.u{font-weight:500;overflow-wrap:anywhere}
footer{display:flex;flex-wrap:wrap;gap:0 4mm;justify-content:space-between;align-items:baseline;border-top:.3mm solid #000}
footer b{font-weight:700}
.p{overflow:hidden}
.p img{display:block;width:100%;border:.5mm solid #000;border-radius:4mm}
.n2 .f{grid-template:1fr auto auto/1fr 72mm;padding:10mm 0 8mm 11mm;column-gap:9mm}
.n2 .bare{grid-template-columns:1fr;padding-right:11mm}
.n2 .for{font-size:14pt;line-height:1.25;margin-bottom:3mm}
.n2 h1{font-size:33pt;margin-bottom:5mm}
.n2 .x{font-size:12.5pt}
.n2 .q{gap:5mm;margin-bottom:6mm}
.n2 .q svg{width:45mm;margin:-3mm 0 -3mm -4mm}
.n2 .q b{font-size:14pt;margin-bottom:2mm}
.n2 .q span{font-size:9.5pt}
.n2 footer{padding-top:3mm}
.n2 .p{grid-area:1/2/4/3;margin:-10mm 0 -8mm;padding:0 8mm;display:grid;align-items:center}
.n4 .f{grid-template:auto auto 1fr/1fr;padding:8mm 8mm 7mm}
.n4 .for{font-size:11.5pt;line-height:1.25;margin-bottom:2mm}
.n4 h1{font-size:20pt;margin-bottom:2.5mm}
.n4 .x{font-size:8.5pt}
.n4 .q{gap:2mm;margin:2.5mm 0 3mm}
.n4 .q svg{width:38mm;margin:-1.5mm 0 -1.5mm -3.5mm}
.n4 .q b{font-size:11pt;margin-bottom:1.5mm}
.n4 .q span{font-size:8pt;line-height:1.35}
.n4 footer{order:4;position:relative;background:#fff;align-self:end;padding-top:2mm;font-size:8.5pt}
.n4 .f:not(.bare){grid-template-rows:auto auto minmax(0,1fr) auto}
.n4 .p{position:relative;margin:0 -8mm}
.n4 .p img{position:absolute;left:26mm;top:4mm;width:53mm;border-bottom:0;border-radius:4mm 4mm 0 0}
.n4 .f:not(.bare) footer{margin:0 -8mm;padding:2.5mm 8mm 7mm}
.n4 .f:not(.bare){padding-bottom:0}
${color
    ? '.for{color:var(--acc)}.p{background:var(--band)}.p img{border-color:var(--edge)}'
    : '.p img{filter:grayscale(1) brightness(1.12)}.n2 .p{border-left:.3mm solid #000}.n4 .p{border-top:.3mm solid #000}'}
</style></head><body>${sheets.map((s) => `<section class="s n${per}">${s.map((x) => flyer(x.plan, x.shot, me)).join('')}</section>`).join('')}</body></html>`;
}

/** Маршрутный лист для себя: порядок, адреса, место для пометок, коды с пешим маршрутом. printed: id тех, кому есть листовка */
export function routeHtml(leads, { title = 'Маршрут', fonts = '', printed = new Set() } = {}) {
  const w = walk(leads), maps = mapRoutes(leads);
  const phone = (l) => { const d = sanitizeContacts(l.contacts).phones[0] || ''; return /^7\d{10}$/.test(d) ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}` : d; };
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Маршрут</title><style>${fonts}
@page{size:A4;margin:13mm 14mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font:400 10pt/1.35 'Golos Text','Segoe UI',sans-serif;color:#000;background:#fff}
h1{font-size:20pt;line-height:1.15;font-weight:700}
.sub{margin:1.5mm 0 5mm}
.maps{display:flex;flex-wrap:wrap;gap:4mm 8mm;margin-bottom:5mm}
.maps div{display:flex;align-items:center;gap:2mm;width:56mm;break-inside:avoid}
.maps svg{width:30mm;flex:none}
table{width:100%;border-collapse:collapse}
td,th{text-align:left;vertical-align:top;padding:2.4mm 2mm 2.4mm 0;border-bottom:.25mm solid #999}
th{font-weight:500;font-size:8.5pt;border-color:#000}
tr{break-inside:avoid}
td b{font-weight:700;display:block}
.n{width:9mm;font-weight:700}.box{width:9mm}.box i{display:block;width:4.5mm;height:4.5mm;border:.35mm solid #000}
.tel{width:36mm;white-space:nowrap}.note{width:46mm}
</style></head><body><h1>${esc(title)}</h1>
<p class="sub">Заведений: ${leads.length}${maps.length ? `. Пешком около ${w.m >= 1000 ? `${(w.m / 1000).toFixed(1).replace('.', ',')} км` : `${w.m} м`}, ${w.min} мин без остановок` : ''}</p>
${maps.length ? `<div class="maps">${maps.map((m) => `<div>${qrSvg(m.url, { ec: 'L' })}<span>Маршрут в Яндекс Картах${maps.length > 1 ? `, точки ${m.from}–${m.to}` : ''}</span></div>`).join('')}</div>` : ''}
<table><thead><tr><th></th><th></th><th>Заведение</th><th>Телефон</th><th>Пометки</th></tr></thead><tbody>
${leads.map((l, i) => `<tr><td class="n">${i + 1}</td><td class="box"><i></i></td><td><b>${esc(l.name)}</b>${esc(l.address || 'адреса нет')}${printed.has(l.id) ? '' : '<br>без листовки'}</td><td class="tel">${esc(phone(l))}</td><td class="note"></td></tr>`).join('')}
</tbody></table></body></html>`;
}
