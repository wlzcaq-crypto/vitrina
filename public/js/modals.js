import { $, esc, icon, api, toast, verificationFields, readVerification } from './util.js';
import { state, upsert, emit } from './state.js';
import { openDrawer } from './drawer.js';

let onClose = null;
export function show(html, wire) {
  const r = $('#modal-root');
  if (onClose) {
    const f = onClose;
    onClose = null;
    f(null);
  }
  r.innerHTML = `<div class="modal-w on"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const w = r.firstElementChild;
  w.addEventListener('mousedown', (e) => e.target === w && close());
  r.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  wire?.(r);
  r.querySelector('input:not([type=radio]),textarea')?.focus();
}
export const close = () => {
  $('#modal-root').innerHTML = '';
  if (onClose) {
    const f = onClose;
    onClose = null;
    f(null);
  }
};

// Подтверждение действия. Возвращает true/false.
// check: подпись галочки; если она отмечена, вместо true вернётся 'checked'
export function confirmModal({ title, text = '', ok = 'Удалить', danger = true, check = '', cancel = true }) {
  return new Promise((resolve) => {
    show(
      `<h2>${esc(title)}</h2>${text ? `<p class="sec m-text">${esc(text)}</p>` : ''}
${check ? `<label class="tog"><input type="checkbox" id="m-check"><span class="sw"></span>${esc(check)}</label>` : ''}
<div class="row m-actions">${cancel ? '<button class="btn" data-close>Отмена</button>' : ''}<button class="btn ${danger ? 'dang' : 'pri'}" id="m-ok">${esc(ok)}</button></div>`,
      (r) => {
        onClose = () => resolve(false);
        $('#m-ok', r).onclick = () => {
          const checked = !!$('#m-check', r)?.checked;
          onClose = null;
          close();
          resolve(checked ? 'checked' : true);
        };
        setTimeout(() => $('#m-ok', r)?.focus(), 0);
      },
    );
  });
}

// Выбор одного варианта из списка (со счётчиками). Возвращает value или null.
export function pickModal({ title, text = '', options, ok = 'Дальше' }) {
  return new Promise((resolve) => {
    const first = options.find((o) => !o.disabled);
    show(
      `<h2>${esc(title)}</h2>${text ? `<p class="sec m-text">${esc(text)}</p>` : ''}
<div class="opts" role="radiogroup">${options
        .map((o) => `<label class="opt ${o.disabled ? 'off' : ''}"><input type="radio" name="m-pick" value="${esc(o.value)}" ${o === first ? 'checked' : ''} ${o.disabled ? 'disabled' : ''}><span>${esc(o.label)}</span>${o.count != null ? `<span class="mono muted">${o.count}</span>` : ''}</label>`)
        .join('')}</div>
<div class="row m-actions"><button class="btn" data-close>Отмена</button><button class="btn pri" id="m-ok" ${first ? '' : 'disabled'}>${esc(ok)}</button></div>`,
      (r) => {
        onClose = () => resolve(null);
        $('#m-ok', r).onclick = () => {
          const v = r.querySelector('input[name=m-pick]:checked')?.value ?? null;
          onClose = null;
          close();
          resolve(v);
        };
      },
    );
  });
}
document.addEventListener('keydown', (e) => e.key === 'Escape' && $('#modal-root').firstElementChild && close());

export function openAddLead() {
  show(
    `<h2>Добавить заведение</h2>
<div class="field"><label for="a-name">Название</label><input class="inp" id="a-name"></div>
<div class="row2"><div class="field"><label>Город</label><input class="inp" id="a-city" value="${esc(state.prefs.cities[0] || '')}"></div>
<div class="field"><label>Тип</label><select class="sel" id="a-kind">${Object.entries(state.kinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
<div class="field"><label>Адрес</label><input class="inp" id="a-addr"></div>
<div class="row2"><div class="field"><label>Телефон</label><input class="inp" id="a-phone"></div><div class="field"><label>Сайт</label><input class="inp" id="a-site" placeholder="если есть"></div></div>
<div class="row2"><div class="field"><label>Telegram</label><input class="inp" id="a-tg" placeholder="@имя"></div><div class="field"><label>WhatsApp</label><input class="inp" id="a-wa" placeholder="номер"></div></div>
${verificationFields('a')}
<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Отмена</button><button class="btn pri" id="a-ok">Добавить</button></div>`,
    (r) => {
      $('#a-ok', r).onclick = async () => {
        const name = $('#a-name', r).value.trim();
        if (!name) return toast('Нужно название', 'err');
        try {
          const lead = await api('/api/leads', {
            body: {
              name,
              city: $('#a-city', r).value.trim(),
              kind: $('#a-kind', r).value,
              address: $('#a-addr', r).value.trim(),
              verification: readVerification('a', r),
              contacts: { phones: [$('#a-phone', r).value].filter(Boolean), website: $('#a-site', r).value.trim(), telegram: $('#a-tg', r).value.trim().replace(/^@/, ''), whatsapp: $('#a-wa', r).value.replace(/\D/g, '') },
            },
          });
          upsert(lead);
          if (!state.session.includes(lead.id)) state.session.unshift(lead.id);
          emit('leads');
          close();
          openDrawer(lead.id);
        } catch (e) {
          toast(e.message, 'err');
        }
      };
    },
  );
}

export function openImport() {
  show(
    `<h2>Импорт списком</h2>
<p class="sec" style="font-size:13px;line-height:20px">Одна строка на заведение: название; город; телефон; сайт; telegram. Разделитель — точка с запятой или табуляция, так что можно вставить столбцы из Excel.</p>
<textarea class="txt mono" id="i-text" style="min-height:200px;font-size:13px" placeholder="Борода и Ножницы; Казань; +7 900 123-45-67; ; @borodakzn"></textarea>
<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Отмена</button><button class="btn pri" id="i-ok">Импортировать</button></div>`,
    (r) => {
      $('#i-ok', r).onclick = async () => {
        try {
          const out = await api('/api/import', { body: { text: $('#i-text', r).value } });
          out.created.forEach(upsert);
          emit('leads');
          toast(`Добавлено: ${out.created.length}. Дубли: ${out.skipped.duplicate}. В чёрном списке: ${out.skipped.blocked}`);
          close();
        } catch (e) {
          toast(e.message, 'err');
        }
      };
    },
  );
}
