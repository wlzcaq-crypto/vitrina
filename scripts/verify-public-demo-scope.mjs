import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createBulkDemo } from '../lib/bulk-demo.js';
import { publicDemoProof, verifiedDemoUrl } from '../lib/public-demo-record.js';

const source = readFileSync(new URL('../server.js',import.meta.url), 'utf8');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const between = (start,end) => {
  const a=source.indexOf(start), b=source.indexOf(end,a);
  assert.ok(a>=0 && b>a,'Could not find function boundary');
  return source.slice(a,b);
};
const saveSrc=between('async function saveDemo(', '// ───────── видео демо');
const getFns=new Function('d','"use strict"; const {store,withTimeout,publishToVercel,publishPublicDemo,publicDemoProof,verifiedDemoUrl,withBeacon,wantOffer,renderSite,writeSiteFiles,registerSite,fs,path,}=d;'+saveSrc+'\nreturn {saveDemo};');
const next={url:'https://vitrina-synthetic-ab12.vercel.app',id:'dpl_Demo1',project:'prj_Demo1'};
const previous={url:'https://vitrina-previous-ab12.vercel.app',id:'dpl_Demo0',project:'prj_Demo0'};
const temporary='https://vitrina-synthetic-8a7f-user-project-team.vercel.app';
const noAlias='Vercel принял демо, но публичная ссылка на эту версию пока не подтверждена.';
function fixture({demo = {}, explicit = true, externalAlias=false, failure=true, rebuild=false, legacyUrl=temporary} = {}) {
  const local={id:'mock-lead',name:'Mock demo',status:'work',source:'manual',demo};
  const calls={legacy:0, verified:0, local:0, register:0, patch:[]};
  const store={SITES_DIR:'synthetic',settings:()=>({vercelToken:'synthetic-token-never-used'}),getLead:()=>local,
    patchLead:(id,p)=>{assert.equal(id,local.id);calls.patch.push(p);return Object.assign(local,p);}};
  const publishToVercel=async()=>{calls.legacy++;return {...next,url:legacyUrl};};
  const publishPublicDemo=async()=>{
    calls.verified++;
    if(failure) throw new Error(noAlias);
    return externalAlias ? {...next,url:'https://wrong.example'} : next;
  };
  const ops=getFns({store,publishToVercel,publishPublicDemo,publicDemoProof,verifiedDemoUrl,
    withTimeout:input=>input,withBeacon:h=>h,wantOffer:()=>null,renderSite:()=>'Synthetic HTML',writeSiteFiles:()=>{calls.local++;return {slug:'demo1'};},
    registerSite:async()=>{calls.register++;},fs:{rmSync:()=>{}},path:{join:(...v)=>v.join('/')}});
  const bulk=createBulkDemo({getLead:store.getLead,settings:store.settings,hasAi:()=>false,enrich:()=>{},compose:async()=>({config:{title:'Test'}}),
    save:ops.saveDemo,publishers:{plain:publishToVercel,checked:publishPublicDemo},verifiedUrl:verifiedDemoUrl,record:()=>{},videoBusy:()=>false,videoModes:[]});
  const bulkDemo={items:[]};
  ops.runBulkDemo=async()=>{bulk.add([local],{publish:true,verifyPublic:explicit,rebuild});while(bulk.running)await new Promise(r=>setTimeout(r,1));bulkDemo.items=bulk.view().items;};
  return {ops, local, calls, bulkDemo, publishPublicDemo};
}

test('explicit save writes a local draft and keeps the previous verified URL when new production is pending',async()=>{
  const existing={slug:'demo1',config:{},publishedUrl:previous.url,publicLink:publicDemoProof(previous,1)};
  const f=fixture({demo:existing});
  const result=await f.ops.saveDemo(f.local,{new:true},{publish:true,publisher:f.publishPublicDemo});
  assert.equal(result.publishError,noAlias);
  assert.equal(f.local.demo.publishedUrl,previous.url);
  assert.equal(verifiedDemoUrl(f.local.demo),previous.url);
  assert.equal(f.calls.local,1);
  assert.equal(f.calls.register,0);
  assert.equal(f.calls.patch.length,1);
});
test('successful scoped publication stores an exact proof and never a malformed/unverified result',async()=>{
  const f=fixture({failure:false});
  assert.equal((await f.ops.saveDemo(f.local,{},{publish:true,publisher:f.publishPublicDemo})).publishError,'');
  assert.equal(f.local.demo.publishedUrl,next.url);
  assert.equal(verifiedDemoUrl(f.local.demo),next.url);
  assert.equal(f.local.demo.publicLink.deploymentId,next.id);
  const x=fixture({failure:false,externalAlias:true});
  assert.match((await x.ops.saveDemo(x.local,{},{publish:true,publisher:x.publishPublicDemo})).publishError,/не подтверждена/);
  assert.equal(x.local.demo.publishedUrl,undefined);
});
test('explicit bulk publishes new entries and does not display a historical unverified link when new alias is pending',async()=>{
  const f=fixture({demo:{slug:'demo1',config:{},publishedUrl:temporary}});
  await f.ops.runBulkDemo();
  assert.equal(f.calls.verified,1);assert.equal(f.calls.legacy,0);
  assert.equal(f.local.demo.publishedUrl,temporary);
  assert.equal(f.bulkDemo.items[0].url,'/demo/demo1/');
  assert.equal(f.bulkDemo.items[0].state,'err');
  assert.match(f.bulkDemo.items[0].error,/Демо сохранено локально.*пока не подтверждена/);
  const y=fixture({failure:false});
  await y.ops.runBulkDemo();
  assert.equal(y.bulkDemo.items[0].url,next.url);assert.equal(verifiedDemoUrl(y.local.demo),next.url);
});
test('scoped bulk keeps a proved old alias on failed rebuild and does not unnecessarily deploy again without rebuild',async()=>{
  const demo={slug:'demo1',config:{},publishedUrl:previous.url,publicLink:publicDemoProof(previous,1)};
  const x=fixture({demo,rebuild:true});
  await x.ops.runBulkDemo();
  assert.equal(x.bulkDemo.items[0].url,previous.url);
  assert.equal(x.local.demo.publishedUrl,previous.url);
  assert.equal(x.calls.verified,1);
  const y=fixture({demo});
  await y.ops.runBulkDemo();
  assert.equal(y.calls.verified,0); assert.equal(y.bulkDemo.items[0].url,previous.url);
});
test('no explicit public demo flag keeps legacy publishers for shared callers',async()=>{
  const f=fixture({explicit:false});
  await f.ops.runBulkDemo();
  assert.equal(f.calls.legacy,1);assert.equal(f.calls.verified,0);
  assert.equal(f.bulkDemo.items[0].url,temporary);
  assert.equal(verifiedDemoUrl(f.local.demo),'');
  const g=fixture();
  await g.ops.saveDemo(g.local,{},{publish:true});
  assert.equal(g.calls.legacy,1);assert.equal(g.calls.verified,0);
});
test('only explicit demo controls opt in, including bot buttons, not outreach',()=>{
  const guard = "url.searchParams.get('verifyPublic') === '1'";
  assert.ok(source.includes("publish: s.autoPublish === true && b.publish === true, publisher: " + guard));
  assert.ok(source.includes("const publisher = " + guard + " ? publishPublicDemo : publishToVercel"));
  assert.ok(source.includes("verifyPublic: !!b.publish && " + guard));
  assert.ok(read('public/js/drawer.js').includes('/demo/publish?verifyPublic=1'));
  assert.ok(read('public/js/bulkdemo.js').includes('/api/demo/bulk?verifyPublic=1'));
  assert.ok(read('public/js/builder.js').includes('/demo/publish?verifyPublic=1'));
  assert.ok(read('public/js/builder.js').includes("publish && !silent ? '?verifyPublic=1'"));
  // в боте проверенную ссылку просят только кнопки «Вернуть демо» и «Сделать демо»
  assert.equal(read('lib/tgbot.js').split('verifyPublic').length - 1, 3);
  for (const name of ['lib/outreach.js','lib/messengers.js','lib/publish.js']) assert.ok(!read(name).includes('verifyPublic'));
  assert.match(between('async function makeDemoNow(', '// Ответ заведения'),/await saveDemo\(lead, r.config, \{ publish: !!s.vercelToken \}\)/);
});

test('a successful legacy replacement at the same alias does not inherit proof', async()=>{
  const demo={slug:'demo1',config:{},publishedUrl:previous.url,publicLink:publicDemoProof(previous,1)};
  const f=fixture({demo,legacyUrl:previous.url});
  await f.ops.saveDemo(f.local,{}, {publish:true});
  assert.equal(f.local.demo.publishedUrl,previous.url);
  assert.equal(f.local.demo.publicLink,null);
  assert.equal(verifiedDemoUrl(f.local.demo),'');
});
test('demo copy buttons require matching proof; legacy ownership protected URL stays in history',()=>{
  const drawer=read('public/js/drawer.js'),builder=read('public/js/builder.js');
  assert.match(drawer,/const checkedUrl = verifiedDemoUrl\(l.demo\)/);
  assert.match(drawer,/case 'copy-url':[\s\S]*?checkedUrl \? copyText\(checkedUrl\)/);
  assert.match(drawer,/Старая ссылка не подтверждена/);
  assert.doesNotMatch(drawer,/case 'copy-url': return copyText\(l.demo.publishedUrl\)/);
  assert.match(builder,/published: verifiedDemoUrl\(lead\?\.demo\)/);
  assert.match(builder,/Старая ссылка сохранена в истории, но не подтверждена/);
  assert.equal(verifiedDemoUrl({publishedUrl:temporary,publicLink:publicDemoProof(previous,1)}),'');
  assert.equal(verifiedDemoUrl({publishedUrl:previous.url,publicLink:publicDemoProof(previous,1)}),previous.url);
});