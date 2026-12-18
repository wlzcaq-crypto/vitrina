// Окно расширения: связь с Витриной, сегодняшние цифры, кому пора напомнить, настройки.
(async () => {
  const { h, icon } = V;
  const main = document.getElementById('main');
  const conn = document.getElementById('conn');
  document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version;

  const st = await V.send({ type: 'status' });
  const prefs = (await V.send({ type: 'prefs' })).prefs || {};
  main.replaceChildren();

  if (!st.ok) {
    conn.className = 'conn off';
    conn.textContent = 'не запущена';
    main.append(
      h('div', { class: 'note', html: '<b>Витрина не запущена.</b><br>Откройте программу на компьютере (Vitrina.exe или start.bat). Расширение найдёт её само, ничего настраивать не нужно.' }),
      h('button', { class: 'btn pri', onclick: () => location.reload() }, 'Проверить ещё раз'),
    );
    main.append(settings());
    return;
  }
  const p = st.ping;
  conn.className = 'conn ok';
  conn.textContent = 'на связи';
  conn.title = st.base;

  const cmp = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  };
  if (p.extVersion && cmp(p.extVersion, st.version) > 0)
    main.append(
      h('div', { class: 'note upd', html: `Есть новая версия расширения: <b>${V.esc(p.extVersion)}</b>. Запустите «Установить расширение.bat» в папке Витрины, затем нажмите кнопку ниже.` },
        h('div', { style: { marginTop: '8px' } }, h('button', { class: 'btn pri', onclick: () => V.send({ type: 'reload' }).then(() => window.close()) }, 'Перезапустить расширение'))),
    );

  main.append(
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', { text: V.num(p.addedToday) }), h('span', { text: 'добавлено сегодня' })),
      h('div', { class: 'stat' }, h('b', { text: V.num(p.sentToday) }), h('span', { text: 'написали сегодня' })),
      h('div', { class: 'stat' }, h('b', { text: V.num(p.total) }), h('span', { text: 'всего в базе' })),
    ),
  );

  // кому пора напомнить
  const dueBox = h('div');
  main.append(dueBox);
  if (p.due) {
    const r = await V.api('/api/ext/due');
    const list = r.ok ? r.data.leads : [];
    dueBox.append(h('h3', {}, 'Пора напомнить ', h('span', { class: 'n', text: list.length })));
    const box = h('div', { class: 'due' });
    for (const l of list) {
      const links = V.chatLinks(l, prefs);
      box.append(
        h('div', { class: 'di' },
          h('div', { class: 't' }, h('b', { text: l.name }), h('span', { text: `писали ${V.ago(l.lastTouchAt)}${l.city ? ' · ' + l.city : ''}` })),
          ...links.map((c) => h('button', { class: `ch ${c.ch}`, title: `Открыть ${c.name}: текст напоминания подставится`, html: icon[c.ch](16), onclick: () => openChat(l, c) })),
          h('button', { class: 'ch app', title: 'Открыть в Витрине', html: icon.ext(14), onclick: () => V.openApp(`#/crm?lead=${l.id}&tab=msg`).then(() => window.close()) }),
        ),
      );
    }
    dueBox.append(box);
  } else dueBox.append(h('div', { class: 'muted', text: 'Напоминать сейчас некому.' }));

  main.append(
    h('div', { class: 'row' },
      h('button', { class: 'btn pri', onclick: () => V.openApp('').then(() => window.close()) }, 'Открыть Витрину'),
      h('button', { class: 'btn', onclick: () => V.openApp('#/crm?due=1').then(() => window.close()) }, 'Воронка'),
    ),
    h('div', { class: 'kbd', html: '<b>Alt+Shift+V</b> на карте: добавить карточку или забрать выдачу' }),
    settings(),
  );

  async function openChat(l, c) {
    let url = c.url;
    if (c.ch === 'wa' && prefs.waPrefill !== false) {
      const k = await V.api(`/api/ext/lead/${l.id}/kit`);
      if (k.ok) url = V.chatLinks(l, prefs, k.data.messages[k.data.prefer]).find((x) => x.ch === 'wa')?.url || url;
    }
    await V.open(url, { pending: { leadId: l.id, ch: c.ch }, reuse: c.ch });
    window.close();
  }

  function settings() {
    const opt = (key, title, hint) => {
      const cb = h('input', { type: 'checkbox', class: 'sw' });
      cb.checked = key in prefs ? !!prefs[key] : !['waApp', 'tgApp'].includes(key);
      cb.addEventListener('change', () => V.send({ type: 'setPrefs', prefs: { [key]: cb.checked } }).then((r) => Object.assign(prefs, r.prefs)));
      return h('label', { class: 'opt' }, h('span', {}, title, hint ? h('small', { text: hint }) : null), cb);
    };
    return h('details', {},
      h('summary', {}, 'Настройки'),
      h('div', { class: 'opts' },
        opt('panel', 'Панель на картах', 'Яндекс Карты и 2ГИС'),
        opt('badges', 'Значки в списке выдачи', 'потенциал, «в базе», «ЧС» у названий'),
        opt('chat', 'Помощник в мессенджерах', 'WhatsApp Web, Telegram Web, VK, MAX'),
        opt('waPrefill', 'Подставлять текст в WhatsApp', 'чат откроется сразу с сообщением'),
        opt('waApp', 'WhatsApp в приложении', 'вместо web.whatsapp.com (помощника там нет)'),
        opt('tgApp', 'Telegram в приложении', 'вместо web.telegram.org (помощника там нет)'),
      ),
      h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn', onclick: () => V.send({ type: 'reload' }).then(() => window.close()) }, 'Перезапустить расширение')),
    );
  }
})();
