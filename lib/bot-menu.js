// Меню бота: главный экран, разделы, «Что запущено», навигатор по кнопкам и кнопки карточки заведения.
// Одно и то же меню показывают программа (lib/tgbot.js) и бот на Vercel, когда компьютер выключен (lib/hubtg.js).
//
// ВАЖНО: botMenu и botPaint выкладываются в Vercel как текст (toString), поэтому внутри нельзя ссылаться
// ни на что снаружи: только на параметр D и глобальные Date/JSON.
//
// D: on компьютер на связи, items() строки списка (li + i), queue('all'|'top') кому писать, card(id) карточка (lc) или null,
//    jobs() что идёт или ждёт: [{ t, d?, p?, wait?, bad?, kb? }], show([text, kb]), note() приписка внизу,
//    info() → { version, update, users, author, tz, pcAt }, statuses, icons, noise.
export function botMenu(D) {
  const DAY = 864e5;
  const B = (text, data) => ({ text, callback_data: data });
  const HOME = [B('🏠 Меню', 'm')];
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cut = (s, n) => { const a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
  const plural = (n, a, b, c) => { const m = n % 100, k = m % 10; return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; };
  const num = (label, n) => label + (n ? ' · ' + n : '');
  const foot = () => { const n = D.note(); return n ? '\n\n' + n : ''; };
  const later = D.on ? '' : '🕓 '; // сделает программа, когда компьютер включится

  // Названия кнопок в одном месте: навигатор рассказывает ровно про те, что на экране
  const N = {
    write: '✍️ Написать клиентам', inbox: '💬 Сообщения', search: '🔍 Найти заведения', base: '📇 База', demo: '🎨 Сделать демо', orders: '📦 Заказы',
    stats: '📊 Статистика', run: '⏳ Что запущено', set: '⚙️ Настройки', pc: '💻 Компьютер', help: '❓ Что делает каждая кнопка',
    queue: '▶️ Писать по очереди', top: '☀️ Кому написать первым', reply: '🤖 Ответ клиенту', auto: '📨 Авторассылка',
    all: '📇 Все', due: '🔁 Пора напомнить', hot: '🔥 Горячие', sent: '📁 Лиды', live: '🖥 С демо', pinned: '📌 Закреплённые', st: '🏷 По статусу', find: '🔎 Найти в базе', add: '➕ Добавить своё',
    texts: '✍️ Готовые тексты', wrote: '✅ Написал', status: '🏷 Статус', remind: '⏰ Напомнить', dv: '🎨 Демо и видео', order: '📦 Заказ, счёт', more: '⋯ Ещё',
  };

  // ───────── цифры ─────────

  async function counts() {
    const items = await D.items(), now = Date.now(), c = { total: items.length, by: {}, due: 0, hot: 0, opens: 0, news: 0, live: 0, pinned: 0, sent: 0, wrote: 0, replied: 0, orders: 0, week: 0 };
    for (const x of items) {
      c.by[x.s] = (c.by[x.s] || 0) + 1;
      if (x.f && x.f <= now) c.due++;
      if (x.h) c.hot++;
      if (x.lo && x.o > D.noise && now - x.lo < DAY) c.opens++;
      if (x.ni) c.news++;
      if (x.d) c.live++;
      if (x.pi) c.pinned++;
      if (x.au & 2) c.sent++;
      if (['sent', 'replied', 'deal', 'rejected'].includes(x.s)) c.wrote++;
      if (['replied', 'deal'].includes(x.s)) c.replied++;
      if (x.or || x.s === 'deal') c.orders++;
      if (now - (x.ca || 0) < 7 * DAY) c.week++;
    }
    return c;
  }
  /** Одна строка о том, что идёт: для главного экрана. */
  const short = (jobs) => (jobs.length ? cut(jobs[0].t, 60) + (jobs.length > 1 ? ' и ещё ' + (jobs.length - 1) : '') : '');

  // ───────── экраны ─────────

  async function main() {
    const [c, jobs, i] = [await counts(), await D.jobs(), await D.info()];
    const lines = ['🏪 <b>Витрина</b>' + (i.version ? ' ' + esc(i.version) : ''), D.on ? '🟢 Компьютер включён' : D.note(), '',
      'В базе <b>' + c.total + '</b> ' + plural(c.total, 'заведение', 'заведения', 'заведений')];
    if (c.due) lines.push('🔁 Пора написать повторно: <b>' + c.due + '</b>');
    if (c.opens) lines.push('👀 Открыли демо за сутки: <b>' + c.opens + '</b>');
    if (c.news) lines.push('📥 Новые заявки с сайтов: <b>' + c.news + '</b>');
    lines.push('', jobs.length ? (D.on ? '⏳ Сейчас: ' : '🕓 ') + esc(short(jobs)) : D.on ? '⏳ Сейчас ничего не запущено' : '🕓 Компьютер ничего не ждёт');
    const kb = [
      [B(N.write, 'mw'), B(num(N.inbox, c.news), 'fd:all:0')],
      [B(N.search, 'sr'), B(N.base, 'mb')],
      [B(N.demo, 'cd'), B(N.orders, 'co')],
      [B(N.stats, 'cs'), B(num(N.run, jobs.length), 'rn')],
      [B(N.set, 'cfg'), B(N.pc, 'pc')],
      [B(N.help, 'hp')],
    ];
    if (i.update) kb.unshift([B('⬆️ Обновить до ' + i.update, 'pu')]);
    return [lines.join('\n'), kb];
  }

  async function write() {
    const all = (await D.queue('all')).length, top = (await D.queue('top')).length;
    return [['✍️ <b>Написать клиентам</b>', '',
      '▶️ <b>По очереди</b>: выбираете мессенджер, и я показываю заведения по одному с готовым текстом. Вы отправляете и жмёте «Написал».',
      '☀️ <b>Кому первым</b>: только те, кто смотрел демо и молчит, и кому пора напомнить.',
      '🤖 <b>Ответ клиенту</b>: нейросеть подскажет, что ответить.',
      '📨 <b>Авторассылка</b>: Витрина пишет сама' + (D.on ? '.' : ', когда включён компьютер.')].join('\n') + foot(),
    [[B(num(N.queue, all), 'wq:all')], [B(num(N.top, top), 'wq:top')], [B(N.reply, 'ca'), B(N.auto, 'o')], HOME]];
  }

  async function base() {
    const c = await counts();
    return [['📇 <b>База</b>', 'Всего <b>' + c.total + '</b>, за неделю добавлено ' + c.week, '', 'Можно просто написать сюда название, телефон или ник, я найду.'].join('\n') + foot(), [
      [B(num(N.all, c.total), 'L:all:0'), B(N.st, 'mb:s')],
      [B(num(N.due, c.due), 'L:due:0'), B(num(N.hot, c.hot), 'L:hot:0')],
      [B(num(N.sent, c.sent), 'L:autotg:0'), B(num(N.live, c.live), 'L:demo:0')],
      [B(num(N.pinned, c.pinned), 'L:pinned:0'), B(N.find, 'fn')],
      [B(N.add, 'ad'), ...HOME],
    ]];
  }
  async function byStatus() {
    const c = await counts(), kb = [];
    const all = D.statuses.map((x) => B((D.icons[x.id] || '•') + ' ' + num(x.name, c.by[x.id]), 'L:' + x.id + ':0'));
    for (let i = 0; i < all.length; i += 2) kb.push(all.slice(i, i + 2));
    kb.push([B('⬅️ База', 'mb'), ...HOME]);
    return ['🏷 <b>По статусу</b>\nКого показать?' + foot(), kb];
  }

  async function running() {
    const jobs = await D.jobs(), kb = [];
    const lines = [D.on ? '⏳ <b>Что запущено</b>' : '🕓 <b>Ждёт компьютер</b>'];
    if (!jobs.length) lines.push('', D.on ? 'Сейчас ничего не идёт. Здесь появятся поиск, рассылка, сборка демо и видео, их можно будет остановить.' : 'Ничего. Поиск, видео и рассылку делает компьютер: если нажать их без него, они появятся здесь и начнутся, когда он включится.');
    for (const j of jobs.slice(0, 12)) {
      lines.push('', (j.bad ? '⚠️' : j.wait ? '🕓' : '▶️') + ' <b>' + esc(cut(j.t, 90)) + '</b>' + (j.p >= 0 ? ' · ' + Math.round(j.p) + '%' : '') + (j.d ? '\n' + esc(cut(j.d, 200)) : ''));
      if (j.kb) kb.push(j.kb);
    }
    if (jobs.length > 12) lines.push('', 'и ещё ' + (jobs.length - 12));
    kb.push([B('🔄 Обновить', 'rn'), ...HOME]);
    return [lines.join('\n') + foot(), kb];
  }

  async function settings() {
    const i = await D.info();
    const kb = [
      [B('👤 Обо мне', 'ce:g:0'), B('🧾 Реквизиты', 'ce:g:1')],
      [B('💰 Цены и сроки', 'ce:g:2'), B('✉️ Сообщения', 'ce:g:3')],
      [B('🎨 Демо-сайты', 'ce:g:4'), B('🔔 Уведомления', 'ce:g:5')],
      D.on ? [B('🔍 Поиск', 'cS'), B('🤖 Нейросеть', 'cA')] : [B('🔍 Поиск', 'ce:g:6')],
    ];
    if (i.users) kb.push([B('👥 Пользователи Витрины', 'us:0')]);
    kb.push(HOME);
    return ['⚙️ <b>Настройки</b>\n\nЧто поменять? Данные заведения меняются в его карточке: «⋯ Ещё», потом «Изменить данные».\n\n<i>Ключи и токены вводятся только в программе, чтобы не оставались в переписке.</i>' + foot(), kb];
  }

  const pcOff = () => [['💻 <b>Компьютер выключен</b>', '', '✅ Без него работают: база, тексты, демо, ответы нейросети, заказы, счета и договоры.', '🕓 Ждут его: поиск, авторассылка, видео, скриншоты и поиск контактов.', '', 'Откройте на нём Витрину, и бот подхватит сам. Из сна компьютер можно разбудить с телефона через роутер, если это настроено.'].join('\n') + foot(), [[B('⏳ Что ждёт компьютер', 'rn')], HOME]];
  const autoOff = () => ['📨 <b>Авторассылка</b>\n\nВитрина отправляет сообщения с компьютера, а он сейчас выключен. Очередь и лимиты сохранены.\n\nПока можно писать самому: «Писать по очереди» даёт готовый текст и открывает чат.' + foot(), [[B(N.queue, 'wq:all')], [B('⬅️ Назад', 'mw'), ...HOME]]];

  // ───────── карточка заведения ─────────

  /** Кнопки карточки. x: { ways ряд ссылок в чаты, exp демо скоро снимется, taken демо снято, back откуда пришли } */
  function cardKb(id, l, x) {
    const kb = [], has = l.du || l.ds, [f, p] = String(x.back || 'all:0').split(':');
    if (x.ways && x.ways.length) kb.push(x.ways);
    kb.push([B(N.reply, 'ca:' + id), B(N.texts, 'bm:' + id)]);
    kb.push([B(N.wrote, 'tc:' + id), B(N.status, 'S:' + id), B(N.remind, 'rm:' + id)]);
    if (l.du) kb.push([{ text: '🖥 Открыть демо', url: l.du + '#v-owner' }, B('🔗 Скопировать', 'bu:' + id)]);
    if (x.exp) kb.push([B('✋ Не удалять демо', 'xk:' + id)]);
    else if (x.taken) kb.push([B('↩️ Вернуть демо', 'xr:' + id)]);
    kb.push([has ? B(N.dv, 'ld:' + id) : B(N.demo, 'cd:' + id), B(N.order, 'co:' + id)]);
    kb.push([B(N.more, 'lm:' + id), B('⬅️ Назад', 'L:' + (f || 'all') + ':' + (p || 0)), ...HOME]);
    return kb;
  }
  const gone = ['Этого заведения уже нет в базе.', [HOME]];
  async function demoMenu(id) {
    const l = await D.card(id);
    if (!l) return gone;
    const kb = [[B(later + (l.du ? '🔄 Обновить на сайте' : '🚀 Опубликовать'), 'pb:' + id), B('🎨 Сменить вид', 'cd:' + id)], [B((l.sh ? '' : later) + '📸 Скрин', 'ds:' + id), D.on ? B('🎬 Видео', 'vd:' + id) : B('🕓 🎬 Видео', 'vr:' + id + ':both')], [B('⬅️ К карточке', 'l:' + id), ...HOME]];
    return ['🎨 <b>Демо и видео: ' + esc(l.n) + '</b>\n' + (l.du ? esc(l.du) : 'Демо сохранено, ещё не опубликовано') + '\n\nСкрин и видео пришлю сюда, их можно переслать клиенту.' + (D.on ? '' : '\n🕓 сделаю, когда включится компьютер.') + foot(), kb];
  }
  async function moreMenu(id) {
    const l = await D.card(id);
    if (!l) return gone;
    const kb = [
      [B('✏️ Изменить данные', 'ce:l:' + id), B('📝 Заметка', 'nt:' + id)],
      [B('💬 История', 'hi:' + id), B('🤝 Сумма сделки', 'sm:' + id)],
      [B(l.pi ? '📌 Открепить' : '📌 Закрепить', 'pn:' + id), B(later + '🔍 Найти контакты', 'en:' + id)],
      ...(D.on && !l.du && !l.ds ? [[B('📄 PDF-аудит', 'va:' + id)]] : []), // у кого есть демо, у тех он рядом с видео
      ...(l.w ? [[B(later + '📱 Проверить сайт на телефоне', 'mc:' + id)]] : []),
      [B('🗑 Удалить', 'dl:' + id), B('⬅️ К карточке', 'l:' + id)],
    ];
    return ['⋯ <b>' + esc(l.n) + '</b>\nЧто сделать?' + (D.on ? '' : '\n🕓 сделаю, когда включится компьютер.') + foot(), kb];
  }

  // ───────── навигатор ─────────

  const GUIDE = {
    m: ['🏠 Главное меню', [
      [N.write, 'кому писать и готовые тексты, авторассылка'], [N.inbox, 'ответы, заявки и кто открывал демо'], [N.search, 'новые заведения с карт'], [N.base, 'все заведения, списки и поиск по ним'],
      [N.demo, 'сайт для заведения, ссылка готова за минуту'], [N.orders, 'клиент согласился: договор, счёт, оплата'], [N.stats, 'сколько написали, ответили и заработали'],
      [N.run, 'что идёт прямо сейчас, там же остановить'], [N.set, 'цены, реквизиты, уведомления'], [N.pc, 'выключить, обновить, скачать базу']]],
    w: [N.write, [[N.queue, 'выберите мессенджер, дальше заведения по одному, с текстом и кнопкой в чат'], [N.top, 'кто смотрел демо и молчит, и кому пора напомнить'], [N.reply, 'вставьте, что написал клиент, нейросеть предложит ответ'], [N.auto, 'программа пишет сама, с паузами и дневным лимитом'], ['✅ Написал, дальше', 'отметить и перейти к следующему'], ['⏭ Пропустить', 'оставить на потом'], ['⛔ Отказ', 'больше не предлагать']]],
    b: [N.base, [[N.all, 'вся база, новые сверху'], [N.st, 'новые, отправленные, ответившие и другие'], [N.due, 'писали, но ответа нет, срок подошёл'], [N.hot, 'открыли демо, оставили заявку или ответили'], [N.sent, 'кому Витрина сама написала в Telegram'], [N.live, 'у кого сайт уже в интернете'], [N.pinned, 'те, кого вы закрепили'], [N.find, 'по названию, телефону или нику'], [N.add, 'внести заведение вручную'], ['📋 Контакты текстом', 'телефоны и ссылки на чаты списком']]],
    c: ['📇 Карточка заведения', [[N.reply, 'ответ на сообщение клиента'], [N.texts, 'первое сообщение, напоминание, ответы на возражения'], [N.wrote, 'отметить, что вы написали'], [N.status, 'новый, отправлено, ответил, сделка'], [N.remind, 'вернуться к нему в нужный день'], [N.dv, 'обновить сайт, сменить вид, скрин и видео'], [N.order, 'договор, счёт, оплата'], [N.more, 'изменить данные, заметка, история, сумма, закрепить, удалить']]],
    s: [N.search, [['Что это', 'Витрина ищет на Яндекс Картах и в 2ГИС заведения без сайта и складывает в базу. Выберите города, категории и сколько всего найти'], [N.run, 'ход поиска и кнопка «Остановить»'], ['Без компьютера', 'поиск подождёт и начнётся, когда он включится']]],
    o: [N.auto, [['🚀 Новая рассылка', 'выбрать кому, посмотреть план и запустить'], ['⏸ Пауза', 'остановиться, очередь сохранится'], ['⏹ Остановить', 'закончить совсем, очередь очистится'], ['💬 Проверить ответы', 'посмотреть, кто ответил'], ['⚙️ Лимиты и часы', 'сколько сообщений в день и когда писать']]],
    p: [N.pc, [['🔄 Проверить обновление', 'новая версия Витрины'], ['🌙 Выключить, сон', 'управление компьютером, спрошу подтверждение'], ['📊 База в Excel', 'таблица придёт файлом'], ['💾 Копия базы', 'запасная копия на компьютере'], ['🖥 Открыть на ПК', 'показать Витрину на экране'], ['🔕 Отвязать бота', 'бот перестанет вас слушаться']]],
  };
  const TABS = [['m', 'Главное меню'], ['w', 'Написать'], ['b', 'База'], ['c', 'Карточка'], ['s', 'Поиск'], ['o', 'Авторассылка'], ['p', 'Компьютер']];
  function help(k) {
    const g = GUIDE[k] || GUIDE.m, on = GUIDE[k] ? k : 'm', kb = [];
    const tabs = TABS.map(([id, name]) => B(id === on ? '· ' + name + ' ·' : name, 'hp:' + id));
    for (let i = 0; i < tabs.length; i += 2) kb.push(tabs.slice(i, i + 2));
    kb[kb.length - 1].push(...HOME);
    return ['❓ <b>' + g[0] + '</b>\n\n' + g[1].map(([a, b]) => '<b>' + a + '</b>: ' + b).join('\n'), kb];
  }

  // ───────── картинка к экрану ─────────

  /** Что нарисовать над экраном (lib/cloud/pic.js). null: этот экран без своей картинки. */
  async function pic(data) {
    const [cmd, a, b] = String(data || '').split(':');
    const P = (icon, title, nums, rest) => Object.assign({ icon, title, on: !!D.on, nums }, rest);
    const jobs = async () => (await D.jobs()).map(({ t, p, wait, bad }) => ({ t, p, wait, bad }));
    if (cmd === 'm') { const c = await counts(); return P('menu', 'Меню', [[c.total, 'в базе'], [c.due, 'напомнить', 1], [c.news, 'заявки', 1]], { jobs: await jobs(), idle: D.on ? '' : 'Компьютер ничего не ждёт' }); }
    if (cmd === 'rn' || cmd === 'ql') return P('run', D.on ? 'Что запущено' : 'Ждёт запуска', null, { jobs: await jobs(), idle: D.on ? 'Сейчас ничего не запущено' : 'Ничего не ждёт' });
    if (cmd === 'mw') return P('write', 'Написать', [[(await D.queue('all')).length, 'в очереди'], [(await D.queue('top')).length, 'сначала им', 1]]);
    if (cmd === 'wq' && !b && !String(a).includes('.')) return P('write', 'Написать', null, { sub: 'Выберите мессенджер' });
    if (cmd === 'mb') { const c = await counts(); return P('base', 'База', [[c.total, 'всего'], [c.hot, 'горячие', 1], [c.due, 'напомнить', 1]]); }
    if (cmd === 'cd' && !a && b !== 'f') { const c = await counts(); return P('demo', 'Демо-сайты', [[c.live, 'выложено'], [c.opens, 'за сутки', 1]]); }
    if (cmd === 'ca' && !a && b !== 'f') return P('inbox', 'Ответить', null, { sub: 'Нейросеть подскажет слова' });
    if (cmd === 'co' && !a) { const c = await counts(); return P('orders', 'Заказы', [[c.orders, 'всего'], [c.by.replied || 0, 'ответили', 1]]); }
    if (cmd === 'cs' || cmd === 'st') { const c = await counts(); return P('stats', 'Статистика', [[c.wrote, 'написали'], [c.replied, 'ответили', 1], [c.by.deal || 0, 'сделки', 1]]); }
    if (cmd === 'sr' || cmd === 'sp' || cmd === 'qp') { const c = await counts(); return P('search', 'Поиск', [[c.total, 'в базе'], [c.week, 'за неделю']]); }
    if (data === 'o') { const c = await counts(); return P('outreach', 'Рассылка', [[c.wrote, 'написали'], [c.replied, 'ответили', 1]]); }
    if (cmd === 'fd') { const c = await counts(); return P('inbox', 'Сообщения', [[c.by.replied || 0, 'ответили', 1], [c.news, 'заявки', 1], [c.opens, 'смотрели', 1]]); }
    if (cmd === 'cfg' || data === 'ce') return P('settings', 'Настройки', null, { sub: 'Цены, реквизиты, уведомления' });
    if (cmd === 'pc') return P('pc', 'Компьютер', null, { sub: D.on ? 'На связи и слушается' : 'Витрина закрыта' });
    if (cmd === 'hp') return P('help', 'Навигатор', null, { sub: 'Что делает каждая кнопка' });
    return null;
  }

  /** Наша кнопка: показывает экран и возвращает подпись. Чужая: null. */
  async function handle(data) {
    const [cmd, a] = String(data).split(':');
    const s = cmd === 'm' ? await main() : cmd === 'mw' ? await write() : cmd === 'mb' ? (a === 's' ? await byStatus() : await base())
      : cmd === 'rn' || cmd === 'ql' ? await running() : cmd === 'cfg' || data === 'ce' ? await settings() : cmd === 'hp' ? help(a)
      : cmd === 'ld' ? await demoMenu(a) : cmd === 'lm' ? await moreMenu(a)
      : !D.on && cmd === 'pc' ? pcOff() : !D.on && cmd === 'o' ? autoOff() : null;
    if (!s) return null;
    await D.show(s);
    return '';
  }

  /** Команда или нижняя кнопка → данные обычной кнопки. Прежние нижние кнопки остаются в чате, поэтому понимаем и их. */
  function command(text) {
    const t = String(text).trim(), slash = (t.match(/^\/([a-z]+)(?:@\w+)?(?:\s|$)/) || [])[1];
    const old = { '🏠 Меню': 'm', '💬 Сообщения': 'fd:all:0', '⏳ Что запущено': 'rn', '🔍 Поиск': 'sr', '📇 База': 'mb', '🔁 Напомнить': 'L:due:0', '▶️ Писать': 'mw' };
    const all = { start: 'm', menu: 'm', search: 'sr', plansearch: 'sr', base: 'mb', leads: 'L:autotg:0', write: 'mw', inbox: 'fd:all:0', add: 'ad', contacts: 'ct:all', due: 'L:due:0', find: 'fn', stats: 'cs', orders: 'co', demo: 'cd', reply: 'ca', settings: 'cfg', pc: 'pc', outreach: 'o', run: 'rn', help: 'hp', users: 'us:0', update: 'pu' };
    const id = (t.match(/^\/card_(\w{1,40})(?:@\w+)?$/) || [])[1];
    return id ? 'l:' + id : slash ? all[slash] || '' : old[t] || '';
  }
  return { handle, pic, cardKb, command };
}

/** Кнопки под строкой ввода: только то, что нужно всегда, остальное в меню. */
export const REPLY_KB = {
  keyboard: [[{ text: '🏠 Меню' }, { text: '💬 Сообщения' }, { text: '⏳ Что запущено' }]],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: 'Название заведения или телефон',
};

/**
 * Показ экрана с картинкой или без: одно и то же сообщение превращается из одного в другое.
 * Telegram не даёт убрать картинку из сообщения, а подпись к ней короче текста, поэтому длинный экран приходит новым
 * сообщением, а старое удаляется.
 * D: chat(), call(method, params), upload(method, params, buf) с картинкой в attach://pic, draw(spec) → PNG или null,
 *    id(key) и keep(key, id) номер уже отправленной картинки у Telegram.
 */
export function botPaint(D) {
  const kind = new Map(), moved = new Map(); // сообщение → с картинкой ли оно; старое сообщение → то, что его заменило
  const note = (map, k, v) => { map.set(k, v); if (map.size > 500) map.delete(map.keys().next().value); };
  const plain = (t) => String(t).replace(/<[^>]*>/g, '').replace(/&(lt|gt|amp|quot);/g, '.');
  const same = (e) => /not modified/i.test(e.message);

  async function withPic(mid, text, markup, spec) {
    const key = JSON.stringify(spec), cap = { caption: text, parse_mode: 'HTML', reply_markup: markup };
    let ready = await D.id(key), buf = null;
    for (let i = 0; i < 2; i++) {
      if (!ready && !(buf ||= await D.draw(spec))) return null;
      const go = (method, p) => (ready ? D.call(method, p) : D.upload(method, p, buf));
      const pic = ready || 'attach://pic';
      try {
        let r = null, done = false;
        if (mid) {
          try { r = await go('editMessageMedia', { chat_id: D.chat(), message_id: mid, media: { type: 'photo', media: pic, caption: text, parse_mode: 'HTML' }, reply_markup: markup }); done = true; } catch (e) {
            if (same(e)) return { message_id: mid };
            if (ready && /file|media|wrong/i.test(e.message)) throw e;
          }
        }
        if (!done) { r = await go('sendPhoto', Object.assign({ chat_id: D.chat(), photo: pic }, cap)); if (mid) await drop(mid, r); }
        const p = r && r.photo;
        if (!ready && p && p.length) await D.keep(key, p[p.length - 1].file_id);
        const id = (r && r.message_id) || mid;
        note(kind, id, true);
        return { message_id: id };
      } catch (e) {
        // Telegram забыл картинку: рисуем заново
        if (!ready) throw e;
        ready = '';
      }
    }
    return null;
  }
  async function drop(mid, r) {
    if (r && r.message_id) note(moved, mid, r.message_id);
    await D.call('deleteMessage', { chat_id: D.chat(), message_id: mid }).catch(() => {});
  }

  /** photo: известно ли, что в сообщении mid сейчас картинка. */
  return async function paint(mid, text, kb, spec, photo) {
    while (moved.has(mid)) mid = moved.get(mid);
    const markup = { inline_keyboard: kb || [] }, short = plain(text).length <= 1000;
    if (mid && photo !== undefined && !kind.has(mid)) note(kind, mid, !!photo);
    if (spec && short) {
      // картинка украшение: не вышла, показываем экран без неё
      const r = await withPic(mid, text, markup, spec).catch(() => null);
      if (r) return r;
      while (moved.has(mid)) mid = moved.get(mid);
    }
    const p = { chat_id: D.chat(), parse_mode: 'HTML', reply_markup: markup }, body = { text, link_preview_options: { is_disabled: true } };
    const fresh = () => D.call('sendMessage', Object.assign({}, p, body));
    if (!mid) return fresh();
    for (let i = 0; i < 2; i++) {
      if (kind.get(mid) && !short) { const r = await fresh(); await drop(mid, r); return r; }
      try {
        return await (kind.get(mid) ? D.call('editMessageCaption', Object.assign({ message_id: mid, caption: text }, p)) : D.call('editMessageText', Object.assign({ message_id: mid }, p, body)));
      } catch (e) {
        if (same(e)) return null;
        if (!i && !kind.get(mid) && /no text in the message/i.test(e.message)) { note(kind, mid, true); continue; }
        // кнопка «скопировать» есть не во всех Telegram: пусть экран решит, что показать вместо неё
        if (e.code === 400 && (kb || []).some((row) => row.some((b) => b.copy_text))) throw e;
        return fresh();
      }
    }
  };
}
