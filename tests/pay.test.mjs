import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPay, bankProblems, transferProblem, payText, payReady, bankRows } from '../public/js/pay.js';
import { invoiceHtml, contractHtml } from '../lib/docs.js';
import { stepMessage } from '../public/js/order-math.js';

// Все номера вымышленные. БИК и корр. счета банков взяты из открытого справочника ЦБ.
const bank = { recipient: '', account: '40817 810 0 0000 0000001', bank: 'Банк', bik: '044525225', corr: '30101810400000000225' };
// подобрать контрольную цифру (9-я), чтобы вымышленный счёт подходил к БИК
for (let i = 0; i < 10; i++) { const a = '40817810' + i + '00000000001'; if (!bankProblems({ ...bank, account: a }).account) bank.account = a; }
const transfers = [
  { type: 'phone', value: '8 (900) 000-00-00', banks: ['Сбербанк', 'Т-Банк', 'Сбербанк'], name: 'Иван И.' },
  { type: 'card', value: '4111 1111 1111 1111', banks: ['Т-Банк'], name: '' },
];
const s = { bizName: 'Иванов Иван Иванович', bizInn: '123456789012', bizStatus: 'Самозанятый', pay: cleanPay({ bank, transfers }) };
const lead = { name: 'Кафе', deal: { price: 9000, prepay: 50, days: 7, payments: [], order: { startedAt: 1, docsAt: 2, signedAt: 3, items: [] } } };

test('опечатки в счёте, БИК и карте видны, правильные номера проходят', () => {
  assert.deepEqual(bankProblems(bank), {});
  assert.deepEqual(bankProblems({ bik: '044525974', corr: '30101810145250000974' }), {});
  assert.ok(bankProblems({ ...bank, account: bank.account.replace(/1$/, '2') }).account);
  assert.ok(bankProblems({ ...bank, bik: '04452522' }).bik);
  assert.ok(bankProblems({ ...bank, corr: '30101810145250000974' }).corr);
  assert.deepEqual(bankProblems({}), {});
  assert.equal(transferProblem(transfers[0]), '');
  assert.equal(transferProblem(transfers[1]), '');
  assert.ok(transferProblem({ type: 'card', value: '4111 1111 1111 1112' }));
  assert.ok(transferProblem({ type: 'phone', value: '900' }));
});

test('старые реквизиты одним текстом не теряются', () => {
  assert.equal(payText({ bizBank: 'Старый текст' }), 'Старый текст');
  assert.ok(payReady({ bizBank: 'x', pay: null }));
  assert.match(payText({ ...s, bizBank: 'Старый текст' }), /Старый текст$/);
  assert.match(invoiceHtml(lead, { no: 1, amount: 100 }, { bizBank: 'Старый текст' }), /Старый текст/);
  assert.equal(payReady({}), false);
});

test('счёт без БИК клиенту не показывается, получатель берётся из имени', () => {
  assert.deepEqual(bankRows({ pay: { bank: { account: bank.account } } }), []);
  assert.equal(bankRows(s)[0][1], 'Иванов Иван Иванович');
});

test('реквизиты попадают в счёт, договор и сообщение', () => {
  const inv = invoiceHtml(lead, { no: 7, at: Date.UTC(2026, 11, 22, 9), amount: 100 }, s);
  assert.match(inv, /Назначение платежа<\/td><td>Оплата по счёту № 7 от/);
  for (const t of [inv, contractHtml(lead, { ...lead.deal, contractNo: 1, contractAt: 1 }, s), stepMessage(lead, s)]) {
    assert.ok(t.includes(s.pay.bank.account) && t.includes('+7 900 000-00-00 (Сбербанк, Т-Банк), получатель Иван И.') && t.includes('4111 1111 1111 1111'), t.slice(0, 300));
    assert.doesNotMatch(t, /undefined|\[object/);
  }
});

test('чужие данные в настройках очищаются и экранируются', () => {
  const p = cleanPay({ bank: { bank: '<b>x</b>', evil: 1 }, transfers: [{ type: 'zzz', value: '<i>', banks: 'не список' }] });
  assert.deepEqual(Object.keys(p.bank), ['recipient', 'account', 'bank', 'bik', 'corr']);
  assert.equal(p.transfers[0].type, 'phone');
  assert.doesNotMatch(invoiceHtml(lead, { no: 1, amount: 1 }, { pay: p }), /<i>, |<p>[^<]*<i>/);
});
