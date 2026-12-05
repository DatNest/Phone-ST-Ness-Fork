// NPC initiative is phone-only activity. It never creates RP posts or injects
// instructions into the narrator. Every decision is made from *new* RP replies,
// the established phone book and the current AU, including indirect cues.
import {
    getSettings, getMeta, saveMeta, getThreadList, getRpDateTime,
    isSmsBlocked, isUserName, resolveContactKey, invalidateChatCache,
    isPhoneAppInstalled, phoneActivityAllowed,
} from './state.js';
import { privateRoleplayText } from './private-context.js';
import { generateNpcInitiativeDecision, generateLivingConversation, livingPostShare, logSocialToChat } from './social.js';
import { registerIncomingPhoneCall } from './calls.js';
import { eligibleInitiativeContact, selectNpcDecision, npcMessagesSimilar } from './npc-initiative-core.js';

const inProgress=new WeakSet();
async function findReactionImage(query,used){
    if(!query||!String(query).trim())return null;
    // Public, read-only media catalog; send generic keywords only, never RP history.
    const url=new URL('https://commons.wikimedia.org/w/api.php');
    url.search=new URLSearchParams({action:'query',generator:'search',gsrsearch:String(query).slice(0,100)+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'10',prop:'imageinfo',iiprop:'url|mime',iiurlwidth:'640',format:'json',origin:'*'}).toString();
    try{
        const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(6000)});
        if(!response.ok)return null;
        const data=await response.json();
        for(const page of Object.values(data.query?.pages||{})){
            const info=page.imageinfo?.[0],src=info?.thumburl||info?.url;
            if(!src||!/^https:\/\/upload\.wikimedia\.org\//i.test(src)||!/^image\/(jpeg|png|gif|webp)$/.test(info.mime||'')||used.has(src))continue;
            return {src,source:'https://commons.wikimedia.org/?curid='+page.pageid};
        }
    }catch(error){console.debug('[GlassPhone] reaction search unavailable',error);}
    return null;
}
function RP(){return SillyTavern.getContext()?.chat||[];}
function hash(s){let h=2166136261;for(const c of String(s||''))h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0).toString(36);}
function latestRpReply() {
    const chat=RP();
    // Only a completed assistant RP answer is a trigger; phone-generated ghost
    // SMS, journals, user messages, system rows are not turns of the story.
    const index=chat.length-1, m=chat[index];
    if(!m || m.is_user || m.is_system) return null;
    const rp=privateRoleplayText(m).trim();
    if(!rp || /^<!--\s*tel:/i.test(rp) || /^\[(?:SMS|СМС|Voice|Голосовое)/i.test(rp))return null;
    const signature=`${index}:${String(m.send_date||m.extra?.gen_id||'')}:${hash(rp)}`;
    return {index, message:m,signature};
}
function tracker(){
    const meta=getMeta();
    if(!meta.npcInitiative || typeof meta.npcInitiative!=='object' || Array.isArray(meta.npcInitiative))
        meta.npcInitiative={lastSignature:'',smsTurns:0,callTurns:0,messages:[],seq:0};
    const state=meta.npcInitiative;
    if(!Array.isArray(state.messages))state.messages=[];
    if(!Number.isInteger(state.seq))state.seq=0;
    return state;
}
// First installation and chat changes establish a baseline: never generate
// a flood of "missed" initiative from hundreds of old RP messages.
export function initializeNpcInitiative(){
    const current=latestRpReply();if(!current)return;
    const state=tracker();
    if(!state.lastSignature){state.lastSignature=current.signature;saveMeta();}
}
function availableContacts(kind) {
    const meta=getMeta();
    const listing=new Set((meta.contacts||[]).filter(c=>c.publicListing).map(c=>resolveContactKey(c.name)));
    return getThreadList()
        .filter(c=>kind==='sms'&&c.isGroup ? getSettings().livingGroups!==false && c.members?.some(n=>!isUserName(n)) : (kind==='call'||getSettings().livingPrivate!==false)&&eligibleInitiativeContact(c,{isBlocked:isSmsBlocked,isPublic:k=>listing.has(k)}))
        .filter(c=>!isUserName(c.originalName||c.name))
        .filter(c=>isPhoneAppInstalled(kind==='call'?'phone':'list'))
        .slice(0,45);
}
function storyContext(index){
    const chat=RP();
    return chat.slice(Math.max(0,index-13),index+1)
        .filter(m=>m&&!m.is_system)
        .map(m=>({speaker:m.is_user?'PLAYER':(m.name||'NPC'),text:privateRoleplayText(m).replace(/<!--[\s\S]*?-->/g,'').trim().slice(-1300)}))
        .filter(x=>x.text).slice(-12)
        .map(x=>`${x.speaker}: ${x.text}`).join('\n');
}
function storyTime(){
    const dt=getRpDateTime();if(!dt)return '';
    return [dt?.year?`${dt.day}.${dt.month}.${dt.year}`:'',
        Number.isInteger(dt?.hours)?`${String(dt.hours).padStart(2,'0')}:${String(dt.minutes).padStart(2,'0')}`:'']
        .filter(Boolean).join(' ');
}
export async function handleNpcInitiativeTurn(api={}) {
    const settings=getSettings();
    if(!settings.isEnabled||!settings.npcInitiativeEnabled||settings.quietMode)return;
    const current=latestRpReply();if(!current)return;
    const meta=getMeta(),state=tracker();
    if(!state.lastSignature){state.lastSignature=current.signature;saveMeta();return;}
    if(current.signature===state.lastSignature || inProgress.has(meta))return;
    // Persist the trigger before any asynchronous model call. A second event
    // for the same assistant response cannot initiate two requests.
    state.lastSignature=current.signature;
    state.smsTurns=(Number(state.smsTurns)||0)+1;
    state.callTurns=(Number(state.callTurns)||0)+1;
    const smsThreshold=settings.livingRandom!==false ? (state.smsNext ||= 1+Math.floor(Math.random()*2)) : Math.min(100,Math.max(1,Number(settings.npcSmsEvery)||2));
    const callThreshold=Math.min(100,Math.max(1,Number(settings.npcCallEvery)||12));
    const dueSms=state.smsTurns>=smsThreshold;
    const dueCall=state.callTurns>=callThreshold;
    if(!dueSms&&!dueCall){saveMeta();return;}
    // Separate intervals, at most one initiative event per RP reply.
    // A due call takes the slot; due SMS is tried on the next eligible turn.
    const kind=dueCall?'call':'sms';
    if(kind==='call')state.callTurns=0;else {state.smsTurns=0;state.smsNext=1+Math.floor(Math.random()*2);}
    saveMeta();
    const contacts=availableContacts(kind);
    if(!contacts.length)return;
    // An ensemble candidate list must not disclose everyone's PRIVATE SMS
    // history to a model choosing a single sender. Only known identities.
    const promptContacts=contacts.map(c=>({key:c.key,name:c.originalName||c.name,isGroup:!!c.isGroup,members:c.isGroup?c.members:undefined}));
    const activityVersion=getSettings().phoneActivityVersion;
    const expected=current.message;
    inProgress.add(meta);
    try{
        const raw=await generateNpcInitiativeDecision({kind,contacts:promptContacts,
            story:storyContext(current.index),storyTime:storyTime()});
        if(getMeta()!==meta || !phoneActivityAllowed(activityVersion) ||
           !settings.npcInitiativeEnabled || RP()[current.index]!==expected)return;
        const selection=selectNpcDecision(raw,kind,contacts);
        if(!selection || selection.kind==='none')return;
        const contact=availableContacts(kind).find(c=>c.key===selection.contact.key);
        if(!contact)return;
        if(kind==='call'){
            const call=registerIncomingPhoneCall(contact,selection.reason);
            if(call){
                api.notifyIncomingCall?.(call);api.updateFabBadge?.();if(api.isPhoneOpen?.())api.render?.();
                // The RP can learn that a call has arrived when its existing
                // private phone journal is enabled. Do not assume it was answered.
                void logSocialToChat(`На телефоне игрока входящий звонок от ${contact.name}. Звонок ещё не принят. Причина: ${selection.reason}. Это приватное событие, не городская новость.`,
                    {priv:true,marker:`npc-call:${call.id}`});
            }
            return;
        }
        // Keep phone-generated SMS in chat-specific phone metadata; do not
        // manufacture a user's RP turn or inject a tel:sms ghost message.
        const fresh=getThreadList().find(c=>c.key===contact.key);
        if(!fresh)return;
        const replies=await generateLivingConversation(fresh,{storyTime:storyTime(),limit:Math.min(20,Math.max(1,Number(settings.livingLimit)||8)),photos:settings.livingPhotos!==false,shares:settings.livingShares!==false,memes:settings.livingMemes!==false});
        if(getMeta()!==meta || !phoneActivityAllowed(activityVersion) || !settings.npcInitiativeEnabled || RP()[current.index]!==expected)return;
        const live=availableContacts(kind).find(c=>c.key===contact.key);if(!live)return;
        let added=0, memeAttempts=0;
        const used=new Set(state.messages.map(m=>m.img).filter(Boolean));
        for(const reply of replies){
            if(live.isGroup&&!live.members.some(n=>resolveContactKey(n)===resolveContactKey(reply.from)))continue;
            if(reply.text&&!reply.photo&&!reply.share&&!reply.meme&&live.messages.slice(-12).some(m=>m.dir==='in'&&resolveContactKey(m.from||live.originalName)===resolveContactKey(reply.from)&&npcMessagesSimilar(m.text,reply.text)))continue;
            const reaction=reply.meme&&settings.livingMemes!==false&&memeAttempts++<2?await findReactionImage(reply.meme,used):null;
            if(getMeta()!==meta||!phoneActivityAllowed(activityVersion)||!settings.npcInitiativeEnabled||RP()[current.index]!==expected)return;
            if(reaction)used.add(reaction.src);
            const shot=livingPostShare(reply.share);
            if(!reply.text&&!reply.photo&&!shot&&!reaction)continue;
            state.seq++;
            state.messages.push({id:`npc:${current.signature}:${state.seq}`,contactKey:live.key,idx:current.index,tagStart:100000+state.seq,from:reply.from,text:reply.text,photoDesc:reply.photo,shot,img:reaction?.src,mediaSource:reaction?.source});
            added++;saveMeta();invalidateChatCache();
        }
        if(added){state.messages=state.messages.slice(-500);saveMeta();invalidateChatCache();api.checkNewIncoming?.();api.updateFabBadge?.();if(api.isPhoneOpen?.())api.render?.();}
        return;
    }catch(e){
        if(e?.name!=='AbortError')console.warn('[GlassPhone] NPC initiative generation failed:',e);
    }finally{inProgress.delete(meta);}
}
