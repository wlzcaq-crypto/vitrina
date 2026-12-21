// Local DOM regression for selection in the real CRM grid. Synthetic state; never starts the backend.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { buildXlsx } from '../lib/xlsx.js';
import { spawn } from 'node:child_process';
const root=new URL('../public/',import.meta.url);
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'vitrina-crm-dom-'));
const tests=async()=>{
  try{
    const {state}=await import('/js/state.js'), {mountCrm}=await import('/js/crm.js');
    state.settings={};state.statuses=[{id:'new',name:'New'}];state.kinds={beauty:'Beauty',food:'Food'};
    for(const [id,name,kind] of [['one','Cedar','beauty'],['two','Cotton','food']])
      state.leads.set(id,{id,name,kind,status:'new',contacts:{},rubrics:[],presence:'nothing',potential:10,rating:5,reviews:1,createdAt:Date.now()});
    state.prefs.crmMode='table';
    mountCrm(document.querySelector('main'));
    document.querySelector('[data-act=sel-all-t]').click();
    const picked=()=>(state.selection()||[]).sort().join(',');
    if(picked()!=='one,two')throw Error('initial selection: '+picked());
    const q=document.querySelector('[data-f=q]');q.value='Cedar';q.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(r=>setTimeout(r,350));
    if(picked()!=='one')throw Error('hidden records remain selected: '+picked());
    if(!document.querySelector('[data-selbar]').textContent.includes('1'))throw Error('selection counter not updated');
    document.querySelector('[data-act=b-xlsx]').click();
    q.value='missing';q.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(r=>setTimeout(r,350));
    if(picked()!==''||!document.querySelector('[data-selbar]').hidden)throw Error('empty result still has bulk actions');
    const {mountStats}=await import('/js/stats.js');
    for(const [id,rate,paid] of [['one','100','100'], ['two','50','50']]) {
      state.leads.get(id).deal={support:rate,payments:[{kind:'support',amount:paid,at:Date.now()}]};
    }
    const stats=document.createElement('section');document.body.append(stats);mountStats(stats);
    const tile=stats.querySelectorAll('.st-tile')[3];
    if(tile.querySelector('b').textContent.replace(/\D/g,'') !== '150' || !tile.querySelector('small').textContent.includes('150'))
      throw Error('stats amounts not summed numerically: '+tile.textContent);
    document.getElementById('qa-result').textContent='PASS';
  }catch(e){document.getElementById('qa-result').textContent='FAIL: '+e.message}finally{await fetch('/qa-result',{method:'POST',body:document.getElementById('qa-result').textContent})}
};
const html='<!doctype html><meta charset="utf-8"><main></main><pre id="qa-result">Pending</pre><script type="module">('+tests.toString()+')()</script>';
let verdict='', exportIds=null;
const expectedFile=buildXlsx({sheet:'QA',columns:[{title:'Name'}],rows:[['Cedar']]});
const downloads=path.join(profile,'qa-downloads');await fs.mkdir(downloads);
const local=http.createServer(async(req,res)=>{
  const {pathname}=new URL(req.url,'http://127.0.0.1');
  res.setHeader('content-security-policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:");
  if(pathname==='/api/export.xlsx' && req.method==='POST'){
    let b='';for await(const chunk of req)b+=chunk;exportIds=JSON.parse(b).ids;
    res.writeHead(200,{'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','content-disposition':'attachment; filename="vitrina-2026-01-01.xlsx"'});res.end(expectedFile);return;
  }
  if(pathname==='/qa-result'&&req.method==='POST'){for await(const chunk of req)verdict+=chunk;res.end();return}
  if(pathname==='/'){res.setHeader('content-type','text/html;charset=utf-8');res.end(html);return}
  if(!/^\/js\/[\w.-]+\.js$/.test(pathname)){res.writeHead(404);res.end();return}
  try{const b=await fs.readFile(new URL(pathname.slice(1),root));res.setHeader('content-type','text/javascript;charset=utf-8');res.end(b)}catch{res.writeHead(404);res.end()}
});
await new Promise(r=>local.listen(0,'127.0.0.1',r));
let browser, ws;
try {
  const edge=process.env.VITRINA_TEST_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  browser=spawn(edge,['--user-data-dir='+profile,'--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update','--no-default-browser-check','--no-first-run','--disable-default-apps','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--window-size=1280,800','about:blank'],{windowsHide:true,stdio:'ignore'});
  async function until(f){const stop=Date.now()+14000;while(Date.now()<stop){try{const v=await f();if(v)return v}catch{}await new Promise(r=>setTimeout(r,75))}throw Error('Local browser test timed out')}
  const dp=await until(async()=>Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]));
  const tab=await until(async()=>(await (await fetch('http://127.0.0.1:'+dp+'/json/list')).json()).find(x=>x.type==='page'));
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  const dl= new Promise((ok,no)=>{const timeout=setTimeout(()=>no(Error('download setup timed out')),5000);const ack=e=>{const m=JSON.parse(e.data);if(m.id!==3)return;ws.removeEventListener('message',ack);clearTimeout(timeout);m.error?no(Error(m.error.message)):ok()};ws.addEventListener('message',ack)});
  ws.send(JSON.stringify({id:3,method:'Browser.setDownloadBehavior',params:{behavior:'allow',downloadPath:downloads}}));await dl;
  ws.send(JSON.stringify({id:1,method:'Page.navigate',params:{url:'http://127.0.0.1:'+local.address().port}}));
  await until(()=>verdict);
  assert.equal(verdict,'PASS');
  assert.deepEqual(exportIds,['one']);
  const downloaded=await until(async()=>await fs.readFile(path.join(downloads,'vitrina-2026-01-01.xlsx')));assert.deepEqual(downloaded,expectedFile);
  console.log('PASS Edge: selected download wrote a byte-identical .xlsx with the expected name and sent only the visible ID.');
  console.log('PASS statistics: two legacy string payments and subscription rates of 100 + 50 show 150 in each total.');
  console.log('PASS Edge: select 2 rows, filter down to 1, empty results contain no selected IDs or bulk bar.');
}finally{
  if(ws?.readyState===WebSocket.OPEN){ws.send(JSON.stringify({id:2,method:'Browser.close'}));await Promise.race([new Promise(r=>ws.addEventListener('close',r,{once:true})),new Promise(r=>setTimeout(r,1000))]);ws.close()}
  if(browser?.exitCode===null){browser.kill();await Promise.race([new Promise(r=>browser.once('exit',r)),new Promise(r=>setTimeout(r,1000))])}
  await new Promise(r=>local.close(r));
  await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
