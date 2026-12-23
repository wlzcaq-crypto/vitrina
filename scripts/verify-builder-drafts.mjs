// Offline tests against the actual builder controller; no store, network or browser session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as themes from '../lib/sitegen/themes.js';
import { sectionOrder } from '../lib/sitegen/defaults.js';
import { placeThumbs, PLACE_THUMB_NAMES } from '../lib/sitegen/place-theme.js';
import * as logo from '../lib/sitegen/logo.js';
import { cleanLogo, readLogo } from '../lib/sitegen/logo-pixels.js';
import { applyChanges, describeChange } from '../lib/sitegen/words.js';
import { renderSite, normalizeConfig } from '../lib/sitegen/render.js';

const src = readFileSync(new URL('../public/js/builder.js',import.meta.url),'utf8').replace(/^import .*?;\r?$/gm,'').replace(/^export /gm,'');
const deferred = () => {let ok, fail;const promise=new Promise((a,b)=>{ok=a;fail=b});return {promise,ok,fail};};
const makeCfg = name => normalizeConfig({v:2,name,kind:'generic',theme:{layout:'generic'},services:[],
  phone:'+70000000000',hours:[{d:'Пн',t:'10:00–17:00'}],photos:[],socials:{},meta:{}});
function harness(mock){
  const element=()=>({innerHTML:'',textContent:'',style:{},dataset:{},classList:{toggle(){}},addEventListener(){},scrollTop:0,clientWidth:1000,clientHeight:800});
  const dom=new Map(), get=key=>{if(!dom.has(key))dom.set(key,element());return dom.get(key);};
  const root=get('#builder-root'); root.firstElementChild=element();
  const msgs=[]; const state={leads:new Map(['A','B'].map(id=>[id,{id,name:id,source:'manual'}])), settings:{has:{ai:true,vercelToken:true},autoPublish:false}};
  const ctx=vm.createContext({...themes,...logo,placeThumbs,PLACE_THUMB_NAMES,cleanLogo,readLogo,applyChanges,describeChange,renderSite,normalizeConfig,sectionOrder,api:mock,structuredClone,confirm:()=>true,
    document:{addEventListener(){},querySelector(){},getElementById(){}},window:{addEventListener(){}},ResizeObserver:class {observe(){}disconnect(){}},
    $:get,$$:()=>[],esc:s=>String(s??''),icon:()=>'',debounce:()=>()=>{},copyText(){},verifiedDemoUrl:()=>'',toast:s=>msgs.push(s),
    state,upsert(){},invalidateMessage(){},openDrawer(){},location:{origin:'http://local.invalid'}});
  return {...vm.runInContext(src+'\n;({openBuilder,closeBuilder,save,back,parseServicesText,servicesText,onInput,onClick,read:()=>B})',ctx),msgs,dom};
}
function writeDraft(h,text){h.onInput({target:{id:'',dataset:{path:'tagline'},type:'text',value:text}});}
test('typing during save keeps newer draft marked dirty',async()=>{
  const put=deferred(); let payload;
  const h=harness(async(route,o)=>o.method==='PUT'?(payload=structuredClone(o.body.config),await put.promise):({config:makeCfg('A')}));
  await h.openBuilder('A');writeDraft(h,'First');const pending=h.save(true,false);writeDraft(h,'Second');
  put.ok({localUrl:'/demo/A/'});await pending;
  assert.equal(payload.tagline,'First');assert.equal(h.read().cfg.tagline,'Second');assert.equal(h.read().dirty,true);
});
test('editing during save on Back leaves builder open',async()=>{
  const put=deferred();const h=harness(async(route,o)=>o.method==='PUT'?await put.promise:({config:makeCfg('A')}));
  await h.openBuilder('A');writeDraft(h,'First');const pending=h.back();writeDraft(h,'Second');put.ok({localUrl:'/demo/A/'});await pending;
  assert.equal(h.read()?.cfg.tagline,'Second');assert.equal(h.read()?.dirty,true);
});
test('stale save from A cannot clear B edits or attach A preview to B',async()=>{
  const put=deferred();const h=harness(async(route,o)=>o.method==='PUT'?await put.promise:({config:makeCfg(route)}));
  await h.openBuilder('A');writeDraft(h,'A-text');const pending=h.save(true,false);h.closeBuilder();await h.openBuilder('B');writeDraft(h,'B-text');
  put.ok({localUrl:'/demo/A/'});await pending;
  assert.equal(h.read().id,'B');assert.equal(h.read().dirty,true);assert.equal(h.read().localUrl,'');
});
test('opening another site saves the unsaved edits of the current one first',async()=>{
  const puts=[];const h=harness(async(route,o)=>o.method==='PUT'?(puts.push([route,o.body.config.tagline,o.body.publish]),{localUrl:'/demo/A/'}):({config:makeCfg(route)}));
  await h.openBuilder('A');writeDraft(h,'A-text');await h.openBuilder('B');
  assert.deepEqual(puts,[['/api/leads/A/demo','A-text',false]]);assert.equal(h.read().id,'B');assert.equal(h.read().dirty,false);
});
test('a failed save keeps the current site open instead of dropping its edits',async()=>{
  const h=harness(async(route,o)=>{if(o.method==='PUT')throw Error('disk');return {config:makeCfg(route)}});
  await h.openBuilder('A');writeDraft(h,'A-text');await h.openBuilder('B');
  assert.equal(h.read().id,'A');assert.equal(h.read().cfg.tagline,'A-text');assert.equal(h.read().dirty,true);
});
test('AI failure leaves manual texts alone, AI success keeps manual photos',async()=>{
  let aiError='limit';const h=harness(async(route,o)=>({config:{...makeCfg('A'),tagline:o.body?.regenerate?'AI':''},aiError:o.body?.regenerate?aiError:null}));
  await h.openBuilder('A');writeDraft(h,'Manual');h.read().cfg.photos=['https://x.test/1.jpg'];
  await click(h,'ai');assert.equal(h.read().cfg.tagline,'Manual');assert.equal(h.read().dirty,true);
  aiError=null;await click(h,'ai');assert.equal(h.read().cfg.tagline,'AI');assert.deepEqual([...h.read().cfg.photos],['https://x.test/1.jpg']);
});
test('last opened card wins even when responses arrive out of order',async()=>{
  const p=deferred();const h=harness(async route=>route.includes('/A/')?await p.promise:({config:makeCfg('B')}));
  const older=h.openBuilder('A');await h.openBuilder('B');p.ok({config:makeCfg('A')});await older;
  assert.equal(h.read().id,'B');
});
test('closing a loading builder does not reopen it or draw its late result',async()=>{
  const p=deferred();const h=harness(()=>p.promise);const older=h.openBuilder('A');h.closeBuilder();p.ok({config:makeCfg('A')});await older;
  assert.equal(h.read(),null);
});
test('editing a price list preserves distinct same-name photos and metadata during rename',async()=>{
  const cfg=makeCfg('A');cfg.services=[{cat:'Flowers',name:'Mini',price:'12',desc:'green',photo:'a.png',code:'x'},{cat:'Plants',name:'Mini',price:'14',desc:'red',photo:'b.png',code:'y'}];
  const h=harness(async()=>({config:cfg}));await h.openBuilder('A');
  const next=h.parseServicesText('Flowers | Mini | 13 | green\nPlants | Micro | 14 | red');
  assert.deepEqual(Array.from(next,x=>[x.name,x.photo,x.code]),[['Mini','a.png','x'],['Micro','b.png','y']]);
});
test('adding or moving rows cannot hand existing photos to newly inserted services',async()=>{
  const cfg=makeCfg('A');cfg.services=[{cat:'F',name:'One',photo:'a.png'},{cat:'P',name:'Two',photo:'b.png'}];
  const h=harness(async()=>({config:cfg}));await h.openBuilder('A');const next=h.parseServicesText('P | Two | 2\nX | New | 3\nF | One | 1');
  assert.deepEqual(Array.from(next,x=>[x.name,x.photo]),[['Two','b.png'],['New',''],['One','a.png']]);
});

const click=(h,act)=>h.onClick({preventDefault(){},target:{closest:()=>({dataset:{act}})}});
test('Settings link saves solely to the local draft before leaving',async()=>{
  const put=deferred(); let request;
  const h=harness(async(route,o)=>o.method==='PUT'?(request=o.body,await put.promise):({config:makeCfg('A')}));
  await h.openBuilder('A');writeDraft(h,'Edited');const pending=click(h,'to-settings');
  assert.equal(h.read()?.id,'A');assert.equal(request.publish,false);put.ok({localUrl:'/demo/A/'});await pending;
  assert.equal(h.read(),null);
});
test('late AI completion cannot overwrite a more recent manual edit',async()=>{
  const generated=deferred();const h=harness(async(route,o)=>o.body?.regenerate?await generated.promise:({config:makeCfg('A')}));
  await h.openBuilder('A');const action=click(h,'ai');writeDraft(h,'Manual');generated.ok({config:makeCfg('AI')});await action;
  assert.equal(h.read().cfg.tagline,'Manual');assert.equal(h.read().dirty,true);
});
test('explicit publish refuses to publish a stale local snapshot while the user is still editing',async()=>{
  const p=deferred();let deployed=0;const h=harness(async(route,o)=>{
    if(o.method==='PUT') return p.promise;
    if(route.includes('/publish')){deployed++; return {};}
    return {config:makeCfg('A')};
  });
  await h.openBuilder('A');writeDraft(h,'v1');const action=click(h,'publish');writeDraft(h,'v2');
  p.ok({localUrl:'/demo/A/'});await action;assert.equal(deployed,0);assert.equal(h.read().dirty,true);
});
test('stale failed load does not erase the active card',async()=>{
  const p=deferred();const h=harness(async route=>route.includes('/A/')?await p.promise:({config:makeCfg('B')}));
  const older=h.openBuilder('A');await h.openBuilder('B');p.fail(Error('Old mock failure'));await older;
  assert.equal(h.read().id,'B');assert.equal(h.msgs.length,0);assert.notEqual(h.dom.get('#builder-root').innerHTML,'');
});
