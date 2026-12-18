// Стили панели расширения. Две темы под карты (Яндекс и 2ГИС) и тёмный вариант каждой,
// плюс темы мессенджеров. Шрифт берётся со страницы, поэтому панель выглядит как часть сайта.
(() => {
  if (globalThis.V_CSS) return;
  globalThis.V_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.p, .pill, .tab {
  --bg: #fff; --fg: #21201f; --mut: #7a7a7a; --line: rgba(0,0,0,.08); --soft: #f2f2f2; --soft2: #e9e9e9;
  --pri: #196dff; --pri-h: #0f5ee8; --pri-fg: #fff; --ok: #1fa152; --warn: #e88a00; --bad: #e5482a; --amber: #e8a33d;
  --rad: 16px; --rad-s: 12px; --shadow: 0 6px 24px rgba(0,0,0,.14), 0 1px 4px rgba(0,0,0,.08);
}
.p {
  position: fixed; top: 0; left: 0; width: 340px; max-height: calc(100vh - 24px);
  display: flex; flex-direction: column;
  background: var(--bg); color: var(--fg); border-radius: var(--rad); box-shadow: var(--shadow);
  font: 14px/1.35 var(--font, "YS Text", "SB Sans Text", -apple-system, "Segoe UI", Roboto, Arial, sans-serif);
  -webkit-font-smoothing: antialiased; overflow: hidden; will-change: transform;
  opacity: 0; pointer-events: none; transition: opacity .16s ease, box-shadow .2s;
}
.p.on { opacity: 1; pointer-events: auto; }
.p.dragging { box-shadow: 0 14px 40px rgba(0,0,0,.24); transition: none; }
.gis { --pri: #1baa2d; --pri-h: #16951f; --rad: 12px; --rad-s: 8px; --fg: #262626; --mut: #8a8a8a; --soft: #f1f1f1; --soft2: #e6e6e6; }
.wa { --pri: #00a884; --pri-h: #008f6f; --rad: 12px; --rad-s: 8px; --fg: #111b21; --mut: #667781; --soft: #f0f2f5; --soft2: #e4e7eb; }
.tg { --pri: #3390ec; --pri-h: #2a7fd4; --rad: 14px; --rad-s: 10px; --fg: #000; --mut: #707579; --soft: #f4f4f5; --soft2: #e8e8ea; }
.vk { --pri: #0077ff; --pri-h: #0069e0; --rad: 12px; --rad-s: 8px; --fg: #000; --mut: #818c99; --soft: #f0f2f5; --soft2: #e3e6ea; }
.max { --pri: #7a5af8; --pri-h: #6a48ee; }
.dark { --bg: #242424; --fg: #f2f2f2; --mut: #a0a0a0; --line: rgba(255,255,255,.09); --soft: #333; --soft2: #3d3d3d; --shadow: 0 6px 24px rgba(0,0,0,.5), 0 1px 4px rgba(0,0,0,.4); }
.dark.wa { --bg: #202c33; --soft: #2a3942; --soft2: #33434d; --fg: #e9edef; --mut: #8696a0; }
.dark.tg { --bg: #212121; --soft: #2c2c2c; --soft2: #363636; --fg: #fff; --mut: #aaa; --pri: #8774e1; --pri-h: #7a66d8; }
.dark.vk { --bg: #19191a; --soft: #29292b; --soft2: #333335; --fg: #e1e3e6; --mut: #8b8e93; --pri: #4986cc; }

/* шапка: за неё панель можно перетащить, двойной щелчок возвращает на место */
.hd { display: flex; align-items: center; gap: 8px; padding: 10px 8px 10px 12px; cursor: grab; user-select: none; flex: none; }
.p.dragging .hd { cursor: grabbing; }
.hd .ttl { font-weight: 600; font-size: 13px; color: var(--mut); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hd .ttl b { color: var(--fg); font-weight: 600; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); flex: none; }
.dot.off { background: var(--bad); }
.ib { all: unset; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: var(--mut); cursor: pointer; flex: none; }
.ib:hover { background: var(--soft); color: var(--fg); }
.ib:focus-visible, .btn:focus-visible, .chip:focus-visible { outline: 2px solid var(--pri); outline-offset: 1px; }

.bd { padding: 0 14px 14px; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.name { font-size: 18px; font-weight: 600; line-height: 1.2; margin: 2px 0 4px; word-break: break-word; }
.sub { color: var(--mut); font-size: 13px; margin-bottom: 10px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.chip { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 999px; background: var(--soft); font-size: 12.5px; font-weight: 500; white-space: nowrap; }
.chip.new { background: rgba(25,109,255,.1); color: var(--pri); }
.p.gis .chip.new { background: rgba(27,170,45,.12); }
.chip.base { background: rgba(232,163,61,.16); color: #a86a0c; }
.p.dark .chip.base { color: #f0b968; }
.chip.ban { background: rgba(229,72,42,.12); color: var(--bad); }
.chip.chain { background: rgba(0,0,0,.06); color: var(--mut); }
.p.dark .chip.chain { background: rgba(255,255,255,.08); }
.chip.ok { background: rgba(31,161,82,.13); color: var(--ok); }

/* оценка */
.score { display: flex; gap: 12px; align-items: center; padding: 12px; border-radius: var(--rad-s); background: var(--soft); margin-bottom: 12px; }
.ring { position: relative; width: 58px; height: 58px; flex: none; }
.ring svg { transform: rotate(-90deg); }
.ring .n { position: absolute; inset: 0; display: grid; place-items: center; font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
.ring .bgc { stroke: var(--soft2); }
.ring .fgc { transition: stroke-dashoffset .5s cubic-bezier(.2,.8,.2,1); }
.rows { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; font-size: 13px; }
.rows .lv { font-weight: 600; font-size: 13.5px; margin-bottom: 1px; }
.row { display: flex; gap: 6px; align-items: baseline; }
.row .t { flex: 1; min-width: 0; color: var(--fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row .v { color: var(--mut); font-variant-numeric: tabular-nums; font-size: 12px; }
.row .v.pos { color: var(--ok); }
.row .v.neg { color: var(--bad); }
.issues { margin: -4px 0 12px; padding: 0 0 0 16px; color: var(--mut); font-size: 12.5px; }
.issues li { margin: 2px 0; }

/* контакты */
.cts { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.ct { all: unset; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 999px; background: var(--soft); font-size: 13px; cursor: pointer; color: var(--fg); }
.ct:hover { background: var(--soft2); }
.ct.wa svg { color: #25d366; } .ct.tg svg { color: #2aa3e0; } .ct.vk svg { color: #0077ff; } .ct.max svg { color: #7a5af8; }
.ct .g { color: var(--mut); font-size: 11.5px; }

/* кнопки */
.btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 40px; padding: 0 14px; border-radius: var(--rad-s); background: var(--soft); color: var(--fg); font-weight: 500; font-size: 14.5px; cursor: pointer; white-space: nowrap; transition: background .12s, transform .08s; }
.btn:hover { background: var(--soft2); }
.btn:active { transform: scale(.98); }
.btn.pri { background: var(--pri); color: var(--pri-fg); }
.btn.pri:hover { background: var(--pri-h); }
.btn.wide { width: 100%; }
.btn.sm { height: 32px; padding: 0 10px; font-size: 13px; border-radius: 9px; }
.btn.ghost { background: transparent; color: var(--mut); }
.btn.ghost:hover { background: var(--soft); color: var(--fg); }
.btn.danger:hover { color: var(--bad); }
.btn[disabled] { opacity: .5; pointer-events: none; }
.btn.busy { pointer-events: none; }
.btn.busy::after { content: ""; width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.acts { display: grid; gap: 8px; }
.acts .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.kbd { font-size: 11.5px; color: var(--mut); text-align: center; margin-top: 2px; }
.kbd b { font-weight: 500; padding: 1px 5px; border-radius: 5px; background: var(--soft); }
.link { all: unset; color: var(--pri); cursor: pointer; font-size: 13px; }
.link:hover { text-decoration: underline; }
.meta { color: var(--mut); font-size: 12.5px; margin: 10px 0 0; }
.meta b { color: var(--fg); font-weight: 500; }

select.st { all: unset; box-sizing: border-box; height: 32px; line-height: 32px; padding: 0 28px 0 10px; border-radius: 9px; background: var(--soft) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 9px center; font-size: 13px; cursor: pointer; color: var(--fg); }
select.st option { color: #000; background: #fff; }

/* выдача */
.big { display: flex; align-items: baseline; gap: 8px; margin: 2px 0 2px; }
.big .n { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
.big .l { color: var(--mut); }
.split { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--mut); font-size: 12.5px; margin-bottom: 12px; }
.split b { color: var(--fg); font-weight: 500; }
.flt { display: grid; gap: 8px; padding: 10px 12px; border-radius: var(--rad-s); background: var(--soft); margin-bottom: 12px; font-size: 13.5px; }
.flt label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.flt input[type=checkbox] { accent-color: var(--pri); width: 16px; height: 16px; margin: 0; }
.flt .nums { display: flex; gap: 10px; }
.flt .nums label { flex: 1; justify-content: space-between; }
.flt input[type=number] { all: unset; width: 46px; height: 26px; border-radius: 7px; background: var(--bg); text-align: center; font-size: 13px; font-variant-numeric: tabular-nums; }
.prog { height: 4px; border-radius: 4px; background: var(--soft2); overflow: hidden; margin: 8px 0 0; }
.prog i { display: block; height: 100%; width: 0; background: var(--pri); transition: width .3s; }
.hint { color: var(--mut); font-size: 12.5px; margin: 8px 0 0; }

/* свёрнутая панель */
.legend { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; margin: 10px 0 4px; font-size: 11.5px; color: var(--mut); }
.legend span { display: flex; align-items: center; gap: 6px; min-width: 0; }
.legend i { width: 10px; height: 10px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px #0002; }
.near { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 8px; }
.near .pt { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 8px; width: 100%; padding: 6px 6px; border: 0; border-radius: 8px; background: transparent; color: var(--fg); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.near .pt:hover { background: var(--soft); }
.near .no { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 700; text-shadow: 0 1px 1px #0005; }
.near .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.near .st { color: var(--mut); font-size: 12px; font-variant-numeric: tabular-nums; }
.pill { position: fixed; top: 0; left: 0; display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px 0 8px; border-radius: 999px; background: var(--bg); color: var(--fg); box-shadow: var(--shadow); cursor: pointer; font: 600 13.5px/1 var(--font, "YS Text", -apple-system, "Segoe UI", Roboto, Arial, sans-serif); user-select: none; will-change: transform; opacity: 0; pointer-events: none; transition: opacity .16s; }
.pill.on { opacity: 1; pointer-events: auto; }
.pill .pn { font-variant-numeric: tabular-nums; }
.pill .pn.hi { color: var(--ok); } .pill .pn.mid { color: var(--warn); } .pill .pn.base { color: #b4740f; } .pill .pn.ban { color: var(--bad); }

/* мессенджеры */
.seg { display: flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--soft); margin-bottom: 8px; }
.seg button { all: unset; flex: 1; text-align: center; height: 28px; border-radius: 8px; font-size: 12.5px; font-weight: 500; color: var(--mut); cursor: pointer; }
.seg button.on { background: var(--bg); color: var(--fg); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
textarea.msg { all: unset; box-sizing: border-box; display: block; width: 100%; min-height: 150px; max-height: 300px; padding: 10px 12px; border-radius: var(--rad-s); background: var(--soft); font-size: 13.5px; line-height: 1.45; white-space: pre-wrap; overflow: auto; resize: vertical; color: var(--fg); }
textarea.msg:focus { box-shadow: inset 0 0 0 2px var(--pri); }
.sect { margin-top: 14px; }
.sect > .sh { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; text-transform: none; color: var(--mut); margin-bottom: 6px; cursor: pointer; user-select: none; }
.sect > .sh svg { transition: transform .15s; }
.sect.closed > .sh svg { transform: rotate(-90deg); }
.sect.closed > .sc { display: none; }
.objs { display: flex; flex-wrap: wrap; gap: 6px; }
.obj { all: unset; height: 28px; padding: 0 10px; border-radius: 999px; background: var(--soft); font-size: 12.5px; cursor: pointer; }
.obj:hover, .obj.on { background: var(--soft2); }
.ans { margin-top: 8px; padding: 10px 12px; border-radius: var(--rad-s); border: 1px solid var(--line); font-size: 13px; line-height: 1.45; white-space: pre-wrap; }
.ans .acts2 { display: flex; gap: 6px; margin-top: 8px; }
.found { display: grid; gap: 4px; }
.fi { all: unset; display: flex; flex-direction: column; gap: 1px; padding: 8px 10px; border-radius: 10px; cursor: pointer; }
.fi:hover { background: var(--soft); }
.fi b { font-weight: 600; font-size: 13.5px; }
.fi span { color: var(--mut); font-size: 12px; }
input.q { all: unset; box-sizing: border-box; width: 100%; height: 36px; padding: 0 12px; border-radius: 10px; background: var(--soft); font-size: 13.5px; color: var(--fg); }
input.q:focus { box-shadow: inset 0 0 0 2px var(--pri); }
.bar { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding: 8px 10px; border-radius: 10px; background: rgba(31,161,82,.12); font-size: 13px; }
.bar .grow { flex: 1; }
.tab { position: fixed; top: 0; left: 0; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px 0 0 14px; background: var(--bg); box-shadow: var(--shadow); cursor: pointer; will-change: transform; opacity: 0; pointer-events: none; transition: opacity .16s; }
.tab.on { opacity: 1; pointer-events: auto; }
.tab .badge { position: absolute; top: 5px; right: 5px; width: 9px; height: 9px; border-radius: 50%; background: var(--amber); box-shadow: 0 0 0 2px var(--bg); }

.v-toasts { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); display: grid; gap: 8px; justify-items: center; pointer-events: none; }
.v-toast { padding: 10px 16px; border-radius: 12px; background: #1d1d1f; color: #fff; font: 500 14px/1.3 var(--font, "YS Text", -apple-system, "Segoe UI", Roboto, Arial, sans-serif); box-shadow: 0 8px 24px rgba(0,0,0,.25); opacity: 0; transform: translateY(8px); transition: opacity .2s, transform .2s; max-width: 420px; text-align: center; }
.v-toast.on { opacity: 1; transform: none; }
.v-toast.ok::before { content: "✓  "; color: #5fd38a; }
.v-toast.err { background: #b3261e; }
.empty { color: var(--mut); font-size: 13px; padding: 4px 0 2px; }
@media (prefers-reduced-motion: reduce) { .p, .pill, .tab, .v-toast, .ring .fgc { transition: none; } }
`;
})();
