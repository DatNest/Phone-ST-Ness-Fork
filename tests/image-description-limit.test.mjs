import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_IMAGE_DESCRIPTION_LIMIT, normalizeImageDescriptionLimit, imageDescriptionLimit, limitImageDescription, imageDescriptionMaxlength, imageDescriptionRule} from '../image-description-limit.js';
import {normalizeSmsPhotoDescription, smsPhotoToken, createSmsAttachmentDrafts, mmsImageDescription, applyMmsDescriptionEdit} from '../sms-attachment.js';
test('Default, custom and unlimited image description lengths',()=>{
 const long='a'.repeat(6500)+' final detail';
 assert.equal(limitImageDescription(long).length,DEFAULT_IMAGE_DESCRIPTION_LIMIT);
 assert.equal(limitImageDescription(long,{imageDescriptionMaxChars:4000}).length,4000);
 assert.equal(limitImageDescription(long,{imageDescriptionUnlimited:true,imageDescriptionMaxChars:5}),long);
 assert.equal(normalizeImageDescriptionLimit(-1),DEFAULT_IMAGE_DESCRIPTION_LIMIT);
 assert.equal(limitImageDescription('a😀',{imageDescriptionMaxChars:2}),'a');
 assert.equal(imageDescriptionMaxlength({imageDescriptionUnlimited:true}),'');
 assert.equal(imageDescriptionMaxlength({imageDescriptionMaxChars:2500}),' maxlength="2500"');
 assert.match(imageDescriptionRule({imageDescriptionMaxChars:2500}),/2500 characters/);
 assert.match(imageDescriptionRule({imageDescriptionUnlimited:true}),/no app character cap/);
});
test('MMS drafts, visible tokens and edited descriptions use the same setting',()=>{
 const full='a'.repeat(5000)+' final detail',settings={imageDescriptionUnlimited:true};
 const owner={},drafts=createSmsAttachmentDrafts(()=>settings);
 drafts.set(owner,'group:friends',{description:full});
 assert.equal(drafts.get(owner,'group:friends').description,full);
 assert.equal(normalizeSmsPhotoDescription(full,settings),full);
 assert.equal(smsPhotoToken(full,true,settings),'*photo: '+full+'*');
 const message={photoDesc:'old'},record={photo:'old'};
 assert.equal(applyMmsDescriptionEdit(record,message,full,settings),true);
 assert.equal(mmsImageDescription({...message,photoGenDesc:record.photoEdit},settings),full);
 assert.equal(record.photo,'old');
});
test('All main storage and editor routes use the common image description limit',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('state.js'),/entry.photoDesc = limitImageDescription\(j.photo,getSettings\(\)\)/);
 assert.match(read('social.js'),/photo: limitImageDescription\(reply.photo,getSettings\(\)\)/);
 assert.match(read('social.js'),/imgDesc: limitImageDescription\(it.photo,getSettings\(\)\)/);
 assert.match(read('channels.js'),/imgDesc: limitImageDescription\(p.photo,getSettings\(\)\)/);
 assert.match(read('index.js'),/gp-set-imgdescunlimited/);
 assert.match(read('ui.js'),/imageDescriptionMaxlength\(getSettings\(\)\)/);
});
