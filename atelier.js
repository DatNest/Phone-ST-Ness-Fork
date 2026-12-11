import {atelierState,planAtelier,atelierDay} from './atelier-core.js';
import {getMeta,saveMeta,getSettings,isPhoneAppInstalled,phoneActivityAllowed,isUserName,isBanned} from './state.js';
import {getBank,roundMoney,addTransaction} from './bank.js';
import {rpToday} from './plans.js';
import {genId,generateAtelierFeedback} from './social.js';

const voices=[
 ['mothmilk','warm, lowercase, likes cozy art and creatures'],
 ['fern.exe','reserved collector, specific about designs'],
 ['inkydays','fellow artist, technical questions and dry humor'],
 ['paperfox','enthusiastic, short comments, loves character art'],
 ['velvetvoid','quiet regular, thoughtful, occasional criticism'],
 ['littleorbit','casual collector, playful, uses emoji sparingly'],
 ['soupdraws','artist, candid, sometimes awkward'],
 ['junipertea','craft enthusiast, thoughtful and practical'],
 ['cloudcrumb','friendly lurker, infrequent comments'],
 ['nightjar','concise, prefers unusual designs'],
 ['peachpixel','digital art hobbyist, excited about color'],
 ['stardust.zip','collector, blunt and direct']
];
export function getAtelier(){return atelierState(getMeta());}
export function atelierMoney(n){const v=Number(n);return Number.isFinite(v)?Math.max(0,roundMoney(Math.min(1e9,v))):0;}
function audience(s){
 const options=voices.filter(([name])=>!isUserName(name)&&!isBanned(name,name));
 if(!options.length)return {name:'',voice:''};
 const [name,voice]=options[Math.floor(Math.random()*options.length)];
 let p=s.people.find(x=>x.name===name);
 if(!p){p={name,voice,spent:0,comments:0,purchases:0};s.people.push(p);}
 return p;
}
function event(s,action,person,extra={}){
 const e={id:action.key,kind:action.kind,target:action.target||'',author:person?.name||'',day:rpToday(),time:Date.now(),...extra};
 s.events.unshift(e);s.events=s.events.slice(0,150);return e;
}
function pay(s,action,person,label,category){
 const amount=atelierMoney(action.amount);
 if(!amount)return 0;
 const tx=addTransaction({amount,label:'Atelier · '+label,category:'творчество',silent:true});
 if(!tx)throw Error('Не удалось зачислить доход');
 s.income[category]=roundMoney(s.income[category]+amount);
 if(person?.name)person.spent=roundMoney((person.spent||0)+amount);
 return amount;
}
function complete(s,o,action){
 if(!o||o.status!=='working')return false;
 const person=s.people.find(p=>p.name===o.author);
 const amount=pay(s,{...action,amount:o.price},person,'заказ: '+o.title,'orders');
 o.status='done';o.completedDay=rpToday();event(s,action,person,{amount,title:o.title,feedback:true});
 return true;
}
export function setAtelierOrder(id,status){
 const s=getAtelier(),o=s.orders.find(x=>x.id===id);
 if(!o)return false;
 if(status==='working'&&o.status==='new'){o.status='working';o.acceptedDay=rpToday();if(!o.acceptedDay)o.acceptedDay='';}
 else if(status==='done'&&o.status==='working'){complete(s,o,{kind:'complete',key:'complete:'+id,target:id,amount:o.price});}
 else if(status==='declined'&&o.status==='new')o.status='declined';
 else return false;
 saveMeta();return true;
}
export function tickAtelier(){
 if(!isPhoneAppInstalled('atelier')||!phoneActivityAllowed()||getSettings().isEnabled===false)return 0;
 const s=getAtelier(),plan=planAtelier(s,rpToday());
 let changed=0;
 for(const a of plan.actions){
  if(s.events.some(e=>e.id===a.key))continue;
  const p=s.entries.find(x=>x.id===a.target),o=s.orders.find(x=>x.id===a.target);
  if(a.kind==='publish'){if(p)p.started=true;changed++;continue;}
  if(a.kind==='accept'){if(o?.status==='new'){o.status='working';o.acceptedDay=plan.day;}changed++;continue;}
  if(a.kind==='complete'){if(complete(s,o,a))changed++;continue;}
  const person=audience(s);
  if(!person.name)continue;
  if(a.kind==='attention'&&p){p.likes=(p.likes||0)+a.likes;s.followers+=a.followers;event(s,a,person,{title:p.title,feedback:true});}
  else if(a.kind==='sale'&&p&&p.stock!==0&&!p.archived){const amount=pay(s,a,person,'продажа: '+p.title,'sales');if(!amount)continue;if(p.stock>0)p.stock--;p.sold=(p.sold||0)+1;person.purchases++;event(s,a,person,{amount,title:p.title,feedback:true});}
  else if(a.kind==='tip'&&p){const amount=pay(s,a,person,'чаевые','tips');if(!amount)continue;p.tips=roundMoney((p.tips||0)+amount);if(s.goalAmount>0)s.goalRaised=roundMoney(Math.min(s.goalAmount,s.goalRaised+amount));event(s,a,person,{amount,title:p.title,feedback:true});}
  else if(a.kind==='subscribe'){const amount=pay(s,a,person,'подписка','subscriptions');if(!amount)continue;s.paid++;event(s,a,person,{amount});}
  else if(a.kind==='renew'){const amount=pay(s,a,null,'продление подписок','subscriptions');if(!amount)continue;event(s,a,null,{amount});}
  else if(a.kind==='request'){const id=genId(),title=s.serviceTitle||'Творческий заказ';const order={id,title,author:person.name,price:atelierMoney(a.amount),status:s.mode==='auto'?'working':'new',acceptedDay:s.mode==='auto'?plan.day:'',day:plan.day};s.orders.unshift(order);event(s,{...a,target:id},person,{title,feedback:true});}
  else continue;
  changed++;
 }
 if(plan.day){s.lastDay=plan.day;s.lastMonth=plan.month;for(const o of s.orders)if(o.status==='working'&&!o.acceptedDay)o.acceptedDay=plan.day;}
 if(changed||plan.day)saveMeta();
 return changed;
}
export function createAtelierEntry(data){
 const s=getAtelier();
 if(s.entries.length>=100)throw Error('Достигнут лимит 100 работ. Удали ненужную запись.');
 const kind=['post','adopt','ych','digital'].includes(data.kind)?data.kind:'post';
 const title=String(data.title||'').trim().slice(0,100),description=String(data.description||'').trim().slice(0,1200),imgDesc=String(data.imgDesc||'').trim().slice(0,2000);
 const image=typeof data.image==='string'&&/^data:image\/(jpeg|png|webp);base64,/i.test(data.image)?data.image:null;
 if(!title||(!description&&!imgDesc&&!image))throw Error('Добавь название и описание или изображение.');
 const price=kind==='post'?0:atelierMoney(data.price);
 if(kind!=='post'&&!price)throw Error('Укажи цену товара.');
 const p={id:genId(),kind,title,description,imgDesc,image,price,stock:kind==='adopt'?1:kind==='ych'?Math.max(1,Math.min(50,Math.floor(Number(data.stock)||1))):-1,likes:0,sold:0,tips:0,comments:[],day:rpToday(),started:false};
 s.entries.unshift(p);saveMeta();return p;
}
export function replyAtelier(id,text){
 const p=getAtelier().entries.find(x=>x.id===id),v=String(text||'').trim().slice(0,500);
 if(!p||!v)return false;
 p.comments.push({id:genId(),author:'user',text:v});p.comments=p.comments.slice(-40);saveMeta();return true;
}
const pending=new WeakSet();
export function atelierBusy(){return pending.has(getMeta());}
export async function refreshAtelierFeedback(){
 const owner=getMeta(),s=getAtelier(),version=getSettings().phoneActivityVersion,currency=getBank().currency;
 if(pending.has(owner)||!phoneActivityAllowed(version)||!isPhoneAppInstalled('atelier'))return 0;
 const events=s.events.filter(e=>e.feedback&&!e.text&&e.author).slice(0,8);
 if(!events.length)return 0;
 const tasks=events.map(e=>{
   const p=s.entries.find(x=>x.id===e.target),o=s.orders.find(x=>x.id===e.target),person=s.people.find(x=>x.name===e.author);
   return {id:e.id,kind:e.kind,author:e.author,voice:person?.voice||'',title:e.title,description:p?[p.description,p.imgDesc].filter(Boolean).join('\n'):o?.brief||'',previous:p?.comments?.slice(-5).map(c=>({author:c.author,text:c.text}))||[]};
 });
 pending.add(owner);
 try{
  const result=await generateAtelierFeedback(tasks);
  if(getMeta()!==owner||!phoneActivityAllowed(version)||!isPhoneAppInstalled('atelier')||getBank().currency!==currency)return 0;
  let n=0;
  for(const t of tasks){
   const e=s.events.find(x=>x.id===t.id&&!x.text),r=result.find(x=>x?.id===t.id),v=typeof r?.text==='string'?r.text.trim().slice(0,500):'';
   if(!e||!v)continue;
   e.text=v;
   const p=s.entries.find(x=>x.id===e.target),o=s.orders.find(x=>x.id===e.target),person=s.people.find(x=>x.name===e.author);
   if(p){p.comments.push({id:e.id,author:e.author,text:v,tip:e.kind==='tip'?e.amount:0,review:e.kind==='sale'});p.comments=p.comments.slice(-40);if(person)person.comments++;}
   if(o&&e.kind==='request')o.brief=v;
   if(o&&e.kind==='complete')o.review=v;
   n++;
  }
  if(n)saveMeta();return n;
 }finally{pending.delete(owner);}
}
