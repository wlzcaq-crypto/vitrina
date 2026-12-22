// Сделка и документы к ней без базы и файлов: общий код программы (server.js) и бота на Vercel (lib/cloud).
import { invoiceHtml, contractHtml, materialsHtml } from './docs.js';
import { cleanClient, cleanOrder, cleanCare } from './order.js';

// Сделка: цена, предоплата в %, срок, абонплата и оплаты. Числа чистим, лишнее не храним.
export function cleanDeal(d = {}, prev = {}, s = {}) {
  const num = (v, def = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? def : Math.max(0, Math.round(Number(v))));
  const pays = (Array.isArray(d.payments) ? d.payments : prev?.payments || [])
    .map((x) => ({ id: String(x.id || Math.random().toString(36).slice(2, 8)), at: Number(x.at) || Date.now(), amount: num(x.amount), kind: ['prepay', 'final', 'full', 'support', 'other'].includes(x.kind) ? x.kind : 'other', note: String(x.note || '').slice(0, 200), ...(num(x.months) ? { months: Math.min(120, num(x.months)) } : {}) }))
    .filter((x) => x.amount > 0);
  return {
    price: num(d.price, num(prev?.price, s.priceFrom)),
    prepay: Math.min(100, num(d.prepay, num(prev?.prepay, s.prepayPercent))),
    days: num(d.days, num(prev?.days, s.devDays)) || 7,
    support: num(d.support, num(prev?.support, 0)),
    payments: pays,
    invoices: Array.isArray(d.invoices) ? d.invoices : prev?.invoices || [],
    contractNo: d.contractNo || prev?.contractNo || null,
    contractAt: d.contractAt || prev?.contractAt || null,
    contractPdf: d.contractPdf ?? prev?.contractPdf ?? true,
    // путь заказа, данные заказчика и обслуживание (lib/order.js); старые вызовы их не присылают, тогда остаётся прежнее
    order: cleanOrder('order' in d ? d.order : prev?.order),
    client: cleanClient('client' in d ? d.client : prev?.client),
    care: cleanCare('care' in d ? d.care : prev?.care),
  };
}

/**
 * Документ сделки: { html, file, nice, inv }. Новые номера и счёт сразу записывает в deal.
 * b: { kind: 'contract' | 'materials' | 'invoice', part, reuse }. reuse: тот же счёт на ту же сумму не выставлять второй раз.
 */
export function docFor(lead, deal, s, b, nextNo) {
  let html, file, nice, inv = null;
  const id = lead.id;
  if (b.kind === 'contract') {
    if (!deal.contractNo) Object.assign(deal, { contractNo: nextNo(), contractAt: Date.now() });
    html = contractHtml(lead, deal, s);
    file = `contract-${id}`;
    nice = `Договор № ${deal.contractNo}`;
  } else if (b.kind === 'materials') {
    html = materialsHtml(lead, deal, s);
    file = `materials-${id}`;
    nice = 'Что нужно для сайта';
  } else {
    const price = deal.price || s.priceFrom || 0;
    const pct = deal.prepay;
    const prepay = Math.round((price * pct) / 100);
    const part = ['prepay', 'final', 'full', 'support'].includes(b.part) ? b.part : pct > 0 && pct < 100 ? 'prepay' : 'full';
    const amount = part === 'prepay' ? prepay : part === 'final' ? price - prepay : part === 'support' ? deal.support || s.priceSupport : price;
    const title = { prepay: `Предоплата ${pct}% за создание сайта`, final: 'Окончательный расчёт за создание сайта', full: 'Создание сайта', support: `Поддержка сайта за ${new Date().toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}` }[part];
    inv = b.reuse && deal.invoices.findLast((x) => x.part === part && x.amount === amount);
    if (!inv) {
      inv = { no: nextNo(), at: Date.now(), part, amount };
      deal.invoices = [...deal.invoices, inv];
    }
    html = invoiceHtml(lead, { ...inv, title, client: deal.client?.name || lead.name, clientInn: deal.client?.inn, clientAddress: deal.client?.address, items: [{ name: title, qty: 1, price: amount }] }, s);
    file = `invoice-${id}-${inv.no}`;
    nice = `Счёт № ${inv.no}, ${{ prepay: 'предоплата', final: 'остаток', full: 'оплата', support: 'обслуживание' }[part]}`;
  }
  return { html, file, nice, inv };
}
