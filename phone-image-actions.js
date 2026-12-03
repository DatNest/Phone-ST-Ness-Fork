import { getSettings } from './state.js';
import { savedImagePrompt } from './image-prompt-cache.js';
import { openPhoneSheet, closePhoneSheet } from './phone-modal.js';
import { bankIcon } from './bank-icons.js';
import { lang } from './i18n.js';
const L=(ru,en)=>lang()==='en'?en:ru;
export function phoneOutfitAvailable(){return getSettings().imageCfgKey==='spImagen';}
export function outfitCheckboxHtml(checked=false,disabled=false){return '<label class="gp-image-outfit-choice"><input type="checkbox" data-phone-outfit '+(checked?'checked':'')+(disabled?' disabled':'')+'><span>'+L('Брать одежду из последнего поста','Use outfit from latest RP post')+'</span></label>';}
export function chooseImageRepeat(post,cancelKey,host,view,selection){
 const preparedPrompt=savedImagePrompt(post,cancelKey);
 const repeat=!!(getSettings().imageGenBlockKey&&preparedPrompt);
 const outfit=phoneOutfitAvailable()&&post.kind!=='shop';
 const choose=outfit&&selection===undefined;
 const selected=outfit&&(selection===true||post.useLatestOutfit===true&&selection===undefined);
 if(!host||(!repeat&&!choose))return Promise.resolve({useLatestOutfit:selected});
 return new Promise((resolve,reject)=>{
  let settled=false;
  const shade=openPhoneSheet(host,L('Генерация изображения','Image generation'),
   '<div class="gp-image-repeat-actions">'+(choose?outfitCheckboxHtml(selected)+'<small class="gp-image-outfit-note">'+L('SP Imagen прочитает сохранённые в RP записи одежды. Только для тех, кто в кадре.','SP Imagen reads recorded RP outfits, only for pictured characters.')+'</small>':'')+
   (repeat?'<button type="button" data-image-repeat="image">'+bankIcon('RotateCw')+'<span><b>'+L('Только картинка','Image only')+'</b><small>'+L('Повторить с текущим промптом','Repeat using current prompt')+'</small></span></button><button type="button" data-image-repeat="block">'+bankIcon('Sparkles')+'<span><b>'+L('Блок + картинка','Block + image')+'</b><small>'+L('Новый промпт из внешнего блока','New external block prompt')+'</small></span></button>':'<button type="button" data-image-repeat="new">'+bankIcon('Sparkles')+'<span><b>'+L('Нарисовать','Draw')+'</b></span></button>')+'</div>',view);
  shade.cleanup=()=>{if(settled)return;settled=true;const error=new Error(L('Генерация отменена','Generation cancelled'));error.name='ImageGenCancelled';reject(error);};
  shade.querySelectorAll('[data-image-repeat]').forEach(button=>button.onclick=()=>{
   if(settled)return;settled=true;
   const useLatestOutfit=choose?shade.querySelector('[data-phone-outfit]').checked:selected;
   const regeneratePrompt=button.dataset.imageRepeat==='block';
   closePhoneSheet(shade);
   resolve({useLatestOutfit,regeneratePrompt,...(repeat&&!regeneratePrompt?{preparedPrompt}:{})});
  });
 });
}
