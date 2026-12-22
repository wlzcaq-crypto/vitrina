// QR-код картинкой SVG: чёткий при любой печати. Генератор: lib/vendor/qrcode.mjs (qrcode-generator, MIT).
import qrcode from './vendor/qrcode.mjs';

/** Сетка кода: true там, где чёрный квадратик. ec: запас на помятую бумагу (M держит около 15% повреждений) */
export function qrMatrix(text, ec = 'M') {
  const q = qrcode(0, ec);
  q.addData(String(text));
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
}

/** quiet: белое поле вокруг, без него камера код не находит (по стандарту 4 клетки) */
export function qrSvg(text, { ec = 'M', quiet = 4 } = {}) {
  const m = qrMatrix(text, ec), n = m.length + quiet * 2;
  let d = '';
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR-код"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
