import {getMeta,resolveContactKey,isUserName,stripThink,phoneActivityAllowed,getSettings} from './state.js';
import {collectCharacterSources,characterSourcesPrompt,selectedCharacterCards} from './character-sources-core.js';
export function hasExplicitCharacterCard(root,key,ctx){
 return selectedCharacterCards(root,key,ctx.characters||[]).length>0;
}
export async function linkedCharacterContext(actors,{budget=24000}={}){
 const root=getMeta(),ctx=SillyTavern.getContext(),version=getSettings().phoneActivityVersion;
 const names=(actors||[]).filter(n=>typeof n==='string'&&n&&!isUserName(n));
 let module;
 const loadBook=async book=>{module||=await import('../../../world-info.js');if(!module.world_names?.includes(book))throw Error('Missing lorebook: '+book);return module.loadWorldInfo(book);};
 const substitute=(raw,actor)=>{
  let text=stripThink(String(raw||''));
  text=text.replace(/\{\{char\}\}/gi,()=>actor).replace(/\{\{user\}\}/gi,()=>ctx.name1||'User');
  try{if(ctx.substituteParamsExtended)return ctx.substituteParamsExtended(text,{char:actor,user:ctx.name1||'User'});}catch{}
  return text;
 };
 const rows=await collectCharacterSources({root,actors:names,cards:ctx.characters||[],identity:resolveContactKey,loadBook,substitute,budget,report:(actor,error)=>console.warn('[GlassPhone] linked character source:',actor,error)});
 if(getMeta()!==root||!phoneActivityAllowed(version))throw Object.assign(Error('Chat changed or request cancelled'),{name:'AbortError'});
 return characterSourcesPrompt(rows);
}
