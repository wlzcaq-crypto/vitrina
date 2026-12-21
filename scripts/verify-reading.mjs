// Чтение переписок и проверка доставки на локальных копиях вёрстки (сняты с живых страниц 22.12.2026, тексты вымышленные).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrina-read-'));
process.env.VITRINA_BROWSER_PROFILE = path.join(tmp, 'profile'); process.env.VITRINA_DATA_DIR = tmp; process.env.VITRINA_OFFLINE = '1';
const cdp = await import('../lib/browser/cdp.js');
const m = await import('../lib/messengers.js');
const tg = (body, net = '') => `<div id="column-left"><div class="sidebar-header">${net}</div></div><div class="bubbles"><div class="bubbles-inner">${body}</div></div><button class="btn-icon"><span class="tgico">\uE956</span></button><div contenteditable="true">x</div>`;
const b = (cls, t) => `<div class="bubble ${cls}"><div class="bubble-content"><div class="message">${t}<span class="time"><span class="time-inner">23:19</span></span></div></div></div>`;
const empty = '<div class="bubble service empty-bubble-placeholder"><span>No messages here yet...</span></div>';
const vk = (out, t) => `<div class="ConvoStack ${out ? 'ConvoStack--out' : ''}"><div class="ConvoHistory__messageBlock"><span data-testid="vkme_message_text"><span class="MessageText">${t}</span></span><span class="date">23:56</span></div></div>`;
const wa = (cls, t, icon = '') => `<div class="${cls}"><div class="copyable-text"><span class="selectable-text"><span>${t}</span></span></div><span>12:00</span>${icon && `<span data-icon="${icon}">i</span>`}</div>`;
const pages = {
  tgempty: tg(empty), tgoffline: tg(empty, 'Waiting for network...'), tgnone: tg(''),
  tgtalk: tg(b('is-out is-read', 'Здравствуйте!<br>Сделал сайт') + b('is-in', 'Нет. Спасибо <img alt="🙂">') + '<div class="bubble is-in sticker-message"><div class="media-sticker-wrapper"></div></div>'),
  tglost: tg(b('is-out is-error', 'Проверка доставки')), tgsent: tg(b('is-out is-sent', 'Проверка доставки')),
  // сначала «часики», через 2 секунды отправлено; второй вариант — отказ
  tgslow: tg(b('is-out is-sending', 'Проверка доставки')) + `<script>setTimeout(()=>{document.querySelector('.is-out').className='bubble is-out is-sent'},2000)</script>`,
  tgreject: tg(b('is-out is-sent', 'Проверка доставки')) + `<script>setTimeout(()=>{document.querySelector('.is-out').className='bubble is-out is-error'},900)</script>`,
  vkpage: '<h1>Сообщество</h1><button>Подписаться</button><p>5,0 · 3 отзыва</p><div style="position:fixed;bottom:0;right:0;width:400px" contenteditable="true">x</div>',
  vktalk: '<div class="ConvoHistory">' + vk(0, 'Какие окна вас интересуют?') + vk(1, 'Здравствуйте! Сделал сайт') + vk(0, 'Добро пожаловать!<br>Мы скоро ответим Вам') + '</div>',
  watalk: '<div id="main">' + wa('message-out', 'Сделал сайт', 'msg-dblcheck') + wa('message-in', 'Не надо') + wa('message-out', 'Понял', 'msg-check') + '</div>',
};
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end('<!doctype html><meta charset="utf-8">' + (pages[q.url.slice(1)] || '')); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const page = await cdp.newPage();
const open = async (n) => { await page.navigate(`http://127.0.0.1:${srv.address().port}/${n}`, { waitUntil: 'load' }); return page; };
const read = async (n) => (await open(n)).evaluate(m.__test.JS_READ);
let r = await read('tgempty'); assert.deepEqual([r.items.length, r.empty], [0, true], 'пустой чат — это пусто, а не значок кнопки');
assert.equal(await read('tgoffline'), null, 'без связи пустому чату не верим'); assert.equal(await read('tgnone'), null);
r = await read('tgtalk'); assert.deepEqual(r.items.map((x) => [x.side, x.text]), [['out', 'Здравствуйте!\nСделал сайт'], ['in', 'Нет. Спасибо 🙂'], ['in', '[стикер]']]);
assert.equal(await read('vkpage'), null, 'страница сообщества — не переписка');
r = await read('vktalk'); assert.deepEqual(r.items.map((x) => [x.side, x.text]), [['in', 'Какие окна вас интересуют?'], ['out', 'Здравствуйте! Сделал сайт'], ['in', 'Добро пожаловать!\nМы скоро ответим Вам']]);
r = await read('watalk'); assert.deepEqual(r.items.map((x) => [x.side, x.text, x.lost]), [['out', 'Сделал сайт', false], ['in', 'Не надо', undefined], ['out', 'Понял', true]]);
console.log('PASS чтение: Telegram, VK, WhatsApp');
const T = 'Проверка доставки';
const sent = async (n) => m.__test.ensureSent(await open(n), 'tg', T).then((v) => v, (e) => e.code);
assert.equal(await sent('tgsent'), true); assert.equal(await sent('tglost'), 'undelivered'); assert.equal(await sent('tgslow'), true, 'дождались часиков');
assert.equal(await sent('tgreject'), 'undelivered', 'отказ пришёл чуть позже');
console.log('PASS доставка: дошло, отказ, часики');
await cdp.closeBrowser(); srv.close(); srv.closeAllConnections(); await cdp.sleep(400);
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
process.exit(0);
