// Общие куски отображения лида: карточка, мини-карточка, строка таблицы, каналы связи.
import { esc, link, icon, plural, hostOf, fmtPhone } from './util.js';
import { state, PRES_LABEL, CHANNELS, hasMessenger } from './state.js';

const POT_TIP = 'Потенциал из 100: насколько заведению нужен сайт (нет сайта или он плохой), насколько бизнес живой (рейтинг и отзывы) и можно ли написать в мессенджер. Сети из 3+ филиалов получают минус.';

export const meter = (p, { tip = true } = {}) => {
  const n = Math.round(p / 10);
  return `<div class="meter ${p >= 70 ? 'hi' : ''}" ${tip ? `data-tip="${esc(POT_TIP)}"` : ''} aria-label="Потенциал ${p} из 100"><b>${p}</b><div class="ticks">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div></div>`;
};

const rubric = (l) => (l.rubrics || [])[0] || state.kinds[l.kind] || '';
const fmtRating = (r) => String(r).replace('.', ',');

// Сайт: нет / плохой (причины) / нормальный / не открывается
export function siteBadge(l, { reasons = 2 } = {}) {
  const p = l.presence;
  const cls = { nothing: 'none', phone: 'none', socials: 'none', site_dead: 'dead', site_bad: 'bad', site_ok: 'ok', site_unchecked: 'unk', unknown: 'unk' }[p] || 'unk';
  let text = PRES_LABEL[p] || p;
  let extra = '';
  if (p === 'unknown') text = 'Сайт: неизвестно';
  if (p === 'site_bad' && l.site?.issues?.length && reasons) extra = l.site.issues.slice(0, reasons).map((i) => i.t).join(', ');
  if ((p === 'site_dead' || p === 'site_unchecked') && l.site?.issues?.length && reasons) extra = l.site.issues[0].t;
  const made = l.contacts?.website && l.site?.made ? `<em class="bk" data-tip="Сайт собран на ${esc(l.site.made)}. Часто это готовый шаблон: можно предложить свой дизайн">на ${esc(l.site.made)}</em>` : '';
  const bk = l.booking ? `<em class="bk" data-tip="${esc(l.booking.via && l.booking.via !== 'yandex' && l.booking.via !== 'other' ? 'Онлайн-запись через ' + l.booking.via : 'Онлайн-запись на картах')}">запись онлайн</em>` : '';
  const ch = l.chain || (l.branchCount || 1) >= 3 ? `<em class="bk" data-tip="${esc((l.branchCount || 1) >= 3 ? 'Сеть: ' + ((l.branchCount || 0) > 3 ? l.branchCount + ' филиалов' : 'несколько филиалов') : 'Сеть')}">сеть</em>` : '';
  return `<div class="site ${cls}"><i class="dot"></i><span>${esc(text)}</span>${made}${bk}${ch}${extra ? `<small>${esc(extra)}</small>` : ''}</div>`;
}

// Сборщик в Vercel: открыли демо, оставили заявку, нажали «позвонить»
export function pulseTags(l) {
  const d = l.demo || {};
  const inq = (l.inquiries || []).length;
  const acts = Object.values(d.acts || {}).reduce((a, b) => a + b, 0);
  if (!d.opens && !inq && !acts) return '';
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 60 ? `${Math.max(1, m)} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  };
  const out = [];
  if (inq) out.push(`<em class="ev lead ${l.seenInquiry === false ? 'new' : ''}" data-tip="Заявок с сайта: ${inq}">${icon('bell', 12)}заявка${inq > 1 ? ' ×' + inq : ''}</em>`);
  if (d.opens) out.push(`<em class="ev open ${l.seenOpen === false ? 'new' : ''}" data-tip="${esc(`Открывали ${d.opens} раз, последний ${ago(d.lastOpenAt)}${d.openCity ? ', ' + d.openCity : ''}`)}">${icon('eye', 12)}открыл демо${d.opens > 1 ? ' ×' + d.opens : ''}</em>`);
  if (acts) out.push(`<em class="ev" data-tip="Нажимали «позвонить» или мессенджер на демо">${icon('phone', 12)}${acts}</em>`);
  return `<div class="evs">${out.join('')}</div>`;
}

// Ссылка для канала связи
export function channelHref(k, c) {
  const v = k === 'phones' ? c.phones?.[0] : c[k];
  if (!v) return '';
  const url = (x, base) => (/^https?:\/\//i.test(x) ? x : /\./.test(x) ? 'https://' + x.replace(/^\/+/, '') : base + x.replace(/^@/, ''));
  switch (k) {
    case 'telegram': return 'https://t.me/' + String(v).replace(/^@/, '').replace(/^.*t\.me\//, '');
    case 'whatsapp': return 'https://wa.me/' + String(v).replace(/\D/g, '');
    case 'max': return url(v, 'https://max.ru/');
    case 'vk': return url(v, 'https://vk.com/');
    case 'instagram': return url(v, 'https://instagram.com/');
    case 'email': return 'mailto:' + v;
    case 'website': return url(v, 'http://');
  }
  return '';
}
export function channelValue(k, c) {
  if (k === 'phones') return (c.phones || []).map(fmtPhone).join(', ');
  if (k === 'telegram') return '@' + String(c.telegram).replace(/^@/, '');
  if (k === 'whatsapp') return fmtPhone(c.whatsapp);
  if (['vk', 'max', 'instagram', 'website'].includes(k)) {
    const h = hostOf(c[k]);
    let rest = '';
    try {
      rest = new URL(/^https?:/i.test(c[k]) ? c[k] : 'http://' + c[k]).pathname.replace(/\/$/, '');
    } catch {}
    return k === 'website' ? h : h + rest;
  }
  return c[k] || '';
}
const hasCh = (k, c) => (k === 'phones' ? !!c.phones?.length : !!c[k]);
// Когда демо готово, кнопка мессенджера открывает чат с готовым сообщением и ссылкой на демо (/api/leads/:id/go/...)
const GO = { whatsapp: 'wa', telegram: 'tg', max: 'max', vk: 'vk' };
const canSend = (l, k) => !!GO[k] && !l.blocked && !!(l.demo?.slug || l.demo?.publishedUrl);
const chHref = (l, k, c) => (canSend(l, k) ? `/api/leads/${l.id}/go/${GO[k]}` : channelHref(k, c));
const chAttrs = (l, k) => (canSend(l, k) ? `data-send="${l.id}" data-ch="${GO[k]}"` : '');
const chTitle = (l, k, n, c) => (canSend(l, k) ? `${n}: открыть чат с готовым сообщением и ссылкой на демо` : `${n}: ${channelValue(k, c)}`);

export function phoneButtons(c, mode = 'card') {
  return (c.phones || []).map(raw => {
    const full = '+' + String(raw).replace(/\D/g, '');
    const label = 'Скопировать номер ' + full;
    const cls = mode === 'table' ? 'on phone' : mode === 'detail' ? 'v' : 'chn phone';
    return `<button type="button" class="${cls} phone-copy" data-stop data-copy-phone="${full}" title="${label}" aria-label="${label}">${mode === 'detail' ? '' : icon('phone', 14)}${mode === 'table' ? '' : esc(fmtPhone(raw))}</button>`;
  }).join('');
}

// Карточка: найденные каналы кнопками, ненайденные одной строкой
export function channels(l, { compact = false } = {}) {
  const c = l.contacts || {};
  const busy = state.enriching.has(l.id);
  const present = CHANNELS.filter(([k]) => hasCh(k, c) && k !== 'website');
  const missing = CHANNELS.filter(([k]) => !hasCh(k, c) && ['telegram', 'whatsapp', 'max', 'vk'].includes(k));
  const btn = ([k, n, ic]) => k === 'phones' ? phoneButtons(c) :
    `<a class="chn ${ic}${canSend(l, k) ? ' sendable' : ''}" href="${esc(chHref(l, k, c))}" ${k === 'email' ? '' : 'target="_blank" rel="noopener"'} ${chAttrs(l, k)} data-stop title="${esc(chTitle(l, k, n, c))}">${icon(ic, 14)}<span>${n}</span></a>`;
  let out = present.length ? `<div class="chns">${present.map(btn).join('')}</div>` : '';
  const canFind = !l.enrichedAt && (l.contactsKnown === false || !hasMessenger(l));
  if (!present.length) out += `<div class="miss">${l.contactsKnown === false ? 'Источник не отдал контакты' : 'Контактов в карточке нет'}</div>`;
  else if (missing.length && !compact) out += `<div class="miss">Не найдено: ${missing.map(([, n]) => n).join(', ')}</div>`;
  if (canFind && !compact)
    out += `<button class="btn sm ghost find" data-act="enrich" data-id="${l.id}" data-stop ${busy ? 'disabled' : ''}>${icon(busy ? 'refresh' : 'search', 14)}${busy ? 'Ищу контакты…' : 'Найти контакты'}</button>`;
  return `<div class="contacts">${out}</div>`;
}

// Таблица: все каналы иконками, найденные ссылками, ненайденные приглушены
export function channelIcons(l) {
  const c = l.contacts || {};
  return `<div class="chi">${CHANNELS.map(([k, n, ic]) =>
    hasCh(k, c)
      ? k === 'phones' ? phoneButtons(c, 'table') : `<a class="on ${ic}${canSend(l, k) ? ' sendable' : ''}" href="${esc(chHref(l, k, c))}" ${k === 'email' ? '' : 'target="_blank" rel="noopener"'} ${chAttrs(l, k)} data-stop title="${esc(chTitle(l, k, n, c))}">${icon(ic, 14)}</a>`
      : `<span title="${esc(n)}: не найден">${icon(ic, 14)}</span>`,
  ).join('')}</div>`;
}

const statusName = (id) => state.statuses.find((s) => s.id === id)?.name || id;
export const stBadge = (l) => `<span class="st ${l.status}"><i></i>${statusName(l.status)}</span>`;

const ratingHtml = (l) =>
  l.rating ? `<span class="r">${icon('star', 12)}<span class="mono">${fmtRating(l.rating)}</span></span><span class="mono">${l.reviews} ${plural(l.reviews, 'отзыв', 'отзыва', 'отзывов')}</span>` : '<span>без рейтинга</span>';

const pick = (l) => `<button class="pick" role="checkbox" aria-checked="false" aria-label="Выбрать «${esc(l.name)}»" title="Отметить. С Shift отмечается диапазон" data-act="pick" data-id="${l.id}" data-stop></button>`;

const mapLinks = (l) =>
  `${link(l.links?.yandex) ? `<a class="maplink" href="${link(l.links.yandex)}" target="_blank" rel="noopener" data-stop title="${/[?&]text=/.test(l.links.yandex) ? 'Найти в Яндекс Картах' : 'Открыть в Яндекс Картах'}">Яндекс</a>` : ''}${link(l.links?.dgis) ? `<a class="maplink" href="${link(l.links.dgis)}" target="_blank" rel="noopener" data-stop title="Открыть в 2ГИС">2ГИС</a>` : ''}`;

// закреп: кнопка на карточке, закреплённые стоят сверху списка
export const pinBtn = (l, s = 14) =>
  `<button class="pinb${l.pinned ? ' on' : ''}" data-act="pin" data-id="${l.id}" data-stop aria-pressed="${l.pinned ? 'true' : 'false'}" title="${l.pinned ? 'Открепить' : 'Закрепить сверху списка'}">${icon('tack', s)}</button>`;

export function leadCard(l, { i = 0, enter = false } = {}) {
  const hasDemo = !!l.demo?.slug;
  const info = [l.address, l.hours].filter(Boolean);
  return `<article class="lead ${enter ? 'enter' : ''}${l.pinned ? ' pinned' : ''}" data-act="open" data-id="${l.id}" style="--i:${i}">
<div class="lead-top">${pick(l)}<div class="lead-h"><button type="button" class="lead-name lead-open" data-act="open-detail" data-id="${esc(l.id)}" aria-label="Открыть карточку: ${esc(l.name)}">${esc(l.name)}</button><div class="lead-meta"><span>${esc(rubric(l))}</span>${ratingHtml(l)}</div></div>${pinBtn(l)}${meter(l.potential)}</div>
${info.length ? `<div class="lead-info">${l.address ? `<span>${icon('pin', 14)}${esc(l.address)}</span>` : ''}${l.hours ? `<span>${icon('clock', 14)}${esc(l.hours)}</span>` : ''}</div>` : ''}
${siteBadge(l)}${pulseTags(l)}${channels(l)}
<div class="lead-foot"><div class="links">${mapLinks(l)}</div>
${l.status !== 'new' ? stBadge(l) : `<button class="btn sm" data-act="work" data-id="${l.id}" data-stop>В работу</button>`}
<button class="btn sm ${hasDemo ? '' : 'pri'}" data-act="demo" data-id="${l.id}" data-stop>${icon('play', 12)}${hasDemo ? 'Демо' : 'Сделать демо'}</button>
</div></article>`;
}

export function miniCard(l, { i = 0, enter = false } = {}) {
  const c = l.contacts || {};
  const ch = CHANNELS.filter(([k]) => ['telegram', 'whatsapp', 'max', 'vk'].includes(k) && c[k]);
  return `<article class="mini ${enter ? 'enter' : ''}${l.pinned ? ' pinned' : ''}" draggable="true" tabindex="0" aria-label="Карточка: ${esc(l.name)}. Enter: открыть" data-act="open" data-id="${l.id}" style="--i:${i}">
<div class="lead-top"><div class="lead-name">${esc(l.name)}</div>${pinBtn(l, 13)}${meter(l.potential, { tip: false })}</div>
<div class="lead-meta"><span>${esc(rubric(l))}</span>${l.rating ? `<span class="r">${icon('star', 12)}<span class="mono">${fmtRating(l.rating)}</span></span>` : ''}</div>
${siteBadge(l, { reasons: 0 })}${pulseTags(l)}
<div class="mini-ch">${phoneButtons(c, 'table')}${ch.length ? ch.map(([, n, ic]) => `<span title="${n}">${icon(ic, 14)}</span>`).join('') : c.phones?.length ? '' : '<span class="muted">нет мессенджеров</span>'}</div></article>`;
}

export function leadRow(l, { i = 0, enter = false } = {}) {
  return `<tr class="${enter ? 'enter' : ''}${l.pinned ? ' pinned' : ''}" data-act="open" data-id="${l.id}" style="--i:${i}">
<td class="c-pick">${pick(l)}</td>
<td>${meter(l.potential)}</td>
<td><button type="button" class="nm lead-open" data-act="open-detail" data-id="${esc(l.id)}" aria-label="Открыть карточку: ${esc(l.name)}">${esc(l.name)}</button><div class="muted sub">${esc([l.city, l.address].filter(Boolean).join(', '))}</div></td>
<td class="sec c-rub">${esc(rubric(l))}</td>
<td class="num">${l.rating ? `${fmtRating(l.rating)}<div class="muted sub">${l.reviews} ${plural(l.reviews, 'отзыв', 'отзыва', 'отзывов')}</div>` : '–'}</td>
<td>${siteBadge(l, { reasons: 0 })}</td><td>${channelIcons(l)}</td><td>${stBadge(l)}</td>
<td class="c-act">${pinBtn(l)}<button class="btn sm ${l.demo?.slug ? '' : 'pri'}" data-act="demo" data-id="${l.id}" data-stop>${icon('play', 12)}Демо</button></td></tr>`;
}

export const leadSig = (l) => `${l.updatedAt}|${l.pinned || 0}|${l.status}|${l.site?.checkedAt || ''}|${l.potential}|${state.enriching.has(l.id) ? 1 : 0}`;
