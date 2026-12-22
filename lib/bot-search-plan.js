// Экран поиска в боте: города, категории с видами заведений, сколько найти, фильтры, запуск.
// Один и тот же код работает в программе (lib/tgbot.js) и в сборщике на Vercel (lib/hubtg.js),
// состояние лежит в базе сборщика, поэтому выбор не теряется, если компьютер включили или выключили.
// Функция выкладывается текстом (toString): внутри нельзя ссылаться ни на что снаружи.
export function planService(groups, filters, opts = {}) {
  const LIMITS = [10, 25, 50, 100, 200, 500], MAX_CITIES = 10, MAX_QUERIES = 40, PAGE = 10;
  const HOUR = 3600e3, KEEP = 90 * 24 * HOUR, WAIT_PC = 24 * HOUR;
  const CITIES = ['Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань', 'Нижний Новгород', 'Красноярск', 'Челябинск', 'Самара', 'Уфа', 'Ростов-на-Дону', 'Краснодар', 'Омск', 'Воронеж', 'Пермь', 'Волгоград', 'Саратов', 'Тюмень', 'Тольятти', 'Махачкала', 'Барнаул', 'Ижевск', 'Хабаровск', 'Ульяновск', 'Иркутск', 'Владивосток', 'Ярославль', 'Сочи', 'Калининград', 'Тула'];
  const ALIAS = { спб: 'Санкт-Петербург', питер: 'Санкт-Петербург', петербург: 'Санкт-Петербург', мск: 'Москва', екб: 'Екатеринбург', нск: 'Новосибирск', 'н новгород': 'Нижний Новгород', ростов: 'Ростов-на-Дону' };
  const MAPS = [['yandex'], ['2gis-web'], ['yandex', '2gis-web'], ['2gis']];
  const MAP_NAME = { yandex: 'Яндекс Карты', '2gis-web': '2ГИС', '2gis': '2ГИС API' };
  const BOOK = { yclients: 'YCLIENTS', dikidi: 'DIKIDI', maps: 'записи в Картах', online: 'любой онлайн-записи' };

  const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const low = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[\s.]+/g, ' ').trim();
  const clean = (x, max) => typeof x === 'string' && x.length <= max && x === x.trim() && x.length > 1 && !/[\x00-\x1f<>]/.test(x);
  const list = (a, max, n) => (Array.isArray(a) ? [...new Set(a.filter((x) => clean(x, max)))].slice(0, n) : []);
  // короткая метка названия: в кнопку Telegram помещается только 64 байта
  const tag = (s) => { let h = 2166136261; for (const c of low(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
  const names = (a, max) => {
    let out = '', i = 0;
    for (; i < a.length && (out + a[i]).length < max; i++) out += (i ? ', ' : '') + a[i];
    return e(out) + (i < a.length ? ` и ещё ${a.length - i}` : '');
  };
  const upTo = (n, extra = '') => `до ${n} ${n % 10 === 1 && n % 100 !== 11 ? (extra ? 'нового ' : '') + 'заведения' : (extra ? 'новых ' : '') + 'заведений'}`;
  const validOwner = (o) => typeof o === 'string' && /^[1-9]\d{0,19}$/.test(o);
  const key = (o) => { if (!validOwner(o)) throw Error('owner'); return 'bot:search-plan:1:' + o; };
  const mapsOk = (m) => Array.isArray(m) && MAPS.some((x) => x.join() === m.join());
  const filterName = (id) => (filters.find((x) => x.id === id) || {}).name || id;
  const customQ = (p) => p.queries.filter((q) => !groups.some((g) => g.queries.includes(q)));

  /** Настройки поиска из чего угодно: из прошлого поиска, из записи старой версии, из настроек программы. */
  const pick = (x) => {
    x = x || {};
    const maps = x.providers || (x.provider ? [x.provider] : null);
    return {
      cities: list(x.cities || [x.city], 60, MAX_CITIES),
      queries: list(x.queries || [x.query], 80, MAX_QUERIES),
      limit: Number.isInteger(x.limit) && x.limit >= 1 && x.limit <= 500 ? x.limit : 50,
      siteFilter: filters.some((f) => f.id === x.siteFilter) ? x.siteFilter : 'none',
      providers: mapsOk(maps) ? [...maps] : ['yandex'],
      noBooking: (Array.isArray(x.noBooking) ? x.noBooking : []).filter((k, i, a) => has(BOOK, k) && a.indexOf(k) === i),
      known: list(opts.cities || x.known, 60, 8),
    };
  };
  const fresh = (owner, id, from, rev = 0) => ({ v: 2, id, owner, rev, status: 'draft', until: 0, ...pick(from || opts.defaults) });
  const change = (p, values) => ({ ...p, ...values, rev: p.rev + 1 });
  const ready = (p) => !!(p.cities.length && p.queries.length);

  async function read(db, owner) {
    const [r] = await db([['GET', key(owner)]]);
    let x = null;
    try { x = r ? JSON.parse(r) : null; } catch { x = null; }
    if (!x || x.owner !== owner || !Number.isSafeInteger(x.rev) || typeof x.id !== 'string' || !/^[a-z0-9]{2,30}$/.test(x.id)) return { r: r || '', p: null };
    return { r, p: { v: 2, id: x.id, owner, rev: x.rev, status: String(x.status), until: Number(x.until) || 0, direct: x.direct === true, ...pick(x) } };
  }
  async function cas(db, owner, raw, p) {
    const [ok] = await db([['EVAL', "if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]); return 1", 1, key(owner), raw || '', JSON.stringify(p), String(KEEP / 1000)]]);
    return Number(ok) === 1;
  }

  const payload = (p) => {
    if (!ready(p)) throw Error('Неверные параметры поиска');
    // задание, которое ждало компьютер, только ищет: ничего другого само не запускает
    return { cities: [...p.cities], city: p.cities.join(', '), queries: [...p.queries], limit: p.limit, target: p.limit, providers: [...p.providers], siteFilter: p.siteFilter, noBooking: [...p.noBooking], plannedSearch: !p.direct };
  };

  // ───────── экраны ─────────
  const B = (text, ...args) => ({ text, callback_data: args.join(':') });
  const MENU = [B('🏠 Меню', 'm')], BACK = B('⬅️ К поиску', 'qs:s:main');
  const pairs = (a, n = 2) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
  const summary = (p) => [
    `🏙 <b>Где:</b> ${p.cities.length ? names(p.cities, 160) : 'не выбрано'}`,
    `📂 <b>Кого ищем:</b> ${p.queries.length ? names(p.queries, 200) : 'не выбрано'}`,
    `🔢 <b>Сколько:</b> ${upTo(p.limit, 'new')} на весь поиск`,
    `🌐 <b>Сайт:</b> ${e(filterName(p.siteFilter))}`,
    p.noBooking.length ? `📅 <b>Без:</b> ${p.noBooking.map((k) => BOOK[k]).join(', ')}` : '',
    `🗺 <b>Карты:</b> ${p.providers.map((x) => MAP_NAME[x]).join(' + ')}`,
    opts.quality ? `⭐ ${e(opts.quality)}` : '',
  ].filter(Boolean).join('\n');

  function view(p, screen = 'main', idx = 0, note = '') {
    const head = note ? e(note) + '\n\n' : '';
    if (p.status === 'queued') return { text: head + (opts.running ? '⏳ <b>Поиск начнётся сразу после текущего</b>' : '⏳ <b>Поиск ждёт компьютер</b>\nНачнётся сам, когда откроется Витрина. Жду сутки.') + '\n\n' + summary(p), kb: [[B('✖️ Отменить', 'qs:cancel', p.id, p.rev)], MENU] };
    if (screen === 'city') {
      const own = p.cities.filter((c) => !p.known.includes(c) && !CITIES.includes(c));
      const all = [...new Set([...own, ...p.known, ...CITIES])];
      const pages = Math.ceil(all.length / PAGE), n = Math.min(Math.max(0, idx), pages - 1);
      const kb = pairs(all.slice(n * PAGE, n * PAGE + PAGE).map((c) => (p.cities.includes(c) ? B('✅ ' + c, 'qs:c0', tag(c), n) : B(c, 'qs:c1', tag(c), n))));
      kb.push([...(n ? [B('◀️', 'qs:s:city', n - 1)] : []), ...(n < pages - 1 ? [B('Ещё города ▶️', 'qs:s:city', n + 1)] : [])]);
      if (p.cities.length) kb.push([B('🧹 Снять все', 'qs:clr:city')]);
      kb.push(p.cities.length && !p.queries.length ? [B('Дальше: кого ищем ➡️', 'qs:s:cat')] : [B('✅ Готово', 'qs:s:main')]);
      return { text: `${head}🏙 <b>В каких городах искать</b>\nОтметьте один или несколько, до ${MAX_CITIES}. Нужного нет? Напишите его сообщением, можно несколько через запятую.\n\nВыбрано: ${p.cities.length ? names(p.cities, 300) : 'пока ничего'}`, kb, wait: 'city' };
    }
    if (screen === 'cat') {
      const kb = pairs(groups.map((g, i) => {
        const n = g.queries.filter((q) => p.queries.includes(q)).length;
        return B((n ? '✅ ' : '') + g.name + (n ? ' · ' + n : ''), 'qs:s:group', i);
      }));
      for (const row of pairs(customQ(p).slice(0, 8).map((q) => B('✅ ' + (q.length > 24 ? q.slice(0, 23) + '…' : q), 'qs:x0', tag(q))))) kb.push(row);
      if (p.queries.length) kb.push([B('🧹 Снять все', 'qs:clr:cat')]);
      kb.push([B('✅ Готово', 'qs:s:main')]);
      return { text: `${head}📂 <b>Кого ищем</b>\nОткройте категорию и отметьте в ней виды заведений. Категорий можно несколько. Своё, например «вейп шоп», напишите сообщением.\n\nВыбрано: ${p.queries.length ? names(p.queries, 400) : 'пока ничего'}`, kb, wait: 'cat' };
    }
    if (screen === 'group' && groups[idx]) {
      const g = groups[idx], all = g.queries.every((q) => p.queries.includes(q));
      const kb = pairs(g.queries.map((q, i) => (p.queries.includes(q) ? B('✅ ' + q, 'qs:q0', idx, i) : B(q, 'qs:q1', idx, i))));
      kb.push([all ? B('🧹 Снять всю категорию', 'qs:g0', idx) : B('☑️ Отметить всю категорию', 'qs:g1', idx)]);
      kb.push([B('⬅️ Категории', 'qs:s:cat'), B('✅ Готово', 'qs:s:main')]);
      return { text: `${head}📂 <b>${e(g.name)}</b>\nОтметьте, кого искать.\n\nВсего выбрано: ${p.queries.length ? names(p.queries, 400) : 'пока ничего'}`, kb, wait: 'cat' };
    }
    if (screen === 'limit') return { text: `${head}🔢 <b>Сколько заведений найти</b>\nЭто число на весь поиск: на все города и категории вместе. Найдётся столько, поиск остановится. Те, кто уже есть в базе, не считаются.\n\nСейчас: <b>${p.limit}</b>. Можно написать своё число сообщением, до 500.`, kb: [...pairs(LIMITS.map((n) => B((p.limit === n ? '✅ ' : '') + n, 'qs:n', n)), 3), [BACK]], wait: 'limit' };
    if (screen === 'filter') return {
      text: `${head}⚙️ <b>Фильтры</b>\n\n<b>Сайт.</b> Каких заведений искать.\n<b>Карты.</b> Где искать.\n<b>Без записи.</b> Убрать тех, у кого уже есть онлайн-запись. Если про запись ничего не известно, заведение тоже не попадёт.`,
      kb: [
        ...filters.map((f) => [B((p.siteFilter === f.id ? '✅ ' : '') + '🌐 ' + (f.id === 'all' ? 'С сайтом и без' : f.name), 'qs:f', f.id)]),
        ...MAPS.map((m, i) => (m[0] === '2gis' && !opts.api && p.providers[0] !== '2gis' ? null : [B((p.providers.join() === m.join() ? '✅ ' : '') + '🗺 ' + m.map((x) => MAP_NAME[x]).join(' + '), 'qs:p', i)])).filter(Boolean),
        ...pairs(Object.keys(BOOK).map((k) => (p.noBooking.includes(k) ? B('✅ Без ' + BOOK[k], 'qs:b0', k) : B('Без ' + BOOK[k], 'qs:b1', k)))),
        [BACK],
      ],
    };
    const tips = [];
    if (!p.cities.length) tips.push('👇 Выберите город.');
    else if (!p.queries.length) tips.push('👇 Выберите, кого ищем.');
    else {
      if (p.limit < p.cities.length) tips.push('Городов больше, чем заведений: до части городов поиск не дойдёт.');
      else if (p.cities.length > 1) tips.push(`Примерно по ${Math.ceil(p.limit / p.cities.length)} на город. Где-то не хватит, доберу в других.`);
      if (p.cities.length * p.queries.length > 60) tips.push('Выбрано много, поиск может идти долго. Остановить можно в любой момент.');
      if (opts.running) tips.push('⏳ Сейчас уже идёт поиск. Этот начнётся сразу после него.');
      else if (opts.offline) tips.push('💤 Компьютер выключен. Поиск начнётся сам, когда на нём откроется Витрина.');
    }
    return {
      text: `${head}🔍 <b>Новый поиск</b>\n\n${summary(p)}${tips.length ? '\n\n<i>' + tips.join('\n') + '</i>' : ''}`,
      kb: [
        ...(ready(p) ? [[B(`▶️ Найти ${upTo(p.limit)}`, 'qs:go', p.id, p.rev)]] : []),
        [B('🏙 Города' + (p.cities.length ? ' · ' + p.cities.length : ''), 'qs:s:city'), B('📂 Кого ищем' + (p.queries.length ? ' · ' + p.queries.length : ''), 'qs:s:cat')],
        [B('🔢 Сколько · ' + p.limit, 'qs:s:limit'), B('⚙️ Фильтры', 'qs:s:filter')],
        MENU,
      ],
    };
  }

  // ───────── действия ─────────
  const cityName = (raw, p) => {
    const s = low(raw);
    if (has(ALIAS, s)) return ALIAS[s];
    return [...p.known, ...CITIES].find((c) => low(c) === s) || raw[0].toUpperCase() + raw.slice(1);
  };
  const add = (cur, more, max, what) => {
    const all = [...new Set([...cur, ...more])];
    return { items: all.slice(0, max), toast: all.length > max ? `Не больше ${max} ${what} за один поиск` : '' };
  };

  /** Что меняет нажатие или сообщение: { set, to, idx, toast }. Отметки задают итог, а не переключают: повторное нажатие не портит выбор. */
  function step(p, act, text, wait) {
    const [, a, b, c] = act.split(':'), i = Number(b) || 0;
    if (wait) {
      const parts = String(text).split(/[,;\n]/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (wait === 'limit') {
        const n = /^\d{1,4}$/.test(String(text).trim()) ? Number(text) : 0;
        return n >= 1 && n <= 500 ? { set: { limit: n }, to: 'main' } : { to: 'limit', note: 'Нужно число от 1 до 500.' };
      }
      const max = wait === 'city' ? 60 : 80, good = parts.filter((x) => clean(x, max));
      if (!good.length || /^[+\d\s()-]+$/.test(good[0])) return { to: wait, note: wait === 'city' ? 'Не понял название города. Напишите, например: Казань, Самара' : 'Напишите словами, кого искать, например: вейп шоп' };
      if (wait === 'city') { const r = add(p.cities, good.map((x) => cityName(x, p)), MAX_CITIES, 'городов'); return { set: { cities: r.items }, to: 'city', note: r.toast }; }
      const r = add(p.queries, good.map((x) => x.toLowerCase()), MAX_QUERIES, 'видов заведений');
      return { set: { queries: r.items }, to: 'cat', note: r.toast };
    }
    if (a === 'only') return clean(text, 80) ? { set: { queries: [text] }, to: 'main' } : { to: 'main' };
    if (a === 's') return { to: b || 'main', idx: Number(c) || 0 };
    if (a === 'c0') return { set: { cities: p.cities.filter((x) => tag(x) !== b) }, to: 'city', idx: Number(c) || 0 };
    if (a === 'c1') {
      const city = [...p.known, ...CITIES].find((x) => tag(x) === b);
      if (!city) return { to: 'city', idx: Number(c) || 0 };
      const r = add(p.cities, [city], MAX_CITIES, 'городов');
      return { set: { cities: r.items }, to: 'city', idx: Number(c) || 0, toast: r.toast };
    }
    const g = groups[i];
    if ((a === 'q1' || a === 'q0') && g && g.queries[Number(c)]) {
      const q = g.queries[Number(c)];
      if (a === 'q0') return { set: { queries: p.queries.filter((x) => x !== q) }, to: 'group', idx: i };
      const r = add(p.queries, [q], MAX_QUERIES, 'видов заведений');
      return { set: { queries: r.items }, to: 'group', idx: i, toast: r.toast };
    }
    if (a === 'g0' && g) return { set: { queries: p.queries.filter((x) => !g.queries.includes(x)) }, to: 'group', idx: i };
    if (a === 'g1' && g) { const r = add(p.queries, g.queries, MAX_QUERIES, 'видов заведений'); return { set: { queries: r.items }, to: 'group', idx: i, toast: r.toast }; }
    if (a === 'x0') return { set: { queries: p.queries.filter((x) => tag(x) !== b) }, to: 'cat' };
    if (a === 'clr') return b === 'city' ? { set: { cities: [] }, to: 'city' } : { set: { queries: [] }, to: 'cat' };
    if (a === 'n' && LIMITS.includes(i)) return { set: { limit: i }, to: 'main' };
    if (a === 'f' && filters.some((f) => f.id === b)) return { set: { siteFilter: b }, to: 'filter' };
    if (a === 'p' && MAPS[i]) return { set: { providers: MAPS[i] }, to: 'filter' };
    if (a === 'b1' && has(BOOK, b)) return { set: { noBooking: [...new Set([...p.noBooking, b])] }, to: 'filter' };
    if (a === 'b0') return { set: { noBooking: p.noBooking.filter((x) => x !== b) }, to: 'filter' };
    return { to: 'main' };
  }

  /**
   * Нажатие (act: 'sr' или 'qs:…') или сообщение (text вместе с wait: какой экран его ждёт).
   * direct: программа включена и запустит поиск сама. Ответ: { text, kb, wait, toast, queued }.
   */
  async function handle({ db, owner, act = 'sr', text = '', wait = '', id, direct = false, now = Date.now() }) {
    if (!validOwner(owner)) return null;
    for (let i = 0; i < 6; i++) {
      const { r, p: old } = await read(db, owner);
      let p = old, note = '';
      const dead = p && p.status === 'queued' && p.until <= now;
      // прошлый поиск закончен: новый открывается с теми же городами и категориями
      if (!p || dead || !['draft', 'queued'].includes(p.status)) {
        if (dead && act === 'sr') note = 'Прошлое задание не дождалось компьютера. Можно запустить ещё раз.';
        p = fresh(owner, id, p, p ? p.rev + 1 : 0);
      }
      const [, a, pid, rev] = act.split(':');
      if (p.status === 'queued') {
        if (a !== 'cancel' || pid !== p.id || rev !== String(p.rev)) return view(p);
        const next = change(p, { status: 'draft', until: 0 });
        if (await cas(db, owner, r, next)) return { ...view(next), toast: 'Поиск отменён' };
        continue;
      }
      if (a === 'go' && !wait) {
        if (!old || old.status !== 'draft') {
          if (!(await cas(db, owner, r, p))) continue;
          return { ...view(p), toast: 'Этот поиск уже запускали. Вот новый с теми же настройками.' };
        }
        if (pid !== p.id || rev !== String(p.rev) || !ready(p)) return { ...view(p), toast: 'Выбор изменился. Проверьте и нажмите ещё раз.' };
        const next = change(p, { status: 'queued', direct, until: now + WAIT_PC });
        if (await cas(db, owner, r, next)) return { ...view(next), queued: true };
        continue;
      }
      const s = act === 'sr' && !wait ? { to: 'main' } : step(p, act, text, wait);
      const next = s.set ? change(p, s.set) : p;
      if (next !== old && !(await cas(db, owner, r, next))) continue;
      return { ...view(next, s.to, s.idx || 0, s.note || note), toast: s.toast || '' };
    }
    return { text: 'Не успел сохранить выбор. Нажмите ещё раз.', kb: [[B('🔍 Поиск', 'sr')], MENU], toast: '' };
  }

  /** Программа забирает подтверждённое задание. Ровно один раз: сбой после захвата поиск не повторяет. */
  async function consume(db, owner, canRun, run) {
    if (!validOwner(owner) || !canRun()) return false;
    const { r, p } = await read(db, owner);
    if (!p || p.status !== 'queued' || p.until <= Date.now() || !ready(p) || !canRun()) return false;
    const taken = change(p, { status: 'claimed' });
    if (!(await cas(db, owner, r, taken))) return false;
    let result = 'failed';
    try { if (canRun() && (await run(payload(taken)))) result = 'started'; } finally { await cas(db, owner, JSON.stringify(taken), change(taken, { status: result })); }
    return result === 'started';
  }

  /** База в памяти: когда бот работает без сборщика. */
  function memory() {
    const rows = new Map();
    return async (cmds) => cmds.map(([cmd, ...a]) => {
      if (cmd === 'GET') return rows.get(a[0]) || null;
      const [, , k, was, value] = a;
      if ((rows.get(k) || '') !== was) return 0;
      rows.set(k, value);
      return 1;
    });
  }
  return { handle, consume, view, fresh, payload, memory, read, pick };
}
