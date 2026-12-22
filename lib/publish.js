// Проекты демо на Vercel: имя, снятие, проверка токена. Публикация: lib/publish-public.js.
// Имя проекта на Vercel для демо: vitrina-<slug>. vitrina-hub (сборщик заявок) демо никогда не бывает.
export function demoProject(slug) {
  return ('vitrina-' + slug).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').slice(0, 52);
}

// Снять опубликованное демо: удаляем проект целиком, вместе со всеми его деплоями и ссылкой.
// Проект уже удалён руками (404) считаем успехом. Удаляем только проекты демо: vitrina-<slug>-<id>.
export async function unpublishFromVercel(token, slug, project = '') {
  const name = demoProject(slug);
  if (!slug || name === 'vitrina-hub' || !/^vitrina-.+-\w+$/.test(name)) throw new Error('Это не проект демо');
  const del = async (idOrName) => {
    const res = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(idOrName)}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (res.ok || res.status === 404) return res.status !== 404;
    const data = await res.json().catch(() => ({}));
    throw new Error(`Vercel: ${data?.error?.message || res.status}`);
  };
  // сначала по сохранённому id проекта (точно наш), потом по имени
  if (project && project.startsWith('prj_') && (await del(project))) return true;
  return del(name);
}

export async function pingVercel(token) {
  const res = await fetch('https://api.vercel.com/v2/user', { headers: { authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Vercel: ${data?.error?.message || res.status}`);
  return { ok: true, user: data.user?.username || data.user?.name || '' };
}

const RU = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export function slugify(name, id) {
  const base = String(name || 'site')
    .toLowerCase()
    .split('')
    .map((c) => RU[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  return `${base || 'site'}-${id}`;
}
