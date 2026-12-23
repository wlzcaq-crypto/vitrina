// «Кто решает»: имя владельца и обращение по имени. Только из открытых данных: ИП в подвале собственного сайта заведения
// или то, что вписал человек. Имя не угадываем: нет отчества рядом, значит, не ясно, где имя, и обращения по имени не будет.
// Файл общий: его читают и страница, и сервер, и бот на Vercel.

const PATR = /^[А-ЯЁ][а-яё]+(?:ович|евич|ич|овна|евна|ична|инична)$/;
const TURK = /^(?:оглы|кызы|угли|улы)$/i;
const cap = (w) => (w === w.toUpperCase() || w === w.toLowerCase() ? w.toLowerCase().replace(/(^|-)([а-яё])/g, (m, a, b) => a + b.toUpperCase()) : w);
const NAME = '[А-ЯЁ][А-ЯЁа-яё]+(?:-[А-ЯЁ][А-ЯЁа-яё]+)?';
const IP = new RegExp(`(?:(?<![А-ЯЁа-яё])ИП|[Ии]ндивидуальный предприниматель|ИНДИВИДУАЛЬНЫЙ ПРЕДПРИНИМАТЕЛЬ)[\\s:«"]+(${NAME})\\s+(${NAME})\\s+(${NAME})`, 'g');
// подпись студии, которая делала сайт, а не хозяина
const MAKER = /разработ|создани|создан|продвижени|дизайн|студи|сделано|поддержк|техническ/i;

/** Владелец из текста сайта: { full, first } или null. Разные ИП на одной странице: непонятно, чей сайт, не берём. */
export function ownerFromHtml(html) {
  const text = String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|\u00a0/g, ' ').replace(/&(?:laquo|raquo|quot);/g, '"').replace(/\s+/g, ' ');
  const all = new Map();
  for (const m of text.matchAll(IP)) {
    if (MAKER.test(text.slice(Math.max(0, m.index - 60), m.index))) continue;
    const w = m.slice(1).map(cap);
    if (PATR.test(w[2])) all.set(w.join(' '), { full: w.join(' '), first: w[1] });
  }
  return all.size === 1 ? [...all.values()][0] : null;
}

/** Имя из того, что вписал человек: «Павел», «Павел Иванов», «Иванов Павел Сергеевич» */
export function firstName(text) {
  const w = String(text || '').trim().split(/[\s,]+/).filter((x) => /^[А-ЯЁа-яёA-Za-z-]{2,}$/.test(x) && !/^(?:ип|владел|директор|управля|админ|хозя)/i.test(x) && !TURK.test(x)).map(cap);
  const p = w.findIndex((x) => PATR.test(x));
  return p > 0 ? w[p - 1] : w[0] || '';
}

/** Кто решает: { full, first, src } или null. Вписанное человеком важнее; пустая строка значит «не показывать найденное» */
export function ownerOf(lead) {
  if (typeof lead?.owner === 'string') return lead.owner.trim() ? { full: lead.owner.trim(), first: firstName(lead.owner), src: 'manual' } : null;
  const o = lead?.site?.owner;
  return o?.first && lead.contacts?.website ? { full: o.full, first: o.first, src: 'site' } : null;
}

/** «Здравствуйте!» → «Павел, здравствуйте!», если имя известно точно */
export function withName(text, lead) {
  const n = ownerOf(lead)?.first;
  return n ? String(text || '').replace(/^Здравствуйте(?=[!.,\s])/, `${n}, здравствуйте`) : text;
}

/** На чём собран сайт: видно по адресам его же файлов */
export function madeWith(html) {
  const h = String(html || '');
  if (/tildacdn\.|static\.tilda|tilda\.ws|id="allrecords"|<!--\s*Tilda/i.test(h)) return 'Tilda';
  if (/static\.wixstatic|wix\.com Website Builder/i.test(h)) return 'Wix';
  if (/\bflexbe\b.{0,40}\.(?:com|ru)|flexbe\.site/i.test(h)) return 'Flexbe';
  if (/taplink\.(?:st|cc)/i.test(h)) return 'Taplink';
  return '';
}
