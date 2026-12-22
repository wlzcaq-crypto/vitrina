// Поиск по номеру телефона: одни правила для программы, бота и поиска на картах.
// phoneHas уходит в сборщик на Vercel текстом (lib/hubsrc.js), поэтому внешними именами в ней пользоваться нельзя.

/** Полный российский номер из того, что ввёл человек: 7XXXXXXXXXX. Не номер или номер неполный: пустая строка. */
export function phoneFull(text) {
  const s = String(text || '').trim().replace(/^(tel|тел|телефон)\.?\s*:?\s*/i, '');
  if (!/^[\d\s()+.\-\u2010-\u2015]+$/.test(s)) return '';
  let d = s.replace(/\D/g, '');
  if (d.length === 12 && /^7[78]/.test(d)) d = d.slice(1); // «+7 8 927…»
  if (d.length === 10) d = '7' + d;
  return d.length === 11 && /^[78][34789]/.test(d) ? '7' + d.slice(1) : '';
}

/** Есть ли среди номеров тот, что набрали. Хватает части от 5 цифр; +7, 8 и номер без кода страны равны.
 *  phones: массив номеров или строка поиска бота, где номера записаны как «+7 843 210-10-10». */
export function phoneHas(text, phones) {
  const s = String(text || '');
  let d = s.replace(/\D/g, '');
  if (d.length < 5 || (/[a-zа-яё@/]/i.test(s) && d.length < 10)) return false;
  if (d.length === 12 && /^7[78]/.test(d)) d = d.slice(1);
  const list = Array.isArray(phones) ? phones : String(phones || '').match(/\+7 \d{3} \d{3}-\d\d-\d\d|\d{11,15}/g) || [];
  return list.some((p) => {
    let n = String(p || '').replace(/\D/g, '');
    if (n.length === 10) n = '7' + n;
    else if (n.length === 11 && n[0] === '8') n = '7' + n.slice(1);
    return n.includes(d) || (d[0] === '8' && n.startsWith('7' + d.slice(1)));
  });
}
