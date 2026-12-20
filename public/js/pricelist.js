// Блок настроек «Прайс: карточка и PDF». Редактор цен, живой предпросмотр, картинка для мессенджера и PDF.
// Сервер: lib/pricelist.js, /api/pricelist*. Данные хранятся в settings.pricelist.
import { $, $$, esc, icon, api, toast } from './util.js';
import { state } from './state.js';

let box = null;
let pl = null; // то, что сейчас в редакторе
let defaults = null;
let files = { card: '', pdf: '' };
let view = 'card';
let timer = 0;
let busy = '';

export function pricelistCardHtml() {
  return '<section class="set-card pl-card" id="price-card"><h2>Прайс: карточка и PDF</h2><p class="muted small">Загружаю…</p></section>';
}

export async function mountPricelistCard(root) {
  box = $('#price-card', root);
  if (!box) return;
  try {
    const r = await api('/api/pricelist');
    pl = structuredClone(r.pricelist);
    defaults = r.defaults;
    files = { card: r.cardAt ? `/demo/_docs/pricelist-card.png?t=${Math.round(r.cardAt)}` : '', pdf: r.pdfAt ? `/demo/_docs/pricelist.pdf?t=${Math.round(r.pdfAt)}` : '' };
  } catch (e) {
    box.innerHTML = `<h2>Прайс: карточка и PDF</h2><p class="hint">${esc(e.message)}</p>`;
    return;
  }
  box.addEventListener('click', onClick);
  box.addEventListener('input', onInput);
  box.addEventListener('change', onInput);
  render();
}

const ROWS = {
  services: { title: 'Сайты', hint: 'Первая строка крупно на карточке. На карточку идут первые 5.', desc: true, add: { name: '', price: 0, from: true, unit: '', desc: '' } },
  edits: { title: 'Правки после бесплатных', hint: 'Цена 0 и текст в «приписке» дадут, например, «+50% к цене».', desc: false, add: { name: '', price: 0, from: false, unit: '' } },
  extras: { title: 'Дополнительные услуги', hint: 'Нейросеть-консультант, запись, домен и всё, что продаёте к сайту. На карточку идут первые 6.', desc: true, add: { name: '', price: 0, from: true, unit: '', desc: '' } },
};

const rowHtml = (k, r, i) => `<div class="pl-row" data-k="${k}" data-i="${i}">
<input class="inp" data-f="name" value="${esc(r.name)}" placeholder="Название">
<label class="pl-from" title="Показывать «от» перед ценой"><input type="checkbox" data-f="from" ${r.from ? 'checked' : ''}>от</label>
<input class="inp mono pl-price" data-f="price" type="number" min="0" step="100" value="${r.price || ''}" placeholder="0">
<input class="inp pl-unit" data-f="unit" value="${esc(r.unit || '')}" placeholder="приписка">
<button class="btn ghost sm" data-pl="del" title="Удалить строку">${icon('trash', 14)}</button>
${ROWS[k].desc ? `<input class="inp pl-desc" data-f="desc" value="${esc(r.desc || '')}" placeholder="Описание для PDF: что входит, срок">` : ''}
</div>`;

const planHtml = (r, i) => `<div class="pl-plan" data-k="plans" data-i="${i}">
<div class="pl-plan-h"><input class="inp" data-f="name" value="${esc(r.name)}" placeholder="Название тарифа"><input class="inp mono pl-price" data-f="price" type="number" min="0" step="100" value="${r.price || ''}" placeholder="₽/мес"><button class="btn ghost sm" data-pl="del" title="Удалить тариф">${icon('trash', 14)}</button></div>
<textarea class="txt" data-f="items" rows="3" placeholder="Что входит, по строке на пункт">${esc(r.items)}</textarea>
<label class="tog"><input type="checkbox" data-f="hot" ${r.hot ? 'checked' : ''}><span class="sw"></span>Выделить: «чаще берут»</label>
</div>`;

function render() {
  const group = (k) => `<div class="pl-group"><div class="pl-gh"><h3>${ROWS[k].title}</h3><button class="btn sm" data-pl="add" data-k="${k}">${icon('plus', 14)}Строка</button></div><p class="hint">${ROWS[k].hint}</p>${pl[k].map((r, i) => rowHtml(k, r, i)).join('')}</div>`;
  box.innerHTML = `<div class="pl-head"><h2>Прайс: карточка и PDF</h2><button class="btn" data-pl="reset" title="Поставить готовые акционные цены в прайс и в «Вы и ваши цены»">${icon('refresh', 14)}Цены по умолчанию</button></div>
<p class="hint">Картинка с ценами для мессенджера и PDF со всеми услугами, тарифами и условиями. Сначала стоят акционные цены для первых клиентов (рынок в 2–3 раза дороже), поменяйте под себя. Имя и контакт берутся из блока «Вы и ваши цены».</p>
<div class="field"><label for="pl-badge">Плашка над заголовком</label><input class="inp" id="pl-badge" data-top="badge" value="${esc(pl.badge || '')}" placeholder="например: Акция для первых клиентов (пусто: без плашки)"></div>
<div class="field"><label for="pl-title">Заголовок</label><input class="inp" id="pl-title" data-top="title" value="${esc(pl.title)}"></div>
<div class="field"><label for="pl-sub">Подзаголовок</label><input class="inp" id="pl-sub" data-top="subtitle" value="${esc(pl.subtitle)}"></div>
<div class="row2"><div class="field"><label for="pl-theme">Карточка</label><select class="sel" id="pl-theme" data-top="theme"><option value="dark" ${pl.theme !== 'light' ? 'selected' : ''}>Тёмная</option><option value="light" ${pl.theme === 'light' ? 'selected' : ''}>Светлая</option></select></div>
<div class="field"><label for="pl-accent">Акцентный цвет</label><div class="pl-acc"><input type="color" id="pl-accent" data-top="accent" value="${esc(pl.accent)}">${['#e8a33d', '#c8553d', '#6b8f71', '#4a6fa5', '#b08968'].map((c) => `<button class="pl-sw" data-pl="acc" data-v="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div></div></div>
${group('services')}
<div class="pl-group"><div class="pl-gh"><h3>Обслуживание в месяц</h3>${pl.plans.length < 4 ? `<button class="btn sm" data-pl="add" data-k="plans">${icon('plus', 14)}Тариф</button>` : ''}</div><p class="hint">Тарифы поддержки после сдачи сайта. Удобнее всего два-три.</p><div class="pl-plans">${pl.plans.map(planHtml).join('')}</div></div>
<div class="pl-group"><div class="pl-gh"><h3>Правки</h3></div>
<div class="field pl-free"><label for="pl-free">Бесплатных кругов правок</label><input class="inp mono" id="pl-free" data-top="editsFree" type="number" min="0" max="10" value="${pl.editsFree}"></div></div>
${group('edits')}
${group('extras')}
<div class="field"><label for="pl-terms">Условия (в PDF)</label><textarea class="txt" id="pl-terms" data-top="terms" rows="3">${esc(pl.terms)}</textarea></div>
<div class="field"><label for="pl-footer">Строка внизу карточки</label><input class="inp" id="pl-footer" data-top="footer" value="${esc(pl.footer)}" placeholder="Напишите, пришлю черновик сайта для вас"></div>
<div class="row pl-actions"><button class="btn pri" data-pl="card" ${busy ? 'disabled' : ''}>${icon(busy === 'card' ? 'refresh' : 'image', 14)}${busy === 'card' ? 'Рисую…' : 'Сделать карточку'}</button><button class="btn" data-pl="pdf" ${busy ? 'disabled' : ''}>${icon(busy === 'pdf' ? 'refresh' : 'file', 14)}${busy === 'pdf' ? 'Собираю…' : 'Сделать PDF'}</button><button class="btn ghost" data-pl="save">Сохранить</button></div>
<div class="pl-files" id="pl-files">${filesHtml()}</div>
<div class="pl-prev"><div class="pl-tabs" role="tablist"><button role="tab" aria-selected="${view === 'card'}" data-pl="view" data-v="card">Карточка</button><button role="tab" aria-selected="${view === 'pdf'}" data-pl="view" data-v="pdf">PDF</button><span class="muted small">предпросмотр, меняется сразу</span></div><div class="pl-frame ${view}"><iframe id="pl-iframe" title="Предпросмотр прайса"></iframe></div></div>`;
  preview();
}

function filesHtml() {
  const out = [];
  if (files.card) out.push(`<div class="link-line"><span>${icon('image', 14)} Карточка с ценами</span><a class="btn sm ghost" href="${esc(files.card)}" target="_blank" rel="noopener">Открыть</a><button class="btn sm ghost" data-pl="copy">${icon('copy', 14)}Копировать картинку</button><a class="btn sm ghost" href="${esc(files.card)}" download="prais.png">${icon('download', 14)}Скачать</a></div>`);
  if (files.pdf) out.push(`<div class="link-line"><span>${icon('file', 14)} Прайс в PDF</span><a class="btn sm ghost" href="${esc(files.pdf)}" target="_blank" rel="noopener">Открыть</a><a class="btn sm ghost" href="${esc(files.pdf)}" download="prais.pdf">${icon('download', 14)}Скачать</a></div>`);
  return out.join('');
}

async function preview() {
  const f = $('#pl-iframe', box);
  if (!f) return;
  try {
    const r = await fetch('/api/pricelist/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pricelist: pl, kind: view }) });
    f.srcdoc = await r.text();
    f.onload = () => fit(f);
  } catch {}
}

// карточку 1080 px ужимаем по ширине блока, высоту подгоняем под содержимое
function fit(f) {
  try {
    const doc = f.contentDocument;
    const w = view === 'card' ? 1080 : 820;
    const h = Math.max(doc.documentElement.scrollHeight, view === 'card' ? 1350 : 1100);
    const k = f.parentElement.clientWidth / w;
    Object.assign(f.style, { width: w + 'px', height: h + 'px', transform: `scale(${k})` });
    f.parentElement.style.height = Math.ceil(h * k) + 'px';
  } catch {}
}

function onInput(e) {
  const t = e.target;
  if (t.dataset.top) {
    pl[t.dataset.top] = t.dataset.top === 'editsFree' ? Number(t.value) || 0 : t.value;
  } else if (t.dataset.f) {
    const rowEl = t.closest('[data-k]');
    if (!rowEl) return;
    const r = pl[rowEl.dataset.k][Number(rowEl.dataset.i)];
    if (!r) return;
    const f = t.dataset.f;
    r[f] = t.type === 'checkbox' ? t.checked : f === 'price' ? Number(t.value) || 0 : t.value;
    if (f === 'hot' && t.checked) pl.plans.forEach((p, i) => { if (i !== Number(rowEl.dataset.i)) p.hot = false; }), $$('.pl-plan [data-f="hot"]', box).forEach((x) => { if (x !== t) x.checked = false; });
  } else return;
  clearTimeout(timer);
  timer = setTimeout(preview, 350);
}

async function save() {
  await api('/api/settings', { method: 'PUT', body: { pricelist: pl } });
}

async function onClick(e) {
  const b = e.target.closest('[data-pl]');
  if (!b) return;
  const act = b.dataset.pl;
  try {
    if (act === 'add') {
      const k = b.dataset.k;
      pl[k].push(k === 'plans' ? { name: '', price: 0, items: '', hot: false } : structuredClone(ROWS[k].add));
      render();
      const rows = $$(`[data-k="${k}"]`, box);
      rows.at(-1)?.querySelector('[data-f="name"]')?.focus();
    } else if (act === 'del') {
      const rowEl = b.closest('[data-k]');
      pl[rowEl.dataset.k].splice(Number(rowEl.dataset.i), 1);
      render();
    } else if (act === 'acc') {
      pl.accent = b.dataset.v;
      $('#pl-accent', box).value = b.dataset.v;
      preview();
    } else if (act === 'view') {
      view = b.dataset.v;
      $$('.pl-tabs [role="tab"]', box).forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      $('.pl-frame', box).className = 'pl-frame ' + view;
      preview();
    } else if (act === 'reset') {
      // готовые цены сразу сохраняются, вместе с ценой сайта и поддержки в «Вы и ваши цены»
      pl = structuredClone(defaults);
      const priceFrom = pl.services[0]?.price || 0, priceSupport = pl.plans[0]?.price || 0;
      await api('/api/settings', { method: 'PUT', body: { pricelist: pl, priceFrom, priceSupport } });
      if (state.settings) Object.assign(state.settings, { priceFrom, priceSupport, pricelist: pl });
      for (const [id, v] of [['priceFrom', priceFrom], ['priceSupport', priceSupport]]) { const el = document.getElementById(id); if (el) el.value = v; }
      render();
      toast(`Поставил цены по умолчанию: сайт ${priceFrom.toLocaleString('ru-RU')} ₽, поддержка ${priceSupport.toLocaleString('ru-RU')} ₽/мес`);
    } else if (act === 'save') {
      await save();
      toast('Прайс сохранён');
    } else if (act === 'card' || act === 'pdf') {
      busy = act;
      render();
      const r = await api('/api/pricelist/' + act, { body: { pricelist: pl } });
      busy = '';
      if (r.ok) {
        files[act] = r.url;
        window.open(r.url, '_blank', 'noopener');
        toast(act === 'card' ? 'Карточка готова и сохранена' : 'PDF готов');
      } else {
        toast(r.message, 'err');
        window.open(r.html, '_blank', 'noopener');
      }
      render();
    } else if (act === 'copy') {
      const blob = await (await fetch(files.card)).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('Картинка скопирована, вставьте в чат Ctrl+V');
    }
  } catch (err) {
    busy = '';
    toast(err.message, 'err');
    if (act === 'card' || act === 'pdf') render();
  }
}
