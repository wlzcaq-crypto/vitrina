// Real Edge DOM + real assistant photo route, synthetic image and provider; no live app/server/user data.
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
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'vitrina-assistant-fixture-'));
const data=path.join(temp,'data'); await fs.mkdir(data);
process.env.VITRINA_DATA_DIR=data;
process.env.VITRINA_APP_DIR=root;
// The real db loader must not invent an empty hub secret or touch a user's folder.
await fs.writeFile(path.join(data,'db.json'),JSON.stringify({settings:{aiProvider:'openai',openaiKey:'fixture-only',autoPublish:false,tgBot:false,discordRpc:false},leads:{},blacklist:[]}));
let calls=0;const apiCalls=[];let liveSocket,edge,server,backend;
try{
  const reserve=net.createServer();
  await new Promise((ok,no)=>{reserve.on('error',no);reserve.listen(0,'127.0.0.1',ok)});
  const portB=reserve.address().port;await new Promise(ok=>reserve.close(ok));
  // Load the unmodified application router + real readBody, with an empty isolated DB.
  // The built-in offline guard stays active for all calls; replace only the chosen fake provider.
  const driver=`import assert from 'node:assert/strict'; const {ready}=await import('./server.js');
    const offline=globalThis.fetch;
    globalThis.fetch=async (u,o)=>{
      if(String(u)!=='https://api.openai.com/v1/chat/completions')return offline(u,o);
      const b=JSON.parse(o.body);assert.equal(b.messages.length,1);assert.equal(o.redirect,'error');
      assert.ok(b.messages[0].content[1].image_url.url.startsWith('data:image/png;base64,'));
      process.stdout.write('MOCK_PHOTO_ONCE\\n');
      return Response.json({choices:[{message:{content:'На синтетическом фото: тест.'}}]});
    };
    await ready;console.log('FIXTURE_READY');`;
  backend=spawn(process.execPath,['--input-type=module','-e',driver],{cwd:root,windowsHide:true,env:{...process.env,VITRINA_OFFLINE:'1',VITRINA_NO_UPDATES:'1',VITRINA_NO_TERMS:'1',VITRINA_APP:'1',VITRINA_REVIEW:'1',NO_OPEN:'1',PORT:String(portB)},stdio:['ignore','pipe','pipe']});
  let backendOut='', backendErr='';
  backend.stdout.setEncoding('utf8');backend.stderr.setEncoding('utf8');
  backend.stdout.on('data',x=>{backendOut+=x;calls=backendOut.split('MOCK_PHOTO_ONCE').length-1});
  backend.stderr.on('data',x=>backendErr=(backendErr+x).slice(-2000));
  for(let i=0;!backendOut.includes('FIXTURE_READY');i++){if(i>=100||backend.exitCode!==null)throw Error('Fixture backend start failed. '+backendErr);await wait(60)}
  const source=await fs.readFile(path.join(root,'public','index.html'),'utf8');
  const css=[...source.matchAll(/href="(\/css\/[^"]+\.css)"/g)].map(m=>'<link rel="stylesheet" href="'+m[1]+'">').join('');
  const html='<!doctype html><meta charset="utf-8">'+css+'<button id="outside">Воронка</button><main id="main-view"></main><div id="toasts"></div><script type="module">import {state} from "/js/state.js";import {initAssistant} from "/js/assistant.js";state.settings={has:{ai:true}};initAssistant();</script>';
  server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(['/api/assistant/info','/api/assistant/photo'].includes(url.pathname)){
        apiCalls.push(url.pathname);const parts=[];for await(const chunk of req)parts.push(chunk);
        const r=await fetch('http://127.0.0.1:'+portB+url.pathname,{method:req.method,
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
  await until(()=>run("!!document.querySelector('.ai-fab')"));
  const at=s=>'document.querySelector('+JSON.stringify(s)+')';
  assert.equal(await run(at('.ai-panel')+'.inert'),true);await run(at('.ai-fab')+'.click()');
  await until(()=>run("document.activeElement.id==='ai-in'"));
  for(const [w,h] of [[320,420],[390,635],[1280,720]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await wait(100);
    const ok=await run(`(()=>{const box=document.querySelector('.ai-panel').getBoundingClientRect(), controls=['#ai-in','#ai-photo','#ai-mic','#ai-send'].map(s=>document.querySelector(s).getBoundingClientRect());return box.left>=0 && box.right<=innerWidth+1&&box.top>=0&&controls.every((r,i)=>r.width>0&&r.left>=box.left&&r.right<=box.right+1&&r.bottom<=box.bottom+1&&(!i||r.left>=controls[i-1].right))})()`);
    assert.equal(ok,true,'composer must fit '+w+'x'+h);
  }
  // Generate a 2px PNG in this page; no personal photograph or microphone is accessed.
  await run(`(async()=>{const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
    const blob=await new Promise(r=>canvas.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'synthetic-private-name.png',{type:'image/png'}));
    const el=document.querySelector('#ai-photo-file');el.files=dt.files;el.dispatchEvent(new Event('change'));
    return !!document.querySelector('#ai-photo-row img').src})()`);
  assert.equal(await run(at('#ai-photo-row')+'.hidden'),false);assert.equal(calls,0);
  await run(at('#ai-in')+".value='Прочитай тест';"+at('#ai-send')+'.click()');
  await until(()=>run(at('#ai-list')+".textContent.includes('На синтетическом фото')"));
  assert.equal(calls,1);assert.deepEqual(apiCalls,['/api/assistant/info','/api/assistant/photo']);
  assert.equal(await run(at('#ai-photo-row')+'.hidden'),true);
  const history=await run("localStorage.getItem('vitrina.chat')");assert.match(history,/Прочитай тест/);assert.doesNotMatch(history,/synthetic-private-name|data:image|iVBOR/i);
  await run(at('#ai-photo')+".focus();"+at('#ai-photo')+".dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.equal(await run(at('.ai-panel')+".inert && document.activeElement.matches('.ai-fab')"),true);
  console.log('PASS Edge: 320/390/1280 layout, photo explicit send + real local API + mocked provider, text-only history, Escape focus. No audio or external network.');
  await cdp('Browser.close').catch(()=>{});
}finally{
  if(backend && backend.exitCode===null){const p=new Promise(r=>backend.once('exit',r));backend.kill();await Promise.race([p,wait(2000)])}
  if(liveSocket && liveSocket.readyState===1)liveSocket.close();
  if(edge && edge.exitCode===null){const p=new Promise(r=>edge.once('exit',r));edge.kill();await Promise.race([p,wait(2000)])}
  if(server)await new Promise(ok=>{server.close(ok);server.closeAllConnections()});
  // Delete only the mkdtemp owned by this invocation, never an externally supplied path.
  assert.equal(path.dirname(temp),os.tmpdir());assert.match(path.basename(temp),/^vitrina-assistant-fixture-[A-Za-z0-9]+$/);
  await fs.rm(temp,{recursive:true,force:true,maxRetries:8,retryDelay:150});
}
