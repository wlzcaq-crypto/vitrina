// Для проверок (node --import): всё, что шло бы в Vercel и на адреса демо, уходит на тестовый сервер FAKE_NET.
const real = globalThis.fetch;
globalThis.fetch = (input, opt) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  if (url.hostname === 'api.vercel.com') return real(process.env.FAKE_NET + '/vercel' + url.pathname + url.search, opt);
  if (url.hostname.endsWith('.vercel.app')) return real(process.env.FAKE_NET + '/site/' + url.hostname, opt);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return Promise.reject(new Error('в проверке нет интернета: ' + url.hostname));
  return real(input, opt);
};
