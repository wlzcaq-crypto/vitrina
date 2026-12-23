// Переписка в карточке: открыть чат, дочитать старые сообщения, увидеть новые без перезагрузки, отправить.
// Копия страницы Telegram внутри браузера, сеть и настоящие чаты не используются.
//   VITRINA_BROWSER=<chromium> node scripts/verify-chat-sync.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-chat-'));
process.env.VITRINA_BROWSER_PROFILE = path.join(tmp, 'profile'); process.env.VITRINA_DATA_DIR = tmp; process.env.VITRINA_OFFLINE = '1';
const cdp = await import('../lib/browser/cdp.js');
const m = await import('../lib/messengers.js');
// 90 сообщений; на странице сразу последние 30, при прокрутке вверх подгружаются ещё по 30
const T0 = Date.UTC(2026, 11, 20, 9) / 1000;
const PAGE = `<!doctype html><meta charset="utf-8"><style>.bubbles{height:300px;overflow-y:auto}.bubble{min-height:24px}[contenteditable]{min-width:300px;min-height:30px}button{min-width:40px;min-height:30px}</style>
<div id="column-left"><div class="sidebar-header">Telegram</div><div class="chatlist">Чаты</div></div><div class="chat-info"><span class="peer-title">Кафе</span></div>
<div class="bubbles"><div class="bubbles-inner"></div></div><div class="chat-input"><div class="input-message-input" contenteditable="true"></div><button class="btn-send">&gt;</button></div>
<script>const box=document.querySelector('.bubbles'),inn=document.querySelector('.bubbles-inner');let from=60;window.loads=(window.loads||0)+1;
const html=(i,own,t)=>'<div class="bubble '+(own?'is-out is-read':'is-in')+'" data-timestamp="'+(${T0}+i*60)+'"><div class="message">'+t+'<span class="time"><span class="time-inner">12:'+String(i%60).padStart(2,'0')+'</span></span></div></div>';
const part=(a,b)=>{let o='';for(let i=a;i<b;i++)o+=html(i,i%3===0,i%10===1?'ок':'сообщение '+i);return o};
inn.innerHTML=part(60,90);box.scrollTop=1e6;window.add=(t,own)=>inn.insertAdjacentHTML('beforeend',html(90,own,t));
box.addEventListener('scroll',()=>{if(box.scrollTop<20&&from>0){const a=from-30,b=from;from=a;setTimeout(()=>inn.insertAdjacentHTML('afterbegin',part(a,b)),300)}});
document.querySelector('.btn-send').onclick=()=>{const c=document.querySelector('[contenteditable]');add(c.innerText,true);c.innerHTML=''};</script>`;
const page = await m.__test.page('tg');
let opened = 0, peer = 0;
page.on('Fetch.requestPaused', (e) => { if (e.resourceType === 'Document') opened++; page.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body: Buffer.from(e.resourceType === 'Document' ? PAGE.replace('<script>', `<script>window.appImManager={chat:{peerId:${peer}}};`) : '').toString('base64') }).catch(() => {}); });
await page.send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
try {
  assert.equal(await m.peekChat('tg', 'cafe_test'), null, 'чат не открыт — смотреть некуда');
  let r = await m.readChat('tg', 'cafe_test');
  assert.equal(r.items.length, 30); assert.equal(r.items[0].at, (T0 + 60 * 60) * 1000); assert.equal(r.items[0].clock, '12:00'); assert.equal(r.items[0].read, true);
  const was = opened;
  await page.evaluate(`add('А сколько стоит?', false)`);
  r = await m.peekChat('tg', 'cafe_test');
  assert.equal(r.items.at(-1).text, 'А сколько стоит?'); assert.equal(opened, was, 'страницу не перезагружали');
  assert.equal(await m.peekChat('tg', 'other_cafe'), null, 'чужой чат не подсовываем');
  await page.evaluate(`document.querySelector('.peer-title').textContent='Другие'`);
  assert.equal(await m.peekChat('tg', 'cafe_test'), null, 'в окне открыли другой чат');
  console.log('PASS новые сообщения без перезагрузки');
  // по адресу канал (номер чата с минусом), даже если поле ввода есть: не читаем и не пишем
  peer = -1001234567890;
  assert.deepEqual(await m.readChat('tg', 'cafe_news'), { status: 'channel' });
  await assert.rejects(m.sendMessage('tg', 'cafe_news', 'Здравствуйте!'), (e) => e.code === 'channel' && !e.sent);
  assert.equal(await page.evaluate(`document.querySelectorAll('.is-out').length + '|' + document.querySelector('[contenteditable]').innerText`), '10|', 'в канал ничего не ушло');
  peer = 1234567;
  assert.equal((await m.readChat('tg', 'cafe_test')).chat, '1234567');
  console.log('PASS канал не человек: не читаем и не пишем');
  r = await m.readChat('tg', 'cafe_test', { deep: true });
  assert.equal(r.older.length, 90); assert.equal(r.full, true);
  assert.deepEqual(r.older.map((x) => x.at), Array.from({ length: 90 }, (_, i) => (T0 + i * 60) * 1000), 'по порядку, без повторов и пропусков');
  assert.equal(await m.peekChat('tg', 'cafe_test'), null, 'после прокрутки чат откроется заново');
  console.log('PASS вся история');
  const s = await m.sendMessage('tg', 'cafe_test', 'Визитка 4 990 ₽');
  assert.equal(s.verified, true);
  assert.equal((await m.peekChat('tg', 'cafe_test')).items.at(-1).text, 'Визитка 4 990 ₽');
  console.log('PASS отправка, чат остаётся открытым');
} finally {
  await cdp.closeBrowser(); await cdp.sleep(400);
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
}
process.exit(0);
