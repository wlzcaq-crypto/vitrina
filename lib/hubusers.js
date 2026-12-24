// Кто пользуется Витриной: приём отметок и экраны для бота автора программы.
// Выкладывается в сборщик на Vercel как api/u.js. Работает только в сборщике автора: у остальных
// список авторских установок «ua» пустой, отметки не принимаются, кнопки в боте нет.
//   POST {i, v, o, h, k}  отметка программы (lib/usage.js), k ключ доступа, если введён; в ответ { ok, blocked, need, key }
//                         need: обязателен ли ключ, key: годится ли этот (lib/hubkeys.js)
//                         s: {os, cpu, mem, up} сведения о системе только по дополнительному согласию, seen: номер прочитанного сообщения
//                         в ответе ещё off: отключённые функции, msg: {id, t} сообщение автора
//   POST {i, del}      человек отозвал согласие: удаляем сведения о его установке
//   POST {i, want}     запрос на вход вместо ключа, до 5 в сутки; одобрение: lib/hubkeys.js
//   POST {i, appeal}   сообщение автору с экрана «Доступ закрыт», до 5 в сутки; в ответ { ok, reason }
//   POST {do}          экран или действие для бота (ключ x-hub-key), см. act()
// База: us установка → сведения (s система), ufn отключённые функции, umsg последнее сообщение автора {t, at, seen}, ub закрытые установки (until: до какого времени, нет — насовсем), ubi закрытые IP (на 30 дней), ua установки автора, dl число скачиваний (на час),
//   uap:установка последнее сообщение от того, кому закрыт доступ (90 дней).
//   udeny точные IP из списка автора, cfg.denyIps = '1' включает проверку. Ручные запреты в ubi независимы.
export const USERS = String.raw`
const { redis, one, body, send, authed, tg, clip, hasRedis } = require('../lib/hub.js');
const keys = require('../lib/keys.js');
const DAY = 864e5, KEEP = 90 * DAY, IP_BAN = 30 * DAY, MAX = 5000, PAGE = 8;
const ID = /^[0-9a-f]{24}$/;
const OSES = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' };
// функции Витрины, которые автор может отключить (те же коды в lib/usage.js)
const PARTS = [['search', 'Поиск заведений'], ['send', 'Рассылка'], ['demo', 'Демо-сайты'], ['ai', 'Нейросеть'], ['bot', 'Telegram-бот']];
const parse = (x) => { try { return JSON.parse(x) || null; } catch { return null; } };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const B = (text, data) => ({ text, callback_data: data });
const head = (req, k) => { try { return clip(decodeURIComponent(req.headers[k] || ''), 60); } catch { return ''; } };
const name = (u) => u.h || 'Без имени';
const place = (u) => [u.c, u.k].filter(Boolean).join(', ') || 'место неизвестно';
function pairs(flat) {
  const out = {};
  if (Array.isArray(flat)) for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = parse(flat[i + 1]);
  else for (const k of Object.keys(flat || {})) out[k] = parse(flat[k]);
  return out;
}

async function load() {
  const [us, ub, ubi, ua, tz, enabled, deny, off, uk] = await redis([
    ['HGETALL', 'us'], ['HGETALL', 'ub'], ['HGETALL', 'ubi'], ['HKEYS', 'ua'], ['HGET', 'cfg', 'tz'],
    ['HGET', 'cfg', 'denyIps'], ['HKEYS', 'udeny'], ['HKEYS', 'ufn'], ['HGETALL', 'uk'],
  ]);
  const now = Date.now(), D = { users: pairs(us), bans: pairs(ub), ips: pairs(ubi), mine: ua || [], tz: tz || 'Europe/Moscow', enabled: enabled === '1', deny: new Set(deny || []), keys: pairs(uk), resets: {} };
  const old = Object.keys(D.users).filter((k) => !D.users[k] || now - D.users[k].l > KEEP);
  const free = Object.keys(D.ips).filter((k) => !D.ips[k] || D.ips[k].until <= now);
  // срок бана вышел: доступ открыт, запись не нужна
  const over = Object.keys(D.bans).filter((k) => D.bans[k] && !active(D.bans[k]));
  for (const k of over) delete D.bans[k];
  for (const k of old) delete D.users[k];
  for (const user of Object.values(D.users)) user.ip = keys.exactIp(user.ip);
  for (const k of free) delete D.ips[k];
  if (over.length) await redis([['HDEL', 'ub', ...over], ...clearAppeals(D, over)]);
  if (old.length || free.length) await redis([...(old.length ? [['HDEL', 'us', ...old], ['HDEL', 'umsg', ...old]] : []), ...(free.length ? [['HDEL', 'ubi', ...free]] : [])]);
  // Карточки без сведений об установке существуют только на экране, пока можно снять ограничение.
  for (const [key, x] of Object.entries(D.keys)) {
    for (const id of Object.keys(x?.out || {})) (D.resets[id] ||= []).push(key);
  }
  for (const k of [...Object.keys(D.bans), ...off, ...Object.keys(D.resets)]) {
    if (!D.users[k]) D.users[k] = { h: D.bans[k]?.h || 'Установка …' + k.slice(-6), gone: 1, a: 0, l: 0 };
  }
  return D;
}
const active = (b) => !!b && !(b.until && b.until <= Date.now());
const isMine = (D, id) => D.mine.includes(id);
const listed = (D, id) => D.enabled && !isMine(D, id) && D.deny.has(D.users[id]?.ip);
const shut = (D, id) => (isMine(D, id) ? '' : D.bans[id] ? 'id' : D.ips[D.users[id]?.ip] ? 'ip' : listed(D, id) ? 'list' : '');
function clearAppeals(D, ids) {
  const open = ids.filter((id) => !shut(D, id));
  return open.length ? [['DEL', ...open.map((id) => 'uap:' + id)]] : [];
}
const when = (D, t) => { try { return new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: D.tz }); } catch { return new Date(t).toISOString().slice(0, 16); } };

// скачивания: GitHub отдаёт только число, без имён. Спрашиваем не чаще раза в час, не ответил: строки просто нет
async function downloads() {
  const was = parse(await one('GET', 'dl'));
  if (was) return was;
  try {
    const r = await fetch((process.env.GH_API || 'https://api.github.com') + '/repos/wlzcaq-crypto/vitrina/releases?per_page=100', { headers: { accept: 'application/vnd.github+json', 'user-agent': 'vitrina-hub', ...(process.env.GH_TOKEN ? { authorization: 'Bearer ' + process.env.GH_TOKEN } : {}) }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const list = (await r.json()).filter((x) => !x.draft);
    if (!list.length) return null;
    const count = (x, re) => (x.assets || []).reduce((n, a) => n + (re.test(a.name) ? a.download_count || 0 : 0), 0);
    const by = (x) => [count(x, /\.exe$/i), count(x, /\.dmg$/i), count(x, /\.(deb|appimage)$/i)];
    const top = by(list[0]), all = list.reduce((s, x) => by(x).map((n, i) => n + s[i]), [0, 0, 0]);
    const d = { v: clip(list[0].tag_name, 20).replace(/^v/, ''), top, all };
    await one('SET', 'dl', JSON.stringify(d), 'EX', 3600);
    return d;
  } catch { return null; }
}
const osLine = (n) => ['Windows ' + n[0], 'Mac ' + n[1], 'Linux ' + n[2]].join(', ');

async function listScreen(D, page) {
  const now = Date.now(), ids = Object.keys(D.users).sort((a, b) => D.users[b].l - D.users[a].l);
  const seen = (d) => ids.filter((k) => now - D.users[k].l < d * DAY).length;
  const pages = Math.max(1, Math.ceil(ids.length / PAGE));
  page = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  const vers = {};
  for (const k of ids) if (D.users[k].v) vers[D.users[k].v] = (vers[D.users[k].v] || 0) + 1;
  const lines = ['👥 <b>Пользователи Витрины</b>', '', 'Компьютеров всего: <b>' + ids.filter((k) => !D.users[k].gone).length + '</b>', 'За сутки: <b>' + seen(1) + '</b>, за неделю: <b>' + seen(7) + '</b>'];
  const closed = ids.filter((k) => shut(D, k)).length;
  if (closed) lines.push('Доступ закрыт: <b>' + closed + '</b>');
  const vs = Object.entries(vers).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v, n]) => esc(v) + ': ' + n);
  if (vs.length) lines.push('Версии: ' + vs.join(', '));
  const dl = await downloads();
  if (dl) lines.push('', '⬇️ Скачали ' + esc(dl.v) + ': ' + osLine(dl.top), 'За всё время: ' + osLine(dl.all), 'Это число с GitHub вместе с обновлениями и нашими проверками. Кто скачал, он не сообщает.');
  lines.push('', 'Видны версии с 0.5.4 и только те, кто принял новые условия.');
  const kb = ids.slice(page * PAGE, page * PAGE + PAGE).map((k) => {
    const u = D.users[k];
    return [B((isMine(D, k) ? '⭐ ' : shut(D, k) ? '🚫 ' : '💻 ') + clip(name(u), 26) + (u.c ? ' · ' + clip(u.c, 18) : ''), 'uc:' + k)];
  });
  const nav = [];
  if (page > 0) nav.push(B('◀️', 'us:' + (page - 1)));
  if (page < pages - 1) nav.push(B('▶️', 'us:' + (page + 1)));
  if (nav.length) kb.push(nav);
  const wait = (await keys.requests()).length;
  if (wait) kb.unshift([B('🔔 Просят доступ: ' + wait, 'uk:q:0')]);
  kb.push([B('🔑 Ключи доступа', 'uk:l:0')], [B('🚫 Запрещённые IP', 'ui:l:0')], [B('🔄 Обновить', 'us:' + page), B('🏠 Меню', 'm')]);
  return { text: lines.join('\n'), kb };
}

function ipScreen(D, page = 0, toast = '') {
  const ips = [...D.deny].sort(), pages = Math.max(1, Math.ceil(ips.length / PAGE));
  page = Math.min(Math.max(0, Math.floor(Number(page) || 0)), pages - 1);
  const lines = ['🚫 <b>Запрещённые IP</b>', '', 'Список <b>' + (D.enabled ? 'включён' : 'выключен') + '</b>. Адресов: ' + ips.length + '.',
    'Проверяем только точное совпадение с адресом подключения. Можно добавить известные вам адреса VPN и прокси. Общий IP закроет доступ всем, кто с него заходит, кроме вас.',
    '', 'Выключение списка сохранит адреса. Ручные запреты в карточках останутся в силе.'];
  const kb = [[B('➕ Добавить адреса', 'ui:add')], [D.enabled ? B('Выключить список', 'ui:off') : B('Включить список', 'ui:on')]];
  if (ips.length) {
    lines.push('', 'Нажмите на адрес, чтобы снять запрет.' + (pages > 1 ? ' Страница ' + (page + 1) + ' из ' + pages + '.' : ''));
    for (const ip of ips.slice(page * PAGE, page * PAGE + PAGE)) kb.push([B(ip, 'ui:d:' + ip)]);
    const nav = [];
    if (page > 0) nav.push(B('◀️', 'ui:l:' + (page - 1)));
    if (page < pages - 1) nav.push(B('▶️', 'ui:l:' + (page + 1)));
    if (nav.length) kb.push(nav);
  }
  kb.push([B('👥 Пользователи', 'us:0'), B('🏠 Меню', 'm')]);
  return { text: lines.join('\n'), kb, toast };
}
async function ipAction(D, data) {
  const [, cmd, ...rest] = data.split(':'), value = rest.join(':');
  const cancel = [[B('Отмена', 'ui:l:0')]];
  const own = new Set(D.mine.map((id) => D.users[id]?.ip).filter(Boolean));
  const ownWarning = 'Ваш текущий IP нельзя запрещать. Уберите его из списка.';
  if (cmd === 'add') return {
    text: 'Пришлите точные адреса IPv4 или IPv6 одним сообщением. Разделяйте их пробелами, запятыми, точками с запятой или переносами строк.\n\nПример\n<code>192.0.2.10\n2001:db8::1</code>\n\nДиапазоны и подсети не принимаются.' + (D.enabled ? ' Список включён, новые адреса сразу попадут под запрет.' : ''),
    kb: cancel, waitIp: true,
  };
  if (cmd === 'save') {
    const ips = new Set(value.split(/[\s,;]+/).filter(Boolean).map(keys.exactIp));
    if (!ips.size || ips.has('')) return ipScreen(D, 0, 'Есть неверный адрес. Ничего не добавлено. Нужны точные IPv4 или IPv6.');
    if ([...ips].some((ip) => own.has(ip))) return ipScreen(D, 0, ownWarning);
    const add = [...ips].filter((ip) => !D.deny.has(ip));
    if (D.deny.size + add.length > MAX) return ipScreen(D, 0, 'Список вмещает до ' + MAX + ' адресов. Ничего не добавлено.');
    if (add.length) await one('HSET', 'udeny', ...add.flatMap((ip) => [ip, '1']));
    for (const ip of add) D.deny.add(ip);
    return ipScreen(D, 0, add.length ? 'Добавлено адресов: ' + add.length : 'Все адреса уже есть в списке');
  }
  if (cmd === 'on' || cmd === 'off') {
    if (cmd === 'on' && [...own].some((ip) => D.deny.has(ip))) return ipScreen(D, 0, ownWarning);
    const affected = Object.keys(D.users).filter((id) => listed(D, id));
    D.enabled = cmd === 'on';
    await redis([['HSET', 'cfg', 'denyIps', D.enabled ? '1' : '0'], ...clearAppeals(D, affected)]);
    return ipScreen(D, 0, D.enabled ? 'Список включён' : 'Список выключен');
  }
  if (cmd === 'd' || cmd === 'remove') {
    const ip = keys.exactIp(value);
    if (!ip || !D.deny.has(ip)) return ipScreen(D, 0, 'Такого адреса в списке нет');
    if (cmd === 'd') return { text: 'Удалить <code>' + ip + '</code> из списка для всех пользователей? Отдельные ручные запреты останутся в силе.', kb: [[B('Снять запрет', 'ui:remove:' + ip)], ...cancel] };
    const affected = Object.keys(D.users).filter((id) => listed(D, id) && D.users[id].ip === ip);
    D.deny.delete(ip);
    await redis([['HDEL', 'udeny', ip], ...clearAppeals(D, affected)]);
    return ipScreen(D, 0, 'Адрес удалён из списка');
  }
  return ipScreen(D, value);
}

async function userScreen(D, id) {
  const u = D.users[id], s = shut(D, id), key = isMine(D, id) ? null : keys.ofUser(id, D.keys);
  const lines = ['💻 <b>' + esc(name(u)) + '</b>' + (isMine(D, id) ? ' (это вы)' : '')];
  if (u.gone) lines.push('', 'Сведения об установке удалены. Здесь можно снять оставшиеся ограничения.');
  else lines.push('', 'Город: ' + esc(place(u)) + ' (примерно, по IP)', 'IP: <code>' + esc(u.ip || 'неизвестен') + '</code>', 'Система: ' + esc((u.s && u.s.os) || OSES[u.o] || 'неизвестна') + ', Витрина ' + esc(u.v), ...(u.s ? ['Процессор: ' + esc(u.s.cpu || 'неизвестен'), 'Память: ' + (u.s.mem ? u.s.mem + ' ГБ' : 'неизвестна'), 'Текущий сеанс на момент отметки: ' + u.s.up + ' мин'] : []), 'Впервые: ' + when(D, u.a), 'Последний раз: ' + when(D, u.l));
  if (!isMine(D, id)) lines.push('Ключ: ' + (key ? '…' + key.tail + (key.off ? ' (отключён)' : '') : 'не введён'));
  if (s === 'id') lines.push('', '🚫 Доступ закрыт' + (D.bans[id] && D.bans[id].at ? ' ' + when(D, D.bans[id].at) : '') + (D.bans[id] && D.bans[id].until ? ', откроется сам ' + when(D, D.bans[id].until) : ' насовсем') + (D.ips[u.ip] ? ', IP тоже закрыт' : '') + '.');
  if (s === 'ip') lines.push('', '🚫 Доступ закрыт: такой же IP, как у закрытого компьютера' + (D.ips[u.ip].h ? ' «' + esc(D.ips[u.ip].h) + '»' : '') + '.');
  if (listed(D, id)) lines.push('', '🚫 Доступ закрыт по списку запрещённых IP.');
  const ask = s ? parse(await one('GET', 'uap:' + id)) : null;
  if (ask) lines.push('', '✉️ Написал ' + when(D, ask.at) + ':', esc(ask.t));
  const [offRaw, msgRaw] = await redis([['HGET', 'ufn', id], ['HGET', 'umsg', id]]), off = parse(offRaw) || [], msg = parse(msgRaw);
  if (off.length) lines.push('', '⛔️ Отключено: ' + PARTS.filter((p) => off.includes(p[0])).map((p) => p[1]).join(', '));
  if (msg) lines.push('', '💬 Ты написал ' + when(D, msg.at) + (msg.seen ? ', прочитано ' + when(D, msg.seen) : ', ещё не прочитано') + ':', esc(clip(msg.t, 300)));
  const kb = [];
  if (!isMine(D, id) && (!u.gone || s)) kb.push([s && s !== 'list' ? B(listed(D, id) ? 'Снять ручной запрет' : '✅ Вернуть доступ', 'uU:' + id) : B(s ? '🚫 Запретить и на компьютере' : '🚫 Закрыть доступ', 'uq:' + id)]);
  if (listed(D, id)) kb.push([B('Снять запрет с IP', 'ui:d:' + u.ip)]);
  const q = isMine(D, id) || s ? null : await keys.request(id);
  if (q) {
    lines.push('', (q.no ? '🚫 Запрос на вход отклонён: ' : '🔔 Просит доступ ' + when(D, q.at) + ': ') + esc(q.t));
    kb.unshift([B('✅ Одобрить', 'uk:y:' + id), ...(q.no ? [] : [B('🚫 Отказать', 'uk:x:' + id)])]);
  }
  if (!isMine(D, id) && (!u.gone || off.length)) kb.push([...(u.gone ? [] : [B('💬 Написать', 'uw:' + id)]), B('⛔️ Функции', 'uf:' + id)]);
  if (key) kb.push([B('🔑 Его ключ', 'uk:c:' + key.id), ...(key.off ? [] : [B('♻️ Сбросить ключ', 'ur:' + id)])]);
  if (!isMine(D, id) && D.resets[id]) kb.push([B('🔓 Сброшенные ключи: ' + D.resets[id].length, 'ur:' + id + ':allow:0')]);
  kb.push([B('👥 К списку', 'us:0'), B('🏠 Меню', 'm')]);
  return { text: lines.join('\n'), kb };
}

async function partsScreen(D, id) {
  const off = parse(await one('HGET', 'ufn', id)) || [];
  if (D.users[id].gone && !off.length) return { ...(await listScreen(await load(), 0)), toast: 'Все функции доступны' };
  return { text: '⛔️ <b>Функции Витрины у «' + esc(name(D.users[id])) + '»</b>\n\nНажми, чтобы отключить или вернуть. Дойдёт в течение получаса, человек увидит, что именно отключил автор. База и файлы остаются. Работает в версиях, где есть эта настройка.', kb: [...PARTS.map(([c, t]) => [B((off.includes(c) ? '🚫 ' : '✅ ') + t, 'uF:' + id + ':' + c)]), [B('⬅️ К человеку', 'uc:' + id)]] };
}

function resetScreen(D, id, n) {
  const all = D.resets[id] || [], pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(Math.max(0, Math.floor(Number(n) || 0)), pages - 1);
  const kb = all.slice(page * PAGE, page * PAGE + PAGE).map((key) => [B('Разрешить …' + D.keys[key].k.slice(-4), 'uR:' + id + ':allow:' + key)]);
  const nav = [];
  if (page > 0) nav.push(B('◀️', 'ur:' + id + ':allow:' + (page - 1)));
  if (page < pages - 1) nav.push(B('▶️', 'ur:' + id + ':allow:' + (page + 1)));
  if (nav.length) kb.push(nav);
  kb.push([B('Отмена', 'uc:' + id)]);
  return { text: '🔓 <b>Сброшенные ключи</b>\n\nВыберите ключ, который можно снова ввести на этом компьютере. Отключённый ключ или занятый всеми разрешёнными компьютерами по-прежнему не подойдёт.', kb };
}

const TERMS = [[1, '1 день'], [7, '7 дней'], [30, '30 дней'], [0, 'Насовсем']];
const sameIp = (D, id) => Object.keys(D.users).filter((k) => k !== id && D.users[k].ip && D.users[k].ip === D.users[id].ip);
function askScreen(D, id) {
  const u = D.users[id], near = sameIp(D, id), own = near.some((k) => isMine(D, k));
  const lines = ['🚫 Закрыть доступ «<b>' + esc(name(u)) + '</b>»?', '', 'Витрина на этом компьютере перестанет открываться, рассылка и бот остановятся. База и файлы человека останутся на месте. Сработает при следующем запуске или в течение получаса, а на версиях до 0.6.3 в течение трёх часов.'];
  if (own) lines.push('', 'По IP закрыть нельзя: у вас сейчас такой же адрес.');
  else if (u.ip) lines.push('', 'Вместе с IP: он закрывается на тот же срок, но не дольше 30 дней, адреса часто меняются и бывают общими.' + (near.length ? ' Сейчас с этого же IP заходят ещё: ' + near.length + ', они тоже потеряют доступ.' : ''));
  const kb = [];
  const ip = u.ip && !own;
  for (const [n, t] of TERMS) kb.push([B(t, 'uB:' + id + ':' + n), ...(ip ? [B(t + ' и IP', 'uB:' + id + ':' + n + ':ip')] : [])]);
  kb.push([B('Отмена', 'uc:' + id)]);
  return { text: lines.join('\n'), kb };
}

// data: us:страница, uc:id карточка, uq:id вопрос, uB:id:дней[:ip] закрыть (0 дней: насовсем), uU:id вернуть,
//   uf:id функции, uF:id:код отключить или вернуть, uw:id написать (в ответе wait: ждём текст), um:id:текст, ur:id вопрос о сбросе ключа, uR:id сбросить
async function act(data) {
  const [cmd, a, b, c] = String(data || '').split(':');
  let D = await load();
  if (!D.mine.length) return { text: 'Список пользователей есть только у автора Витрины.', kb: [[B('🏠 Меню', 'm')]] };
  if (cmd === 'us') return listScreen(D, a);
  if (cmd === 'ui') return ipAction(D, String(data));
  if (cmd === 'uk') return keys.act(data, D.users, D.mine, (id) => shut(D, id));
  if (!ID.test(a) || !D.users[a]) return { ...(await listScreen(D, 0)), toast: 'Этой установки уже нет в списке' };
  if (cmd === 'uc') return userScreen(D, a);
  if (isMine(D, a)) return { ...(await userScreen(D, a)), toast: 'Себе доступ закрыть нельзя' };
  if (D.users[a].gone && !['uU', 'uf', 'uF', 'ur', 'uR'].includes(cmd)) return userScreen(D, a);
  if (cmd === 'uq') return askScreen(D, a);
  if (cmd === 'uf') return partsScreen(D, a);
  if (cmd === 'uF') {
    const part = PARTS.find((p) => p[0] === b), was = parse(await one('HGET', 'ufn', a)) || [];
    if (D.users[a].gone && !was.includes(b)) return partsScreen(D, a);
    if (!part) return partsScreen(D, a);
    const off = was.includes(b) ? was.filter((x) => x !== b) : [...was, b];
    await one(...(off.length ? ['HSET', 'ufn', a, JSON.stringify(off)] : ['HDEL', 'ufn', a]));
    return { ...(await partsScreen(D, a)), toast: part[1] + (off.includes(b) ? ': отключено' : ': снова работает') };
  }
  if (cmd === 'uw') return { text: '💬 Напиши одним сообщением, что показать «<b>' + esc(name(D.users[a])) + '</b>» в Витрине. Новое сообщение заменит прежнее.', kb: [[B('Отмена', 'uc:' + a)]], wait: a };
  if (cmd === 'um') {
    const t = clip(String(data).slice(4 + a.length).trim(), 1000);
    if (t) await one('HSET', 'umsg', a, JSON.stringify({ t, at: Date.now() }));
    return { ...(await userScreen(D, a)), toast: t ? 'Отправлено, появится в Витрине в течение получаса' : 'Пустое сообщение не отправил' };
  }
  if (cmd === 'ur' && b === 'allow') return resetScreen(D, a, c);
  if (cmd === 'ur') return { text: '♻️ Сбросить ключ у «<b>' + esc(name(D.users[a])) + '</b>»?\n\nНа этом компьютере он больше не подойдёт. Если вход по ключу включён, человек увидит экран входа и сможет ввести другой ключ или отправить запрос. На других компьютерах ключ работает дальше.', kb: [[B('Да, сбросить', 'uR:' + a), B('Нет', 'uc:' + a)]] };
  if (cmd === 'uR') {
    const allow = b === 'allow';
    const changed = allow ? D.resets[a]?.includes(c) && await keys.allowKey(a, c) : await keys.reset(a);
    const toast = allow ? (changed ? 'Ключ можно снова ввести' : 'Ограничение уже снято') : (changed ? 'Ключ сброшен' : 'Ключа уже нет');
    D = await load();
    return { ...(await (D.users[a] ? userScreen(D, a) : listScreen(D, 0))), toast };
  }
  const u = D.users[a], now = Date.now();
  let toast = '';
  if (cmd === 'uB') {
    const days = Math.min(365, Math.max(0, parseInt(b, 10) || 0)), until = days ? now + days * DAY : 0;
    const cmds = [['HSET', 'ub', a, JSON.stringify({ at: now, h: u.h, ...(until ? { until } : {}) })]];
    const byIp = (b === 'ip' || c === 'ip') && u.ip && !sameIp(D, a).some((k) => isMine(D, k));
    if (byIp) cmds.push(['HSET', 'ubi', u.ip, JSON.stringify({ at: now, until: Math.min(until || Infinity, now + IP_BAN), id: a, h: u.h })]);
    await redis(cmds);
    toast = 'Доступ закрыт' + (until ? ' до ' + when(D, until) : '') + (byIp ? ', IP тоже' : '');
  } else if (cmd === 'uU') {
    const ips = Object.keys(D.ips).filter((k) => k === u.ip || D.ips[k].id === a);
    await redis([...(listed(D, a) ? [] : [['DEL', 'uap:' + a]]), ['HDEL', 'ub', a], ...(ips.length ? [['HDEL', 'ubi', ...ips]] : [])]);
    toast = listed(D, a) ? 'Ручной запрет снят. IP остаётся в списке запрещённых.' : 'Доступ открыт';
  }
  D = await load();
  return { ...(await (D.users[a] ? userScreen(D, a) : listScreen(D, 0))), toast };
}

// нужен ли ключ и годится ли присланный. Закрытому компьютеру место за ключом не занимаем
async function access(b, id, mine, blocked) {
  const need = await keys.mode();
  if (mine) return { need, key: 'ok' };
  const key = b.k ? await keys.use(clip(b.k, 40), id, clip(b.h, 60), !blocked) : '';
  if (key === 'ok' || blocked) return { need, key };
  // доступ выдан этой установке: одобрили запрос или она была до включения входа по ключу
  const k = await keys.granted(id);
  // q: программа умеет принять ключ в ответе. Старой просто не говорим, что ключ нужен
  if (k) return b.q ? { need, key: 'ok', k } : { need: need === 'all' ? '' : need, key };
  const q = await keys.request(id);
  return { need, key, ask: q ? (q.no ? 'no' : 'wait') : '' };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
  if (!hasRedis()) return send(res, 200, { ok: false, reason: 'off' });
  try {
    const b = await body(req);
    if (b.do) {
      if (!authed(req)) return send(res, 401, { error: 'key' });
      // адрес сборщика для ссылки на скачивание: бот на Vercel сам его не знает
      if (/^[a-z0-9-]+\.vercel\.app$/.test(req.headers.host || '')) await one('HSET', 'cfg', 'host', req.headers.host);
      return send(res, 200, { ok: true, ...(await act(b.do)) });
    }
    const id = String(b.i || '');
    if (!ID.test(id)) return send(res, 400, { error: 'bad' });
    const ip = keys.ipOf(req);
    const now = Date.now();
    const [on, n, , was, ...checks] = await redis([['HLEN', 'ua'], ['INCR', 'ur:' + ip], ['EXPIRE', 'ur:' + ip, 3600], ['HGET', 'us', id], ...keys.checks(id, ip)]);
    if (!on) return send(res, 200, { ok: false, reason: 'off' });
    const [mine] = checks, { blocked, until, listed: hit } = keys.restriction(...checks);
    if (n > 60) return send(res, 429, { error: 'slow' });
    if (b.want !== undefined) {
      const t = clip(String(b.want || '').trim(), 300), who = parse(was) || { h: clip(b.h, 60) };
      if (!t) return send(res, 200, { ok: false, reason: 'empty' });
      if (blocked) return send(res, 200, { ok: false, reason: 'blocked' });
      if (mine || (await keys.granted(id))) return send(res, 200, { ok: true, want: true, open: true });
      const [sent] = await redis([['INCR', 'uan:' + id], ['EXPIRE', 'uan:' + id, 86400]]);
      if (sent > 5) return send(res, 200, { ok: false, reason: 'many' });
      await keys.ask(id, t, name(who));
      await tg('🔔 Просит доступ к Витрине: ' + name(who) + ', ' + place(who) + '\n\n' + t, [[B('✅ Одобрить', 'uk:y:' + id), B('🚫 Отказать', 'uk:x:' + id)], [B('Открыть', 'uc:' + id)]]).catch(() => {});
      return send(res, 200, { ok: true, want: true });
    }
    if (b.appeal !== undefined) {
      const t = clip(String(b.appeal || '').trim(), 1000);
      if (!t) return send(res, 200, { ok: false, reason: 'empty' });
      if (!blocked) return send(res, 200, { ok: false, reason: 'open' });
      const [sent] = await redis([['INCR', 'uan:' + id], ['EXPIRE', 'uan:' + id, 86400]]);
      if (sent > 5) return send(res, 200, { ok: false, reason: 'many' });
      const who = parse(was) || {};
      await one('SET', 'uap:' + id, JSON.stringify({ at: now, t }), 'EX', KEEP / 1000);
      const action = hit ? B('Снять запрет с IP', 'ui:d:' + ip) : B('✅ Вернуть доступ', 'uU:' + id);
      const told = await tg('✉️ Просит вернуть доступ: ' + name(who) + ', ' + place(who) + (hit ? '\nЗапрещённый IP: ' + ip : '') + '\n\n' + t, [[B('Открыть', 'uc:' + id), action]]).catch(() => false);
      return send(res, 200, { ok: told, appeal: told });
    }
    if (b.del) {
      // Отзыв согласия удаляет сведения и освобождает ключ. Снять действующие запреты может только автор.
      const cmds = [['DEL', 'uap:' + id], ['HDEL', 'ukq', id], ['HDEL', 'us', id], ['HDEL', 'umsg', id]];
      const ban = parse(checks[1]);
      if (ban) {
        if (ban.h) cmds.push(['HSET', 'ub', id, JSON.stringify({ ...ban, h: undefined })]);
        const ips = pairs(await one('HGETALL', 'ubi'));
        for (const [k, x] of Object.entries(ips)) {
          if (x?.id === id && x.h) cmds.push(['HSET', 'ubi', k, JSON.stringify({ ...x, h: undefined })]);
        }
      }
      await redis(cmds);
      await keys.release(id);
      return send(res, 200, { ok: true });
    }
    // до какого времени закрыто: 0 насовсем
    const till = blocked ? { until } : {};
    const old = parse(was);
    const u = { a: (old && old.a) || now, l: now, v: clip(b.v, 20), o: OSES[b.o] ? b.o : '', h: clip(b.h, 60), ip, c: head(req, 'x-vercel-ip-city'), k: head(req, 'x-vercel-ip-country') };
    if (hit) u.listed = true;
    // Сведения о системе разрешены только после отдельного выбора в окне согласия.
    if (b.device === true && b.s && typeof b.s === 'object') {
      u.s = { os: clip(b.s.os, 80), cpu: clip(b.s.cpu, 60), mem: Math.max(0, Math.min(4096, Math.round(Number(b.s.mem)) || 0)), up: Math.max(0, Math.min(1e7, Math.floor(Number(b.s.up)) || 0)) };
    }
    if (!old) {
      // накрутка: не больше 10 новых установок с одного IP за сутки и 5000 всего
      const [fresh, , total] = await redis([['INCR', 'un:' + ip], ['EXPIRE', 'un:' + ip, 86400], ['HLEN', 'us']]);
      if (fresh > 10 || total >= MAX) {
        const off = mine ? [] : parse(await one('HGET', 'ufn', id)) || [];
        return send(res, 200, { ok: true, blocked, ...till, off, ...(await access(b, id, mine, blocked)) });
      }
    }
    const [, offRaw, msgRaw] = await redis([['HSET', 'us', id, JSON.stringify(u)], ['HGET', 'ufn', id], ['HGET', 'umsg', id], ...(!blocked && old?.listed ? [['DEL', 'uap:' + id]] : [])]), msg = parse(msgRaw);
    if (msg && !msg.seen && b.seen && Number(b.seen) === msg.at) { msg.seen = now; await one('HSET', 'umsg', id, JSON.stringify(msg)); }
    const extra = { off: mine ? [] : parse(offRaw) || [], ...(msg && !msg.seen ? { msg: { id: msg.at, t: msg.t } } : {}) };
    if (!mine && (!old || (hit && (!old.listed || old.ip !== ip)))) {
      const title = old ? '🚫 Доступ к Витрине закрыт' : '👤 Новый пользователь Витрины';
      const why = hit ? '\nАдрес в списке запрещённых IP. Доступ закрыт.' : blocked ? '\nДоступ для него закрыт.' : '';
      await tg(title + '\n' + name(u) + ', ' + place(u) + '\nIP: ' + (ip || 'неизвестен') + ', версия ' + u.v + why, [[B('Открыть', 'uc:' + id), B('👥 Все', 'us:0')]]).catch(() => {});
    }
    return send(res, 200, { ok: true, blocked, ...till, ...extra, ...(await access(b, id, mine, blocked)) });
  } catch (e) {
    console.error('u', e && e.message);
    return send(res, 500, { error: 'Сбой, попробуйте позже' });
  }
};
module.exports.act = act;
// раз в день (api/cron.js): сведения о тех, кто не заходил 90 дней, удаляются
module.exports.clean = async () => { if (await one('HLEN', 'ua')) await load(); };
`;
