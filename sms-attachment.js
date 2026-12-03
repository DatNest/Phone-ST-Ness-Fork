// A draft belongs to one RP chat and one conversation; an image and a
// described MMS are mutually exclusive. No generation or storage side effects.
import { limitImageDescription, DEFAULT_IMAGE_DESCRIPTION_LIMIT } from './image-description-limit.js';
export const SMS_PHOTO_DESCRIPTION_LIMIT = DEFAULT_IMAGE_DESCRIPTION_LIMIT;

export function normalizeSmsPhotoDescription(value,settings={}) {
    // The visible phone protocol uses *photo: ...* and an HTML comment tag.
    return limitImageDescription(String(value ?? '').replace(/\s+/g,' ').replace(/\*/g,'∗'),settings);
}

export function smsPhotoToken(description, english = false, settings={}) {
    const label=english?'photo':'фото';
    const desc=normalizeSmsPhotoDescription(description,settings);
    return '*'+label+(desc?': '+desc:'')+'*';
}

export function createSmsAttachmentDrafts(settings=()=>({})) {
    const owners=new WeakMap();
    return {
        get(owner,key){return owners.get(owner)?.get(key)||null;},
        set(owner,key,value){
            const image=typeof value?.image==='string'?value.image:'';
            const description=image?'':normalizeSmsPhotoDescription(value?.description,settings());
            if(!image&&!description){owners.get(owner)?.delete(key);return null;}
            let drafts=owners.get(owner);
            if(!drafts){drafts=new Map();owners.set(owner,drafts);}
            const draft={image,description};
            drafts.set(key,draft);
            return draft;
        },
        clear(owner,key){owners.get(owner)?.delete(key);},
    };
}

// Keep the original received photo in RP history. A visual correction is
// stored alongside it, and can be reverted without editing the story.
export const MMS_EDIT_LIMIT = DEFAULT_IMAGE_DESCRIPTION_LIMIT;
export function normalizeMmsEdit(value,settings={}) {
    return limitImageDescription(value,settings);
}
export function mmsImageDescription(message,settings={}) {
    return normalizeMmsEdit(message?.photoGenDesc || message?.photoDesc,settings);
}
export function applyMmsDescriptionEdit(record,message,description,settings={}) {
    const next=normalizeMmsEdit(description,settings);
    if(!next)return false;
    if(next===normalizeMmsEdit(message.photoDesc,settings))delete record.photoEdit;
    else record.photoEdit=next;
    return true;
}
