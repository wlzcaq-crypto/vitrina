// Self-contained: this exact function is also embedded into the hosted webhook.
export function draftScreen(id,l,cmd,key,page,labels,stamp) {
  const B=(text,callback_data)=>({text,callback_data}), back=B('⬅️ К карточке','l:'+id);
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  if(!l) return ['Карточка больше не доступна.',[[B('🏠 Меню','m')]]];
  const dr=l.dr || {}, entries=Object.keys(labels).filter(k=>Object.hasOwn(dr,k) && typeof dr[k]==='string' && dr[k].trim());
  const title='<b>'+esc(Array.from(l.n||'Карточка').slice(0,90).join(''))+'</b>';
  const footer=stamp?'\n<i>Офлайн-копия · '+esc(stamp)+'</i>':'';
  const reply=key?.startsWith('r_'), menu=B(reply?'⬅️ Ответы':'⬅️ Тексты',(reply?'br:':'bm:')+id+(reply?':'+Math.max(0,Math.floor(entries.filter(k=>k.startsWith('r_')).indexOf(key)/6)):''));
  if(cmd==='bd' || cmd==='bu'){
    const url=cmd==='bu', body=url?l.du:entries.includes(key)?dr[key]:'';
    if(typeof body!=='string' || !body) return ['Текст пока не сохранён. Обновите копию из программы.',[[menu,back]]];
    // Use UTF-16 budget (Telegram) without splitting a surrogate pair. Preserve every character.
    const chunks=[];let chunk='';
    for(const c of body){if(chunk.length+c.length>2600){chunks.push(chunk);chunk='';}chunk+=c;} if(chunk)chunks.push(chunk);
    const p=Math.min(chunks.length-1,Math.max(0,Math.floor(Number(page)||0)));
    const txt=title+' · '+esc(url?'Ссылка на демо':labels[key])+footer+(chunks.length>1?'\nЧасть '+(p+1)+' из '+chunks.length:'')+'\n\n<code>'+esc(chunks[p])+'</code>';
    const kb=[];if(body.length<=256) kb.push([{text:url?'Скопировать ссылку':'Скопировать текст',copy_text:{text:body}}]);
    if(chunks.length>1){const row=[];if(p)row.push(B('◀️','bd:'+id+':'+key+':'+(p-1)));if(p+1<chunks.length)row.push(B('▶️','bd:'+id+':'+key+':'+(p+1)));kb.push(row);}
    kb.push([menu,back]);return [txt,kb];
  }
  const replies=cmd==='br', group=entries.filter(k=>k.startsWith('r_')===replies), count=Math.max(1,Math.ceil(group.length/6));
  const p=Math.min(count-1, Math.max(0,Math.floor(Number(key)||0))), kb=group.slice(p*6,p*6+6).map(k=>[B(labels[k],'bd:'+id+':'+k+':0')]);
  let note=replies?'Выберите реплику клиента, чтобы посмотреть ответ.':'Выберите вариант. Внутри будет весь текст. Нажатие ничего клиенту не отправляет.';
  if(!group.length) note='Для этой карточки пока нет сохранённых текстов. Откройте Витрину и дождитесь синхронизации.';
  if(count>1){const row=[];if(p)row.push(B('◀️','br:'+id+':'+(p-1)));if(p+1<count)row.push(B('▶️','br:'+id+':'+(p+1)));kb.push(row);}
  if(!replies && entries.some(k=>k.startsWith('r_')))kb.push([B('💬 Ответы клиенту','br:'+id+':0')]);
  if(!replies && l.du)kb.push([B('🔗 Скопировать демо','bu:'+id)]);
  kb.push(replies?[B('⬅️ Тексты','bm:'+id),back]:[back]);
  return [title+' · '+(replies?'Ответы клиенту':'Тексты')+footer+'\n\n'+note,kb];
}