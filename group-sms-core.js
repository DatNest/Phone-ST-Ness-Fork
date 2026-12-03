export const cleanGroupNotes=value=>String(value??'').trim().slice(0,6000);
export function uniqueMembers(members,identity){
 const seen=new Set();return (Array.isArray(members)?members:[]).map(x=>String(x??'').trim()).filter(name=>{const key=identity(name);if(!name||!key||seen.has(key))return false;seen.add(key);return true;});
}
export function membershipChange(before,after,identity){
 const a=new Set(before.map(identity)),b=new Set(after.map(identity));
 return {joined:after.filter(n=>!a.has(identity(n))),left:before.filter(n=>!b.has(identity(n)))};
}
export function groupEventText(event){
 const parts=[];if(event.joined?.length)parts.push('В чат добавлены: '+event.joined.join(', '));if(event.left?.length)parts.push('Из чата удалены: '+event.left.join(', '));return parts.join(' · ');
}
// A group member sees the current membership interval, not an earlier
// exchange from before their invitation or while they were absent.
export function groupMessagesFor(thread,actor,identity){
 const key=identity(actor);
 if(!(thread.members||[]).some(n=>identity(n)===key))return [];
 const events=(thread.groupEvents||[]).filter(ev=>(ev.joined||[]).some(n=>identity(n)===key)||(ev.left||[]).some(n=>identity(n)===key)).filter(ev=>Number.isFinite(ev.idx)).sort((a,b)=>a.idx-b.idx);
 const initial=!events.length||(events[0].left||[]).some(n=>identity(n)===key);
 return (thread.messages||[]).filter(m=>{
  if(!Number.isFinite(m.idx))return initial;
  let present=initial;
  for(const ev of events){if(ev.idx>m.idx)break;if((ev.left||[]).some(n=>identity(n)===key))present=false;if((ev.joined||[]).some(n=>identity(n)===key))present=true;}
  return present;
 });
}
export function groupNotesPrompt(group,event=null){
 const parts=[];
 if(group?.notes)parts.push('PRIVATE GROUP AUTHOR NOTES (topic, relationships and established dynamics; apply only to this group; do not quote as a message): '+JSON.stringify(cleanGroupNotes(group.notes)));
 if(event)parts.push('CURRENT GROUP MEMBERSHIP EVENT: '+JSON.stringify({joined:event.joined||[],left:event.left||[]})+'. This actually happened just now. Respond naturally to the change, not to an imaginary new user text. Current members may greet, ask questions, respond to one another or stay silent. Removed members cannot reply. New members do not know earlier private group messages unless someone shares them.');
 if(group?.groupEvents?.length)parts.push('Recent membership history: '+JSON.stringify(group.groupEvents.slice(-12).map(e=>({joined:e.joined,left:e.left,at:e.idx})))+'. A new member cannot know conversation messages from before their addition unless shared; existing members may remember their own earlier discussion. Do not treat notes as information automatically known to everyone.');
 return parts.join('\n');
}
