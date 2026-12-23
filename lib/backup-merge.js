// Возврат из копии. Обычный: возвращаем удалённые карточки и пропавшую переписку, остальное не трогаем.
// full: ещё и прежний вид изменённых карточек. undo: отмена прошлого возврата (копия «before-restore»).
//
// Что бы ни возвращали, не теряется то, что случилось после копии: отправленное, ответы, заявки, оплаты,
// чёрный список. Иначе программа написала бы второй раз тем, кому уже писала. Настройки, входы и ключи не меняются.
const TALK = ['touches', 'status', 'statusAt', 'sentVariant', 'sentFiles', 'reply', 'firstReply', 'autoReply', 'replyDraft', 'replyCheck', 'chat', 'lost', 'duty', 'remind'];
// состояние во внешнем мире (что опубликовано, с кем открыт чат, сколько заплатили): назад во времени его не вернуть
const FACTS = ['demo', 'deal', 'tgChat', 'tgChannel', 'msgr', 'inquiries', 'seenInquiry', 'flyer', 'blocked', 'careTold'];
// файлы удалённой карточки стёрты вместе с ней: программа не должна думать, что они есть
const FILES = { auditAt: null, auditInfo: null, packAt: null };
const DEMO_FILES = { shotAt: null, videoAt: null, videoInfo: null, videoDeskAt: null, videoDeskInfo: null, promoAt: null, promoInfo: null };

const newest = (l) => Math.max(0, ...(l.touches || []).map((t) => t.at || 0), l.reply?.at || 0, l.autoReply?.at || 0, l.lost?.at || 0);
const talked = (l) => !!((l.touches || []).length || l.reply || l.chat);
// после копии с клиентом что-то было: написали, ответил, оставил заявку, поменялся заказ
const moved = (l, old, at) => newest(l) > at || (l.inquiries || []).length > (old.inquiries || []).length || JSON.stringify(l.deal || null) !== JSON.stringify(old.deal || null);
const pick = (l, keys) => Object.fromEntries(keys.filter((k) => k in l).map((k) => [k, l[k]]));
const without = (l, keys) => Object.fromEntries(Object.entries(l).filter(([k]) => !keys.includes(k)));

function revived(l, trash, now) {
  const out = { ...l, ...(l.auditAt || l.packAt ? FILES : {}) };
  if (l.demo) {
    out.demo = { ...l.demo, ...DEMO_FILES };
    // ссылка ждёт снятия с Vercel, значит ещё жива; иначе её уже сняли
    if (l.demo.publishedUrl && !trash.has(l.demo.slug)) Object.assign(out.demo, { publishedUrl: '', project: '', publicLink: null, warned: null, takenDown: { at: now, why: 'deleted', url: l.demo.publishedUrl } });
  }
  return out;
}

/** cur и copy: { leads, blacklist, docSeq }. Возвращает новую базу и счёт; входные данные не меняет. findDup(карточка): она же, найденная заново.
 * freed(запись чёрного списка): запрет с заведения уже сняли, хотя карточка у него теперь другая. */
export function mergeBack(cur, copy, { full = false, undo = false, trash = [], findDup = () => null, freed = () => false, now = Date.now() } = {}) {
  const leads = {}, count = { returned: 0, talk: 0, changed: 0, blocked: 0, twins: 0, dropped: 0 };
  const returned = [], dropped = [], at = copy.at || 0;
  const slugs = new Set(trash.map((t) => t.slug)), curBlack = new Set((cur.blacklist || []).map((b) => b.leadId));

  for (const [id, l] of Object.entries(cur.leads)) {
    const old = copy.leads[id];
    if (!old) {
      // отмена: карточки, которых до возврата не было, уходят обратно, если с ними ничего не успели сделать
      if (undo && (l.createdAt || 0) <= at && newest(l) <= at) { dropped.push(l); count.dropped++; } else leads[id] = l;
      continue;
    }
    const strip = ({ updatedAt, ...x }) => JSON.stringify(x);
    const differs = (l.updatedAt || 0) !== (old.updatedAt || 0) && strip(l) !== strip(old);
    if (differs) count.changed++;
    if (differs && (full || undo)) {
      const live = moved(l, old, at) ? [...TALK, ...FACTS] : FACTS;
      const next = { ...without(old, live), ...pick(l, live), updatedAt: now };
      for (const k of FACTS) if (!(k in l) && k in old && k !== 'blocked') next[k] = old[k];
      leads[id] = next;
    } else leads[id] = l;
    // переписка пропала, а карточка осталась
    if (!leads[id].chat && old.chat) { leads[id] = { ...leads[id], chat: old.chat }; count.talk++; }
  }

  for (const [id, old] of Object.entries(copy.leads)) {
    if (cur.leads[id]) continue;
    // убрали в чёрный список вместе с карточкой. А карточку, которая и в копии была под запретом, возвращаем: история нужна
    if (curBlack.has(id) && !old.blocked) { count.blocked++; continue; }
    const twin = findDup(old);
    if (twin && leads[twin.id]) {
      count.twins++;
      if (talked(old) && !talked(leads[twin.id])) { leads[twin.id] = { ...leads[twin.id], ...pick(old, TALK), updatedAt: now }; count.talk++; }
      continue;
    }
    leads[id] = revived(old, slugs, now);
    returned.push(id);
    count.returned++;
  }

  // из списка могли убрать заведение после копии: такое не возвращаем
  const black = [...(cur.blacklist || [])], ids = new Set(black.map((b) => b.id));
  for (const b of copy.blacklist || []) if (!ids.has(b.id) && !freed(b) && !(cur.leads[b.leadId] && !cur.leads[b.leadId].blocked)) black.push(b);
  return { leads, blacklist: black, docSeq: Math.max(cur.docSeq || 0, copy.docSeq || 0), count, returned, dropped };
}
