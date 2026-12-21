import assert from 'node:assert/strict';
import test from 'node:test';
import { publishPublicDemo as publishToVercel } from '../lib/publish-public.js';

const token = 'sample-token-never-transmitted';
const id = 'dpl_Synthetic1';
const projectId = 'prj_Synthetic1';
const stable = 'vitrina-sample.vercel.app', fallback = 'vitrina-fallback.vercel.app', generated = 'vitrina-sample-unique-project-team.vercel.app';
const start = { id, projectId, url: generated, target: 'production' };
const ready = { ...start, readyState: 'READY', readySubstate: 'PROMOTED', aliasAssigned: true, alias: [stable] };
const original = '<!doctype html><html><head><title>Синтетическое демо</title></head><body><h1>Салон</h1></body></html>';

function harness({ states = [ready], posted = start, respond, preflight, timeoutMs = 85, pollMs = 1 } = {}) {
  const calls = [];
  let deployedHtml = '', polls = 0;
  const fetcher = async (input, opt) => {
    const url = new URL(input);
    calls.push({ url, opt });
    assert.equal(url.protocol, 'https:');
    assert.equal(opt.redirect, 'manual');
    assert.ok(opt.signal);
    if (url.hostname === 'api.vercel.com') {
      assert.equal(opt.headers.authorization, 'Bearer ' + token);
      assert.equal(url.port, '');
      if (opt.method === 'POST') {
        assert.equal(url.pathname, '/v13/deployments');
        assert.equal(url.searchParams.get('skipAutoDetectionConfirmation'), '1');
        const b = JSON.parse(opt.body);
        assert.equal(b.target, 'production');
        assert.equal(b.files[0].file, 'index.html');
        deployedHtml = b.files[0].data;
        assert.match(deployedHtml, /<head><meta name="vitrina-deployment-check" content="[a-f\d-]{36}"><title>/);
        return Response.json(posted);
      }
      assert.equal(url.pathname, '/v13/deployments/' + id);
      assert.equal(opt.method, 'GET');
      const value = states[Math.min(polls++, states.length - 1)];
      return value instanceof Response ? value : Response.json(value);
    }
    assert.equal(opt.method, 'GET');
    assert.equal(opt.credentials, 'omit');
    assert.deepEqual(Object.keys(opt.headers).sort(), ['accept', 'cache-control']);
    assert.ok([stable, fallback].includes(url.hostname), 'Unexpected public origin ' + url.hostname);
    assert.ok(!url.search && !url.hash && !url.username && !url.password);
    return respond?.(url, deployedHtml) ?? html(deployedHtml);
  };
  return {
    run: () => publishToVercel(token, 'sample', original, { fetcher, preflight: preflight || (async h => assert.equal(h, original)), timeoutMs, pollMs }),
    calls,
    docs: () => calls.filter(c => c.url.hostname !== 'api.vercel.com'),
    polls: () => polls,
  };
}
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });

test('immediately assigned name requires official GET and anonymous exact build proof', async () => {
  const h = harness({ posted: { ...ready, ownerId: 'team_SampleTeam' } });
  assert.deepEqual(await h.run(), { url: 'https://' + stable, id, project: projectId });
  assert.equal(h.polls(), 1);
  assert.equal(h.calls[1].url.searchParams.get('teamId'), 'team_SampleTeam');
  assert.equal(h.docs().length, 1);
});

test('awaits build, alias, and actual promotion: cannot accept staged generation', async () => {
  const h = harness({ states: [{ ...ready, readyState: 'BUILDING' }, { ...ready, aliasAssigned: false }, { ...ready, readySubstate: 'STAGED' }, ready] });
  assert.equal((await h.run()).url, 'https://' + stable);
  assert.equal(h.polls(), 4);
  assert.equal(h.docs().length, 1);
});

test('optional flags may be omitted, but target must be known and build must be verified', async () => {
  const h = harness({ states: [{ ...ready, aliasAssigned: undefined, readySubstate: undefined, target: undefined }] });
  assert.equal((await h.run()).url, 'https://' + stable);
});

test('200 from previous version waits until the production alias serves exact new build', async () => {
  let n = 0;
  const h = harness({ respond: (_url, content) => html(++n < 3 ? original : content) });
  assert.equal((await h.run()).url, 'https://' + stable);
  assert.equal(h.docs().length, 3);
});

test('401 and SSO redirect are not accepted; never follows Vercel login', async () => {
  const stableRes = () => Response.redirect('https://vercel.com/sso-api?token=fake', 302);
  for (const respond of [stableRes, () => new Response('', { status: 401 }), () => new Response('', { status: 403 })]) {
    const h = harness({ respond });
    await assert.rejects(h.run(), /запрашивает вход|ограничивает доступ/);
    assert.equal(h.docs().length, 1);
  }
});

test('if the first assigned host is protected, use a different verified alias', async () => {
  const h = harness({ states: [{ ...ready, alias: [stable, fallback] }],
    respond: (url, content) => url.hostname === stable ? new Response('', { status: 403 }) : html(content) });
  assert.equal((await h.run()).url, 'https://' + fallback);
});

test('non-site HTTP 200 is not confirmation (common login/error misreport)', async () => {
  const h = harness({ respond: () => html('<title>Sign in - Vercel</title>'), timeoutMs: 42 });
  await assert.rejects(h.run(), /пока не подтверждена/);
  assert.ok(h.docs().length >= 1);
});

test('missing or generated-only alias never probes generated, guessed, or private host', async () => {
  for (const alias of [undefined, [], [generated], [generated, '127.0.0.1', 'unrelated.example', 'sample.vercel.app@127.0.0.1']]) {
    const h = harness({ states: [{ ...ready, alias }], timeoutMs: 22 });
    await assert.rejects(h.run(), /пока не подтверждена/);
    assert.equal(h.docs().length, 0);
  }
});

test('does not follow external, downgrade, query, or credential-bearing redirects', async () => {
  for (const target of ['http://' + stable, 'https://other.example', '/index.html?x=token', 'https://foo@' + stable + '/index.html']) {
    const h = harness({ respond: () => new Response('', { status: 302, headers: { location: target } }), timeoutMs: 15 });
    await assert.rejects(h.run(), /пока не подтверждена/);
    assert.ok(h.docs().length >= 1);
    assert.ok(h.docs().every(c => c.url.pathname === '/'));
  }
});

test('static canonical redirect on same host is allowed and still requires the marker', async () => {
  const h = harness({ respond: (url, content) => url.pathname === '/'
    ? new Response('', { status: 308, headers: { location: '/index.html' } }) : html(content) });
  assert.equal((await h.run()).url, 'https://' + stable);
  assert.deepEqual(h.docs().map(c => c.url.pathname), ['/', '/index.html']);
});

test('build error, wrong deploy ID, staging or preview target never give a link', async () => {
  const fail = harness({ states: [{ ...ready, readyState: 'ERROR' }] });
  await assert.rejects(fail.run(), /не завершил сборку/);
  assert.equal(fail.docs().length, 0);
  for (const status of [{ ...ready, id: 'dpl_wrong' }, { ...ready, target: null }, { ...ready, target: 'staging' }]) {
    const h = harness({ states: [status], timeoutMs: 16 });
    await assert.rejects(h.run(), /пока не подтверждена/);
    assert.equal(h.docs().length, 0);
  }
});

test('checks fail closed: local preflight failure does not contact Vercel', async () => {
  const h = harness({ preflight: async () => { throw new Error('черновик сохранён'); } });
  await assert.rejects(h.run(), /черновик сохранён/);
  assert.equal(h.calls.length, 0);
});
