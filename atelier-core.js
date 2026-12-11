export function atelierState(root) {
    if (!root.atelier || typeof root.atelier !== 'object') root.atelier = {};
    const s=root.atelier;
    for(const k of ['entries','orders','events','people']) if(!Array.isArray(s[k]))s[k]=[];
    if(!s.income||typeof s.income!=='object')s.income={};
    for(const k of ['sales','orders','tips','subscriptions'])if(!Number.isFinite(s.income[k]))s.income[k]=0;
    for(const k of ['followers','paid','tip','fee','servicePrice','goalAmount','goalRaised'])if(!Number.isFinite(s[k]))s[k]=0;
    if(!['manual','semi','auto'].includes(s.mode))s.mode='semi';
    if(typeof s.auto!=='boolean')s.auto=true;
    if(typeof s.tipsEnabled!=='boolean')s.tipsEnabled=true;
    if(typeof s.salesEnabled!=='boolean')s.salesEnabled=true;
    if(typeof s.lastDay!=='string')s.lastDay='';
    if(typeof s.lastMonth!=='string')s.lastMonth='';
    return s;
}

export function atelierDay(day) {
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return '';
    const n=Date.parse(day+'T00:00:00Z');
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===day?day:'';
}

export function atelierDaysBetween(a,b) {
    return atelierDay(a)&&atelierDay(b)?(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000:0;
}

export function planAtelier(s,date,rng=Math.random) {
    const day=atelierDay(date), fresh=s.entries.filter(p=>!p.started&&!p.archived);
    const newDay=!!day&&day>s.lastDay;
    const daily=newDay&&!!s.lastDay;
    const actions=[];
    const pick=arr=>arr[Math.min(arr.length-1,Math.floor(rng()*arr.length))];
    for(const p of fresh)actions.push({kind:'publish',target:p.id,key:'publish:'+p.id});
    const candidates=[...fresh];
    if(daily){const old=s.entries.filter(p=>!p.archived&&p.started&&(p.kind==='post'||p.stock!==0));if(old.length)candidates.push(pick(old));}
    for(const p of candidates){
        const key=(p.started?day:'first')+':'+p.id;
        actions.push({kind:'attention',target:p.id,key:'attention:'+key,likes:1+Math.floor(rng()*Math.max(3,Math.min(25,s.followers/8+3))),followers:rng()<.45?1:0});
        if(s.salesEnabled&&p.kind!=='post'&&p.price>0&&p.stock!==0&&rng()<.44)actions.push({kind:'sale',target:p.id,key:'sale:'+key,amount:p.price});
        if(s.tipsEnabled&&s.tip>0&&rng()<.35)actions.push({kind:'tip',target:p.id,key:'tip:'+key,amount:s.tip});
    }
    const month=day.slice(0,7);
    if(newDay&&s.fee>0&&s.paid>0&&s.lastMonth&&month>s.lastMonth)actions.push({kind:'renew',key:'renew:'+month,amount:s.fee*s.paid});
    if(candidates.length&&s.fee>0&&rng()<.25)actions.push({kind:'subscribe',key:'subscribe:'+(fresh[0]?.id||day),amount:s.fee});
    if(daily&&s.servicePrice>0&&s.entries.length&&s.orders.filter(o=>['new','working'].includes(o.status)).length<3&&rng()<.48)actions.push({kind:'request',key:'request:'+day,amount:s.servicePrice});
    if(newDay&&s.mode!=='manual')for(const o of s.orders){
        if(s.mode==='auto'&&o.status==='new')actions.push({kind:'accept',target:o.id,key:'accept:'+o.id});
        if(o.status==='working'&&atelierDaysBetween(o.acceptedDay,day)>=Math.max(1,Number(s.workDays)||2))actions.push({kind:'complete',target:o.id,key:'complete:'+o.id,amount:o.price});
    }
    return {day:newDay?day:'',month:newDay?month:'',actions};
}
