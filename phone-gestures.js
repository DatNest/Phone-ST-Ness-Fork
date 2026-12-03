// CSS-pixel gestures, independent of screen DPI. Slow drags and quick flicks.
export function swipeAccepted(primary,cross,elapsed,extent){
 const d=Math.abs(primary),other=Math.abs(cross),ms=Math.max(16,elapsed);
 return d>other*1.08&&(d>=Math.min(32,Math.max(20,extent*.08))||(d>=12&&d/ms>=.18));
}
export function swipeAxis(dx,dy){
 if(Math.max(Math.abs(dx),Math.abs(dy))<5)return '';
 return Math.abs(dx)>Math.abs(dy)*1.08?'x':Math.abs(dy)>Math.abs(dx)*1.08?'y':'';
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
  // A tap on the fingerprint button bypasses swipe capture completely.
  if(event.target?.closest?.('[data-gp-fingerprint]'))return;
  if(event.button!==0||!event.isPrimary||timer!==null)return;
  g={id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now(),axis:'',height:Math.max(120,lock.clientHeight)};
  lock.dataset.gpGesturing='1';
 });
 lock.addEventListener('pointermove',event=>{
  if(!g||g.id!==event.pointerId)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.axis){g.axis=swipeAxis(dx,dy);if(g.axis==='y'){try{lock.setPointerCapture(g.id);}catch{}}}
  if(g.axis!=='y')return;
  event.preventDefault();
  // Swipe anywhere, even over a notification. No forced layout per move.
  g.drag=Math.min(0,dy);
  transform(g.drag,Math.max(.35,1+g.drag/g.height));
 },{passive:false});
 lock.addEventListener('pointerup',event=>{
  if(!g||g.id!==event.pointerId)return;
  const dy=event.clientY-g.y,dx=event.clientX-g.x,drag=dy;
  const commit=(g.axis==='y'||!g.axis)&&drag<0&&swipeAccepted(drag,dx,performance.now()-g.at,g.height);
  const moved=commit||g.axis==='y'||g.axis==='x';g=null;
  if(moved){suppress=Date.now()+350;finish(commit);}else reset();
 });
 lock.addEventListener('pointercancel',reset);
 lock.addEventListener('lostpointercapture',()=>{if(g)reset();});
 lock.addEventListener('click',event=>{if(event.target?.closest?.('[data-gp-fingerprint]'))return;if(Date.now()<suppress){event.preventDefault();event.stopImmediatePropagation();}},true);
 lock.addEventListener('wheel',event=>{if(event.deltaY>0&&timer===null)finish(true);},{passive:true});
 return reset;
}
