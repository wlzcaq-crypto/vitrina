import {botMenu,botPaint} from '../lib/bot-menu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash, timingSafeEqual } from 'node:crypto';
import { planService } from '../lib/bot-search-plan.js';
import { GROUPS, SITE_FILTERS } from '../lib/taxonomy.js';
import { hubTgMain } from '../lib/hubtg.js';
const service=planService(GROUPS,SITE_FILTERS);
function mem(){const rows=new Map();const db=async cmds=>cmds.map(([cmd,...a])=>{
 if(cmd==='GET')return rows.get(a[0])||null;
 if(cmd==='EVAL'){const [_,n,key,old,value,ttl]=a;assert.equal(n,1);assert(+ttl>0);if((rows.get(key)||'')!==old)return 0;rows.set(key,value);return 1}
 throw Error(cmd)
});return {rows,db}}
function setup(){let updates=0;const m=mem();const run=(opts)=>service.handle({db:m.db,owner:'27',id:'u'+(++updates).toString(36),...opts});const key='bot:search-plan:1:27';const obj=()=>JSON.parse(m.rows.get(key)||'null');const cmd=a=>'qp:'+obj().id+':'+obj().rev+':'+a;return {...m,run,key,obj,cmd}}
async function queued(s){await s.run({text:'/search'});await s.run({text:'/city Казань'});await s.run({text:'/query кофейня'});return s.run({data:s.cmd('confirm')})}
test('draft, strict parameters, review, confirmation, immutable submitted plan', async()=>{
 const s=setup();let out=await s.run({text:'/search'});assert.match(out[0],/Город: не выбран/);assert(!out[1].flat().some(b=>b.text.includes('продолжить')));
 await s.run({data:s.cmd('confirm')});assert.equal(s.obj().status,'draft');
 await s.run({text:'/city Казань'});await s.run({data:s.cmd('qset:0:1')});await s.run({data:s.cmd('book:maps')});await s.run({data:s.cmd('book:yclients')});await s.run({data:s.cmd('num:25')});await s.run({data:s.cmd('provider:2gis')});
 out=await s.run({data:s.cmd('review')});assert.match(out[0],/Подтвердите новый поиск/);assert.match(out[0],/Казань/);assert.match(out[0],/салон красоты/);assert.match(out[0],/25 заведений/);assert.match(out[0],/2ГИС API/);assert.match(out[0],/YCLIENTS/);assert.equal(s.obj().status,'draft');
 const cb=s.cmd('confirm');out=await s.run({data:cb});assert.match(out[0],/ожид|ждёт/);const raw=s.rows.get(s.key);await s.run({data:cb});await s.run({text:'/city Самара'});assert.equal(raw,s.rows.get(s.key));assert(s.obj().until-Date.now()<=7200000);
});
test('only one winner among two desktop workers, no action twice',async()=>{const s=setup();await queued(s);let runs=0;const run=async payload=>{runs++;assert.equal(payload.city,'Казань');assert.deepEqual(payload.queries,['кофейня']);assert.equal(payload.plannedSearch,true);assert.equal(payload.limit,payload.target);return true};const [a,b]=await Promise.all([service.consume(s.db,'27',()=>true,run),service.consume(s.db,'27',()=>true,run)]);assert.equal(Number(a)+Number(b),1);assert.equal(runs,1);assert.equal(s.obj().status,'started');await service.consume(s.db,'27',()=>true,run);assert.equal(runs,1)});
test('cancel, busy worker, expired lease, mismatched owner and input rejection',async()=>{const s=setup();await queued(s);let calls=0;const run=async()=>{calls++;return true};assert.equal(await service.consume(s.db,'27',()=>false,run),false);await s.run({data:s.cmd('cancel')});await service.consume(s.db,'27',()=>true,run);assert.equal(calls,0);await s.run({data:s.cmd('new')});await s.run({text:'/city <script>'});assert.equal(s.obj().city,'');await s.run({text:'/city '+ 'x'.repeat(65)});assert.equal(s.obj().city,'');await s.run({text:'/city Тула'});await s.run({text:'/query кафе'});await s.run({data:s.cmd('confirm')});const p=s.obj();s.rows.set(s.key,JSON.stringify({...p,until:Date.now()-1}));await service.consume(s.db,'27',()=>true,run);s.rows.set(s.key,JSON.stringify({...p,owner:'42'}));await service.consume(s.db,'27',()=>true,run);assert.equal(calls,0)});
test('reject stale controls and malformed provider, no replay after crash',async()=>{const s=setup();await queued(s);const p=s.obj();s.rows.set(s.key,JSON.stringify({...p,provider:'not-a-provider'}));assert.equal(await service.consume(s.db,'27',()=>true,async()=>true),false);s.rows.set(s.key,JSON.stringify(p));await assert.rejects(service.consume(s.db,'27',()=>true,async()=>{throw Error('offline')}));assert.equal(s.obj().status,'failed');const old=s.cmd('cancel');await s.run({data:s.cmd('new')});await s.run({data:old});assert.equal(s.obj().status,'draft')});
test('side effects isolated to the standard discovery endpoint',()=>{const a=fs.readFileSync(new URL('../server.js',import.meta.url),'utf8'),s=fs.readFileSync(new URL('../lib/tgbot.js',import.meta.url),'utf8');const k=a.indexOf('const afterKeep = (lead)');assert(k>0);assert(a.indexOf('if (body.plannedSearch === true) return;',k)<a.indexOf('autoQueue([lead.id])',k));assert.match(s,/plannedSearch:true,checkSites:false/);assert.match(s,/runSearchStream\(sr\)/);assert.match(s,/target:d\.target,noBooking:d\.noBooking/);assert.match(s,/gen===bot\.gen && bot\.running && !bot\.search && owner\(\)===expectedOwner/);assert.match(s,/planHub=Number\(c.version\)>=7/)});
test('actual serialized webhook, owner only offline+online continuity, no remote contacts',async()=>{
 const memdb=mem(),calls=[],owner='27';let alive=false;let uid=8;
 const H={redis:async cmds=>{if(cmds[0][0]==='HGET')return ['dummy',owner,alive?'1':null,'0','UTC','0'];return memdb.db(cmds)},body:async req=>req.body,send:(_,code)=>code};
 const sandbox={require:n=>{assert.equal(n,'crypto');return {createHash,timingSafeEqual}},Buffer,Date,JSON,process:{env:{HUB_SECRET:'local-fixture'}},console,fetch:async(url,params)=>{const j=JSON.parse(params.body);assert.equal(url.split('/')[3],'botdummy');assert.equal(String(j.chat_id||owner),owner);calls.push({url,...j});return {json:async()=>({ok:true,result:{message_id:1}})}}};
 const generated=process.env.QP_WEBHOOK_FILE?fs.readFileSync(process.env.QP_WEBHOOK_FILE,'utf8'):null;
 let handler;if(generated){const c={...sandbox,module:{exports:{}},require:(x)=>x==='../lib/hub.js'?H:sandbox.require(x)};vm.runInNewContext(generated,c);handler=c.module.exports}else{const factory=vm.runInNewContext('('+hubTgMain.toString()+')',sandbox);handler=factory(H,{searchGroups:GROUPS,siteFilters:SITE_FILTERS,statuses:[],icons:{}},()=>{},planService,undefined,undefined,undefined,botMenu,botPaint)}
 const header=createHash('sha256').update('local-fixture:tg').digest('hex');const post=u=>handler({method:'POST',headers:{'x-telegram-bot-api-secret-token':header},body:{update_id:++uid,...u}},{});
 const msg=(from,text,type='private')=>({message:{message_id:uid,chat:{id:27,type},from:{id:from},text}});
 const read=()=>JSON.parse(memdb.rows.get('bot:search-plan:1:27')||'null');
 const cb=act=>({callback_query:{id:'c',from:{id:27},message:{message_id:1,chat:{type:'private',id:27}},data:'qp:'+read().id+':'+read().rev+':'+act}});
 assert.equal(await post(msg(41,'/search')),200);assert.equal(await post(msg(27,'/search','group')),200);assert.equal(read(),null);
 await post(msg(27,'/search'));assert.equal(read().status,'draft');alive=true;
 await post(msg(27,'/city Пермь'));await post(msg(27,'/query кондитерская'));await post(cb('review'));await post(cb('confirm'));assert.equal(read().status,'queued');assert(calls.some(x=>(x.text||x.caption)?.includes('Подтвердите новый поиск')));await post(cb('cancel'));assert.equal(read().status,'cancelled');
});
