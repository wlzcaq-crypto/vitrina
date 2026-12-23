import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {hubFiles} from '../lib/hubsrc.js';
import {botDraftPack,DRAFT_LABELS,saveLocalDraft} from '../lib/bot-draft-pack.js';
import {draftScreen} from '../lib/bot-draft-view.js';
import * as relay from '../lib/hubrelay.js';
const req=createRequire(import.meta.url);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vitrina-bot-fixture-'));
process.env.VITRINA_DATA_DIR=tmp;
const {snapshot,tgbotApi}=await import('../lib/tgbot.js'),store=await import('../lib/store.js');
const now=Date.now(), addr='https://demo-vitrina-test.vercel.app', secret='test-credential-only';
const lead={id:'a1234567',name:'Тест <Карточка> & «Ё»',city:'Тестовый город',contacts:{},status:'work',presence:'nothing',pinned:true,demo:{slug:'test',publishedUrl:addr,publicLink:{url:addr,verifiedAt:now,deploymentId:'dpl_synthetic'}},touches:[{at:now,variant:'demo'}],goods:[],updatedAt:now,source:'manual'};
const cfg={caseWork:'Вымышленный проект',shortMsg:true,openaiKey:'SECRET_MARKER_NEVER'};
const saved=('🟢 <шаг & действие>\n\n').repeat(235)+'Конец 👍';
const manual={...lead,tgDrafts:{mix:saved,unexpected:'DO_NOT_COPY'}};
const card=snapshot(manual,cfg,now,true);
const hash=crypto.createHash('sha256').update(secret+':tg').digest('hex');
const res=(j,status=200)=>({ok:status===200,status,json:async()=>j});
const readText = s => s.match(/<code>([\s\S]*?)<\/code>/)?.[1]?.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
test('Ready pack: all six relevant variants and seventeen reply texts, no private fields or notes',()=>{
 const p=card.lc.dr;assert.equal(Object.keys(p).length,23);for(const k of Object.keys(DRAFT_LABELS)) assert.ok(p[k]);
 assert.equal(p.mix,saved);assert.equal(card.lc.du,addr);assert.equal(card.li.pi,1);
 assert.ok(!JSON.stringify(p).includes('DO_NOT_COPY')); assert.ok(!JSON.stringify(p).includes('SECRET_MARKER_NEVER'));});
test('No bluff: legacy URL proof and unavailable variants; no draft data sent to older hub',()=>{
 const l={...lead,demo:{publishedUrl:'https://synthetic.invalid/secret-deploy'},touches:[]};
 const c=snapshot(l,{},now,true);assert.ok(!c.lc.du&&!c.lc.d&&!c.li.d);assert.ok(!JSON.stringify(c.lc.dr).includes('secret-deploy'));assert.ok(!c.lc.dr.case&&!c.lc.dr.followup);
 assert.ok(!snapshot(manual,cfg,now,false).lc.dr);assert.deepEqual(botDraftPack({...lead,blocked:true}),{});
});
test('Desktop explicit save route: preserves text, rejects bad keys, bounds, missing card; no network',async()=>{
 const l=store.addLead({...lead,id:'testing'}), orig=globalThis.fetch;
 globalThis.fetch=()=>{throw Error('Network forbidden')};
 try{
  async function save(b){let result;await tgbotApi({method:'POST'},{},new URL('http://127.0.0.1/api/tgbot/draft'),{readBody:async()=>b,json:(_r,status,value)=>result={status,value}});return result;}
  assert.equal((await save({id:l.id,variant:'demo',text:saved})).status,200);assert.equal(store.getLead(l.id).tgDrafts.demo,saved);
  assert.equal((await save({id:l.id,variant:'__proto__',text:'not valid'})).status,400);
  assert.equal((await save({id:l.id,variant:'demo',text:'a'.repeat(12001)})).status,400);
  assert.equal((await save({id:'missing',variant:'auto',text:'text'})).status,404);
  assert.equal((await save({id:l.id,variant:'demo',text:''})).status,200);
  assert.deepEqual(store.getLead(l.id).tgDrafts,{});
 }finally{globalThis.fetch=orig;}
});
const program=hubFiles().find(x=>x.file==='api/tg.js').data;
function harness({alive=false,old=false,copyUnsupported=false}={}){
 const calls=[],writes=[], reads=[];
 const fakeRedis=async cs=>cs.map(([cmd,k,field,...rest])=>{
   if(cmd==='LRANGE')return [];if(cmd==='LLEN')return 0;
   if(cmd==='GET')return k==='pc'?(alive?'1':null):k==='pcAt'||k==='draftSnapshotAt'?now:null;
   if(cmd==='HGET'&&k==='cfg')return ({tgToken:'fake',tgChat:'42',tz:'UTC'})[field]||null;
   if(cmd==='HGET'&&k==='lc'){reads.push(field);return field===lead.id?JSON.stringify(old?{n:'Старая карточка'}:card.lc):null;}
   if(cmd==='HGETALL'&&k==='li')return [lead.id,JSON.stringify(card.li)];
   writes.push([cmd,k,field,...rest]);return 1;
 });
 const H={redis:fakeRedis,body:async r=>r.body,send:(r,status,j)=>{r.status=status;r.j=j;},TG:'https://fake.invalid'};
 const ctx={require:n=>n==='../lib/hub.js'?H:n==='crypto'?req('node:crypto'):(()=>{throw Error('unexpected require')})(),module:{exports:{}},Buffer,console,process:{env:{HUB_SECRET:secret}},fetch:async(url,opt)=>{
   assert.ok(url.startsWith('https://fake.invalid/botfake/')); const m=url.split('/').pop(),v=JSON.parse(opt.body);calls.push({m,v});
   if(copyUnsupported&&JSON.stringify(v.reply_markup).includes('copy_text'))return res({ok:false,error_code:400,description:'invalid button'});
   return res({ok:true,result:{message_id:7}});
 }};
 vm.runInNewContext(program,ctx);
 async function send(data,extra={},customSecret=hash){calls.length=0;writes.length=0;reads.length=0;const r={},q={id:'q',from:{id:42},message:{message_id:3,chat:{id:42,type:'private'}},data,...extra};await ctx.module.exports({method:'POST',body:{callback_query:q},headers:{'x-telegram-bot-api-secret-token':customSecret}},r);return r;}
 return {send,calls,writes,reads,shown:()=>calls.find(x=>['sendMessage','editMessageText'].includes(x.m))?.v};
}
test('Serialized production webhook while PC off: full linked UI, read-only, long text exact, back and replies',async()=>{
 const h=harness(); assert.equal((await h.send('l:'+lead.id)).status,200);const row=h.shown().reply_markup.inline_keyboard.flat();
 assert.ok(row.some(b=>b.callback_data==='bm:'+lead.id));assert.ok(row.some(b=>b.url===addr+'#v-owner'));
 await h.send('bm:'+lead.id);let out=h.shown();assert.match(out.text,/Офлайн-копия/);
 for(const label of ['Покажу готовое','Готовое + проблема','Проблема','Автоматизация','Опыт','Напоминание']) assert.ok(out.reply_markup.inline_keyboard.flat().some(b=>b.text===label));
 assert.equal(h.writes.length,0);
 let body='',cb='bd:'+lead.id+':mix:0'; for(let i=0;cb&&i<8;i++){await h.send(cb);out=h.shown();body+=readText(out.text);assert.ok(out.text.includes('&lt;'));assert.ok(!out.text.includes('<шаг'));assert.ok(out.text.replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt);/g,'&').length<=4096);cb=out.reply_markup.inline_keyboard.flat().find(b=>b.text==='▶️')?.callback_data;assert.equal(h.writes.length,0);}
 assert.equal(body,saved);
 await h.send('br:'+lead.id+':0');assert.ok(h.shown().reply_markup.inline_keyboard.flat().some(b=>b.text==='Нам не нужен сайт'));
 await h.send('bd:'+lead.id+':r_cost:0');assert.ok(readText(h.shown().text));assert.equal(h.writes.length,0);
 await h.send('bu:'+lead.id);assert.equal(readText(h.shown().text),addr);
 await h.send('L:pinned:0');assert.ok(h.shown().reply_markup.inline_keyboard.flat().some(b=>b.callback_data.includes(lead.id)));
});
test('Old offline buttons, stale/missing snapshots and unsupported copy keys degrade cleanly',async()=>{
 const h=harness({old:true});await h.send('w:'+lead.id);assert.match(h.shown().text,/пока нет/);assert.equal(h.writes.length,0);
 await h.send('bm:missing');assert.match(h.shown().text,/не доступна/);
 const j=harness({copyUnsupported:true});await j.send('bu:'+lead.id);assert.ok(j.calls.some(x=>x.m==='editMessageText'&&!JSON.stringify(x.v).includes('copy_text')&&readText(x.v.text)===addr));
});
test('Only bound owner/private chat and authenticated webhook may read the cached data',async()=>{
 const h=harness();const cb='bd:'+lead.id+':demo:0';for(const extra of [{from:{id:41}},{message:{message_id:3,chat:{id:-22,type:'group'}}},{message:{chat:{id:42,type:'group'}}}]){
 await h.send(cb,extra);assert.equal(h.shown(),undefined);assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 }
 assert.equal((await h.send(cb,{},'incorrect')).status,401);assert.equal(h.shown(),undefined);
});
test('PC on routes into normal desktop callback queue only; offline reads never mark sent',async()=>{const h=harness({alive:true});await h.send('bm:'+lead.id);assert.equal(h.shown(),undefined);assert.equal(h.writes[0][0],'RPUSH');assert.equal(h.writes[0][1],'upd');});
test('Redis sync: bounded batches without DEL-all; failed writes not recorded; retry and deletions tested',async()=>{
 const orig=globalThis.fetch; const calls=[];let fail=true;
 globalThis.fetch=async (url,opt)=>{assert.equal(url,'https://redis-fixture.invalid/pipeline');const cs=JSON.parse(opt.body);calls.push({cs,bytes:Buffer.byteLength(opt.body)});return res(cs.map(x=>x[0]==='HKEYS'?{result:['gone']}:x[0]==='HSET'&&fail?{error:'synthetic'}:{result:1}));};
 try{
 relay.setCreds({url:'https://redis-fixture.invalid',token:'fake'});const rows=Array.from({length:140},(_,i)=>({...card,id:'i'+i}));
 await assert.rejects(relay.syncLeads(rows));assert.ok(!calls.some(x=>x.cs.some(c=>c[0]==='SET'&&c[1]==='draftSnapshotAt')));
 fail=false;calls.length=0;const r=await relay.syncLeads(rows);assert.deepEqual(r,{sent:140,removed:1});assert.ok(calls.every(x=>x.bytes<800*1024));assert.ok(!calls.some(x=>x.cs.some(c=>c[0]==='DEL'&&!c.slice(1).every(k=>k.startsWith('sh:')))));assert.ok(calls.some(x=>x.cs.some(c=>c[0]==='SET'&&c[1]==='draftSnapshotAt')));
 assert.deepEqual(await relay.syncLeads(rows),{sent:0,removed:0});assert.equal((await relay.syncLeads(rows.slice(1))).removed,1);
 }finally{globalThis.fetch=orig;}
});