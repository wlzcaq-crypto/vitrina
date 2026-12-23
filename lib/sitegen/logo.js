// Логотип и фирменный цвет на демо-сайте. Логотип ставим, только если на этом фоне он читается, иначе в шапке остаётся название.
import { esc } from './html.js';
import { contrast, isHex, mix, resolveTheme, CALM, moodOf } from './themes.js';

const SRC = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
/** Логотип из настроек сайта: только наша же очищенная картинка, без чужих адресов и кода */
export function cleanLogoConfig(l) {
  if (!l || typeof l !== 'object' || !SRC.test(String(l.src || '')) || l.src.length > 200000) return null;
  const w = Number(l.w), h = Number(l.h);
  if (!(w > 0 && h > 0)) return null;
  const colors = (Array.isArray(l.colors) ? l.colors : []).filter((x) => isHex(x?.hex)).slice(0, 6).map((x) => ({ hex: x.hex, share: Number(x.share) || 0 }));
  return { src: l.src, w, h, colors, mono: !!l.mono, from: String(l.from || '').slice(0, 120) };
}

/** Как показать логотип на фоне bg: 'img' как есть, 'ink' одноцветный цветом текста, '' не читается */
export function logoMode(logo, bg) {
  if (!logo) return '';
  if (logo.mono) return contrast(logo.colors[0]?.hex || '#000000', bg) >= 2.4 ? 'img' : 'ink';
  return logoScore(logo, bg) >= 2.65 ? 'img' : '';
}
/** Насколько логотип заметен на фоне: средняя контрастность его цветов. Пятая часть рисунка слилась с фоном (белая подпись на белом): 0 */
export function logoScore(logo, bg) {
  const all = logo.colors.reduce((a, x) => a + x.share, 0) || 1, ks = logo.colors.map((x) => [contrast(x.hex, bg), x.share / all]);
  if (ks.filter(([k]) => k < 1.3).reduce((a, [, n]) => a + n, 0) > 0.22) return 0;
  return ks.reduce((a, [k, n]) => a + Math.min(k, 4.5) * n, 0);
}

/** Шапка: логотип вместо названия. У эмблемы без надписи (почти квадратной) название остаётся рядом. */
export function brandHtml(c, bg, over = false) {
  // шапка поверх фото: цвет под ней неизвестен, туда годится только одноцветный логотип цветом текста
  const mode = over ? (c.logo?.mono ? 'ink' : '') : logoMode(c.logo, bg), name = esc(c.name);
  if (!mode) return `<a class="brand" href="#top">${name}</a>`;
  const { src, w, h } = c.logo, ratio = w / h, emblem = ratio < 1.7;
  // площадь примерно одна и та же у длинной надписи и у круглой эмблемы
  const H = Math.round(Math.min(56, Math.max(26, Math.sqrt(5000 / ratio), 0), 230 / ratio)), W = Math.round(H * ratio);
  const box = `width:${W}px;aspect-ratio:${w}/${h}`;
  const mark = mode === 'ink'
    ? `<span class="lg-i" role="img" aria-label="${name}" style="${box};-webkit-mask-image:url(${src});mask-image:url(${src})"></span>`
    : `<img class="lg-i" src="${src}" alt="${name}" width="${W}" height="${H}" style="${box}">`;
  return `<a class="brand lg" href="#top">${emblem ? mark.replace(`alt="${name}"`, 'alt=""').replace(` role="img" aria-label="${name}"`, ' aria-hidden="true"') + `<span>${name}</span>` : mark}</a>`;
}
export const LOGO_CSS = `.brand.lg{display:flex;align-items:center;gap:12px;overflow:visible;flex:none}
.brand.lg>span:not(.lg-i){overflow:hidden;text-overflow:ellipsis;min-width:0}
.lg-i{display:block;height:auto;max-width:min(230px,46vw)}
span.lg-i{background:currentColor;-webkit-mask-size:100% 100%;mask-size:100% 100%}`;

// ───────── фирменный цвет ─────────
const hsl = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, d };
};
/** Цвет логотипа. Чёрный, белый и серый фирменным цветом не считаем. */
export function brandColor(logo, theme = '') {
  const live = (x) => { const c = hsl(x); return c.d > 0.17 && c.l > 0.12 && c.l < 0.9; };
  const hit = (logo?.colors || []).filter((x) => x.share >= 0.08 && live(x.hex))[0];
  return hit?.hex || (isHex(theme) && live(theme) ? theme.toUpperCase() : '');
}
/** Оформление с фирменным цветом: кнопки этим цветом, а фон, который с ним спорит, заменяем светлым оттенком того же цвета. */
export function brandTheme(theme, bg, color) {
  if (!isHex(color)) return theme;
  const a = hsl(color), b = hsl(bg), gap = Math.abs(((a.h - b.h + 540) % 360) - 180);
  const clash = (b.d > 0.09 && gap > 28) || contrast(color, bg) < 2.6;
  if (!clash) return { ...theme, accent: color.toUpperCase() };
  return { ...theme, accent: color.toUpperCase(), bg: mix('#FFFFFF', color, contrast(color, '#FFFFFF') < 2.6 ? 0.1 : 0.13), ink: mix('#161412', color, 0.2) };
}
/** Ставит логотип и цвет в настройки сайта. Логотип для тёмного фона на светлом не виден: тогда берём тёмную палитру той же ниши. */
export function applyBrand(cfg, { logo = null, color = '' } = {}, { paint = true } = {}) {
  const c = { ...cfg, theme: { ...cfg.theme } };
  const l = cleanLogoConfig(logo), bgOf = (t) => resolveTheme(t, c.kind).pal.bg;
  if (l) {
    c.logo = l;
    if (!logoMode(l, bgOf(c.theme)) && moodOf(c.theme) === 'calm') {
      const tpl = resolveTheme(c.theme, c.kind).tpl.id;
      const fit = (CALM[tpl]?.pals || []).find((id) => logoMode(l, bgOf({ ...c.theme, palette: id, bg: '' })));
      if (fit) Object.assign(c.theme, { palette: fit, bg: '' });
    }
  }
  if (paint && color) {
    const t = brandTheme(c.theme, bgOf(c.theme), color);
    // цвет не должен спрятать логотип, который до этого читался
    if (!l || logoMode(l, bgOf(t)) || !logoMode(l, bgOf(c.theme))) c.theme = t;
  }
  // логотип виден плохо: подбираем тёмный или светлый фон под него, если с ним заметно лучше
  if (paint && l && logoMode(l, bgOf(c.theme)) !== 'ink') {
    const now = logoMode(l, bgOf(c.theme)) ? logoScore(l, bgOf(c.theme)) : 0, tint = isHex(color) ? color : '#8A8378';
    const [bg, ink] = [[mix('#FFFFFF', tint, 0.07), mix('#161412', tint, 0.2)], [mix('#141414', tint, 0.1), '#F4F1EA']].sort((a, b) => logoScore(l, b[0]) - logoScore(l, a[0]))[0];
    if (now < 3.2 && logoMode(l, bg) && logoScore(l, bg) > now + 0.5) c.theme = { ...c.theme, bg, ink };
  }
  return c;
}
