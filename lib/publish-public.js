import { randomUUID } from 'node:crypto';
import { assertDemoPublishable } from './demo-preflight.js';

import { demoProject } from './publish.js';

const DEPLOY_API = 'https://api.vercel.com/v13/deployments';
const PUBLIC_WAIT = 'Vercel принял демо, но публичная ссылка на эту версию пока не подтверждена. Черновик сохранён; новая ссылка клиенту не выдана.';
const PUBLIC_PROTECTED = 'Vercel запрашивает вход или ограничивает доступ к демо. Черновик сохранён; новая ссылка клиенту не выдана. Проверьте публичный домен в настройках проекта Vercel.';
// Заголовки защиты для демо: в чужую страницу не встроить, тип файла браузер не угадывает. HTTPS и HSTS Vercel ставит сам.
// Правила для скриптов здесь нет: стили и скрипты демо лежат прямо в странице.
const SITE_RULES = { file: 'vercel.json', data: JSON.stringify({ headers: [{ source: '/(.*)', headers: [
  { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'none'" },
] }] }) };
const MAX_PREFIX_BYTES = 48 * 1024;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Only probe Vercel-hosted production aliases from the authenticated deployment response.
// The unique deployment URL is not a public customer link and may require a sign-in.
function assignedAliases(deployment, created, preferred) {
  const validHost = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/;
  const generated = new Set([deployment.url, created.url].filter(v => typeof v === 'string').map(v => v.toLowerCase()));
  const aliases = [...new Set((Array.isArray(deployment.alias) ? deployment.alias : [])
    .filter(v => typeof v === 'string').map(v => v.toLowerCase())
    .filter(v => validHost.test(v) && !generated.has(v)))];
  return aliases.sort((a,b) => Number(b === preferred) - Number(a === preferred));
}

function requestSignal(deadline, ms = 5000) {
  const left = Math.floor(deadline - Date.now());
  if (left <= 0) throw new Error(PUBLIC_WAIT);
  return AbortSignal.timeout(Math.max(1, Math.min(ms, left)));
}

function discard(res) {
  if (res.body) void res.body.cancel().catch(() => {});
}

// No bearer token, browser cookies, share link, or bypass header. Read only a prefix and
// require this build's marker, not a 200 from another deploy or Vercel's sign-in page.
// marker '' (адрес уже подтверждён Vercel API): достаточно, что страница открывается без входа.
export async function probeAlias(host, marker, deadline, fetcher) {
  let url = new URL('https://' + host + '/');
  const origin = url.origin;
  const signal = requestSignal(deadline, 3600);
  try {
    for (let hop = 0; hop <= 2; hop++) {
      const res = await fetcher(url.href, { method: 'GET', redirect: 'manual', credentials: 'omit', signal,
        headers: { accept: 'text/html', 'cache-control': 'no-cache' } });
      if ([401,403].includes(res.status) || res.headers.has('www-authenticate')) {
        discard(res);
        return 'protected';
      }
      if ([301,302,303,307,308].includes(res.status)) {
        const to = res.headers.get('location');
        discard(res);
        if (!to) return 'pending';
        const next = new URL(to, url);
        if (next.origin !== origin || next.username || next.password || next.search || next.hash) {
          return next.hostname === 'vercel.com' || next.hostname.endsWith('.vercel.com') ? 'protected' : 'pending';
        }
        // Static sites may canonicalize / to /index.html. Do not follow other endpoints.
        if (next.pathname !== '/index.html' || next.href === url.href) return 'pending';
        url = next;
        continue;
      }
      if (res.status !== 200 || !/^text\/html(?:\s*;|$)/i.test(res.headers.get('content-type') || '') || !res.body) {
        discard(res);
        return 'pending';
      }
      if (!marker) {
        discard(res);
        return 'verified';
      }
      const reader = res.body.getReader(), decoder = new TextDecoder();
      let prefix = '', bytes = 0;
      try {
        while (bytes < MAX_PREFIX_BYTES) {
          const { value, done } = await reader.read();
          if (done) break;
          const part = value.subarray(0, MAX_PREFIX_BYTES - bytes);
          bytes += part.byteLength;
          prefix += decoder.decode(part, { stream: true });
          if (prefix.includes(marker)) return 'verified';
        }
      } finally {
        void reader.cancel().catch(() => {});
      }
      return 'pending';
    }
  } catch {
    // Network failure is never proof a customer can open the link.
  }
  return 'pending';
}

export async function publishPublicDemo(token, slug, html, {
  fetcher = globalThis.fetch, preflight = assertDemoPublishable, timeoutMs = 41500, pollMs = 1400, unproved = false,
} = {}) {
  // проверка вида может ждать своей очереди: время на саму ссылку считаем после неё
  await preflight(html);
  const deadline = Date.now() + timeoutMs;
  const name = demoProject(slug);
  const marker = '<meta name="vitrina-deployment-check" content="' + randomUUID() + '">';
  const marked = html.replace(/<head(?:\s[^>]*)?>/i, m => m + marker);
  if (marked === html) throw new Error('В HTML демо нет заголовка страницы. Черновик сохранён, публикация не началась.');
  const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  let created;
  try {
    const res = await fetcher(DEPLOY_API + '?skipAutoDetectionConfirmation=1', {
      method: 'POST', headers, redirect: 'manual', signal: requestSignal(deadline, 9000),
      body: JSON.stringify({ name, target: 'production',
        files: [{ file: 'index.html', data: marked }, SITE_RULES], projectSettings: { framework: null } }),
    });
    created = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('Vercel: ' + (created?.error?.message || res.status));
  } catch (e) {
    if (e.message.startsWith('Vercel: ')) throw e;
    throw new Error('Не удалось подтвердить, что Vercel принял демо. Черновик сохранён; новая ссылка клиенту не выдана.');
  }
  if (typeof created?.id !== 'string' || !/^dpl_[A-Za-z0-9]+$/.test(created.id)) throw new Error(PUBLIC_WAIT);
  const statusUrl = new URL(DEPLOY_API + '/' + created.id);
  const team = [created.teamId, created.ownerId].find(v => typeof v === 'string' && /^team_[A-Za-z0-9]+$/.test(v));
  if (team) statusUrl.searchParams.set('teamId', team);
  let reason = PUBLIC_WAIT, named = null;
  while (Date.now() < deadline) {
    let deployment = null;
    try {
      const check = await fetcher(statusUrl.href, { method: 'GET', headers, redirect: 'manual', signal: requestSignal(deadline, 4500) });
      if (check.ok) deployment = await check.json();
      else {
        discard(check);
        if ([400,401,403,410].includes(check.status)) {
          reason = 'Не удалось прочитать статус демо в Vercel (HTTP ' + check.status + '). Черновик сохранён; новая ссылка клиенту не выдана.';
          break;
        }
      }
    } catch { /* Retry temporary API or network failures until the deadline. */ }
    if (deployment?.id === created.id) {
      if (deployment.readyState === 'ERROR' || deployment.readyState === 'CANCELED')
        throw new Error('Vercel не завершил сборку демо. Черновик сохранён; новая ссылка клиенту не выдана.');
      if (deployment.readyState === 'READY' && (deployment.aliasAssigned === true || deployment.aliasAssigned === undefined) && (deployment.target === 'production' || (deployment.target === undefined && created.target === 'production')) && (!deployment.readySubstate || deployment.readySubstate === 'PROMOTED')) {
        const hosts = assignedAliases(deployment, created, name + '.vercel.app').slice(0, 5);
        if (hosts.length) {
          if (hosts[0] === name + '.vercel.app') named = { url: 'https://' + hosts[0], id: created.id, project: deployment.projectId || created.projectId || name };
          const results = await Promise.all(hosts.map(host => probeAlias(host, marker, deadline, fetcher).catch(() => 'pending')));
          // <проект>-<ник>.vercel.app обычно просит войти в Vercel. Короткий адрес ещё не открылся: ждём его, другой не берём.
          const i = named && results[0] === 'pending' ? -1 : results.indexOf('verified');
          if (i !== -1) return { url: 'https://' + hosts[i], id: created.id, project: deployment.projectId || created.projectId || name };
          if (results.every(r => r === 'protected')) throw new Error(PUBLIC_PROTECTED);
          reason = results[0] === 'protected' ? PUBLIC_PROTECTED : PUBLIC_WAIT;
        }
      }
    }
    const left = deadline - Date.now();
    if (left <= 0) break;
    await pause(Math.min(pollMs, left));
  }
  // Vercel подтвердил короткий адрес, но с этого компьютера страница не открылась (например, провайдер режет vercel.app)
  if (unproved && named && reason !== PUBLIC_PROTECTED) return { ...named, verified: false };
  throw new Error(reason);
}

/** Публикация без проверки вёрстки: автоматические демо, сохранение в конструкторе, кнопки бота. verified: адрес открылся без входа. */
export async function publishToVercel(token, slug, html, options = {}) {
  const r = await publishPublicDemo(token, slug, html, { preflight: async () => {}, unproved: true, ...options });
  return { verified: true, ...r };
}
