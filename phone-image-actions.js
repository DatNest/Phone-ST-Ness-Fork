import { getSettings, getMeta } from './state.js';
import { savedImagePrompt } from './image-prompt-cache.js';
import { openPhoneSheet, closePhoneSheet } from './phone-modal.js';
import { bankIcon } from './bank-icons.js';
import { lang } from './i18n.js';
import { phoneWardrobeMode, phoneWardrobeOptions } from './phone-wardrobe-mode.js';
const L=(ru,en)=>lang()==='en'?en:ru;
export function phoneOutfitAvailable(){return getSettings().imageCfgKey==='spImagen';}
export function outfitSourceHtml(post={},disabled=false){
 const selected=phoneWardrobeMode(typeof post==='boolean'?{useLatestOutfit:post}:post,getSettings());
 return '<label class="gp-image-outfit-choice"><span>'+L('Источник одежды','Outfit source')+'</span><select data-phone-outfit '+(disabled?'disabled':'')+'>'+phoneWardrobeOptions(selected,L)+'</select></label>';
}
// Keep the previous named export for compatible callers.
export const outfitCheckboxHtml=outfitSourceHtml;
export function chooseImageRepeat(post,cancelKey,host,view,selection,preview){
 const preparedPrompt=savedImagePrompt(post,cancelKey);
 const repeat=!!(getSettings().imageGenBlockKey&&preparedPrompt);
 const outfit=phoneOutfitAvailable()&&post.kind!=='shop';
 const choose=outfit&&selection===undefined;
 const selected=outfit?phoneWardrobeMode(post,getSettings(),selection):'description';
 const result=wardrobeMode=>({wardrobeMode,useLatestOutfit:wardrobeMode!=='description'});
 if(!host||(!repeat&&!choose))return Promise.resolve(result(selected));
 return new Promise((resolve,reject)=>{
  let settled=false,previewId=0;
  const owner=getMeta();
  const shade=openPhoneSheet(host,L('Генерация изображения','Image generation'),
   '<div class="gp-image-repeat-actions">'+(choose?outfitSourceHtml({...post,wardrobeMode:selected})+'<div class="gp-wardrobe-preview" data-wardrobe-preview role="status" hidden></div>':'')+
   (repeat?'<button type="button" data-image-repeat="image">'+bankIcon('RotateCw')+'<span><b>'+L('Только картинка','Image only')+'</b><small>'+L('Повторить с текущим промптом','Repeat using current prompt')+'</small></span></button><button type="button" data-image-repeat="block">'+bankIcon('Sparkles')+'<span><b>'+L('Блок + картинка','Block + image')+'</b><small>'+L('Новый промпт из внешнего блока','New external block prompt')+'</small></span></button>':'<button type="button" data-image-repeat="new">'+bankIcon('Sparkles')+'<span><b>'+L('Нарисовать','Draw')+'</b></span></button>')+'</div>',view);
  const control=shade.querySelector('[data-phone-outfit]'),panel=shade.querySelector('[data-wardrobe-preview]');
  const drawButtons=[...shade.querySelectorAll('[data-image-repeat]')];
  async function refresh(){
   const ticket=++previewId;if(!panel)return;
   const mode=control.value;
   panel.hidden=mode==='description';
   drawButtons.forEach(b=>b.disabled=false);
   panel.replaceChildren();
   if(panel.hidden)return;
   const note=document.createElement('small');note.textContent=L('Читаю актуальные настройки парсера SP Imagen…','Reading current SP Imagen parser settings…');panel.append(note);
   drawButtons.forEach(b=>b.disabled=true);
   try{
    if(typeof preview!=='function')throw Error(L('Предпросмотр недоступен. Обнови SP Imagen.','Preview unavailable. Update SP Imagen.'));
    const found=await preview(post);
    if(ticket!==previewId||settled||!shade.isConnected||getMeta()!==owner)return;
    panel.replaceChildren();
    const title=document.createElement('b');title.textContent=L('Гардероб возможных участников','Wardrobe of candidate subjects');panel.append(title);
    for(const row of found.rows||[]){const item=document.createElement('div'),name=document.createElement('b'),outfit=document.createElement('small');name.textContent=row.name;outfit.textContent=row.outfit;item.append(name,outfit);panel.append(item);}
    if(!(found.rows||[]).length){const empty=document.createElement('small');empty.textContent=L('Не найдено подходящих записей. Будет использовано описание фотографии.','No matching records; the image description will be used.');panel.append(empty);}
    if(found.missing?.length){const missing=document.createElement('small');missing.textContent=L('Нет записи: ','No record: ')+found.missing.join(', ');panel.append(missing);}
    const info=document.createElement('small');info.textContent=L('Одежда применяется только к персонажам в кадре. Перед генерацией записи будут прочитаны заново.','Outfits apply only to pictured characters. Records are read again before generation.');panel.append(info);
    if(found.warning){const warning=document.createElement('small');warning.textContent=found.warning;panel.append(warning);}
   }catch(e){if(ticket===previewId&&!settled)note.textContent=String(e?.message||e);}
   finally{if(ticket===previewId&&!settled)drawButtons.forEach(b=>b.disabled=false);}
  }
  if(control){control.onchange=()=>void refresh();void refresh();}
  shade.cleanup=()=>{previewId++;if(settled)return;settled=true;const error=new Error(L('Генерация отменена','Generation cancelled'));error.name='ImageGenCancelled';reject(error);};
  drawButtons.forEach(button=>button.onclick=()=>{
   if(settled)return;settled=true;
   const wardrobeMode=choose?control.value:selected;
   const regeneratePrompt=button.dataset.imageRepeat==='block';
   closePhoneSheet(shade);
   resolve({...result(wardrobeMode),regeneratePrompt,...(repeat&&!regeneratePrompt?{preparedPrompt}:{})});
  });
 });
}
