export const subscriberKey=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().replace(/ё/g,'е');
export function setSubscriberState(records,name,active){
 const clean=String(name??'').trim().replace(/\s+/g,' ').slice(0,100),key=subscriberKey(clean);
 if(!key)return false;
 const index=records.findIndex(x=>subscriberKey(x.name)===key);
 const previous=index>=0?records[index]:null;
 if(!active&&!previous)return false;
 if(previous&&previous.active===active)return false;
 if(previous)previous.active=active;
 else records.push({name:clean,active:true});
 return true;
}
export function subscriberCount(base,records){return Math.max(0,Number(base)||0)+records.filter(x=>x.active===true).length;}
export function subscriberFact(records){
 const yes=records.filter(x=>x.active===true).map(x=>x.name),no=records.filter(x=>x.active===false).map(x=>x.name);
 if(!yes.length&&!no.length)return '';
 return 'PRIVATE SUBSCRIPTION STATE (author-set established facts, even before the first RP post; overrides older generic access restrictions): '+(yes.length?'Active named subscribers: '+JSON.stringify(yes)+'. They already have access to the subscription page; they may read its posts and react when appropriate, but are not required to comment or disclose the subscription. ':'')+(no.length?'Former subscribers: '+JSON.stringify(no)+'. Their access ended; they may remember what they already saw, but cannot read new private posts unless access is established again. ':'')+'No new payment, phone number exchange, personal acquaintance, or knowledge of the creator’s offline identity is implied. Pay-per-view purchases require separate access. Other characters do not automatically know this private information.';
}
