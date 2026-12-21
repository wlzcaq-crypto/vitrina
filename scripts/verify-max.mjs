// Проверка «Найти по номеру» и вставки сообщения в MAX на локальной копии страницы (вёрстка снята с web.max.ru 21.12.2026).
// Настоящий MAX, профиль пользователя и сеть не используются: временный профиль, страница на 127.0.0.1.
//   node scripts/verify-max.mjs [found|missing|silent|draft|slow|next|stop-search|stop-type|stop-late|self|self-broken|self-login|reply|noreply|folder|folder-broken ...]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIB = path.resolve(process.env.VITRINA_LIB || path.join(import.meta.dirname, '..', 'lib'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-max-'));
process.env.VITRINA_BROWSER_PROFILE = path.join(tmp, 'profile');
process.env.VITRINA_DATA_DIR = tmp;
process.env.VITRINA_OFFLINE = '1';
const cdp = await import(pathToFileURL(path.join(LIB, 'browser/cdp.js')));
const m = await import(pathToFileURL(path.join(LIB, 'messengers.js')));

const HTML = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px sans-serif}aside{position:fixed;left:77px;top:0;width:393px;bottom:0}main{position:fixed;left:470px;right:0;top:0;bottom:0}
.plus{position:absolute;left:345px;top:18px;width:32px;height:32px}.cell{display:block;width:360px;height:60px}.comp{position:absolute;left:100px;right:180px;bottom:20px;min-height:40px;outline:1px solid #999}.send{position:absolute;right:20px;bottom:20px;width:40px;height:40px}</style>
<aside><h2>Чаты</h2><button class="plus" type="button" aria-label="Начать общение" aria-haspopup="dialog"></button><input type="text" placeholder="Найти"><div style="margin-top:80px"><button class="cell">Чужой контакт</button><button class="cell">Мама</button></div><div id="menu"></div></aside><main></main>
<script>
const mode=new URLSearchParams('__MODE__');
if(mode.get('login'))localStorage.removeItem('__oneme_auth');else localStorage.setItem('__oneme_auth','test');
if(mode.get('login'))document.body.innerHTML='<h1>Войдите в MAX</h1><p>Отсканируйте QR-код</p>';
// сообщения: вёрстка снята с живого MAX 22.12.2026
const bubble=(side,t)=>'<div class="messageWrapper'+(side==='outgoing'?' messageWrapper--isOut':'')+'" role="presentation" style="display:flex;justify-content:'+(side==='outgoing'?'flex-end':'flex-start')+'"><div data-bubbles-variant="'+side+'"><div class="bubble"><div class="bubbleContent"><span class="text" data-message-markup>'+t+'</span><span class="meta">12:00</span></div></div></div></div>';
const old={'1006':bubble('incoming','Старое входящее')+bubble('outgoing','Здравствуйте!')+bubble('incoming','Да, интересно, сколько стоит?'),'1007':bubble('incoming','Старое входящее')+bubble('outgoing','Здравствуйте!')};
const known={'9990000001':['1001','Кафе Тест'],'9990000004':['1004','Черновик'],'9990000005':['1005','Медленный чат'],'9990000006':['1006','Ответили'],'9990000007':['1007','Молчат']};
const q=(s,r=document)=>r.querySelector(s);
function chat(id,name,draft){history.pushState({},'','/'+id);if(!mode.get('nolist'))cellFor(id,name);const mn=q('main');
  mn.innerHTML='<div>Окно чата с '+name+'</div><h3>'+name+'</h3><div class="list">'+(old[id]||'')+'</div>';
  setTimeout(()=>{mn.insertAdjacentHTML('beforeend','<div data-bubbles-variant="incoming"><div class="comp" contenteditable="" role="textbox" placeholder="Сообщение" data-lexical-editor="true"></div></div>');const c=q('.comp');c.textContent=draft||'';
    const upd=()=>{fetch('/draft',{method:'POST',body:c.innerText.trim()});const b=q('.send');const has=c.innerText.trim();if(has&&!b){mn.insertAdjacentHTML('beforeend','<button class="send" aria-label="Отправить сообщение"></button>');q('.send').onclick=send}else if(!has&&b)b.remove()};
    const send=()=>{fetch('/sent',{method:'POST',body:JSON.stringify({id:location.pathname.slice(1),text:c.innerText})});q('.list').insertAdjacentHTML('beforeend',bubble('outgoing',c.innerHTML));c.innerHTML='';upd()};
    c.addEventListener('input',upd);c.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();if(e.shiftKey)document.execCommand('insertLineBreak');else send()});upd()},id==='1005'?5000:400)}
// папки: меню чата, подменю по наведению, повторный клик убирает из папки
const mi=(t,on)=>'<button role="menuitem" class="actionsMenuItem"><svg width="20" height="20"></svg> <span>'+t+'</span>'+(on?'<svg width="16" height="16"></svg>':'')+'</button>';
function cellFor(id,name){document.querySelectorAll('.cell--selected').forEach(e=>e.remove());q('aside div').insertAdjacentHTML('afterbegin','<button class="cell cell--selected">'+name+'</button>');
  const c=q('.cell--selected');c.oncontextmenu=e=>{e.preventDefault();q('#menu').innerHTML=mi('Добавить в папку')+mi('Удалить чат')+'<div id="sub"></div>';const [a,del]=document.querySelectorAll('#menu button');del.onclick=()=>fetch('/folder',{method:'POST',body:'DELETED'});
    a.onclick=()=>{};a.onmousemove=()=>{if(q('#sub').innerHTML)return;const f=JSON.parse(localStorage.folders||'{}');q('#sub').innerHTML=mi('Новые')+Object.keys(f).map(n=>mi(n,f[n].includes(id))).join('')+mi('Создать папку');
      for(const b of document.querySelectorAll('#sub button')){const n=b.innerText.trim();b.onclick=n==='Создать папку'?()=>form(id):()=>{const l=f[n]||(f[n]=[]);const i=l.indexOf(id);i<0?l.push(id):l.splice(i,1);localStorage.folders=JSON.stringify(f);fetch('/folder',{method:'POST',body:(i<0?'+':'-')+n+':'+id});document.body.insertAdjacentHTML('beforeend','<p>'+(i<0?'Добавили чат в папку':'Удалили чат из папки')+' «'+n+'»</p>')}}}}}
function form(id){history.pushState({},'','/:settings/folders');q('#menu').innerHTML='';q('main').innerHTML='<input type="text" maxlength="20" placeholder="Название папки"><button type="submit">Создать папку</button>';q('main button').onclick=()=>{const n=q('main input').value;const f=JSON.parse(localStorage.folders||'{}');f[n]=[id];localStorage.folders=JSON.stringify(f);fetch('/folder',{method:'POST',body:'new '+n+':'+id});q('main').innerHTML='<h2>Папки</h2>'}}
{const id=location.pathname.slice(1),k=Object.values(known).find(x=>x[0]===id);if(id==='0')chat('0','Избранное');else if(k)chat(k[0],k[1])}
if(mode.get('noplus'))q('.plus')?.remove();
if(q('.plus'))q('.plus').onclick=()=>{q('#menu').innerHTML='<button role="menuitem"><svg width="20" height="20"></svg> <span>Найти по номеру</span></button>';q('[role=menuitem]').onclick=()=>{q('#menu').innerHTML='';dialog()}};
function dialog(){const d=document.createElement('dialog');d.innerHTML='<h2>Найти по номеру</h2><form id="findContact"><button type="button">+7</button><input type="text" autofocus inputmode="decimal" autocomplete="tel"></form><button type="submit" form="findContact" disabled><span>Найти в MAX</span></button>';document.body.append(d);d.showModal();
  const i=q('input',d),b=q('[type=submit]',d);i.oninput=()=>{const n=i.value.replace(/\\D/g,'').slice(0,10);i.value=[n.slice(0,3),n.slice(3,6),n.slice(6,8),n.slice(8)].filter(Boolean).join(' ');b.disabled=n.length<10};
  q('form',d).onsubmit=(e)=>{e.preventDefault();const n=i.value.replace(/\\D/g,'');fetch('/search',{method:'POST',body:n});setTimeout(()=>{if(n==='9990000003')return;const k=known[n];if(k){d.close();d.remove();chat(k[0],k[1],n==='9990000004'?'старый кусок':'')}else d.innerHTML='<h2>Не нашли номер +7'+n+'</h2><p>Отправьте ссылку‑приглашение на чат с вами</p><button>Найти другой номер</button>'},700)}}
</script>`;
const sent = [], searches = [], drafts = [], opened = [], folders = [];
let mode = '';
const srv = http.createServer((req, res) => {
  if (req.method === 'POST') { let b = ''; req.on('data', (c) => (b += c)).on('end', () => { req.url === '/sent' ? sent.push(JSON.parse(b)) : req.url === '/draft' ? drafts.push(b) : req.url === '/folder' ? folders.push(b) : searches.push(b); res.end(); }); return; }
  res.setHeader('content-type', 'text/html; charset=utf-8'); if (/^\/\d*$/.test(req.url)) opened.push(req.url); res.end(HTML.replace('__MODE__', mode));
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
m.SERVICES.max.home = `http://127.0.0.1:${srv.address().port}/`;

const TEXT = 'Здравствуйте!\n\nСмотрел «Тест» на картах.\nСделал демо-сайт: https://example.com/a?b=1';
const flat = (s) => s.replace(/\s+/g, '');
const send = (n, t = TEXT, o) => m.sendMessage('max', '+7' + n, t, o).then(() => 'ok', (e) => e.code || e.message);
const cases = {
  found: async () => { const r = await send('9990000001'); return [r === 'ok' && searches[0] === '9990000001' && sent.length === 1 && sent[0].id === '1001' && flat(sent[0].text) === flat(TEXT) && sent[0].text.includes('\n'), { r, searches, sent }]; },
  missing: async () => { const r = await send('9990000002'); return [r === 'no' && !sent.length, { r, searches, sent }]; },
  // MAX не ответил на поиск, а перед этим был открыт другой чат: туда писать нельзя
  silent: async () => { const a = await send('9990000001', 'первое'); const r = await send('9990000003', 'второе'); return [a === 'ok' && r !== 'ok' && r !== 'no' && sent.length === 1 && sent[0].text.trim() === 'первое', { a, r, sent }]; },
  draft: async () => { const r = await send('9990000004'); return [r === 'ok' && sent.length === 1 && flat(sent[0].text) === flat(TEXT), { r, sent }]; },
  // само отправляет и идёт к следующему
  next: async () => { const a = await send('9990000001', 'первое'); const b = await send('9990000002'); const c = await send('9990000005', 'третье'); return [a === 'ok' && b === 'no' && c === 'ok' && sent.map((x) => x.id + x.text.trim()).join() === '1001первое,1005третье', { a, b, c, sent }]; },
  // «Остановить» до нажатия «Отправить»: обрывается сразу, ничего не уходит, следующий запуск работает
  'stop-search': async () => { const r = await stopAt('9990000003', () => searches.length); const again = await send('9990000001'); return [r.r === 'stopped' && r.ms < 700 && again === 'ok' && sent.length === 1, { r, again, sent }]; },
  'stop-type': async () => { const r = await stopAt('9990000001', () => /Здравствуйте/.test(drafts.at(-1) || '')); await cdp.sleep(2500); return [r.r === 'stopped' && r.ms < 1500 && !sent.length && drafts.at(-1) === '', { r, sent, drafts: drafts.slice(-3) }]; },
  // «Остановить» сразу после нажатия «Отправить»: сообщение ушло, результат должен быть «отправлено»
  'stop-late': async () => { const r = await stopAt('9990000001', () => sent.length); return [r.r === 'ok' && sent.length === 1, { r, sent }]; },
  // проверка перед запуском: пишет только в «Избранное» (/0) и никого не ищет
  self: async () => { const r = await m.selfTest('max'); const dry = await m.selfTest('max', { send: false }); return [r.status === 'ok' && r.sent && dry.status === 'ok' && !dry.sent && sent.length === 1 && sent[0].id === '0' && !searches.length, { r, dry, sent, searches }]; },
  'self-broken': async () => { mode = 'noplus=1'; const r = await m.selfTest('max'); return [r.status === 'broken' && /кнопки/.test(r.note) && !sent.length, { r, sent }]; },
  'self-login': async () => { mode = 'login=1'; const r = await m.selfTest('max'); return [r.status === 'login' && !sent.length, { r, sent }]; },
  // ответы: первый раз ищем по номеру, дальше открываем чат напрямую
  reply: async () => { const a = await m.readChat('max', '+79990000006'); const n = searches.length; const b = await m.readChat('max', '+79990000006', { chat: a.chat }); return [a.replied && a.chat === '1006' && a.texts.join() === 'Да, интересно, сколько стоит?' && n === 1 && b.replied && searches.length === 1, { a, b, searches }]; },
  noreply: async () => { const a = await m.readChat('max', '+79990000007', { chat: '1007' }); return [a.status === 'ok' && !a.replied && a.items.length === 2 && !searches.length, { a, searches }]; },
  // папка «Лиды»: первый раз создаём, дальше добавляем, уже добавленного не трогаем (повторный клик его убрал бы)
  folder: async () => { await send('9990000001', 'первое'); const a = await m.maxToFolder('1001'); const b = await m.maxToFolder('1007'); const c = await m.maxToFolder('1007'); return [a === 'created' && b === 'added' && c === 'already' && folders.join() === 'new Лиды:1001,+Лиды:1007', { a, b, c, folders }]; },
  'folder-broken': async () => { mode = 'nolist=1'; const a = await m.maxToFolder('1001').then(() => 'ok', (e) => e.message); return [/не видно/.test(a) && !folders.length, { a, folders }]; },
  slow: async () => { const r = await send('9990000005'); return [r === 'ok' && sent[0]?.id === '1005', { r, sent }]; },
};
async function stopAt(n, when) {
  const ac = new AbortController(); let t0 = 0;
  const iv = setInterval(() => { if (!t0 && when()) { t0 = Date.now(); ac.abort(); } }, 20);
  const r = await send(n, TEXT, { signal: ac.signal }); clearInterval(iv);
  return { r, ms: Date.now() - t0 };
}
let bad = 0;
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(cases)) {
  sent.length = searches.length = drafts.length = opened.length = folders.length = 0; mode = '';
  const [ok, info] = await cases[name]();
  if (!ok) bad++;
  console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : JSON.stringify(info));
}
await cdp.closeBrowser(); srv.close(); srv.closeAllConnections();
await cdp.sleep(500);
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
process.exit(bad ? 1 : 0);
