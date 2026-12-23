// The journal exists only for a human-paused queue. It never schedules a delivery.
import fs from 'node:fs';
import path from 'node:path';

export function createQueuePause(dir) {
  const file = path.join(dir,'outreach-paused-v1.json');
  let paused = false, wake = null;
  let until = 0, uncertain = null;
  const count = v => Math.max(0, Math.floor(Number(v) || 0));
  const ids = xs => Array.isArray(xs) ? [...new Set(xs.filter(x => typeof x === 'string' && x.length && x.length <= 256))] : [];
  function persist(s) {
    if (!paused) return;
    const pending = {v:1,queue:ids(s.queue),later:ids(s.later),opts:s.opts,total:s.total,sent:s.sent,demos:s.demos,
      sinceBreak:s.sinceBreak,failures:s.failures,startedAt:s.startedAt,notBefore:Math.max(until,s.nextAt || 0),
      // An interrupted active item may have gone out. Never put it back automatically.
      uncertain:s.busy && s.current ? s.current.id : uncertain,
      // показанное, но ещё не отправленное сообщение на диск не пишем: после перезапуска покажем заново
      trialOk:s.trialOk===true && !s.approved,brake:s.brake || null};
    fs.writeFileSync(file+'.tmp',JSON.stringify(pending),{encoding:'utf8',mode:0o600,flush:true});
    fs.renameSync(file+'.tmp',file);
  }
  function restore(s) {
    let v; try { v = JSON.parse(fs.readFileSync(file,'utf8')); }
    catch (e) { if(e.code === 'ENOENT') return false; throw Error('Не удалось прочитать сохранённую паузу очереди'); }
    if(v.v!==1 || !Array.isArray(v.queue) || !Array.isArray(v.later)) throw Error('Повреждена сохранённая пауза очереди');
    uncertain=typeof v.uncertain === 'string'?v.uncertain:null;
    const queue=ids(v.queue).filter(id=>id!==uncertain), later=ids(v.later).filter(id=>id!==uncertain && !queue.includes(id));
    Object.assign(s,{queue,later,opts:{demo:v.opts?.demo===true,check:v.opts?.check!==false,again:v.opts?.again===true,promo:v.opts?.promo===true,trial:v.opts?.trial!==false,variant:typeof v.opts?.variant==='string'?v.opts.variant:''},
      total:count(v.total),sent:count(v.sent),demos:count(v.demos),sinceBreak:count(v.sinceBreak),failures:count(v.failures),startedAt:count(v.startedAt),
      trialOk:v.trialOk===true,brake:typeof v.brake?.why==='string'?{at:count(v.brake.at),why:v.brake.why.slice(0,300)}:null});
    until=count(v.notBefore); paused=true; return true;
  }
  function pause(s, floor=0) { const was=paused; paused=true; until=Math.max(until,floor); try{persist(s);}catch(e){paused=was;throw e;} }
  function release() { fs.rmSync(file,{force:true}); paused=false; uncertain=null; wake?.(); wake=null; }
  async function wait(){while(paused) await new Promise(resolve=>{wake=resolve;});}
  return {pause,persist,restore,release,wait,get paused(){return paused;},get uncertain(){return uncertain;},
    get notBefore(){return until;},setSchedule(ts){until=Number(ts)||0;},resetSchedule(){until=0;}};
}
