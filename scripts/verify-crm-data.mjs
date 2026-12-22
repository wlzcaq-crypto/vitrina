// Offline, real loopback HTTP. Never uses the installed app, personal settings or database.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'vitrina-crm-fixture-'));
const data = path.join(fixture,'data');
await fs.mkdir(data);
await fs.writeFile(path.join(data,'db.json'),JSON.stringify({leads:{},settings:{provider:'demo',discordRpc:false,tgBot:false,autoPublish:false},searches:[],blacklist:[]}));
const server = net.createServer(); server.listen(0,'127.0.0.1'); await once(server,'listening');
const port=server.address().port; await new Promise(resolve=>server.close(resolve));
const env={SystemRoot:process.env.SystemRoot, Path:process.env.Path, TEMP:fixture,TMP:fixture, HOME:fixture,USERPROFILE:fixture,
  APPDATA:fixture,LOCALAPPDATA:fixture,VITRINA_OFFLINE:'1',VITRINA_NO_UPDATES:'1',VITRINA_NO_TERMS:'1',NO_OPEN:'1',VITRINA_APP:'1',PORT:String(port),
  VITRINA_APP_DIR:root,VITRINA_DATA_DIR:data};
const child=spawn(process.execPath,['server.js'],{cwd:root,env,windowsHide:true,stdio:'ignore'});
const base='http://127.0.0.1:'+port;
const req=(url,body)=>fetch(base+url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
function sheet(buf) {
  let pos=0; while(buf.readUInt32LE(pos)===0x04034b50) {
    const n=buf.readUInt16LE(pos+26), e=buf.readUInt16LE(pos+28), size=buf.readUInt32LE(pos+18);
    const start=pos+30+n+e;
    if(buf.toString('utf8',pos+30,pos+30+n)==='xl/worksheets/sheet1.xml')return inflateRawSync(buf.subarray(start,start+size)).toString();
    pos=start+size;
  }
  throw Error('worksheet missing');
}
let failed=0,passed=0;
async function check(name,fn){try{await fn();console.log('PASS '+name);passed++}catch(e){console.error('FAIL '+name+': '+e.message);failed++}}
try {
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await req('/api/state')).ok}catch{} if(!ready)await delay(60)}
  assert(ready,'isolated app did not start'); assert.equal((await (await req('/api/state')).json()).leads.length,0);
  const a=await (await req('/api/leads',{name:'Fixture included',address:'TEST A',city:'Synthetic'})).json();
  const b=await (await req('/api/leads',{name:'Fixture excluded',address:'TEST B',city:'Synthetic'})).json();
  assert(a.id&&b.id);
  await check('full export contains both rows',async()=>{const r=await req('/api/export.xlsx'); assert.equal(r.status,200);const xml=sheet(Buffer.from(await r.arrayBuffer())); assert(xml.includes(a.name)&&xml.includes(b.name))});
  await check('empty selected export never exports everything',async()=>assert.equal((await req('/api/export.xlsx?ids=')).status,400));
  await check('large selection, no duplicates or hidden records',async()=>{
    const ids=[a.id,a.id,...Array.from({length:900},(_,i)=>'10000000-0000-0000-0000-'+String(i).padStart(12,'0'))];
    const r=await req('/api/export.xlsx',{ids});assert.equal(r.status,200);
    const xml=sheet(Buffer.from(await r.arrayBuffer()));assert.equal(xml.split(a.name).length-1,1);assert(!xml.includes(b.name));
  });
  await check('quoted names, embedded semicolon in Excel TSV, newlines and escaped quotes',async()=>{
    const text='Название\tГород\tТелефон\r\nСалон; Север\tКазань\t\r\n"Мастерская ""Лён""\nЮг"\tОмск\t';
    const out=await (await req('/api/import',{text})).json();
    assert.deepEqual(out.created.map(l=>[l.name,l.city]),[['Салон; Север','Казань'],['Мастерская "Лён"\nЮг','Омск']]);
  });
  await check('blank first Excel column is not shifted into a lead name',async()=>{
    const d=await (await req('/api/import',{text:'\tПустое название\t1234'})).json();assert.equal(d.created.length,0);
  });
  await check('unclosed quoted input does not partially import',async()=>{
    const s=await req('/api/import',{text:'Should not import;Synthetic;\n"Unclosed;Other'});
    assert.equal(s.status,400);assert(!(await (await req('/api/state')).json()).leads.some(l=>l.name==='Should not import'));
  });
  await check('classic semicolon import, quoted delimiter, duplicate prevention',async()=>{
    const text='"Ателье; Восток"; Омск; ; ;\nПростая форма; Уфа; ; ;';
    const d=await (await req('/api/import',{text})).json(); assert.deepEqual(d.created.map(l=>[l.name,l.city]),[['Ателье; Восток','Омск'],['Простая форма','Уфа']]);
    const d2=await (await req('/api/import',{text})).json();assert.equal(d2.skipped.duplicate,2);
  });
  globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
  const {supportInfo}=await import('../public/js/drawer.js');
  const until=(year,months)=> new Date(supportInfo({support:100,payments:[{kind:'support',amount:100*months,at:new Date(year,0,31,9).getTime()}]}).until);
  await check('one month from Jan 31 ends in February, leap years included',()=>{
    for(const [year,day] of [[2027,28],[2028,29]])assert.deepEqual([until(year,1).getMonth(),until(year,1).getDate(),until(year,1).getHours()],[1,day,9]);
    assert.equal(until(2027,2).getDate(),31);
  });
} finally {
  const exit=child.exitCode===null?once(child,'exit'):null; child.kill(); if(exit)await exit;
  // Only this function's own mkdtemp test directory is removed, after the child exits.
  await fs.rm(fixture,{recursive:true,force:true,maxRetries:3});
}
// экраны программы опрашивают сервер по таймеру, сами из Node не выйдут
console.log(passed+' passed, '+failed+' failed');process.exit(failed?1:0);
