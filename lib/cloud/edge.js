// Бот на Vercel без компьютера: всё, что нужно экранам из bot.js, берётся из базы сборщика и переменных Vercel.
//   lf    полные карточки (сжатые), lfh их отпечатки, cset настройки без ключей: их кладёт программа (lib/hubrelay.js)
//   pend  правки, которые программа заберёт, когда включится. Карточка сейчас = карточка из lf + её правки из pend.
//   AI_CONF, DEMO_TOKEN  переменные Vercel с ключом нейросети и токеном: в базу, сообщения и журнал они не попадают
// Этот файл и всё, что он подключает, программа выкладывает в сборщик сама (lib/hubcloud.js).
import fs from 'node:fs';
import { cloudBot, isCloud } from './bot.js';
import { leadOps, pack, replay, settingOp, unpack } from './ops.js';
import { snapshot } from '../bot-snapshot.js';
import { emptyContacts } from '../analyze.js';
import { cleanDeal, docFor } from '../docspec.js';
import { fontCss } from '../pricelist.js';
import { slugify } from '../publish.js';
import { publishPublicDemo } from '../publish-public.js';
import { publicDemoProof } from '../public-demo-record.js';
import { renderSite } from '../sitegen/render.js';
import { detectKind, groupOfKind } from '../taxonomy.js';
import { wantOffer } from '../want.js';
import { withBeacon } from '../beacon.js';

export { isCloud };
const parse = (x) => { try { return JSON.parse(x); } catch { return null; } };
const fonts = () => fontCss((f) => { try { return fs.readFileSync(new URL('../../public/vendor/fonts/' + f, import.meta.url)); } catch { return null; } });

/** Заведение, добавленное с телефона: программа заведёт настоящую карточку, а пока работаем с такой же. */
function fromPhone(x) {
  const a = x.add, kind = detectKind([], a.name);
  return { id: x.id, source: 'manual', name: a.name, kind, group: groupOfKind(kind), rubrics: [], city: a.city || '', address: '', status: 'new', touches: [], notes: a.notes || '', links: { dgis: '', yandex: '' }, contacts: { ...emptyContacts(), phones: a.phone ? [a.phone] : [], telegram: a.tg || '', vk: a.vk || '' }, contactsKnown: true, createdAt: x.at, updatedAt: x.at };
}
// перед публикацией браузера здесь нет: проверяем то, что можно увидеть в самом коде страницы
async function check(html) {
  const h1 = (/<h1[\s\S]*?<\/h1>/i.exec(html) || [''])[0].replace(/<[^>]+>/g, '').trim();
  if (!h1 || /undefined|\[object/.test(h1)) throw new Error('на сайте не получился заголовок');
}

/**
 * M: { redis, call(method, params), chat, tok, tg адрес Telegram, tz, items(), say(text, kb), show(msgId, text, kb), note, fresh() забыть список, hubKey }
 */
export async function open(M, msgId = 0) {
  const { redis } = M;
  // даты в документах и текстах по часам пользователя, а не сервера
  if (M.tz) process.env.TZ = M.tz;
  const secret = parse(process.env.AI_CONF || '') || {}, token = process.env.DEMO_TOKEN || '';
  let edits = null, msg = msgId, sets = null;
  const pend = async () => (edits ||= ((await redis([['LRANGE', 'pend', 0, -1]]))[0] || []).map(parse).filter(Boolean));
  const push = async (x) => { (await pend()).push(x); await redis([['RPUSH', 'pend', JSON.stringify(x)]]); };

  async function settings() {
    if (!sets) {
      sets = parse((await redis([['GET', 'cset']]))[0]);
      if (!sets) throw new Error('Бот ещё не получил данные программы. Откройте Витрину на компьютере один раз');
      for (const x of await pend()) {
        for (const op of x.cfg || []) sets = settingOp(sets, op).s || sets;
        if (x.seq) sets.docSeq = Math.max(sets.docSeq || 0, x.seq);
      }
    }
    return { ...sets, ...secret };
  }
  async function leads(ids) {
    const list = await pend(), all = ids || (await M.items()).map((x) => x.i), out = [];
    for (let i = 0; i < all.length; i += 100) {
      const part = all.slice(i, i + 100), got = (await redis([['HMGET', 'lf', ...part]]))[0] || [];
      part.forEach((id, k) => {
        const add = list.find((x) => x.id === id && x.add);
        let l = got[k] ? unpack(got[k]) : add ? fromPhone(add) : null;
        for (const x of list) if (l && x.id === id && !x.add) l = replay(l, x);
        if (l) out.push(l);
      });
    }
    return out;
  }
  const lead = async (id) => {
    const [l] = await leads([id]);
    if (!l && (await redis([['HEXISTS', 'li', id]]))[0]) throw new Error('Бот ещё не получил эту карточку целиком. Откройте Витрину на компьютере один раз');
    return l || null;
  };
  /** Показать правку в списке и карточке бота сразу. */
  async function refresh(l) {
    const { li, lc } = snapshot(l, await settings(), Date.now());
    await redis([['HSET', 'li', l.id, JSON.stringify(li)], ['HSET', 'lc', l.id, JSON.stringify(lc)]]);
    M.fresh();
  }
  async function op(id, ops) {
    const l = await lead(id);
    if (!l) return { error: 'Этого заведения уже нет в базе' };
    const at = Date.now(), r = leadOps(l, ops, at), good = ops.filter((o) => !r.skipped.some((x) => x.op === o));
    if (good.length) { await push({ id, at, ops: good }); await refresh({ ...r.lead, updatedAt: at }); }
    return { skipped: r.skipped };
  }
  async function set(ops) {
    let s = await settings();
    const good = [], skipped = [];
    for (const o of ops) { const r = settingOp(s, o); if (r.skip) skipped.push({ op: o, why: r.skip }); else { s = r.s; good.push(o); } }
    if (good.length) {
      await push({ id: '', at: Date.now(), cfg: good });
      sets = null;
      // по этим правилам бот считает напоминания и решает, о чём писать
      const [raw] = await redis([['GET', 'botcfg']]), c = parse(raw) || {}, n = s.tgNotify || {};
      const off = { nodigest: n.digest === false, noopens: n.opens === false, noinq: n.inquiries === false };
      for (const [k, v] of Object.entries(off)) if (v) c[k] = 1; else delete c[k];
      await redis([['SET', 'botcfg', JSON.stringify({ ...c, days: Number(s.followupDays) || 3, max: Number(s.followupMax ?? 2) })]]);
    }
    return { skipped };
  }

  // ───────── сообщения ─────────
  const say = async (text, kb) => { const m = await M.say(text, kb); msg = m?.message_id || msg; };
  const show = async (text, kb) => { const m = await M.show(msg, text, kb); if (m?.message_id) msg = m.message_id; };
  async function sendFile(name, buf, type) {
    const fd = new FormData();
    fd.append('chat_id', M.chat);
    fd.append('document', new Blob([buf], { type }), name);
    const j = await fetch(`${M.tg}/bot${M.tok}/sendDocument`, { method: 'POST', body: fd }).then((r) => r.json()).catch(() => ({}));
    if (!j.ok) throw new Error(j.description || 'Telegram не принял файл');
  }

  async function docs(id, list) {
    const l = await lead(id), s = await settings(), deal = cleanDeal(l.deal || {}, l.deal, s), ops = [], out = [];
    const no = async () => {
      const n = Math.max(sets.docSeq || 0, 0) + 1;
      sets.docSeq = n;
      await push({ id: '', at: Date.now(), seq: n });
      return n;
    };
    for (const b of list) {
      // номер берём заранее: docFor просит его сразу, а база отвечает не мгновенно
      let used = 0;
      const next = (sets.docSeq || 0) + 1, had = deal.contractNo;
      const d = docFor(l, deal, s, b, () => (used = next));
      if (used) await no();
      if (used && b.kind === 'contract' && !had) ops.push({ k: 'contract', no: deal.contractNo });
      else if (used) ops.push({ k: 'inv', no: d.inv.no, part: d.inv.part, amount: d.inv.amount });
      out.push({ name: d.nice, html: d.html.replace(/'Segoe UI'/g, "'Golos Text', 'Segoe UI'").replace('<style>', () => '<style>' + fonts()) });
    }
    if (ops.length) await op(id, ops);
    const r = await fetch(String(M.base || s.hubUrl).replace(/\/$/, '') + '/api/pdf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-key': M.hubKey }, body: JSON.stringify({ docs: out.map((x) => x.html) }), signal: AbortSignal.timeout(90e3) }).then((x) => x.json()).catch(() => null);
    const pdf = r?.ok && r.pdf?.length === out.length;
    for (let i = 0; i < out.length; i++) await sendFile(`${out[i].name}.${pdf ? 'pdf' : 'html'}`, pdf ? Buffer.from(r.pdf[i], 'base64') : Buffer.from(out[i].html), pdf ? 'application/pdf' : 'text/html');
    return { names: out.map((x) => x.name), pdf };
  }

  async function publish(l, config) {
    const s = await settings(), slug = l.demo?.slug || slugify(l.name, l.id);
    const r = await publishPublicDemo(token, slug, withBeacon(renderSite(config), s.hubUrl, slug, wantOffer(l, s, config)), { preflight: check, timeoutMs: 75e3 })
      .catch((e) => { throw new Error(String(e.message).replace(/ ?Черновик сохранён[;,.]?/, '').replace(/ ?новая ссылка клиенту не выдана\./, '')); });
    await redis([['HSET', 'sites', slug, l.name || slug], ['DEL', 'sh:' + l.id]]);
    const done = await op(l.id, [{ k: 'demo', z: pack(config), slug, url: r.url, project: r.project, proof: publicDemoProof(r) }]);
    if (done.error) throw new Error(done.error);
    return { url: r.url };
  }

  const bot = cloudBot({
    items: M.items, lead, leads, settings, op, set, publish, docs, show, edit: show, say, hasToken: !!token,
    ask: async (id, what, text, kb = []) => { await redis([['SET', 'wait', JSON.stringify({ kind: 'cloud', id, what }), 'EX', 1800]]); await M.say(text, [[{ text: 'Отмена', callback_data: 'x' }], ...kb]); },
    tmp: async (k, v) => (v === undefined ? (await redis([['GET', 'tmp:' + k]]))[0] || '' : v ? redis([['SET', 'tmp:' + k, v, 'EX', 86400]]) : redis([['DEL', 'tmp:' + k]])),
    lock: async (k) => !!(await redis([['SET', 'lock:' + k, '1', 'NX', 'EX', 180]]))[0],
    unlock: (k) => redis([['DEL', 'lock:' + k]]),
    note: () => M.note,
  });
  return bot;
}

