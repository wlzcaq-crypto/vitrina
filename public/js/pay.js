// Как клиенту заплатить: счёт в банке и переводы по телефону или карте. Без DOM: этим же пользуется сервер (lib/docs.js, lib/contract.js).
// settings.pay = { bank: { recipient, account, bank, bik, corr }, transfers: [{ type: 'phone' | 'card', value, banks: [], name }] }
// settings.bizBank: свободный текст, раньше все реквизиты были в нём; теперь идёт последней строкой «ещё об оплате».

export const BANKS = ['Сбербанк', 'Т-Банк', 'Альфа-Банк', 'ВТБ', 'Озон Банк', 'Яндекс Банк'];
const BANK_FIELDS = ['recipient', 'account', 'bank', 'bik', 'corr'];
const MAX_TRANSFERS = 8;

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const phone10 = (v) => { const d = digits(v); return d.length === 11 && /^[78]/.test(d) ? d.slice(1) : d.length === 10 ? d : ''; };

/** Привести к виду для базы: лишнее отбросить, пробелы в номерах убрать. */
export function cleanPay(p) {
  const b = p?.bank || {};
  const bank = Object.fromEntries(BANK_FIELDS.map((k) => [k, ['account', 'bik', 'corr'].includes(k) ? digits(b[k]).slice(0, 25) : line(b[k], 160)]));
  const transfers = (Array.isArray(p?.transfers) ? p.transfers : []).slice(0, MAX_TRANSFERS).map((t) => ({
    type: t?.type === 'card' ? 'card' : 'phone',
    value: line(t?.value, 40),
    banks: [...new Set((Array.isArray(t?.banks) ? t.banks : []).map((x) => line(x, 40)).filter(Boolean))].slice(0, 12),
    name: line(t?.name, 80),
  }));
  return { bank, transfers };
}

export function showValue(t) {
  if (t.type === 'card') return digits(t.value).replace(/(\d{4})(?=\d)/g, '$1 ');
  const p = phone10(t.value);
  return p ? `+7 ${p.slice(0, 3)} ${p.slice(3, 6)}-${p.slice(6, 8)}-${p.slice(8)}` : t.value;
}

// ───────── проверка на опечатки ─────────
/** Контрольная цифра счёта (правила ЦБ): account с тремя последними цифрами БИК, у корсчёта с «0» и 5–6 цифрой БИК. */
function keyOk(account, bik, corr = false) {
  const s = (corr ? '0' + bik.slice(4, 6) : bik.slice(-3)) + account;
  return [...s].reduce((a, c, i) => a + ((Number(c) * [7, 1, 3][i % 3]) % 10), 0) % 10 === 0;
}
function luhn(d) {
  return [...d].reverse().reduce((a, c, i) => { let n = Number(c); if (i % 2) n = n > 4 ? n * 2 - 9 : n * 2; return a + n; }, 0) % 10 === 0;
}
/** Что похоже на опечатку: { account, bik, corr }, только заполненные поля с проблемой. */
export function bankProblems(b = {}) {
  const out = {}, account = digits(b.account), bik = digits(b.bik), corr = digits(b.corr);
  const bikOk = /^\d{9}$/.test(bik);
  if (bik && !bikOk) out.bik = `В БИК 9 цифр, сейчас ${bik.length}`;
  if (account && account.length !== 20) out.account = `В номере счёта 20 цифр, сейчас ${account.length}`;
  else if (account && bikOk && !keyOk(account, bik)) out.account = 'Счёт и БИК не подходят друг к другу: проверьте, нет ли опечатки';
  if (corr && corr.length !== 20) out.corr = `В корр. счёте 20 цифр, сейчас ${corr.length}`;
  else if (corr && bikOk && (corr.slice(-3) !== bik.slice(-3) || !keyOk(corr, bik, true))) out.corr = 'Корр. счёт и БИК не подходят друг к другу: проверьте, нет ли опечатки';
  return out;
}
export function transferProblem(t) {
  if (!String(t?.value || '').trim()) return '';
  if (t.type !== 'card') return phone10(t.value) ? '' : 'Проверьте номер телефона: нужно 10 цифр после +7';
  const d = digits(t.value);
  if (d.length < 16 || d.length > 19) return `В номере карты 16–19 цифр, сейчас ${d.length}`;
  return luhn(d) ? '' : 'Похоже на опечатку в номере карты';
}

// ───────── текст для клиента ─────────
/** Счёт в банке парами [название, значение]. Без номера счёта или БИК перевести нельзя, поэтому тогда пусто. */
export function bankRows(s = {}) {
  const b = cleanPay(s.pay).bank;
  if (!b.account || !b.bik) return [];
  return [
    ['Получатель', b.recipient || s.bizName],
    ['ИНН получателя', s.bizInn],
    ['Счёт получателя', b.account],
    ['Банк', b.bank],
    ['БИК', b.bik],
    ['Корр. счёт', b.corr],
  ].filter(([, v]) => v);
}
/** Переводы строками: «По телефону +7 … (Сбербанк, Т-Банк), получатель Иван И.» */
export function transferLines(s = {}) {
  return cleanPay(s.pay).transfers.filter((t) => t.value).map((t) =>
    `${t.type === 'card' ? 'По номеру карты' : 'По номеру телефона'} ${showValue(t)}${t.banks.length ? ` (${t.banks.join(', ')})` : ''}${t.name ? `, получатель ${t.name}` : ''}`);
}
export const payReady = (s = {}) => bankRows(s).length > 0 || transferLines(s).length > 0 || !!String(s.bizBank || '').trim();

/** Всё об оплате простым текстом: для сообщений и договора. */
export function payText(s = {}) {
  const rows = bankRows(s), tr = transferLines(s), extra = String(s.bizBank || '').trim();
  return [
    tr.length ? `Перевод:\n${tr.join('\n')}` : '',
    rows.length ? `${tr.length ? 'Или на счёт в банке' : 'На счёт в банке'}:\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}` : '',
    extra,
  ].filter(Boolean).join('\n\n');
}
