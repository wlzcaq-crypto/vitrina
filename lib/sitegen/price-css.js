// Стили прайсов, которые нужны сразу нескольким нишам. Разметка в LOOK_SERVICES (looks.js, home-looks.js).
// Правила для телефона здесь же: ниша подключает прайс одной строкой.

// смета с галочками
export const ORDER_CSS = `.ord{columns:2;column-gap:var(--gap)}
.ord-g{break-inside:avoid;margin-bottom:44px}
.ord .svc-cat{font-size:calc(clamp(22px,2vw,30px)*var(--fs));line-height:1.1;padding-bottom:12px;border-bottom:3px solid var(--ink)}
.ord-i{display:flex;gap:14px;align-items:baseline;width:100%;padding:13px 0;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ord-i .svc-l{flex:1}
.ord-i .price{font-weight:600;white-space:normal;max-width:43%;text-align:right}
.bf-order .q b,.bf-order .q [data-q="1"]{display:none}
.ord-c{flex:none;align-self:center;width:28px;height:28px;border:2px solid var(--ink);display:grid;place-items:center;color:transparent}
.ord-c svg{width:20px;height:20px;stroke-width:2.6}
.ord-i:hover .ord-c{background:var(--surface)}
.ord-i.picked .ord-c{background:var(--accent);color:var(--on)}
.ord-i.picked .svc-n{font-weight:700}
@media(max-width:900px){.ord{columns:1}}`;

// разделы раскрываются
export const ACC_CSS = `.svc-acc details{border-top:1px solid var(--line)}
.svc-acc details:last-child{border-bottom:1px solid var(--line)}
.svc-acc summary{display:flex;align-items:baseline;gap:14px;padding:22px 0;cursor:pointer;list-style:none}
.svc-acc summary::-webkit-details-marker{display:none}
.acc-t{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(30px,3.6vw,56px)*var(--fs));line-height:1}
.acc-n{color:var(--muted)}
.acc-i{margin-left:auto;align-self:center;width:22px;height:22px;position:relative;flex:none;border:0}
.acc-i::before,.acc-i::after{content:"";position:absolute;left:0;right:0;top:10px;height:1.5px;background:currentColor;transition:transform .25s}
.acc-i::after{transform:rotate(90deg)}
details[open] .acc-i::after{transform:none}
.svc-acc ul{padding:0 0 28px}
.svc-acc .svc-row{padding:13px 0}
.svc-acc li:last-child{border-bottom:0}`;

// крупные строки во всю ширину
export const ROWS_CSS = `.rws{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,5vw,72px) var(--gap)}
.rw:first-child,.rw:last-child:nth-child(even){grid-column:1/-1}
.rw .svc-cat{font-family:var(--fb);font-weight:500;font-size:19px;letter-spacing:0;color:var(--muted);margin-bottom:10px;text-transform:none}
.rw .svc-row{padding:clamp(12px,1.3vw,18px) 0;border:0;border-top:2px solid var(--ink);align-items:baseline;justify-content:space-between}
.rw .svc-n,.rw .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(clamp(26px,3.3vw,52px)*var(--fs));line-height:1.08;letter-spacing:var(--dls)}
.rw .svc-row:hover,.rw .svc-row:focus-visible{background:var(--ink);color:var(--bg);padding-inline:16px;margin-inline:-16px}
.rw .svc-row:hover .svc-n{text-decoration:none}
.rw .svc-row:hover .svc-d{color:inherit}
.rw+.rw .svc-n,.rw+.rw .price{font-size:calc(clamp(20px,1.9vw,30px)*var(--fs))}
@media(max-width:760px){.rws .svc-n,.rws .rw .price{font-size:calc(23px*var(--fs))}.rws{grid-template-columns:minmax(0,1fr)}}`;

// две колонки разделов
export const BOARD_CSS = `.sec-services .svc-board{columns:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,5vw,72px) var(--gap)}
.svc-board.one{grid-template-columns:minmax(0,1fr)!important}
.sec-services .svc-grp{margin:0}
.svc-cat{font-size:calc(clamp(24px,2.3vw,34px)*var(--fs));line-height:1.15;margin-bottom:14px}
.svc-row{padding:14px 0;border-top:1px solid var(--line);border-bottom:0}
.svc-grp .svc-row .price{font-family:var(--fd);font-weight:var(--dw);font-size:calc(19px*var(--fs))}
@media(max-width:760px){.sec-services .svc-board{grid-template-columns:minmax(0,1fr)}}`;

// плитки со снимками, остальное строками
export const CATALOG_CSS = `.ca{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,9fr);gap:16px var(--gap);padding:clamp(24px,3vw,44px) 0;border-top:1px solid var(--ink)}
.ca .svc-cat{font-size:calc(clamp(26px,2.6vw,40px)*var(--fs));line-height:1.1}
.ca:not(:has(.svc-cat)){grid-template-columns:minmax(0,1fr)}
.ca-p{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px clamp(10px,1.4vw,20px)}
.ca-p+ul{margin-top:28px}
.ca-p li{border:0}
.ca-p button{display:grid;gap:4px;width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ca-p .ph{display:block;aspect-ratio:1;border-radius:0;margin-bottom:8px}
.ca-p button:hover .svc-n{text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px}
@media(min-width:761px){.ca-p:has(li:nth-child(4):last-child){grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:760px){.ca{grid-template-columns:minmax(0,1fr)}.ca-p{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
