// Подмена Vercel для проверок (node --import): запросы к api.vercel.com не уходят в сеть, а пишутся в файл FAKE_VERCEL_LOG.
import fs from 'node:fs';
const real = globalThis.fetch;
globalThis.fetch = async (input, opt = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  if (url.hostname !== 'api.vercel.com') return real(input, opt);
  fs.appendFileSync(process.env.FAKE_VERCEL_LOG, `${opt.method || 'GET'} ${url.pathname}\n`);
  return Response.json({});
};
