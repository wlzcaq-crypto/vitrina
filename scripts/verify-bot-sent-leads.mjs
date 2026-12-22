// Synthetic regression for the owner-only sent-leads view. Does not connect to Telegram/Redis.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire,registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import os from 'node:os';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import vm from 'node:vm';
process.env.VITRINA_DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'vitrina-sent-view-'));
const actual=new URL('../lib/tgbot.js',import.meta.url).href;
registerHooks({load(url,ctx,next){const r=next(url,ctx);if(url!==actual)return r;return {...r,source:Buffer.from(r.source).toString('utf8')+'\nexport {handleUpdate as checkOwnerInteraction};\n'};}});
const calls=[];const resp=()=>({ok:true,status:200,json:async()=>({ok:true,result:{message_id:7}})});
const forbid=(url,options)=>{assert.match(String(url),/^https:\/\/fixture\.invalid\/botfixture\//);calls.push({m:url.split('/').pop(),v:JSON.parse(options.body)});return Promise.resolve(resp());};
globalThis.fetch=forbid;
const {snapshot,botSentMask,checkOwnerInteraction}=await import('../lib/tgbot.js'),store=await import('../lib/store.js'),{hubFiles}=await import('../lib/hubsrc.js');
const req=createRequire(import.meta.url);const now=Date.now(),cell=(at,ch,auto=true)=>({at,ch,auto});
const row=(id,status,ts)=>({id,name:'пример '+id,status,city:'Город',contacts:{},updatedAt:now,touches:ts});
const fixtures=[row('a','sent',[]),row('b','replied',[cell(now-40*864e5,'wa+tg')]),row('c','rejected',[cell(now,'max')]),row('d','work',[cell(now,'tg',false)]),row('e','new',[{at:now,auto:true,ch:'failed'}]),row('f','work',[cell(now,'tg'),cell(now,'tg')])];
const boot=Object.fromEntries(fixtures.map(l=>[l.id,snapshot(l,{},now,true).li]));
const shown=()=>calls.find(x=>['sendMessage','editMessageText'].includes(x.m))?.v;
const btns=s=>s?.reply_markup?.inline_keyboard?.flat()??[];
const matches=s=>btns(s).filter(b=>b.callback_data?.startsWith('l:')).map(b=>b.text.match(/пример ([a-f])/)[1]).sort();
test('Mask requires existing positive automatic delivery trace, not just status, username, failed or manual touches',()=>{
 assert.deepEqual(fixtures.map(botSentMask),[0,3,1,0,0,3]);assert.equal(botSentMask({touches:[cell(0,'tg')]}),0);
 assert.equal(boot.b.au,3);assert.equal(boot.a.au,0);assert.equal(snapshot(fixtures[1],{},now,false).li.au,undefined);
 assert.ok(!('ch' in boot.b));assert.ok(!('auto' in boot.b));});
const config={tgToken:'fixture',tgOwner:'42',tgApi:'https://fixture.invalid'};store.updateSettings(config);
for(const l of fixtures){const actual=store.addLead(l);store.patchLead(actual.id,{touches:l.touches,status:l.status});}
const query=(cb,extra={})=>({id:'cb',data:cb,from:{id:42},message:{message_id:7,chat:{id:42,type:'private'}},...extra});
test('Online owner main menu and both tabs render and page via actual callback dispatch; outsider blocked',async()=>{
 calls.length=0;await checkOwnerInteraction({callback_query:query('mb')});assert.ok(btns(shown()).some(b=>b.callback_data==='L:autotg:0'));
 for(const [f,want] of [['autotg',['b','f']],['autoall',['b','c','f']]]){calls.length=0;await checkOwnerInteraction({callback_query:query('L:'+f+':0')});assert.deepEqual(matches(shown()),want);assert.match(shown().text,/не папка личных чатов/);}
 calls.length=0;await checkOwnerInteraction({callback_query:query('L:autotg:0',{from:{id:99}})});assert.equal(shown(),undefined);
});
const program=hubFiles().find(x=>x.file==='api/tg.js').data;const key='synth',proof=crypto.createHash('sha256').update(key+':tg').digest('hex');
function offline(records=boot){let reads=0;
 const H={TG:'https://fixture.invalid',body:async r=>r.body,send:(res,status,value)=>Object.assign(res,{status,value}),redis:async cs=>cs.map(([cmd,k,field])=>{
 if(cmd==='LRANGE')return [];if(cmd==='LLEN'||cmd==='HLEN')return 0;
 if(cmd==='GET')return k==='pcAt'||k==='draftSnapshotAt'?now:null;
 if(cmd==='HGET'&&k==='cfg')return {tgToken:'fixture',tgChat:'42',tz:'UTC'}[field];
 if(cmd==='HGETALL'&&k==='li'){reads++;return Object.entries(records).flatMap(([k,r])=>[k,JSON.stringify(r)]);}
 throw Error('unexpected command (read-only use): '+cmd+' '+k);})};
 const ctx={require:n=>n==='../lib/hub.js'?H:n==='crypto'?req('node:crypto'):(()=>{throw Error('unexpected module')})(),module:{exports:{}},Buffer,console,process:{env:{HUB_SECRET:key}},fetch:forbid};
 vm.runInNewContext(program,ctx);
 return {click:async(cb,extra={},sig=proof)=>{calls.length=0;const r={};await ctx.module.exports({method:'POST',headers:{'x-telegram-bot-api-secret-token':sig},body:{callback_query:query(cb,extra)}},r);return r;},reads:()=>reads};
}
test('PC offline: serialized owner-private webhook returns same two lists without Redis writes',async()=>{const h=offline();await h.click('mb');assert.ok(btns(shown()).some(b=>b.callback_data==='L:autotg:0'));
 for(const [f,want] of [['autotg',['b','f']],['autoall',['b','c','f']]]){assert.equal((await h.click('L:'+f+':0')).status,200);assert.deepEqual(matches(shown()),want);}
});
test('Old snapshots disclose no inferred delivery and explain refresh; private scope and key enforced',async()=>{const h=offline({old:{n:'Старая карточка',s:'sent',tt:[now]}});await h.click('L:autotg:0');assert.match(shown().text,/Один раз откройте/);
 const n=h.reads();await h.click('L:autotg:0',{from:{id:41}});assert.equal(shown(),undefined);await h.click('L:autoall:0',{message:{chat:{id:42,type:'group'}}});assert.equal(shown(),undefined);assert.equal((await h.click('L:autoall:0',{},'wrong')).status,401);assert.equal(h.reads(),n);});
test('Offline lists paginate and include long-ago successes only once per business',async()=>{const rows=Object.fromEntries(Array.from({length:11},(_,i)=>['x'+i,{n:'Фирма '+i,s:'new',u:i,au:3}]));const h=offline(rows);await h.click('L:autotg:0');assert.equal(btns(shown()).filter(b=>b.callback_data.startsWith('l:')).length,8);assert.ok(btns(shown()).some(b=>b.callback_data==='L:autotg:1'));await h.click('L:autotg:1');assert.equal(btns(shown()).filter(b=>b.callback_data.startsWith('l:')).length,3);});
