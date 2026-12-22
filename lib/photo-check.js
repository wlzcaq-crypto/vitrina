// Открываются ли фото с карт. Нужен тексту к демо: если фото пропали, честно пишем об этом клиенту.
// Нерабочим считаем только явный отказ: 404/410 или вместо картинки пришла страница. Нет сети или таймаут ничего не доказывают.
const HOURS = 3600e3;

async function photoState(url, fetcher, timeout) {
  try {
    const res = await fetcher(url, { redirect: 'follow', referrerPolicy: 'no-referrer', headers: { accept: 'image/*' }, signal: AbortSignal.timeout(timeout) });
    const type = res.headers?.get?.('content-type') || '';
    try { await res.body?.cancel?.(); } catch {}
    if (res.status === 404 || res.status === 410) return 'bad';
    if (!res.ok) return 'unknown';
    return /^text\/html/i.test(type) ? 'bad' : 'ok';
  } catch {
    return 'unknown';
  }
}

/** Что записать в карточку: { photosBad, photosCheckedAt } или null, если проверять нечего или рано. */
export async function checkPhotos(lead, { fetcher = globalThis.fetch, now = Date.now(), timeout = 5000 } = {}) {
  const urls = [...new Set([...(lead.photos || []), ...(lead.demo?.config?.photos || [])])].filter((u) => /^https?:\/\//i.test(String(u || ''))).slice(0, 24);
  if (!urls.length) return null;
  const key = `${urls.length}|${urls[0]}|${urls[urls.length - 1]}`;
  if (lead.photosCheckedKey === key && now - (lead.photosCheckedAt || 0) < 12 * HOURS) return null;
  const states = await Promise.all(urls.map((u) => photoState(u, fetcher, timeout)));
  if (states.every((x) => x === 'unknown')) return null;
  const was = new Set(lead.photosBad || []);
  // не дождались ответа: оставляем то, что знали раньше
  const photosBad = urls.filter((u, i) => states[i] === 'bad' || (states[i] === 'unknown' && was.has(u)));
  return { photosBad, photosCheckedAt: now, photosCheckedKey: key };
}
