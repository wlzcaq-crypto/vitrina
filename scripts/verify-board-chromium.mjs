// Real Chromium input against the local review app. Starts isolated empty data and browser profiles.
import { closeTestEdge } from './close-test-edge.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'vitrina-release-qa-board-'));
const edge = process.env.VITRINA_TEST_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function port() {
  const s = net.createServer();
  await new Promise((ok, err) => {s.once('error',err);s.listen(0,'127.0.0.1',ok)});
  const n=s.address().port;
  await new Promise(ok=>s.close(ok)); return n;
}
const p=await port(), q=await port(), base='http://127.0.0.1:'+p, remote='http://127.0.0.1:'+q;
let app, browser, ws;
async function until(get,ms=6000) {
  const deadline=Date.now()+ms; let last;
  while(Date.now()<deadline) {
    try {const x=await get();if(x)return x;} catch(e){last=e}
    await wait(60);
  }
  throw Error('Timed out waiting for fixture state'+(last?': '+last.message:''));
}
async function request(route,body,method='POST') {
  const r=await fetch(base+route,body?{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)}:undefined);
  assert.ok(r.ok,route+' '+r.status); return r.json();
}
try {
  app=spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,env:{...process.env,PORT:String(p),VITRINA_REVIEW:'1', VITRINA_OFFLINE:'1', VITRINA_NO_UPDATES:'1',VITRINA_NO_TERMS:'1',
    VITRINA_APP_DIR:root, VITRINA_DATA_DIR:path.join(fixture,'data')},stdio:'ignore'});
  app.on('error',e=>console.error(e));
  const state=await until(async()=>request('/api/state'));
  assert.equal(state.leads.length,0);
  let sample, second, short;
  for(let n=0;n<16;n++) {
    const row=await request('/api/leads',{name:'Fixture '+n,city:'Offline',address:'Fixture street '+n,kind:'beauty',contacts:{}});
    sample ||= row.id;if(n===1)second=row.id;if(n===15)short=row.id;
  }
  await request('/api/leads/'+short,{status:'demo'},'PATCH');
  browser=spawn(edge,['--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port='+q,'--user-data-dir='+path.join(fixture,'edge'),
    '--no-first-run','--disable-extensions','--disable-component-update','--disable-sync','--disable-background-networking',
    '--disable-default-apps','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    'about:blank'],{windowsHide:true,stdio:'ignore'});
  browser.on('error',e=>console.error(e));
  const tab=await until(async()=>{const r=await fetch(remote+'/json/list');return (await r.json()).find(t=>t.type==='page')});
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true})});
  let id=0; const inflight=new Map(), listeners=new Map();
  ws.addEventListener('message',e=>{
    const d=JSON.parse(e.data);
    if(d.id&&inflight.has(d.id)){const h=inflight.get(d.id);inflight.delete(d.id); d.error?h.reject(Error(JSON.stringify(d.error))):h.resolve(d.result)}
    if(d.method&&listeners.has(d.method)){const h=listeners.get(d.method);listeners.delete(d.method);h(d.params)}
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const seq=++id;
    const timeout=setTimeout(()=>{if(inflight.delete(seq))reject(Error('CDP timeout: '+method))},6000);
    inflight.set(seq,{resolve:v=>{clearTimeout(timeout);resolve(v)},reject:e=>{clearTimeout(timeout);reject(e)}});
    ws.send(JSON.stringify({id:seq,method,params}));
  });
  const event=(method)=>new Promise((resolve,reject)=>{
    const t=setTimeout(()=>{if(listeners.delete(method))reject(Error('No '+method))},5000);
    listeners.set(method,x=>{clearTimeout(t);resolve(x)});
  });
  const run=async expression=>{
    const v=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description||v.exceptionDetails.text);
    return v.result.value;
  };
  const rect=s=>run("(()=>{const e=document.querySelector("+JSON.stringify(s)+");if(!e)return;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}})()");
  const sel=id=>'.mini[data-id="'+id+'"]';
  const column=s=>'.board .col[data-status="'+s+'"]';
  const visible=(id,status)=>run("!!document.querySelector("+JSON.stringify(column(status)+' '+sel(id))+")");
  const wheel=async (x,y,deltaX,deltaY,modifiers=0)=>{await call('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX,deltaY,modifiers});await wait(160)};
  const mouse=async (type,x,y,extra={})=>call('Input.dispatchMouseEvent',{type,x,y,...extra});
  const dragStart=async (id,origin)=>{
    const r=await rect(sel(id)+(origin||''));
    const x=r.left+15, y=r.top+Math.min(20,r.height*.55);
    await mouse('mouseMoved',x,y);
    await mouse('mousePressed',x,y,{button:'left',buttons:1,clickCount:1});
    const intercepted=event('Input.dragIntercepted');
    for(let i=1;i<=5;i++)await mouse('mouseMoved',x+5*i,y+4*i,{button:'left',buttons:1});
    const {data}=await intercepted;
    assert.ok(data.items.some(x=>x.mimeType==='application/x-vitrina-board-card'));
    return data;
  };
  const dragAt=async (x,y,data,drop=false)=>{
    for (const type of drop?['dragOver','drop']:['dragEnter','dragOver']){
      await call('Input.dispatchDragEvent',{type,x,y,data});
    }
    if(drop) await mouse('mouseReleased',x,y,{button:'left',buttons:0,clickCount:1});
  };
  const dragToBlank=async (id,status,origin)=>{
    const r=await rect(column(status));
    assert.ok(r.height > 260, 'lane not stretched: '+JSON.stringify(r));
    const x=r.left+r.width*.5, y=r.bottom-110;
    const data=await dragStart(id,origin);
    const hit=await run('(()=>{const e=document.elementFromPoint('+x+','+y+');return {hit:e?.closest(".col")?.dataset.status, html:e?.outerHTML.slice(0,200), inner:[innerWidth,innerHeight], body:document.body.getBoundingClientRect().toJSON()}})()');
    assert.equal(hit.hit,status,JSON.stringify({x,y,r,hit}));
    assert.equal(await run('!!document.elementFromPoint('+x+','+y+').closest(".mini")'),false);
    await dragAt(x,y,data);
    assert.ok(await run('document.querySelector('+JSON.stringify(column(status))+').classList.contains("over")'));
    await dragAt(x,y,data,true);
    try { await until(()=>visible(id,status)); } catch (e) {
      const hud=await run('document.querySelector("#toasts")?.innerText');
      const appStatus=(await request('/api/state')).leads.find(l=>l.id===id).status;
      throw Error('Drop failed for '+status+': '+JSON.stringify({hud,appStatus,x,y}));
    }
    assert.equal((await request('/api/state')).leads.find(l=>l.id===id).status,status);
  };
  await call('Emulation.setDeviceMetricsOverride',{width:1164,height:805,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:base+'/#/crm'});
  await until(()=>rect('.board .mini'));
  await call('Input.setInterceptDrags',{enabled:true});
  await wait(500);
  const narrow=await rect('.board');
  const box=await rect(column('new')+' .col-b');
  const xy=[box.left+40,box.top+80];
  const scroll=async () => run('(()=>{const b=document.querySelector(".board"), c=b.querySelector(".col-b");return [b.scrollLeft,c.scrollTop,b.scrollWidth-b.clientWidth]})()');
  assert.ok((await scroll())[2]>100);
  await wheel(...xy,0,180);
  const v=await scroll();assert.equal(v[0],0);assert.ok(v[1]>45,'normal wheel must scroll only lane');
  await wheel(...xy,0,-1700);
  assert.equal((await scroll())[1],0);
  await wheel(...xy,24,0);
  assert.ok((await scroll())[0]>0,'native horizontal wheel');
  await run('document.querySelector(".board").scrollLeft=0');
  await wheel(...xy,0,160,8);
  assert.ok((await scroll())[0]>40,'shift wheel should scroll board');
  await run('document.querySelector(".board").scrollLeft=0;document.querySelector(".board").focus()');
  await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  assert.ok((await scroll())[0]>100,'keyboard right should update board scroll');
  await run('document.querySelector(".board").scrollLeft=0');
  await dragToBlank(sample,'work',' .lead-name');
  await wait(380);
  await dragToBlank(second,'demo',' .site');
  // A drag started normally and held at the board edge exposes the offscreen lanes.
  const data=await dragStart(sample);
  await dragAt(narrow.right-4,narrow.bottom-90,data);
  await until(async()=> (await scroll())[0] > 170);
  const target=await rect(column('rejected'));
  await until(async()=>{const r=await rect(column('rejected'));return r.left+60<narrow.right-11});
  const far=await rect(column('rejected'));
  assert.ok(target.left>far.left);
  await dragAt(far.left+60,far.bottom-55,data,true);
  await until(()=>visible(sample,'rejected'));
  await call('Emulation.setDeviceMetricsOverride',{width:1920,height:1000,deviceScaleFactor:1,mobile:false});
  await wait(420);
  const wide=await rect('.board'), right=await rect(column('rejected'));
  assert.equal((await scroll())[2],0,'all lanes fit at full HD');
  assert.ok(right.right <= wide.right);
  await dragToBlank(second,'sent',' .lead-name');
  await run('document.querySelector('+JSON.stringify(sel(second))+').focus()');
  await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await until(()=>run('!!document.querySelector(".drawer.on select[data-act=status]")'));
  await run('(()=>{const s=document.querySelector(".drawer.on select[data-act=status]");s.value="demo";s.dispatchEvent(new Event("change",{bubbles:true}))})()');
  await until(()=>visible(second,'demo'));
  console.log('PASS actual Edge CDP pointer drag: lower blank empty + short lane, original PATCH persistence, edge-scroll & drop in far-right lane, full-HD drag.');
  console.log('PASS wheel: normal vertical lane, lateral deltaX, Shift + wheel, keyboard; all 7 lanes fit at 1920.');
} finally {
  ws?.close();
  browser?.kill();
  closeTestEdge(fixture);
  app?.kill();
}