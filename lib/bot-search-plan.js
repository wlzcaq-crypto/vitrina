// The factory is embedded (toString) in the private webhook; keep it self-contained.
export function planService(groups, filters) {
  const limits=[10,25,50], sites=['none','all'], books=['yclients','dikidi','maps','online'];
  const names={yclients:'YCLIENTS',dikidi:'DIKIDI',maps:'записи в Картах',online:'любой онлайн-записи'};
  const providers={'yandex':'Яндекс Карты','2gis-web':'2ГИС','2gis':'2ГИС API'};
  const e=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const clean=(x,max)=>typeof x==='string' && x.length<=max && x.trim().length>0 && !/[\x00-\x1f<>]/.test(x) && x===x.trim();
  const validOwner=o=>typeof o==='string' && /^[1-9]\d{0,19}$/.test(o);
  const key=o=>{if(!validOwner(o))throw Error('owner');return 'bot:search-plan:1:'+o};
  const get=async(db,o)=>{const [r]=await db([['GET',key(o)]]); if(!r)return {r:'',p:null}; let p;try{p=JSON.parse(r)}catch{};return {r,p}};
  const cas=async(db,o,raw,p)=>{const ttl=Math.max(1,Math.ceil((p.until-Date.now())/1000));
    const [changed]=await db([['EVAL',"if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]); return 1",1,key(o),raw||'',JSON.stringify(p),String(ttl)]]);return Number(changed)===1};
  const ok=p=>p&&validOwner(p.owner)&&/^[a-z0-9]{2,30}$/.test(p.id)&&Number.isSafeInteger(p.rev)&&Number.isFinite(p.until)&&p.until>Date.now();
  function valid(p){return ok(p)&&clean(p.city,60)&&clean(p.query,80)&&limits.includes(p.limit)&&sites.includes(p.siteFilter)&&Object.hasOwn(providers,p.provider)&&Array.isArray(p.noBooking)&&p.noBooking.length<=4&&p.noBooking.every(k=>books.includes(k))}
  function fresh(owner,id,now=Date.now()){if(!validOwner(owner)||!/^[a-z0-9]{2,30}$/.test(id))throw Error('id');return {id,owner,rev:0,status:'draft',city:'',query:'',siteFilter:'none',provider:'yandex',noBooking:[],limit:10,until:now+3600000}}
  const change=(p,values)=>({...p,...values,rev:p.rev+1});
  const payload=p=>{if(!valid(p))throw Error('Неверные параметры поиска');return {city:p.city,queries:[p.query],limit:p.limit,target:p.limit,providers:[p.provider],siteFilter:p.siteFilter,noBooking:[...p.noBooking],plannedSearch:true}};
  const B=(text,callback_data)=>({text,callback_data});
  function view(p,screen='main',idx=-1){
    const tag=(act,...args)=>['qp',p.id,p.rev,act,...args].join(':');const btn=(text,act,...args)=>B(text,tag(act,...args));const home=[B('🏠 Меню','m')],back=[[btn('← Параметры','main')]];
    const summary=['Город: '+e(p.city||'не выбран'),'Категория: '+e(p.query||'не выбрана'),'Найти до '+p.limit+' заведений','Источник: '+e(providers[p.provider]),'Сайт: '+e((filters.find(x=>x.id===p.siteFilter)||{}).name||p.siteFilter),p.noBooking.length?'Без: '+p.noBooking.map(k=>names[k]).join(', '):'Онлайн-запись: без фильтра'].join('\n');
    if(p.status==='queued')return ['⏳ <b>Поиск ждёт свободную Витрину на ПК</b>\n\n'+summary+'\n\nДействует 2 часа после подтверждения. Без сообщений клиентам.',[[btn('Отменить задание','cancel')],home]];
    if(p.status==='claimed')return ['💻 ПК забрал задание. Повторно оно не запустится. Ход и результат покажет Витрина.',[home]];
    if(!['draft','queued','claimed'].includes(p.status))return [({cancelled:'Задание отменено.',started:'ПК принял задание. Ход и результат поиска придут в чат.',failed:'Не удалось запустить поиск. Повтор автоматически не выполняется.'})[p.status]||'Задание закрыто.',[[btn('Новый план','new')],home]];
    if(screen==='city')return ['🏙 Выберите город или отправьте текст <code>/city Казань</code>.',[[btn('Москва','cityset',0),btn('Санкт-Петербург','cityset',1)],[btn('Казань','cityset',2),btn('Екатеринбург','cityset',3)],...back]];
    if(screen==='cat'){const rows=[];for(let i=0;i<groups.length;i+=2)rows.push(groups.slice(i,i+2).map((g,j)=>btn(g.name,'group',i+j)));return ['📂 Выберите раздел или отправьте <code>/query кофейня</code>.',[...rows,...back]]}
    if(screen==='group' && groups[idx]){const rows=[],qs=groups[idx].queries;for(let i=0;i<qs.length;i+=2)rows.push(qs.slice(i,i+2).map((q,j)=>btn(q,'qset',idx,i+j)));return ['📂 '+e(groups[idx].name),[...rows,[btn('← Разделы','cat')]]]}
    if(screen==='filter')return ['Фильтры по записи сочетаются. Неизвестная запись не считается отсутствующей.',[...books.map(k=>[btn((p.noBooking.includes(k)?'✓ ':'')+'Без '+names[k],'book',k)]),...sites.map(k=>[btn((p.siteFilter===k?'✓ ':'')+(filters.find(x=>x.id===k)||{}).name,'site',k)]),...back]];
    if(screen==='prov')return ['Где искать? Для официального API 2ГИС на ПК нужен настроенный ключ.',[...Object.entries(providers).map(([k,v])=>[btn(v,'provider',k)]),...back]];
    if(screen==='limit')return ['Сколько заведений найти максимум?',[limits.map(n=>btn(String(n),'num',n)),...back]];
    if(screen==='review'&&valid(p))return ['<b>Подтвердите новый поиск</b>\n\n'+summary+'\n\nПК выполнит задание, когда Витрина будет открыта. Сообщения клиентам не отправляются.',[[btn('Подтвердить поиск','confirm')],...back]];
    return ['🗓 <b>План поиска</b>\n\n'+summary+'\n\nЧерновик доступен 1 час. Сначала выберите город и категорию.',[[btn('🏙 Город','city'),btn('📂 Категория','cat')],[btn('Количество','limit'),btn('Фильтры','filter'),btn('Источник','prov')],...(valid(p)?[[btn('Проверить и продолжить','review')]]:[]),[btn('Отменить','cancel')],home]];
  }
  async function handle({db,owner,text='',data='',id,now=Date.now()}){
    if(!validOwner(owner))return null;
    const {r,p}=await get(db,owner);const newState=async()=>{const n=fresh(owner,id,now);return await cas(db,owner,r,n)?view(n):['План уже изменился. Откройте /plansearch ещё раз.',[]]};
    if(!ok(p)||p.owner!==owner){if(data.startsWith('qp:')||/^\/(city|query)\b/i.test(text))return ['План устарел. Откройте /plansearch.',[]];return newState()}
    if(data==='sr'||text==='/plansearch'||text==='/search'||text==='🔍 Поиск')return view(p);
    let next=null,to='main';let parsed=data.split(':'),a=parsed[3],b=parsed[4],c=parsed[5];
    if(data && (parsed[0]!=='qp'||parsed[1]!==p.id||String(p.rev)!==parsed[2]))return view(p);
    if((p.status==='cancelled'||p.status==='started'||p.status==='failed')&&a==='new')return newState();
    if(a==='cancel'&&['draft','queued'].includes(p.status))next=change(p,{status:'cancelled'});
    else if(p.status!=='draft')return view(p);
    else if(/^\/(city|query)\s/i.test(text)){const [,k,v]=/^\/(city|query)\s+([\s\S]*)$/i.exec(text)||[];const value=(v||'').trim();if(!clean(value,k==='city'?60:80))return ['Введите короткое название без разметки и переводов строк.',view(p)[1]];next=change(p,{[k.toLowerCase()]:value})}
    else if(a==='cityset'&&['0','1','2','3'].includes(b))next=change(p,{city:['Москва','Санкт-Петербург','Казань','Екатеринбург'][+b]});
    else if(a==='qset'&&/^\d+$/.test(b)&&/^\d+$/.test(c)&&groups[+b]?.queries[+c])next=change(p,{query:groups[+b].queries[+c]});
    else if(a==='book'&&books.includes(b)){next=change(p,{noBooking:p.noBooking.includes(b)?p.noBooking.filter(x=>x!==b):[...p.noBooking,b]});to='filter'}
    else if(a==='site'&&sites.includes(b)){next=change(p,{siteFilter:b});to='filter'}
    else if(a==='num'&&limits.includes(+b))next=change(p,{limit:+b});
    else if(a==='provider'&&Object.hasOwn(providers,b))next=change(p,{provider:b});
    else if(a==='confirm'&&valid(p))next=change(p,{status:'queued',until:now+7200000});
    else return view(p,a||'main',Number(b));
    if(await cas(db,owner,r,next))return view(next,to);
    return ['Задание уже изменилось. Нажмите /plansearch, чтобы проверить статус.',[]];
  }
  async function consume(db,owner,canRun,run) {
    if(!validOwner(owner)||!canRun())return false;
    const {r,p}=await get(db,owner);if(!valid(p)||p.status!=='queued'||p.owner!==owner||!canRun())return false;
    const taken=change(p,{status:'claimed'});if(!await cas(db,owner,r,taken))return false;
    // At-most-once: a crash after claiming must never replay a search.
    let result='failed';try{if(canRun()&&taken.until>Date.now()&&await run(payload(taken)))result='started'}finally{await cas(db,owner,JSON.stringify(taken),change(taken,{status:result}))}
    return result==='started';
  }
  return {handle,consume,fresh,view,valid,payload};
}
