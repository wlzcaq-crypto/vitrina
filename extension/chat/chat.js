// Помощник в WhatsApp Web, Telegram Web, VK и MAX: узнаёт, с каким заведением открыт чат,
// показывает готовое сообщение, ответы на возражения и кнопку «Отправил».
// Сам ничего не отправляет: текст вставляется в поле ввода, отправляете вы.
(() => {
  if (window.__vitrinaChat) return;
  window.__vitrinaChat = 1;
  const { h, icon } = V;
  const host = location.hostname;
  const SITE = /whatsapp/.test(host) ? 'wa' : /telegram/.test(host) ? 'tg' : /max\.ru/.test(host) ? 'max' : 'vk';
  const NAMES = { wa: 'WhatsApp', tg: 'Telegram', vk: 'VK', max: 'MAX' };
  // VK: помощник только в сообщениях
  const active = () => SITE !== 'vk' || /^\/(im|mail)/.test(location.pathname) || /[?&]sel=/.test(location.search);

  // ───────── чат на странице ─────────
  const Q = {
    wa: { title: ['#main header span[dir="auto"][title]', '#main header span[dir="auto"]', '#main header [title]'], input: ['#main footer [contenteditable="true"]', 'footer [contenteditable="true"][role="textbox"]'] },
    tg: { title: ['.chat-info .peer-title', '.chat-info-container .peer-title', '.ChatInfo .fullName', '.MiddleHeader .fullName', '.ChatInfo h3'], input: ['.input-message-input[contenteditable="true"]:not(.input-field-input-fake)', '#editable-message-text', '[contenteditable="true"].form-control'] },
    vk: { title: ['.ConvoHeader__info a', '[class*="ConvoHeader"] [class*="title"]', '.im-page--title-main-inner', '.im-page--title-main a', '[data-testid="convo-header-title"]'], input: ['.ConvoComposer [contenteditable="true"]', '.im_editable[contenteditable="true"]', '[contenteditable="true"][role="textbox"]'] },
    max: { title: ['header h2', '[class*="chatHeader"] [class*="title"]', '[class*="Header"] [class*="name"]'], input: ['[contenteditable="true"][role="textbox"]', '[contenteditable="true"]'] },
  }[SITE];
  // видим ли элемент (offsetParent у position:fixed всегда null, поэтому смотрим на размеры)
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const pick = (sels) => {
    for (const s of sels) {
      for (const el of document.querySelectorAll(s)) if (shown(el) && !el.closest('[data-vitrina]')) return el;
    }
    return null;
  };
  function composer() {
    const el = pick(Q.input);
    if (el) return el;
    // запасной путь: самое нижнее видимое поле ввода
    let best = null;
    let y = -1;
    for (const e of document.querySelectorAll('[contenteditable="true"], textarea')) {
      if (e.closest('[data-vitrina]') || !shown(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 120 && r.bottom > y) (best = e), (y = r.bottom);
    }
    return best;
  }
  function chatTitle() {
    const el = pick(Q.title);
    const t = el ? (el.getAttribute('title') || el.textContent || '').trim().slice(0, 120) : '';
    return t || (SITE === 'max' ? maxHeaderTitle() : '');
  }
  // MAX: классы у шапки чата случайные, поэтому ищем имя по виду: жирный текст в верхней полосе
  // слева (рядом со стрелкой «назад» и аватаркой), не служебные заголовки вроде «Инфо»
  const MAX_SKIP = /^(инфо|info|чаты|контакты|настройки|профиль|избранное|звонки|поиск|сообщения|новый чат|max)$/i;
  function maxHeaderTitle() {
    let best = null;
    let score = -1;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n < 4000) {
      n++;
      const node = walker.currentNode;
      const t = node.nodeValue.trim();
      if (t.length < 2 || t.length > 80 || MAX_SKIP.test(t)) continue;
      const el = node.parentElement;
      if (!el || el.closest('[data-vitrina], vitrina-chat, input, textarea, [contenteditable="true"], button, nav')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || r.top < 0 || r.bottom > 76 || r.left > innerWidth * 0.75) continue;
      const cs = getComputedStyle(el);
      const w = parseInt(cs.fontWeight, 10) || 400;
      if (w < 500 || cs.visibility === 'hidden') continue;
      // чем жирнее, крупнее и левее, тем вероятнее это имя собеседника
      const sc = w / 100 + parseFloat(cs.fontSize) / 4 - r.left / 400;
      if (sc > score) (score = sc), (best = t);
    }
    return best || '';
  }
  // MAX: номер чата в адресе (web.max.ru/123456 или /-123456): один и тот же у чата и его профиля
  function maxChatId() {
    const m = location.pathname.match(/\/(-?\d{4,})(?:\/|$)/) || location.hash.match(/(-?\d{4,})/);
    return m ? m[1] : '';
  }
  function chatSig() {
    if (SITE === 'max') return maxChatId() ? 'id:' + maxChatId() : chatTitle();
    if (SITE === 'tg') return location.hash.replace(/^#/, '') || chatTitle();
    if (SITE === 'vk') return (new URLSearchParams(location.search).get('sel') || location.pathname) + '|' + chatTitle();
    return chatTitle();
  }
  function hints() {
    const title = chatTitle();
    const out = { name: title };
    const d = title.replace(/\D/g, '');
    if (d.length >= 10 && d.length <= 13 && /^[+\d\s()-]+$/.test(title)) out.phone = d;
    if (SITE === 'tg') {
      const m = location.hash.match(/^#@([\w.]{4,})/);
      if (m) out.tg = m[1];
    }
    if (SITE === 'vk') {
      const a = pick(Q.title.slice(0, 1));
      const href = a?.closest('a')?.getAttribute('href') || '';
      if (/^\/[\w.]+$/.test(href)) out.vk = href.slice(1);
    }
    return out;
  }

  function insertText(text) {
    const el = composer();
    if (!el) return 'none';
    el.focus();
    const before = (el.value ?? el.textContent ?? '').length;
    if (el.tagName === 'TEXTAREA') {
      el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return 'ok';
    }
    // курсор в конец поля
    try {
      const sel = getSelection();
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch {}
    // 1) как вставка из буфера: WhatsApp и Telegram сами разбивают строки
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch {}
    if ((el.textContent || '').length > before) return 'ok';
    // 2) как набор с клавиатуры
    try {
      document.execCommand('insertText', false, text);
    } catch {}
    return (el.textContent || '').length > before ? 'ok' : 'fail';
  }

  // ───────── панель ─────────
  const { root } = V.mount('vitrina-chat', V_CSS);
  const panel = h('div', { class: `p ${SITE}`, role: 'complementary', 'aria-label': 'Витрина' });
  const head = h('div', { class: 'hd' });
  const body = h('div', { class: 'bd' });
  panel.append(head, body);
  const tab = h('div', { class: `tab ${SITE}`, title: 'Витрина: помощник переписки', html: icon.logo(26) });
  root.append(panel, tab);
  const defPos = () => [innerWidth - 340 - (SITE === 'wa' ? 24 : 20), SITE === 'wa' ? 70 : 64];
  const drag = V.draggable(panel, head, `pos:chat:${SITE}`, defPos);
  const tabDrag = V.draggable(tab, tab, `tab:chat:${SITE}`, () => [innerWidth - 44, Math.round(innerHeight * 0.42)]);

  let open = false;
  let prefs = {};
  let lead = null; // краткие сведения из Витрины
  let kit = null;
  let variant = '';
  let text = '';
  let sig = '';
  let candidates = [];
  let state = 'idle'; // idle | search | lead
  let objOpen = '';
  let sentWatch = null;
  let online = true;
  let manualQ = '';

  tab.addEventListener('click', () => {
    if (tab.__moved) return;
    setOpen(true);
  });
  function setOpen(v) {
    open = v;
    render();
  }
  function theme() {
    const dark = V.isDark(document.querySelector(SITE === 'wa' ? '#app, #main' : SITE === 'tg' ? '#column-center, .chats-container, #MiddleColumn, body' : 'body') || document.body);
    panel.classList.toggle('dark', dark);
    tab.classList.toggle('dark', dark);
    const ff = getComputedStyle(document.body).fontFamily;
    if (ff) panel.style.setProperty('--font', ff);
  }

  function header() {
    head.replaceChildren(
      h('span', { html: icon.logo(22) }),
      h('div', { class: 'ttl', html: lead ? `<b>${V.esc(lead.name)}</b>` : '<b>Витрина</b> · переписка' }),
      h('span', { class: `dot ${online ? '' : 'off'}`, title: online ? 'Витрина на связи' : 'Витрина не запущена' }),
      h('button', { class: 'ib', title: 'Свернуть', html: icon.min(16), onclick: () => setOpen(false) }),
    );
  }

  function render() {
    const vis = prefs.chat !== false && active();
    panel.classList.toggle('on', vis && open);
    tab.classList.toggle('on', vis && !open);
    tab.querySelector('.badge')?.remove();
    if (lead && !open) tab.append(h('i', { class: 'badge' }));
    if (!vis) return;
    if (!open) return tabDrag.apply();
    theme();
    header();
    if (!online) body.replaceChildren(h('div', { class: 'name', text: 'Витрина не запущена' }), h('div', { class: 'sub', text: 'Откройте программу на компьютере, помощник подключится сам.' }));
    else if (lead && kit) body.replaceChildren(...leadView());
    else body.replaceChildren(...searchView());
    drag.apply();
  }

  // ───────── поиск заведения ─────────
  function searchView() {
    const t = chatTitle();
    const nodes = [];
    nodes.push(h('div', { class: 'sub', style: { marginTop: '2px' }, text: t ? `Чат «${t}» не связан с заведением из Витрины. Найдите его:` : 'Откройте чат с заведением или найдите его в базе:' }));
    const inp = h('input', { class: 'q', placeholder: 'Название, телефон или @telegram', value: manualQ });
    let tm = 0;
    inp.addEventListener('input', () => {
      manualQ = inp.value;
      clearTimeout(tm);
      tm = setTimeout(async () => {
        const r = await V.api(`/api/ext/find?q=${encodeURIComponent(manualQ)}`);
        candidates = r.ok ? r.data.leads : [];
        const box = body.querySelector('.found');
        if (box) box.replaceChildren(...foundItems());
      }, 220);
    });
    nodes.push(inp);
    nodes.push(h('div', { class: 'found', style: { marginTop: '8px' } }, ...foundItems()));
    setTimeout(() => inp.focus({ preventScroll: true }), 30);
    return nodes;
  }
  function foundItems() {
    if (!candidates.length) return [h('div', { class: 'empty', text: manualQ ? 'Ничего не нашлось' : '' })];
    return candidates.slice(0, 8).map((l) =>
      h('button', { class: 'fi', onclick: () => link(l) }, h('b', { text: l.name }), h('span', { text: [l.statusName, l.city, l.phones?.[0]].filter(Boolean).join(' · ') })),
    );
  }
  async function link(l) {
    // запоминаем: этот чат = это заведение
    const o = await chrome.storage.local.get('chatMap');
    const map = o.chatMap || {};
    if (sig) map[`${SITE}|${sig}`] = l.id;
    // MAX: запоминаем и по номеру чата, и по имени — профиль и чат открываются по-разному
    if (SITE === 'max') {
      if (maxChatId()) map[`max|id:${maxChatId()}`] = l.id;
      const t = chatTitle();
      if (t) map[`max|${t}`] = l.id;
    }
    const keys = Object.keys(map);
    if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete map[k];
    await chrome.storage.local.set({ chatMap: map });
    await loadLead(l.id);
  }

  // ───────── сообщение ─────────
  // подходы к первому сообщению (доля ответов из разбора холодных сообщений); старые warm/short/direct программа тоже отдаёт
  const VAR = [
    ['demo', 'Готовое 20%'],
    ['mix', 'Готовое + проблема'],
    ['problem', 'Проблема 15%'],
    ['auto', 'Автоматизация 12%'],
    ['case', 'Опыт 8%'],
    ['followup', 'Напомнить'],
  ];
  function leadView() {
    const l = lead;
    const nodes = [];
    const chips = h('div', { class: 'chips', style: { marginBottom: '10px' } });
    chips.append(h('span', { class: `chip ${l.status === 'replied' || l.status === 'deal' ? 'ok' : 'base'}`, text: l.statusName }));
    if (l.touches) chips.append(h('span', { class: 'chip chain', text: `писали ${V.ago(l.lastTouchAt)}` }));
    if (l.followupAt && l.followupAt <= Date.now()) chips.append(h('span', { class: 'chip new', text: 'пора напомнить' }));
    if (l.blocked) chips.append(h('span', { class: 'chip ban', text: 'чёрный список' }));
    nodes.push(chips);

    const seg = h('div', { class: 'seg' });
    for (const [k, n] of VAR) {
      if (!kit.messages[k]) continue;
      seg.append(h('button', { class: variant === k ? 'on' : '', onclick: () => ((variant = k), (text = kit.messages[k]), render()) }, n));
    }
    nodes.push(seg);
    const ta = h('textarea', { class: 'msg', spellcheck: 'true' });
    ta.value = text;
    ta.addEventListener('input', () => (text = ta.value));
    nodes.push(ta);
    const ai = kit.hasAi && variant !== 'followup' ? h('button', { class: 'btn sm ghost', title: 'Переписать текст через нейросеть', onclick: (e) => rewrite(e.currentTarget) }, h('span', { html: icon.sparkle(14) }), 'ИИ') : null;
    nodes.push(
      h('div', { class: 'acts', style: { marginTop: '8px' } },
        h('div', { class: 'two' },
          h('button', { class: 'btn pri', onclick: () => doInsert(text) }, h('span', { html: icon.insert(16) }), 'Вставить'),
          h('button', { class: 'btn', onclick: async () => V.toast(root, (await V.copy(text)) ? 'Текст скопирован' : 'Не удалось скопировать', 'ok') }, h('span', { html: icon.copy(15) }), 'Копировать'),
        ),
      ),
    );
    const sentRow = h('div', { style: { display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' } },
      h('button', { class: 'btn sm', onclick: (e) => markSent(e.currentTarget), title: 'Записать касание: Витрина напомнит написать ещё раз, если не ответят' }, h('span', { html: icon.check(14) }), l.touches ? 'Отправил напоминание' : 'Отправил'),
      h('span', { style: { flex: 1 } }),
      ai,
    );
    nodes.push(sentRow);
    if (sentWatch?.done) nodes.push(h('div', { class: 'bar' }, h('span', { class: 'grow', text: 'Сообщение ушло?' }), h('button', { class: 'btn sm pri', onclick: (e) => markSent(e.currentTarget) }, 'Да, отметить'), h('button', { class: 'ib', html: icon.x(14), title: 'Не отмечать', onclick: () => ((sentWatch = null), render()) })));

    // статус
    const st = h('div', { class: 'sect' }, h('div', { class: 'sh', text: 'Ответ заведения' }));
    st.append(
      h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
        ...[
          ['replied', 'Ответили'],
          ['deal', 'Сделка'],
          ['rejected', 'Отказ'],
        ].map(([s, n]) => h('button', { class: `btn sm ${l.status === s ? 'pri' : ''}`, onclick: () => setStatus(s) }, n)),
        h('button', { class: 'btn sm ghost', title: 'Открыть карточку в Витрине', onclick: () => V.openApp(`#/crm?lead=${l.id}`) }, h('span', { html: icon.ext(14) }), 'В Витрине'),
      ),
    );
    nodes.push(st);

    // возражения
    const ob = h('div', { class: `sect ${prefs.objClosed ? 'closed' : ''}` });
    ob.append(h('div', { class: 'sh', onclick: () => saveP({ objClosed: !prefs.objClosed }) }, h('span', { html: icon.chevron(14) }), 'Ответы на возражения'));
    const sc = h('div', { class: 'sc' });
    sc.append(h('div', { class: 'objs' }, kit.objections.map((o) => h('button', { class: `obj ${objOpen === o.id ? 'on' : ''}`, onclick: () => ((objOpen = objOpen === o.id ? '' : o.id), render()) }, o.q))));
    const cur = kit.objections.find((o) => o.id === objOpen);
    if (cur)
      sc.append(
        h('div', { class: 'ans' }, cur.a,
          h('div', { class: 'acts2' },
            h('button', { class: 'btn sm pri', onclick: () => { doInsert(cur.a); if (cur.status) setStatus(cur.status, true); } }, h('span', { html: icon.insert(14) }), 'Вставить'),
            h('button', { class: 'btn sm', onclick: async () => V.toast(root, (await V.copy(cur.a)) ? 'Скопировано' : 'Не удалось', 'ok') }, 'Копировать'),
          ),
        ),
      );
    ob.append(sc);
    nodes.push(ob);

    // заметка
    const nt = h('div', { class: `sect ${prefs.noteClosed !== false ? 'closed' : ''}` });
    nt.append(h('div', { class: 'sh', onclick: () => saveP({ noteClosed: prefs.noteClosed === false }) }, h('span', { html: icon.chevron(14) }), 'Заметка'));
    const ni = h('input', { class: 'q', placeholder: 'Например: перезвонить в пятницу, зовут Анна' });
    ni.addEventListener('keydown', (e) => e.key === 'Enter' && saveNote(ni));
    nt.append(h('div', { class: 'sc' }, h('div', { style: { display: 'flex', gap: '6px' } }, ni, h('button', { class: 'btn sm', onclick: () => saveNote(ni) }, 'Сохранить')), l.notes ? h('div', { class: 'meta', style: { whiteSpace: 'pre-wrap' }, text: l.notes.split('\n').slice(-3).join('\n') }) : null));
    nodes.push(nt);
    nodes.push(h('div', { class: 'meta', html: `<button class="link" data-unlink>Это не тот чат</button>` }));
    nodes[nodes.length - 1].querySelector('[data-unlink]').addEventListener('click', unlink);
    return nodes;
  }

  async function saveP(p) {
    Object.assign(prefs, p);
    await V.send({ type: 'setPrefs', prefs: p });
    render();
  }

  function doInsert(t) {
    const r = insertText(t);
    if (r === 'ok') {
      V.toast(root, 'Текст в поле ввода. Проверьте и отправьте', 'ok');
      watchSent();
    } else {
      V.copy(t);
      V.toast(root, r === 'none' ? 'Откройте чат: поле ввода не найдено. Текст скопирован' : 'Не вставилось, текст скопирован: нажмите Ctrl+V', 'err');
    }
  }
  // после вставки ждём, когда поле опустеет (сообщение отправлено), и предлагаем отметить
  function watchSent() {
    if (sentWatch?.t) clearInterval(sentWatch.t);
    const started = Date.now();
    sentWatch = {
      t: setInterval(() => {
        const el = composer();
        const empty = el && !(el.value ?? el.textContent ?? '').trim();
        if (empty && Date.now() - started > 800) {
          clearInterval(sentWatch.t);
          sentWatch = { done: true };
          if (!open) setOpen(true);
          else render();
        } else if (Date.now() - started > 5 * 60000) {
          clearInterval(sentWatch.t);
          sentWatch = null;
        }
      }, 700),
    };
  }
  async function markSent(btn) {
    btn?.classList.add('busy');
    const r = await V.api(`/api/ext/lead/${lead.id}/touch`, { body: { variant, via: SITE } });
    sentWatch = null;
    if (!r.ok) {
      V.toast(root, r.error, 'err');
      return render();
    }
    lead = r.data.lead;
    V.toast(root, lead.followupAt ? `Отмечено. Напомню ${V.inDays(lead.followupAt)}` : 'Отмечено', 'ok');
    await loadLead(lead.id, true);
  }
  async function setStatus(s, quiet) {
    const r = await V.api(`/api/ext/lead/${lead.id}/status`, { body: { status: s } });
    if (!r.ok) return V.toast(root, r.error, 'err');
    lead = r.data.lead;
    if (!quiet) V.toast(root, `Статус: ${lead.statusName}`, 'ok');
    render();
  }
  async function saveNote(inp) {
    const t = inp.value.trim();
    if (!t) return;
    const r = await V.api(`/api/ext/lead/${lead.id}/note`, { body: { text: t } });
    if (!r.ok) return V.toast(root, r.error, 'err');
    lead = r.data.lead;
    V.toast(root, 'Заметка сохранена', 'ok');
    render();
  }
  async function rewrite(btn) {
    btn.classList.add('busy');
    const r = await V.api(`/api/ext/lead/${lead.id}/ai`, { body: { variant } });
    btn.classList.remove('busy');
    if (!r.ok || !r.data.text) return V.toast(root, r.error || 'ИИ не ответил', 'err');
    text = r.data.text;
    if (r.data.error) V.toast(root, `ИИ: ${r.data.error}. Оставил шаблон`, 'err');
    render();
  }
  async function unlink() {
    const o = await chrome.storage.local.get('chatMap');
    const map = o.chatMap || {};
    delete map[`${SITE}|${sig}`];
    if (SITE === 'max') {
      if (maxChatId()) delete map[`max|id:${maxChatId()}`];
      const t = chatTitle();
      if (t) delete map[`max|${t}`];
    }
    await chrome.storage.local.set({ chatMap: map });
    lead = kit = null;
    candidates = [];
    state = 'search';
    render();
  }

  async function loadLead(id, keepText) {
    const r = await V.api(`/api/ext/lead/${id}/kit`);
    if (!r.ok) {
      online = !r.offline;
      lead = kit = null;
      return render();
    }
    online = true;
    kit = r.data;
    lead = kit.lead;
    if (!keepText || !text) {
      variant = kit.prefer;
      text = kit.messages[variant] || kit.messages.demo || kit.messages.warm;
    } else if (!kit.messages[variant]) variant = kit.prefer;
    state = 'lead';
    render();
  }

  // ───────── какой чат открыт ─────────
  async function identify() {
    if (!active()) return render();
    const s = chatSig();
    if (s === sig) return;
    sig = s;
    lead = kit = null;
    candidates = [];
    objOpen = '';
    sentWatch = null;
    if (!s) return render();
    const o = await chrome.storage.local.get(['chatMap', 'pending']);
    const t = SITE === 'max' ? chatTitle() : '';
    const mapped = o.chatMap?.[`${SITE}|${s}`] || (t && o.chatMap?.[`max|${t}`]);
    if (mapped) return loadLead(mapped).then(() => !open && lead && setOpen(true));
    // чат открыли из Витрины или с карты несколько минут назад
    const pend = o.pending?.[SITE];
    if (pend && Date.now() - pend.at < 10 * 60000) {
      const pending = { ...(o.pending || {}) };
      delete pending[SITE];
      await chrome.storage.local.set({ pending });
      await link({ id: pend.leadId });
      if (lead) setOpen(true);
      return;
    }
    const hi = hints();
    const qs = new URLSearchParams(Object.entries(hi).filter(([, v]) => v));
    const r = await V.api(`/api/ext/find?${qs}`);
    if (sig !== s) return;
    online = r.ok || !r.offline;
    candidates = r.ok ? r.data.leads : [];
    const strong = candidates.filter((l) => ['phone', 'telegram', 'vk', 'name'].includes(l.why));
    if (strong.length === 1) {
      await link(strong[0]);
      if (lead) setOpen(true);
    } else render();
  }

  let lastSig = '';
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const s = active() ? chatSig() : '';
    if (s !== lastSig) {
      lastSig = s;
      identify();
    }
  }, 900);

  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'prefs') {
      prefs = m.prefs || {};
      render();
    }
  });
  V.prefs().then((p) => {
    prefs = p;
    render();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open && root.activeElement) setOpen(false);
  });
})();
