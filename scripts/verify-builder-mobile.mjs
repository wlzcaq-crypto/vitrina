// Checks rendered demo HTML offline in disposable browser profiles. No server, customer database or deployment.
import assert from 'node:assert/strict';
import { renderSite } from '../lib/sitegen/render.js';
import { buildConfig } from '../lib/sitegen/content.js';
import { TEMPLATES, CALM } from '../lib/sitegen/themes.js';
import { inspectDemoHtml } from '../lib/demo-preflight.js';
const jobs=TEMPLATES.flatMap(t=>['calm','bright'].map(mood=>({t,mood})));
const failures=[];
async function run(){
  while(jobs.length){
    const {t,mood}=jobs.shift();
    const c=buildConfig({id:'synthetic',name:'Демо студия',kind:t.kind,contacts:{phones:['+70000000000']},phone:'+70000000000',goods:[]},{});
    c.phone='+70000000000';c.photos=[];c.theme={...c.theme,layout:t.id,mood,palette:mood==='calm'?CALM[t.id].pals[0]:t.palette,font:mood==='calm'?CALM[t.id].fonts[0]:t.font};
    try {
      const result=await inspectDemoHtml(renderSite(c));
      assert.deepEqual(result.map(r=>r.width),[360,390]);
      const bad=result.filter(r=>r.issues.length);
      console.log(t.id,mood,bad.length?JSON.stringify(bad):'OK at 360/390');
      if(bad.length) failures.push({tpl:t.id,mood,bad});
    } catch(e){console.error(t.id,mood,e.message);failures.push({tpl:t.id,mood,error:e.message});}
  }
}
await Promise.all([run(),run()]);
assert.equal(failures.length,0,JSON.stringify(failures));
