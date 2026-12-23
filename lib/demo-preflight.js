import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { findBrowserExe } from './browser/cdp.js';
import { createSlots } from './slots.js';

// Каждая проверка открывает свой невидимый браузер: больше двух сразу не держим
const checks = createSlots(2);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// This runs in the wrapper, NOT in the generated site. The preview has no scripts, popups,
// form submissions, credential-bearing URLs or network access. No contacts are opened.
function inspect(doc, width) {
  const issues = new Set();
  const view = doc.defaultView;
  const headings = [...doc.querySelectorAll('h1')].filter(e => e.getClientRects().length);
  if (!headings.length || !headings.some(h => h.textContent.trim())) issues.add('headline-empty');
  for (const h of headings) {
    const walker = doc.createTreeWalker(h, 4);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (!t.textContent.trim()) continue;
      const r = doc.createRange(); r.selectNodeContents(t);
      const rects = [...r.getClientRects()].filter(b => b.width && b.height);
      let left = 0, right = doc.documentElement.clientWidth, top = -Infinity, bottom = Infinity;
      for (let e = t.parentElement; e && e !== doc.documentElement; e = e.parentElement) {
        const s = view.getComputedStyle(e), b = e.getBoundingClientRect();
        if (e.clientWidth > 0 && /hidden|clip|auto|scroll/.test(s.overflowX)) {
          left = Math.max(left,b.left + e.clientLeft); right = Math.min(right,b.left + e.clientLeft + e.clientWidth);
        }
        // Tight leading alone is not clipping: only treat a constrained vertical box as such.
        if (e.clientHeight > 0 && /hidden|clip/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4) {
          top = Math.max(top,b.top + e.clientTop); bottom = Math.min(bottom,b.top + e.clientTop + e.clientHeight);
        }
      }
      if (rects.some(b => b.left < left - 3 || b.right > right + 3 || b.top < top - 7 || b.bottom > bottom + 7))
        issues.add('headline-clipped');
    }
  }
  const link = value => {
    const v = (value || '').trim();
    if (/^tel:/i.test(v)) return /^\+?\d{5,15}$/.test(v.slice(4).replace(/[\s()-]/g,''));
    if (!/^https?:\/\//i.test(v)) return false;
    try {
      const u = new URL(v); if (!u.hostname || u.username || u.password) return false;
      if (/^(?:www\.)?(?:wa\.me|t\.me|vk\.com|max\.ru)$/i.test(u.hostname) && !u.pathname.replace(/\//g,'').trim()) return false;
      return true;
    } catch { return false; }
  };
  const working = (root, selector) => !!root && [...root.querySelectorAll(selector)].some(e => !e.disabled && link(e.getAttribute('data-to') || e.getAttribute('href')));
  const form = doc.querySelector('#booking [data-bf]');
  // заявка отправляется с самой страницы, ссылка на мессенджер ей не нужна
  const formOk = working(form,'.bf-send [data-to], .bf-send a[href]') || !!form?.querySelector('[data-send="site"]:not([disabled])');
  const dialog = doc.querySelector('#book .bk-list');
  const contact = doc.getElementById('contacts');
  const actions = [...doc.querySelectorAll('[data-book].btn, a.btn.primary, button.btn.primary')].filter(a => a.hasAttribute('data-book') || /запис|заброниров|заказа/i.test(a.textContent));
  if (!actions.length) issues.add('cta-missing');
  for (const a of actions) {
    if (!((a.textContent || '').trim() || (a.getAttribute('aria-label') || '').trim())) issues.add('cta-empty');
    const href = (a.getAttribute('href') || '').trim();
    if (a.matches(':disabled,[aria-disabled="true"]')) {issues.add('cta-target'); continue;}
    if (a.hasAttribute('data-book') && form) {
      // The generated handler prefers this form over dialog/phone, even if its own target is empty.
      if (!formOk) issues.add('cta-target');
      continue;
    }
    if (a.hasAttribute('data-book') && working(dialog,'a[href]')) continue;
    if (link(href)) continue;
    if (href === '#contacts' && contact && [...contact.querySelectorAll('a[href]:not([data-book])')].some(e=>{ const v=e.getAttribute('href')||''; return link(v) && (/^tel:/i.test(v) || /^(https?:\/\/)(?:www\.)?(?:wa\.me|t\.me|max\.ru|vk\.com|yclients\.com|dikidi\.net|dikidi\.ru)\//i.test(v)); })) continue;
    if (href === '#booking' && formOk) continue;
    issues.add('cta-target');
  }
  return {width, issues:[...issues]};
}

function wrapper(html) {
  // Parse in a <template> first, in inert template content, then remove active/network elements
  // before assigning srcdoc. Never execute site JavaScript, including tracking beacons.
  const source = Buffer.from(html,'utf8').toString('base64');
  const attrs = (tag, name) => {const t=(tag==='html'?/<html\b[^>]*>/i:/<body\b[^>]*>/i).exec(html)?.[0] || ''; return (name==='class'?/\sclass=["']([^"']*)["']/i:/\slang=["']([^"']*)["']/i).exec(t)?.[1] || '';};
  const shape = Buffer.from(JSON.stringify({html:attrs('html','class'), body:attrs('body','class'),lang:attrs('html','lang')})).toString('base64');
  const rawScript = `const inspect=${inspect.toString()}; const f=document.createElement('iframe'); f.setAttribute('sandbox','allow-same-origin'); f.style.cssText='display:block;width:360px;height:780px;border:0'; const t=document.createElement('template'); t.innerHTML=new TextDecoder().decode(Uint8Array.from(atob('${source}'),c=>c.charCodeAt(0))); t.content.querySelectorAll('script,link,meta,base,iframe,object,embed,video,audio,source').forEach(e=>e.remove()); const d='<meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; font-src data:; form-action &apos;none&apos;; base-uri &apos;none&apos;;">'+t.innerHTML; f.onload=()=>{try{const doc=f.contentDocument; const shape=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('${shape}'),c=>c.charCodeAt(0))));doc.documentElement.className=shape.html;doc.documentElement.classList.add('still');doc.documentElement.lang=shape.lang;doc.body.className=shape.body; const st=doc.createElement('style');st.textContent='*{animation-duration:0s!important;transition-duration:0s!important}html{scrollbar-width:none}'; doc.head.append(st); const results=[360,390].map(w=>{f.style.width=w+'px';void f.offsetWidth; if(f.contentWindow.innerWidth!==w)throw Error('viewport');return inspect(doc,w)});document.body.replaceChildren(Object.assign(document.createElement('output'),{id:'vitrina-check',textContent:JSON.stringify(results)}));}catch(e){document.body.textContent='unavailable';}}; f.srcdoc='<!doctype html>'+d;document.body.append(f);`;
  // HTML parsers normalize CRLF before applying a script hash (including Windows checkouts).
  const script = rawScript.replace(/\r\n?/g, '\n');
  const hash = createHash('sha256').update(script).digest('base64');
  return `<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; frame-src 'self'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'"><body><script>${script}</script>`;
}

// Edge при запуске может передать работу другому процессу, и kill() по своему процессу окно не закрывает.
// Тогда закрываем процессы, у которых в командной строке именно папка этой проверки (профиль человека не трогаем).
const killByProfile = profile => new Promise(done => {
  if (process.platform !== 'win32') return done();
  const p = spawn('powershell',['-NoProfile','-Command','Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.Contains($env:VITRINA_CHECK_DIR) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }'],
    {env:{...process.env,VITRINA_CHECK_DIR:profile},stdio:'ignore',windowsHide:true,timeout:15000});
  p.on('error',done); p.on('close',done);
});

// Use a disposable browser profile. Windows Edge does not reliably forward --dump-dom stdout.
async function readInEdge(browser, dir, input) {
  const profile=path.join(dir,'profile'), until=Date.now()+19000;
  const proc=spawn(browser,['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--disable-component-update','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
  let ws, failed=false, closed=false; proc.on('error',()=>{failed=true});
  const exit=new Promise(r=>proc.once('close',r));
  try {
    let port=0, url='';
    while (!url && Date.now()<until && !failed) {
      try {
        if (!port) port=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
        if (port) {const r=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(700)});url=(await r.json()).find(t=>t.type==='page')?.webSocketDebuggerUrl;}
      } catch {}
      if(!url) await sleep(60);
    }
    if(!url || !/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\//.test(url)) throw Error('browser unavailable');
    ws=new WebSocket(url);
    await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('socket timeout')),1700);ws.onopen=()=>{clearTimeout(t);ok()};ws.onerror=()=>{clearTimeout(t);no(Error('socket error'))}});
    const pending=new Map();let seq=0;
    ws.onmessage=e=>{try{const m=JSON.parse(e.data);if(pending.has(m.id)) pending.get(m.id)(m);}catch{}};
    const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);no(Error('CDP timeout'))},1600);pending.set(id,m=>{clearTimeout(t);pending.delete(id);m.error?no(Error('CDP failure')):ok(m.result)});ws.send(JSON.stringify({id,method,params}));});
    await send('Page.navigate',{url:pathToFileURL(input).href});
    do {
      const r=await send('Runtime.evaluate',{expression:"document.querySelector('output#vitrina-check')?.textContent || (document.body?.textContent === 'unavailable' ? 'failed' : '')",returnByValue:true});
      const v=r.result?.value;if(v==='failed') throw Error('render unavailable'); if(v)return JSON.parse(v);
      await sleep(60);
    } while (Date.now()<until);
    throw Error('render timeout');
  } finally {
    try{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({id:99001,method:'Browser.close'}));}catch{}
    // браузер закрылся, когда оборвал связь: свой процесс мог выйти ещё при запуске и ничего не доказывает
    if(ws?.readyState===WebSocket.OPEN) await Promise.race([new Promise(r=>{ws.onclose=()=>{closed=true;r()}}),sleep(2500)]);
    try{ws?.close()}catch{};
    if(proc.exitCode===null) await Promise.race([exit,sleep(750)]);
    if(proc.exitCode===null){proc.kill();await Promise.race([exit,sleep(700)]);}
    if(!closed) await killByProfile(profile);
  }
}

export function inspectDemoHtml(html, opts) {
  return checks.run(() => inspectNow(html, opts));
}
async function inspectNow(html, { browser = findBrowserExe() } = {}) {
  if (!browser || !html || Buffer.byteLength(html) > 24 * 1024 * 1024) throw new Error('Проверка демо недоступна: нужен Edge или Chrome и файл демо до 24 МБ. Черновик сохранён, публикация не началась.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'vitrina-preflight-'));
  try {
    const input=path.join(dir,'check.html'); await fs.writeFile(input,wrapper(html),'utf8');
    const res = await readInEdge(browser,dir,input);
    if(!Array.isArray(res)||res.length!==2||res[0].width!==360||res[1].width!==390||res.some(r=>!Array.isArray(r.issues))) throw Error();
    return res;
  } catch {
    throw new Error('Не удалось проверить мобильный вид демо в Edge/Chrome. Черновик сохранён. Закройте лишние окна браузера и повторите публикацию.');
  } finally {await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:120}).catch(()=>{});}
}

const REASONS = {
  'headline-empty':'нет заголовка',
  'headline-clipped':'заголовок обрезан',
  'cta-missing':'нет кнопки записи или заказа',
  'cta-empty':'у кнопки записи пустая надпись',
  'cta-target':'кнопка записи не ведёт к рабочему контакту: проверьте телефон или мессенджер',
};

export async function assertDemoPublishable(html, options) {
  const rows=await inspectDemoHtml(html, options);
  const hits=new Map();
  for(const {width,issues} of rows) for(const key of issues){if(!hits.has(key)) hits.set(key,[]);hits.get(key).push(width);}
  if(hits.size) throw new Error('Демо не опубликовано: '+[...hits].map(([key,widths])=>(REASONS[key]||'проверка не пройдена')+(key.startsWith('headline')?' ('+widths.join('/')+' px)':'')).join('; ')+'. Исправьте черновик и повторите публикацию.');
}
