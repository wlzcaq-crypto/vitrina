// Кто пользуется Витриной: приём отметок и экраны для бота автора программы.
// Выкладывается в сборщик на Vercel как api/u.js. Работает только в сборщике автора: у остальных
// список авторских установок «ua» пустой, отметки не принимаются, кнопки в боте нет.
//   POST {i, v, o, h, k}  отметка программы (lib/usage.js), k ключ доступа, если введён; в ответ { ok, blocked, need, key }
//                         need: обязателен ли ключ, key: годится ли этот (lib/hubkeys.js)
//   POST {i, del}      человек отозвал согласие: удаляем сведения о его установке
//   POST {i, want}     запрос на вход вместо ключа, до 5 в сутки; одобрение: lib/hubkeys.js
//   POST {i, appeal}   сообщение автору с экрана «Доступ закрыт», до 5 в сутки; в ответ { ok, reason }
//   POST {do}          экран или действие для бота (ключ x-hub-key), см. act()
// База: us установка → сведения, ub закрытые установки (until: до какого времени, нет — насовсем), ubi закрытые IP (на 30 дней), ua установки автора, dl число скачиваний (на час),
//   uap:установка последнее сообщение от того, кому закрыт доступ (90 дней).
export const USERS = String.raw`
const { redis, one, body, send, authed, tg, clip, hasRedis } = require('../lib/hub.js');
const keys = require('../lib/keys.js');
const DAY = 864e5, KEEP = 90 * DAY, IP_BAN = 30 * DAY, MAX = 5000, PAGE = 8;
const ID = /^[0-9a-f]{24}$/;
const OSES = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' };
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
  const [us, ub, ubi, ua, tz] = await redis([['HGETALL', 'us'], ['HGETALL', 'ub'], ['HGETALL', 'ubi'], ['HKEYS', 'ua'], ['HGET', 'cfg', 'tz']]);
  const now = Date.now(), D = { users: pairs(us), bans: pairs(ub), ips: pairs(ubi), mine: ua || [], tz: tz || 'Europe/Moscow' };
  const old = Object.keys(D.users).filter((k) => !D.users[k] || now - D.users[k].l > KEEP);
  const free = Object.keys(D.ips).filter((k) => !D.ips[k] || D.ips[k].until < now);
  // срок бана вышел: доступ открыт, запись не нужна
  const over = Object.keys(D.bans).filter((k) => D.bans[k] && !active(D.bans[k]));
  for (const k of over) delete D.bans[k];
  if (over.length) await redis([['HDEL', 'ub', ...over], ['DEL', ...over.map((k) => 'uap:' + k)]]);
  for (const k of old) delete D.users[k];
  for (const k of free) delete D.ips[k];
  if (old.length || free.length) await redis([...(old.length ? [['HDEL', 'us', ...old]] : []), ...(free.length ? [['HDEL', 'ubi', ...free]] : [])]);
  // закрытый давно не заходил, сведения удалены: оставляем строку, чтобы доступ можно было вернуть
  for (const k of Object.keys(D.bans)) if (!D.users[k]) D.users[k] = { h: (D.bans[k] || {}).h || '', gone: 1, a: 0, l: 0 };
  return D;
}
const active = (b) => !!b && !(b.until && b.until <= Date.now());
const isMine = (D, id) => D.mine.includes(id);
const shut = (D, id) => (isMine(D, id) ? '' : D.bans[id] ? 'id' : D.ips[D.users[id].ip] ? 'ip' : '');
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
  kb.push([B('🔑 Ключи доступа', 'uk:l:0')], [B('🔄 Обновить', 'us:' + page), B('🏠 Меню', 'm')]);
  return { text: lines.join('\n'), kb };
}

async function userScreen(D, id) {
  const u = D.users[id], s = shut(D, id), key = isMine(D, id) ? null : await keys.ofUser(id);
  const lines = ['💻 <b>' + esc(name(u)) + '</b>' + (isMine(D, id) ? ' (это вы)' : '')];
  if (u.gone) lines.push('', 'Давно не заходил, остальные сведения уже удалены.');
  else lines.push('', 'Город: ' + esc(place(u)) + ' (примерно, по IP)', 'IP: <code>' + esc(u.ip || 'неизвестен') + '</code>', 'Система: ' + esc(OSES[u.o] || 'неизвестна') + ', Витрина ' + esc(u.v), 'Впервые: ' + when(D, u.a), 'Последний раз: ' + when(D, u.l));
  if (!isMine(D, id)) lines.push('Ключ: ' + (key ? '…' + key.tail + (key.off ? ' (отключён)' : '') : 'не введён'));
  if (s === 'id') lines.push('', '🚫 Доступ закрыт' + (D.bans[id] && D.bans[id].at ? ' ' + when(D, D.bans[id].at) : '') + (D.bans[id] && D.bans[id].until ? ', откроется сам ' + when(D, D.bans[id].until) : ' насовсем') + (D.ips[u.ip] ? ', IP тоже закрыт' : '') + '.');
  if (s === 'ip') lines.push('', '🚫 Доступ закрыт: такой же IP, как у закрытого компьютера' + (D.ips[u.ip].h ? ' «' + esc(D.ips[u.ip].h) + '»' : '') + '.');
  const ask = s ? parse(await one('GET', 'uap:' + id)) : null;
  if (ask) lines.push('', '✉️ Написал ' + when(D, ask.at) + ':', esc(ask.t));
  const kb = [];
  if (!isMine(D, id)) kb.push([s ? B('✅ Вернуть доступ', 'uU:' + id) : B('🚫 Закрыть доступ', 'uq:' + id)]);
  const q = isMine(D, id) || s ? null : await keys.request(id);
  if (q) {
    lines.push('', (q.no ? '🚫 Запрос на вход отклонён: ' : '🔔 Просит доступ ' + when(D, q.at) + ': ') + esc(q.t));
    kb.unshift([B('✅ Одобрить', 'uk:y:' + id), ...(q.no ? [] : [B('🚫 Отказать', 'uk:x:' + id)])]);
  }
  if (key) kb.push([B('🔑 Его ключ', 'uk:c:' + key.id)]);
  kb.push([B('👥 К списку', 'us:0'), B('🏠 Меню', 'm')]);
  return { text: lines.join('\n'), kb };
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

// data: us:страница, uc:id карточка, uq:id вопрос, uB:id:дней[:ip] закрыть (0 дней: насовсем), uU:id вернуть
async function act(data) {
  const [cmd, a, b, c] = String(data || '').split(':');
  let D = await load();
  if (!D.mine.length) return { text: 'Список пользователей есть только у автора Витрины.', kb: [[B('🏠 Меню', 'm')]] };
  if (cmd === 'us') return listScreen(D, a);
  if (cmd === 'uk') return keys.act(data, D.users, D.mine);
  if (!D.users[a]) return { ...(await listScreen(D, 0)), toast: 'Этой установки уже нет в списке' };
  if (cmd === 'uc') return userScreen(D, a);
  if (isMine(D, a)) return { ...(await userScreen(D, a)), toast: 'Себе доступ закрыть нельзя' };
  if (cmd === 'uq') return askScreen(D, a);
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
    await redis([['DEL', 'uap:' + a], ['HDEL', 'ub', a], ...(ips.length ? [['HDEL', 'ubi', ...ips]] : [])]);
    toast = 'Доступ открыт';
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
    const ip = clip(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0], 60);
    const now = Date.now();
    const [on, n, , mine, was, banRaw, ipBan] = await redis([['HLEN', 'ua'], ['INCR', 'ur:' + ip], ['EXPIRE', 'ur:' + ip, 3600], ['HEXISTS', 'ua', id], ['HGET', 'us', id], ['HGET', 'ub', id], ['HGET', 'ubi', ip]]);
    if (!on) return send(res, 200, { ok: false, reason: 'off' });
    const banRec = parse(banRaw), ban = !!banRaw && (!banRec || active(banRec));
    if (n > 60) return send(res, 429, { error: 'slow' });
    if (b.want !== undefined) {
      const t = clip(String(b.want || '').trim(), 300), ipUntil = (parse(ipBan) || {}).until || 0, who = parse(was) || { h: clip(b.h, 60) };
      if (!t) return send(res, 200, { ok: false, reason: 'empty' });
      if (ban || ipUntil > now) return send(res, 200, { ok: false, reason: 'blocked' });
      if (mine || (await keys.granted(id))) return send(res, 200, { ok: true, want: true, open: true });
      const [sent] = await redis([['INCR', 'uan:' + id], ['EXPIRE', 'uan:' + id, 86400]]);
      if (sent > 5) return send(res, 200, { ok: false, reason: 'many' });
      await keys.ask(id, t, name(who));
      await tg('🔔 Просит доступ к Витрине: ' + name(who) + ', ' + place(who) + '\n\n' + t, [[B('✅ Одобрить', 'uk:y:' + id), B('🚫 Отказать', 'uk:x:' + id)], [B('Открыть', 'uc:' + id)]]).catch(() => {});
      return send(res, 200, { ok: true, want: true });
    }
    if (b.appeal !== undefined) {
      const t = clip(String(b.appeal || '').trim(), 1000), ipUntil = (parse(ipBan) || {}).until || 0;
      if (!t) return send(res, 200, { ok: false, reason: 'empty' });
      if (mine || !(ban || ipUntil > now)) return send(res, 200, { ok: false, reason: 'open' });
      const [sent] = await redis([['INCR', 'uan:' + id], ['EXPIRE', 'uan:' + id, 86400]]);
      if (sent > 5) return send(res, 200, { ok: false, reason: 'many' });
      const who = parse(was) || {};
      await one('SET', 'uap:' + id, JSON.stringify({ at: now, t }), 'EX', KEEP / 1000);
      const told = await tg('✉️ Просит вернуть доступ: ' + name(who) + ', ' + place(who) + '\n\n' + t, [[B('Открыть', 'uc:' + id), B('✅ Вернуть доступ', 'uU:' + id)]]);
      return send(res, 200, { ok: told, appeal: told });
    }
    if (b.del) { await one('DEL', 'uap:' + id); await one('HDEL', 'ukq', id); await one('HDEL', 'us', id); await keys.release(id); return send(res, 200, { ok: true }); }
    const byIp = parse(ipBan);
    const blocked = !mine && (!!ban || !!(byIp && byIp.until > now));
    // до какого времени закрыто: 0 насовсем
    const till = blocked ? { until: ban ? (banRec || {}).until || 0 : byIp.until } : {};
    const old = parse(was);
    const u = { a: (old && old.a) || now, l: now, v: clip(b.v, 20), o: OSES[b.o] ? b.o : '', h: clip(b.h, 60), ip, c: head(req, 'x-vercel-ip-city'), k: head(req, 'x-vercel-ip-country') };
    if (!old) {
      // накрутка: не больше 10 новых установок с одного IP за сутки и 5000 всего
      const [fresh, , total] = await redis([['INCR', 'un:' + ip], ['EXPIRE', 'un:' + ip, 86400], ['HLEN', 'us']]);
      if (fresh > 10 || total >= MAX) return send(res, 200, { ok: true, blocked, ...till, ...(await access(b, id, mine, blocked)) });
    }
    await one('HSET', 'us', id, JSON.stringify(u));
    if (!old && !mine) await tg('👤 Новый пользователь Витрины\n' + name(u) + ', ' + place(u) + '\nIP: ' + (ip || 'неизвестен') + ', версия ' + u.v + (blocked ? '\nДоступ для него закрыт.' : ''), [[B('Открыть', 'uc:' + id), B('👥 Все', 'us:0')]]).catch(() => {});
    return send(res, 200, { ok: true, blocked, ...till, ...(await access(b, id, mine, blocked)) });
  } catch (e) {
    console.error('u', e && e.message);
    return send(res, 500, { error: 'Сбой, попробуйте позже' });
  }
};
module.exports.act = act;
// раз в день (api/cron.js): сведения о тех, кто не заходил 90 дней, удаляются
module.exports.clean = async () => { if (await one('HLEN', 'ua')) await load(); };
`;
