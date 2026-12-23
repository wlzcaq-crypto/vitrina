// Прядь волос на первом экране салона: холст [data-hair], опорные точки и густота в JSON.
// Цвет берётся из --pick ближайшего [data-optbox], при смене плавно перетекает. Скрипт подключает LOOK_SCRIPT (calm.js).
export const HAIR_SCRIPT = `/* салон: прядь волос. Рисуется тонкими линиями, качается, отвечает на движение и меняет оттенок */
var hc=d.querySelector('canvas[data-hair]');if(hc&&hc.getContext){(function(){
  var g=hc.getContext('2d'),host=hc.closest('[data-optbox]')||hc.parentNode,W=0,H=0,px=1,seed=11,LV=22,shown=true,push=0,want=0,last=0,slow=0;
  function rnd(){return(seed=seed*16807%2147483647)/2147483647}
  function hex(h){h=h.trim().replace('#','');return[0,2,4].map(function(i){return parseInt(h.substr(i,2),16)})}
  function mx(a,b,t){return a.map(function(v,i){return v+(b[i]-v)*t})}
  /* пряди: опорные точки в долях холста, ширина, число волос, где блестит */
  var K=JSON.parse(hc.getAttribute('data-hair')).map(function(k){var L=[],n=Math.round(k.n*(innerWidth<760?.55:1));
    for(var i=0;i<n;i++){var u=-1+2*(i+rnd())/n;L.push({u:(u<0?-1:1)*Math.pow(Math.abs(u),.9)*(1+(rnd()-.4)*.16),z:rnd(),a:.04+rnd()*rnd()*.22,q:3+rnd()*5,p:rnd()*6.3,b:rnd()*.05-.025,s:(rnd()-.5)*.34,e:.66+Math.pow(rnd(),.7)*.34,c:0})}
    var c1=rnd()*6,c2=rnd()*6;L.forEach(function(o){o.c=Math.sin(o.u*17+c1)*.09+Math.sin(o.u*41+c2)*.08});L.sort(function(a,b){return a.z-b.z});k.L=L;return k});
  var cur=null,from=null,to=null,t0=0;
  function pick(){return hex(getComputedStyle(host).getPropertyValue('--pick')||'#A8481E')}
  function size(){var r=hc.getBoundingClientRect();if(!r.width)return;px=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;hc.width=Math.round(W*px);hc.height=Math.round(H*px)}
  function draw(time){if(!W)return;g.setTransform(px,0,0,px,0,0);g.clearRect(0,0,W,H);g.lineCap='round';g.lineJoin='round';
    var c=cur,dk=mx(c,[14,4,8],.66),lt=mx(c,[255,214,160],.34),sp=mx(c,[255,246,232],.74),ramp=[];
    for(var i=0;i<LV;i++){var x=i/(LV-1),v=x<.45?mx(dk,c,x/.45):x<.75?mx(c,lt,(x-.45)/.3):mx(lt,sp,(x-.75)/.25);ramp.push('rgb('+v.map(Math.round).join(',')+')')}
    K.forEach(function(k){var P=k.p.map(function(p,i){var y=p[1]*H,sw=(Math.sin(time*.00055+i*.7+k.w*9)*.007+push*.03)*W*Math.min(1.3,i*.32);return[p[0]*W+sw,y]}),m=P.length-1,N=k.s||64,C=[],half=k.w*W/2;
      for(var i=0;i<=N;i++){var x=Math.min(i/N*m,m-1e-6),j=Math.floor(x),f=x-j,G=function(q){return P[Math.max(0,Math.min(m,q))]},a=G(j-1),b=G(j),e=G(j+1),h=G(j+2);
        C.push([0,1].map(function(q){return.5*(2*b[q]+(e[q]-a[q])*f+(2*a[q]-5*b[q]+4*e[q]-h[q])*f*f+(3*b[q]-a[q]-3*e[q]+h[q])*f*f*f)}))}
      for(i=0;i<=N;i++){var A=C[Math.max(0,i-1)],B=C[Math.min(N,i+1)],dx=B[0]-A[0],dy=B[1]-A[1],l=Math.hypot(dx,dy)||1,t=i/N,w=half*(t<.6?.86+.14*Math.sin(t/.6*3.14):.86*Math.pow(Math.cos((t-.6)/.4*1.5),.8));C[i][2]=-dy/l*w;C[i][3]=dx/l*w}
      /* четыре слоя снизу вверх, внутри слоя линии собраны по тону: так это быстро */
      for(var s=0;s<5;s++){var B2=[];for(i=0;i<LV;i++)B2.push(new Path2D());var lo=Math.floor(k.L.length*s/5),hi=Math.floor(k.L.length*(s+1)/5);
        for(var n=lo;n<hi;n++){var o=k.L[n],pv=null,end=Math.round(o.e*N);
          for(i=0;i<=end;i++){t=i/N;var u=o.u+Math.sin(t*o.q+o.p)*o.a*(.5+t)+(t>.62?(t-.62)*(o.z-.5)*2.4:0),X=C[i][0]+C[i][2]*u,Y=C[i][1]+C[i][3]*u;
            if(pv){var br=.4+s*.03-.34*o.u*o.u-.13*o.u*k.d+o.s*.5+o.c*(.6+.4*Math.sin(t*7+o.u*3));for(var z=0;z<k.g.length;z++){var dd=(t-k.g[z]-o.b*1.2+o.u*.04*k.d)/.1;br+=.42*Math.exp(-dd*dd)*(1-.7*o.u*o.u)*(.7+o.s+o.c*1.6)}
              var q=Math.max(0,Math.min(LV-1,Math.round(br*(LV-1)+(o.b*20)*1.6)));B2[q].moveTo(pv[0],pv[1]);B2[q].lineTo(X,Y)}
            pv=[X,Y]}}
        g.lineWidth=s===0?2.6:s<3?1.1:.75;for(i=0;i<LV;i++){g.strokeStyle=ramp[i];g.stroke(B2[i])}}})}
  function same(a,b){return a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]}
  function frame(now){if(!hc.isConnected)return;if(shown&&now-last>32){if(last&&now-last>70&&now-last<400)slow++;last=now;push+=(want-push)*.07;want*=.96;
      if(to&&t0){var x=Math.min(1,(now-t0)/600);cur=mx(from,to,x*x*(3-2*x));if(x===1)t0=0}
      var a=performance.now();draw(now);if(performance.now()-a>26)slow++;}
    if(slow<5||t0)requestAnimationFrame(frame);else busy=false}
  var busy=false;function go(){if(!busy){busy=true;requestAnimationFrame(frame)}}
  cur=to=pick();size();draw(0);
  new MutationObserver(function(){var c=pick();if(!same(c,to)){from=cur;to=c;if(rm||still){cur=c;draw(0)}else{t0=performance.now();go()}}}).observe(host,{attributes:true,attributeFilter:['style']});
  if(window.ResizeObserver)new ResizeObserver(function(){size();draw(performance.now())}).observe(hc);
  if(!rm&&!still){host.addEventListener('pointermove',function(e){want=Math.max(-1,Math.min(1,want+e.movementX/260))});
    new IntersectionObserver(function(e){shown=e[0].isIntersecting}).observe(hc);go()}
})()}`;
