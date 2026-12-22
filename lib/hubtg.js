// Telegram-бот в сборщике на Vercel (api/tg.js). Бот живёт там всегда, компьютер не нужен.
//   • Компьютер включён (ключ «pc» в базе свежий): обновление уходит в очередь «upd»,
//     программа забирает его за секунду и отвечает полным пультом (lib/tgbot.js).
//   • Компьютер выключен: отвечает сам сборщик по копии базы, которую программа держит в Redis
//     (li: строка списка, lc: карточка). Правки (статус, заметка, «написал», напоминание, сделка,
//     новое заведение, удаление) сразу видны в копии и сохраняются в «pend» для программы,
//     а то, что умеет только она (поиск, демо, контакты), ждёт в «later».
//     Открытия демо и заявки, пришедшие без компьютера, берём прямо из журнала событий «ev».
//
// ВАЖНО: функция ниже выкладывается в Vercel как текст (hubTgMain.toString()), поэтому она
// не должна ссылаться ни на что снаружи себя: только на свои параметры и глобальные fetch/JSON/Date.

export function hubTgMain(H, META, draftScreen, makePlanService, sendContactList, botWork, phoneHas) {
  const { redis, body, send } = H;
  const TG = H.TG || 'https://api.telegram.org';
  const ST = META.statuses;
  const ICON = META.icons;
  const PAGE = 8;
  const DAY = 864e5;
  // то, что делает только программа на компьютере: ставим в очередь до включения
  const LATER = { xr: 'возврат демо', dm: 'демо-сайт', pb: 'публикацию демо', ds: 'скрин демо', en: 'поиск контактов', mc: 'проверку сайта на телефоне', sr: 'новый поиск', vr: 'видео демо' };
  const PEND_MAX = 3000, LATER_MAX = 50;
  const FILTER_NAME = { autoall: 'Лиды · все каналы', autotg: 'Лиды · Telegram', pinned: 'Закреплённые', all: 'Вся база', due: 'Пора написать повторно', hot: 'Горячие: открыли демо, оставили заявку, ответили', demo: 'С опубликованным демо' };
  const REPLY_KB = {
    keyboard: [[{ text: '🏠 Меню' }, { text: '🔍 Поиск' }], [{ text: '📇 База' }, { text: '🔁 Напомнить' }], [{ text: '▶️ Писать' }, { text: '💬 Сообщения' }]],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: 'Название заведения или команда',
  };

  const stName = (id) => (ST.find((x) => x.id === id) || {}).name || id;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cut = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
  const plural = (n, a, b, c) => {
    const m = Math.abs(n) % 100, k = m % 10;
    return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c;
  };
  const B = (text, data) => ({ text, callback_data: String(data).slice(0, 64) });
  const U = (text, url) => ({ text, url });
  const HOME = [B('🏠 Меню', 'm')];
  const parse = (x) => { try { return JSON.parse(x); } catch (e) { return null; } };
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');

  async function tgCall(tok, method, params) {
    const r = await fetch(TG + '/bot' + tok + '/' + method, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
    });
    const j = await r.json().catch(() => ({ ok: false }));
    if (!j.ok) { const e = new Error(j.description || 'telegram'); e.code = j.error_code; throw e; }
    return j.result;
  }

  async function secretOk(req) {
    const k = process.env.HUB_SECRET;
    if (!k) return false;
    const want = require('crypto').createHash('sha256').update(k + ':tg').digest('hex');
    const got = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (got.length !== want.length) return false;
    return require('crypto').timingSafeEqual(Buffer.from(got), Buffer.from(want));
  }

  async function handle(u) {
    if (!u || typeof u !== 'object') return;
    const [tok, owner, alive, pcAt, tz, snapshotAt] = await redis([['HGET', 'cfg', 'tgToken'], ['HGET', 'cfg', 'tgChat'], ['GET', 'pc'], ['GET', 'pcAt'], ['HGET', 'cfg', 'tz'], ['GET','draftSnapshotAt']]);
    if (!tok) return;
    // Search plans are a structured owner-only action; keep the same wizard across heartbeat transitions.
    // Other commands use the original online/offline handlers, including pairing.
    const cb=u.callback_query, msg=cb?.message || u.message, actor=cb?.from || u.message?.from;
    const input=String(u.message?.text || '').trim(), action=String(cb?.data || '');
    const isPlan=action.startsWith('qp:') || (!alive && (action==='sr'||input==='/search'||input==='🔍 Поиск')) ||
      input==='/plansearch' || /^\/(?:city|query)\s/i.test(input);
    if(isPlan && makePlanService){
      const o=String(owner||'');
      if(!o || msg?.chat?.type!=='private' || String(msg.chat.id)!==o || String(actor?.id)!==o) {
        if(cb)await tgCall(tok,'answerCallbackQuery',{callback_query_id:cb.id,text:'Это личный бот'}).catch(()=>{});
        return;
      }
      const C={tok,chat:o,call:(m,p)=>tgCall(tok,m,p)};
      const seenId=Number(u.update_id);if(!Number.isSafeInteger(seenId)||seenId<0)return;
      const out=await makePlanService(META.searchGroups,META.siteFilters).handle({db:redis,owner:o,text:input,data:action==='qp:open'?'sr':action,id:'u'+seenId.toString(36)});
      if(out) await show(C,cb?.message?.message_id||0,...out);
      if(cb)await C.call('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
      return;
    }
    // компьютер на связи: отдаём обновление программе, она ответит полным пультом
    if (alive) {
      await redis([['RPUSH', 'upd', JSON.stringify({ at: Date.now(), u })], ['LTRIM', 'upd', -200, -1], ['EXPIRE', 'upd', 3600]]);
      return;
    }
    const q = u.callback_query;
    const m = u.message;
    const chat = String(q ? (q.message && q.message.chat && q.message.chat.id) || (q.from && q.from.id) : (m && m.chat && m.chat.id) || '');
    if (!chat) return;
    const C = { tok, owner: String(owner || ''), chat, pcAt: Number(pcAt) || 0, tz: tz || 'Europe/Moscow', snapshotAt:Number(snapshotAt)||0 };
    const call = (method, params) => tgCall(tok, method, params);
    C.call = call;
    if (q) {
      if (!C.owner || chat !== C.owner || String(q.from?.id || '') !== C.owner || q.message?.chat?.type !== 'private') return call('answerCallbackQuery', { callback_query_id: q.id, text: 'Это личный бот' }).catch(() => {});
      return onCallback(C, q);
    }
    if (!m || !m.chat || m.chat.type !== 'private') return;
    if (!C.owner || chat !== C.owner) {
      return call('sendMessage', {
        chat_id: chat,
        text: C.owner
          ? 'Это личный бот, он уже привязан к другому человеку.'
          : 'Привет! Это пульт программы «Витрина».\n\nЧтобы бот слушался вас, откройте Витрину на компьютере: Настройки → «Пульт в Telegram» → «Привязать телефон».',
      });
    }
    return onText(C, m);
  }

  // ───────── вывод ─────────

  function sendTo(C, text, kb, extra) {
    return C.call('sendMessage', Object.assign({ chat_id: C.chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, kb ? { reply_markup: { inline_keyboard: kb } } : {}, extra || {}));
  }
  async function show(C, msgId, text, kb) {
    if (msgId) {
      try {
        return await C.call('editMessageText', { chat_id: C.chat, message_id: msgId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: kb || [] } });
      } catch (e) {
        if (/not modified/i.test(e.message)) return null;
      }
    }
    return sendTo(C, text, kb);
  }
  const fmt = (C, t, withTime) => {
    const o = withTime ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: C.tz } : { day: 'numeric', month: 'short', timeZone: C.tz };
    try { return new Date(t).toLocaleString('ru-RU', o); } catch (e) { return new Date(t).toISOString().slice(0, 16).replace('T', ' '); }
  };
  const offLine = (C) => '💤 <i>Компьютер выключен' + (C.pcAt ? ', был на связи ' + fmt(C, C.pcAt, true) : '') + '. Показываю копию базы.</i>';

  // Снимок демо, который программа сделала заранее: телефон и компьютер одним альбомом. false, если его ещё нет.
  async function sendShot(C, id) {
    const key = 'sh:' + id;
    const [raw] = await redis([['GET', key]]);
    const x = parse(raw), l = x && (await card(C, id));
    if (!l) return false;
    const cap = '📸 <b>' + esc(l.n) + '</b>' + (l.du ? '\n' + esc(l.du) : '');
    const album = (a, b) => [{ type: 'photo', media: a, caption: cap, parse_mode: 'HTML' }, { type: 'photo', media: b }];
    // второй раз картинки уже лежат у Telegram, шлём по их номерам
    if (x.f) {
      const ok = await C.call('sendMediaGroup', { chat_id: C.chat, media: album(x.f[0], x.f[1]) }).catch(() => null);
      return !!ok;
    }
    const fd = new FormData();
    fd.append('chat_id', C.chat);
    fd.append('media', JSON.stringify(album('attach://phone', 'attach://desktop')));
    fd.append('phone', new Blob([Buffer.from(x.p, 'base64')], { type: 'image/jpeg' }), 'phone.jpg');
    fd.append('desktop', new Blob([Buffer.from(x.d, 'base64')], { type: 'image/jpeg' }), 'desktop.jpg');
    const r = await fetch(TG + '/bot' + C.tok + '/sendMediaGroup', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { console.error('tg shot', j.description); return false; }
    const f = (j.result || []).map((m) => { const p = m.photo || []; return p.length ? p[p.length - 1].file_id : ''; });
    if (f.length === 2 && f[0] && f[1]) await redis([['SET', key, JSON.stringify({ f })]]);
    return true;
  }

  // ───────── данные ─────────

  async function list(C) {
    if (C.items) return C.items;
    const flat = (await redis([['HGETALL', 'li']]))[0] || [];
    const out = [];
    if (Array.isArray(flat)) {
      for (let i = 0; i + 1 < flat.length; i += 2) { const x = parse(flat[i + 1]); if (x) { x.i = flat[i]; out.push(x); } }
    } else if (flat && typeof flat === 'object') {
      for (const k of Object.keys(flat)) { const x = parse(flat[k]); if (x) { x.i = k; out.push(x); } }
    }
    const evs = await events(C);
    for (const x of out) if (x.sl) live(x, evs);
    C.items = out;
    return out;
  }
  async function card(C, id) {
    const [x] = await redis([['HGET', 'lc', String(id)]]);
    const l = parse(x);
    if (l && l.sl) live(l, await events(C), true);
    return l;
  }
  // события демо-сайтов копятся здесь и без компьютера, программа разложит их по карточкам потом
  async function events(C) {
    if (!C.evs) C.evs = ((await redis([['LRANGE', 'ev', 0, 299]]))[0] || []).map(parse).filter((e) => e && e.s && e.at).reverse();
    return C.evs;
  }
  // показать в копии то, что случилось после последней синхронизации; уже учтённое пропускаем по времени
  function live(x, evs, full) {
    const seenOpen = x.lo || 0, seenInq = x.ia || 0;
    for (const e of evs) {
      if (e.s !== x.sl) continue;
      if (e.t === 'open' && e.at > seenOpen) { x.lo = e.at; x.o = (x.o || 0) + 1; if (x.o <= META.openNoise) continue; }
      else if (e.t === 'lead' && e.at > seenInq) {
        const f = e.f || {};
        x.ia = e.at; x.iq = (x.iq || 0) + 1; x.ni = 1;
        x.il = cut([f.name, f.phone].filter(Boolean).join(', ') || e.text, 80);
        if (full) x.iqs = [[e.at, cut(e.text || Object.values(f).join(', '), 500)]].concat(x.iqs || []).slice(0, 3);
      } else if (e.t === 'want' && e.at > seenInq) {
        x.ia = e.at; x.iq = (x.iq || 0) + 1; x.ni = 1; x.il = cut(e.text, 80);
        if (full) x.iqs = [[e.at, cut(e.text, 500)]].concat(x.iqs || []).slice(0, 3);
        if (!['deal', 'replied'].includes(x.s)) x.s = 'replied';
      } else if ((e.t === 'view' || e.t === 'edit') && e.at > (x.cv || 0) && (x.t || (x.tt || []).length)) x.cv = e.at;
      else continue;
      if (!['deal', 'rejected'].includes(x.s)) x.h = 1;
    }
  }
  function filterItems(items, f) {
    const now = Date.now();
    let l = items;
    if (f === 'autoall' || f === 'autotg') l = l.filter(x => Number.isInteger(x.au) && (x.au & (f === 'autotg' ? 2 : 1)) !== 0);
    else if (f === 'due') l = l.filter((x) => x.f && x.f <= now);
    else if (f === 'pinned') l = l.filter((x) => x.pi);
    else if (f === 'hot') l = l.filter((x) => x.h);
    else if (f === 'demo') l = l.filter((x) => x.d);
    else if (f !== 'all') l = l.filter((x) => x.s === f);
    return l.slice().sort((a, b) => (b.u || 0) - (a.u || 0));
  }
  // правка, пока компьютер выключен: сразу в копию базы и в очередь для программы
  async function patch(C, id, change) {
    C.items = null;
    const [li, lc, cf] = await redis([['HGET', 'li', id], ['HGET', 'lc', id], ['GET', 'botcfg']]);
    const a = parse(li), b = parse(lc);
    if (!a || !b) return false;
    const now = Date.now();
    const cfg = parse(cf) || { days: 3, max: 2 };
    if (change.untouch) {
      b.hs = (b.hs || []).slice(1);
      b.t = Math.max(0, (b.t || 0) - 1); b.lt = b.hs.length ? b.hs[0][0] : b.t ? b.lt : 0; a.tt = (a.tt || []).slice(0, -1);
    }
    if (change.status) {
      a.s = b.s = change.status;
      // как в программе: «Отправлено» без единой отметки само считается первым сообщением
      if (change.status === 'sent' && !b.t) { b.t = 1; b.lt = now; b.hs = [[now, '', '']]; a.tt = [now]; }
    }
    if ('pinned' in change) { a.pi = b.pi = change.pinned ? 1 : 0; }
    if ('sum' in change) a.sum = b.sum = change.sum;
    if ('remind' in change) b.rm = change.remind ? [change.remind, now] : 0;
    if ('notes' in change) b.no = cut(change.notes, 600);
    if (change.touch) {
      b.t = (b.t || 0) + 1; b.lt = now; a.tt = (a.tt || []).concat(now).slice(-30);
      b.hs = [[now, '', change.variant || '']].concat(b.hs || []).slice(0, 8);
      // как в программе: первое сообщение переводит новых в «Отправлено»
      if (['new', 'work', 'demo'].includes(a.s)) a.s = b.s = 'sent';
    }
    // срок напоминания: по тем же правилам, что followupDue и remindAt в программе
    const closed = b.s === 'deal' || b.s === 'rejected';
    const auto = b.s === 'sent' && b.t && b.t <= cfg.max ? b.lt + (b.t === 1 ? cfg.days : cfg.days * 2) * DAY : 0;
    const f = !closed && b.rm && b.rm[1] > (b.lt || 0) ? b.rm[0] : auto;
    a.f = b.f = f;
    if (closed) a.h = 0; else if (b.s === 'replied') a.h = 1;
    a.u = b.u = now;
    await redis([
      ['HSET', 'li', id, JSON.stringify(a)],
      ['HSET', 'lc', id, JSON.stringify(b)],
      ['RPUSH', 'pend', JSON.stringify(Object.assign({ id, at: now }, change))],
      ['LTRIM', 'pend', -PEND_MAX, -1],
    ]);
    return true;
  }
  const queued = (change) => redis([['RPUSH', 'pend', JSON.stringify(Object.assign({ at: Date.now() }, change))], ['LTRIM', 'pend', -PEND_MAX, -1]]);
  // новое заведение с телефона: временная карточка в копии, настоящую заведёт программа
  async function addLead(C, x) {
    const items = await list(C), dg = x.phone.slice(-10);
    const same = items.find((y) => (dg && String(y.q || '').replace(/\D/g, '').includes(dg)) || (norm(y.n) === norm(x.name) && norm(y.c) === norm(x.city)));
    if (same) return { ok: false, error: 'Такое заведение уже есть в базе: «' + same.n + '». Откройте его через поиск по названию.' };
    const id = 'n' + Date.now().toString(36), now = Date.now();
    const mob = /^79\d{9}$/.test(x.phone) ? x.phone : '';
    const vk = x.vk && (/^https?:/i.test(x.vk) ? x.vk : 'https://' + x.vk);
    const li = { n: x.name, s: 'new', c: x.city, u: now, ca: now, m: x.phone || x.tg || x.vk ? 1 : 0, q: [x.phone && '+' + x.phone, x.tg, x.vk].filter(Boolean).join(' ') };
    const lc = { n: x.name, s: 'new', c: x.city, u: now, p: x.phone ? ['+' + x.phone] : [], no: x.notes, dr: {} };
    if (x.tg) lc.tg = x.tg;
    if (x.vk) lc.vk = x.vk;
    lc.ct = '«' + esc(x.name) + '»' + (x.phone ? ' +' + x.phone : '') +
      '\n(TG: ' + (x.tg ? 'https://t.me/' + x.tg : mob ? 'https://t.me/+' + mob + ' · по номеру' : 'нет') + ')' +
      '\n(WH: ' + (mob ? 'https://wa.me/' + mob + ' · по номеру' : 'нет') + ')' +
      '\n(VK: ' + (vk ? esc(vk) : 'нет') + ')\n(MAX: ' + (mob ? '+' + mob + ' · по номеру' : 'нет') + ')\n\nКарточка: /card_' + id;
    await redis([['HSET', 'li', id, JSON.stringify(li)], ['HSET', 'lc', id, JSON.stringify(lc)]]);
    await queued({ id, add: x });
    C.items = null;
    return { ok: true, id };
  }
  async function removeLead(C, id) {
    const l = await card(C, id);
    if (!l) return null;
    await queued({ id, del: 1 });
    await redis([['HDEL', 'li', id], ['HDEL', 'lc', id]]);
    C.items = null;
    return l;
  }

  // общие с программой экраны: очередь, сообщения, история, напоминание (lib/bot-work.js)
  function work(C, msgId) {
    return botWork({
      statuses: ST, icons: ICON, labels: META.draftLabels, noise: META.openNoise, tz: C.tz,
      items: () => list(C),
      filter: async (f) => filterItems(await list(C), f),
      card: (id) => card(C, id),
      apply: async (id, change) => (change.add ? addLead(C, change.add) : { ok: await patch(C, id, change) }),
      prompt: async (kind, id, text) => {
        await redis([['SET', 'wait', JSON.stringify({ kind, id }), 'EX', 900]]);
        await sendTo(C, text, [[B('Отмена', 'x')]]);
      },
      show: async (s) => show(C, msgId, ...(s[0] === 'l' ? await cardScreen(C, s[1]) : s)),
      note: () => offLine(C),
    });
  }
  // Экраны из lib/cloud: демо, ответ нейросети, документы, заказы, статистика, данные. Лежат в сборщике отдельными файлами
  const isCloud = (data) => /^c[daose](:|$)/.test(data);
  const SLOW = /^c(d:[^:]+:|a:[^:]+(:[gn])?$|o:[^:]+:(b|d:))/;
  async function cloud(C, msgId, run) {
    try {
      const m = await H.cloud();
      const bot = await m.open({
        redis, chat: C.chat, tok: C.tok, tg: TG, tz: C.tz, note: offLine(C), hubKey: process.env.HUB_SECRET, base: process.env.HUB_BASE || '',
        items: () => list(C), fresh: () => { C.items = null; },
        say: (text, kb) => sendTo(C, text, kb),
        show: (id, text, kb) => show(C, id, text, kb),
      }, msgId || 0);
      return (await run(bot)) || '';
    } catch (e) {
      // подробности только в журнале, без текста запроса: в нём могут быть личные данные
      console.error('cloud', e && e.message);
      const old = /Cannot find module|MODULE_NOT_FOUND|dynamic import/i.test(String(e && (e.code + e.message)));
      await sendTo(C, '⚠️ ' + esc(old ? 'Сборщик на Vercel ещё старый. Нажмите «Проверить» в программе: Настройки → «Telegram и заявки».' : cut(e && e.message, 300)), [HOME]);
      return '';
    }
  }
  // что накопилось для компьютера
  async function waitScreen(C) {
    const [pend, later] = await redis([['LRANGE', 'pend', 0, -1], ['LRANGE', 'later', 0, -1]]);
    const items = await list(C), jobs = (later || []).map(parse).filter(Boolean);
    const lines = ['🕓 <b>Ждёт компьютер</b>', '', 'Правок из бота: <b>' + (pend || []).length + '</b>. Они перенесутся в программу сами.'];
    if (jobs.length) {
      lines.push('', 'Задания:');
      for (const j of jobs.slice(-15)) {
        const p = String(j.data).split(':'), x = items.find((y) => y.i === p[1]);
        lines.push('• ' + esc(LATER[p[0]] || p[0]) + (x ? ': «' + esc(cut(x.n, 40)) + '»' : ''));
      }
    } else lines.push('', 'Заданий нет.');
    lines.push('', offLine(C));
    return [lines.join('\n'), (jobs.length ? [[B('Отменить задания', 'qx')]] : []).concat([HOME])];
  }

  // ───────── экраны ─────────

  async function mainScreen(C) {
    const items = await list(C);
    const W = work(C), todo = (await W.queue('all')).length, top = (await W.queue('top')).length;
    const [np, nl, author] = await redis([['LLEN', 'pend'], ['LLEN', 'later'], ['HLEN', 'ua']]);
    const waits = (Number(np) || 0) + (Number(nl) || 0);
    const now = Date.now();
    const by = {};
    let due = 0, hot = 0, opensDay = 0, inq = 0;
    for (const x of items) {
      by[x.s] = (by[x.s] || 0) + 1;
      if (x.f && x.f <= now) due++;
      if (x.h) hot++;
      if (x.lo && x.o > META.openNoise && now - x.lo < DAY) opensDay++;
      if (x.ni) inq++;
    }
    const lines = ['🏪 <b>Витрина</b>', offLine(C), '', 'В базе <b>' + items.length + '</b> ' + plural(items.length, 'заведение', 'заведения', 'заведений')];
    const sts = ST.filter((x) => by[x.id]).map((x) => (ICON[x.id] || '•') + ' ' + esc(x.name) + ': <b>' + by[x.id] + '</b>');
    if (sts.length) lines.push(sts.join('\n'));
    const alerts = [];
    if (due) alerts.push('🔁 Пора написать повторно: <b>' + due + '</b>');
    if (opensDay) alerts.push('👀 Открыли демо за сутки: <b>' + opensDay + '</b>');
    if (inq) alerts.push('📥 Новые заявки с сайтов: <b>' + inq + '</b>');
    if (alerts.length) lines.push('', alerts.join('\n'));
    const kb = [
      [B('▶️ Писать по очереди' + (todo ? ' · ' + todo : ''), 'wq:all')],
      ...(top ? [[B('☀️ Кому писать первым · ' + top, 'wq:top')]] : []),
      [B('🎨 Сделать демо', 'cd'), B('🤖 Ответ клиенту', 'ca')],
      [B('💬 Сообщения' + (inq ? ' · ' + inq : ''), 'fd:all:0'), B('➕ Добавить', 'ad')],
      [B('📇 База', 'L:all:0'), B('🔎 Найти по названию', 'fn')],
      [B('🔁 Пора написать' + (due ? ' · ' + due : ''), 'L:due:0'), B('🔥 Горячие' + (hot ? ' · ' + hot : ''), 'L:hot:0')],
      [B('📦 Заказы', 'co'), B('📊 Статистика', 'cs')],
      [B('📁 Лиды', 'L:autotg:0'), B('🖥 С демо', 'L:demo:0')],
      [B('📌 Закреплённые', 'L:pinned:0'), B('🔍 Новый поиск', 'sr')],
      [B('⚙️ Настройки и реквизиты', 'ce')],
    ];
    if (Number(author) > 0) kb.push([B('👥 Пользователи Витрины', 'us:0')]);
    if (waits) kb.push([B('🕓 Ждёт компьютер · ' + waits, 'ql')]);
    return [lines.join('\n'), kb];
  }

  async function listScreen(C, f, page) {
    const all = filterItems(await list(C), f);
    const pages = Math.max(1, Math.ceil(all.length / PAGE));
    page = Math.min(Math.max(0, page || 0), pages - 1);
    const part = all.slice(page * PAGE, page * PAGE + PAGE);
    const title = FILTER_NAME[f] || (ICON[f] || '') + ' ' + stName(f);
    const lines = ['📇 <b>' + esc(title) + '</b>', all.length + ' ' + plural(all.length, 'заведение', 'заведения', 'заведений') + (pages > 1 ? ' · стр. ' + (page + 1) + ' из ' + pages : '')];
    if (!all.length) lines.push('', f === 'due' ? 'Никому писать повторно пока не нужно 👌' : 'Здесь пока пусто.');
    lines.push('', offLine(C));
    const kb = part.map((x) => [B((ICON[x.s] || '•') + ' ' + cut(x.n || 'без названия', 34) + (x.c ? ' · ' + cut(x.c, 14) : ''), 'l:' + x.i + ':' + f + ':' + page)]);
    const nav = [];
    if (page > 0) nav.push(B('◀️', 'L:' + f + ':' + (page - 1)));
    if (page < pages - 1) nav.push(B('▶️', 'L:' + f + ':' + (page + 1)));
    if (nav.length) kb.push(nav);
    if (f === 'autoall' || f === 'autotg') {
      lines.push('', 'Только отправки, которые «Витрина» записала как успешные. Это список карточек в боте, не папка личных чатов Telegram.');
      if ((await list(C)).some(x => !Number.isInteger(x.au))) lines.push('Часть записей ещё без истории каналов. Один раз откройте обновлённую «Витрину» для синхронизации.');
      kb.push([B(f === 'autotg' ? '✓ Telegram' : 'Telegram', 'L:autotg:0'), B(f === 'autoall' ? '✓ Все каналы' : 'Все каналы', 'L:autoall:0')]);
    }
    if (all.length) kb.push([B('▶️ Писать по очереди', 'wq:' + f)], [B('📋 Контакты текстом', 'ct:' + f)]);
    if (f === 'all' || ST.some((x) => x.id === f)) {
      const tabs = [['all', '📇 Все']].concat(ST.map((x) => [x.id, ICON[x.id] || x.name]));
      kb.push(tabs.slice(0, 4).map((t) => B(t[0] === f ? '· ' + t[1] + ' ·' : t[1], 'L:' + t[0] + ':0')));
      kb.push(tabs.slice(4).map((t) => B(t[0] === f ? '· ' + t[1] + ' ·' : t[1], 'L:' + t[0] + ':0')));
    }
    kb.push(HOME);
    return [lines.join('\n'), kb];
  }

  // контакты обычным текстом: готовый блок лежит в карточке (lc.ct), его собирает программа
  async function sendContacts(C, f, after, n) {
    const items = await list(C);
    return sendContactList({
      all: items, ids: filterItems(items, f).map((x) => x.i), filter: f, after, n,
      blocks: async (ids) => {
        const out = [];
        for (let i = 0; i < ids.length; i += 20) {
          const part = ids.slice(i, i + 20);
          const got = await redis(part.map((id) => ['HGET', 'lc', id]));
          part.forEach((id, k) => {
            const l = parse(got[k]) || items.find((x) => x.i === id) || {};
            // копия из старой версии программы: ссылок ещё нет, даём название и телефоны
            out.push(l.ct || '«' + esc(l.n || 'без названия') + '» ' + esc((Array.isArray(l.p) ? l.p : []).join(', ')) + '\n(ссылки появятся после синхронизации с программой)');
          });
        }
        return out;
      },
      say: (text, kb) => sendTo(C, text, kb),
      note: offLine(C),
    });
  }

  async function cardScreen(C, id, back) {
    const l = await card(C, id);
    if (!l) return ['Этого заведения уже нет в базе.', [HOME]];
    const now = Date.now();
    const lines = [(ICON[l.s] || '') + ' <b>' + esc(l.n || 'без названия') + '</b>'];
    const sub = [l.k, l.c].filter(Boolean).join(' · ');
    if (sub) lines.push('<i>' + esc(sub) + '</i>');
    lines.push('');
    if (l.a) lines.push('📍 ' + esc(l.a));
    if (l.r) lines.push('⭐ ' + l.r + (l.rv ? ' · ' + l.rv + ' ' + plural(l.rv, 'отзыв', 'отзыва', 'отзывов') : ''));
    if (l.pr) lines.push('🌐 ' + esc(l.pr) + (l.w ? ': ' + esc(cut(l.w, 60)) : ''));
    for (const p of (l.p || []).slice(0, 3)) lines.push('📞 ' + esc(p));
    if (l.tg) lines.push('✈️ Telegram: ' + (/^\+?\d{10,}$/.test(l.tg) ? '+' + String(l.tg).replace(/\D/g, '') : '@' + esc(l.tg)));
    if (l.wa) lines.push('💬 WhatsApp: +' + esc(l.wa));
    if (l.vk) lines.push('🔵 ВКонтакте: ' + esc(cut(l.vk, 40)));
    if (l.em) lines.push('✉️ ' + esc(l.em));
    lines.push('', 'Статус: <b>' + esc(stName(l.s)) + '</b>');
    if (l.t) lines.push('Писали ' + l.t + ' ' + plural(l.t, 'раз', 'раза', 'раз') + (l.lt ? ', последний ' + fmt(C, l.lt) : ''));
    if (l.f) lines.push(l.f <= now ? '🔁 <b>Пора написать повторно</b>' : '🔁 Напомнить ' + fmt(C, l.f));
    if (l.du) lines.push('🖥 Демо: ' + esc(l.du) + (l.o ? ' · открыли ' + l.o + ' ' + plural(l.o, 'раз', 'раза', 'раз') : ''));
    else if (l.ds) lines.push('🖥 Демо сохранено, ещё не опубликовано');
    if (l.iq) lines.push('📥 Заявок с демо: ' + l.iq + (l.ia ? ', последняя ' + fmt(C, l.ia) : '') + (l.il ? ': ' + esc(l.il) : ''));
    if (l.sum) lines.push('🤝 Сделка: ' + Number(l.sum).toLocaleString('ru-RU') + ' ₽');
    if (l.rp) lines.push('💬 Ответили ' + fmt(C, l.rp[0]) + ': <i>' + esc(cut(l.rp[2], 200)) + '</i>');
    if (l.no) lines.push('', '📝 ' + esc(l.no));
    if (id[0] === 'n' && id.length > 8) lines.push('', '➕ Добавлено с телефона, программа заберёт карточку, когда включится.');
    lines.push('', offLine(C));

    const kb = [];
    const ways = [];
    if (l.wa) ways.push(U('💬 WhatsApp', 'https://wa.me/' + l.wa));
    if (l.tg) ways.push(U('✈️ Telegram', /^\+?\d{10,}$/.test(l.tg) ? 'https://t.me/+' + String(l.tg).replace(/\D/g, '') : 'https://t.me/' + l.tg));
    if (l.y) ways.push(U('🗺 Карты', l.y));
    if (ways.length) kb.push(ways);
    if (l.du) kb.push([U('🖥 Открыть демо', l.du + '#v-owner'),B('🔗 Скопировать','bu:'+id)]);
    kb.push([B('🏷 Статус', 'S:' + id), B('✅ Написал', 'tc:' + id), B('📝 Заметка', 'nt:' + id)]);
    kb.push([B(l.du ? '🎨 Сменить вид демо' : '🎨 Сделать демо', 'cd:' + id), B('🤖 Ответ клиенту', 'ca:' + id)]);
    kb.push([B('✍️ Тексты и ответы', 'bm:' + id), B('📦 Заказ, счёт', 'co:' + id)]);
    kb.push(...work(C).cardRows(id, l));
    if (l.sh || l.sl) kb.push([B(l.sh ? '📸 Скрин демо' : '🕓 Скрин демо', 'ds:' + id), B('🕓 Видео демо', 'vr:' + id + ':both')]);
    // это сделает программа, когда компьютер включится: нажатие ставит задание в очередь
    kb.push([B('✏️ Изменить', 'ce:l:' + id), B('🕓 Найти контакты', 'en:' + id), B('🗑', 'dl:' + id)]);
    const parts = String(back || 'all:0').split(':');
    kb.push([B('⬅️ Назад', 'L:' + (parts[0] || 'all') + ':' + (parts[1] || 0))].concat(HOME));
    return [lines.join('\n'), kb];
  }

  async function statusScreen(C, id) {
    const l = await card(C, id);
    if (!l) return ['Этого заведения уже нет в базе.', [HOME]];
    const kb = [];
    for (let i = 0; i < ST.length; i += 2) kb.push(ST.slice(i, i + 2).map((x) => B((x.id === l.s ? '✓ ' : '') + (ICON[x.id] || '') + ' ' + x.name, 's:' + id + ':' + x.id)));
    kb.push([B('⬅️ К карточке', 'l:' + id)]);
    return ['🏷 <b>' + esc(l.n) + '</b>\nВыберите статус:', kb];
  }

  async function statsScreen(C) {
    const items = await list(C);
    const now = Date.now();
    const week = items.filter((x) => now - (x.ca || 0) < 7 * DAY).length;
    const sentWeek = items.reduce((n, x) => n + (x.tt || []).filter((t) => now - t < 7 * DAY).length, 0);
    const opens = items.reduce((n, x) => n + (x.o || 0), 0);
    const inq = items.reduce((n, x) => n + (x.iq || 0), 0);
    const deals = items.filter((x) => x.s === 'deal');
    const sum = deals.reduce((n, x) => n + (Number(x.sum) || 0), 0);
    const replied = items.filter((x) => x.s === 'replied' || x.s === 'deal').length;
    const sent = items.filter((x) => ['sent', 'replied', 'deal', 'rejected'].includes(x.s)).length;
    const lines = [
      '📊 <b>Статистика</b>',
      '',
      'Всего в базе: <b>' + items.length + '</b>, за неделю добавлено: <b>' + week + '</b>',
      'Сообщений за неделю: <b>' + sentWeek + '</b>',
      'Открытий демо: <b>' + opens + '</b>, заявок с демо: <b>' + inq + '</b>',
      'Ответили: <b>' + replied + '</b>' + (sent ? ' из ' + sent + ' (' + Math.round((replied / sent) * 100) + '%)' : ''),
      'Сделок: <b>' + deals.length + '</b>' + (sum ? ' на ' + sum.toLocaleString('ru-RU') + ' ₽' : ''),
      '',
      offLine(C),
    ];
    return [lines.join('\n'), [HOME]];
  }

  async function findScreen(C, text) {
    const s = norm(text).trim();
    const found = (await list(C)).filter((x) => norm(x.n).includes(s) || (x.q && (norm(x.q).includes(s) || phoneHas(text, x.q)))).slice(0, 10);
    if (found.length === 1) return cardScreen(C, found[0].i);
    if (found.length) return ['🔎 Нашёл в базе: ' + found.length, found.map((x) => [B((ICON[x.s] || '•') + ' ' + cut(x.n, 34) + (x.c ? ' · ' + cut(x.c, 14) : ''), 'l:' + x.i)]).concat([HOME])];
    return ['В базе нет «' + esc(cut(text, 60)) + '».\nИскать новые заведения на картах можно, когда компьютер включён.', [[B('➕ Добавить своё', 'ad')], HOME]];
  }

  // ───────── кнопки ─────────

  async function onCallback(C, q) {
    const data = String(q.data || '');
    const msgId = q.message && q.message.message_id;
    const p = data.split(':');
    const cmd = p[0], a = p[1], b2 = p[2], c3 = p[3];
    let toast = '', alert = false, ours = null;
    if (isCloud(data)) {
      // сразу убираем «часики» на кнопке: демо и ответ нейросети готовятся до минуты
      if (!SLOW.test(data)) toast = await cloud(C, msgId, (bot) => bot.handle(data));
      else {
        await C.call('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
        const t = await cloud(C, msgId, (bot) => bot.handle(data));
        return t ? sendTo(C, esc(t)) : null;
      }
      return C.call('answerCallbackQuery', { callback_query_id: q.id, text: toast ? cut(toast, 190) : undefined }).catch(() => {});
    }
    if (cmd === 'm') await show(C, msgId, ...(await mainScreen(C)));
    else if (['us', 'uc', 'uq', 'uB', 'uU'].includes(cmd)) {
      const r = await H.usersAct(data);
      toast = r.toast || '';
      await show(C, msgId, r.text, r.kb);
    }
    else if (cmd === 'L') await show(C, msgId, ...(await listScreen(C, a || 'all', Number(b2) || 0)));
    else if (cmd === 'ct') await sendContacts(C, a || 'all', b2 || '', Number(c3) || 0);
    else if (cmd === 'l') await show(C, msgId, ...(await cardScreen(C, a, b2 ? b2 + ':' + (c3 || 0) : 'all:0')));
    else if (['w','w2','bm','br','bd','bu'].includes(cmd)) {
      const source=await card(C, a);
      const stamp=C.snapshotAt?fmt(C,C.snapshotAt,true):'синхронизация не подтверждена';
      const [txt,kb]=draftScreen(a,source,cmd,b2,c3,META.draftLabels,stamp);
      try { await show(C,msgId,txt,kb); }
      catch(e) { if(e.code!==400 || !kb.some(row=>row.some(b=>b.copy_text))) throw e;
        await show(C,msgId,txt,kb.map(row=>row.filter(b=>!b.copy_text)).filter(row=>row.length)); }
    }
    else if (cmd === 'S') await show(C, msgId, ...(await statusScreen(C, a)));
    else if (cmd === 's' && ST.some((x) => x.id === b2)) {
      toast = (await patch(C, a, { status: b2 })) ? 'Статус: ' + stName(b2) : 'Карточка не найдена';
      await show(C, msgId, ...(await cardScreen(C, a)));
    } else if (cmd === 'tc') {
      toast = (await patch(C, a, { touch: 1 })) ? 'Отметил: написали' : 'Карточка не найдена';
      await show(C, msgId, ...(await cardScreen(C, a)));
    } else if (cmd === 'nt') {
      const l = await card(C, a);
      await redis([['SET', 'wait', JSON.stringify({ kind: 'note', id: a }), 'EX', 900]]);
      await sendTo(C, '📝 Напишите заметку для «' + esc(l ? l.n : '') + '» одним сообщением.' + (l && l.no ? '\n\nСейчас:\n' + esc(l.no) : ''), [[B('Отмена', 'x')]]);
    } else if (cmd === 'fn') {
      await redis([['SET', 'wait', JSON.stringify({ kind: 'find' }), 'EX', 900]]);
      await sendTo(C, '🔎 Напишите название, телефон или ник.', [[B('Отмена', 'x')]]);
    } else if (cmd === 'st') await show(C, msgId, ...(await statsScreen(C)));
    else if (cmd === 'x') {
      await redis([['DEL', 'wait']]);
      toast = 'Отменено';
      if (msgId) await C.call('deleteMessage', { chat_id: C.chat, message_id: msgId }).catch(() => {});
    } else if (cmd === 'dl') {
      const l = await card(C, a);
      await show(C, msgId, ...(l ? ['🗑 Удалить «' + esc(l.n) + '»?\nВместе с ним удалится демо-сайт, в том числе с Vercel, когда включится компьютер.', [[B('Да, удалить', 'DL:' + a), B('Нет', 'l:' + a)]]] : await cardScreen(C, a)));
    } else if (cmd === 'DL') {
      toast = (await removeLead(C, a)) ? 'Удалено' : 'Карточка не найдена';
      await show(C, msgId, ...(await listScreen(C, 'all', 0)));
    } else if (cmd === 'xk') {
      // «Оставить» демо: срок удаления считает программа, она увидит это до удаления
      toast = (await patch(C, a, { keep: 1 })) ? 'Оставил, само не удалится' : 'Карточка не найдена';
      alert = true;
    } else if (cmd === 'xa') {
      await queued({ keepAll: a });
      toast = 'Оставил все из этого списка';
      alert = true;
    } else if (cmd === 'ql') await show(C, msgId, ...(await waitScreen(C)));
    else if (cmd === 'qx') {
      await redis([['DEL', 'later']]);
      toast = 'Задания отменены';
      await show(C, msgId, ...(await waitScreen(C)));
    } else if ((ours = await work(C, msgId).handle(data)) !== null) toast = ours;
    else if (cmd === 'ds' && (await sendShot(C, a))) toast = '';
    else if (LATER[cmd]) {
      // одно и то же задание два раза не ставим
      await redis([['LRANGE', 'later', 0, -1]]).then(([l]) => (l || []).some((y) => (parse(y) || {}).data === data) || redis([['RPUSH', 'later', JSON.stringify({ data, at: Date.now() })], ['LTRIM', 'later', -LATER_MAX, -1]]));
      toast = 'Компьютер выключен. Сделаю ' + LATER[cmd] + ', как только он включится, и пришлю сюда.';
      alert = true;
    } else {
      toast = 'Это работает, когда Витрина открыта на компьютере.';
      alert = true;
    }
    return C.call('answerCallbackQuery', { callback_query_id: q.id, text: toast || undefined, show_alert: alert }).catch(() => {});
  }

  async function onText(C, m) {
    const text = String(m.text || '').trim();
    if (!text) return sendTo(C, 'Я понимаю текст и кнопки. Нажмите «🏠 Меню».', [HOME]);
    const [w] = await redis([['GET', 'wait']]);
    const wait = parse(w);
    const reset = () => redis([['DEL', 'wait']]);
    if (/^\/(start|menu)\b/.test(text) || text === '🏠 Меню') { await reset(); return sendTo(C, ...(await mainScreen(C)), /^\/start/.test(text) ? { reply_markup: REPLY_KB } : undefined); }
    if (text === '/leads') { await reset(); return sendTo(C, ...(await listScreen(C, 'autotg', 0))); }
    if (text === '📇 База' || text === '/base') { await reset(); return sendTo(C, ...(await listScreen(C, 'all', 0))); }
    const cardCmd = text.match(/^\/card_(\w{1,40})(?:@\w+)?$/);
    if (cardCmd) { await reset(); return sendTo(C, ...(await cardScreen(C, cardCmd[1]))); }
    if (text === '▶️ Писать' || text === '/write') { await reset(); return work(C).handle('wq:all'); }
    if (text === '💬 Сообщения' || text === '/inbox') { await reset(); return work(C).handle('fd:all:0'); }
    if (text === '/users') { await reset(); const r = await H.usersAct('us:0'); return sendTo(C, r.text, r.kb); }
    if (text === '/add') return work(C).handle('ad');
    if (text === '/contacts') { await reset(); return sendContacts(C, 'all', '', 0); }
    if (text === '🔁 Напомнить' || text === '/due') { await reset(); return sendTo(C, ...(await listScreen(C, 'due', 0))); }
    if (text === '/stats') { await reset(); return cloud(C, 0, (bot) => bot.handle('cs')); }
    if (text === '/orders') { await reset(); return cloud(C, 0, (bot) => bot.handle('co')); }
    if (text === '/demo') { await reset(); return cloud(C, 0, (bot) => bot.handle('cd')); }
    if (text === '/reply') { await reset(); return cloud(C, 0, (bot) => bot.handle('ca')); }
    if (/^\/settings\b/.test(text)) { await reset(); return cloud(C, 0, (bot) => bot.handle('ce')); }
    if (text === '/find') { await redis([['SET', 'wait', JSON.stringify({ kind: 'find' }), 'EX', 900]]); return sendTo(C, '🔎 Напишите название, телефон или ник.'); }
    if (text === '🔍 Поиск' || text === '/search') {
      await redis([['RPUSH', 'later', JSON.stringify({ data: 'sr', at: Date.now() })], ['LTRIM', 'later', -20, -1]]);
      return sendTo(C, '🔍 Поиск заведений идёт на компьютере, а он сейчас выключен.\nКак только Витрина откроется, пришлю сюда меню поиска.', [HOME]);
    }
    if (/^\/(pc|help)\b/.test(text)) return sendTo(C, offLine(C) + '\n\nБез компьютера можно всё, кроме поиска новых заведений, видео и авторассылки: делать демо, отвечать клиентам с нейросетью, отправлять счёт и договор, вести заказы, менять цены, реквизиты и карточки.', [HOME]);
    if (wait && wait.kind === 'note') {
      await reset();
      await patch(C, wait.id, { notes: text.slice(0, 4000) });
      return sendTo(C, ...(await cardScreen(C, wait.id)));
    }
    if (wait) await reset();
    if (wait && wait.kind === 'cloud') return cloud(C, 0, (bot) => bot.answer(wait, text));
    if (wait && wait.kind !== 'find' && (await work(C).answer(wait, text))) return null;
    // длинный текст без ответа в базе: похоже, это ответ клиента, который просто вставили в чат
    const res = await findScreen(C, text);
    if (text.length > 25 && /^В базе нет/.test(res[0])) return cloud(C, 0, (bot) => bot.pasted(text));
    return sendTo(C, ...res);
  }

  // обработчик запроса: в конце, когда все функции и константы выше уже готовы
  const handler = async function (req, res) {
    if (req.method !== 'POST') return send(res, 200, { ok: true, bot: true });
    if (!(await secretOk(req))) return send(res, 401, { error: 'key' });
    const u = await body(req);
    // Telegram повторяет обновление, пока не получит 200: отвечаем 200 всегда, ошибки только в логе
    const n = Number(u && u.update_id), data = u && u.callback_query && u.callback_query.data;
    // нейросеть и публикация идут дольше, чем Telegram готов ждать: повтор того же обновления второй раз не делаем
    if ((SLOW.test(data || '') || (u && u.message)) && Number.isSafeInteger(n) && !(await redis([['SET', 'upd:' + n, '1', 'NX', 'EX', 3600]]).catch(() => [1]))[0]) return send(res, 200, { ok: true, dup: true });
    const job = handle(u).catch((e) => console.error('tg', e && e.message));
    const ctx = globalThis[Symbol.for('@vercel/request-context')];
    const later = ctx && ctx.get && (ctx.get() || {}).waitUntil;
    if (later) later(job); else await job;
    return send(res, 200, { ok: true });
  };
  // утренний список из копии базы (api/cron.js); true, если отправили, false, если писать некому
  handler.digest = async function () {
    const [tok, owner, tz] = await redis([['HGET', 'cfg', 'tgToken'], ['HGET', 'cfg', 'tgChat'], ['HGET', 'cfg', 'tz']]);
    if (!tok || !owner) return false;
    const C = { tok, owner: String(owner), chat: String(owner), tz: tz || 'Europe/Moscow', call: (m, p) => tgCall(tok, m, p) };
    const s = await work(C).digest();
    if (s) await sendTo(C, ...s);
    return !!s;
  };
  async function site(slug) {
    const [tok, owner, tz] = await redis([['HGET', 'cfg', 'tgToken'], ['HGET', 'cfg', 'tgChat'], ['HGET', 'cfg', 'tz']]);
    if (!tok || !owner) return null;
    const C = { tok, owner: String(owner), chat: String(owner), tz: tz || 'Europe/Moscow', call: (m, p) => tgCall(tok, m, p) };
    const x = (await list(C)).find((y) => y.sl === slug);
    const l = x && (await card(C, x.i));
    return l ? { C, id: x.i, l } : { C };
  }
  // На демо человек (api/e.js). Одно сообщение на визит: дальше оно только обновляется.
  // counted: первые случайные открытия уже позади. Иначе пишем, только если заведению уже отправляли сообщение.
  // Вернёт { mid }, 0 если писать не о чем, null если карточки в копии базы нет.
  handler.visit = async function (slug, name, x, counted) {
    const f = await site(slug);
    if (!f || !f.l) return null;
    if (f.l.s === 'deal' || (!counted && !f.l.t)) return 0;
    const [text, kb] = work(f.C).visitScreen(f.id, f.l, x);
    if (x.mid) {
      const e = { chat_id: f.C.chat, message_id: x.mid, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: kb } };
      await f.C.call('editMessageText', e).catch(() => {});
      return { mid: x.mid };
    }
    const r = await sendTo(f.C, text, kb);
    return { mid: r.message_id };
  };
  // правки владельца на демо: одно сообщение на человека, дальше оно дополняется
  handler.edit = async function (slug, x) {
    const f = await site(slug);
    if (!f || !f.l) return null;
    if (f.l.s === 'deal') return 0;
    const [text, kb] = work(f.C).editScreen(f.id, f.l, x);
    if (x.mid > 0) {
      const e = { chat_id: f.C.chat, message_id: x.mid, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: kb } };
      await f.C.call('editMessageText', e).catch(() => {});
      return { mid: x.mid };
    }
    const r = await sendTo(f.C, text, kb);
    return { mid: r.message_id };
  };
  handler.want = async function (slug, name, ev, x) {
    const f = await site(slug);
    if (!f || !f.l) return false;
    await sendTo(f.C, ...work(f.C).wantScreen(f.id, f.l, ev, x));
    return true;
  };
  return handler;
}

// Значки статусов: общие для пульта в программе (lib/tgbot.js) и бота в сборщике.
export const ST_ICON = { new: '🆕', work: '🛠', demo: '🎨', sent: '📨', replied: '💬', deal: '🤝', rejected: '⛔' };
