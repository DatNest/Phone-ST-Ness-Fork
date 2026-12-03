// A draft belongs to one RP chat and one conversation; an image and a
// described MMS are mutually exclusive. No generation or storage side effects.
export const SMS_PHOTO_DESCRIPTION_LIMIT = 200;

export function normalizeSmsPhotoDescription(value) {
    // The visible phone protocol uses *photo: ...* and an HTML comment tag.
    return String(value ?? '').replace(/\s+/g,' ').replace(/\*/g,'∗')
        .replace(/<!--/g,'‹!--').replace(/-->/g,'--›').trim()
        .slice(0,SMS_PHOTO_DESCRIPTION_LIMIT).trim();
}

export function smsPhotoToken(description, english = false) {
    const label=english?'photo':'фото';
    const desc=normalizeSmsPhotoDescription(description);
    return '*'+label+(desc?': '+desc:'')+'*';
}

export function createSmsAttachmentDrafts() {
    const owners=new WeakMap();
    return {
        get(owner,key){return owners.get(owner)?.get(key)||null;},
        set(owner,key,value){
            const image=typeof value?.image==='string'?value.image:'';
            const description=image?'':normalizeSmsPhotoDescription(value?.description);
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
export const MMS_EDIT_LIMIT = 1000;
export function normalizeMmsEdit(value) {
    return String(value??'').replace(/<!--/g,'‹!--').replace(/-->/g,'--›').trim().slice(0,MMS_EDIT_LIMIT).trim();
}
export function mmsImageDescription(message) {
    return normalizeMmsEdit(message?.photoGenDesc || message?.photoDesc);
}
export function applyMmsDescriptionEdit(record,message,description) {
    const next=normalizeMmsEdit(description);
    if(!next)return false;
    if(next===normalizeMmsEdit(message.photoDesc))delete record.photoEdit;
    else record.photoEdit=next;
    return true;
}
