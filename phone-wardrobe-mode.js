// Per-image choice wins over the phone preference; keep legacy boolean choices.
export const PHONE_WARDROBE_MODES=Object.freeze(['description','rp','merge']);
export const isPhoneWardrobeMode=value=>PHONE_WARDROBE_MODES.includes(value);
export function phoneWardrobeMode(post={},settings={},selection){
 if(isPhoneWardrobeMode(selection))return selection;
 if(typeof selection==='boolean')return selection?'rp':'description';
 if(isPhoneWardrobeMode(post.wardrobeMode))return post.wardrobeMode;
 if(typeof post.useLatestOutfit==='boolean')return post.useLatestOutfit?'rp':'description';
 return isPhoneWardrobeMode(settings.imageWardrobeMode)?settings.imageWardrobeMode:'description';
}
export function setPhoneWardrobeMode(post,mode){
 if(!isPhoneWardrobeMode(mode))return;
 post.wardrobeMode=mode;
 post.useLatestOutfit=mode!=='description';
}
export function phoneWardrobeOptions(selected,translate=(ru,en)=>ru){
 return [['description','Из описания фотографии','From image description'],['rp','Актуальная одежда из RP','Current RP outfit'],['merge','Из RP с учётом описания','RP outfit with requested changes']].map(([value,ru,en])=>'<option value="'+value+'"'+(value===selected?' selected':'')+'>'+translate(ru,en)+'</option>').join('');
}
