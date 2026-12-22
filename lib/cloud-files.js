// Какие файлы программы нужны боту на Vercel: lib/cloud/edge.js, картинки к экранам и всё, что они подключают.
// Список считается по самим import, поэтому новый модуль попадёт в сборщик сам. Им же пользуется сборка exe:
// внутри exe исходников нет, и эти файлы кладутся в него отдельно.
import path from 'node:path';

const ENTRY = ['lib/cloud/edge.js', 'lib/cloud/pic.js'];
const SPEC = /((?:^|\n)\s*(?:import|export)\b[^'";]*?from\s*|(?:^|\n)\s*import\s+|\bimport\(\s*)(['"])(\.[^'"]+)\.js\2/g;
export const FONTS = ['cyrillic', 'latin', 'latin-ext'].flatMap((r) => [400, 500, 700].map((w) => `public/vendor/fonts/golos-text-${r}-${w}-normal.woff2`));

/** Файлы по цепочке import: Map(путь → текст). read(путь) возвращает содержимое. */
export function sources(read) {
  const out = new Map(), todo = [...ENTRY];
  while (todo.length) {
    const f = todo.pop();
    if (out.has(f)) continue;
    const text = String(read(f));
    out.set(f, text);
    for (const m of text.matchAll(SPEC)) todo.push(path.posix.join(path.posix.dirname(f), m[3] + '.js'));
  }
  return out;
}

/** Файлы для сборщика: те же модули, но .mjs, потому что остальной сборщик написан в старом формате. */
export function cloudFiles(read) {
  return [
    ...[...sources(read)].map(([f, text]) => ({ file: 'cloud/' + f.replace(/\.js$/, '.mjs'), data: text.replace(SPEC, '$1$2$3.mjs$2') })),
    ...FONTS.map((f) => ({ file: 'cloud/' + f, data: Buffer.from(read(f)).toString('base64'), encoding: 'base64' })),
  ];
}
