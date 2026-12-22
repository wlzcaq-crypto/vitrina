import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoLinks, findLink, needsLink, needsOpen } from '../lib/demo-links.js';
import { publishToVercel } from '../lib/publish-public.js';
import { publicDemoProof, verifiedDemoUrl } from '../lib/public-demo-record.js';

const SLUG = 'pokras-3c9ecd6c', SHORT = `https://vitrina-${SLUG}.vercel.app`, NICK = `https://vitrina-${SLUG}-nick.vercel.app`;
const host = (u) => new URL(u).hostname;
const page = (body = '<html><head></head></html>') => new Response(body, { headers: { 'content-type': 'text/html' } });
const login = () => new Response(null, { status: 302, headers: { location: 'https://vercel.com/sso-api?url=x' } });

// Vercel: адрес с ником первый в списке и просит войти, короткий открыт
function vercel({ short = page, aliases = [host(NICK), host(SHORT)], team = '', sso = null, name = 'vitrina-' + SLUG, patch = 200 } = {}) {
  const calls = []; let html = '';
  const dep = { id: 'dpl_A1', projectId: 'prj_A1', url: `vitrina-${SLUG}-x1.vercel.app`, target: 'production', readyState: 'READY', aliasAssigned: true, alias: aliases };
  const fetcher = async (input, opt = {}) => {
    const u = new URL(input); calls.push(`${opt.method || 'GET'} ${u.hostname}${u.pathname}`);
    if (u.hostname === host(NICK)) return login();
    if (opt.method === 'PATCH') { assert.deepEqual(JSON.parse(opt.body), { ssoProtection: null }); if (team) assert.equal(u.searchParams.get('teamId'), team); if (patch === 200) sso = null; return new Response('{}', { status: patch }); }
    if (u.hostname === host(SHORT)) { assert.ok(!opt.headers.authorization); return short(html || undefined); }
    if (opt.method === 'POST') { html = JSON.parse(opt.body).files[0].data; return Response.json(dep); }
    if (u.pathname === '/v2/user') return Response.json({ user: { defaultTeamId: team || null } });
    if (u.pathname.startsWith('/v9/projects/')) return team && u.searchParams.get('teamId') !== team ? new Response('{}', { status: 404 }) : Response.json({ id: 'prj_A1', name, ssoProtection: sso, targets: { production: { id: 'dpl_A1', alias: aliases } } });
    return Response.json(dep);
  };
  return { fetcher, calls };
}
function base(demo, extra = {}, find) {
  const lead = { id: 'a', name: 'Покрас', updatedAt: 5, demo: { slug: SLUG, project: 'prj_A1', publishedUrl: NICK, publishedAt: 7, ...demo }, ...extra };
  const store = { settings: () => ({ vercelToken: 't' }), allLeads: () => [lead], getLead: () => lead, markDemo: (id, p) => Object.assign(lead.demo, p), patchLead: (id, p) => Object.assign(lead, p) };
  let time = 1e12;
  return { lead, links: createDemoLinks({ store, find, now: () => time }), pass: (ms) => (time += ms) };
}
const via = (v) => (t, d) => findLink(t, d, { fetcher: v.fetcher });

test('новая публикация даёт короткий адрес, а не первый в списке с ником', async () => {
  const r = await publishToVercel('t', SLUG, '<html><head></head></html>', { fetcher: vercel().fetcher, pollMs: 1 });
  assert.equal(r.url, SHORT); assert.equal(r.verified, true);
});
test('короткий адрес подтверждён Vercel, но отсюда не открывается: ссылка всё равно он, без отметки «проверена»', async () => {
  const r = await publishToVercel('t', SLUG, '<html><head></head></html>', { fetcher: vercel({ short: () => { throw new Error('net'); } }).fetcher, pollMs: 1, timeoutMs: 60 });
  assert.equal(r.url, SHORT); assert.equal(r.verified, false);
});
test('если и короткий адрес просит войти, ссылка не выдаётся', async () => {
  const v = vercel({ short: login });
  await assert.rejects(publishToVercel('t', SLUG, '<html><head></head></html>', { fetcher: v.fetcher, pollMs: 1, timeoutMs: 60 }), /вход/);
  assert.equal((await findLink('t', { slug: SLUG }, { fetcher: v.fetcher })).url, '');
});
test('сохранённая ссылка с ником меняется вместе с текстами, даты карточки прежние, на Vercel ничего не меняется', async () => {
  const v = vercel({ team: 'team_1' });
  const { lead, links } = base({}, { tgDrafts: { demo: `Вот: ${NICK}. Гляньте` } }, via(v));
  assert.equal(await links.run(), 1);
  assert.equal(verifiedDemoUrl(lead.demo), SHORT);
  assert.equal(lead.tgDrafts.demo, `Вот: ${SHORT}. Гляньте`);
  assert.equal(lead.demo.publishedAt, 7);
  assert.ok(v.calls.every((c) => c.startsWith('GET ')));
  assert.equal(needsLink(lead), false);
  const n = v.calls.length; await links.run(); assert.equal(v.calls.length, n);
});
test('ссылка с ником, когда-то отмеченная проверенной, тоже перепроверяется', () => {
  const { lead } = base({ publicLink: publicDemoProof({ url: NICK, id: 'dpl_A1' }) });
  assert.equal(needsLink(lead), true);
});
test('неудача повторяется не сразу и ссылку не портит', async () => {
  let n = 0;
  const { lead, links, pass } = base({}, {}, async () => { n++; throw new Error('нет сети'); });
  await links.run(); await links.run();
  assert.equal(n, 1); assert.equal(lead.demo.publishedUrl, NICK);
  pass(11 * 60e3); await links.run(); assert.equal(n, 2);
});
test('демо сняли, пока шла проверка: ссылка не возвращается', async () => {
  const f = base({}, {}, async () => { f.lead.demo.publishedUrl = ''; return { url: SHORT, id: 'dpl_A1', verified: true }; });
  await f.links.run(); assert.equal(f.lead.demo.publishedUrl, '');
});

const SSO = { deploymentType: 'all_except_custom_domains' };
const patches = (v) => v.calls.filter((c) => c.startsWith('PATCH ')).length;
test('с проекта демо снимается вход Vercel: старые сообщения открываются; второй раз не трогаем', async () => {
  for (const demo of [{}, { publishedUrl: SHORT, publicLink: publicDemoProof({ url: SHORT, id: 'dpl_A1' }) }]) {
    const v = vercel({ sso: SSO, team: 'team_1' }), { lead, links } = base(demo, {}, via(v));
    await links.run(); await links.run();
    assert.equal(patches(v), 1); assert.equal(needsOpen(lead), false); assert.equal(verifiedDemoUrl(lead.demo), SHORT);
    lead.demo.project = 'prj_NEW'; assert.equal(needsOpen(lead), true); // демо вернули: проект новый
  }
});
test('чужой проект не меняем', async () => {
  const v = vercel({ sso: SSO, name: 'vitrina-hub' }), { lead, links } = base({}, {}, via(v));
  await links.run(); assert.equal(patches(v), 0); assert.equal(needsOpen(lead), true);
});
test('Vercel не дал снять вход: ссылка всё равно исправлена, снять пробуем позже', async () => {
  const v = vercel({ sso: SSO, patch: 403 }), { lead, links, pass } = base({}, {}, via(v));
  await links.run(); await links.run();
  assert.equal(lead.demo.publishedUrl, SHORT); assert.equal(patches(v), 1);
  pass(11 * 60e3); await links.run(); assert.equal(patches(v), 2);
});
