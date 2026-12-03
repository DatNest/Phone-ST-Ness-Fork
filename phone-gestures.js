// CSS-pixel gestures, independent of screen DPI. Slow drags and quick flicks.
export function swipeAccepted(primary,cross,elapsed,extent){
 const d=Math.abs(primary),other=Math.abs(cross),ms=Math.max(16,elapsed);
 return d>other*1.15&&(d>=Math.min(46,Math.max(28,extent*.13))||(d>=17&&d/ms>=.24));
}
export function swipeAxis(dx,dy){
 if(Math.max(Math.abs(dx),Math.abs(dy))<8)return '';
 return Math.abs(dx)>Math.abs(dy)*1.15?'x':Math.abs(dy)>Math.abs(dx)*1.15?'y':'';
}
export const motionDuration=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:170;
export function bindLockSwipe(lock,unlock){
 let g=null,timer=null,suppress=0;
 const transform=(y,opacity=1)=>{lock.style.transform='translate3d(0,'+y+'px,0)';lock.style.opacity=String(opacity);};
 function reset(){clearTimeout(timer);timer=null;g=null;lock.style.transition='';transform(0);delete lock.dataset.gpGesturing;}
 function finish(commit){
  const duration=motionDuration();lock.style.transition='transform '+duration+'ms cubic-bezier(.2,.8,.2,1), opacity '+duration+'ms ease';
  if(commit){lock.dataset.gpGesturing='1';transform(-Math.max(100,lock.clientHeight),0);suppress=Date.now()+duration+300;
   timer=setTimeout(()=>{if(lock.isConnected)unlock();reset();},duration);}
  else{transform(0);timer=setTimeout(reset,duration);}
 }
 lock.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary||timer!==null)return;
  g={id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now(),axis:'',notes:event.target.closest('.gp-lock-notes')};
  if(g.notes){g.scroll=g.notes.scrollTop;}
  lock.dataset.gpGesturing='1';
 });
 lock.addEventListener('pointermove',event=>{
  if(!g||g.id!==event.pointerId)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.axis){g.axis=swipeAxis(dx,dy);if(g.axis==='y'){try{lock.setPointerCapture(g.id);}catch{}}}
  if(g.axis!=='y')return;
  event.preventDefault();
  if(g.notes&&g.notes.scrollHeight>g.notes.clientHeight+3){
   const max=g.notes.scrollHeight-g.notes.clientHeight;
   const target=g.scroll-dy;g.notes.scrollTop=Math.max(0,Math.min(max,target));
   if(target<=max&&target>=0)return;
   // At the end of the notification list, an upward pull can unlock.
   g.drag=Math.min(0,-(target-max));if(target<0)g.drag=0;
  }else g.drag=Math.min(0,dy);
  transform(g.drag,Math.max(.35,1+g.drag/Math.max(120,lock.clientHeight)));
 },{passive:false});
 lock.addEventListener('pointerup',event=>{
  if(!g||g.id!==event.pointerId)return;
  const dy=event.clientY-g.y,dx=event.clientX-g.x,drag=g.notes&&g.notes.scrollHeight>g.notes.clientHeight+3?(g.drag||0):dy;
  const commit=g.axis==='y'&&drag<0&&swipeAccepted(drag,dx,performance.now()-g.at,lock.clientHeight);
  const moved=g.axis==='y'||g.axis==='x';g=null;
  if(moved){suppress=Date.now()+350;finish(commit);}else reset();
 });
 lock.addEventListener('pointercancel',reset);
 lock.addEventListener('lostpointercapture',()=>{if(g)reset();});
 lock.addEventListener('click',event=>{if(Date.now()<suppress){event.preventDefault();event.stopImmediatePropagation();}},true);
 lock.addEventListener('wheel',event=>{if(event.deltaY>0&&!timer){const list=event.target.closest('.gp-lock-notes');if(!list||list.scrollTop+list.clientHeight>=list.scrollHeight-3)finish(true);}},{passive:true});
 return reset;
}
