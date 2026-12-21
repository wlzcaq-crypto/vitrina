import { closeTestEdge } from './close-test-edge.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'vitrina-queue-edge-'));
const data=path.join(temp,'data'); await fs.mkdir(data);
process.env.VITRINA_DATA_DIR=data;
process.env.VITRINA_APP_DIR=root;
// The real db loader must not invent an empty hub secret or touch a user's folder.
await fs.writeFile(path.join(data,'db.json'),JSON.stringify({leads:{fixtureA:{id:'fixtureA',name:'Тестовый салон',status:'new',contacts:{telegram:'https://t.me/fixtureOnlyone',phones:[]},touches:[]}},settings:{autoPublish:false,tgBot:false,discordRpc:false,outreach:{logged:{tg:1},autoCheck:false,watch:false,from:0,to:24}},blacklist:[]}));
let calls=0,fakeRun=0;const apiCalls=[];let liveSocket,edge,server,backend;
try{
  const reserve=net.createServer();
  await new Promise((ok,no)=>{reserve.on('error',no);reserve.listen(0,'127.0.0.1',ok)});
  const portB=reserve.address().port;await new Promise(ok=>reserve.close(ok));
  const driver="const {ready}=await import('./server.js'); await ready;console.log('FIXTURE_READY');";
  backend=spawn(process.execPath,['--input-type=module','-e',driver],{cwd:root,windowsHide:true,env:{...process.env,VITRINA_OFFLINE:'1',VITRINA_NO_UPDATES:'1',VITRINA_NO_TERMS:'1',VITRINA_APP:'1',VITRINA_REVIEW:'1',NO_OPEN:'1',PORT:String(portB)},stdio:['ignore','pipe','pipe']});
  let backendOut='', backendErr='';
  backend.stdout.setEncoding('utf8');backend.stderr.setEncoding('utf8');
  backend.stdout.on('data',x=>{backendOut+=x;calls=backendOut.split('MOCK_PHOTO_ONCE').length-1});
  backend.stderr.on('data',x=>backendErr=(backendErr+x).slice(-2000));
  for(let i=0;!backendOut.includes('FIXTURE_READY');i++){if(i>=100||backend.exitCode!==null)throw Error('Fixture backend start failed. '+backendErr);await wait(60)}
  const source=await fs.readFile(path.join(root,'public','index.html'),'utf8');
  const css=[...source.matchAll(/href="(\/css\/[^"]+\.css)"/g)].map(m=>'<link rel="stylesheet" href="'+m[1]+'">').join('');
  const html='<!doctype html><meta charset="utf-8">'+css+'<div id="modal-root"></div><div id="toasts"></div><div id="settings"></div><button id="review">Предварительный просмотр</button><script type="module">import {state} from "/js/state.js";import {mountOutreachCard,outreachCardHtml,bulkSend} from "/js/outreach.js"; document.querySelector("#settings").innerHTML=outreachCardHtml();state.settings={};await mountOutreachCard(document.body);document.querySelector("#review").onclick=()=>bulkSend(["fixtureA"]);</script>';
  server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(url.pathname==='/api/outreach/send/stop'||(fakeRun&&url.pathname==='/api/outreach')){
        if(url.pathname.endsWith('stop')){await wait(400);fakeRun=0}
        const r=await(await fetch('http://127.0.0.1:'+portB+'/api/outreach')).json();if(fakeRun)Object.assign(r.send,{running:true,total:3,sent:1,left:2,step:'MAX: отправляю'});
        res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(r));
      }
      if(['/api/outreach','/api/outreach/settings','/api/outreach/send/plan','/api/leads/fixtureA/queue-draft-preview'].includes(url.pathname)){
        apiCalls.push(url.pathname);const parts=[];for await(const chunk of req)parts.push(chunk);
        const r=await fetch('http://127.0.0.1:'+portB+url.pathname+url.search,{method:req.method,
          ...(parts.length?{headers:{'content-type':'application/json'},body:Buffer.concat(parts)}:{})});
        const text=await r.text();assert.ok(!text.includes('fixture-only'),'a fixture credential was exposed by the UI endpoint');
        res.writeHead(r.status,{'content-type':'application/json'});return res.end(text);
      }
      if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html;charset=utf-8'});return res.end(html)}
      if(!/^\/(js|css)\/[a-z0-9-]+\.(js|css)$/.test(url.pathname)){res.writeHead(404);return res.end()}
      res.writeHead(200,{'content-type':url.pathname.endsWith('.js')?'application/javascript':'text/css'});res.end(await fs.readFile(path.join(root,'public',url.pathname.slice(1))));
    }catch(e){if(!res.headersSent)res.writeHead(500);res.end('fixture error: '+e.message)}
  });
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
  const profile=path.join(temp,'edge');await fs.mkdir(profile);
  const browser=process.env.VITRINA_TEST_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  edge=spawn(browser,['--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,
    '--no-first-run','--disable-extensions','--disable-component-update','--disable-sync','--disable-background-networking','--disable-default-apps','--no-default-browser-check',
    '--disable-breakpad','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1','about:blank'],{windowsHide:true,stdio:'ignore'});
  let launchError;edge.on('error',e=>launchError=e);
  async function until(f){const end=Date.now()+10000;let last;while(Date.now()<end){if(launchError)throw launchError;try{const v=await f();if(v)return v}catch(e){last=e}await wait(60)}throw last||Error('fixture UI timed out')}
  const port=await until(async()=>Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
  const tab=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
  const ws=liveSocket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  let id=0;const pending=new Map();ws.addEventListener('message',e=>{const d=JSON.parse(e.data),p=pending.get(d.id);if(p){clearTimeout(p.timer);pending.delete(d.id);d.error?p.no(Error(d.error.message)):p.ok(d.result)}});
  function cdp(method,params={}){return new Promise((ok,no)=>{const seq=++id,timer=setTimeout(()=>{pending.delete(seq);no(Error('CDP timeout '+method))},6000);pending.set(seq,{ok,no,timer});ws.send(JSON.stringify({id:seq,method,params}))})}
  async function run(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
  await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/#/crm'});
  await until(()=>run("!!document.querySelector('#oa-variant')"));
  const at=s=>'document.querySelector('+JSON.stringify(s)+')';
  assert.equal(await run(at('#oa-variant')+'.value'),'rotate');
  await run("const v=document.querySelector('#oa-variant');v.value='mix';v.dispatchEvent(new Event('change',{bubbles:true}));");
  await until(()=>apiCalls.includes('/api/outreach/settings'));
  await until(()=>run(at('#oa-variant')+".value==='mix'"));
  await run("for(const [k,x] of [['bevery',3],['bmin',2],['bmax',4]]){const e=document.querySelector('#oa-'+k);e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))}");
  await until(async()=>{const o=(await(await fetch('http://127.0.0.1:'+portB+'/api/outreach')).json()).settings;return o.breakEvery===3&&o.breakMin===2&&o.breakMax===4});
  await until(()=>run("document.body.textContent.includes('каждые 3 сообщ. перерыв 2–4 мин')"));
  const shot=process.env.VITRINA_TEST_SHOT;if(shot){await run("document.querySelector('#oa-bevery').scrollIntoView({block:'center'})");await fs.writeFile(shot,Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'))}
  fakeRun=1;await run("import('/js/outreach.js').then(m=>m.refreshOutreach())");
  await until(()=>run(at('[data-oa=stop]')+"?.textContent==='Остановить'"));
  await run(at('[data-oa=stop]')+'.click()');
  assert.equal(await run(at('[data-oa=stop]')+'.textContent'),'Останавливаю…');assert.equal(await run(at('[data-oa=stop]')+'.disabled'),true);
  await until(()=>run("!document.querySelector('[data-oa=stop]')"));
  console.log('PASS break settings saved from UI; Stop button reacts at once and clears');
  await run(at('#review')+'.click()');
  await until(()=>run("!!document.querySelector('#queue-variant')"));assert.equal(await run(at('#queue-variant')+'.value'),'mix');
  assert.match(await run(at('#queue-variant')+'.textContent'),/Готовое \+ проблема/);
  await run(at('#queue-preview summary')+'.click()');
  await until(()=>run(at('[data-preview]')+".textContent.includes('Готовое + проблема · Тестовый салон')"));
  assert.match(await run(at('[data-preview]')+'.textContent'),/Здравствуйте/);
  await run("const v2=document.querySelector('#queue-variant');v2.value='problem';v2.dispatchEvent(new Event('change',{bubbles:true}));");
  await until(()=>run("!document.querySelector('#queue-preview').open"));
  await run(at('#queue-preview summary')+'.click()');await until(()=>run(at('[data-preview]')+".textContent.includes('Проблема · Тестовый салон')"));
  assert(!apiCalls.some(x=>x.endsWith('/start')||x.endsWith('/one')));assert.equal(apiCalls.filter(x=>x.endsWith('/queue-draft-preview')).length,2);
  console.log('PASS Edge: original Settings dropdown saved mix; batch modal inherited mix; expanded actual local preview for mix and problem; two preview reads and zero start/send; no external traffic.');
  await cdp('Browser.close').catch(()=>{});
}finally{
  if(backend && backend.exitCode===null){const p=new Promise(r=>backend.once('exit',r));backend.kill();await Promise.race([p,wait(2000)])}
  if(liveSocket && liveSocket.readyState===1)liveSocket.close();
  if(edge && edge.exitCode===null){const p=new Promise(r=>edge.once('exit',r));edge.kill();await Promise.race([p,wait(2000)])}
  closeTestEdge(temp);
  if(server)await new Promise(ok=>{server.close(ok);server.closeAllConnections()});
  // Delete only the mkdtemp owned by this invocation, never an externally supplied path.
  assert.equal(path.dirname(temp),os.tmpdir());assert.match(path.basename(temp),/^vitrina-queue-edge-[A-Za-z0-9]+$/);
  await fs.rm(temp,{recursive:true,force:true,maxRetries:8,retryDelay:150});
}
