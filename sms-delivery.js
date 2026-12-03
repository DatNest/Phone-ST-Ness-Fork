export function smsTypingDelay(reply,index=0){
 const size=Array.from(String(reply?.text||'')).length;
 return Math.min(1650,Math.max(index===0?240:380,180+size*10+(reply?.photo||reply?.voice?180:0)));
}
export function smsDeliveryId(){return 'sms'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);}
export function deliveryPending(message,delivery){return !!delivery&&message?.deliveryId===delivery.id&&Number.isInteger(message.deliveryOrder)&&message.deliveryOrder>=delivery.revealed;}
export async function revealSmsBatch(replies,{isCurrent,showTyping,reveal,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 for(let i=0;i<replies.length;i++){
  if(!isCurrent())break;
  showTyping(replies[i],i);
  await wait(smsTypingDelay(replies[i],i));
  if(!isCurrent())break;
  reveal(replies[i],i);
 }
}
