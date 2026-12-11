// Explicit numeric money fields, never arbitrary prose or counts.
export function phoneMonetaryFields(root){
 const out=[],seen=new WeakMap();
 const add=(obj,...keys)=>{if(!obj||typeof obj!=='object')return;if(!seen.has(obj))seen.set(obj,new Set());for(const k of keys)if(Number.isFinite(obj[k])&&!seen.get(obj).has(k)){seen.get(obj).add(k);out.push([obj,k]);}};
 const s=root.social;
 add(s,'ofEarned','ofWallet');
 for(const p of s?.ofPosts||[]){add(p,'price','tips');for(const x of p.comments||[])add(x,'tip');}
 const a=s?.advertising;
 for(const x of [...(a?.offers||[]),...(a?.history||[]),a?.active])add(x,'payment','paid');
 for(const p of [...(s?.tweets||[]),...(s?.igPosts||[])]){add(p.advertisement,'payment');add(p.performance,'adPayment');}
 for(const t of [...(root.twitch?.streams||[]),root.twitch?.myStream]){add(t,'donTotal');for(const x of t?.chat||[])add(x,'don');}
 add(root.casino,'won','lost','bestWin','wagered');
 for(const p of root.channels?.anon?.posts||[])add(p,'revealPrice');
 const at=root.atelier;
 add(at,'tip','fee','servicePrice','goalAmount','goalRaised');
 add(at?.income,'sales','orders','tips','subscriptions');
 for(const p of at?.entries||[]){add(p,'price','tips');for(const c of p.comments||[])add(c,'tip');}
 for(const o of at?.orders||[])add(o,'price');
 for(const e of at?.events||[])add(e,'amount');
 for(const p of at?.people||[])add(p,'spent');
 return out;
}
