import { getMeta,getThreadList,resolveContactKey,phoneAppForThread,isPhoneAppInstalled,withPhoneReadBatch } from './state.js';
import { buildActivityContext } from './phone-activity-core.js';
export function phoneActivityContext({actors=[],includePrivate=true,excludeThread='',excludeDirect=false,budget=12000,allRecentActors=false}={}){
 return withPhoneReadBatch(()=>{
  const root=getMeta(),ctx=SillyTavern.getContext(),user=ctx.name1||'User';
  const threads=includePrivate?getThreadList().map(t=>({...t,app:phoneAppForThread(t.key)})):[];
  let names=actors;
  if(allRecentActors)names=[...actors,...threads.flatMap(t=>t.isGroup?t.members||[]:[t.originalName]),...(root.social?.ofNamedSubscribers||[]).map(r=>r.name),...(root.social?.igPosts||[]).slice(0,8).map(p=>p.author),...(root.social?.tweets||[]).slice(0,8).map(p=>p.author)];
  const cache=new Map(),identity=n=>{const key=String(n||'');if(!key)return '';if(!cache.has(key))cache.set(key,resolveContactKey(key));return cache.get(key);};
  return buildActivityContext({root,threads,actors:names,identity,enabled:isPhoneAppInstalled,user,includePrivate,excludeThread,excludeDirect,budget});
 });
}
