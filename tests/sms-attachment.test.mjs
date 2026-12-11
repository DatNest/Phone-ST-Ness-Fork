import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSmsAttachmentDrafts,normalizeSmsPhotoDescription,smsPhotoToken,SMS_PHOTO_DESCRIPTION_LIMIT,mmsImageDescription,applyMmsDescriptionEdit,normalizeMmsEdit} from '../sms-attachment.js';

test('SMS attachment drafts do not cross RP chats or recipients',()=>{
    const drafts=createSmsAttachmentDrafts(),a={},b={};
    assert.equal(drafts.get(a,'alice'),null);
    drafts.set(a,'alice',{description:'  Cup of coffee  '});
    drafts.set(a,'group:friends',{image:'data:image/jpeg;base64,abc'});
    drafts.set(b,'alice',{description:'Another RP'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'',description:'Cup of coffee'});
    assert.deepEqual(drafts.get(a,'group:friends'),{image:'data:image/jpeg;base64,abc',description:''});
    drafts.set(a,'alice',{image:'new.jpg',description:'old'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'new.jpg',description:''});
    drafts.set(a,'alice',{description:'new description'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'',description:'new description'});
    drafts.clear(a,'alice');
    assert.equal(drafts.get(a,'alice'),null);
    assert.equal(drafts.get(b,'alice').description,'Another RP');
    assert.equal(drafts.get(a,'group:friends').image,'data:image/jpeg;base64,abc');
    assert.equal(drafts.set(a,'empty',{description:'  '}),null);
});

test('Described MMS tokens preserve captions and remain safe in existing phone tags',()=>{
    const desc=normalizeSmsPhotoDescription('  Coffee\n *sunrise* <!-- --> ');
    assert.equal(desc,'Coffee ∗sunrise∗ ‹!-- --›');
    assert.equal(normalizeSmsPhotoDescription('x'.repeat(SMS_PHOTO_DESCRIPTION_LIMIT+50)).length,SMS_PHOTO_DESCRIPTION_LIMIT);
    for(const en of [false,true]){
        const token=smsPhotoToken(desc,en);
        assert.equal((token+' caption').replace(/\*(?:фото|photo):[^*]*\*\s*/i,''),'caption');
        assert.equal(smsPhotoToken('',en),en?'*photo*':'*фото*');
        const marker='<!--tel:out:'+JSON.stringify({to:'Alice',photo:desc})+'-->';
        const match=marker.match(/<!--\s*tel:out:(\{[\s\S]*?\})\s*-->/i);
        assert.equal(JSON.parse(match[1]).photo,desc);
    }
});

test('One SMS composer supports both file and description paths; existing generator handles sent MMS',()=>{
    const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const ui=source('ui.js'),state=source('state.js'),social=source('social.js');
    assert.match(ui,/pick\.onclick=\(\)=>file\.click\(\)/);
    assert.match(ui,/commitAttachment\(\{description\}\)/);
    assert.match(ui,/if \(draftDesc\) markerBase\.photo = draftDesc/);
    assert.match(ui,/image:draftImg, photoDescription:draftDesc/);
    assert.match(ui,/imgDesc:mmsImageDescription\(m,getSettings\(\)\),author,ak:mine\?'user'/);
    assert.match(ui,/rewriteSmsTag\(m, t, \(j\) => \{ j\.img = src; \}\)/);
    assert.doesNotMatch(ui,/_smsDraftImage/);
    assert.match(state,/if \(body \|\| entry\.img \|\| entry\.photoDesc\) pushMsg/);
    assert.match(state,/else if \(to && \(body \|\| entry\.img \|\| entry\.photoDesc\)\)/);
    assert.match(social,/photoDescription \? .*React to it as the actual received photo/);
});

test('MMS visual corrections preserve original text, sender, and previous image',()=>{
    const record={from:'Alice',text:'Hi',photo:'Old scene',img:'old.jpg'};
    const message={photoDesc:record.photo};
    assert.equal(applyMmsDescriptionEdit(record,message,' New scene '),true);
    assert.deepEqual(record,{from:'Alice',text:'Hi',photo:'Old scene',img:'old.jpg',photoEdit:'New scene'});
    assert.equal(mmsImageDescription({...message,photoGenDesc:record.photoEdit}),'New scene');
    assert.equal(applyMmsDescriptionEdit(record,message,'   '),false);
    assert.equal(record.photoEdit,'New scene');
    assert.equal(applyMmsDescriptionEdit(record,message,'Old scene'),true);
    assert.equal(record.photoEdit,undefined);
    assert.equal(normalizeMmsEdit('<!-- -->'),'‹!-- --›');
});
test('MMS editing and generation remain independent; SP Imagen offers a wardrobe source',()=>{
    const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const ui=source('ui.js'),actions=source('phone-image-actions.js'),state=source('state.js'),markers=source('rp-sms-markers.js');
    const edit=ui.slice(ui.indexOf("screen.querySelectorAll('[data-mmsedit]')"),ui.indexOf("screen.querySelectorAll('[data-mmsgen]')"));
    const generate=ui.slice(ui.indexOf("screen.querySelectorAll('[data-mmsgen]')"),ui.indexOf('// Скрин поста:',ui.indexOf("screen.querySelectorAll('[data-mmsgen]')")));
    assert.match(ui,/data-mmsedit="\$\{mi\}"/);
    assert.match(ui,/data-mmsgen="\$\{mi\}"/);
    assert.match(edit,/openPhoneSheet\(/);
    assert.match(edit,/applyMmsDescriptionEdit\(j,m,description,getSettings\(\)\)/);
    assert.doesNotMatch(edit,/requestPostImage|chooseImageRepeat|generatePostImage\(/);
    assert.match(generate,/phoneOutfitAvailable\(\)\?await generatePostImage\(post,statusUpdate/);
    assert.match(generate,/await requestPostImage\(post,statusUpdate,genKey,\{phoneApp\}\)/);
    assert.match(generate,/imgDesc:mmsImageDescription\(m,getSettings\(\)\)/);
    assert.doesNotMatch(generate,/applyMmsDescriptionEdit\(/);
    assert.doesNotMatch(actions,/editDescription|data-mms-edit/);
    assert.match(state,/entry.photoGenDesc=limitImageDescription\(j.photoEdit,getSettings\(\)\)/);
    assert.match(markers,/prev\?\.photoEdit\?\{photoEdit:prev.photoEdit\}/);
});

test('MMS preserves legacy wardrobe choices and persists new source modes',()=>{
    const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const ui=source('ui.js'),state=source('state.js'),markers=source('rp-sms-markers.js');
    assert.match(ui,/photoDescription&&phoneOutfitAvailable\(\)/);
    assert.match(ui,/data-mms-outfit="\$\{mi\}"/);
    assert.match(ui,/setPhoneWardrobeMode\(j,selected\)/);
    assert.match(ui,/wardrobeMode:m\.wardrobeMode,useLatestOutfit:m\.useLatestOutfit/);
    assert.match(ui,/setPhoneWardrobeMode\(j,mode\)/);
    assert.match(state,/entry\.wardrobeMode=j\.wardrobeMode/);
    assert.match(markers,/wardrobeMode:m\.wardrobeMode\?\?match\.wardrobeMode/);
    assert.match(state,/entry\.useLatestOutfit=j\.useLatestOutfit/);
    assert.match(markers,/useLatestOutfit:m\.useLatestOutfit\?\?match\.useLatestOutfit/);
});
