// Панель Витрины на Яндекс Картах и 2ГИС.
// Карточка заведения: статус в базе, быстрая оценка, кнопка «В Витрину», переписка.
// Выдача: сколько подходит, «Забрать всё», «Пролистать выдачу», значки прямо в списке.
(() => {
  if (window.__vitrinaMaps) return;
  window.__vitrinaMaps = 1;
  const { h, icon } = V;
  const SITE = /(^|\.)2gis\./.test(location.hostname) ? '2gis' : 'yandex';
  const SOURCE = SITE === '2gis' ? '2gis-web' : 'yandex';
  const SITE_NAME = SITE === '2gis' ? '2ГИС' : 'Яндекс Картах';

  // ───────── данные со страницы ─────────
  const items = new Map(); // key → сырой объект карт
  let list = []; // ключи текущей выдачи по порядку
  let listSig = '';
  const checks = new Map(); // key → { at, r } ответ /api/ext/check
  let online = null; // null: ещё не знаем
  let ping = null;
  let prefs = {};
  const keyOf = (raw) => (SITE === 'yandex' ? 'ya:' + raw.id : '2gis:' + String(raw.id).split('_')[0]);

  function searchSig() {
    if (SITE === 'yandex') {
      const u = new URL(location.href);
      return u.searchParams.get('text') || (u.pathname.match(/\/search\/([^/]+)/) || [])[1] || '';
    }
    return decodeURIComponent((location.pathname.match(/\/search\/([^/]+)/) || [])[1] || '');
  }
  function cardKey() {
    if (SITE === 'yandex') {
      const m = location.pathname.match(/\/org\/(?:[^/]+\/)?(\d{5,})/);
      if (m) return 'ya:' + m[1];
      const u = new URL(location.href);
      // клик по любой точке на карте: ?mode=poi&poi[uri]=ymapsbm1://org?oid=123
      const pm = (u.searchParams.get('poi[uri]') || '').match(/[?&]oid=(\d{5,})/);
      if (pm) return 'ya:' + pm[1];
      const oid = u.searchParams.get('oid');
      return oid && /^\d+$/.test(oid) ? 'ya:' + oid : '';
    }
    const m = location.pathname.match(/\/firm\/(\d{5,})/);
    return m ? '2gis:' + m[1] : '';
  }

  // данные от maps/hook.js: строкой через своё событие (карта его не слушает)
  document.addEventListener('vitrina:data', (e) => {
    let d;
    try {
      d = typeof e.detail === 'string' ? JSON.parse(e.detail) : null;
    } catch {
      return;
    }
    if (!d) return;
    if (d.type === 'items' && Array.isArray(d.items)) onItems(d.items);
    else if (d.type === 'nav') queueRoute();
  });
  // скрипт мог запуститься после первой порции: просим отдать её ещё раз
  document.dispatchEvent(new CustomEvent('vitrina:want-initial'));

  function onItems(arr) {
    const sig = searchSig();
    // новая выдача: другой запрос. Карточка без запроса в адресе выдачу не сбрасывает
    if (sig && sig !== listSig) {
      listSig = sig;
      list = [];
    }
    const inCard = !!cardKey();
    const fresh = [];
    for (const raw of arr) {
      if (!raw || !raw.id) continue;
      const k = keyOf(raw);
      const old = items.get(k);
      // в карточке 2ГИС приходят контакты: дополняем то, что было в списке
      items.set(k, old && SITE === '2gis' ? { ...old, ...raw } : raw);
      if (old && JSON.stringify(old).length !== JSON.stringify(raw).length) checks.delete(k);
      if (sig && (arr.length > 1 || !inCard) && !list.includes(k)) {
        list.push(k);
        fresh.push(k);
      }
    }
    if (items.size > 1500) for (const k of [...items.keys()].slice(0, 300)) if (!list.includes(k)) items.delete(k);
    queueRoute();
    if (fresh.length) queueBadges();
  }

  // ───────── связь с Витриной ─────────
  async function refreshPing() {
    const r = await V.api('/api/ext/ping');
    online = !!r.ok;
    ping = r.ok ? r.data : null;
    return online;
  }

  async function check(keys, deep = false) {
    const need = keys.filter((k) => items.has(k) && (!checks.has(k) || Date.now() - checks.get(k).at > 60000 || (deep && !checks.get(k).deep)));
    if (!need.length) return;
    for (let i = 0; i < need.length; i += 60) {
      const part = need.slice(i, i + 60);
      const sent = part.map((k) => items.get(k));
      const r = await V.api('/api/ext/check', { body: { deep, items: part.map((k, j) => ({ key: k, source: SOURCE, raw: sent[j] })) } });
      if (!r.ok) {
        online = r.offline ? false : online;
        return;
      }
      online = true;
      // пока ждали ответ, карты могли прислать карточку подробнее: такой ответ уже устарел
      for (const x of r.data.results || []) if (x.key && items.get(x.key) === sent[part.indexOf(x.key)]) checks.set(x.key, { at: Date.now(), r: x, deep });
    }
  }
  const res = (k) => checks.get(k)?.r || null;
  function setLead(k, lead) {
    const c = checks.get(k);
    if (c) c.r = { ...c.r, lead, blocked: lead?.blocked ? c.r.blocked || { reason: '' } : c.r.blocked };
    else checks.set(k, { at: Date.now(), r: { lead } });
  }

  // ───────── панель ─────────
  const { root } = V.mount('vitrina-maps', V_CSS);
  const panel = h('div', { class: `p ${SITE === '2gis' ? 'gis' : 'ya'}`, role: 'complementary', 'aria-label': 'Витрина' });
  const head = h('div', { class: 'hd' });
  const body = h('div', { class: 'bd' });
  panel.append(head, body);
  const pill = h('div', { class: `pill ${SITE === '2gis' ? 'gis' : 'ya'}`, title: 'Развернуть панель Витрины' });
  root.append(panel, pill);

  // по умолчанию: справа сверху, левее кнопок карты
  const defPos = () => [innerWidth - 340 - (SITE === '2gis' ? 72 : 76), SITE === '2gis' ? 76 : 72];
  const drag = V.draggable(panel, head, `pos:${SITE}`, defPos);
  const dragPill = V.draggable(pill, pill, `pill:${SITE}`, () => [innerWidth - 170, SITE === '2gis' ? 76 : 72]);
  let collapsed = false;
  chrome.storage.local.get(`collapsed:${SITE}`, (o) => {
    collapsed = !!o?.[`collapsed:${SITE}`];
    render();
  });
  pill.addEventListener('click', () => {
    if (pill.__moved) return;
    if (mode === 'idle') {
      homeOpen = true;
      return route();
    }
    collapsed = false;
    chrome.storage.local.set({ [`collapsed:${SITE}`]: false });
    render();
  });

  function theme() {
    const sample = document.querySelector(SITE === 'yandex' ? '.sidebar-view, .sidebar-container, .search-list-view, body' : '[class*="_scroll"], #root, body') || document.body;
    const dark = V.isDark(sample);
    panel.classList.toggle('dark', dark);
    pill.classList.toggle('dark', dark);
    const ff = document.body ? getComputedStyle(document.body).fontFamily : '';
    if (ff) {
      panel.style.setProperty('--font', ff);
      pill.style.setProperty('--font', ff);
    }
  }

  let mode = 'idle';
  let curKey = '';
  let busy = '';
  let waitT = 0;

  function header(title, extra) {
    head.replaceChildren(
      h('span', { html: icon.logo(22) }),
      h('div', { class: 'ttl', html: title }),
      ...(extra || []),
      h('span', { class: `dot ${online === false ? 'off' : ''}`, title: online === false ? 'Витрина не запущена' : 'Витрина на связи' }),
      h('button', {
        class: 'ib',
        title: 'Свернуть',
        html: icon.min(16),
        onclick: () => {
          if (mode === 'idle') homeOpen = false;
          else {
            collapsed = true;
            chrome.storage.local.set({ [`collapsed:${SITE}`]: true });
          }
          render();
        },
      }),
    );
  }

  function show(on) {
    const p = on && !collapsed;
    panel.classList.toggle('on', p);
    pill.classList.toggle('on', on && collapsed);
    if (p) drag.apply();
    if (on && collapsed) dragPill.apply();
  }

  function offlineView() {
    header('<b>Витрина</b>');
    body.replaceChildren(
      h('div', { class: 'name', text: 'Витрина не запущена' }),
      h('div', { class: 'sub', text: 'Откройте программу (Vitrina.exe или start.bat), и панель оживёт сама.' }),
      h('button', { class: 'btn wide', onclick: () => route(true) }, 'Проверить ещё раз'),
    );
  }

  // ───────── карточка ─────────
  const LEVEL = (n) => (n >= 70 ? ['Высокий потенциал', 'var(--ok)'] : n >= 45 ? ['Средний потенциал', 'var(--warn)'] : ['Низкий потенциал', 'var(--mut)']);
  const ring = (n) => {
    const [, col] = LEVEL(n);
    const C = 2 * Math.PI * 24;
    return h('div', {
      class: 'ring',
      html: `<svg width="58" height="58" viewBox="0 0 58 58"><circle class="bgc" cx="29" cy="29" r="24" fill="none" stroke-width="6"/><circle class="fgc" cx="29" cy="29" r="24" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - n / 100)}"/></svg><div class="n">${n}</div>`,
    });
  };

  function statusChip(r) {
    if (r.blocked) return h('span', { class: 'chip ban', html: `${icon.ban(13)} В чёрном списке${r.blocked.reason ? ': ' + V.esc(r.blocked.reason) : ''}` });
    const l = r.lead;
    if (!l) return h('span', { class: 'chip new', html: `${icon.plus(13)} Нет в базе` });
    let t = l.statusName;
    if (l.lastTouchAt) t += `, писали ${V.ago(l.lastTouchAt)}`;
    return h('span', { class: `chip ${l.status === 'deal' || l.status === 'replied' ? 'ok' : 'base'}`, html: `${icon.check(13)} В базе: ${V.esc(t)}` });
  }

  function contactsRow(r) {
    const lead = r.lead || { contacts: {} };
    const box = h('div', { class: 'cts' });
    for (const p of (r.phones || []).slice(0, 2))
      box.append(
        h('button', { class: 'ct', title: 'Скопировать номер', onclick: async () => V.toast(root, (await V.copy(p)) ? `Номер скопирован: ${p}` : 'Не удалось скопировать', 'ok') }, h('span', { html: icon.phone(14) }), p),
      );
    if (r.lead)
      for (const c of V.chatLinks(lead, prefs))
        box.append(h('button', { class: `ct ${c.ch}`, title: `Открыть чат: ${c.name}`, onclick: () => openChat(r.lead, c) }, h('span', { html: icon[c.ch](15) }), c.name, c.guess ? h('span', { class: 'g', text: 'по номеру' }) : null));
    else
      for (const ch of r.channels || [])
        box.append(h('span', { class: `ct ${ch === 'whatsapp' ? 'wa' : ch === 'telegram' ? 'tg' : ch}`, style: { cursor: 'default' } }, h('span', { html: icon[{ whatsapp: 'wa', telegram: 'tg', vk: 'vk', max: 'max' }[ch]]?.(15) || '' }), { whatsapp: 'WhatsApp', telegram: 'Telegram', vk: 'VK', max: 'MAX', instagram: 'Instagram' }[ch]));
    return box.children.length ? box : null;
  }

  async function openChat(lead, c) {
    // для WhatsApp сразу подставляем текст первого сообщения или напоминания
    let url = c.url;
    if (c.ch === 'wa' && prefs.waPrefill !== false) {
      const kit = await V.api(`/api/ext/lead/${lead.id}/kit`);
      if (kit.ok) {
        const text = kit.data.messages[kit.data.prefer] || kit.data.messages.demo || kit.data.messages.warm;
        url = V.chatLinks(lead, prefs, text).find((x) => x.ch === 'wa')?.url || url;
      }
    }
    V.open(url, { pending: { leadId: lead.id, ch: c.ch }, reuse: c.ch });
  }

  function cardView(k) {
    const r = res(k);
    const raw = items.get(k);
    if (!r) {
      header(`<b>Витрина</b> · карточка`);
      body.replaceChildren(h('div', { class: 'name', text: raw?.title || raw?.name || domName() || 'Загружаю карточку…' }), h('div', { class: 'sub', text: raw ? 'Считаю потенциал…' : `Жду данные от ${SITE === '2gis' ? '2ГИС' : 'Яндекса'}…` }));
      return;
    }
    if (r.error) {
      header('<b>Витрина</b>');
      body.replaceChildren(h('div', { class: 'name', text: domName() || 'Карточка' }), h('div', { class: 'sub', text: 'Не получилось прочитать эту карточку. Обновите страницу.' }));
      return;
    }
    const n = r.potential ?? 0;
    const [lv] = LEVEL(n);
    const p = r.parts || {};
    header(`<b>Витрина</b> · оценка`);
    const chips = h('div', { class: 'chips' }, statusChip(r));
    if (r.chain) chips.append(h('span', { class: 'chip chain', text: r.chain.count ? `Сеть: ${r.chain.count} ${V.plural(r.chain.count, 'филиал', 'филиала', 'филиалов')}` : `Сеть${r.chain.name ? ' «' + r.chain.name + '»' : ''}` }));
    if (r.excluded) chips.append(h('span', { class: 'chip ban', text: 'Не наша ниша' }));
    if (!r.contactsKnown) chips.append(h('span', { class: 'chip chain', text: 'Контакты ещё не загружены' }));

    const sign = (v) => (v > 0 ? `+${v}` : String(v));
    const rows = h(
      'div',
      { class: 'rows' },
      h('div', { class: 'lv', text: lv }),
      h('div', { class: 'row' }, h('span', { class: 't', text: r.presenceName || '' }), h('span', { class: `v ${p.need > 0 ? 'pos' : ''}`, text: sign(p.need || 0) })),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 't', html: r.rating ? `${icon.star(12)} ${V.rating(r.rating)} · ${V.num(r.reviews)} ${V.plural(r.reviews, 'отзыв', 'отзыва', 'отзывов')}` : 'Нет рейтинга' }),
        h('span', { class: `v ${p.quality > 0 ? 'pos' : ''}`, text: sign(p.quality || 0) }),
      ),
      h('div', { class: 'row' }, h('span', { class: 't', text: r.channels?.length ? 'Мессенджеры: ' + r.channels.map((c) => ({ whatsapp: 'WhatsApp', telegram: 'Telegram', vk: 'VK', max: 'MAX', instagram: 'Instagram' })[c]).join(', ') : 'Мессенджеров нет' }), h('span', { class: `v ${p.reach > 0 ? 'pos' : ''}`, text: sign(p.reach || 0) })),
      p.chain ? h('div', { class: 'row' }, h('span', { class: 't', text: 'Сеть заведений' }), h('span', { class: 'v neg', text: sign(p.chain) })) : null,
    );
    const nodes = [h('div', { class: 'name', text: r.name }), h('div', { class: 'sub', text: [r.rubrics?.[0] || r.kindName, r.address].filter(Boolean).join(' · ') }), chips, h('div', { class: 'score' }, ring(n), rows)];
    if (r.website) {
      const host = r.website.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      const st = r.site?.status;
      const note = st === 'ok' ? 'нормальный' : st === 'bad' ? 'слабый' : st === 'dead' ? 'не открывается' : 'не проверен';
      nodes.push(h('div', { class: 'meta', style: { margin: '-4px 0 8px' }, html: `Сайт <b>${V.esc(host)}</b>: ${note}` }));
      if (r.site?.issues?.length) nodes.push(h('ul', { class: 'issues' }, r.site.issues.map((t) => h('li', { text: t }))));
    }
    const cts = contactsRow(r);
    if (cts) nodes.push(cts);
    nodes.push(actions(k, r));
    body.replaceChildren(...nodes);
  }

  function actions(k, r) {
    const box = h('div', { class: 'acts' });
    const l = r.lead;
    if (!l) {
      if (r.blocked) {
        box.append(h('button', { class: 'btn wide', disabled: true }, h('span', { html: icon.ban(16) }), 'В чёрном списке'));
        box.append(h('button', { class: 'btn ghost sm', onclick: () => add(k, true) }, 'Всё равно добавить'));
      } else {
        box.append(h('button', { class: `btn pri wide ${busy === 'add' ? 'busy' : ''}`, onclick: () => add(k) }, h('span', { html: icon.plus(18) }), 'В Витрину'));
        box.append(h('div', { class: 'kbd', html: 'или <b>Alt+Shift+V</b>' }));
      }
      return box;
    }
    box.append(
      h('div', { class: 'two' },
        h('button', { class: 'btn pri', onclick: () => V.openApp(`#/crm?lead=${l.id}&tab=msg`) }, h('span', { html: icon.chat(16) }), 'Сообщение'),
        h('button', { class: 'btn', onclick: () => V.openApp(`#/crm?lead=${l.id}`) }, h('span', { html: icon.ext(15) }), 'В Витрине'),
      ),
    );
    const sel = h('select', { class: 'st', title: 'Статус в Витрине', onchange: async (e) => {
      const r2 = await V.api(`/api/ext/lead/${l.id}/status`, { body: { status: e.target.value } });
      if (r2.ok) {
        setLead(k, r2.data.lead);
        V.toast(root, `Статус: ${r2.data.lead.statusName}`, 'ok');
        render();
        queueBadges();
      } else V.toast(root, r2.error, 'err');
    } });
    for (const s of ping?.statuses || []) sel.append(h('option', { value: s.id, selected: s.id === l.status }, s.name));
    const row = h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, sel, h('span', { style: { flex: 1 } }));
    if (!l.blocked) row.append(h('button', { class: 'btn ghost sm danger', title: 'Больше не показывать это заведение в поиске', onclick: () => block(k, l) }, h('span', { html: icon.ban(14) }), 'В ЧС'));
    box.append(row);
    const meta = [];
    meta.push(`Добавлено ${V.ago(l.createdAt)}`);
    if (l.touches) meta.push(`касаний: <b>${l.touches}</b>`);
    if (l.followupAt) meta.push(l.followupAt <= Date.now() ? '<b style="color:var(--warn)">пора напомнить</b>' : `напомнить ${V.inDays(l.followupAt)}`);
    if (l.demoUrl) meta.push(`<a class="link" href="${V.esc(l.demoUrl)}" target="_blank" rel="noopener">демо-сайт</a>`);
    box.append(h('div', { class: 'meta', html: meta.join(' · ') }));
    return box;
  }

  async function add(k, force = false) {
    if (!k) k = cardKey();
    if (!k || !items.has(k)) return V.toast(root, 'Откройте карточку заведения на карте', 'err');
    if (busy) return;
    busy = 'add';
    render();
    const r = await V.api('/api/ext/add', { body: { source: SOURCE, raw: items.get(k), force } });
    busy = '';
    if (!r.ok) {
      V.toast(root, r.offline ? 'Витрина не запущена' : r.error, 'err');
      return render();
    }
    if (r.data.skipped === 'blocked') {
      const c = checks.get(k);
      if (c) c.r.blocked = r.data.blocked;
      V.toast(root, 'Это заведение в чёрном списке', 'err');
    } else {
      setLead(k, r.data.lead);
      V.toast(root, r.data.created ? `«${r.data.lead.name}» в Витрине` : 'Уже было в базе, данные дополнены', 'ok');
      refreshPing();
    }
    render();
    queueBadges();
  }

  async function block(k, l) {
    const r = await V.api(`/api/ext/lead/${l.id}/block`, { body: { reason: 'с карты' } });
    if (!r.ok) return V.toast(root, r.error, 'err');
    setLead(k, r.data.lead);
    const c = checks.get(k);
    if (c) c.r.blocked = { reason: 'с карты' };
    V.toast(root, 'В чёрном списке: в поиске больше не появится', 'ok');
    render();
    queueBadges();
  }

  // Карточка Яндекса прямо со страницы: имя, адрес, телефоны, сайт, соцсети, рейтинг.
  // Запасной путь, когда карта не прислала данные заведения отдельным запросом.
  function yaDomRaw(id) {
    const title = domName();
    if (!title || title === 'Яндекс Карты') return null;
    const scope = document.querySelector('.business-card-view, .orgpage-view, [class*="business-card-view"], .sidebar-view .card-view, .sidebar-view') || document.body;
    const txt = (sel) => scope.querySelector(sel)?.textContent.trim() || '';
    const all = (sel) => [...scope.querySelectorAll(sel)];
    const u = new URL(location.href);
    const pt = (u.searchParams.get('poi[point]') || u.searchParams.get('ll') || '').split(',').map(Number);
    const phones = [];
    for (const el of all('[class*="phones-view__phone-number"], a[href^="tel:"]')) {
      const v = (el.getAttribute('href') || '').startsWith('tel:') ? el.getAttribute('href').slice(4) : el.textContent;
      if (v && !/\.{2}|…/.test(v) && v.replace(/\D/g, '').length >= 10 && !phones.some((p) => p.number === v.trim())) phones.push({ number: v.trim() });
    }
    const hostOk = (href) => /^https?:/i.test(href) && !/(^|\.)(yandex\.[a-z]+|ya\.ru|yastatic\.net)$/i.test(new URL(href).hostname);
    const urls = [];
    for (const a of all('[class*="business-urls-view"] a[href], a[class*="business-urls-view"]')) if (hostOk(a.href) && !urls.includes(a.href)) urls.push(a.href);
    const socialLinks = [];
    for (const a of all('a[href]')) {
      if (!hostOk(a.href)) continue;
      if (/(^|\.)(vk\.com|vk\.ru|t\.me|telegram\.me|wa\.me|whatsapp\.com|instagram\.com|ok\.ru|max\.ru)$/i.test(new URL(a.href).hostname) && !socialLinks.some((x) => x.href === a.href)) socialLinks.push({ href: a.href });
    }
    const num = (t) => Number(String(t).replace(',', '.').match(/\d+(\.\d+)?/)?.[0] || 0);
    const rating = num(txt('[class*="rating-badge-view__rating-text"], [class*="business-rating-badge-view__rating"], [class*="rating-view__rating"]'));
    const reviews = Number((txt('[class*="business-header-rating-view__text"], [class*="rating-amount-view"], [class*="rating-view__text"]').replace(/\s/g, '').match(/\d+/) || [0])[0]);
    const cats = all('[class*="business-categories-view__category"], [class*="orgpage-categories-info-view"] a, [class*="card-title-view__categories"] a')
      .map((e) => e.textContent.trim())
      .filter((t, i, a) => t && t.length < 60 && a.indexOf(t) === i)
      .slice(0, 4);
    return {
      type: 'business',
      id: String(id),
      title,
      seoname: (location.pathname.match(/\/org\/([^/]+)\/\d+/) || [])[1] || '',
      address: txt('[class*="business-contacts-view__address-link"], [class*="orgpage-header-view__address"], [class*="business-contacts-view__address"], [class*="card-address"]'),
      categories: cats.map((name) => ({ name })),
      phones,
      urls,
      socialLinks,
      ratingData: rating ? { ratingValue: rating, reviewCount: reviews } : {},
      coordinates: pt.length === 2 && pt.every(Number.isFinite) ? pt : undefined,
      fromPage: true,
    };
  }

  function domName() {
    const el = document.querySelector(SITE === 'yandex' ? '.orgpage-header-view__header, .card-title-view__title, h1' : 'h1');
    return el ? el.textContent.trim().slice(0, 120) : '';
  }

  // ───────── выдача: массовый сбор ─────────
  let flt = { noSite: true, noChain: true, minRating: null, minReviews: null };
  chrome.storage.local.get('flt', (o) => o?.flt && Object.assign(flt, o.flt));
  let scrolling = false;
  let importing = null;

  function chainCounts() {
    const m = new Map();
    for (const k of list) {
      const raw = items.get(k);
      const id = SITE === 'yandex' ? raw?.chain?.id : raw?.org?.id;
      if (id) m.set(id, (m.get(id) || 0) + 1);
    }
    return m;
  }
  function classify() {
    const minR = flt.minRating ?? ping?.settings?.minRating ?? 0;
    const minN = flt.minReviews ?? ping?.settings?.minReviews ?? 0;
    const cc = chainCounts();
    const out = { fit: [], site: 0, base: 0, ban: 0, chain: 0, weak: 0, other: 0, unknown: 0 };
    for (const k of list) {
      const r = res(k);
      if (!r || r.error) {
        out.unknown++;
        continue;
      }
      const raw = items.get(k);
      const cid = SITE === 'yandex' ? raw?.chain?.id : raw?.org?.id;
      const isChain = (r.chain?.count || 0) >= 3 || (cid && cc.get(cid) >= 3) || (SITE === '2gis' && (r.chain?.count || 0) >= 3);
      if (r.blocked) out.ban++;
      else if (r.lead) out.base++;
      else if (r.excluded) out.other++;
      else if (flt.noChain && isChain) out.chain++;
      else if (flt.noSite && r.website) out.site++;
      else if ((r.rating && r.rating < minR) || (r.reviews || 0) < minN) out.weak++;
      else out.fit.push(k);
    }
    return out;
  }

  function listView() {
    const c = classify();
    header(`<b>Витрина</b> · выдача`);
    const save = () => chrome.storage.local.set({ flt });
    const num = (key, val, step) =>
      h('input', {
        type: 'number',
        min: 0,
        step,
        value: val,
        onchange: (e) => {
          flt[key] = e.target.value === '' ? null : Number(e.target.value);
          save();
          render();
        },
      });
    const minR = flt.minRating ?? ping?.settings?.minRating ?? 0;
    const minN = flt.minReviews ?? ping?.settings?.minReviews ?? 0;
    const parts = [
      ['в базе', c.base],
      ['с сайтом', c.site],
      ['сети', c.chain],
      ['слабый рейтинг', c.weak],
      ['чёрный список', c.ban],
      ['не наша ниша', c.other],
      ['проверяю', c.unknown],
    ].filter(([, n]) => n);
    const nodes = [
      h('div', { class: 'big' }, h('span', { class: 'n', text: c.fit.length }), h('span', { class: 'l', text: `${V.plural(c.fit.length, 'подходит', 'подходят', 'подходят')} из ${list.length}` })),
      h('div', { class: 'split', html: parts.map(([t, n]) => `<span>${t}: <b>${n}</b></span>`).join('') || '<span>Листайте выдачу: всё увиденное попадает сюда</span>' }),
      h(
        'div',
        { class: 'flt' },
        h('label', {}, h('input', { type: 'checkbox', checked: flt.noSite, onchange: (e) => ((flt.noSite = e.target.checked), save(), render()) }), 'Только без сайта'),
        h('label', {}, h('input', { type: 'checkbox', checked: flt.noChain, onchange: (e) => ((flt.noChain = e.target.checked), save(), render()) }), 'Без сетей (3 филиала и больше)'),
        h('div', { class: 'nums' }, h('label', {}, 'Рейтинг от', num('minRating', minR, 0.1)), h('label', {}, 'Отзывов от', num('minReviews', minN, 1))),
      ),
    ];
    const acts = h('div', { class: 'acts' });
    if (importing) {
      acts.append(h('button', { class: 'btn pri wide busy' }, `Забираю ${importing.done} из ${importing.total}`));
      acts.append(h('div', { class: 'prog' }, h('i', { style: { width: `${Math.round((importing.done / Math.max(1, importing.total)) * 100)}%` } })));
    } else {
      acts.append(
        h('div', { class: 'two' },
          h('button', { class: 'btn', onclick: toggleScroll, title: SITE === '2gis' ? 'Пройти по страницам выдачи' : 'Прокрутить список до конца, чтобы карты показали всё' }, h('span', { html: scrolling ? icon.x(15) : icon.down(15) }), scrolling ? 'Стоп' : SITE === '2gis' ? 'Все страницы' : 'Пролистать'),
          h('button', { class: 'btn pri', disabled: !c.fit.length, onclick: () => importAll(c.fit) }, h('span', { html: icon.plus(16) }), `Забрать ${c.fit.length || ''}`),
        ),
      );
    }
    nodes.push(acts);
    if (SITE === '2gis') nodes.push(h('div', { class: 'hint', text: 'В списке 2ГИС нет телефонов и сайтов. Витрина подтянет их сама после добавления, около 2 секунд на заведение. Открытая карточка 2ГИС приходит сразу с контактами.' }));
    body.replaceChildren(...nodes);
  }

  async function importAll(keys) {
    if (importing || !keys.length) return;
    importing = { done: 0, total: keys.length };
    render();
    const sum = { added: 0, merged: 0, blocked: 0, contacted: 0, enriching: 0 };
    for (let i = 0; i < keys.length; i += 25) {
      const part = keys.slice(i, i + 25);
      const r = await V.api('/api/ext/import', { body: { enrich: SITE === '2gis', items: part.map((k) => ({ source: SOURCE, raw: items.get(k) })) } });
      if (!r.ok) {
        V.toast(root, r.offline ? 'Витрина не запущена' : r.error, 'err');
        break;
      }
      for (const key of Object.keys(sum)) sum[key] += r.data[key] || 0;
      importing.done = Math.min(keys.length, i + part.length);
      render();
    }
    importing = null;
    for (const k of keys) checks.delete(k);
    await check(list);
    refreshPing();
    const t = [`Добавлено ${sum.added}`];
    if (sum.merged) t.push(`дополнено ${sum.merged}`);
    if (sum.blocked + sum.contacted) t.push(`пропущено ${sum.blocked + sum.contacted}`);
    V.toast(root, t.join(', ') + (sum.enriching ? `. Контакты подтягиваю: ${sum.enriching}` : ''), 'ok');
    render();
    queueBadges();
  }

  // Прокрутка выдачи: как человек колесом, с паузами. 2ГИС: переход по страницам.
  function scroller() {
    const sel = SITE === 'yandex' ? 'a[href*="/org/"]' : 'a[href*="/firm/"]';
    const a = [...document.querySelectorAll(sel)].find((x) => !x.closest('[data-vitrina]'));
    let el = a?.parentElement;
    while (el && el !== document.body) {
      const st = getComputedStyle(el);
      if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 20) return el;
      el = el.parentElement;
    }
    return document.querySelector('.scroll__container');
  }
  async function toggleScroll() {
    if (scrolling) {
      scrolling = false;
      return render();
    }
    scrolling = true;
    render();
    let idle = 0;
    for (let round = 0; scrolling && round < 80 && idle < 5; round++) {
      const before = list.length;
      if (SITE === '2gis') {
        const cur = Number((location.pathname.match(/\/page\/(\d+)/) || [])[1] || 1);
        const next = [...document.querySelectorAll(`a[href*="/page/${cur + 1}"]`)].pop();
        if (!next) break;
        next.click();
      } else {
        const el = scroller();
        if (!el) break;
        el.scrollBy({ top: 700 + Math.random() * 400, behavior: 'smooth' });
        await sleep(350);
        el.scrollTop = el.scrollHeight;
      }
      await sleep(SITE === '2gis' ? 2200 + Math.random() * 900 : 1100 + Math.random() * 700);
      idle = list.length > before ? 0 : idle + 1;
    }
    scrolling = false;
    V.toast(root, `В выдаче ${list.length} ${V.plural(list.length, 'заведение', 'заведения', 'заведений')}`, 'ok');
    render();
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ───────── значки в списке ─────────
  let badgeT = 0;
  function queueBadges() {
    if (badgeT || prefs.badges === false) return;
    badgeT = setTimeout(async () => {
      badgeT = 0;
      if (online === false || !list.length) return;
      await check(list);
      paintBadges();
      if (mode === 'list') render();
    }, 350);
  }
  const BADGE_STYLE = 'display:inline-flex;align-items:center;height:18px;padding:0 6px;margin-left:6px;border-radius:9px;font:600 11px/18px system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;vertical-align:2px;white-space:nowrap;letter-spacing:0;pointer-events:none;';
  function badgeFor(r, chain) {
    if (!r || r.error) return null;
    if (r.blocked) return ['ЧС', '#e5482a', 'rgba(229,72,42,.12)', 'В чёрном списке Витрины'];
    if (r.lead) {
      const l = r.lead;
      const t = l.status === 'sent' && l.lastTouchAt ? `писали ${shortAgo(l.lastTouchAt)}` : { new: 'в базе', work: 'в работе', demo: 'демо', sent: 'писали', replied: 'ответили', deal: 'сделка', rejected: 'отказ' }[l.status] || 'в базе';
      return [t, '#a86a0c', 'rgba(232,163,61,.18)', `В Витрине: ${l.statusName}`];
    }
    if (chain && flt.noChain) return ['сеть', '#8a8a8a', 'rgba(0,0,0,.06)', 'Сеть заведений: 3 филиала и больше'];
    if (r.website && flt.noSite) return ['сайт', '#8a8a8a', 'rgba(0,0,0,.06)', 'Есть сайт'];
    const n = r.potential || 0;
    const col = n >= 70 ? '#1a8f48' : n >= 45 ? '#c07400' : '#8a8a8a';
    return [String(n), col, n >= 70 ? 'rgba(31,161,82,.13)' : n >= 45 ? 'rgba(232,138,0,.13)' : 'rgba(0,0,0,.06)', `Потенциал ${n} из 100`];
  }
  const shortAgo = (t) => {
    const d = Math.floor((Date.now() - t) / 864e5);
    return d <= 0 ? 'сегодня' : d === 1 ? 'вчера' : `${d} дн.`;
  };
  function paintBadges() {
    if (prefs.badges === false || !pageReady) return;
    const sel = SITE === 'yandex' ? 'a[href*="/org/"]' : 'a[href*="/firm/"]';
    const re = SITE === 'yandex' ? /\/org\/(?:[^/]+\/)?(\d{5,})/ : /\/firm\/(\d{5,})/;
    const done = new Set();
    const cc = chainCounts();
    const isChain = (k, r) => {
      const raw = items.get(k);
      const cid = SITE === 'yandex' ? raw?.chain?.id : raw?.org?.id;
      return (r?.chain?.count || 0) >= 3 || (cid && cc.get(cid) >= 3);
    };
    for (const a of document.querySelectorAll(sel)) {
      if (a.closest('[data-vitrina]')) continue;
      const m = (a.getAttribute('href') || '').match(re);
      if (!m) continue;
      const k = (SITE === 'yandex' ? 'ya:' : '2gis:') + m[1];
      const b = badgeFor(res(k), isChain(k, res(k)));
      if (!b) continue;
      let target;
      if (SITE === 'yandex') {
        const snip = a.closest('li') || a.parentElement?.closest('.search-snippet-view, [class*="snippet-view"]:not(a)');
        if (!snip || snip.closest('.orgpage-header-view')) continue;
        target = snip.querySelector('[class*="business-snippet-view__title"], [class*="snippet-view__title"]') || null;
      } else {
        if (!a.querySelector('span') || a.closest('h1')) continue;
        target = a;
      }
      if (!target || done.has(target)) continue;
      done.add(target);
      let el = target.querySelector(':scope > [data-vitrina-badge]');
      const sig = b.join('|');
      if (el && el.dataset.sig === sig) continue;
      if (!el) {
        el = document.createElement('span');
        el.setAttribute('data-vitrina-badge', '');
        target.append(el);
      }
      el.dataset.sig = sig;
      el.textContent = b[0];
      el.title = b[3];
      el.style.cssText = BADGE_STYLE + `color:${b[1]};background:${b[2]};`;
    }
  }
  // список карт перерисовывается при прокрутке: следим за ним без лишней работы
  // Значки ставим только когда страница карт полностью загрузилась и собралась:
  // раньше вмешиваться в её разметку нельзя, иначе карта может не отрисоваться.
  let moT = 0;
  let pageReady = false;
  const whenLoaded = (fn) => (document.readyState === 'complete' ? fn() : addEventListener('load', fn, { once: true }));
  whenLoaded(() =>
    setTimeout(() => {
      pageReady = true;
      const target = document.querySelector(SITE === 'yandex' ? '.sidebar-container, .sidebar-view' : '#root') || document.body;
      new MutationObserver(() => {
        if (moT || mode === 'idle' || !list.length) return;
        moT = setTimeout(() => {
          moT = 0;
          paintBadges();
        }, 400);
      }).observe(target, { childList: true, subtree: true });
      queueBadges();
    }, 2000),
  );


  // ───────── свои точки на карте ─────────
  // Яндекс сам рисует метки из адреса (?pt=долгота,широта,стиль~…): большие, с номером, не плавают
  // вместе с картой и не мешают ей. 2ГИС так не умеет: там открываем карту лидов в Витрине.
  let homeOpen = false;
  let pts = null; // { at, total, points, center }
  let ptsBusy = false;
  const PT_COLOR = (p) =>
    p.status === 'deal' ? ['dg', '#1e7d32'] : p.status === 'replied' ? ['vv', '#8e44ad'] : p.status === 'sent' ? ['bl', '#1e88e5'] : p.status === 'rejected' ? ['gr', '#8a8a8a'] : p.status === 'demo' || p.status === 'work' ? ['or', '#f39c12'] : p.potential >= 70 ? ['gn', '#43a047'] : p.potential >= 45 ? ['yw', '#f2c94c'] : ['wt', '#d9d9d9'];
  const LEGEND = [
    ['#43a047', 'новые, потенциал 70+'],
    ['#f2c94c', 'новые, 45–69'],
    ['#d9d9d9', 'новые, ниже'],
    ['#f39c12', 'в работе, демо'],
    ['#1e88e5', 'написали'],
    ['#8e44ad', 'ответили'],
    ['#1e7d32', 'сделка'],
    ['#8a8a8a', 'отказ'],
  ];
  function mapCenter() {
    const u = new URL(location.href);
    if (SITE === 'yandex') {
      const [lon, lat] = (u.searchParams.get('ll') || '').split(',').map(Number);
      return Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? { lat, lon, z: Number(u.searchParams.get('z')) || 0 } : null;
    }
    const m = (u.searchParams.get('m') || '').match(/^(-?[\d.]+),(-?[\d.]+)(?:\/([\d.]+))?/);
    return m ? { lon: Number(m[1]), lat: Number(m[2]), z: Number(m[3]) || 0 } : null;
  }
  function ptsOn() {
    if (SITE !== 'yandex') return 0;
    const pt = new URL(location.href).searchParams.get('pt') || '';
    return pt.includes('pm2') ? pt.split('~').length : 0;
  }
  async function loadPoints(force) {
    if (ptsBusy) return;
    const c = mapCenter();
    const same = pts && c && pts.center && Math.abs(pts.center.lat - c.lat) < 0.01 && Math.abs(pts.center.lon - c.lon) < 0.01;
    if (!force && pts && (same || !c) && Date.now() - pts.at < 60000) return;
    ptsBusy = true;
    const q = c ? `?lat=${c.lat}&lon=${c.lon}&limit=99` : '?limit=99';
    const r = await V.api('/api/ext/points' + q);
    ptsBusy = false;
    if (!r.ok) {
      if (r.offline) online = false;
      return render();
    }
    pts = { at: Date.now(), total: r.data.total, points: r.data.points, center: c };
    render();
  }
  function ptsUrl(on) {
    const u = new URL(location.href);
    if (!on || !pts?.points.length) u.searchParams.delete('pt');
    else u.searchParams.set('pt', pts.points.map((p, i) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)},pm2${PT_COLOR(p)[0]}l${i + 1}`).join('~'));
    if (on && !u.searchParams.get('z') && pts?.points[0]) {
      u.searchParams.set('ll', `${pts.points[0].lon},${pts.points[0].lat}`);
      u.searchParams.set('z', '13');
    }
    return u.toString();
  }
  function openPoint(p) {
    if (SITE === 'yandex' && p.links?.yandex) {
      // открываем карточку, сохраняя метки и масштаб
      const u = new URL(p.links.yandex);
      const cur = new URL(location.href);
      for (const k of ['pt', 'z']) if (cur.searchParams.get(k)) u.searchParams.set(k, cur.searchParams.get(k));
      u.searchParams.set('ll', `${p.lon},${p.lat}`);
      return location.assign(u.toString());
    }
    if (SITE === '2gis' && p.links?.dgis) return location.assign(p.links.dgis);
    V.openApp(`#/crm?lead=${p.id}`);
  }
  function homeView() {
    header('<b>Витрина</b> · мои точки');
    const nodes = [];
    if (ping) nodes.push(h('div', { class: 'split', html: `<span>В базе: <b>${V.num(ping.total)}</b></span><span>сегодня +<b>${ping.addedToday}</b></span>${ping.due ? `<span>напомнить: <b style="color:var(--warn)">${ping.due}</b></span>` : ''}` }));
    if (!pts) {
      nodes.push(h('div', { class: 'sub', text: 'Загружаю точки из базы…' }));
      return body.replaceChildren(...nodes);
    }
    const n = pts.points.length;
    if (!pts.total) {
      nodes.push(h('div', { class: 'name', text: 'Пока нет точек' }), h('div', { class: 'sub', text: 'Добавьте заведения кнопкой «В Витрину» или соберите выдачу: они появятся здесь и на карте.' }));
      return body.replaceChildren(...nodes);
    }
    const on = ptsOn();
    const acts = h('div', { class: 'acts' });
    if (SITE === 'yandex') {
      acts.append(
        h('button', { class: 'btn pri wide', onclick: () => location.assign(ptsUrl(true)) }, h('span', { html: icon.pin(17) }), on ? `Обновить метки (${n})` : `Показать на карте ${n} ${V.plural(n, 'точку', 'точки', 'точек')}`),
      );
      if (on) acts.append(h('button', { class: 'btn ghost sm', onclick: () => location.assign(ptsUrl(false)) }, h('span', { html: icon.x(14) }), 'Убрать метки'));
    } else acts.append(h('button', { class: 'btn pri wide', onclick: () => V.openApp('#/crm') }, h('span', { html: icon.ext(15) }), 'Карта лидов в Витрине'));
    nodes.push(
      h('div', { class: 'big' }, h('span', { class: 'n', text: pts.total }), h('span', { class: 'l', text: `${V.plural(pts.total, 'заведение', 'заведения', 'заведений')} с адресом на карте${pts.total > n ? `, ближайшие ${n} к центру` : ''}` })),
      acts,
      h('div', { class: 'legend' }, LEGEND.map(([c, t]) => h('span', {}, h('i', { style: { background: c } }), t))),
    );
    const near = h('div', { class: 'near' });
    pts.points.slice(0, 8).forEach((p, i) =>
      near.append(
        h('button', { class: 'pt', title: 'Открыть карточку', onclick: () => openPoint(p) },
          h('b', { class: 'no', style: { background: PT_COLOR(p)[1] }, text: SITE === 'yandex' ? String(i + 1) : '' }),
          h('span', { class: 'nm', text: p.name }),
          h('span', { class: 'st', text: `${p.status === 'new' ? p.potential : p.statusName}${pts.center ? ' · ' + (p.km < 1 ? Math.round(p.km * 1000) + ' м' : p.km + ' км') : ''}` }),
        ),
      ),
    );
    if (near.children.length) nodes.push(h('div', { class: 'meta', text: 'Ближе всего к центру карты:' }), near);
    if (SITE === 'yandex') nodes.push(h('div', { class: 'hint', text: 'Метки рисует сам Яндекс: номер на метке = номер в этом списке. Сдвинули карту — нажмите «Обновить метки», покажу ближайшие к новому месту.' }));
    body.replaceChildren(...nodes);
  }

  // ───────── маршрутизация ─────────
  let routeT = 0;
  function queueRoute() {
    if (routeT) return;
    routeT = setTimeout(() => {
      routeT = 0;
      route();
    }, 60);
  }
  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      queueRoute();
    }
  }, 500);
  addEventListener('popstate', queueRoute);

  async function route(force = false) {
    if (prefs.panel === false) return show(false);
    if (!document.body) return setTimeout(() => route(force), 200);
    if (online === null || force || (online === false && Date.now() - (route.lastPing || 0) > 8000)) {
      route.lastPing = Date.now();
      await refreshPing();
    }
    const sig = searchSig();
    // новая выдача: другой запрос. Карточка без запроса в адресе выдачу не сбрасывает
    if (sig && sig !== listSig) {
      listSig = sig;
      list = [];
    }
    const k = cardKey();
    curKey = k;
    mode = k ? 'card' : list.length >= 2 ? 'list' : 'idle';
    theme();
    if (mode === 'idle') {
      // на пустой карте: маленькая кнопка «Витрина», по нажатию — свои точки на карте
      if (homeOpen && online !== false) loadPoints();
      return render();
    }
    render();
    show(true);
    if (online === false) return;
    if (mode === 'card' && items.has(k)) {
      await check([k], true);
      if (curKey === k) render();
    } else if (mode === 'card') {
      // данных из сети нет (так бывает с точками на карте): через пару секунд читаем саму карточку
      clearTimeout(waitT);
      let tries = 0;
      const tryDom = () => {
        if (curKey !== k || items.has(k)) return;
        const raw = SITE === 'yandex' ? yaDomRaw(k.slice(3)) : null;
        if (raw) {
          items.set(k, raw);
          check([k], true).then(() => curKey === k && render());
        } else if (++tries < 5) waitT = setTimeout(tryDom, 1200);
        else render();
      };
      waitT = setTimeout(tryDom, 1800);
    } else queueBadges();
  }

  function render() {
    if (mode === 'idle') {
      if (prefs.homePill === false && !homeOpen) return show(false);
      pillView();
      if (!homeOpen) {
        panel.classList.remove('on');
        pill.classList.add('on');
        return dragPill.apply();
      }
      if (online === false) offlineView();
      else homeView();
      panel.classList.add('on');
      pill.classList.remove('on');
      return drag.apply();
    }
    pillView();
    if (online === false) offlineView();
    else if (mode === 'card') cardView(curKey);
    else listView();
    show(true);
  }

  function pillView() {
    const r = mode === 'card' ? res(curKey) : null;
    let t = '',
      cls = '';
    if (online === false) t = 'не запущена';
    else if (mode === 'idle') t = ptsOn() ? `точки: ${ptsOn()}` : '';
    else if (mode === 'list') t = `${classify().fit.length} подходят`;
    else if (r?.blocked) (t = 'ЧС'), (cls = 'ban');
    else if (r?.lead) (t = r.lead.statusName), (cls = 'base');
    else if (r) (t = `${r.potential}`), (cls = r.potential >= 70 ? 'hi' : r.potential >= 45 ? 'mid' : '');
    pill.replaceChildren(h('span', { html: icon.logo(24) }), h('span', {}, 'Витрина'), t ? h('span', { class: `pn ${cls}`, text: t }) : null);
  }

  // горячая клавиша и команды из фонового скрипта
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'cmd' && m.cmd === 'add') {
      if (cardKey()) add(cardKey());
      else if (mode === 'list') importAll(classify().fit);
    }
    if (m?.type === 'prefs') {
      prefs = m.prefs || {};
      route();
    }
  });

  V.prefs().then((p) => {
    prefs = p;
    route();
  });
  // Витрину могли запустить позже: изредка проверяем связь, пока панель видна
  setInterval(() => {
    if (mode !== 'idle' && online === false && document.visibilityState === 'visible') route(true);
  }, 10000);
})();
