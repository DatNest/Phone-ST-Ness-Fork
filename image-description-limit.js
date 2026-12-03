// One character limit for actual image descriptions, not captions or list previews.
export const DEFAULT_IMAGE_DESCRIPTION_LIMIT = 3000;
export function normalizeImageDescriptionLimit(value){
    const n=Number(value);
    return Number.isSafeInteger(n)&&n>0?n:DEFAULT_IMAGE_DESCRIPTION_LIMIT;
}
export function imageDescriptionLimit(settings={}){
    return settings?.imageDescriptionUnlimited===true?null:normalizeImageDescriptionLimit(settings?.imageDescriptionMaxChars);
}
export function limitImageDescription(value,settings={}){
    const text=String(value??'').replace(/<!--/g,'‹!--').replace(/-->/g,'--›').trim();
    const limit=imageDescriptionLimit(settings);
    if(limit===null||text.length<=limit)return text;
    return text.slice(0,limit).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
}
export function imageDescriptionMaxlength(settings={}){
    const limit=imageDescriptionLimit(settings);
    return limit===null?'':' maxlength="'+limit+'"';
}
export function imageDescriptionRule(settings={}){
    const limit=imageDescriptionLimit(settings);
    return 'IMAGE DESCRIPTIONS: When generating an image description (photo or photo_description), describe what is visibly in the frame with useful concrete visual details; no narration or invented unseen details. '+(limit===null?'There is no app character cap; use as much detail as the image warrants.':'Keep each image description within '+limit+' characters, ending at a complete thought. This limit is for descriptions, not captions or ordinary messages.');
}
