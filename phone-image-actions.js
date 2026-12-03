import { getSettings } from './state.js';
import { savedImagePrompt } from './image-prompt-cache.js';
import { openPhoneSheet, closePhoneSheet } from './phone-modal.js';
import { bankIcon } from './bank-icons.js';
import { lang } from './i18n.js';
import { MMS_EDIT_LIMIT, normalizeMmsEdit } from './sms-attachment.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const L=(ru,en)=>lang()==='en'?en:ru;
export function phoneOutfitAvailable(){return getSettings().imageCfgKey==='spImagen';}
export function outfitCheckboxHtml(checked=false){return '<label class="gp-image-outfit-choice"><input type="checkbox" data-phone-outfit '+(checked?'checked':'')+'><span>'+L('Брать одежду из последнего поста','Use outfit from latest RP post')+'</span></label>';}
export function chooseImageRepeat(post,cancelKey,host,view,selection,{editDescription=false}={}){
 const preparedPrompt=savedImagePrompt(post,cancelKey);
 const repeat=!!(getSettings().imageGenBlockKey&&preparedPrompt);
 const outfit=phoneOutfitAvailable()&&post.kind!=='shop';
 const choose=outfit&&selection===undefined;
 const selected=outfit&&(selection===true||post.useLatestOutfit===true&&selection===undefined);
 if(!host||(!repeat&&!choose&&!editDescription))return Promise.resolve({useLatestOutfit:selected});
 const original=normalizeMmsEdit(post.imgDesc);
 return new Promise((resolve,reject)=>{
  let settled=false;
  const shade=openPhoneSheet(host,L('Генерация изображения','Image generation'),
   '<div class="gp-image-repeat-actions">'+(editDescription?'<label class="gp-field"><span>'+L('Описание фотографии','Photo description')+'</span><textarea rows="4" maxlength="'+MMS_EDIT_LIMIT+'" data-mms-edit>'+esc(original)+'</textarea></label><small class="gp-image-outfit-note">'+L('Исправление касается изображения, исходный RP-текст не меняется.','The correction affects the image, not the original RP text.')+'</small>':'')+(choose?outfitCheckboxHtml(selected)+'<small class="gp-image-outfit-note">'+L('SP Imagen прочитает сохранённые в RP записи одежды. Только для тех, кто в кадре.','SP Imagen reads recorded RP outfits, only for pictured characters.')+'</small>':'')+
   (repeat?'<button type="button" data-image-repeat="image">'+bankIcon('RotateCw')+'<span><b>'+L('Только картинка','Image only')+'</b><small>'+L('Повторить с текущим промптом','Repeat using current prompt')+'</small></span></button><button type="button" data-image-repeat="block">'+bankIcon('Sparkles')+'<span><b>'+L('Блок + картинка','Block + image')+'</b><small>'+L('Новый промпт из внешнего блока','New external block prompt')+'</small></span></button>':'<button type="button" data-image-repeat="new">'+bankIcon('Sparkles')+'<span><b>'+L('Нарисовать','Draw')+'</b></span></button>')+(editDescription?'<button type="button" data-image-repeat="save">'+bankIcon('Check')+'<span><b>'+L('Сохранить описание','Save description')+'</b><small>'+L('Без генерации','Without generation')+'</small></span></button>':'')+'</div>',view);
  const field=shade.querySelector('[data-mms-edit]');
  const buttons=[...shade.querySelectorAll('[data-image-repeat]')];
  const description=()=>field?normalizeMmsEdit(field.value):original;
  if(field){
   const refresh=()=>{const value=description();for(const button of buttons)button.disabled=!value||(button.dataset.imageRepeat==='image'&&value!==original);};
   field.addEventListener('input',refresh);refresh();
  }
  shade.cleanup=()=>{if(settled)return;settled=true;const error=new Error(L('Генерация отменена','Generation cancelled'));error.name='ImageGenCancelled';reject(error);};
  buttons.forEach(button=>button.onclick=()=>{
   if(settled||button.disabled)return;settled=true;
   const useLatestOutfit=choose?shade.querySelector('[data-phone-outfit]').checked:selected;
   const edited=description(),changed=editDescription&&edited!==original;
   const regeneratePrompt=button.dataset.imageRepeat==='block'||changed;
   closePhoneSheet(shade);
   resolve({useLatestOutfit,regeneratePrompt,...(repeat&&!regeneratePrompt?{preparedPrompt}:{}),...(editDescription?{description:edited,saveOnly:button.dataset.imageRepeat==='save'}:{})});
  });
 });
}
