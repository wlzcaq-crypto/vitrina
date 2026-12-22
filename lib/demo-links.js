// Ссылки на уже опубликованные демо. До 0.5.6 в карточку мог попасть адрес <проект>-<ник>.vercel.app:
// он просит войти в Vercel, и клиент вместо демо видит форму входа. Меняем его на короткий <проект>.vercel.app.
// Адрес с ником уже ушёл клиентам, поэтому у проектов демо снимаем и сам вход (Vercel Authentication): старые сообщения оживают.
// Ничего не публикуем и не удаляем. demo.open: у какого проекта вход уже снят (после «Вернуть демо» проект новый, снимаем снова).
import { demoProject } from './publish.js';
import { probeAlias } from './publish-public.js';
import { publicDemoProof, verifiedDemoUrl } from './public-demo-record.js';

const API = 'https://api.vercel.com';
const MIN = 60e3;

const shortUrl = (slug) => `https://${demoProject(slug)}.vercel.app`;

/** Нужно ли проверить ссылку: она не подтверждена или это длинный адрес с ником. */
export function needsLink(lead) {
  const d = lead.demo;
  if (!d?.slug || !d.publishedUrl) return false;
  return !verifiedDemoUrl(d) || (d.publishedUrl !== shortUrl(d.slug) && d.publishedUrl.startsWith(`https://${demoProject(d.slug)}-`));
}

/** Нужно ли снять вход Vercel с проекта демо. */
export const needsOpen = (lead) => !!(lead.demo?.slug && lead.demo.publishedUrl) && lead.demo.open !== (lead.demo.project || lead.demo.slug);

/** Рабочая ссылка демо или null, если проекта нет. { url, id, verified, open }: url пустой, если рабочей нет; verified: страница открылась без входа; open: вход с проекта снят. */
export async function findLink(token, demo, { fetcher = globalThis.fetch } = {}) {
  const get = async (path) => {
    const res = await fetcher(API + path, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Vercel: ' + res.status);
    return res.json();
  };
  const name = demoProject(demo.slug);
  const id = String(demo.project || '').startsWith('prj_') ? demo.project : name;
  let p = await get(`/v9/projects/${encodeURIComponent(id)}`), query = '';
  if (!p) {
    // проект лежит в команде, а токен по умолчанию смотрит в личный аккаунт
    const team = (await get('/v2/user'))?.user?.defaultTeamId;
    if (team) p = await get(`/v9/projects/${encodeURIComponent(id)}${(query = `?teamId=${encodeURIComponent(team)}`)}`);
  }
  if (!p?.id) return null;
  // только проект этого демо: чужие проекты и сборщик не трогаем
  let open = p.name === name && !p.ssoProtection;
  if (p.name === name && p.ssoProtection) {
    const res = await fetcher(`${API}/v9/projects/${encodeURIComponent(p.id)}${query}`, {
      method: 'PATCH', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ssoProtection: null }), signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    open = !!res?.ok;
  }
  const host = `${name}.vercel.app`, prod = p.targets?.production;
  const hosts = [...(prod?.alias || []), ...(p.alias || []).map((x) => (typeof x === 'string' ? x : x?.domain))];
  if (!hosts.includes(host)) return { url: '', open };
  const state = await probeAlias(host, '', Date.now() + 8000, fetcher);
  if (state === 'protected') return { url: '', open };
  return { url: 'https://' + host, id: prod?.id || '', verified: state === 'verified', open };
}

export function createDemoLinks({ store, find = findLink, now = Date.now }) {
  const wait = new Map(); // id карточки → { url, tries, at }: что не вышло, повторяем всё реже
  let busy = false;

  const due = () => store.allLeads().filter((l) => {
    if (!needsLink(l) && !needsOpen(l)) return false;
    const w = wait.get(l.id);
    return !w || w.url !== l.demo.publishedUrl || w.at <= now();
  });
  const later = (id, url) => {
    const tries = (wait.get(id)?.url === url ? wait.get(id).tries : 0) + 1;
    wait.set(id, { url, tries, at: now() + Math.min(24 * 60, 10 * 3 ** (tries - 1)) * MIN });
  };

  async function fix(id) {
    const token = store.settings().vercelToken, was = store.getLead(id)?.demo;
    if (!token || !was?.publishedUrl) return false;
    const old = was.publishedUrl;
    let r = null;
    try { r = await find(token, { ...was }); } catch {}
    // пока спрашивали, демо могли опубликовать заново или снять
    const lead = store.getLead(id);
    if (!lead || lead.demo?.slug !== was.slug || lead.demo.publishedUrl !== old) return false;
    let proof = null;
    if (r?.verified) try { proof = publicDemoProof(r, now()); } catch {}
    if (r?.open) store.markDemo(id, { open: lead.demo.project || lead.demo.slug });
    if (!needsLink(lead)) {
      if (!r?.open) later(id, old);
      return false;
    }
    if (!proof || !r.open) later(id, r?.url || old);
    if (!r?.url || (r.url === old && !proof)) return false;
    store.markDemo(id, { publishedUrl: r.url, publicLink: proof });
    if (r.url === old) return true;
    // свои варианты текста и черновик ответа уже могли сохраниться со старым адресом
    const swap = (t) => (typeof t === 'string' ? t.replaceAll(old, r.url) : t);
    const patch = {};
    if (lead.tgDrafts && Object.values(lead.tgDrafts).some((t) => swap(t) !== t)) patch.tgDrafts = Object.fromEntries(Object.entries(lead.tgDrafts).map(([k, t]) => [k, swap(t)]));
    if (lead.replyDraft?.text && swap(lead.replyDraft.text) !== lead.replyDraft.text) patch.replyDraft = { ...lead.replyDraft, text: swap(lead.replyDraft.text) };
    if (Object.keys(patch).length) store.patchLead(id, patch);
    return true;
  }

  async function run() {
    if (busy || !store.settings().vercelToken) return 0;
    busy = true;
    let fixed = 0;
    try {
      const ids = due().map((l) => l.id);
      await Promise.all([0, 1, 2].map(async () => {
        for (let id; (id = ids.shift()); ) if (await fix(id)) fixed++;
      }));
      if (fixed) console.log(`Ссылки на демо исправлены: ${fixed}`);
    } finally {
      busy = false;
    }
    return fixed;
  }

  const safe = () => run().catch((e) => console.error('Ссылки на демо:', e.message));
  return {
    run,
    start() {
      setTimeout(safe, 2000).unref?.();
      setInterval(safe, 5 * MIN).unref?.();
    },
  };
}
