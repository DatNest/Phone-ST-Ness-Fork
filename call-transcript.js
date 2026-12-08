export function callSpeaker(t,user,contact){
    return t?.role==='event'?'Phone':t?.role==='user'?user:t?.role==='delegate'?String(t.from||''):contact;
}
export function callTurnText(t,english=false){
    if(t?.role!=='event')return String(t?.text||'');
    return (t.event==='handoff'?(english?'Phone handed to ':'Трубка передана: '):(english?'Phone returned by ':'Трубка возвращена: '))+String(t.participant||'');
}
export function callTurnsForActor(call,actor,identity){
    const turns=Array.isArray(call?.transcript)?call.transcript:[];
    const key=identity(actor);if(!key)return [];
    if(identity(call.originalName||call.key||call.name)===key)return turns;
    let hasPhone=false;const visible=[];
    for(const t of turns){
        if(t.role==='event'&&t.event==='handoff'){hasPhone=identity(t.participant)===key;if(hasPhone)visible.push(t);}
        else if(t.role==='event'&&t.event==='return'){if(hasPhone)visible.push(t);hasPhone=false;}
        else if(hasPhone&&(t.role==='contact'||(t.role==='delegate'&&identity(t.from)===key)))visible.push(t);
    }
    return visible;
}
export function validateDelegatedTurns(result,delegate){
    if(!Array.isArray(result?.turns)||result.turns.length<2||result.turns.length>6)throw Error('Invalid delegated call: expected 2–6 turns');
    const turns=result.turns.map(t=>{
        if(!['delegate','contact'].includes(t?.speaker)||typeof t.text!=='string'||!t.text.trim())throw Error('Invalid delegated call speaker or text');
        return {role:t.speaker,...(t.speaker==='delegate'?{from:delegate}:{}),text:t.text.trim().slice(0,1200)};
    });
    if(!turns.some(t=>t.role==='delegate')||!turns.some(t=>t.role==='contact'))throw Error('Invalid delegated call: both speakers required');
    return turns;
}
