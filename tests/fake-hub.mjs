// Сборщик целиком на имитации Redis и Telegram: настоящие файлы из hubFiles(), сети нет.
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { hubFiles } from '../lib/hubsrc.js';

const req = createRequire(import.meta.url);
export const SECRET = 'fixture-secret';

export function fakeHub() {
  const db = new Map(), sent = [], gh = { releases: null, asked: 0, token: '', link: 'https://release-assets.githubusercontent.com/file?sig=1' };
  const H = (k) => (db.has(k) || db.set(k, new Map()), db.get(k));
  const run = ([c, k, ...a]) => {
    if (c === 'GET') return db.get(k) ?? null;
    if (c === 'SET') { if (a.includes('NX') && db.has(k)) return null; db.set(k, a[0]); return 'OK'; }
    if (c === 'DEL') return [k, ...a].filter((x) => db.delete(x)).length;
    if (c === 'INCR') { db.set(k, (Number(db.get(k)) || 0) + 1); return db.get(k); }
    if (c === 'EXPIRE') return 1;
    if (c === 'HSET') { for (let i = 0; i < a.length; i += 2) H(k).set(String(a[i]), String(a[i + 1])); return 1; }
    if (c === 'HGET') return H(k).get(String(a[0])) ?? null;
    if (c === 'HDEL') return a.filter((x) => H(k).delete(String(x))).length;
    if (c === 'HEXISTS') return H(k).has(String(a[0])) ? 1 : 0;
    if (c === 'HLEN') return H(k).size;
    if (c === 'HKEYS') return [...H(k).keys()];
    if (c === 'HGETALL') return [...H(k)].flat();
    if (c === 'LRANGE') return [];
    if (c === 'LPUSH' || c === 'LTRIM') return 1;
    if (c === 'LLEN') return 0;
    throw Error('нет в имитации: ' + c);
  };
  const env = { HUB_SECRET: SECRET, TG_API: 'http://tg', KV_REST_API_URL: 'http://redis', KV_REST_API_TOKEN: 'x' };
  const files = Object.fromEntries(hubFiles().map((f) => [f.file, f.data])), cache = {};
  const fetch = async (url, o) => {
    if (url.startsWith('https://api.github.com/')) {
      gh.asked++;
      if (gh.token && o.headers.authorization !== 'Bearer ' + gh.token) return { ok: false, status: 404, headers: new Headers() };
      if (url.endsWith('/releases/latest')) return { ok: !!gh.releases, status: gh.releases ? 200 : 404, json: async () => gh.releases[0] };
      if (/\/assets\/\d+$/.test(url)) return { status: 302, headers: new Headers({ location: gh.link }) };
    }
    if (url.startsWith('https://api.github.com/')) { return { ok: !!gh.releases, json: async () => gh.releases }; }
    const b = JSON.parse(o.body);
    if (url.startsWith('http://redis')) return { ok: true, json: async () => b.map((c) => ({ result: run(c) })) };
    sent.push({ m: url.split('/').pop(), ...b });
    return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  };
  const load = (file) => {
    if (cache[file]) return cache[file].exports;
    const module = (cache[file] = { exports: {} });
    vm.runInNewContext(files[file], { module, require: (n) => (n.startsWith('.') ? load(n.startsWith('../lib') ? n.slice(3) : file.split('/')[0] + '/' + n.slice(2)) : req(n)), process: { env }, Buffer, console, fetch, URL, AbortSignal });
    return module.exports;
  };
  const call = async (name, body, { ip = '1.1.1.1', key, headers = {}, method = 'POST', query = '' } = {}) => {
    const res = { setHeader(k, v) { (this.h ||= {})[k] = v; }, end(s) { this.data = !s ? {} : s[0] === '<' ? { html: s } : JSON.parse(s); } };
    await load(`api/${name}.js`)({ method, url: '/api/' + name + query, body, headers: { 'x-real-ip': ip, ...(key ? { 'x-hub-key': key } : {}), ...headers } }, res);
    return { code: res.statusCode, ...(res.h?.location ? { location: res.h.location } : {}), ...res.data };
  };
  return { db, H, sent, gh, call, setEnv: (x) => Object.assign(env, x) };
}
