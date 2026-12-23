// Проверка логотипов на настоящих сайтах из базы. База только читается, ничего никому не отправляется.
//   node scripts/check-logos.mjs <папка data> <куда сложить результат> [сколько]
// Результат: sheet-*.jpg (слева шапка настоящего сайта, справа шапка демо с логотипом) и results.json.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [src, out, max = '60'] = process.argv.slice(2);
if (!src || !out) throw new Error('Нужны папка с базой и папка для результата');
fs.mkdirSync(out, { recursive: true });
// свой профиль браузера и своя пустая папка данных: открытая Витрина и её база не участвуют
process.env.VITRINA_DATA_DIR = path.join(out, 'tmp-data');
process.env.VITRINA_BROWSER_PROFILE = path.join(out, 'tmp-profile');
const { siteBrand } = await import('../lib/logo.js');
const { confirmedSite, isFreePage } = await import('../lib/findsite.js');
const { applyBrand, logoMode } = await import('../lib/sitegen/logo.js');
const { buildConfig } = await import('../lib/sitegen/content.js');
const { renderSite } = await import('../lib/sitegen/render.js');
const { resolveTheme } = await import('../lib/sitegen/themes.js');
const { withPage } = await import('../lib/printer.js');
const { esc } = await import('../lib/sitegen/html.js');

const leads = Object.values(JSON.parse(fs.readFileSync(path.join(src, 'db.json'), 'utf8')).leads || {});
const hosts = new Set(), list = [];
for (const l of leads) {
  const site = confirmedSite(l);
  if (!site) continue;
  const host = new URL(/^https?:/i.test(site) ? site : 'https://' + site).hostname.replace(/^www\./, '');
  if (isFreePage(host) || hosts.has(host)) continue;
  hosts.add(host);
  list.push([l, /^https?:/i.test(site) ? site : 'https://' + site, host]);
}
console.log(`в базе ${leads.length}, своих сайтов ${list.length}`);
const rows = [];
for (const [l, site, host] of list.slice(0, Number(max))) {
  let head = '';
  const r = await siteBrand(site, l.name, { timeout: 15000, onHeader: (x) => (head = x) }).catch((e) => ({ logo: null, why: e.message, tried: [], photos: [] }));
  const row = { name: l.name, host, why: r.why, color: r.color, tried: r.tried, photos: r.photos?.length || 0 };
  let demo = '';
  if (r.logo) {
    const cfg = applyBrand(buildConfig(l, {}), r);
    row.mode = logoMode(cfg.logo, resolveTheme(cfg.theme, cfg.kind).pal.bg) || 'имя текстом';
    Object.assign(row, { w: r.logo.w, h: r.logo.h, colors: r.logo.colors, mono: r.logo.mono });
    const f = path.join(out, 'tmp.html');
    fs.writeFileSync(f, renderSite(cfg));
    demo = await withPage(async (p) => {
      await p.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
      await p.navigate(pathToFileURL(f).href + '?still&clean', { timeout: 15000 });
      await new Promise((s) => setTimeout(s, 900));
      return 'data:image/jpeg;base64,' + (await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: 1366, height: 300, scale: 0.6 } })).data;
    }).catch(() => '');
  }
  rows.push({ row, head, demo });
  console.log(`${rows.length}. ${host}: ${r.logo ? 'логотип, ' + row.mode : 'нет, ' + r.why}`);
}
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(rows.map((x) => x.row), null, 1));
for (let i = 0; i * 10 < rows.length; i++) {
  const html = `<meta charset="utf-8"><style>body{margin:12px;font:15px/1.3 system-ui;width:1680px}div{display:grid;grid-template-columns:820px 820px;gap:4px 16px;margin-bottom:14px}p{margin:0;grid-column:1/3}img{width:820px;height:180px;object-fit:cover;object-position:0 0;border:1px solid #999}</style>` +
    rows.slice(i * 10, i * 10 + 10).map(({ row, head, demo }, k) => `<div><p><b>${i * 10 + k + 1}. ${esc(row.name)}</b> ${esc(row.host)} ${esc(row.why || row.mode)}</p>${head ? `<img src="${head}">` : '<span>сайт не открылся</span>'}${demo ? `<img src="${demo}">` : '<span>логотип не взят</span>'}</div>`).join('');
  const f = path.join(out, 'tmp.html');
  fs.writeFileSync(f, html);
  await withPage(async (p) => {
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1704, height: 2200, deviceScaleFactor: 1, mobile: false });
    await p.navigate(pathToFileURL(f).href, { timeout: 15000 });
    await new Promise((s) => setTimeout(s, 500));
    fs.writeFileSync(path.join(out, `sheet-${i + 1}.jpg`), Buffer.from((await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64'));
  });
}
fs.rmSync(path.join(out, 'tmp.html'), { force: true });
console.log('готово:', out);
process.exit(0);
