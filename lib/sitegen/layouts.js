// Раскладки трёх блоков, которые раньше у всех ниш выглядели одинаково: шаги, доводы и рейтинг.
// Разметка общая (calm.js, render.js), ниша выбирает вид строкой в SHAPES. Тонких линеек здесь нет:
// они остались только в прайсах, где помогают глазу дойти от названия до цены.
//   шаги:    row — в ряд с крупной цифрой, stair — лесенкой вниз, path — вдоль дорожки, list — заголовок слева, шаги строками
//   доводы:  big — один крупно и список, cols — крупный и колонки по нижнему краю, panel — на своей плашке
//   рейтинг: big — цифра на полстраницы, line — одной строкой, block — на плашке цвета ниши
const SHAPES = {
  barber: ['row', 'cols', 'block'],
  nails: ['list', 'big', 'line'],
  beauty: ['list', 'cols', 'big'],
  cafe: ['row', 'cols', 'line'],
  bakery: ['path', 'panel', 'line'],
  fitness: ['stair', 'big', 'block'],
  yoga: ['path', 'big', 'line'],
  auto: ['row', 'panel', 'big'],
  ceiling: ['stair', 'cols', 'line'],
  furniture: ['list', 'panel', 'big'],
  repair: ['stair', 'big', 'line'],
  windows: ['row', 'panel', 'big'],
  master: ['list', 'cols', 'block'],
  clean: ['path', 'big', 'block'],
  floor: ['stair', 'panel', 'line'],
  garden: ['path', 'cols', 'big'],
  flowers: ['row', 'panel', 'line'],
  pets: ['path', 'cols', 'block'],
  photo: ['list', 'big', 'line'],
  sauna: ['stair', 'panel', 'big'],
  dental: ['row', 'big', 'line'],
  vet: ['path', 'panel', 'block'],
  gaming: ['stair', 'cols', 'block'],
  cowork: ['list', 'big', 'line'],
  hotel: ['path', 'cols', 'line'],
  law: ['stair', 'big', 'line'],
  realty: ['list', 'panel', 'big'],
  edu: ['row', 'cols', 'big'],
  expert: ['list', 'cols', 'line'],
  kidsclub: ['path', 'panel', 'big'],
  shop: ['row', 'panel', 'block'],
  generic: ['list', 'big', 'block'],
  relief: ['row', 'panel', 'line'],
  showroom: ['list', 'cols', 'big'],
};
export const shapeOf = (id) => {
  const [steps, features, rating] = SHAPES[id] || SHAPES.generic;
  return { steps, features, rating };
};

// Дорожка между шагами: точки волной от первого шага до последнего
export const pathLine = (n) => (n < 2 ? '' : `<svg class="st-line" style="--n:${n}" viewBox="0 0 ${(n - 1) * 100} 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22${Array.from({ length: n - 1 }, (_, i) => { const x = i * 100, [y0, y1] = i % 2 ? [78, 22] : [22, 78]; return `C${x + 50} ${y0} ${x + 50} ${y1} ${x + 100} ${y1}`; }).join('')}"/></svg>`);

export const LAYOUT_CSS = `
/* шаги */
.sec-steps .wrap{position:relative}
.steps{gap:clamp(28px,3.4vw,56px) var(--gap)}
.steps li{border:0;padding:0}
.steps li::before{font-size:calc(clamp(56px,6vw,96px)*var(--fs));line-height:.9;letter-spacing:-.03em;color:var(--at);margin-bottom:clamp(14px,1.6vw,24px)}
.steps h3{font-size:calc(clamp(22px,1.9vw,28px)*var(--fs));line-height:1.15}
.steps p{max-width:26em;font-size:17px}
.st-line{display:none}
@media(min-width:901px){
  .st-stair li{padding-top:calc(var(--i)*clamp(24px,3vw,48px))}
  .st-path{position:relative;gap:0 clamp(24px,3vw,48px)}
  .st-path li{padding-top:clamp(20px,2vw,32px)}
  .st-path li:nth-child(even){padding-top:clamp(76px,7vw,112px)}
  .st-path li::before{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--accent);color:var(--on);font-size:calc(30px*var(--fs));letter-spacing:0;line-height:1}
  .st-has-line{position:relative}
  .st-has-line .st-line{display:block;position:absolute;left:32px;top:clamp(20px,2vw,32px);width:calc((100% + clamp(24px,3vw,48px))*(var(--n) - 1)/var(--n));height:clamp(120px,8.4vw,144px);pointer-events:none}
  .st-has-line .st-line path{fill:none;stroke:var(--at);stroke-width:3;stroke-linecap:round;stroke-dasharray:1 12;vector-effect:non-scaling-stroke;opacity:.6}
  .st-has-line .steps{z-index:1}
  .is-list .wrap{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap);align-items:start}
  .is-list .sec-head{margin:0;position:sticky;top:110px}
  .st-list{grid-template-columns:minmax(0,1fr);gap:clamp(32px,3.4vw,52px)}
  .st-list li{display:grid;grid-template-columns:clamp(72px,8vw,128px) minmax(0,1fr);align-items:baseline}
  .st-list li::before{grid-row:span 2;margin:0}
  .st-list h3{font-size:calc(clamp(26px,2.6vw,40px)*var(--fs));line-height:1.1}
}
@media(max-width:900px){
  .steps{grid-template-columns:minmax(0,1fr);gap:28px}
  .steps li{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:baseline}
  .steps li::before{grid-row:span 2;margin:0;font-size:calc(48px*var(--fs))}
}

/* доводы */
.fe-list{display:grid;gap:clamp(28px,3vw,44px);align-content:end}
.fe-list li{border:0;padding:0}
.fe-list p{max-width:30em}
.fv-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;align-items:end}
.fv-cols .fe-list{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:36px var(--gap);align-items:start}
.fv-cols .fe-list li{grid-template-columns:minmax(0,1fr);align-content:start}
.fv-panel{background:var(--surface);border-radius:var(--r);padding:clamp(26px,4vw,72px)}
.fv-panel .fe-list li{grid-template-columns:minmax(0,1fr);gap:8px}
@media(max-width:900px){.fv-cols{grid-template-columns:minmax(0,1fr)!important}.fv-cols .fe-list li,.fe-list li{gap:6px}}

/* рейтинг */
.ra-line{align-items:center;gap:clamp(20px,3vw,52px)}
.ra-line .ra-n{font-size:calc(clamp(84px,9vw,148px)*var(--fs));line-height:.9}
.ra-line .ra-b{margin:8px 0 4px}
.ra-block{background:var(--accent);color:var(--on);border-radius:var(--r);padding:clamp(28px,4.4vw,76px)}
.ra-block :is(.stars,.ra-b),.ra-block .ra-t>p{color:inherit}
.ra-block .ra-n{font-size:calc(clamp(110px,15vw,240px)*var(--fs))}
@media(max-width:760px){.ra-line{grid-template-columns:auto minmax(0,1fr);align-items:start}.ra-line .ra-t>p:not(.ra-b){font-size:16px}}
`;
