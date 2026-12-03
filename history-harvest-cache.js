// Exact comparisons of source references/strings. No repeated parsing when
// both MESSAGE_RECEIVED and GENERATION_ENDED report the same RP content.
const memo=new WeakMap();
function snapshot(ctx,settings,root,store){
 const card=ctx.characters?.[ctx.characterId];
 const fields=[ctx.chat,ctx.name1,ctx.name2,ctx.characterId,card?.description,card?.scenario,card?.personality,card?.data?.description,card?.data?.scenario,card?.data?.personality,
 settings.externalBlocks!==false,settings.quietMode,settings.phoneActivityVersion,JSON.stringify(settings.phoneAppVersions||{}),JSON.stringify(settings.removedPhoneApps||{}),
 root.narratorMode,JSON.stringify((root.contacts||[]).map(c=>c?.name)),JSON.stringify((root.narratorKnownActors||[]).map(c=>c?.name)),
 store.seenTags,store.seenTags?.length,store.seenRpNarrative,store.seenRpNarrative?.length];
 for(const m of ctx.chat||[])fields.push(m,m?.mes,m?.is_user,m?.is_system,m?.name,m?.send_date,m?.swipe_id,m?.extra?.model,m?.extra?.gen_id,m?.extra?.extblocks,m?.extra?.display_text);
 return fields;
}
export function runHistoryHarvester(ctx,settings,root,store,empty,run){
 const before=snapshot(ctx,settings,root,store),old=memo.get(store);
 if(old&&before.length===old.length&&before.every((v,i)=>v===old[i]))return empty;
 const result=run();
 memo.set(store,snapshot(ctx,settings,root,store));return result;
}
