// Рабочие экраны Telegram-бота: «Писать по очереди», «Сообщения», история, напоминание, закреп,
// сумма сделки, удаление и добавление заведения. Одни и те же экраны показывают программа
// (lib/tgbot.js) и бот на Vercel, когда компьютер выключен (lib/hubtg.js).
//
// ВАЖНО: botWork выкладывается в Vercel как текст (toString), поэтому внутри нельзя ссылаться
// ни на что снаружи: только на параметр D и глобальные Date/JSON.
//
// D: items() все строки списка (li + i), filter(f) строки под фильтром, card(id) карточка (lc) или null,
//    apply(id, change) записать правку → { ok, id, error }, prompt(kind, id, text) спросить текстом,
//    show([text, kb]) или show(['l', id]) показать экран или карточку, noise сколько первых открытий
//    демо не считать интересом, statuses, icons, labels, tz, note() приписка внизу (копия базы и т.п.).
// Первые открытия демо случаются сами, пока сайт создаётся и проверяется: интересом клиента их не считаем.
export const OPEN_NOISE = 3;

export function botWork(D) {
  const DAY = 864e5, PAGE = 8, URL_MAX = 2000, TEXT_MAX = 2600;
  const CH = { tg: 'Telegram', wa: 'WhatsApp', max: 'MAX', vk: 'ВКонтакте' };
  const B = (text, data) => ({ text, callback_data: data });
  const U = (text, url) => ({ text, url });
  const HOME = [B('🏠 Меню', 'm')];
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cut = (s, n) => { const a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
  const stName = (id) => (D.statuses.find((x) => x.id === id) || {}).name || id;
  const icon = (id) => D.icons[id] || '•';
  const fmt = (t, time) => {
    const o = { day: 'numeric', month: 'short' };
    if (time) { o.hour = '2-digit'; o.minute = '2-digit'; }
    if (D.tz) o.timeZone = D.tz;
    return new Date(t).toLocaleString('ru-RU', o);
  };
  const chName = (ch) => String(ch || '').split('+').map((x) => CH[x]).filter(Boolean).join(' + ');
  const foot = () => { const n = D.note(); return n ? '\n\n' + n : ''; };
  const gone = ['Этого заведения уже нет в базе.', [HOME]];

  // ───────── кому писать ─────────

  const isDue = (x) => !!x.f && x.f <= Date.now();
  // порядок: сначала кому пора напомнить, потом новые; внутри свежие сверху. g запоминаем в кнопке,
  // потому что после «Написал» заведение меняет группу, а место в очереди терять нельзя
  // открыли демо после нашего сообщения и ещё не ответили; самые первые открытия случайные, их не считаем
  // cv: визит, где человек сам листал демо уже после нашего сообщения, тут счёт открытий не важен
  const seenAt = (x) => Math.max((x.o || 0) > D.noise ? x.lo || 0 : 0, x.cv || 0);
  const interest = (x) => x.s === 'sent' && seenAt(x) > Math.max(0, ...(x.tt || [])) && Date.now() - seenAt(x) < 14 * DAY;
  // очередь с выбранным мессенджером: «all.max», во все сразу: «all.any»; без точки мессенджер ещё не спрашивали
  const base = (f) => String(f).split('.')[0];
  const chan = (f) => { const c = String(f).split('.')[1]; return CH[c] ? c : ''; };
  const has = (x, c) => !c || x.mg === undefined || String(x.mg).split(',').includes(c);
  const group = (x, f) => (base(f) === 'top' ? (interest(x) ? 0 : 1) : isDue(x) ? 0 : 1);
  const cmp = (a, ga, b, gb) => ga - gb || (b.ca || 0) - (a.ca || 0) || (String(a.i) < String(b.i) ? -1 : String(a.i) > String(b.i) ? 1 : 0);
  async function queue(f) {
    const c = chan(f);
    return (await everyone(base(f))).filter((x) => has(x, c));
  }
  async function everyone(f) {
    // «Кому писать первым»: открывали демо, но молчат, и те, кому пора напомнить
    if (f === 'top') return (await D.items()).filter((x) => x.m !== 0 && (interest(x) || isDue(x))).sort((a, b) => cmp(a, group(a, f), b, group(b, f)));
    // в «Горячих», «Ответили» и «Закреплённых» человек уже выбрал, с кем говорить; в остальных только те, кому пора
    const any = f === 'hot' || f === 'replied' || f === 'pinned';
    return (await D.filter(f))
      .filter((x) => x.m !== 0 && (any ? x.s !== 'rejected' : isDue(x) || ['new', 'work', 'demo'].includes(x.s)))
      .sort((a, b) => cmp(a, group(a, f), b, group(b, f)));
  }

  /** Ссылки на чаты берём из готового блока контактов карточки: он уже знает, где номер, а где ник. */
  function ways(l) {
    const get = (k) => {
      const m = String(l.ct || '').match(new RegExp('^\\(' + k + ': (.+)\\)$', 'm'));
      if (!m || m[1] === 'нет') return null;
      const byPhone = / · по номеру$/.test(m[1]);
      return { v: m[1].replace(/ · по номеру$/, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), byPhone };
    };
    const w = { wa: get('WH'), tg: get('TG'), vk: get('VK'), max: get('MAX') };
    if (!w.wa && !l.ct && l.wa) w.wa = { v: 'https://wa.me/' + l.wa };
    if (!w.tg && !l.ct && l.tg) w.tg = { v: 'https://t.me/' + (/^\+?\d{10,}$/.test(l.tg) ? '+' + String(l.tg).replace(/\D/g, '') : l.tg) };
    return w;
  }
  function wayButtons(l, text, only) {
    const w = ways(l), rows = [], row = [];
    if (only) for (const k of Object.keys(w)) if (k !== only) w[k] = null;
    const q = text ? '?text=' + encodeURIComponent(text) : '';
    const add = (x, name, withText) => {
      if (!x || !/^https:\/\/[^\s]+$/.test(x.v)) return;
      const full = withText && q && !x.v.includes('?') ? x.v + q : x.v;
      row.push(U(name + (x.byPhone ? ' (по номеру)' : ''), full.length <= URL_MAX ? full : x.v));
    };
    add(w.wa, '💬 WhatsApp', true);
    add(w.tg, '✈️ Telegram', true);
    add(w.vk, '🔵 ВК', false);
    add(w.max, '🟣 MAX', false);
    for (let i = 0; i < row.length; i += 2) rows.push(row.slice(i, i + 2));
    return { rows, max: w.max && !/^https:/.test(w.max.v) ? w.max.v : '' };
  }

  function drafts(l) {
    const dr = l.dr || {};
    const keys = Object.keys(D.labels).filter((k) => !k.startsWith('r_') && k !== 'followup' && typeof dr[k] === 'string' && dr[k].trim());
    // уже писали: первым напоминание; первое сообщение второй раз само не предлагаем
    if (l.t) return dr.followup ? ['followup'].concat(keys) : [];
    const last = keys.indexOf(l.lv);
    return last > 0 ? [l.lv].concat(keys.filter((k) => k !== l.lv)) : keys;
  }

  async function queueItem(f, x, v, left, head, undo) {
    const l = x && (await D.card(x.i));
    if (!l) return gone;
    const g = group(x, f), id = x.i;
    const lines = [];
    if (head) lines.push(head, '');
    lines.push('▶️ <b>' + esc(l.n || 'без названия') + '</b>' + (left ? ' · ' + (chan(f) ? CH[chan(f)] + ', ' : '') + 'в очереди ' + left : ''));
    const sub = [l.k, l.c, l.r ? '⭐ ' + l.r + (l.rv ? ' (' + l.rv + ')' : '') : '', l.pr].filter(Boolean).join(' · ');
    if (sub) lines.push('<i>' + esc(sub) + '</i>');
    lines.push(icon(l.s) + ' ' + esc(stName(l.s)) + (l.t ? ' · писали ' + l.t + (l.lt ? ', последний ' + fmt(l.lt) : '') : ''));
    if (interest(x)) lines.push('👀 Открывали демо ' + fmt(seenAt(x), true) + ', но не ответили');
    if ((l.p || []).length) lines.push('📞 ' + esc(l.p.slice(0, 2).join(', ')));
    if (l.rp && l.rp[2]) lines.push('💬 Ответ: <i>' + esc(cut(l.rp[2], 300)) + '</i>');
    if (l.no) lines.push('📝 ' + esc(cut(l.no, 200)));

    const keys = l.s === 'replied' || l.s === 'deal' ? [] : drafts(l);
    v = keys.length ? (Number(v) || 0) % keys.length : 0;
    const key = keys[v] || '';
    const body = key ? l.dr[key] : '';
    const w = wayButtons(l, body, chan(f));
    if (w.max) lines.push('🟣 MAX: <code>' + esc(w.max) + '</code> (вставьте в «Найти по номеру»)');
    if (body) {
      const long = Array.from(body).length > TEXT_MAX;
      lines.push('', '<i>' + esc(D.labels[key]) + '. Нажмите на текст, чтобы скопировать' + (long ? ' (начало, целиком в «Тексты и ответы»)' : '') + ':</i>', '<code>' + esc(cut(body, TEXT_MAX)) + '</code>');
    } else if (l.s === 'replied') lines.push('', 'Заведение уже ответило. Готовые реплики в «Тексты и ответы».');
    else lines.push('', l.t ? 'Текст напоминания появится, когда включится компьютер.' : 'Готового текста пока нет: он появится после синхронизации с программой.');

    const pos = f + ':' + id + ':' + g;
    const kb = w.rows.slice();
    if (!kb.length && !w.max) lines.push('', chan(f) ? 'Чата в ' + CH[chan(f)] + ' здесь нет, нажмите «Пропустить».' : 'Чатов нет, можно только позвонить.');
    kb.push([B('✅ Написал, дальше', 'wt:' + pos + ':' + v)]);
    kb.push([B('⏭ Пропустить', 'wq:' + pos), B('⛔ Отказ', 'wr:' + pos)]);
    const more = [B('📇 Карточка', 'l:' + id)];
    if (keys.length > 1) more.unshift(B('🔄 Другой текст', 'wv:' + pos + ':' + (v + 1)));
    else if (!keys.length) more.unshift(B('✍️ Тексты и ответы', 'bm:' + id));
    kb.push(more);
    if (undo) kb.push([undo]);
    kb.push([B('🔀 Мессенджер', 'wq:' + base(f))].concat(HOME));
    return [lines.join('\n') + foot(), kb];
  }

  /** С чего начинается очередь: в какой мессенджер пишем. */
  async function pickChannel(f) {
    const all = await everyone(f);
    if (!all.length) return ['👌 Писать больше некому.' + foot(), [[B('📇 База', 'L:all:0')].concat(HOME)]];
    const b = (c, name) => B(name + ' · ' + all.filter((x) => has(x, c)).length, 'wq:' + f + '.' + (c || 'any'));
    return ['▶️ <b>Писать по очереди</b>\n\nВ каком мессенджере? Покажу только тех, у кого он есть. Остальных просто пропущу, с ними ничего не случится.\n\n<i>Если мессенджер ещё не проверен, считаю по мобильному номеру.</i>' + foot(), [
      [b('max', '🟣 MAX'), b('tg', '✈️ Telegram')],
      [b('vk', '🔵 ВК'), b('wa', '💬 WhatsApp')],
      [b('', '📨 Все сразу')],
      [B('⬅️ Назад', 'mw')].concat(HOME),
    ]];
  }

  /** Следующее заведение после (id, g); без id с начала. */
  async function queueNext(f, id, g, head, undo) {
    const list = await queue(f);
    const last = id && (await D.items()).find((x) => String(x.i) === String(id));
    const rest = last ? list.filter((x) => String(x.i) !== String(id) && cmp(last, Number(g) || 0, x, group(x, f)) < 0) : list;
    while (rest.length) {
      // копия базы от прежней версии не знает мессенджеров заведения: смотрим в самой карточке
      const l = chan(f) && rest[0].mg === undefined && (await D.card(rest[0].i));
      if (!l || ways(l)[chan(f)]) return queueItem(f, rest[0], 0, rest.length, head, undo);
      list.splice(list.indexOf(rest[0]), 1);
      if (rest !== list) rest.shift();
    }
    const skipped = list.length, others = chan(f) ? (await everyone(base(f))).length - skipped : 0;
    const kb = [];
    if (skipped) kb.push([B('🔄 Пройти оставшихся · ' + skipped, 'wq:' + base(f) + '.' + (chan(f) || 'any'))]);
    if (others) kb.push([B('🔀 Другой мессенджер', 'wq:' + base(f))]);
    if (undo) kb.push([undo]);
    kb.push([B('📇 База', 'L:all:0')].concat(HOME));
    return [(head ? head + '\n\n' : '') + (skipped ? 'Очередь дошла до конца. Ещё остались: ' + skipped + '.' : '👌 ' + (chan(f) ? CH[chan(f)] + ': п' : 'П') + 'исать больше некому.') + (others ? '\nБез ' + CH[chan(f)] + ': ' + others + '. Они остались на своих местах.' : '') + foot(), kb];
  }

  /** Утренний список: кому писать первым, с готовым текстом. Некому: null. */
  async function digest() {
    const list = await queue('top');
    if (!list.length) return null;
    const opened = list.filter(interest).length, kb = [];
    const lines = ['☀️ <b>Кому написать первым</b>', [opened && 'открывали демо и молчат: ' + opened, list.length - opened && 'пора напомнить: ' + (list.length - opened)].filter(Boolean).join(', ')];
    let size = lines.join('\n').length;
    for (const x of list.slice(0, 5)) {
      const l = await D.card(x.i);
      if (!l) continue;
      const key = l.s === 'replied' ? '' : drafts(l)[0];
      // текст целиком или никак: обрезанный легко отправить клиенту по ошибке
      const body = key && l.dr[key].length <= 500 ? '\n<code>' + esc(l.dr[key]) + '</code>' : '';
      const block = '<b>' + (kb.length + 1) + '. ' + esc(cut(l.n, 60)) + '</b>\n' + (interest(x) ? '👀 открывали демо ' + fmt(seenAt(x), true) : '🔁 пора напомнить' + (l.lt ? ', писали ' + fmt(l.lt) : '')) + body;
      if (size + block.length > 3600) break;
      size += block.length + 2;
      lines.push('', block);
      kb.push([B('▶️ ' + cut(l.n, 40), 'wv:top:' + x.i + ':' + group(x, 'top') + ':0')]);
    }
    if (list.length > kb.length) lines.push('', 'И ещё ' + (list.length - kb.length) + ' в очереди.');
    kb.push([B('▶️ Писать по очереди · ' + list.length, 'wq:top')], HOME);
    return [lines.join('\n'), kb];
  }

  // ───────── сообщения ─────────

  const KIND = { all: 'Все', rp: '💬 Ответы', iq: '📥 Заявки', op: '👀 Открытия' };
  async function feed(kind, page) {
    if (!KIND[kind]) kind = 'all';
    const rows = [];
    for (const x of await D.items()) {
      if (x.rp && kind !== 'iq' && kind !== 'op') rows.push({ at: x.rp[0], x, i: '💬', t: x.rp[2], w: chName(x.rp[1]) });
      if (x.ia && kind !== 'rp' && kind !== 'op') rows.push({ at: x.ia, x, i: '📥', t: x.il, w: 'заявка с демо' });
      if (seenAt(x) && kind !== 'rp' && kind !== 'iq') rows.push({ at: seenAt(x), x, i: '👀', t: '', w: 'открывали демо' + (x.o ? ', всего ' + x.o : '') });
    }
    rows.sort((a, b) => b.at - a.at);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    page = Math.min(Math.max(0, Number(page) || 0), pages - 1);
    const part = rows.slice(page * PAGE, page * PAGE + PAGE);
    const lines = ['💬 <b>Сообщения</b>' + (pages > 1 ? ' · стр. ' + (page + 1) + ' из ' + pages : '')];
    for (const r of part) lines.push('', r.i + ' <b>' + esc(cut(r.x.n, 50)) + '</b>\n' + fmt(r.at, true) + (r.w ? ' · ' + r.w : '') + (r.t ? '\n<i>' + esc(cut(r.t, 90)) + '</i>' : ''));
    if (!part.length) lines.push('', 'Пока пусто. Здесь появятся ответы заведений, заявки с демо и открытия демо.');
    const kb = part.map((r) => [B(r.i + ' ' + cut(r.x.n, 40), 'hi:' + r.x.i)]);
    const nav = [];
    if (page) nav.push(B('◀️', 'fd:' + kind + ':' + (page - 1)));
    if (page + 1 < pages) nav.push(B('▶️', 'fd:' + kind + ':' + (page + 1)));
    if (nav.length) kb.push(nav);
    const tabs = Object.keys(KIND).map((k) => B(k === kind ? '· ' + KIND[k] + ' ·' : KIND[k], 'fd:' + k + ':0'));
    kb.push(tabs.slice(0, 2), tabs.slice(2), HOME);
    return [lines.join('\n') + foot(), kb];
  }

  async function history(id) {
    const l = await D.card(id);
    if (!l) return gone;
    const lines = ['💬 <b>' + esc(l.n) + '</b>', icon(l.s) + ' ' + esc(stName(l.s))];
    if (l.rp) lines.push('', '💬 <b>Ответили</b> ' + fmt(l.rp[0], true) + (chName(l.rp[1]) ? ' · ' + chName(l.rp[1]) : ''), '<i>' + esc(l.rp[2] || 'без текста') + '</i>');
    for (const q of l.iqs || []) lines.push('', '📥 <b>Заявка с демо</b> ' + fmt(q[0], true), '<i>' + esc(q[1]) + '</i>');
    if (l.lo) lines.push('', '👀 Последнее открытие демо: ' + fmt(l.lo, true) + (l.o ? ', всего ' + l.o : ''));
    if ((l.hs || []).length) {
      lines.push('', '📨 <b>Мы писали</b>');
      for (const h of l.hs) lines.push('• ' + fmt(h[0], true) + [chName(h[1]), D.labels[h[2]]].filter(Boolean).map((x) => ' · ' + esc(x)).join(''));
    } else if (l.t) lines.push('', '📨 Мы писали: ' + l.t + (l.lt ? ', последний ' + fmt(l.lt) : ''));
    if (lines.length === 2) lines.push('', 'Переписки пока нет.');
    const kb = wayButtons(l, '').rows;
    kb.push([B('✍️ Тексты и ответы', 'bm:' + id), B('🏷 Статус', 'S:' + id)]);
    kb.push([B('📇 Карточка', 'l:' + id), B('💬 Сообщения', 'fd:all:0')]);
    return [lines.join('\n') + foot(), kb];
  }

  // ───────── клиент на демо ─────────

  const BLOCK = { tour: 'показ сайта целиком', edit: 'сами меняли сайт', price: 'цена и срок сайта', more: 'что ещё можно добавить', ai: 'проба консультанта', exai: 'пример консультанта', exbook: 'пример онлайн-записи', excart: 'пример заказа', exmaps: 'пример карточки на картах', exstat: 'пример счётчика', services: 'услуги и цены', booking: 'запись', gallery: 'фото', contacts: 'контакты', rating: 'отзывы', about: 'о заведении', features: 'преимущества', steps: 'как всё проходит', top: 'первый экран' };
  const MAIN = ['edit', 'price', 'more', 'ai', 'exai', 'exbook', 'excart', 'exmaps', 'exstat', 'tour']; // открывали сами, это важнее времени
  function spent(sec) {
    const m = Math.floor(sec / 60), r = sec % 60;
    return [m ? m + ' мин' : '', r || !m ? r + ' сек' : ''].filter(Boolean).join(' ');
  }
  const looked = (p) => Object.keys(p || {}).filter((k) => BLOCK[k] && (MAIN.includes(k) || p[k] >= 3))
    .sort((a, b) => (MAIN.indexOf(b) >= 0) - (MAIN.indexOf(a) >= 0) || p[b] - p[a]);
  /** Что написать после визита. О том, что визит видно, клиенту не говорим: это отпугивает. */
  function visitText(p, l) {
    const k = looked(p).find((x) => !['top', 'about', 'features', 'steps', 'rating', 'tour'].includes(x));
    if (l.s === 'rejected') return 'Здравствуйте! Сайт для вас я пока не убираю. Если решите вернуться к нему, напишите, что поменять, и покажу готовый вариант.';
    return {
      price: 'Здравствуйте! Если есть вопросы по цене и срокам сайта, задавайте, отвечу сразу. Начать можно с ваших фото и списка услуг.',
      more: 'Здравствуйте! К сайту можно добавить и другие вещи, например консультанта, который сам отвечает посетителям. Рассказать, что из этого подойдёт вам?',
      ai: 'Здравствуйте! На сайт можно поставить консультанта, который сам отвечает на вопросы посетителей. Показать, как он ответит про ваши услуги?',
      exai: 'Здравствуйте! На сайт можно поставить консультанта, который сам отвечает на вопросы посетителей. Показать, как он ответит про ваши услуги?',
      exbook: 'Здравствуйте! К сайту можно подключить онлайн-запись с напоминаниями. Вы уже пользуетесь YCLIENTS или DIKIDI или начнём с нуля?',
      excart: 'Здравствуйте! На сайте можно принимать заказы, они будут приходить вам в мессенджер. Вам нужна доставка, самовывоз или и то и другое?',
      exmaps: 'Здравствуйте! Вместе с сайтом могу оформить карточку на картах: фото, услуги, цены и ссылка на сайт. Сделать?',
      exstat: 'Здравствуйте! К сайту можно поставить счётчик: будет видно, сколько людей зашло и сколько оставили заявку. Добавить?',
      services: 'Здравствуйте! Цены на сайте стоят примерные. Пришлите актуальный список, поправлю сегодня и покажу, как будет выглядеть.',
      booking: 'Здравствуйте! Заявки с сайта могут приходить вам в WhatsApp или в Telegram. Куда удобнее? Настрою и покажу на примере.',
      gallery: 'Здравствуйте! Фото на сайте легко поменять. Пришлите 5–6 своих, поставлю и покажу, как с ними смотрится.',
      contacts: 'Здравствуйте! Проверьте, пожалуйста, адрес, телефон и часы работы на сайте. Если что-то не так, поправлю сегодня.',
    }[k] || 'Здравствуйте! Как вам сайт? Если хочется что-то поменять, напишите, поправлю и покажу новый вариант.';
  }
  function writeRows(l, id, text, lines) {
    const w = wayButtons(l, text), ph = (l.p || [])[0];
    if (ph) lines.push('📞 ' + esc(ph));
    if (w.max) lines.push('🟣 MAX: <code>' + esc(w.max) + '</code> (вставьте в «Найти по номеру»)');
    lines.push('', '<i>Готовый текст, нажмите, чтобы скопировать:</i>', '<code>' + esc(text) + '</code>');
    return w.rows.concat([[B('✅ Написал', 'tc:' + id), B('📇 Карточка', 'l:' + id)]]);
  }
  /** x: визит из api/e.js { on, n, city, d, p, st }. */
  function visitScreen(id, l, x) {
    const what = looked(x.p).slice(0, 4).map((k) => BLOCK[k]);
    const lines = [(x.on ? '🟢 <b>Сейчас на демо: «' : '👀 <b>Заходили на демо: «') + esc(l.n) + '»</b>'];
    const sub = [x.n > 1 ? 'тот же человек, заход № ' + x.n : '', x.city, x.d ? (x.on ? 'уже ' : 'пробыли ') + spent(x.d) : ''].filter(Boolean);
    if (sub.length) lines.push(esc(sub.join(' · ')));
    if (what.length) lines.push((x.on ? 'Смотрят: ' : 'Смотрели: ') + what.join(', '));
    if (x.st) lines.push('Вид сайта: ' + esc(x.st));
    if (!l.t) lines.push('⚠️ Вы этому заведению ещё не писали. Возможно, это ваш собственный просмотр.');
    const kb = l.t ? writeRows(l, id, visitText(x.p, l), lines) : [[B('📇 Карточка', 'l:' + id)]];
    return [lines.join('\n'), kb];
  }
  function wantScreen(id, l, ev, x) {
    const lines = ['🔥 <b>Хотят такой сайт: «' + esc(l.n) + '»</b>', esc(ev.text)];
    if (x.d) lines.push('На сайте ' + spent(x.d) + (looked(x.p).length ? ', смотрели: ' + looked(x.p).slice(0, 3).map((k) => BLOCK[k]).join(', ') : ''));
    const kb = writeRows(l, id, 'Здравствуйте! Вижу вашу заявку на сайт. Чтобы начать, нужны ваши фото, список услуг с ценами и логотип, если есть. Когда удобно обсудить детали?', lines);
    return [lines.join('\n'), kb];
  }

  /** Владелец сам меняет демо кнопкой «Редактировать». x: { on, e: [[путь, было, стало]], c: цвет, ph: своих фото, st, city }. */
  function editScreen(id, l, x) {
    const L = { name: 'Название', tagline: 'Заголовок', sub: 'Подзаголовок', address: 'Адрес', phone: 'Телефон', cta: 'Кнопка', about: 'О заведении', hours: 'Часы работы', features: 'Преимущества', steps: 'Шаги' };
    const S = { name: 'Услуга', desc: 'Описание услуги', price: 'Цена' };
    const lab = (p) => { const k = String(p).split('.'); return k[0] === 'services' ? S[k[2]] || 'Услуга' : L[k[0]] || 'Текст'; };
    const n = (x.e || []).length + (x.c ? 1 : 0) + (x.ph || 0);
    const lines = [(x.on ? '✏️ <b>Прямо сейчас меняет сайт: «' : '✏️ <b>Менял сайт под себя: «') + esc(l.n) + '»</b>'];
    const sub = [x.city, x.st ? 'вид «' + x.st + '»' : '', n ? 'правок: ' + n : 'всё вернул как было'].filter(Boolean);
    lines.push(esc(sub.join(' · ')), '');
    for (const [p, a, b] of (x.e || []).slice(0, 8)) lines.push('<b>' + lab(p) + '</b>: ' + esc(cut(a, 90)) + ' → ' + (b ? '<b>' + esc(cut(b, 120)) + '</b>' : 'убрал'));
    if ((x.e || []).length > 8) lines.push('…и ещё ' + (x.e.length - 8));
    if (x.c) lines.push('Поменял цвета сайта');
    if (x.ph) lines.push('Примерил свои фото: ' + x.ph + '. Сами снимки остались у него, попросите прислать.');
    lines.push('', 'Перенести правки в демо можно в программе, в карточке заведения.');
    if (!l.t) lines.push('⚠️ Вы этому заведению ещё не писали. Возможно, это ваш собственный просмотр.');
    const kb = l.t ? writeRows(l, id, 'Здравствуйте! Получил ваши правки по сайту, внесу их и пришлю обновлённый вариант.' + (x.ph ? ' Пришлите, пожалуйста, фото, которые вы примеряли.' : ' Если есть свои фото, пришлите, поставлю сразу и их.'), lines) : [[B('📇 Карточка', 'l:' + id)]];
    return [lines.join('\n'), kb];
  }

  // ───────── напоминание ─────────

  /** 9 утра через n дней по часам пользователя. */
  function morning(n) {
    const now = Math.floor(Date.now() / 1000) * 1000;
    const loc = D.tz ? new Date(new Date(now).toLocaleString('en-US', { timeZone: D.tz })) : new Date(now);
    const d = new Date(loc.getTime());
    d.setDate(d.getDate() + n);
    d.setHours(9, 0, 0, 0);
    return d.getTime() - (loc.getTime() - now);
  }
  async function remindScreen(id) {
    const l = await D.card(id);
    if (!l) return gone;
    const t = (name, n) => B(name, 'rs:' + id + ':' + n);
    const kb = [[t('Завтра', 1), t('Через 3 дня', 3)], [t('Через неделю', 7), t('Через 2 недели', 14)], [t('Через месяц', 30)]];
    if (l.rm) kb.push([t('Убрать напоминание', 0)]);
    kb.push([B('⬅️ К карточке', 'l:' + id)]);
    return ['⏰ <b>' + esc(l.n) + '</b>\nКогда напомнить? Заведение появится в «Пора написать», а утром придёт сводка.' + (l.f ? '\n\nСейчас: ' + fmt(l.f) : ''), kb];
  }

  // ───────── добавить заведение ─────────

  function parseLead(text) {
    const out = { name: '', phone: '', tg: '', vk: '', city: '', notes: '' };
    const rest = [];
    for (const raw of String(text).split(/[\n,;]+/)) {
      const s = raw.trim();
      const dg = s.replace(/\D/g, '');
      const tg = s.match(/^@(\w{4,32})$/) || s.match(/^(?:https?:\/\/)?t\.me\/(\w{4,32})\/?$/i);
      if (!s) continue;
      if (!out.phone && dg.length >= 10 && dg.length <= 12 && /^[+\d\s()-]+$/.test(s)) out.phone = dg.length === 10 ? '7' + dg : dg.replace(/^8(?=\d{10}$)/, '7');
      else if (!out.tg && tg) out.tg = tg[1];
      else if (!out.vk && /^(https?:\/\/)?(www\.|m\.)?vk\.(com|ru|me)\//i.test(s)) out.vk = s.slice(0, 80);
      else rest.push(s);
    }
    out.name = (rest.shift() || '').slice(0, 80);
    out.city = (rest.shift() || '').slice(0, 40);
    out.notes = rest.join(', ').slice(0, 600);
    return out;
  }

  // ───────── кнопки и текст ─────────

  /** Наша кнопка: показывает экран и возвращает подпись (toast). Чужая: null. */
  async function handle(data) {
    const [cmd, a, b, c, d, e] = String(data).split(':');
    const back = async (r, ok) => { await D.show(['l', a]); return r.ok ? ok : r.error || 'Карточка не найдена'; };
    switch (cmd) {
      case 'wq': await D.show(b || String(a).includes('.') ? await queueNext(a, b, c) : await pickChannel(a || 'all')); return '';
      case 'wv': {
        const x = (await D.items()).find((y) => String(y.i) === b);
        await D.show(x ? await queueItem(a, x, d) : gone);
        return '';
      }
      case 'wt': case 'wr': {
        const l = await D.card(b);
        const no = cmd === 'wr';
        // двойное нажатие по той же кнопке: второй раз не записываем, просто идём дальше
        const twice = l && (no ? l.s === 'rejected' : Date.now() - (l.lt || 0) < 60000);
        const key = l && !no && l.s !== 'replied' && l.s !== 'deal' ? drafts(l)[Number(d) || 0] || '' : '';
        const r = !l ? { ok: false } : twice ? { ok: true } : await D.apply(b, no ? { status: 'rejected' } : { touch: 1, variant: key });
        if (!r.ok) { await D.show(await queueNext(a, b, c)); return r.error || 'Карточка не найдена'; }
        const undo = twice ? null : B('↩️ Отменить', 'wu:' + a + ':' + b + ':' + (no ? 'R' : 'T') + ':' + l.s);
        await D.show(await queueNext(a, b, c, (no ? '⛔ Отказ: ' : '✅ Записал: ') + '«' + esc(cut(l.n, 50)) + '»', undo));
        return '';
      }
      case 'wu': {
        const l = await D.card(b);
        // отменяем только то, что ещё в силе: вторая отмена ничего не портит
        const fresh = l && (c === 'R' ? l.s === 'rejected' : l.t && Date.now() - (l.lt || 0) < DAY);
        const r = fresh && D.statuses.some((x) => x.id === d) ? await D.apply(b, c === 'R' ? { status: d } : { untouch: 1, status: d }) : { ok: false, error: 'Уже отменено' };
        const x = (await D.items()).find((y) => String(y.i) === b);
        await D.show(x ? await queueItem(a, x, 0) : gone);
        return r.ok ? 'Отменил' : r.error;
      }
      case 'fd': await D.show(await feed(a, b)); return '';
      case 'hi': await D.show(await history(a)); return '';
      case 'sl': {
        const x = (await D.items()).find((y) => y.sl && y.sl === a);
        await D.show(x ? ['l', x.i] : gone);
        return '';
      }
      case 'rm': await D.show(await remindScreen(a)); return '';
      case 'rs': {
        const n = Math.min(90, Math.max(0, Math.round(Number(b)) || 0));
        const at = n ? morning(n) : 0;
        return back(await D.apply(a, { remind: at }), n ? 'Напомню ' + fmt(at) : 'Напоминание убрал');
      }
      case 'pn': {
        const l = await D.card(a);
        return back(l ? await D.apply(a, { pinned: !l.pi }) : { ok: false }, l && l.pi ? 'Открепил' : 'Закрепил');
      }
      case 'sm': {
        const l = await D.card(a);
        if (!l) { await D.show(gone); return ''; }
        await D.prompt('sum', a, '🤝 Напишите сумму сделки с «' + esc(l.n) + '» в рублях, например 15000. Статус станет «' + esc(stName('deal')) + '».');
        return '';
      }
      case 'ad':
        await D.prompt('add', '', '➕ Напишите заведение одним сообщением: название, телефон, @ник или ссылка ВК, город, заметка. Обязательно только название.\n\nНапример:\n<code>Кофейня Пятница, +7 999 123-45-67, Москва, просил набрать в среду</code>');
        return '';
      default: return null;
    }
  }

  /** Ответ на наш вопрос (sum, add). Чужой вопрос: false. */
  async function answer(wait, text) {
    if (wait.kind === 'sum') {
      const sum = Number(String(text).replace(/[\s\u00a0₽]|руб\.?|р\.?$/gi, ''));
      if (!Number.isInteger(sum) || sum <= 0 || sum > 1e8) { await D.prompt('sum', wait.id, 'Нужно число в рублях, например 15000.'); return true; }
      const r = await D.apply(wait.id, { status: 'deal', sum });
      await D.show(r.ok ? ['l', wait.id] : [esc(r.error || 'Карточка не найдена'), [HOME]]);
      return true;
    }
    if (wait.kind === 'add') {
      const x = parseLead(text);
      if (!x.name) { await D.prompt('add', '', 'Не вижу названия. Напишите, например: Кофейня Пятница, +7 999 123-45-67'); return true; }
      const r = await D.apply('', { add: x });
      await D.show(r.ok ? ['l', r.id] : [esc(r.error || 'Не получилось добавить'), [HOME]]);
      return true;
    }
    return false;
  }

  return { handle, answer, queue, digest, visitScreen, wantScreen, editScreen };
}

/** Когда напомнить: заданное вручную (если после него не писали), иначе обычный срок повторного сообщения. */
export function remindAt(lead, auto) {
  const t = lead.touches || [];
  const r = lead.remind;
  if (r?.at && !['deal', 'rejected'].includes(lead.status) && (r.set || 0) > (t[t.length - 1]?.at || 0)) return r.at;
  return auto || 0;
}
