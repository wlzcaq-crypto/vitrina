// Node 22+, fully synthetic: no browser profile, database, network or audio devices.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import * as provider from '../lib/aiprov.js';
const source=async name=>(await fs.readFile(new URL('../'+name,import.meta.url),'utf8')).replace(/^import .*?;\r?$/gm,'').replace(/^export /gm,'');
const assistant=await source('public/js/assistant.js'), settings=await source('public/js/settings.js');
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise}}
function dom(extra={}) {
  const panel={contains:()=>true},fab={setAttribute(){},focus(){}},mic={classList:{toggle(){}},setAttribute(){},style:{removeProperty(){}}};
  const stream={stopped:0,getTracks(){return [{stop:()=>this.stopped++}]}};
  const gate=deferred(); let requests=0,nodes=0,isOpen=true;
  const root={querySelector:s=>s==='.ai-panel'?panel:s==='.ai-fab'?fab:mic,classList:{contains:()=>isOpen,toggle:(_,v)=>{isOpen=v}}};
  const context=vm.createContext({localStorage:{getItem:()=>null},navigator:{mediaDevices:{getUserMedia:()=>{requests++;return gate.promise}}},window:{AudioContext:class {constructor(){nodes++}createMediaStreamSource(){return {connect(){},disconnect(){}}}createScriptProcessor(){return {connect(){},disconnect(){}}}close(){return Promise.resolve()}}},document:{activeElement:null},setInterval:()=>1,clearInterval(){},setTimeout(){},toast(){},testRoot:root,testInput:{value:'',focus(){},style:{}},AbortController,...extra});
  vm.runInContext(assistant+'\nroot=testRoot;input=testInput;',context);
  return {run:code=>vm.runInContext(code,context),gate,stream,requests:()=>requests,nodes:()=>nodes};
}
test('double tap and close before permission: one request, zero live tracks',async()=>{
  const h=dom(); const p=h.run('voiceToggle()'),q=h.run('voiceToggle()'); h.run('toggle(false)'); h.gate.resolve(h.stream); await Promise.all([p,q]);
  assert.equal(h.requests(),1);assert.equal(h.nodes(),0);assert.equal(h.stream.stopped,1);assert.equal(h.run('rec'),null);
});
test('audio graph setup failure stops the acquired track',async()=>{
  const h=dom({window:{AudioContext:class{constructor(){throw Error('device changed')}}}});
  const p=h.run('voiceToggle()');h.gate.resolve(h.stream);await p;assert.equal(h.stream.stopped,1);assert.equal(h.run('rec'),null);
});
test('closing chat while transcribing keeps the dictated text in the field without stealing focus',async()=>{
  const gate=deferred();const h=dom({Blob,fetch:()=>gate.promise,getComputedStyle:()=>({borderTopWidth:'1',borderBottomWidth:'1'})});
  h.run('input.focused=0;input.focus=()=>input.focused++;input.setSelectionRange=()=>{}');
  const stop=h.run("rec={node:{disconnect(){}},stream:{getTracks:()=>[]},ctx:{close:()=>Promise.resolve()},chunks:[],rate:16000,spoke:true,started:Date.now()-1000};voiceStop()");
  h.run('toggle(false)');
  gate.resolve({ok:true,json:async()=>({ok:true,text:'keep me'})});await stop;
  assert.equal(h.run('input.value'),'keep me');assert.equal(h.run('input.focused'),0);assert.equal(h.run('voiceBusy'),false);
});
test('microphone can be stopped while the assistant is answering',async()=>{
  const h=dom();h.run("busy=true;rec={node:{disconnect(){}},stream:testStream={getTracks:()=>[{stop(){testStream.off=true}}]},ctx:{close:()=>Promise.resolve()},chunks:[],rate:16000,spoke:false,started:Date.now()};voiceToggle()");
  assert.equal(h.run('rec'),null);assert.equal(h.run('testStream.off'),true);
});
test('JPEG with phone data after the image end is accepted, a cut one is not',()=>{
  const jpg=(...b)=>({mime:'image/jpeg',base64:Buffer.from([0xff,0xd8,0xff,0xe0,1,2,...b]).toString('base64')});
  assert.ok(provider.checkedPhoto(jpg(0xff,0xd9,0x53,0x45,0x46,0x54)));assert.throws(()=>provider.checkedPhoto(jpg(3,4)));
});
test('closed assistant is unreachable by keyboard and Escape works from panel controls',()=>{
  assert.match(assistant,/class="ai-panel"[^>]*\binert\b/);assert.match(assistant,/panel\.inert\s*=\s*!open/);assert.match(assistant,/querySelector\('\.ai-panel'\)\.addEventListener\('keydown'/);
});
test('settings refresh finishing on another screen does not remount Settings',async()=>{
  const gate=deferred(), state={leads:new Map()}, old={isConnected:true,cloneNode(){return {}},replaceWith(){}};
  let remounts=0;
  const c=vm.createContext({mountPricelistCard(){},mountOutreachCard(){},mountBotCard(){},mountPayCard(){},mountVoiceCard(){},mountExpireCard(){},state,api:()=>gate.promise,emit(){},$:()=>({scrollTop:0}),old,spy(){remounts++}});
  vm.runInContext(settings+'\nroot=old;mountSettings=spy;',c);const pending=vm.runInContext('refresh()',c);old.isConnected=false;
  gate.resolve({leads:[],settings:{browser:'auto'}});await pending;assert.equal(remounts,0);assert.equal(state.settings.browser,'auto');
});
test('old provider list cannot overwrite a newly selected provider',async()=>{
  const gate=deferred(), root0={},out={isConnected:true},model={value:''},pick={hidden:true},search={value:'',focus(){}};
  const els={'#ai-res':out,'#aiProvider':{value:'openai'},'#aiModel':model,'#aiModelSearch':search,'#aiModelPick':pick,'#aiModelListBox':{}};
  const c=vm.createContext({mountPricelistCard(){},mountOutreachCard(){},mountBotCard(){},mountPayCard(){},mountVoiceCard(){},mountExpireCard(){},state:{settings:{ai:{providers:[]}}},api:()=>gate.promise,$:id=>els[id],root0,render(){},btn:{isConnected:true}});
  vm.runInContext(settings+'\nroot=root0; renderModels=render;',c);const pending=vm.runInContext("aiAction('ai-models',btn)",c);
  out.isConnected=false;els['#ai-res']={isConnected:true};els['#aiProvider'].value='gemini';gate.resolve({ok:true,models:['old-provider-only']});
  await pending;assert.equal(pick.hidden,true);assert.equal(vm.runInContext('aiModels.length',c),0);
});
const png={mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='};
for(const [id,key] of [['openai','openaiKey'],['anthropic','anthropicKey'],['gemini','geminiKey']]){
  test('photo round trip using only '+id+' mock service',async t=>{
    const cfg={aiProvider:id,[key]:'synthetic-fixture-only'};
    const calls=[];
    t.mock.method(globalThis,'fetch',async (u,o)=>{calls.push({u,o,b:JSON.parse(o.body)});return new Response(JSON.stringify(id==='anthropic'?{content:[{type:'text',text:'Знак'}]}:{choices:[{message:{content:'Знак'}}]}))});
    assert.equal(await provider.chatPhoto(cfg,'Прочитай текст',png),'Знак');
    assert.equal(calls.length,1);assert.equal(calls[0].o.redirect,'error');assert.equal(calls[0].b.messages.length,1);assert.match(JSON.stringify(calls[0].b),/iVBORw0KGgo/);
  });
}
test('unsupported provider or non-image bytes cause zero network calls',async t=>{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected network')});
  await assert.rejects(()=>provider.chatPhoto({aiProvider:'deepseek',deepseekKey:'test'},'x',png));
  await assert.rejects(()=>provider.chatPhoto({aiProvider:'openai',openaiKey:'test'},'x',{mime:'image/png',base64:'dGVzdA=='}));
  assert.equal(calls,0);
});
