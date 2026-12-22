// Отправка файла в WhatsApp, Telegram, MAX и VK на локальных копиях страниц: настоящие сайты и сеть не используются,
// страницы подменяются в самом браузере. Кнопки скрепки и поля файла MAX и VK сняты с живых страниц 22.12.2026,
// предпросмотр, WhatsApp и Telegram — по памяти, на живых страницах не проверены.
// На Linux нужна LANG=*.UTF-8: иначе Chromium не открывает файлы с русскими именами.
//   VITRINA_BROWSER=<chromium> node scripts/verify-send-file.mjs [wa|tg|max|vk|refused|lost|unsure|paste|login|stop ...]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-file-'));
process.env.VITRINA_BROWSER_PROFILE = path.join(tmp, 'profile');
process.env.VITRINA_DATA_DIR = tmp;
process.env.VITRINA_OFFLINE = '1';
const cdp = await import('../lib/browser/cdp.js');
const m = await import('../lib/messengers.js');

// общая часть страниц: rec(...) — что «ушло на сервер»
const BASE = (body, js) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px sans-serif}[contenteditable]{min-width:300px;min-height:30px;outline:1px solid #999}button,[role=button]{min-width:40px;min-height:30px}</style>${body}<script>
const q=(s,r=document)=>r.querySelector(s),mode='__MODE__';window.sent=[];const add=(html,to)=>q(to).insertAdjacentHTML('beforeend',html);
const rec=(f,t)=>window.sent.push({name:f.name,size:f.size,text:t.trim()});
const keys=(c,go)=>c.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();e.shiftKey?document.execCommand('insertLineBreak'):go()});
const chooser=(cb)=>{const i=document.createElement('input');i.type='file';i.onchange=()=>i.files[0]&&cb(i.files[0]);i.click()};
document.addEventListener('paste',e=>{const f=e.clipboardData&&e.clipboardData.files[0];if(f&&window.onfile)onfile(f)});
${js}</script>`;
const PAGES = {
  wa: BASE('<div id="pane-side">Чаты</div><div id="main"><header><span dir="auto" title="Кафе">Кафе</span></header><div id="log"></div><footer></footer></div><div id="menu"></div>', `
    if(mode==='login'){document.body.innerHTML='<canvas aria-label="QR"></canvas>Войти по номеру телефона'}else{
    const foot=()=>{q('#main footer').innerHTML='<button id="clip"><span data-icon="plus-rounded">+</span></button><div contenteditable="true" role="textbox"></div>';
      q('#clip').onclick=()=>{if(mode==='paste')return;q('#menu').innerHTML='<li id="d">Документ</li><li id="p">Фото и видео</li>';q('#p').onclick=q('#d').onclick=()=>{q('#menu').innerHTML='';chooser(onfile)}}};
    window.onfile=(f)=>{q('#main footer').innerHTML='';add('<div id="ed"><video src="'+URL.createObjectURL(f)+'"></video><div contenteditable="true" aria-label="Добавьте подпись"></div><div role="button" aria-label="Отправить"><span data-icon="wds-ic-send-filled">&gt;</span></div></div>','body');
      const c=q('#ed [contenteditable]'),go=()=>{rec(f,c.innerText);const t=c.innerHTML;q('#ed').remove();foot();if(mode==='unsure')return;add('<div class="message-out"><span class="selectable-text">'+t+'</span><span data-icon="msg-time">o</span></div>','#log');
        setTimeout(()=>q('#log .message-out:last-child [data-icon]').dataset.icon=mode==='lost'?'error':'msg-check',3000)};q('#ed [role=button]').onclick=go;keys(c,go)};foot()}`),
  tg: BASE('<div id="column-left"><div class="sidebar-header">Telegram</div><div class="chatlist">Чаты</div></div><div class="chat-info"><span class="peer-title">Кафе</span></div><div class="bubbles"><div class="bubbles-inner"></div></div><div class="chat-input"><div class="input-message-input" contenteditable="true"></div><button class="attach-file">@</button></div><div id="menu"></div>', `
    q('.attach-file').onclick=()=>{q('#menu').innerHTML='<div class="btn-menu-item" id="p">Photo or Video</div><div class="btn-menu-item" id="d">File</div>';q('#p').onclick=q('#d').onclick=()=>{q('#menu').innerHTML='';chooser(onfile)}};
    window.onfile=(f)=>{add('<div class="popup popup-new-media"><div class="popup-header"><button class="btn-primary">Send</button></div><video src="'+URL.createObjectURL(f)+'"></video><div class="input-message-input" contenteditable="true"></div></div>','body');
      const p=q('.popup-new-media'),c=q('[contenteditable]',p),go=()=>{rec(f,c.innerText);const t=c.innerHTML;p.remove();add('<div class="bubble is-out is-sending"><div class="message">'+t+'</div></div>','.bubbles-inner');setTimeout(()=>q('.bubble:last-child').classList.replace('is-sending',mode==='lost'?'is-error':'is-sent'),4000)};q('button',p).onclick=go;keys(c,go)}`),
  max: BASE('<button aria-label="Начать общение" style="position:absolute;left:300px;top:10px">+</button><div id="menu" style="position:absolute;top:60px"></div><main style="position:absolute;left:470px;top:100px;width:600px"></main>', `
    localStorage.setItem('__oneme_auth','t');
    q('button').onclick=()=>{q('#menu').innerHTML='<button role="menuitem">Найти по номеру</button>';q('#menu button').onclick=()=>{q('#menu').innerHTML='';const d=document.createElement('dialog');d.innerHTML='<input inputmode="decimal"><button type="submit">Найти в MAX</button>';document.body.append(d);d.showModal();q('button',d).onclick=()=>{d.remove();history.pushState({},'','/1001');chat()}}};
    const chat=()=>{q('main').innerHTML='<div>Окно чата с Кафе\\n</div><div id="log"></div><div id="att"></div><div data-lexical-editor="true" contenteditable="" role="textbox"></div><div class="btn"><button aria-label="Загрузить файл" aria-haspopup="dialog">@</button><input type="file" multiple hidden></div><button aria-label="Отправить сообщение">&gt;</button>';
      const c=q('main [contenteditable]');let f=null;q('main input').onchange=(e)=>onfile(e.target.files[0]);
      window.onfile=(x)=>{if(mode==='refused')return;q('#att').innerHTML='<div class="attachItem">'+x.name+' <div role="progressbar" style="width:50px;height:5px"></div></div>';setTimeout(()=>{f=x;q('[role=progressbar]').remove()},2500)};
      const go=()=>{if(!f)return;rec(f,c.innerText);add('<div class="messageWrapper"><div data-bubbles-variant="outgoing"><span data-message-markup>'+c.innerHTML+'</span></div></div>','#log');f=null;c.innerHTML='';q('#att').innerHTML=''};
      q('main button[aria-label="Отправить сообщение"]').onclick=go;keys(c,go)}`),
  vk: BASE('<div class="ConvoHistory"><div id="log"></div></div><div class="ConvoComposer"><div id="att"></div><div contenteditable="true" role="textbox"></div><button data-testid="vkme_composer_attach_button" aria-label="Загрузить файл">@</button><input data-testid="vkme_composer_attach_input" type="file" multiple hidden><button data-testid="vkme_composer_send" class="ConvoComposer__sendButton--mic">&gt;</button></div>', `
      const c=q('[contenteditable]'),b=q('[data-testid=vkme_composer_send]');let f=null;q('input').onchange=(e)=>onfile(e.target.files[0]);
      window.onfile=(x)=>{f=x;q('#att').innerHTML='<div>'+x.name+'</div>';b.className='ConvoComposer__sendButton'};
      const go=()=>{if(!f)return;rec(f,c.innerText);add('<div class="ConvoStack--out"><div class="ConvoHistory__messageBlock"><span data-testid="vkme_message_text">'+c.innerHTML+'</span></div></div>','#log');f=null;c.innerHTML='';q('#att').innerHTML=''};b.onclick=go;keys(c,go)`),
};
let mode = '';
async function fake(key) {
  const p = await m.__test.page(key);
  if (!p.faked) {
    p.faked = true;
    p.on('Fetch.requestPaused', (e) => p.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body: Buffer.from(e.resourceType === 'Document' ? PAGES[key].replace('__MODE__', mode) : '').toString('base64') }).catch(() => {}));
    await p.send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  }
  return p;
}
const TARGET = { wa: '79990000001', tg: 'cafe_test', max: '79990000001', vk: 'https://vk.com/club77' };
const video = path.join(tmp, 'promo.mp4'), pdf = path.join(tmp, 'audit.pdf');
fs.writeFileSync(video, Buffer.alloc(3e6, 7)); fs.writeFileSync(pdf, '%PDF-1.4 test');
const TEXT = 'Здравствуйте!\n\nСнял короткое видео про «Кафе».';
const flat = (s) => String(s || '').replace(/\s+/g, '');
async function go(key, md = '', file = video, o = {}) {
  mode = md;
  const p = await fake(key);
  const r = await m.sendFile(key, TARGET[key], file, { caption: TEXT, name: file === pdf ? 'Кафе - аудит.pdf' : 'Кафе - видео.mp4', ...o }).then((x) => x, (e) => ({ err: e.code || e.message, sent: !!e.sent }));
  return { ...r, got: (await p.evaluate('window.sent').catch(() => null)) || [] };
}
const good = (r, file = video) => r.ok && r.verified && r.got.length === 1 && r.got[0].size === fs.statSync(file).size && flat(r.got[0].text) === flat(TEXT) && r.got[0].name.startsWith('Кафе - ');
const pair = (key) => async () => { const a = await go(key), b = await go(key, '', pdf); return [good(a) && good(b, pdf), { a, b }]; };
const cases = {
  wa: pair('wa'), tg: pair('tg'), max: pair('max'), vk: pair('vk'),
  // мессенджер файл не взял: одна подпись уйти не должна
  refused: async () => { const r = await go('max', 'refused'); return [!r.ok && !r.sent && !r.got.length, r]; },
  lost: async () => { const r = await go('tg', 'lost'); return [r.err === 'undelivered' && r.sent, r]; },
  // «Отправить» нажато, а в переписке пусто: честно говорим, что не уверены
  unsure: async () => { const r = await go('wa', 'unsure'); return [r.ok && r.verified === false, r]; },
  paste: async () => { const r = await go('wa', 'paste'); return [good(r), r]; },
  login: async () => { const r = await go('wa', 'login'); return [r.err === 'login' && !r.got.length, r]; },
  stop: async () => { const c = new AbortController(); setTimeout(() => c.abort(), 5000); const r = await go('tg', '', video, { signal: c.signal }); return [r.err === 'stopped' && !r.got.length, r]; },
};
let bad = 0;
try {
  for (const n of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(cases)) {
    const t = Date.now(), [ok, info] = await cases[n]().catch((e) => [false, e.stack]);
    console.log(ok ? 'OK ' : 'НЕТ', n, `${Math.round((Date.now() - t) / 1000)} с`, ok ? '' : JSON.stringify(info));
    if (!ok) bad++;
  }
  if (fs.readdirSync(tmp).some((x) => x.startsWith('send-'))) { console.log('НЕТ временные копии не удалены'); bad++; }
} finally {
  await cdp.closeBrowser().catch(() => {});
}
process.exit(bad ? 1 : 0);
