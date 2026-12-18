// Один номер версии на всю программу: главный — "version" в package.json.
// syncVersion() переписывает его в desktop/package.json, desktop/src-tauri/tauri.conf.json и Cargo.toml.
// node build/version.mjs 0.4.0  — поставить новую версию везде (перед выпуском релиза).
import fs from 'node:fs';
import path from 'node:path';

export function syncVersion(root, next) {
  const pkgFile = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  if (next) {
    if (!/^\d+\.\d+\.\d+$/.test(next)) throw new Error(`Версия должна быть вида 1.2.3, а не ${next}`);
    pkg.version = next;
    fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
  }
  const v = pkg.version;
  const edit = (rel, fn) => {
    const f = path.join(root, rel);
    if (!fs.existsSync(f)) return;
    const was = fs.readFileSync(f, 'utf8');
    const now = fn(was);
    if (now !== was) fs.writeFileSync(f, now);
  };
  edit('desktop/package.json', (s) => s.replace(/("version"\s*:\s*")[^"]+(")/, `$1${v}$2`));
  edit('desktop/src-tauri/tauri.conf.json', (s) => s.replace(/("version"\s*:\s*")[^"]+(")/, `$1${v}$2`));
  edit('desktop/src-tauri/Cargo.toml', (s) => s.replace(/(\[package\][^[]*?\nversion\s*=\s*")[^"]+(")/, `$1${v}$2`));
  edit('desktop/src-tauri/Cargo.lock', (s) => s.replace(/(\nname = "vitrina"\nversion = ")[^"]+(")/, `$1${v}$2`));
  return v;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('version.mjs')) {
  const root = path.resolve(import.meta.dirname, '..');
  console.log(syncVersion(root, process.argv[2]));
}
