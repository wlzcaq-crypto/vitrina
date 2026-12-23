// Проверка перед отправкой: ссылка на демо в тексте открывается у постороннего человека, а слова «нет сайта»,
// «сайт не открывается» и «записаться можно только по телефону» правда. Неправда или проверить не вышло: сообщение не уходит.
// Проверяется именно текст: если он про сайт и запись ничего не утверждает, в Яндекс зря не ходим.
import { hostOf, sanitizeContacts, availability } from './analyze.js';
import { needsSiteSearch, needsSiteRecheck, isFreePage } from './findsite.js';
import { probeAlias } from './publish-public.js';

const W = '(?![а-я])'; // конец слова: \b с русскими буквами не работает
const flat = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');

const NO_SITE = [
  // «нет сайта», «без своего сайта», «не нашел у вас сайта»
  new RegExp(`(?<![а-я])(?:нет|без|не (?:нашел|нашла|нашлось|увидел|увидела|вижу|видно|указан|хватает)|отсутствует)(?: (?!демо)[«»а-я-]+){0,3} сайт(?:а|ов)?${W}`),
  // «сайта у вас нет», «сайт не указан»; «у сайта нет https» сюда не относится
  new RegExp(`(?<!у |у вашего |демо-)(?<![а-я-])сайта?(?: [а-я]+){0,3} (?:нет|не (?:нашел|нашла|нашлось|увидел|увидела|вижу|видно|указан)|отсутствует)(?=[.,:;!?)»]|$| (?:в|на|и|а|но|у|поэтому) )`),
  /соседи с сайтами/,
  /рядом с вами уже есть сайт/,
];
const DEAD = [new RegExp(`(?<!демо-)(?<![а-я-])сайт(?: [^ !?]*[^ .!?]){0,3}(?:,? а он)? не (?:открывается|открылся|работает|грузится|загружается)${W}`)];
const NO_BOOKING = [
  /записаться[^.!?]{0,30}только (?:по телефону|через переписку|звонком|в переписке)/,
  /нельзя записаться/,
  new RegExp(`(?:нет|без|не (?:нашел|нашла|увидел|увидела|вижу)|отсутствует)(?: [а-я]+){0,3} онлайн-?(?: )?запис[ьи]${W}`),
  /онлайн-?(?: )?запис[ьи](?: [а-я]+){0,3} (?:нет|не (?:нашел|нашла|увидел|увидела|вижу))(?![а-я])/,
];

/** Что текст утверждает о заведении. */
export function claimsOf(text) {
  const t = flat(text), has = (list) => list.some((re) => re.test(t));
  return { site: has(NO_SITE), dead: has(DEAD), booking: has(NO_BOOKING) };
}

// «зашёл на ваш сайт», «посмотрела ваш сайт», «у вас на сайте»: говорим о сайте как о его собственном
const HIS_SITE = /(?<![а-я-])(?:ваш(?:ем|его|ему|им)? сайт|(?:у вас на|на вашем) сайте)/;
const mentions = (text, host) => !!host && flat(text).includes(host.replace(/^www\./, ''));

/** Адреса демо в тексте. */
export const demoHosts = (text) => [...new Set([...String(text || '').matchAll(/(?<![\w.-])([a-z0-9-]+\.vercel\.app)(?![\w.-]*\w)/gi)].map((m) => m[1].toLowerCase()))];

const fail = (kind, why, extra) => ({ ok: false, kind, why, ...extra });

async function checkLinks(text, { probe, pause }) {
  for (const host of demoHosts(text)) {
    let state = await probe(host);
    if (state === 'pending') { await pause(); state = await probe(host); } // обрыв связи на секунду ещё не поломка
    if (state === 'protected') return fail('link', `Ссылка на демо ${host} просит войти в Vercel: клиент увидит форму входа вместо сайта`);
    if (state !== 'verified') return fail('link', `Ссылка на демо ${host} сейчас не открывается без входа. Проверьте интернет и само демо`, { net: true });
  }
  return null;
}

/**
 * Можно ли отправлять этот текст. { ok: true } или { ok: false, kind, why }:
 * link — ссылка (net: не открылась совсем), site / booking / dead — текст говорит неправду, unknown — проверить не вышло.
 * confirmSite(id) заново открывает сайт, найденный по старому правилу, и убирает чужой.
 * findSite(id) ищет сайт и запись в Яндексе и отдаёт обновлённую карточку, recheckSite(id) заново открывает сайт из карточки.
 */
export async function checkBeforeSend(lead, text, {
  findSite, recheckSite, confirmSite, probe = (host) => probeAlias(host, '', Date.now() + 8000, globalThis.fetch), pause = () => new Promise((r) => setTimeout(r, 3000)),
} = {}) {
  const says = claimsOf(text);
  let l = lead;
  const about = hostOf(sanitizeContacts(l.contacts).website || '');
  if (about && needsSiteRecheck(l) && (says.site || says.dead || HIS_SITE.test(flat(text)) || mentions(text, about))) {
    l = (confirmSite && (await confirmSite(l.id))) || l;
    if (needsSiteRecheck(l)) return fail('unknown', `В тексте речь о сайте ${about}, а убедиться, что это сайт именно этого заведения, сейчас не вышло`);
    if (!sanitizeContacts(l.contacts).website && !says.site) return fail('site', `В тексте речь о сайте ${about}, а он оказался чужим. Из карточки я его убрал, текст нужен новый`);
  }
  const alien = (l.webSearch?.wrong || []).find((h) => mentions(text, h) && h !== hostOf(sanitizeContacts(l.contacts).website || ''));
  if (alien) return fail('site', `В тексте речь о сайте ${alien}, а это сайт другого заведения`);
  if ((says.site || says.booking) && findSite && needsSiteSearch(l)) {
    l = (await findSite(l.id)) || l;
    // поиск не состоялся (капча, нет сети): утверждать «сайта нет» не можем
    if (needsSiteSearch(l)) return fail('unknown', `В тексте сказано, что ${says.site ? 'сайта' : 'онлайн-записи'} нет, а проверить это в Яндексе сейчас не вышло`);
  }
  const site = hostOf(sanitizeContacts(l.contacts).website || '');
  if (says.site && site && !isFreePage(site)) return fail('site', `В тексте сказано, что сайта нет, а он есть: ${site}`);
  // есть сайт с его телефоном, но будто про другое: утверждать «сайта нет» не можем
  const maybe = !site && (l.webSearch?.wrong || []).find((h) => !isFreePage(h));
  if (says.site && maybe) return fail('unknown', `В тексте сказано, что сайта нет, но с этим телефоном есть сайт ${maybe}. Посмотрите, не его ли он`);
  if (says.booking && availability(l).online === true) {
    const via = l.booking?.via;
    return fail('booking', `В тексте сказано, что онлайн-записи нет, а она есть${via === 'yandex' ? ': Яндекс Карты' : via && via !== 'other' ? `: ${via}` : ''}`);
  }
  if (says.dead && site && recheckSite) {
    l = (await recheckSite(l.id)) || l;
    const st = l.site?.status;
    if (st === 'ok' || st === 'bad') return fail('dead', `В тексте сказано, что сайт не открывается, а ${site} сейчас работает`);
    if (st !== 'dead') return fail('unknown', `В тексте сказано, что сайт не открывается, а проверить ${site} сейчас не вышло`);
  }
  return (await checkLinks(text, { probe, pause })) || { ok: true };
}
