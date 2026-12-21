// Настройки → «Вы и реквизиты»: счёт в банке и переводы по телефону или карте. Сохраняется само. Расчёт и тексты: pay.js.
import { $, $$, esc, icon, api, toast } from './util.js';
import { state, emit, on } from './state.js';
import { BANKS, cleanPay, showValue, bankProblems, transferProblem, payText } from './pay.js';

let box = null;
let pay = null;
let timer = 0;
// имя и ИНН меняются в соседнем блоке: предпросмотр берёт их оттуда
on('settings', () => box?.isConnected && check());

const bankInput = (k, label, ph, num) => `<div class="field"><label for="pay-${k}">${label}</label><input class="inp ${num ? 'mono' : ''}" id="pay-${k}" data-bank="${k}" ${num ? 'inputmode="numeric"' : ''} autocomplete="off" value="${esc(pay.bank[k])}" placeholder="${esc(ph)}"><p class="pay-err" data-err="${k}" hidden></p></div>`;

const row = (t, i) => {
  const card = t.type === 'card';
  const own = t.banks.filter((b) => !BANKS.includes(b));
  return `<div class="pay-row" data-i="${i}">
<div class="pay-top"><select class="sel" data-t="type" aria-label="Способ перевода"><option value="phone" ${card ? '' : 'selected'}>По телефону</option><option value="card" ${card ? 'selected' : ''}>По карте</option></select>
<input class="inp mono" data-t="value" autocomplete="off" inputmode="${card ? 'numeric' : 'tel'}" aria-label="${card ? 'Номер карты' : 'Номер телефона'}" value="${esc(t.value ? showValue(t) : '')}" placeholder="${card ? '0000 0000 0000 0000' : '+7 900 000-00-00'}">
<button class="btn ghost danger" data-pay="del" title="Удалить" aria-label="Удалить способ перевода">${icon('trash')}</button></div>
<p class="pay-err" data-err="value" hidden></p>
<div class="field"><label>${card ? 'Банк карты' : 'В какие банки можно переводить'}</label><div class="pay-banks">${[...BANKS, ...own].map((b) => `<button type="button" class="chip ${t.banks.includes(b) ? 'on' : ''}" data-pay="bank" data-v="${esc(b)}" aria-pressed="${t.banks.includes(b)}">${esc(b)}</button>`).join('')}<input class="inp" data-t="other" autocomplete="off" aria-label="Другой банк" placeholder="Другой банк и Enter"></div></div>
<div class="field"><label>Имя получателя, как его увидит клиент<input class="inp" data-t="name" autocomplete="off" value="${esc(t.name)}" placeholder="Иван И."></label></div></div>`;
};

export function payCardHtml() {
  return '<section class="set-card" id="pay-bank-card"></section><section class="set-card" id="pay-transfer-card"></section><section class="set-card" id="pay-view-card"></section>';
}

export function mountPayCard(el) {
  box = el;
  pay = cleanPay(state.settings.pay);
  $('#pay-bank-card', el).innerHTML = `<h2>Счёт в банке</h2>
<p class="hint">Для оплаты по счёту. В приложении Сбербанка или Т-Банка откройте нужный счёт, «Реквизиты», и перепишите оттуда. Это те же данные, что дают для зарплаты. ИНН берётся из блока выше.</p>
${bankInput('recipient', 'Получатель', state.settings.bizName || 'Иванов Иван Иванович')}
<div class="row2">${bankInput('account', 'Номер счёта (20 цифр)', '40817…', true)}${bankInput('bank', 'Банк', 'например: ПАО Сбербанк')}</div>
<div class="row2">${bankInput('bik', 'БИК (9 цифр)', '04…', true)}${bankInput('corr', 'Корр. счёт (20 цифр)', '30101…', true)}</div>`;
  $('#pay-view-card', el).innerHTML = `<h2>Что увидит клиент</h2>
<p class="hint">Это попадёт в счёт, договор и сообщения об оплате.</p>
<div class="field"><label for="bizBank">Ещё об оплате (необязательно)</label><textarea class="txt" id="bizBank" rows="3" placeholder="Например: после перевода пришлите чек">${esc(state.settings.bizBank || '')}</textarea></div>
<pre class="pay-view" id="pay-view"></pre>`;
  for (const id of ['#pay-bank-card', '#pay-transfer-card', '#pay-view-card']) {
    const c = $(id, el);
    c.addEventListener('input', onInput);
    c.addEventListener('change', onChange);
    c.addEventListener('click', onClick);
    c.addEventListener('keydown', onKey);
  }
  drawRows();
  check();
}

function drawRows() {
  $('#pay-transfer-card', box).innerHTML = `<h2>Переводы по телефону и карте</h2>
<p class="hint">Добавьте номера, на которые клиент может перевести, и отметьте банки. Можно несколько.</p>
${pay.transfers.map(row).join('')}
<div class="row"><button class="btn" data-pay="add" data-v="phone">${icon('plus')}Номер телефона</button><button class="btn" data-pay="add" data-v="card">${icon('plus')}Номер карты</button></div>`;
}

function check() {
  const show = (p, text) => { p.hidden = !text; p.textContent = text || ''; };
  const bad = bankProblems(pay.bank);
  $$('#pay-bank-card [data-err]', box).forEach((p) => show(p, bad[p.dataset.err]));
  $$('.pay-row', box).forEach((r) => show($('[data-err=value]', r), transferProblem(pay.transfers[r.dataset.i])));
  const { account, bik } = pay.bank;
  const half = !!account !== !!bik ? `${account ? 'БИК' : 'номер счёта'} не заполнен: без него счёт клиенту не показывается.` : '';
  const text = payText({ ...state.settings, pay, bizBank: $('#bizBank', box).value });
  $('#pay-view', box).textContent = [text || 'Пока пусто: заполните счёт в банке или добавьте номер.', half && half[0].toUpperCase() + half.slice(1)].filter(Boolean).join('\n\n');
}

let chain = Promise.resolve();
function save() {
  clearTimeout(timer);
  timer = 0;
  const body = { pay: cleanPay(pay) };
  // по очереди: быстрые изменения не должны обогнать друг друга
  chain = chain.then(async () => {
    try {
      state.settings = await api('/api/settings', { method: 'PUT', body });
      emit('settings');
      const out = $('#set-saved');
      if (out) { out.textContent = 'Сохранено'; setTimeout(() => (out.textContent = ''), 2500); }
    } catch (e) {
      toast(e.message, 'err');
    }
  });
  return chain;
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'bizBank') return check(); // само поле сохраняют общие настройки
  if (t.dataset.bank) pay.bank[t.dataset.bank] = t.value;
  else if (['value', 'name'].includes(t.dataset.t)) pay.transfers[t.closest('.pay-row').dataset.i][t.dataset.t] = t.value;
  else return;
  check();
  clearTimeout(timer);
  timer = setTimeout(save, 700); // уйти с экрана можно и не покидая поля
}

function onChange(e) {
  const t = e.target, r = t.closest('.pay-row');
  if (t.dataset.t === 'type') {
    pay.transfers[r.dataset.i].type = t.value;
    drawRows();
  } else if (t.dataset.t === 'other') return addBank(t);
  else if (!t.dataset.bank && !t.dataset.t) return;
  check();
  save();
}

function addBank(input) {
  const name = input.value.trim(), t = pay.transfers[input.closest('.pay-row').dataset.i];
  if (!name) return;
  input.value = '';
  if (!t.banks.some((b) => b.toLowerCase() === name.toLowerCase())) t.banks.push(name);
  drawRows();
  check();
  save();
}
function onKey(e) {
  if (e.key !== 'Enter' || e.target.dataset.t !== 'other') return;
  e.preventDefault();
  const i = e.target.closest('.pay-row').dataset.i;
  addBank(e.target);
  $(`.pay-row[data-i="${i}"] [data-t=other]`, box)?.focus();
}

function onClick(e) {
  const b = e.target.closest('[data-pay]');
  if (!b) return;
  const act = b.dataset.pay, i = Number(b.closest('.pay-row')?.dataset.i);
  if (act === 'add') {
    if (pay.transfers.length >= 8) return toast('Восьми способов достаточно', 'err');
    pay.transfers.push({ type: b.dataset.v, value: '', banks: [], name: pay.transfers.at(-1)?.name || '' });
    drawRows();
    $$('.pay-row [data-t=value]', box).at(-1)?.focus();
  } else if (act === 'del') {
    pay.transfers.splice(i, 1);
    drawRows();
  } else if (act === 'bank') {
    const t = pay.transfers[i], on = !t.banks.includes(b.dataset.v);
    t.banks = on ? [...t.banks, b.dataset.v] : t.banks.filter((x) => x !== b.dataset.v);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  check();
  save();
}
